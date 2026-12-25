// 셀 정의(demo-site/docs/cell-definition.md) — 칸에 나오는 라벨, 편집 입력(날짜 · 스위치 · 숫자 선택지), 기다리는 확정, 행 복사의 라벨.
import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useMemo } from "react";
import { type TableColumnDefs } from "kokotable";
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
  qty: number;
  due: string;
}

const STATUS = [{ label: "대기", value: "wait" }, { label: "완료", value: "done" }];
const items: Item[] = [
  { id: 1, name: "가", status: "done", paid: true, qty: 10, due: "2026-12-01" },
  { id: 2, name: "나", status: "wait", paid: false, qty: 20, due: "2026-12-02" },
];

function Screen({ columns, editing }: { columns: () => TableColumnDefs<Item>; editing?: EditingOptions<Item> }) {
  const defs = useMemo(columns, []);
  const search = useTableSearch<Item>({ columns: defs, initial: { pagination: { pageIndex: 0, pageSize: 10 } } });
  const data = useTableData<Item>({ columns: defs, request: search.request, data: items });
  const table = useDataTable<Item>({ columns: defs, search, data, tableOptions: { getRowId: (row) => String(row.id) } });
  return <TableContent table={table} content={contentSource(data)} editing={editing} />;
}

const rowOf = (text: string) => screen.getByText(text).closest("tr")!;

describe("칸의 글자", () => {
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
