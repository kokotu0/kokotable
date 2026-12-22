/**
 * 필터 kind 의 표시 부분 — editor 우선순위 (컬럼 render > Provider.filterKinds > Provider.filterInputs > kind.editor > 내장).
 */
import { describe, expect, it } from "vitest";
import { render, renderHook, screen } from "@testing-library/react";
import { useMemo } from "react";
import { defineFilterKind, type TableColumnDefs } from "@koko-table/core";
import { buildColumns } from "../../../packages/core/src/columns/ColumnBuilder";
import { createColumnHelper } from "../../../packages/core/src/columns/helper";
import { filterSpec, numberKind, textKind, useTableSearch, type FilterField } from "kokotable/engine";
import { FilterArea, KokoProvider } from "#kit";
import { builtinFilterEditors, registerBuiltinEditors, resolveFilterEditor, withEditor } from "../../../packages/renderers/core/src/view/filter/FilterInput";
import { createFilterKindStore } from "kokotable/engine";

interface Row { customer: string; amount: number; price: number }
const helper = createColumnHelper<Row>();

const moneyKind = defineFilterKind({
  id: "money-ui",
  operators: {
    gte: { client: (cell, value: { amount: number }) => Number(cell) >= value.amount, describe: (v) => `${v.amount}` },
  },
  defaultOperator: "gte",
});
const moneyWithEditor = withEditor(moneyKind, {
  editor: (field) => <input data-testid="kind-editor" aria-label={String(field.id)} />,
  chip: (value) => <span>{value.amount}</span>,
});

function Screen({ columns }: { columns: TableColumnDefs<Row> }) {
  const cols = useMemo(() => columns, [columns]);
  const search = useTableSearch<Row>({ columns: cols });
  return <FilterArea source={search} />;
}

describe("FilterInput — editor 우선순위", () => {
  it("kind.editor 가 있으면 그것을, 없고 variant 힌트도 없으면(custom) 아무것도 그리지 않는다", () => {
    const columns: TableColumnDefs<Row> = [
      { id: "price", header: "단가", filter: filterSpec(moneyWithEditor) },
      { id: "amount", header: "금액", filter: filterSpec(moneyKind) },
    ];
    render(<Screen columns={columns} />);
    expect(screen.getByTestId("kind-editor").getAttribute("aria-label")).toBe("price");
    expect(screen.getByText("금액")).toBeTruthy();
    // 금액(custom, editor 없음) 은 입력을 그리지 않는다 — 텍스트박스는 단가의 kind editor 하나뿐
    expect(screen.getAllByRole("textbox")).toHaveLength(1);
  });

  it("컬럼 filter.render 가 kind.editor 보다 앞이고, 내장 kind 는 지금의 기본 입력을 그린다", () => {
    const columns = buildColumns<Row>([
      helper.number({ key: "price", header: "단가" })
        .setFilter({ kind: moneyWithEditor, render: (field) => <input data-testid="col-render" aria-label={String(field.id)} /> }),
      helper.number({ key: "amount", header: "금액" }),
      helper.text({ key: "customer", header: "거래처" }),
    ]);
    render(<Screen columns={columns} />);
    expect(screen.getByTestId("col-render").getAttribute("aria-label")).toBe("price");
    expect(screen.queryByTestId("kind-editor")).toBeNull();
    // 내장 number kind → NumberFilterInput (최소/최대), text kind → TextFilterInput
    expect(screen.getByPlaceholderText("최소")).toBeTruthy();
    expect(screen.getByPlaceholderText("최대")).toBeTruthy();
  });

  it("Provider.filterKinds[id].editor > Provider.filterInputs[variant] > kind.editor > 내장", () => {
    const provText = (field: FilterField) => <input data-testid="prov-text" aria-label={String(field.id)} />;
    const provMoney = (field: FilterField) => <input data-testid="prov-money" aria-label={String(field.id)} />;
    const columns = buildColumns<Row>([
      helper.number({ key: "price", header: "단가" }).setFilter({ kind: moneyWithEditor, variant: "number" }),
      helper.text({ key: "customer", header: "거래처" }),
    ]);
    const { result } = renderHook(() => useTableSearch<Row>({ columns }));
    const fields = result.current.getFilterFields();
    const field = (id: string) => fields.find(item => item.id === id)!;
    expect(resolveFilterEditor(field("price"), { filterKinds: { "money-ui": { editor: provMoney } } })).toBe(provMoney);
    expect(resolveFilterEditor(field("price"), { filterInputs: { number: provText } })).toBe(provText);
    expect(resolveFilterEditor(field("price"))).toBe(moneyWithEditor.editor);
    expect(resolveFilterEditor(field("customer"))).toBe(builtinFilterEditors.text);
    expect(resolveFilterEditor({ ...field("customer"), render: provText })).toBe(provText);

    // Provider 의 기존 통로(filterInputs[variant]) 는 내장 kind 의 기본 입력보다 앞이다
    render(
      <KokoProvider filterInputs={{ text: provText }}>
        <Screen columns={columns} />
      </KokoProvider>,
    );
    expect(screen.getByTestId("prov-text").getAttribute("aria-label")).toBe("customer");
    expect(screen.getByTestId("kind-editor").getAttribute("aria-label")).toBe("price");
  });

  it("registerBuiltinEditors 는 내장 kind 에 editor 를 붙여 레지스트리에 넣는다 (원본 kind 객체는 그대로)", () => {
    const store = createFilterKindStore([textKind, numberKind]);
    registerBuiltinEditors(store);
    expect(store.get("text")?.editor).toBe(builtinFilterEditors.text);
    expect(store.get("number")?.editor).toBe(builtinFilterEditors.number);
    expect(textKind.editor).toBeUndefined();
    expect(withEditor(textKind, {}).editor).toBeUndefined();
  });
});
