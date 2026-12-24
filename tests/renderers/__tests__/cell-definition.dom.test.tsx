// 셀 정의(demo-site/docs/cell-definition.md) — 본문 칸이 그리는 차례, 칸 툴팁, 편집 입력(날짜·스위치), 기다리는 확정, 행 복사의 라벨.
import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useMemo } from "react";
import { type TableColumnDefs } from "@koko-table/core";
import { defineColumns } from "../../../packages/core/src/columns/defineColumns";
import { useDataTable, useTableData, useTableSearch } from "kokotable/engine";
import { contentSource } from "kokotable/engine";
import { KokoProvider, TableContent } from "#kit";
import { rowCopyText, type EditingOptions } from "kokotable/renderers/core";

interface Item {
  id: number;
  name: string;
  status: string;
  paid: boolean;
  qty: number | null;
  due: string;
  memo: string | null;
}

const STATUS = [{ label: "대기", value: "wait" }, { label: "완료", value: "done" }];
const items: Item[] = [
  { id: 1, name: "가", status: "done", paid: true, qty: 10, due: "2026-12-01", memo: null },
  { id: 2, name: "나", status: "wait", paid: false, qty: 20, due: "2026-12-02", memo: "아주 긴 메모" },
];

function Screen({ columns, editing }: { columns: () => TableColumnDefs<Item>; editing?: EditingOptions<Item> }) {
  const defs = useMemo(columns, []);
  const search = useTableSearch<Item>({ columns: defs, initial: { pagination: { pageIndex: 0, pageSize: 10 } } });
  const data = useTableData<Item>({ columns: defs, request: search.request, data: items });
  const table = useDataTable<Item>({ columns: defs, search, data, tableOptions: { getRowId: (row) => String(row.id) } });
  return <TableContent table={table} content={contentSource(data)} editing={editing} />;
}

const rowOf = (text: string) => screen.getByText(text).closest("tr")!;

describe("그리는 차례", () => {
  it("선택지 열은 라벨, 앱 렌더러의 renderedValue 도 라벨, 참거짓은 Provider 문구", () => {
    render(
      <KokoProvider labels={{ ui: { booleanTrue: "Yes", booleanFalse: "No" } }}>
        <Screen columns={() => defineColumns<Item>([
          { type: "text", key: "name", header: "이름" },
          { type: "text", key: "status", header: "상태", options: STATUS, cell: ({ renderedValue }) => <b>{renderedValue}</b> },
          { type: "boolean", key: "paid", header: "입금" },
        ])} />
      </KokoProvider>,
    );
    expect(within(rowOf("가")).getByText("완료").tagName).toBe("B");
    expect(within(rowOf("가")).getByText("Yes")).toBeTruthy();
    expect(within(rowOf("나")).getByText("No")).toBeTruthy();
  });

  it("빈 칸에 빈 값 글자가 있으면 앱의 렌더러를 부르지 않는다", () => {
    const renderMemo = vi.fn(({ value }: { value: unknown }) => `memo:${String(value)}`);
    render(<Screen columns={() => defineColumns<Item>([
      { type: "text", key: "name", header: "이름" },
      { type: "text", key: "memo", header: "메모", cell: { render: renderMemo, placeholder: "없음" } },
    ])} />);
    expect(within(rowOf("가")).getByText("없음")).toBeTruthy();
    expect(within(rowOf("나")).getByText("memo:아주 긴 메모")).toBeTruthy();
    expect(renderMemo).toHaveBeenCalled();
    expect(renderMemo.mock.calls.every(([p]) => p.value !== null)).toBe(true);
  });

  it("그리기만 하는 열은 값이 없어도 빈 칸으로 보지 않는다 — 링크·렌더러가 그대로", () => {
    render(<Screen columns={() => defineColumns<Item>([
      { type: "text", key: "name", header: "이름" },
      { type: "display", id: "contact", header: "연락처", cell: { render: ({ row }) => `${row.name}-${row.id}`, link: { to: ({ row }) => `/item/${row.id}` } } },
    ])} />);
    const link = within(rowOf("가")).getByText("가-1").closest("a")!;
    expect(link.getAttribute("href")).toBe("/item/1");
  });

  it("숫자 열의 소수 자릿수가 칸에 나온다", () => {
    render(<Screen columns={() => defineColumns<Item>([
      { type: "text", key: "name", header: "이름" },
      { type: "number", key: "qty", header: "수량", cell: { format: { decimals: 1 } } },
    ])} />);
    expect(within(rowOf("가")).getByText("10.0")).toBeTruthy();
  });
});

describe("칸 툴팁", () => {
  it("tooltip: true 는 칸의 글자 전체, 함수는 그 글을 띄운다", async () => {
    render(<Screen columns={() => defineColumns<Item>([
      { type: "text", key: "name", header: "이름" },
      { type: "text", key: "memo", header: "메모", cell: { ellipsis: true, tooltip: true } },
      { type: "text", key: "status", header: "상태", options: STATUS, cell: { tooltip: ({ value }) => (value === "wait" ? "입금 전" : undefined) } },
    ])} />);
    const memoCell = within(rowOf("나")).getByText("아주 긴 메모").closest("td")!;
    fireEvent.mouseOver(memoCell);
    expect(memoCell.title).toBe("아주 긴 메모");
    const statusCell = within(rowOf("나")).getByText("대기").closest("td")!;
    fireEvent.mouseOver(statusCell);
    expect(statusCell.title).toBe("입금 전");
  });
});

describe("편집 입력", () => {
  it("참거짓 열은 늘 스위치이고 누르면 바로 확정한다 — 열의 onCommit 은 열 id 를 받는다", () => {
    const onCommit = vi.fn();
    render(<Screen editing={{ mode: "cell" }} columns={() => defineColumns<Item>([
      { type: "text", key: "name", header: "이름" },
      { type: "boolean", key: "paid", header: "입금", edit: { onCommit } },
    ])} />);
    const toggle = within(rowOf("나")).getByRole("switch", { name: "값 켜고 끄기" }) as HTMLInputElement;
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    act(() => { fireEvent.click(toggle); });
    expect(onCommit).toHaveBeenCalledWith(true, expect.objectContaining({ id: 2 }), "paid");
  });

  it("날짜 열은 필터와 같은 날짜 입력으로 고치고, 치는 동안이 아니라 Enter 에 확정한다", () => {
    const onCommit = vi.fn();
    render(<Screen editing={{ mode: "cell", onCommit }} columns={() => defineColumns<Item>([
      { type: "text", key: "name", header: "이름" },
      { type: "date", key: "due", header: "납기", edit: true },
    ])} />);
    act(() => { fireEvent.doubleClick(within(rowOf("가")).getByText("2026-12-01")); });
    const input = within(rowOf("가")).getByLabelText("날짜 입력") as HTMLInputElement;
    expect(input.value).toBe("2026-12-01");
    act(() => { fireEvent.change(input, { target: { value: "0002-12-24" } }); });
    act(() => { fireEvent.change(input, { target: { value: "2026-12-24" } }); });
    // 연도를 치는 중의 온전한 날짜(0002-…)마다 확정하지 않는다
    expect(onCommit).not.toHaveBeenCalled();
    act(() => { fireEvent.keyDown(input, { key: "Enter" }); });
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit.mock.calls[0]![0]).toBe("2026-12-24");
    expect(onCommit.mock.calls[0]![2]).toBe("due");
  });

  it("선택지 열은 edit: true 만으로 열의 선택지를 고르기로 쓴다", () => {
    const onCommit = vi.fn();
    render(<Screen editing={{ mode: "cell", onCommit }} columns={() => defineColumns<Item>([
      { type: "text", key: "name", header: "이름" },
      { type: "text", key: "status", header: "상태", options: STATUS, edit: { variant: "chip" } },
    ])} />);
    act(() => { fireEvent.doubleClick(within(rowOf("나")).getByText("대기")); });
    act(() => { fireEvent.click(within(rowOf("나")).getByText("완료")); });
    expect(onCommit.mock.calls[0]![0]).toBe("done");
  });
});

describe("편집 값의 종류", () => {
  it("선택지가 있는 숫자 열은 고른 값을 숫자로 확정한다", () => {
    const onCommit = vi.fn();
    render(<Screen editing={{ mode: "cell", onCommit }} columns={() => defineColumns<Item>([
      { type: "text", key: "name", header: "이름" },
      { type: "number", key: "qty", header: "등급", options: [{ label: "열", value: 10 }, { label: "스물", value: 20 }], edit: { variant: "chip" } },
    ])} />);
    act(() => { fireEvent.doubleClick(within(rowOf("가")).getByText("열")); });
    act(() => { fireEvent.click(within(rowOf("가")).getByText("스물")); });
    expect(onCommit.mock.calls[0]![0]).toBe(20);
  });
});

describe("기다리는 확정", () => {
  function deferred() {
    let resolve!: () => void;
    let reject!: (error: unknown) => void;
    const promise = new Promise<void>((ok, fail) => { resolve = ok; reject = fail; });
    return { promise, resolve, reject };
  }

  function editQty(value: string) {
    act(() => { fireEvent.doubleClick(within(rowOf("가")).getByText("10")); });
    const input = within(rowOf("가")).getByRole("spinbutton", { name: "값 입력" });
    fireEvent.change(input, { target: { value } });
    act(() => { fireEvent.keyDown(input, { key: "Enter" }); });
  }

  it("기다리는 동안 고친 값을 흐리게 그리고, 거부되면 값을 되돌리고 칸에 오류(koko-error)를 보인다", async () => {
    const save = deferred();
    render(<Screen editing={{ mode: "cell" }} columns={() => defineColumns<Item>([
      { type: "text", key: "name", header: "이름" },
      { type: "number", key: "qty", header: "수량", edit: { onCommit: () => save.promise } },
    ])} />);
    editQty("35");
    const pendingCell = within(rowOf("가")).getByText("35").closest("td")!;
    expect(pendingCell.getAttribute("aria-busy")).toBe("true");

    await act(async () => { save.reject(new Error("재고 부족")); await save.promise.catch(() => {}); });
    const cell = within(rowOf("가")).getByText("10").closest("td")!;
    expect(cell.getAttribute("aria-busy")).toBeNull();
    expect(cell.getAttribute("aria-invalid")).toBe("true");
    expect(cell.classList.contains("koko-error")).toBe(true);
    fireEvent.mouseOver(cell);
    expect(cell.getAttribute("title")).toBe("재고 부족");
  });

  it("이루어지면 흐림만 걷힌다", async () => {
    const save = deferred();
    render(<Screen editing={{ mode: "cell", onCommit: () => save.promise }} columns={() => defineColumns<Item>([
      { type: "text", key: "name", header: "이름" },
      { type: "number", key: "qty", header: "수량", edit: true },
    ])} />);
    editQty("35");
    expect(within(rowOf("가")).getByText("35").closest("td")!.getAttribute("aria-busy")).toBe("true");
    await act(async () => { save.resolve(); await save.promise; });
    const cell = within(rowOf("가")).getByText("10").closest("td")!;
    expect(cell.getAttribute("aria-busy")).toBeNull();
    expect(cell.getAttribute("aria-invalid")).toBeNull();
  });
});

describe("행 복사", () => {
  it("선택지 열과 참거짓 열은 라벨을, 그 밖은 날값을 복사한다", () => {
    const columns = defineColumns<Item>([
      { type: "text", key: "name", header: "이름" },
      { type: "text", key: "status", header: "상태", options: STATUS },
      { type: "boolean", key: "paid", header: "입금" },
      { type: "number", key: "qty", header: "수량" },
    ]);
    let text = "";
    function Copy() {
      const search = useTableSearch<Item>({ columns });
      const data = useTableData<Item>({ columns, request: search.request, data: items });
      const table = useDataTable<Item>({ columns, search, data });
      text = rowCopyText(table.getRowModel().rows[0]!, { booleanTrue: "Yes" });
      return null;
    }
    render(<Copy />);
    expect(text).toBe("가\t완료\tYes\t10");
  });
});
