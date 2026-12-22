// EN_LABELS 아래에서 그룹 바 · 집계 칩 · 열 표시 메뉴 · 정렬 막대 · 카드 · 피벗 · 가상 열 부품에 한국어가 남지 않는다
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { type TableColumnDefs } from "@koko-table/core";
import { buildColumns } from "../../../packages/core/src/columns/ColumnBuilder";
import { createColumnHelper } from "../../../packages/core/src/columns/helper";
import { useDataTable, useTableData, useTableSearch } from "kokotable/engine";
import { contentSource, runClientPivot, sortSource } from "kokotable/engine";
import { CardContent, ColumnVisibilityMenu, GroupingBar, KokoProvider, PivotTable, SortControl } from "#kit";
import { AggregationChips } from "../../../packages/renderers/core/src/view/grouping/AggregationChips";
import { EN_LABELS } from "kokotable/renderers/core";
import { FormulaColumnCard } from "../../../packages/renderers/core/src/view/formulaColumns/FormulaColumnCard";
import { FormulaColumnDialog } from "../../../packages/renderers/core/src/view/formulaColumns/FormulaColumnDialog";
import { virtualColumnDefs } from "kokotable/renderers/core";

const KOREAN = /[가-힣]/;

function koreanLeft(): string[] {
  const found = new Set<string>();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.nodeValue ?? "";
    if (KOREAN.test(text)) found.add(text.trim());
  }
  for (const el of Array.from(document.body.querySelectorAll("*"))) {
    for (const attr of ["placeholder", "aria-label", "title"]) {
      const value = el.getAttribute(attr);
      if (value && KOREAN.test(value)) found.add(`${attr}="${value}"`);
    }
  }
  return [...found];
}

interface Item { idx: number; name: string; channel: string; amount: number }
const h = createColumnHelper<Item>();
const columns: TableColumnDefs<Item> = buildColumns<Item>([
  h.number({ key: "idx", header: "No" }),
  h.text({ key: "name", header: "Name" }),
  h.text({ key: "channel", header: "Channel", options: [{ label: "Web", value: "web" }, { label: "Store", value: "store" }] }),
  h.number({ key: "amount", header: "Amount" }),
]);
const items: Item[] = [
  { idx: 1, name: "Alpha", channel: "web", amount: 100 },
  { idx: 2, name: "Beta", channel: "store", amount: 200 },
];

const withEn = (node: ReactNode) => render(<KokoProvider labels={EN_LABELS}>{node}</KokoProvider>);

function Parts({ rows }: { rows: Item[] }) {
  const search = useTableSearch<Item>({ columns });
  const data = useTableData<Item>({ columns, request: search.request, data: rows });
  const table = useDataTable<Item>({ columns, search, data });
  return (
    <>
      <GroupingBar grouping={[]} onChange={() => {}} columns={columns} />
      <GroupingBar grouping={["channel", "name"]} onChange={() => {}} columns={columns} />
      <AggregationChips value={{ amount: ["sum"] }} onChange={() => {}} columns={columns} serverOnly={false} />
      <ColumnVisibilityMenu table={table} />
      <SortControl source={sortSource(search)} columns={columns} />
      <CardContent source={contentSource(data)} renderCard={(row) => <div>{row.name}</div>} />
    </>
  );
}

describe("EN_LABELS — 그룹 · 열 · 정렬 · 카드 · 피벗 · 가상 열 부품", () => {
  it("그룹 바 · 집계 칩 · 열 표시 메뉴 · 정렬 막대 · 빈 카드", () => {
    withEn(<Parts rows={[]} />);
    expect(screen.getByText("Drag a column here to group")).toBeTruthy();
    expect(screen.getByText("No sorting")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Move Name up" })).toBeTruthy();
    expect(koreanLeft()).toEqual([]);

    act(() => { fireEvent.click(screen.getByRole("button", { name: "Show/hide columns" })); });
    expect(screen.getByText("Show all")).toBeTruthy();
    expect(koreanLeft()).toEqual([]);
    act(() => { fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" }); });

    act(() => { fireEvent.keyDown(screen.getByText("Add sort"), { key: "Enter" }); });
    expect(koreanLeft()).toEqual([]);
  });

  it("피벗 — 합계 머리, 값 없는 결과", () => {
    const result = runClientPivot(items, {
      axes: [[{ source: "channel" }], [{ source: "name" }]],
      values: [{ agg: "SUM", source: "amount" }],
    });
    const empty = runClientPivot([] as Item[], {
      axes: [[{ source: "channel" }], [{ source: "name" }]],
      values: [{ agg: "SUM", source: "amount" }],
    });
    withEn(<><PivotTable result={result} /><PivotTable result={empty} /></>);
    expect(screen.getAllByText("Total").length).toBeGreaterThan(0);
    expect(koreanLeft()).toEqual([]);
  });

  it("가상 열 — 추가 대화 상자, 카드와 그 필터, 참/거짓 셀", () => {
    withEn(
      <>
        <FormulaColumnDialog open onClose={() => {}} onSubmit={() => {}} fields={[{ key: "amount", header: "Amount" }]} />
        <FormulaColumnCard
          column={{ slotKey: "vc_1", name: "Double", expr: "{amount} * 2", type: "number" }}
          onEdit={() => {}} onRemove={() => {}}
          filter={{ value: undefined, operator: "greaterThanOrEqualTo", onChange: () => {} }}
        />
        <FormulaColumnCard
          column={{ slotKey: "vc_2", name: "Label", expr: "{name}", type: "string" }}
          onEdit={() => {}} onRemove={() => {}}
          filter={{ value: undefined, operator: "contains", onChange: () => {} }}
        />
      </>,
    );
    expect(screen.getByText("Add formula column")).toBeTruthy();
    // 모달 대화 상자가 바깥을 aria-hidden 으로 가리므로 숨은 요소까지 찾는다
    expect(screen.getByRole("button", { name: "Edit Double", hidden: true })).toBeTruthy();
    expect(koreanLeft()).toEqual([]);
  });

  it("가상 열 대화 상자의 수식 오류도 EN 문구로 — 괄호 짝 · 모르는 열", () => {
    withEn(<FormulaColumnDialog open onClose={() => {}} onSubmit={() => {}} fields={[{ key: "amount", header: "Amount" }]} />);
    fireEvent.change(screen.getByLabelText("Formula column name"), { target: { value: "Double" } });
    const formula = screen.getByLabelText("Formula input");
    fireEvent.change(formula, { target: { value: "(amount + 1" } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(screen.getByText(/Parentheses do not match/)).toBeTruthy();
    fireEvent.change(formula, { target: { value: "nope * 2" } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(screen.getByText(/Unknown column: 'nope'\. Available columns: amount/)).toBeTruthy();
    expect(koreanLeft()).toEqual([]);
  });

  it("EN 수식 오류 문구는 코드마다 있고 한국어가 없다", () => {
    const format = EN_LABELS.ui!.virtualColumnExpressionError!;
    const codes = [
      "empty", "unknownChar", "unknownIdentifier", "unknownFunction", "literalOutsideFunction", "invalidPrecision",
      "invalidExtractField", "unknownOperator", "parenExtraClose", "parenExtraOpen", "parenMismatch", "functionArgs",
      "commaMisplaced", "missingOperand", "notSingleResult", "templateNoField", "unknownTemplateField", "dateResult",
    ] as const;
    for (const code of codes) {
      const text = format(code, { char: "&", pos: 2, name: "x", allowed: "a, b", value: "v", op: "+", fn: "EXTRACT", expected: 2 });
      expect(text, code).toBeTruthy();
      expect(KOREAN.test(text), code).toBe(false);
    }
  });

  it("가상 참/거짓 열의 셀은 Provider 문구를 따른다 — 셀 문맥이 없으면 한국어 기본", () => {
    const [def] = virtualColumnDefs<Item>([{ slotKey: "vc_1", name: "Big", expr: "{amount} > 150", type: "boolean" }]);
    const cell = def!.cell as (ctx: unknown) => unknown;
    expect(cell({ getValue: () => true })).toBe("참");
    expect(cell({ getValue: () => null })).toBe("");
  });
});
