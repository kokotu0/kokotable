#!/usr/bin/env node
// ci.yml 이 돌릴 잡을 고른다 — 마지막으로 통과한 커밋에서 바뀐 파일이 깨뜨릴 수 있는 잡만.
//   node scripts/ci-jobs.mjs <통과한 커밋> …     (앞에서부터 처음 만나는 조상을 기준으로 삼는다. 없으면 전부)
// 직전 커밋이 아니라 통과한 커밋과 견준다: 빨간 커밋 위에 글만 고친 커밋이 초록이 되면 publish.yml 이 그것을 믿는다.
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const JOBS = ["frontend", "fresh-app", "server", "contract", "conformance", "server-node", "server-java", "server-rust"];

/** 위에서부터 처음 맞는 줄. 어느 줄에도 없는 파일(계약 · 공통 시험 · 스크립트 · 루트 설정 · lock)은 전부 돌린다. */
const RULES = [
  [/^CHANGELOG\.md$/, []],
  [/^demo-site\/public\/real-data\//, JOBS], // 서버들의 데모 DB 가 읽는다
  // 서버 시험이 안내서의 코드를 돌리고, 새 앱 시험이 두 글의 코드로 앱을 만든다
  [/^demo-site\/docs\/(getting-started|guides\/pivot-panel)\.md$/, ["frontend", "server", "fresh-app"]],
  [/^demo-site\/docs\//, ["frontend", "server"]],
  [/^(README\.md$|demo-site\/|stories\/|\.storybook\/|tests\/(api|perf|scripts|site|table)\/)/, ["frontend"]],
  [/^tests\/consumer\//, ["frontend", "fresh-app"]],
  [/^(packages\/|theme\.css$|touch\.css$)/, ["frontend", "fresh-app", "contract"]],
  // 문서 사이트가 서버의 예제와 README 를 글자 그대로 보여 준다
  [/^servers\/python\/(examples\/|README\.md$)/, ["server", "contract", "conformance", "frontend"]],
  [/^servers\/python\//, ["server", "contract", "conformance"]],
  ...["node", "java", "rust"].flatMap((name) => [
    [new RegExp(`^servers/${name}/(examples/|README\\.md$)`), [`server-${name}`, "frontend"]],
    // 다섯 패키지의 번호가 같은지는 Python 시험이 본다
    [new RegExp(`^servers/${name}/(package\\.json|pom\\.xml|Cargo\\.toml)$`), [`server-${name}`, "server"]],
    [new RegExp(`^servers/${name}/`), [`server-${name}`]],
  ]),
];

export function jobsFor(files) {
  const picked = new Set(files.flatMap((file) => RULES.find(([pattern]) => pattern.test(file))?.[1] ?? JOBS));
  return JOBS.filter((job) => picked.has(job));
}

/** 설치할 번호를 적는 파일. 여기 없는 파일(시험 · 제품 코드)은 번호 한 글자만 바뀌어도 바뀐 것이다. */
const RELEASE_FILES = new RegExp(`^(${[
  "README\\.md", "package(-lock)?\\.json", "packages/registry/shadcn/README\\.md",
  "demo-site/(README\\.md|llmsStart\\.md|llms\\.ts|docs/.+\\.md|src/(Landing|SiteDocs)\\.tsx|src/examples/_frame/appCode\\.ts)",
  "servers/(python|node|java|rust)/(README\\.md|package(-lock)?\\.json|pom\\.xml|Cargo\\.(toml|lock)|pyproject\\.toml|uv\\.lock)",
  "servers/python/(examples/app|src/kokotable_server/__init__)\\.py",
].join("|")})$`);

/** 우리 이름 없이 번호만 적는 자리 */
const NAMELESS = {
  "demo-site/llms.ts": 'return { version: "',
  "demo-site/docs/server/README.md": "`@v",
  "servers/python/src/kokotable_server/__init__.py": '__version__ = "',
};

/** 우리 패키지의 번호만 달라졌나. 우리 이름 뒤에 처음 나오는 번호와 바로 다음 줄의 `version` 만 친다 — 남의 패키지가 같은 번호일 수 있다. */
export function onlyVersion(file, before, after, from, to) {
  if (from === to || !RELEASE_FILES.test(file)) return false;
  const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const heads = ["\\bkokotable(?:-server)?\\b[^\\n\\d]*", "\\bkokotable(?:-server)?\\b[^\\n]*\\n[^\\n]*\\bversion\\b[^\\n\\d]*"];
  if (NAMELESS[file]) heads.push(escape(NAMELESS[file]));
  const pattern = new RegExp(`(${heads.join("|")})${escape(from)}(?![\\d.]*\\d)`, "gi");
  return before.replace(pattern, (_, head) => head + to) === after;
}

function main(greens) {
  const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] });
  const base = greens.find((sha) => {
    try { git("merge-base", "--is-ancestor", sha, "HEAD"); return true; } catch { return false; }
  });
  if (!base) return { base, jobs: JOBS };
  const versionAt = (commit) => JSON.parse(git("show", `${commit}:package.json`)).version;
  const [from, to] = [versionAt(base), versionAt("HEAD")];
  const list = (...filter) => git("diff", "--name-only", "--no-renames", "-z", ...filter, base, "HEAD").split("\0").filter(Boolean);
  const bumped = new Set(list("--diff-filter=M").filter((file) =>
    onlyVersion(file, git("show", `${base}:${file}`), git("show", `HEAD:${file}`), from, to)));
  const jobs = new Set(jobsFor(list().filter((file) => !bumped.has(file))));
  if (from !== to) jobs.add("server"); // 다섯 패키지의 번호가 함께 올랐는지
  return { base, jobs: JOBS.filter((job) => jobs.has(job)) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { base, jobs } = main(process.argv.slice(2));
  console.log(`기준: ${base ?? "없음 — 전부"}\n돌릴 잡: ${jobs.join(" · ") || "없음"}`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `jobs=${JSON.stringify(jobs)}\n`);
}
