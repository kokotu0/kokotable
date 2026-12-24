#!/usr/bin/env node
// 설치·빌드로 생긴 로컬 폴더는 제외하고 Git에 올라갈 서버 트리 전체를 대조한다.
import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, readFileSync } from "node:fs";
import { join, posix } from "node:path";
import { fileURLToPath } from "node:url";

const extensions = { python: "py", node: "ts", rust: "rs" };
if (process.argv.includes("--java")) extensions.java = "java";

// 어느 한 서버를 기준으로 삼으면 모두에서 빠진 기능을 놓친다.
const roles = {
  "": "request table limits serialize errors",
  query: "builder expression scope sorting pagination",
  "query/filters": "common column global_search boolean date linear list number relation text",
  "query/grouping": "aggregate group",
  pivot: "builder types transforms date number",
};
const expected = new Set(Object.entries(roles).flatMap(([dir, names]) =>
  names.split(" ").map(name => posix.join(dir, name))));

// 패키지 진입점, 이전 import 연결, 스키마 추출, DB와 HTTP 어댑터, Python 에만 있는 열 표시 · 관계 나무 · 저장만 예외다.
const plumbing = {
  python: [
    ...Object.keys(roles).map(dir => posix.join(dir, "__init__.py")),
    "_compat.py", "contract.py", "fastapi.py", "marks.py", "records.py", "sqlite_compat.py", "tree.py",
    // 서버 안 도우미 — 필터 값 바꾸기, 묶기 변환 식(Node · Java 는 group 안에 둔다)
    "query/filters/coerce.py", "query/grouping/transforms.py",
  ],
  node: ["index.ts", "dialect.ts"],
  rust: ["lib.rs", "query/mod.rs", "query/filters/mod.rs", "db.rs", "axum.rs", "query/grouping/transforms.rs"],
  java: ["Options.java", "TableQuery.java"],
};

function role(server, path) {
  const { dir, name } = posix.parse(path);
  if (server !== "java") return posix.join(dir, name);
  let key = name.replace(/([a-z])([A-Z])/g, "$1_$2").toLowerCase();
  if (dir === "query/filters") key = key.replace(/_filter$/, "");
  if (dir === "pivot") key = key.replace(/^(date|number)_transform$/, "$1");
  return posix.join(dir, key);
}

// 패키지 소스가 시작하는 폴더. 언어의 관례를 따르므로 서버마다 다르다.
const roots = { python: "src/kokotable_server/", node: "src/", rust: "src/", java: "src/io/kokotable/server/" };

const required = new Set([
  "src/query/filters",
  "src/query/grouping",
  "src/pivot",
  "tests",
  "examples/demo_shop",
  "examples/conformance",
  "scripts",
]);
const trees = new Map();

function missing(server, path) {
  console.error(`서버 구조 불일치 — servers/${server}/${path} 없음`);
  process.exitCode = 1;
}

for (const [server, ext] of Object.entries(extensions)) {
  const cwd = fileURLToPath(new URL(`../servers/${server}/`, import.meta.url));
  const files = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
    cwd,
    encoding: "utf8",
  }).split("\0").filter(file => file && existsSync(join(cwd, file)));

  const root = roots[server];
  const found = new Map();
  for (const file of files) {
    if (!file.startsWith("src/")) continue;
    const path = file.startsWith(root) ? file.slice(root.length) : file;
    if (plumbing[server].includes(path)) continue;
    const key = role(server, path);
    let error;
    if (!file.endsWith("." + ext) || !expected.has(key)) error = "예상 밖 파일";
    else if (found.has(key)) error = `역할 중복 (${found.get(key)})`;
    else if (!lstatSync(join(cwd, file)).isFile()) error = "일반 파일 아님";
    else if (!readFileSync(join(cwd, file), "utf8").trim()) error = "빈 구현";
    if (error) {
      console.error(`서버 구조 불일치 — servers/${server}/${file} ${error}`);
      process.exitCode = 1;
    } else {
      found.set(key, path);
    }
  }
  for (const key of expected) {
    if (!found.has(key)) missing(server, root + key);
  }

  const dirs = new Set(files.map((file) => posix.dirname(file.startsWith(root) ? "src/" + file.slice(root.length)
    : file.replace(/^tests\/io\/kokotable\/server\//, "tests/")))); // Java 시험은 패키지 안 멤버를 써서 같은 패키지 폴더에 있다
  for (const dir of dirs) required.add(dir);
  trees.set(server, dirs);
}

for (const [server, dirs] of trees) {
  for (const dir of required) {
    if (!dirs.has(dir)) missing(server, dir.replace(/^src\//, roots[server]));
  }
}
if (!process.exitCode) console.log(`서버 폴더 ${required.size}개 · 기능 파일 ${expected.size}개 일치 — ${[...trees.keys()].join(", ")}`);
