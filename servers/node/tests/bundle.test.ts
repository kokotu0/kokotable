// 묶음에 React 가 없다 — 이 패키지는 npm `kokotable`(React 필수 peer)에 기대지 않고 코어의 규칙 파일만 빌드 때 묶는다.
// 코어 쪽 파일이 React · @tanstack 을 끌고 오기 시작하면 여기서 막힌다(src/query/filters/common.ts 의 import 를 순수 파일로 바꾼다).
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
    // tsup.config.ts 와 같은 바깥 의존성 — 나머지(코어 규칙 · 계약 스키마)는 묶인다
    external: ["kysely", "ajv", "ajv/*", "better-sqlite3", "pg"],
    logLevel: "silent",
  });
  return result;
}

it("묶음에 react 를 부르는 곳이 없다", async () => {
  const result = await bundle();
  const code = result.outputFiles.map((file) => file.text).join("\n");
  expect(code).not.toMatch(/from\s+["'](react|react-dom|@tanstack\/[^"']+|@mui\/[^"']+)["']/);
  expect(code).not.toMatch(/require\(["'](react|react-dom)["']\)/);
  const imports = Object.values(result.metafile.outputs).flatMap((output) => output.imports.map((entry) => entry.path));
  expect(imports.filter((name) => /^(react|react-dom|@tanstack|@mui|@emotion|kokotable)/.test(name))).toEqual([]);
});

it("코어에서는 필터 규칙 · 연산자 표 · 값 읽기 파일만 묶는다", async () => {
  const result = await bundle();
  const coreInputs = Object.keys(result.metafile.inputs)
    .map((input) => path.relative(REPO_ROOT, path.resolve(process.cwd(), input)))
    .filter((input) => input.startsWith("packages/"));
  expect(coreInputs.length).toBeGreaterThan(0);
  for (const input of coreInputs) {
    expect(input).toMatch(/^packages\/core\/src\/(filters\/[a-z]+\.ts|types\/operators\.ts|utils\/(compare|getValue)\.ts)$/);
  }
  // 계약 스키마도 묶음 안에 있다 — 배포물이 저장소 파일을 따로 읽지 않는다
  expect(Object.keys(result.metafile.inputs).some((input) => input.endsWith("contract/table-request.schema.json"))).toBe(true);
});
