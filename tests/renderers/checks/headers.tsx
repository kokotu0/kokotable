/**
 * 타입 레벨 검증 — 헤더 정의·메뉴 레지스트리 계약이 컴파일러로 지켜지는지 본다.
 * 런타임 코드가 아니다. dist 에 포함되지 않는다. `npx tsc -p tests/renderers/checks`.
 */
import type { ReactNode } from "react";
import { defineHeader, type ColumnMenuItemDef, type HeaderDef, type KokoProviderProps, type RowMenuItemDef } from "#kit";
import { createRegistry, type ColumnMenuCtx, type MenuItemDef, type RowMenuCtx } from "kokotable/renderers/core";
import { headlessColumnMenuRegistry as columnMenuRegistry } from "../../../packages/renderers/core/src/menus/columnMenu";
import { headlessRowMenuRegistry as rowMenuRegistry } from "../../../packages/renderers/core/src/menus/rowMenu";

interface SalesRow { idx: number; customer: string; amount: number }

// ─────────────────────────────────────────────────────────────
// 1. 메뉴 ctx 는 column / row 별로 구분된다
// ─────────────────────────────────────────────────────────────

const columnItem: ColumnMenuItemDef<SalesRow> = {
  id: "copy.values",
  label: (ctx) => `${ctx.column.id} 복사`,      // ctx: ColumnMenuCtx — column · sort · grouping · copy
  when: (ctx) => ctx.can.canSort && ctx.grouping.length === 0,
  run: (ctx) => ctx.copy(ctx.table.getRowModel().rows.map((r) => String(r.getValue(ctx.column.id))).join("\n")),
};

const rowItem: RowMenuItemDef<SalesRow> = {
  id: "detail",
  label: "상세 보기",
  when: (ctx) => !!ctx.row,                      // ctx: RowMenuCtx — row · group · table · copy
  run: (ctx) => { const idx: number | undefined = ctx.row?.original.idx; void idx; },
};

// 행 ctx 를 컬럼 메뉴에 넣으면 오류 — `column` 이 없다
const wrongCtxColumn: ColumnMenuItemDef<SalesRow> = {
  id: "bad.column",
  label: "x",
  // @ts-expect-error ColumnMenuCtx 에는 row 가 없다
  run: (ctx) => { void ctx.row; },
};

// 컬럼 ctx 를 행 메뉴에 넣으면 오류 — `column` 이 없다
const wrongCtxRow: RowMenuItemDef<SalesRow> = {
  id: "bad.row",
  label: "x",
  // @ts-expect-error RowMenuCtx 에는 column 이 없다
  run: (ctx) => { void ctx.column.id; },
};

// ─────────────────────────────────────────────────────────────
// 2. 잘못된 run 시그니처
// ─────────────────────────────────────────────────────────────

// 인자가 둘이면 오류 — run 은 ctx 하나만 받는다
const twoArgs: ColumnMenuItemDef<SalesRow> = {
  id: "bad.args",
  label: "x",
  // @ts-expect-error run 은 (ctx) => void
  run: (ctx: ColumnMenuCtx<SalesRow>, extra: string) => { void ctx; void extra; },
};

// ctx 가 아닌 타입을 받으면 오류
const wrongParam: RowMenuItemDef<SalesRow> = {
  id: "bad.param",
  label: "x",
  // @ts-expect-error ctx 는 RowMenuCtx 여야 한다
  run: (ctx: string) => { void ctx; },
};

// 레지스트리는 항목 타입이 고정된다 — 행 항목을 컬럼 레지스트리에 넣을 수 없다
// @ts-expect-error RowMenuItemDef 는 ColumnMenuItemDef 가 아니다
columnMenuRegistry.with({ add: [rowItem] });
rowMenuRegistry.with({ add: [rowItem] });
columnMenuRegistry.with({ add: [columnItem], remove: ["hide"], order: ["copy.values", "sort.asc"] });

// Provider 의 menus 도 같은 구분을 지킨다
const providerProps: KokoProviderProps<SalesRow> = {
  menus: {
    column: { add: [columnItem], remove: ["hide"] },
    row: { add: [rowItem] },
  },
};
const providerPropsWrong: KokoProviderProps<SalesRow> = {
  menus: {
    // @ts-expect-error 행 항목은 column 패치에 들어갈 수 없다
    column: { add: [rowItem] },
  },
};

// ─────────────────────────────────────────────────────────────
// 3. 헤더 정의 — 슬롯·규칙 키는 닫혀 있고, ctx 는 HeaderContext
// ─────────────────────────────────────────────────────────────

const header: HeaderDef<SalesRow> = defineHeader<SalesRow>({
  id: "amount",
  when: (ctx) => ctx.column.id === "amount",
  slots: {
    sortIndicator: (ctx) => (ctx.sortState ? "v" : null),
    menuTrigger: (ctx): ReactNode => <button onClick={(e) => ctx.openMenu(e.currentTarget)}>menu</button>,
  },
  rules: { canPin: () => false, canHide: (ctx) => ctx.column.id !== "idx" },
});

defineHeader<SalesRow>({
  id: "bad.slot",
  // @ts-expect-error 없는 슬롯
  slots: { footer: () => null },
});

defineHeader<SalesRow>({
  id: "bad.rule",
  // @ts-expect-error 없는 규칙
  rules: { canExport: () => false },
});

// 일반 레지스트리 — 정의에 id 가 없으면 오류
const custom = createRegistry<{ id: string; label: string }>();
custom.register({ id: "a", label: "A" });
// @ts-expect-error id 가 없다
custom.register({ label: "B" });

const generic: MenuItemDef<{ value: number }> = { id: "g", label: (ctx) => String(ctx.value), run: () => {} };

void columnItem; void rowItem; void wrongCtxColumn; void wrongCtxRow; void twoArgs; void wrongParam;
void providerProps; void providerPropsWrong; void header; void generic;
export {};
