// 휴대폰 — 좁은 화면에서 고정 열 풀기, 체크 상자 둘레 누르기, 칸 오류 문구. 크기 · 색은 touch.css 의 몫이라 여기서는 구조만 본다.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { defineColumns, type KokoTableOptions } from "kokotable";
import { KokoTable, useKokoTable } from "#kit";
import { narrowPinOffsets } from "../../../packages/renderers/core/src/columns/pinning";

interface Row { idx: number; name: string; city: string; qty: number; amount: number }
const rows: Row[] = [
  { idx: 1, name: "사과", city: "서울", qty: 3, amount: 1000 },
  { idx: 2, name: "배", city: "부산", qty: 5, amount: 2000 },
];
const pinned = defineColumns<Row>([
  { type: "text", key: "name", header: "품명", size: 160, pin: "left" },
  { type: "text", key: "city", header: "도시", size: 120, pin: "left" },
  { type: "number", key: "qty", header: "수량", size: 100 },
  { type: "number", key: "amount", header: "금액", size: 120, pin: "right", agg: "sum" },
]);

let width = 0;
let resize: (() => void) | undefined;
beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class {
    constructor(callback: () => void) { resize = callback; }
    observe() {}
    unobserve() {}
    disconnect() {}
  });
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(() => width);
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

function Table({ columns = pinned, ...options }: Partial<KokoTableOptions<Row>>) {
  const table = useKokoTable<Row>({ rows, columns, rowId: (row) => String(row.idx), ...options } as KokoTableOptions<Row>);
  return <KokoTable table={table} />;
}
/** 붙어 있는(sticky) 본문 칸의 열 */
const stuck = () => Array.from(document.querySelectorAll<HTMLElement>('tbody tr[data-row-id="1"] > td'))
  .filter((cell) => cell.style.position === "sticky").map((cell) => cell.dataset.columnId);
/** 옆으로 붙은 머리 칸의 열 — 머리는 모두 위로 붙으므로 left · right 로 가린다 */
const stuckHeads = () => Array.from(document.querySelectorAll<HTMLElement>("thead th"))
  .filter((cell) => cell.style.left !== "" || cell.style.right !== "").map((cell) => cell.dataset.columnId);

describe("좁은 화면의 고정 열", () => {
  it("나머지 열이 보일 자리가 넉넉하면 고정한 그대로다", () => {
    width = 1000;
    render(<Table />);
    expect(stuck()).toEqual(["name", "city", "amount"]);
    expect(stuckHeads()).toEqual(["name", "city", "amount"]);
  });

  it("고정 열이 화면을 덮으면 첫 데이터 열만 남기고, 넓어지면 되돌린다", () => {
    width = 360;
    render(<Table rowNumbers select />);
    // 번호 · 선택 열도 함께 고정되지만 남기는 것은 데이터 열이다
    expect(stuck()).toEqual(["name"]);
    expect(stuckHeads()).toEqual(["name"]);
    expect(document.querySelector<HTMLElement>('tbody td[data-column-id="name"]')!.style.left).toBe("0px");
    width = 1000;
    act(() => resize?.());
    expect(stuck()).toContain("city");
    expect(stuck()).toContain("amount");
  });

  it("첫 열도 화면의 절반을 넘으면 모두 푼다 — 가운데로 옮긴 칸까지 덮지 않게", () => {
    width = 300;
    render(<Table />);
    expect(stuck()).toEqual([]);
  });

  it("너비를 모르면(첫 그림 · 측정 불가) 건드리지 않는다", () => {
    width = 0;
    render(<Table />);
    expect(stuck()).toEqual(["name", "city", "amount"]);
  });

  it("첫 열이 여러 열의 공통 헤더 아래면 남기지 않는다 — 공통 헤더만 밀려 어긋나지 않게", () => {
    width = 360;
    render(<Table columns={defineColumns<Row>([
      { header: "상품", columns: [
        { type: "text", key: "name", header: "품명", size: 160, pin: "left" },
        { type: "text", key: "city", header: "도시", size: 120, pin: "left" },
      ] },
      { type: "number", key: "qty", header: "수량", size: 100 },
    ])} />);
    expect(stuck()).toEqual([]);
    expect(stuckHeads()).toEqual([]);
  });

  it("고정한 열이 없으면 아무것도 정하지 않는다", () => {
    const table = { getLeftVisibleLeafColumns: () => [], getRightVisibleLeafColumns: () => [], getLeftTotalSize: () => 0, getRightTotalSize: () => 0 };
    expect(narrowPinOffsets(table as never, 320)).toBeUndefined();
  });
});

describe("선택 칸", () => {
  it("체크 상자 둘레를 눌러도 골라지고, 행 누름 선택과 겹쳐 두 번 뒤집히지 않는다", () => {
    render(<Table select={{ onRowClick: true } as never} />);
    const box = screen.getAllByRole<HTMLInputElement>("checkbox", { name: "행 선택" })[0]!;
    fireEvent.click(box.closest("label")!);
    expect(box.checked).toBe(true);
    fireEvent.click(box);
    expect(box.checked).toBe(false);
  });
});

describe("칸 오류", () => {
  it("오류 문구를 칸 안에도 둔다 — 손가락으로는 툴팁을 띄울 수 없다", () => {
    render(<Table cellErrors={{ 1: { qty: "1 이상" } }} />);
    const cell = document.querySelector<HTMLElement>('tr[data-row-id="1"] td[data-column-id="qty"]')!;
    expect(cell.title).toBe("1 이상");
    expect(cell.querySelector(".koko-cell-error")!.textContent).toBe("1 이상");
    expect(document.querySelectorAll(".koko-cell-error")).toHaveLength(1);
  });
});

it("theme.css 가 touch.css 를 불러오고 패키지에 함께 담는다", () => {
  expect(readFileSync("theme.css", "utf8")).toContain('@import "./touch.css"');
  expect(JSON.parse(readFileSync("package.json", "utf8")).files).toContain("touch.css");
});
