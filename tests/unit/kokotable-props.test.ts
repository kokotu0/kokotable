/**
 * 1.0 codemod(`kokotable-props.mjs`) — 0.x 의 import 를 1.0 공개 이름으로 고치는지.
 * 이미 정해진 바꿈(이름 셋 가르기, kokotable/engine 으로 옮긴 이름, 없어진 mui 도우미 경고, 행의 칸을 row 묶음으로,
 * 열 · 셀 정의의 옛 꼴)과 경우 목록(`props-cases.json`)을 돌린다 — 목록에서 아직 바꿈이 없는 경우는 todo 로 남는다.
 */
import { describe, expect, it } from "vitest";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ENGINE, MOVED_TO_ENGINE, REMOVED, TRANSFORMS, runCodemod, transformMarkdown, transformSource } from "../../scripts/codemod/kokotable-props.mjs";

interface PropsCase { plan: string; name: string; old: string; new: string; note?: string; transform?: string }
const PROPS_CASES: PropsCase[] = JSON.parse(
  readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "../../scripts/codemod/props-cases.json"), "utf8"),
).cases;

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const apiList = (name: string) =>
  readFileSync(path.join(ROOT, "tests/api", name), "utf8").split("\n").map((s) => s.trim()).filter((s) => s && !s.startsWith("#"));

// 앞의 시험은 1.0 빌더 꼴(h.text(…).setX(…))이 목표였다 — 그 뒤의 객체 열 · 표 훅 바꿈은 따로 시험한다
const NEXT_STEP = new Set(["object-columns", "table-hook", "flatten-options"]);
const BUILDER_ERA = TRANSFORMS.map((t) => t.name).filter((n) => !NEXT_STEP.has(n));
const run = (src: string, file = "a.ts", only?: string[]) => transformSource(src, file, { only: only ?? BUILDER_ERA });
const fix = (src: string, file = "a.ts", only?: string[]) => run(src, file, only).text;

describe("이름이 두 뜻이던 셋", () => {
  it("kokotable 의 FilterInput 을 FilterProps 으로, 쓰는 곳까지", () => {
    const src = [
      `import { FilterInput, createColumnHelper } from "kokotable";`,
      `const f: FilterInput = { id: "a", value: 1 };`,
      `function g(x: FilterInput[]): FilterInput | undefined { return x[0]; }`,
      `const o = { FilterInput: 1 };`,
    ].join("\n");
    expect(fix(src, "a.ts", ["rename-split-names"])).toBe(
      [
        `import { FilterProps, createColumnHelper } from "kokotable";`,
        `const f: FilterProps = { id: "a", value: 1 };`,
        `function g(x: FilterProps[]): FilterProps | undefined { return x[0]; }`,
        // 같은 이름의 속성은 import 와 상관없다
        `const o = { FilterInput: 1 };`,
      ].join("\n"),
    );
  });

  it("별칭으로 가져온 것은 가져오는 이름만 바꾼다", () => {
    expect(fix(`import type { FilterInput as FI } from "kokotable";\nlet a: FI;`)).toBe(
      `import type { FilterProps as FI } from "kokotable";\nlet a: FI;`,
    );
  });

  it("kokotable/mui 의 FilterInput(컴포넌트)은 그대로", () => {
    const src = `import { FilterInput } from "kokotable/mui";\nexport const X = () => <FilterInput />;`;
    expect(run(src, "a.tsx").changed).toBe(false);
  });

  it("새 이름이 파일에 이미 있으면 별칭으로 가져온다", () => {
    const src = `import { FilterInput } from "kokotable";\ntype FilterProps = string;\nlet a: FilterInput;`;
    expect(fix(src)).toBe(
      `import { FilterProps as FilterInput } from "kokotable";\ntype FilterProps = string;\nlet a: FilterInput;`,
    );
  });

  it("kokotable/mui 의 headerMetaOf · HeaderMeta — 부르는 곳, 줄인 속성, 다시 내보내기", () => {
    const src = [
      `import { headerMetaOf, type HeaderMeta } from "kokotable/mui";`,
      `const m: HeaderMeta | undefined = headerMetaOf(col);`,
      `const helpers = { headerMetaOf };`,
      `function local() { const headerMetaOf = 1; return headerMetaOf; }`,
      `export { headerMetaOf };`,
    ].join("\n");
    expect(fix(src)).toBe(
      [
        `import { headerDefOf, type HeaderDefMeta } from "kokotable/mui";`,
        `const m: HeaderDefMeta | undefined = headerDefOf(col);`,
        `const helpers = { headerMetaOf: headerDefOf };`,
        // 가린 지역 이름은 건드리지 않는다
        `function local() { const headerMetaOf = 1; return headerMetaOf; }`,
        // 이 파일이 내보내는 이름은 그대로
        `export { headerDefOf as headerMetaOf };`,
      ].join("\n"),
    );
  });

  it("다시 내보내기·이름공간 import", () => {
    const src = [
      `export { HeaderMeta, headerMetaOf as hm } from "kokotable/mui";`,
      `import * as KM from "kokotable/mui";`,
      `const a: KM.HeaderMeta = KM.headerMetaOf(c);`,
    ].join("\n");
    expect(fix(src)).toBe(
      [
        `export { HeaderDefMeta as HeaderMeta, headerDefOf as hm } from "kokotable/mui";`,
        `import * as KM from "kokotable/mui";`,
        `const a: KM.HeaderDefMeta = KM.headerDefOf(c);`,
      ].join("\n"),
    );
  });

  it("타입 자리의 import(\"…\").이름 도 바꾼다", () => {
    expect(fix(`type A = import("kokotable").FilterInput;\ntype B = import("kokotable/mui").HeaderMeta;`)).toBe(
      `type A = import("kokotable").FilterProps;\ntype B = import("kokotable/mui").HeaderDefMeta;`,
    );
  });

  it("./ 로 시작하는 파일 이름·윈도 경로도 쓰는 곳까지 바꾼다(이름공간의 다른 객체는 건드리지 않음)", () => {
    const src = `import { FilterInput } from "kokotable";\nlet a: FilterInput;`;
    const want = `import { FilterProps } from "kokotable";\nlet a: FilterProps;`;
    expect(fix(src, "./src/a.ts")).toBe(want);
    expect(fix(src, "C:\\x\\a.ts")).toBe(want);
    const ns = `import * as KM from "kokotable/mui";\nconst obj = { headerMetaOf() {} };\nobj.headerMetaOf();`;
    expect(run(ns, "./a.ts").changed).toBe(false);
  });

  it("export * 는 고치지 않고 알린다", () => {
    const { changed, warnings } = run(`export * from "kokotable/mui";\n`);
    expect(changed).toBe(false);
    expect(warnings.map((w) => [w.transform, w.line])).toEqual([
      ["rename-split-names", 1],
      ["warn-removed", 1],
    ]);
  });
});

describe("kokotable/engine 으로 옮긴 이름", () => {
  it("코어의 headerMetaOf 는 이름 그대로 engine 으로(mui 의 것과 다름)", () => {
    expect(fix(`import { headerMetaOf } from "kokotable";`)).toBe(`import { headerMetaOf } from "kokotable/engine";`);
  });

  it("모두 옮긴 import 는 모듈만 바꾼다 — 따옴표·세미콜론 그대로", () => {
    expect(fix(`import { matchText, linkOf } from 'kokotable'`)).toBe(`import { matchText, linkOf } from 'kokotable/engine'`);
  });

  it("섞인 import 는 나눠 바로 아래에 engine import 를 둔다", () => {
    const src = `import { createColumnHelper, matchText, type LinkMeta, defineTable as dt, linkOf as sl } from "kokotable";\nfoo();`;
    expect(fix(src)).toBe(
      [
        `import { createColumnHelper, defineTable as dt } from "kokotable";`,
        `import { matchText, type LinkMeta, linkOf as sl } from "kokotable/engine";`,
        `foo();`,
      ].join("\n"),
    );
  });

  it("import type 은 import type 으로 옮긴다", () => {
    expect(fix(`import type { ColumnMeta, EditMeta } from "kokotable";`)).toBe(
      `import type { ColumnMeta } from "kokotable";\nimport type { EditMeta } from "kokotable/engine";`,
    );
  });

  it("이미 있는 engine import 에 합친다, 다 옮긴 import 는 지운다", () => {
    const src = [
      `import { defineTable, matchText } from "kokotable";`,
      `import { linkOf } from "kokotable";`,
      `import { editOf } from "kokotable/engine";`,
      `run();`,
    ].join("\n");
    expect(fix(src)).toBe(
      [`import { defineTable } from "kokotable";`, `import { editOf, matchText, linkOf } from "kokotable/engine";`, `run();`].join("\n"),
    );
  });

  it("여러 줄 import 는 여러 줄 꼴을 지킨다", () => {
    const src = [`import {`, `  defineTable,`, `  matchText,`, `  createColumnHelper,`, `} from "kokotable";`].join("\n");
    expect(fix(src)).toBe(
      [`import {`, `  defineTable,`, `  createColumnHelper,`, `} from "kokotable";`, `import { matchText } from "kokotable/engine";`].join("\n"),
    );
  });

  it("첫 이름이 import { 줄에 있는 여러 줄 꼴, 목록 안 주석도 지킨다", () => {
    expect(fix(`import { defineTable, matchText,\n  createColumnHelper } from "kokotable";`)).toBe(
      `import { defineTable, createColumnHelper } from "kokotable";\nimport { matchText } from "kokotable/engine";`,
    );
    const src = [`import {`, `  // core`, `  defineTable,`, `  createColumnHelper, // helper`, `  matchText,`, `} from "kokotable";`].join("\n");
    expect(fix(src)).toBe(
      [`import {`, `  // core`, `  defineTable,`, `  createColumnHelper, // helper`, `} from "kokotable";`, `import { matchText } from "kokotable/engine";`].join("\n"),
    );
  });

  it("타입 자리의 import(\"kokotable\").옮긴이름 은 engine 으로", () => {
    expect(fix(`type L = import("kokotable").LinkMeta;\ntype T = import("kokotable").TableDefinition;`)).toBe(
      `type L = import("kokotable/engine").LinkMeta;\ntype T = import("kokotable").TableDefinition;`,
    );
  });

  it("export { … } from 도 나눈다", () => {
    expect(fix(`export { defineTable, runClientQuery } from "kokotable";`)).toBe(
      `export { defineTable } from "kokotable";\nexport { runClientQuery } from "kokotable/engine";`,
    );
    expect(fix(`export type { LinkMeta } from "kokotable";`)).toBe(`export type { LinkMeta } from "kokotable/engine";`);
  });

  it("FilterInput 은 kokotable 에 남는 FilterProps 이 된다(가르기가 먼저)", () => {
    expect(fix(`import { FilterInput, matchColumnFilter } from "kokotable";\nlet f: FilterInput;`)).toBe(
      `import { FilterProps } from "kokotable";\nimport { matchColumnFilter } from "kokotable/engine";\nlet f: FilterProps;`,
    );
  });

  it("고칠 수 없는 곳은 알린다 — 이름공간 · export * · 보강 · 동적 import", () => {
    const src = [
      `import * as K from "kokotable";`,
      `K.defineTable({}); K.matchText("a", "b");`,
      `export * from "kokotable";`,
      `declare module "kokotable" { interface LinkMeta { x: 1 } interface FilterKindRegistry {} }`,
      `const m = await import("kokotable");`,
      `export * as KT from "kokotable";`,
    ].join("\n");
    const { changed, warnings } = run(src, "a.ts", ["move-to-engine"]);
    expect(changed).toBe(false);
    expect(warnings.map((w) => w.line).sort()).toEqual([2, 3, 4, 5, 6]);
    expect(warnings.find((w) => w.line === 2)?.message).toContain("K.matchText");
  });

  it("옮긴 이름 목록이 지금 공개 이름 목록과 맞는다 — engine 에 있고 kokotable 에는 없다", () => {
    const engine = new Set(apiList("kokotable-engine.txt"));
    const core = new Set(apiList("kokotable.txt"));
    expect(MOVED_TO_ENGINE.size).toBe(228);
    // 옮긴 뒤 1.0 에서 없앤 이름(옛 단계 세터)은 목록에 남고 경고만 받는다
    const removed = new Set<string>(REMOVED[ENGINE]);
    for (const name of MOVED_TO_ENGINE) {
      if (removed.has(name)) {
        expect(engine.has(name), `${name} 은 1.0 에서 없앴는데 kokotable/engine 에 있음`).toBe(false);
        continue;
      }
      expect(engine.has(name), `${name} 이 kokotable/engine 에 없음`).toBe(true);
      expect(core.has(name), `${name} 이 kokotable 에 남아 있음`).toBe(false);
    }
  });
});

describe("없어진 mui 도우미", () => {
  it("고치지 않고 알린다", () => {
    const { changed, warnings } = run(`import { pinnedSx, TableScreen } from "kokotable/mui";`);
    expect(changed).toBe(false);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]!.message).toContain("pinnedSx");
  });

  it("이름공간·export * 로 쓴 것도 알린다", () => {
    const src = `import * as M from "kokotable/mui";\nM.pinnedSx;\nexport * from "kokotable/mui";`;
    const { warnings } = run(src, "a.ts", ["warn-removed"]);
    expect(warnings.map((w) => w.line)).toEqual([2, 3]);
  });
});

describe("돌리기", () => {
  it("두 번 돌려도 한 번 돌린 것과 같다", () => {
    const src = [
      `import { FilterInput, matchText, defineTable } from "kokotable";`,
      `import { headerMetaOf } from "kokotable/mui";`,
      `let f: FilterInput; headerMetaOf(c); matchText("a", "b");`,
    ].join("\n");
    const once = fix(src);
    expect(once).not.toBe(src);
    expect(fix(once)).toBe(once);
  });

  it("kokotable 과 상관없는 파일은 그대로", () => {
    const src = `import { FilterInput } from "other";\nlet a: FilterInput;`;
    expect(run(src).changed).toBe(false);
  });

  it("JSX · JS 파일도 읽는다", () => {
    expect(fix(`import { linkOf } from "kokotable";\nexport const A = () => <div>{linkOf(c)}</div>;`, "a.jsx")).toBe(
      `import { linkOf } from "kokotable/engine";\nexport const A = () => <div>{linkOf(c)}</div>;`,
    );
  });

  it("모르는 바꿈 이름은 막는다", () => {
    expect(() => run("", "a.ts", ["nope"])).toThrow(/모르는 바꿈/);
    expect(TRANSFORMS.map((t) => t.name)).toEqual([
      "rename-split-names", "move-to-engine", "warn-removed", "move-row-bundle",
      "rename-types", "rename-presets", "builder-methods", "free-setters", "warn-column-props", "array-operators",
      "object-columns", "table-hook", "flatten-options",
    ]);
  });

  it("폴더를 훑어 고친다 — node_modules 는 빼고, --dry 는 쓰지 않는다", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "codemod-"));
    try {
      mkdirSync(path.join(dir, "src"));
      mkdirSync(path.join(dir, "node_modules/x"), { recursive: true });
      const a = path.join(dir, "src/a.ts");
      const skipped = path.join(dir, "node_modules/x/b.ts");
      const plain = path.join(dir, "src/c.ts");
      writeFileSync(a, `import { linkOf } from "kokotable";\n`);
      writeFileSync(skipped, `import { linkOf } from "kokotable";\n`);
      writeFileSync(plain, `export const c = 1;\n`);

      const dry = runCodemod([dir], { dry: true });
      expect(dry.changed).toEqual([a]);
      expect(dry.scanned).toBe(2);
      expect(readFileSync(a, "utf8")).toBe(`import { linkOf } from "kokotable";\n`);

      runCodemod([dir]);
      expect(readFileSync(a, "utf8")).toBe(`import { linkOf } from "kokotable/engine";\n`);
      expect(readFileSync(skipped, "utf8")).toBe(`import { linkOf } from "kokotable";\n`);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("배열 연산자", () => {
  it("한 목록 안의 arrIncludes · arrIncludesSome 은 inArray 하나로, 이미 있는 inArray 와도 겹치지 않게", () => {
    const src = `x({ columnFilterFns: { tags: 'arrIncludes' }, ops: ["equals", "arrIncludes", "inArray", "arrIncludesSome"] })`;
    expect(fix(src, "a.ts", ["array-operators"])).toBe(
      `x({ columnFilterFns: { tags: 'inArray' }, ops: ["equals", "inArray"] })`,
    );
  });
});

describe("경우 목록(props-cases.json)", () => {
  for (const c of PROPS_CASES) {
    const title = `${c.plan} · ${c.name}`;
    if (!c.transform) {
      it.todo(title);
      continue;
    }
    const transform = c.transform;
    const unfixable = c.note?.includes("고칠 수 없음") ?? false;
    const warns = c.note?.includes("경고") ?? false;
    it(title, () => {
      const result = run(c.old, "a.tsx", [transform]);
      if (unfixable) {
        expect(result.changed).toBe(false);
      } else {
        expect(result.text).toBe(c.new);
        // 고친 글을 다시 돌려도 그대로
        expect(run(result.text, "a.tsx", [transform]).text).toBe(result.text);
      }
      expect(result.warnings.length > 0).toBe(warns);
    });
  }
});

describe("12월 중간판 옵션을 1.0 으로 편다 (flatten-options)", () => {
  it("row 묶음 · initial 의 엔진 모양 · tableOptions · fieldErrors · features 옛 이름", () => {
    const src = `const t = useKokoTable({ getRows, columns, row: { id: (r) => String(r.idx), numbers: true, actions: { render } }, tableOptions: { enableSorting: false }, initial: { pagination: { pageIndex: 0, pageSize: 30 }, sorting: [{ id: "created_at", desc: true }, { id: "idx" }], columnFilters: [{ id: "status", value: ["대기"] }], globalFilter: "x", grouping: ["region"] }, fieldErrors, features: { filterStatus: true, virtualize: true } });`;
    const r = run(src, "a.tsx", ["flatten-options"]);
    expect(r.text).toBe(`const t = useKokoTable({ getRows, columns, rowId: (r) => String(r.idx), rowNumbers: true, rowActions: { render }, tanstack: { enableSorting: false }, initial: { page: 0, pageSize: 30, sort: ["-created_at", "idx"], filters: { status: ["대기"] }, search: "x", groupBy: ["region"] }, cellErrors: fieldErrors, features: { appliedFilters: true, virtualize: true } });`);
    expect(r.warnings.map((w) => w.message.split(" — ")[0])).toEqual(["fieldErrors → cellErrors", "features.virtualize"]);
    expect(run(r.text, "a.tsx", ["flatten-options"]).text).toBe(r.text);
  });

  it("defineTable 부터 한 번에 — 형 인자 없는 정의도 row 묶음을 거쳐 펴진다, 글자가 아닌 sorting 은 알린다", () => {
    const src = [
      `import { defineTable } from "kokotable";`,
      `const def = defineTable({ getRows, columns, getRowId: (r) => r.id, initial: { sorting } });`,
    ].join("\n");
    const r = run(src, "a.tsx", ["move-row-bundle", "table-hook", "flatten-options"]);
    expect(r.text.split("\n").at(-1)).toBe(`const def = { getRows, columns, rowId: (r) => r.id, initial: { sorting } };`);
    expect(r.warnings.some((w) => w.message.startsWith("initial.sorting"))).toBe(true);
  });
});

describe("행의 칸을 row 묶음으로", () => {
  it("features 의 다른 칸은 남기고, 여러 줄 정의는 row 를 여러 줄로 쓴다", () => {
    const src = [
      `import { defineTable } from "kokotable";`,
      `const t = defineTable<Order>({`,
      `  key: "orders",`,
      `  columns,`,
      `  features: {`,
      `    density: "compact",`,
      `    rowNumbers: true,`,
      `    selection: { multi: false, selectOnRowClick: true, selectAll: false, canSelect: (row) => !row.original.locked },`,
      `  },`,
      `});`,
    ].join("\n");
    expect(fix(src, "a.tsx", ["move-row-bundle"])).toBe(
      [
        `import { defineTable } from "kokotable";`,
        `const t = defineTable<Order>({`,
        `  key: "orders",`,
        `  columns,`,
        `  row: {`,
        `    numbers: true,`,
        `    select: { multi: false, onRowClick: true, selectAll: false, can: (row) => !row.original.locked },`,
        `  },`,
        `  features: {`,
        `    density: "compact",`,
        `  },`,
        `});`,
      ].join("\n"),
    );
  });

  it("별칭 · 이름공간 import 로 부른 defineTable 도, 줄인 속성 getRowId 도", () => {
    expect(fix(`import { defineTable as dt } from "kokotable";\nconst t = dt({ key: "a", columns, getRowId });`, "a.ts", ["move-row-bundle"]))
      .toBe(`import { defineTable as dt } from "kokotable";\nconst t = dt({ key: "a", columns, row: { id: getRowId } });`);
    expect(fix(`import * as K from "kokotable";\nconst t = K.defineTable({ key: "a", columns, features: { selection: true } });`, "a.ts", ["move-row-bundle"]))
      .toBe(`import * as K from "kokotable";\nconst t = K.defineTable({ key: "a", columns, row: { select: true } });`);
  });

  it("이미 row 가 있거나 kokotable 의 defineTable 이 아니면 고치지 않는다", () => {
    const both = `import { defineTable } from "kokotable";\nconst t = defineTable({ key: "a", columns, row: { numbers: true }, getRowId });`;
    const r = run(both, "a.ts", ["move-row-bundle"]);
    expect(r.changed).toBe(false);
    expect(r.warnings).toHaveLength(1);
    expect(run(`import { defineTable } from "other";\nconst t = defineTable({ getRowId });`, "a.ts", ["move-row-bundle"]).changed).toBe(false);
  });
});

describe("열 · 셀 정의의 옛 꼴", () => {
  it("모든 바꿈을 차례로 — 프리셋 이름이 먼저 바뀌어 세터가 props 로 접히고, 배열 인자 안도 고친다", () => {
    const src = [
      `import { createColumnHelper, buildColumns } from "kokotable";`,
      `const h = createColumnHelper<Row>({ Builder });`,
      `const columns = buildColumns([`,
      `  h.ColumnIsText({ key: "status", header: "상태" }).setFilter({ options: STATUS }),`,
      `  h.ColumnIsNumber({ key: "amount", header: "금액", decimals: 0, grow: 1 }).setHeader("금액", { align: "right" }),`,
      `  ...h.ColumnIsCascade({ key: "region", header: "지역", levels: ["sido", "sigungu"], options: SIDO }),`,
      `]);`,
    ].join("\n");
    const once = run(src, "a.tsx");
    expect(once.text).toBe(
      [
        `import { createColumnHelper, buildColumns, cascade } from "kokotable";`,
        `const h = createColumnHelper<Row>();`,
        `const columns = buildColumns([`,
        `  h.text({ key: "status", header: "상태", options: STATUS }),`,
        `  h.number({ key: "amount", header: "금액", cell: { format: { decimals: 0 } } }).setHeader("금액").setAlign({ header: "right" }),`,
        `  h.text({ key: "region", header: "지역", options: cascade({ levels: ["sido", "sigungu"], items: SIDO }) }),`,
        `]);`,
      ].join("\n"),
    );
    expect(once.warnings).toEqual([]);
    // 두 번 돌려도 같다
    expect(fix(once.text, "a.tsx")).toBe(once.text);
  });

  it(".column 은 빌더임이 보일 때만 .build() — TanStack 의 header.column · cell.column 은 그대로", () => {
    const src = [
      `import type { ColumnBuilder } from "kokotable";`,
      `const b = h.text({ key: "memo", header: "메모" });`,
      `const a = b.column;`,
      `const c = h.text({ key: "n", header: "N" }).setSort(false).column;`,
      `function f(x: ColumnBuilder<Row>) { return x.column; }`,
      `const render = ({ header, cell }) => header.column.id + cell.column.id;`,
    ].join("\n");
    const out = fix(src, "a.tsx", ["builder-methods"]).split("\n");
    expect(out[2]).toBe(`const a = b.build();`);
    expect(out[3]).toBe(`const c = h.text({ key: "n", header: "N" }).setSort(false).build();`);
    expect(out[4]).toBe(`function f(x: ColumnBuilder<Row>) { return x.build(); }`);
    expect(out[5]).toBe(`const render = ({ header, cell }) => header.column.id + cell.column.id;`);
  });

  it("팩이 돌려주는 배열만 두고 알린다 — 같은 파일의 보통 열 배열은 고친다", () => {
    const src = [
      `const h = createColumnHelper<Row>().extend((self) => ({ pair: (p) => [self.ColumnIsText(p), self.ColumnIsText(p)] }));`,
      `const columns = [h.ColumnIsText({ key: "a", header: "A" }), h.ColumnIsDate({ key: "d", header: "D" })];`,
    ].join("\n");
    const r = run(src, "a.tsx", ["rename-presets"]);
    expect(r.text.split("\n")).toEqual([
      `const h = createColumnHelper<Row>().extend((self) => ({ pair: (p) => [self.ColumnIsText(p), self.ColumnIsText(p)] }));`,
      `const columns = [h.text({ key: "a", header: "A" }), h.date({ key: "d", header: "D" })];`,
    ]);
    expect(r.warnings).toHaveLength(1);
  });

  it("ColumnHelper 타입을 단 인자 헬퍼는 고치고, 팩이 다른 이름만 더한 헬퍼도 고친다", () => {
    expect(fix(`function f(h: ColumnHelper<Row>) { return h.ColumnIsText({ key: "a", header: "A" }); }`, "a.tsx", ["rename-presets"])).toBe(
      `function f(h: ColumnHelper<Row>) { return h.text({ key: "a", header: "A" }); }`,
    );
    const r = run(`function f(h: ErpColumnHelper<Row>) { return h.ColumnIsText({ key: "a", header: "A" }); }`, "a.tsx", ["rename-presets"]);
    expect(r.changed).toBe(false);
    expect(r.warnings[0]?.message).toContain("어디서 만드는지 알 수 없음");
  });

  it("여러 줄 props 는 여러 줄 꼴로, 함수 cell 은 render 로 감싸 표기를 합친다", () => {
    const src = [`h.ColumnIsNumber({`, `  key: "amount",`, `  header: "금액",`, `  currency: "KRW",`, `  editable: true,`, `  onCommit,`, `})`].join("\n");
    expect(fix(src, "a.tsx", ["rename-presets"])).toBe(
      [`h.number({`, `  key: "amount",`, `  header: "금액",`, `  cell: { format: { currency: "KRW" } },`, `  edit: { onCommit },`, `})`].join("\n"),
    );
    expect(fix(`h.ColumnIsNumber({ key: "a", header: "A", cell: renderA, decimals: 2 })`, "a.tsx", ["rename-presets"])).toBe(
      `h.number({ key: "a", header: "A", cell: { render: renderA, format: { decimals: 2 } } })`,
    );
  });

  it("다 고친 옛 세터는 import 에서 빼고, cascade 를 kokotable import 에 더한다", () => {
    const src = [
      `import { createColumnHelper } from "kokotable";`,
      `import { setDependentFilter, linkOf } from "kokotable/engine";`,
      `setDependentFilter(minor, { dependsOn: "major", isMultiSelect: false, allChildOptions: CHILDREN });`,
    ].join("\n");
    expect(fix(src, "a.ts", ["free-setters"])).toBe(
      [
        `import { createColumnHelper, cascade } from "kokotable";`,
        `import { linkOf } from "kokotable/engine";`,
        `minor.setOptions(cascade({ dependsOn: "major", items: CHILDREN.map((o) => ({ value: o.idx, label: o.name, parent: o.parentIdx })) }));`,
      ].join("\n"),
    );
    expect(fix(`import { setNumberFormat } from "kokotable";\nsetNumberFormat(b, { endAdornment: "원" });`, "a.ts", ["free-setters"])).toBe(
      `b.setCell({ format: { unit: "원" } });`,
    );
  });

  it("셀 값을 읽는 ColumnIsCustom 은 display 가 아니라 정렬 · 묶기 · 필터를 끈 글자 열로", () => {
    expect(fix(`h.ColumnIsCustom({ key: "c", header: "C", cell: ({ value }) => value })`, "a.tsx", ["rename-presets"])).toBe(
      `h.text({ key: "c", header: "C", cell: ({ value }) => value, sort: false, group: false, visibility: { filter: "hidden" } })`,
    );
  });

  it("1.0 꼴은 건드리지 않는다", () => {
    const src = [
      `import { createColumnHelper } from "kokotable";`,
      `const h = createColumnHelper<Row>();`,
      `h.text({ key: "a", header: { label: "A", tooltip: "t" }, filter: { variant: "multiSelect" } })`,
      `  .setHeader("A").setAlign("right").setAgg(true).setEdit({ onCommit: save }).setSizing({ size: 80 })`,
      `  .setFilter({ allOption: false }).setProps({ footer: F }).build();`,
    ].join("\n");
    const r = run(src, "a.tsx");
    expect(r.changed).toBe(false);
    expect(r.warnings).toEqual([]);
  });
});

describe("Markdown 의 코드 조각", () => {
  const fence = "```";
  it("ts · tsx 조각만 고치고, import 없는 조각의 옛 이름도 바꾼다", () => {
    const md = [
      "# 시작하기", "",
      `${fence}tsx`,
      `const h = createColumnHelper<Order>();`,
      `const columns = buildColumns<Order>([h.text({ key: "a", header: "A" })]);`,
      `const bundle = useClientTable(defineTable({ key: "k", columns, data }));`,
      `<TableScreen bundle={bundle} />;`,
      fence, "",
      `${fence}bash`, `npm i kokotable`, fence, "",
      "본문에 쓴 useClientTable 은 그대로.", "",
    ].join("\n");
    const out = transformMarkdown(md, "a.md");
    expect(out.text.split("\n").slice(2, 7)).toEqual([
      `${fence}tsx`,
      `const columns = defineColumns<Order>([{ type: "text", key: "a", header: "A" }]);`,
      `const bundle = useKokoTable({ key: "k", columns, rows: data });`,
      `<KokoTable table={bundle} />;`,
      fence,
    ]);
    expect(out.text).toContain("npm i kokotable");
    expect(out.text).toContain("본문에 쓴 useClientTable 은 그대로.");
    // 다시 돌려도 그대로
    expect(transformMarkdown(out.text, "a.md").text).toBe(out.text);
  });

  it("경고의 줄은 Markdown 글의 줄이다", () => {
    const md = ["# t", "", `${fence}tsx`, `import { KokoTable } from "kokotable/table";`, `<KokoTable definition={d} />;`, fence].join("\n");
    const { warnings } = transformMarkdown(md, "a.md", { only: ["table-hook"] });
    expect(warnings.map((w) => [w.file, w.line])).toEqual([["a.md", 5]]);
  });

  it("runCodemod 는 폴더의 .md 도 훑는다", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "codemod-md-"));
    try {
      writeFileSync(path.join(dir, "guide.md"), [`${fence}ts`, `const t = defineTable({ key: "k", columns, data });`, fence, ""].join("\n"));
      const { changed } = runCodemod([dir]);
      expect(changed).toEqual([path.join(dir, "guide.md")]);
      expect(readFileSync(path.join(dir, "guide.md"), "utf8")).toContain(`const t = { key: "k", columns, rows: data };`);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
