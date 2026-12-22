/**
 * dist 의 상대 specifier 에 `.js` 를 붙이는 스크립트(`fix-esm-extensions.mjs`).
 * moduleResolution nodenext 인 앱은 확장자 없는 상대 경로를 못 찾으므로, 놓치는 꼴이 하나라도 있으면 그 import·보강이 사라진다.
 */
import { describe, expect, it } from "vitest";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fixDir, rewriteSpecifiers } from "../../scripts/fix-esm-extensions.mjs";

const addJs = (spec: string) => (/\.js$/.test(spec) ? spec : `${spec}.js`);

describe("rewriteSpecifiers", () => {
  it("import · export · 동적 import · 부수 import 를 고친다", () => {
    const src = [
      `import { a } from "./a";`,
      `import type { B } from '../b';`,
      `export * from "./c";`,
      `export { d } from "./d";`,
      `const e = await import("./e");`,
      `import "./f";`,
    ].join("\n");
    const { text, count } = rewriteSpecifiers(src, addJs);
    expect(count).toBe(6);
    expect(text).toBe(
      [
        `import { a } from "./a.js";`,
        `import type { B } from '../b.js';`,
        `export * from "./c.js";`,
        `export { d } from "./d.js";`,
        `const e = await import("./e.js");`,
        `import "./f.js";`,
      ].join("\n"),
    );
  });

  it("상대 경로의 declare module 도 고친다", () => {
    const src = `declare module "../../types/filterKind" {\n  interface FilterKindRegistry { text: 1 }\n}`;
    const { text, count } = rewriteSpecifiers(src, addJs);
    expect(count).toBe(1);
    expect(text).toContain(`declare module "../../types/filterKind.js" {`);
  });

  it("`..` · `.` 처럼 폴더만 가리키는 것도 넘긴다(.d.ts 의 `import(\"..\").X`)", () => {
    const seen: string[] = [];
    rewriteSpecifiers(`type A = import("..").A;\nexport * from ".";`, (spec) => (seen.push(spec), spec));
    expect(seen).toEqual(["..", "."]);
  });

  it("패키지 이름·이미 확장자가 있는 것은 그대로 둔다", () => {
    const src = [`declare module "kokotable" {}`, `import x from "react";`, `import y from "./y.js";`].join("\n");
    const { text, count } = rewriteSpecifiers(src, addJs);
    expect(count).toBe(0);
    expect(text).toBe(src);
  });
});

describe("fixDir", () => {
  it("dist 꼴 폴더의 .d.ts 보강을 실제 파일(.js · /index.js)에 맞춘다", () => {
    const root = mkdtempSync(path.join(tmpdir(), "fix-esm-"));
    try {
      mkdirSync(path.join(root, "types"));
      mkdirSync(path.join(root, "filters/kinds"), { recursive: true });
      writeFileSync(path.join(root, "types/filterKind.js"), "export {};\n");
      writeFileSync(path.join(root, "types/filterKind.d.ts"), "export interface FilterKindRegistry {}\n");
      mkdirSync(path.join(root, "util"));
      writeFileSync(path.join(root, "util/index.js"), "export {};\n");
      const dts = path.join(root, "filters/kinds/index.d.ts");
      writeFileSync(path.join(root, "filters/index.js"), "export {};\n");
      // `../` 는 폴더 — 옆에 같은 이름의 .js(`filters.js`)가 있어도 `../.js` 가 되면 안 된다
      writeFileSync(path.join(root, "filters.js"), "export {};\n");
      writeFileSync(path.join(root, "filters/kinds/slash.d.ts"), `export * from "../";\n`);
      writeFileSync(
        dts,
        `import "../../util";\ntype P = import("..").P;\ndeclare module "../../types/filterKind" {\n  interface FilterKindRegistry { text: 1 }\n}\n`,
      );
      expect(fixDir(root).edits).toBe(4);
      expect(readFileSync(path.join(root, "filters/kinds/slash.d.ts"), "utf8")).toBe(`export * from "../index.js";\n`);
      const out = readFileSync(dts, "utf8");
      expect(out).toContain(`import("../index.js").P`);
      expect(out).toContain(`import "../../util/index.js";`);
      expect(out).toContain(`declare module "../../types/filterKind.js" {`);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
