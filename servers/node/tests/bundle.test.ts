// 묶음에 React 와 화면 패키지의 파일이 없다 — 서버는 자기 규칙을 따로 가진다.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { expect, it } from "vitest";

const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPO_ROOT = path.resolve(PACKAGE_ROOT, "../..");

async function bundle() {
  const result = await build({
    entryPoints: [path.join(PACKAGE_ROOT, "src/index.ts")],
    bundle: true,
    write: false,
    platform: "node",
    format: "esm",
    metafile: true,
    // tsup.config.ts 와 같은 바깥 의존성 — 계약 스키마는 묶인다
    external: ["kysely", "ajv", "ajv/*", "better-sqlite3", "pg"],
    logLevel: "silent",
  });
  return result;
}

it("패키지에 저장소와 같은 LICENSE 가 실린다", () => {
  // npm 은 패키지 폴더의 LICENSE 를 `files` 에 적지 않아도 싣는다
  expect(readFileSync(path.join(PACKAGE_ROOT, "LICENSE"), "utf8")).toBe(readFileSync(path.join(REPO_ROOT, "LICENSE"), "utf8"));
});

it("묶음에 react 를 부르는 곳이 없다", async () => {
  const result = await bundle();
  const code = result.outputFiles.map((file) => file.text).join("\n");
  expect(code).not.toMatch(/from\s+["'](react|react-dom|@tanstack\/[^"']+|@mui\/[^"']+)["']/);
  expect(code).not.toMatch(/require\(["'](react|react-dom)["']\)/);
  const imports = Object.values(result.metafile.outputs).flatMap((output) => output.imports.map((entry) => entry.path));
  expect(imports.filter((name) => /^(react|react-dom|@tanstack|@mui|@emotion|kokotable)/.test(name))).toEqual([]);
});

it("묶음에 packages 의 파일이 없다", async () => {
  const result = await bundle();
  const coreInputs = Object.keys(result.metafile.inputs)
    .map((input) => path.relative(REPO_ROOT, path.resolve(process.cwd(), input)))
    .filter((input) => input.startsWith("packages/"));
  expect(coreInputs).toEqual([]);
  // 계약 스키마도 묶음 안에 있다 — 배포물이 저장소 파일을 따로 읽지 않는다
  expect(Object.keys(result.metafile.inputs).some((input) => input.endsWith("contract/table-request.schema.json"))).toBe(true);
});
