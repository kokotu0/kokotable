import { pick } from "./selectMenu";
import { describe, expect, it } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useMemo } from "react";
import { type TableColumnDefs } from "kokotable";
import { defineColumns } from "../../../packages/core/src/columns/defineColumns";
import { tableOptions } from "../../../packages/core/src/definition/types";
import { useDataTable, useTableData, useTableSearch } from "kokotable/engine";
import { useClientTable } from "../../../packages/core/src/definition/useDefinition";
import { contentSource } from "kokotable/engine";
import { TableContent, FormulaColumnSection } from "#kit";
import { KokoTableScreen } from "../../../packages/renderers/core/src/view/KokoTable";
import { applyVirtualColumns, evaluateExpression, evaluateTemplate, useVirtualColumns, validateExpression, virtualColumnDefs, virtualColumnFields } from "kokotable/renderers/core";

interface Row {
  idx: number;
  customer: string;
  amount: number | null;
  quantity: number;
  [key: string]: unknown;
}

const baseColumns: TableColumnDefs<Row> = defineColumns<Row>([
  { type: "text", key: "customer", header: "거래처" },
  { type: "number", key: "amount", header: "금액" },
  { type: "number", key: "quantity", header: "수량" },
]);

const rows: Row[] = [
  { idx: 1, customer: "ACME", amount: 1000, quantity: 3 },
  { idx: 2, customer: "무진", amount: null, quantity: 2 },
];

function Harness({ applyImmediately = true, enableFilter = false }: { applyImmediately?: boolean; enableFilter?: boolean }) {
  const columns = useMemo(() => baseColumns, []);
  const fields = useMemo(() => virtualColumnFields(columns), [columns]);
  const search = useTableSearch<Row>({ columns, initial: { pagination: { pageIndex: 0, pageSize: 10 } } });
  const vc = useVirtualColumns(search, { applyImmediately, fields });
  // 클라이언트 모드엔 서버가 없다 — 테스트에서는 응답 행에 값을 직접 얹는 척한다
  const data = useTableData<Row>({
    columns, request: search.request, data: applyVirtualColumns(rows, search.request.virtualColumns),
  });
  const tableColumns = useMemo(() => [...columns, ...virtualColumnDefs<Row>(vc.columns)], [columns, vc.columns]);
  const table = useDataTable<Row>({ columns: tableColumns, search, data });
  return (
    <>
      <FormulaColumnSection virtualColumns={vc} enableFilter={enableFilter} />
      <pre data-testid="request">{JSON.stringify(search.request.virtualColumns ?? null)}</pre>
      <pre data-testid="draft">{JSON.stringify(search.draft.virtualColumns ?? null)}</pre>
      <pre data-testid="filters">{JSON.stringify(search.draft.columnFilters)}</pre>
      <pre data-testid="operators">{JSON.stringify(search.draft.columnFilterFns)}</pre>
      <span data-testid="dirty">{String(search.isDirty)}</span>
      <button onClick={() => search.apply()}>검색</button>
      <TableContent table={table} content={contentSource(data)} />
    </>
  );
}

function openAddDialog() {
  act(() => { fireEvent.click(screen.getByRole("button", { name: "식 열 추가" })); });
  return screen.getByRole("dialog");
}

function typeName(dialog: HTMLElement, name: string) {
  fireEvent.change(within(dialog).getByLabelText("식 열 이름"), { target: { value: name } });
}

/** 저장 버튼을 누르고 다이얼로그가 **완전히 사라질 때까지** 기다린다 — MUI Dialog 는 닫힘 전환 동안 DOM 에 남는다 */
async function submit(dialog: HTMLElement, label: "추가" | "수정") {
  act(() => { fireEvent.click(within(dialog).getByRole("button", { name: label })); });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  // 모달이 걷어 놓은 aria-hidden 이 풀릴 때까지 — 안 기다리면 다음 getByRole 이 바깥 요소를 못 찾는다
  await waitFor(() => expect(screen.getByRole("button", { name: "식 열 추가" })).toBeTruthy());
}

describe("가상 열 — 편집 UI 와 검색 상태", () => {
  it("추가하면 request.virtualColumns 에 vc_1 로 실리고 표에 열이 생긴다", async () => {
    render(<Harness />);
    const dialog = openAddDialog();
    typeName(dialog, "총액");
    fireEvent.click(within(dialog).getByTestId("virtual-field-amount"));
    fireEvent.click(within(dialog).getByRole("button", { name: "연산자 *" }));
    fireEvent.click(within(dialog).getByTestId("virtual-field-quantity"));
    expect(within(dialog).getByTestId("virtual-column-preview").textContent).toBe("= 금액 * 수량");
    await submit(dialog, "추가");

    expect(JSON.parse(screen.getByTestId("request").textContent!)).toEqual({
      vc_1: { expr: "{amount} * {quantity}", type: "number" },
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    // 카드와 헤더에 이름이 보이고, 응답에 실린 값이 셀에 나온다
    expect(screen.getByTestId("virtual-column-card-vc_1")).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: /총액/ })).toBeTruthy();
    const cells = screen.getAllByRole("cell").map((cell) => cell.textContent);
    expect(cells).toContain("3,000");
  });

  it("수정하면 같은 슬롯의 식·타입이 바뀐다", async () => {
    render(<Harness />);
    let dialog = openAddDialog();
    typeName(dialog, "총액");
    fireEvent.change(within(dialog).getByLabelText("수식 입력"), { target: { value: "{amount} + 1" } });
    await submit(dialog, "추가");
    expect(JSON.parse(screen.getByTestId("request").textContent!).vc_1.expr).toBe("{amount} + 1");

    act(() => { fireEvent.click(screen.getByRole("button", { name: "총액 편집" })); });
    dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("식 열 편집")).toBeTruthy();
    // 기존 식은 칩(금액) + 텍스트(" + 1") 로 복원된다 — Backspace 두 번으로 비우고 다시 쓴다
    const input = within(dialog).getByLabelText("수식 입력");
    fireEvent.keyDown(input, { key: "Backspace" }); // " + 1" 이 입력란으로 돌아온다
    fireEvent.change(input, { target: { value: "" } });
    fireEvent.keyDown(input, { key: "Backspace" }); // 금액 칩 제거
    fireEvent.change(input, { target: { value: "{quantity} * 2" } });
    typeName(dialog, "수량x2");
    await submit(dialog, "수정");

    expect(JSON.parse(screen.getByTestId("request").textContent!)).toEqual({
      vc_1: { expr: "{quantity} * 2", type: "number" },
    });
    expect(screen.getByRole("columnheader", { name: /수량x2/ })).toBeTruthy();
    expect(screen.queryByRole("columnheader", { name: /총액/ })).toBeNull();
  });

  it("삭제하면 슬롯이 비고, 다음 추가는 빈 슬롯 중 가장 앞 번호를 받는다", async () => {
    render(<Harness />);
    for (const [name, expr] of [["a", "{amount}"], ["b", "{quantity}"]] as const) {
      const dialog = openAddDialog();
      typeName(dialog, name);
      fireEvent.change(within(dialog).getByLabelText("수식 입력"), { target: { value: expr } });
      await submit(dialog, "추가");
    }
    expect(Object.keys(JSON.parse(screen.getByTestId("request").textContent!))).toEqual(["vc_1", "vc_2"]);

    act(() => { fireEvent.click(screen.getByRole("button", { name: "a 삭제" })); });
    expect(Object.keys(JSON.parse(screen.getByTestId("request").textContent!))).toEqual(["vc_2"]);
    expect(screen.queryByTestId("virtual-column-card-vc_1")).toBeNull();

    const dialog = openAddDialog();
    typeName(dialog, "c");
    fireEvent.change(within(dialog).getByLabelText("수식 입력"), { target: { value: "{amount} - {quantity}" } });
    await submit(dialog, "추가");
    expect(Object.keys(JSON.parse(screen.getByTestId("request").textContent!)).sort()).toEqual(["vc_1", "vc_2"]);
    expect(JSON.parse(screen.getByTestId("request").textContent!).vc_1.expr).toBe("{amount} - {quantity}");

    act(() => { fireEvent.click(screen.getByRole("button", { name: "b 삭제" })); });
    act(() => { fireEvent.click(screen.getByRole("button", { name: "c 삭제" })); });
    expect(screen.getByTestId("request").textContent).toBe("null");
  });

  it("검증 실패면 다이얼로그가 닫히지 않고 요청도 바뀌지 않는다", async () => {
    render(<Harness />);
    const dialog = openAddDialog();
    typeName(dialog, "잘못");
    // 모르는 컬럼
    fireEvent.change(within(dialog).getByLabelText("수식 입력"), { target: { value: "{price} * 2" } });
    act(() => { fireEvent.click(within(dialog).getByRole("button", { name: "추가" })); });
    expect(within(dialog).getByRole("alert").textContent).toContain("허용되지 않는 식별자: 'price'");
    expect(screen.getByTestId("request").textContent).toBe("null");

    // 피연산자 부족
    fireEvent.change(within(dialog).getByLabelText("수식 입력"), { target: { value: "{amount} *" } });
    act(() => { fireEvent.click(within(dialog).getByRole("button", { name: "추가" })); });
    expect(within(dialog).getByRole("alert").textContent).toContain("피연산자가 부족");

    // 문자열 타입인데 {field} 참조가 없다
    fireEvent.click(within(dialog).getByLabelText("문자열"));
    fireEvent.change(within(dialog).getByLabelText("수식 입력"), { target: { value: "고정 문자열" } });
    act(() => { fireEvent.click(within(dialog).getByRole("button", { name: "추가" })); });
    expect(within(dialog).getByRole("alert").textContent).toContain("{field} 참조가 없습니다");
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByTestId("request").textContent).toBe("null");

    // 고치면 저장된다
    fireEvent.change(within(dialog).getByLabelText("수식 입력"), { target: { value: "{customer} / {quantity}" } });
    await submit(dialog, "추가");
    expect(JSON.parse(screen.getByTestId("request").textContent!)).toEqual({
      vc_1: { expr: "{customer} / {quantity}", type: "string" },
    });
    expect(screen.getAllByRole("cell").map((c) => c.textContent)).toContain("ACME / 3");
  });

  it("applyImmediately=false 면 draft 에만 쌓이고 apply() 로 요청에 실린다", async () => {
    render(<Harness applyImmediately={false} />);
    const dialog = openAddDialog();
    typeName(dialog, "총액");
    fireEvent.change(within(dialog).getByLabelText("수식 입력"), { target: { value: "{amount} * {quantity}" } });
    await submit(dialog, "추가");

    expect(JSON.parse(screen.getByTestId("draft").textContent!)).toEqual({
      vc_1: { expr: "{amount} * {quantity}", type: "number" },
    });
    expect(screen.getByTestId("request").textContent).toBe("null");
    // 카드는 편집 중인 값을 보여 준다
    expect(screen.getByTestId("virtual-column-card-vc_1")).toBeTruthy();

    act(() => { fireEvent.click(screen.getByRole("button", { name: "검색" })); });
    expect(JSON.parse(screen.getByTestId("request").textContent!)).toEqual({
      vc_1: { expr: "{amount} * {quantity}", type: "number" },
    });
  });

  it("카드 필터는 슬롯 id 로 draft.columnFilters 에 들어간다", async () => {
    render(<Harness enableFilter />);
    const dialog = openAddDialog();
    typeName(dialog, "총액");
    fireEvent.change(within(dialog).getByLabelText("수식 입력"), { target: { value: "{amount} * {quantity}" } });
    await submit(dialog, "추가");

    fireEvent.change(screen.getByLabelText("총액 필터"), { target: { value: "500" } });
    expect(JSON.parse(screen.getByTestId("filters").textContent!)).toEqual([{ id: "vc_1", value: 500 }]);
    expect(screen.getByTestId("dirty").textContent).toBe("true");
  });

  it("참/거짓 카드 필터는 전체 · 참 · 거짓 고르기이고 equals 로 실린다 — 서버의 참/거짓 필터는 equals 만 받는다", async () => {
    render(<Harness enableFilter />);
    const dialog = openAddDialog();
    typeName(dialog, "여러 개");
    fireEvent.change(within(dialog).getByLabelText("수식 입력"), { target: { value: "{quantity} - 1" } });
    fireEvent.click(within(dialog).getByLabelText("참/거짓"));
    await submit(dialog, "추가");

    await pick("여러 개 필터", "참");
    expect(JSON.parse(screen.getByTestId("filters").textContent!)).toEqual([{ id: "vc_1", value: true }]);
    expect(JSON.parse(screen.getByTestId("operators").textContent!).vc_1).toBe("equals");
  });

  it("결과 타입을 바꾸면 그 카드의 필터 · 연산자가 지워진다 — 숫자 조건이 참/거짓 열에 남지 않게", async () => {
    render(<Harness enableFilter />);
    const dialog = openAddDialog();
    typeName(dialog, "총액");
    fireEvent.change(within(dialog).getByLabelText("수식 입력"), { target: { value: "{amount} * {quantity}" } });
    await submit(dialog, "추가");
    fireEvent.change(screen.getByLabelText("총액 필터"), { target: { value: "500" } });
    expect(JSON.parse(screen.getByTestId("filters").textContent!)).toEqual([{ id: "vc_1", value: 500 }]);

    act(() => { fireEvent.click(screen.getByRole("button", { name: "총액 편집" })); });
    const edit = screen.getByRole("dialog");
    fireEvent.click(within(edit).getByLabelText("참/거짓"));
    await submit(edit, "수정");
    expect(JSON.parse(screen.getByTestId("filters").textContent!)).toEqual([]);
    expect(JSON.parse(screen.getByTestId("operators").textContent!).vc_1).toBeUndefined();
  });
});

describe("가상 열 — 수식 검증·평가 (서버 규칙 이식)", () => {
  const fields = [{ key: "amount", header: "금액" }, { key: "quantity", header: "수량" }, { key: "ordered_at", header: "주문일" }];

  it("허용 문법은 통과, 그 밖은 서버와 같은 문구로 거절한다", () => {
    expect(validateExpression("{amount} * {quantity}", { fields })).toEqual({ ok: true });
    expect(validateExpression("(amount + 1.5) / quantity", { fields })).toEqual({ ok: true });
    expect(validateExpression("EXTRACT('year', {ordered_at})", { fields })).toEqual({ ok: true });
    // 맨 바깥 결과가 날짜인 식은 거절한다 — 가상 열 종류에 날짜가 없어 칸이 늘 비었다
    expect(validateExpression("DATE_TRUNC('month', ordered_at)", { fields })).toMatchObject({ ok: false, message: expect.stringContaining("날짜") });
    expect(validateExpression("EXTRACT('month', DATE_TRUNC('month', ordered_at))", { fields })).toEqual({ ok: true });
    expect(validateExpression("", { fields })).toMatchObject({ ok: false, message: "빈 수식입니다." });
    expect(validateExpression("a & b")).toMatchObject({ ok: false, message: expect.stringContaining("인식할 수 없는 문자") });
    expect(validateExpression("(amount + 1", { fields })).toMatchObject({ ok: false, message: expect.stringContaining("괄호") });
    expect(validateExpression("amount + 1)", { fields })).toMatchObject({ ok: false, message: expect.stringContaining("괄호") });
    expect(validateExpression("'month'", { fields })).toMatchObject({ ok: false, message: expect.stringContaining("함수 인자로만") });
    expect(validateExpression("EXTRACT('decade', ordered_at)", { fields })).toMatchObject({ ok: false, message: expect.stringContaining("EXTRACT") });
    expect(validateExpression("__class__ * 2")).toMatchObject({ ok: false, message: expect.stringContaining("허용되지 않는 식별자") });
    expect(validateExpression("{amount}", { type: "string", fields })).toEqual({ ok: true });
    expect(validateExpression("{nope}", { type: "string", fields })).toMatchObject({ ok: false, message: expect.stringContaining("허용되지 않는 필드") });
    // 오류에는 화면 언어로 바꿀 수 있게 종류와 끼울 값이 실린다
    expect(validateExpression("(amount + 1", { fields })).toMatchObject({ ok: false, code: "parenExtraOpen" });
    expect(validateExpression("{nope}", { type: "string", fields })).toMatchObject({ ok: false, code: "unknownTemplateField", params: { name: "nope" } });
    expect(validateExpression("EXTRACT('decade', ordered_at)", { fields })).toMatchObject({ code: "invalidExtractField", params: { value: "decade" } });
  });

  it("평가는 NULL 을 0 으로, 0 나눗셈은 null 로 본다", () => {
    const row = { amount: 1000, quantity: 4, discount: null, ordered_at: "2025-03-15T09:00:00" };
    expect(evaluateExpression(row, "{amount} * {quantity}")).toBe(4000);
    expect(evaluateExpression(row, "({amount} - {discount}) / {quantity}")).toBe(250);
    expect(evaluateExpression(row, "amount / discount")).toBeNull();
    expect(evaluateExpression(row, "EXTRACT('month', ordered_at)")).toBe(3);
    expect(evaluateExpression(row, "1 + 2 * 3")).toBe(7);
    expect(evaluateTemplate(row, "{amount}원 / {discount}")).toBe("1000원 / ");
    const applied = applyVirtualColumns([row], { vc_1: { expr: "{amount} * 2" }, vc_2: { expr: "{quantity} - 4", type: "boolean" } });
    expect(applied[0]).toMatchObject({ vc_1: 2000, vc_2: false });
  });
});

// components.FilterArea 로 필터 구역을 바꾸면 화면이 쓰는 같은 검색 상태(source)와 계산 열 칸(children)을 받는다.
// 계산 열 칸은 서버 모드 표에서만 그려진다 — 클라이언트 표에서는 children 이 비어 있다.
describe("components.FilterArea — 화면의 검색 상태를 넘겨받는다", () => {
  const definition = tableOptions<Row>({
    key: "vc-slot", columns: baseColumns, data: rows,
    features: { virtualColumns: { enableFilter: false } },
  });

  it("바꾼 필터 구역이 화면과 같은 검색 상태를 받는다", () => {
    let seen: unknown;
    let own: unknown;
    function OwnFilter({ source }: { source: unknown }) {
      seen = source;
      return <div data-testid="own-filter" />;
    }
    function Screen() {
      const bundle = useClientTable(definition);
      own = bundle.search;
      return <KokoTableScreen bundle={bundle} components={{ FilterArea: OwnFilter as never }} />;
    }
    render(<Screen />);
    expect(screen.getByTestId("own-filter")).toBeTruthy();
    expect(seen).toBe(own);
  });

  it("인자를 안 받는 부품도 그대로 동작한다", () => {
    function Screen() {
      const bundle = useClientTable(definition);
      return <KokoTableScreen bundle={bundle} components={{ FilterArea: (() => <div>내 필터</div>) as never }} />;
    }
    render(<Screen />);
    expect(screen.getByText("내 필터")).toBeTruthy();
  });
});

it("목록을 줄인 열(reduce)은 수식에 쓸 필드로 내놓지 않는다 — 식은 행의 필드만 읽는다", () => {
  const columns = defineColumns<{ amount: number; lines: Array<{ qty: number }> }>([
    { type: "number", key: "amount", header: "금액" },
    { type: "number", key: "lines.qty", reduce: "sum", header: "총 수량" },
  ]);
  expect(virtualColumnFields(columns)).toEqual([{ key: "amount", header: "금액" }]);
});
