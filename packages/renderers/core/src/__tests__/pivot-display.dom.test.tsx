import { cleanup, fireEvent, render, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { runClientPivot } from "kokotable/engine";
import { usePivotChartModel } from "kokotable/renderers/core";
import { PivotTable, PivotChart, planChart } from "kokotable/table";

afterEach(cleanup);

const rows = [
  { group: "서울", kind: "완료", amount: 3 },
  { group: "서울", kind: "대기", amount: 1 },
];

it("나란히 놓은 값마다 표와 차트에 같은 비율을 표시한다", () => {
  const result = runClientPivot(rows, {
    axes: [[{ source: "group" }], [{ source: "kind" }]],
    values: [{ source: "amount", agg: "sum" }, { source: "amount", agg: "sum", alias: "몫", showAs: "row" }],
  });
  const { container } = render(<PivotTable result={result} showAllValues />);
  expect(container.querySelectorAll('[data-pivot-head="value"]')).toHaveLength(6);
  const cells = Array.from(container.querySelectorAll("tbody tr:first-child td")).map(cell => cell.textContent);
  expect(cells.slice(1)).toEqual(["1", "25%", "3", "75%", "4", "100%"]);
  const model = renderHook(() => usePivotChartModel({ result, plan: undefined, valueKey: "몫" })).result.current;
  expect(model.format(0.75)).toBe("75%");
  expect(model.formatAxis(0.25)).toBe("25%");
});

it("값 서식과 라벨을 표, 눈금, 범례, 툴팁에 적용한다", () => {
  const spec: import("kokotable").PivotSpec = {
    axes: [[{ source: "group" }], [{ source: "kind" }]],
    values: [{ source: "amount", agg: "sum", format: { unit: "원" } }],
  };
  const result = runClientPivot([...rows, { ...rows[0]!, group: "부산" }], spec);
  const renderLabel = ({ kind, label }: { kind: string; label: string }) => <b data-kind={kind}>{label}</b>;
  const { container, rerender } = render(<PivotTable result={result} renderLabel={renderLabel} />);
  expect(container.querySelector('[data-kind="row"]')).toBeTruthy();
  expect(container.querySelector('[data-kind="column"]')).toBeTruthy();
  expect(container.textContent).toContain("원");
  rerender(<PivotChart plan={planChart(result, spec, { mark: "groupedBar", x: "rows" })} renderLabel={renderLabel} />);
  expect(container.querySelector('[data-kind="tick"]')).toBeTruthy();
  expect(container.querySelector('[data-kind="legend"]')).toBeTruthy();
  fireEvent.pointerMove(container.querySelector("[data-koko-chart-row]")!);
  expect(container.querySelector('[data-kind="tooltip"]')).toBeTruthy();
});

it("정렬을 켜면 값 열과 행 합계의 순서를 바꾸고 머리에 방향을 알린다", () => {
  const result = runClientPivot(rows, {
    axes: [[{ source: "group" }], [{ source: "kind" }]],
    values: [{ source: "amount", agg: "sum" }],
    rowSort: { valueKey: "amount_SUM", direction: "desc" },
  });
  const setRowSort = vi.fn();
  const pivot = {
    result, status: "ready", levels: { rows: [], columns: [] }, depth: { rows: 1, columns: 1 }, path: { rows: [], columns: [] }, setRowSort,
  } as unknown as import("kokotable").PivotState;
  const { container } = render(<PivotTable pivot={pivot} sortable />);
  const total = container.querySelector('[data-pivot-head="total"]')!;
  expect(total.getAttribute("aria-sort")).toBe("descending");
  fireEvent.click(total.querySelector(".koko-header-sort")!);
  expect(setRowSort).toHaveBeenCalledWith({ valueKey: "amount_SUM", direction: "asc" });
  fireEvent.click(container.querySelector('[data-pivot-head="column"] .koko-header-sort')!);
  expect(setRowSort).toHaveBeenCalledWith({ valueKey: "amount_SUM", direction: "desc", leafKey: result.leafKeys[0] });
});

it("기본 소계는 위에 두고 아래로 옮기거나 끈 뒤에도 접은 묶음은 값을 보인다", () => {
  const result = runClientPivot(rows, {
    axes: [[{ source: "group" }, { source: "kind" }], [{ source: "kind" }]],
    values: [{ source: "amount", agg: "sum" }],
  });
  const { container, rerender } = render(<PivotTable result={result} />);
  const roles = () => Array.from(container.querySelectorAll("[data-pivot-role]"), node => node.getAttribute("data-pivot-role"));
  expect(roles()).toEqual(["subtotal", "data", "data"]);
  rerender(<PivotTable result={result} subtotalPosition="bottom" showColumnTotal={false} />);
  expect(roles()).toEqual(["header", "data", "data", "subtotal"]);
  expect(container.querySelector("[data-pivot-total]")).toBeNull();
  expect(container.querySelector('[data-pivot-head="total"]')).toBeTruthy();
  rerender(<PivotTable result={result} layout="tabular" subtotalPosition="off" showRowTotal={false} />);
  expect(roles()).toEqual(["data", "data"]);
  expect(container.querySelectorAll('[data-pivot-head="row-level"]')).toHaveLength(2);
  expect(container.querySelector("[data-pivot-total]")).toBeTruthy();
  expect(container.querySelector('[data-pivot-head="total"]')).toBeNull();
  expect(Array.from(container.querySelectorAll("[data-pivot-role] td:first-child"), n => n.textContent)).toEqual(["서울", "서울"]);
  fireEvent.click(container.querySelector("tbody button")!);
  expect(roles()).toEqual(["data"]);
  expect(container.querySelector("[data-pivot-role]")?.textContent).toContain("3");
});

it("원본 조건이 없는 칸과 총계도 복사할 수 있고 선택 상태를 알린다", () => {
  const result = runClientPivot(rows, {
    axes: [[{ source: "group" }], [{ source: "kind" }]],
    values: [{ source: "amount", agg: "sum" }],
  });
  const pivot = {
    result, status: "ready", levels: { rows: [], columns: [] }, depth: { rows: 1, columns: 1 }, path: { rows: [], columns: [] }, cellFilter: () => null,
  } as unknown as import("kokotable").PivotState;
  const onCellClick = vi.fn();
  const selected = new Set([JSON.stringify([null, null, "amount_SUM"])]);
  const { container, rerender } = render(<PivotTable pivot={pivot} onCellClick={onCellClick} />);
  expect(container.querySelector("[data-pivot-cell]")).toBeNull();
  rerender(<PivotTable pivot={pivot} onCellClick={onCellClick} copySelection={selected} />);
  expect(container.querySelectorAll('[aria-pressed="false"]')).toHaveLength(5);
  fireEvent.click(container.querySelector('[aria-pressed="true"]')!);
  expect(onCellClick).toHaveBeenCalledWith({ row: null, leafKey: null, valueKey: "amount_SUM", value: 4, filter: null });
});

it("행이 많으면 한 묶음씩 그리고, 합계는 처음부터 전체를 센다", () => {
  const many = Array.from({ length: 450 }, (_, i) => ({ order: `주문 ${i}`, kind: "완료", amount: 1 }));
  const result = runClientPivot(many, { axes: [[{ source: "order" }], [{ source: "kind" }]], values: [{ source: "amount", agg: "sum" }] });
  const { container, getByRole, queryByRole, rerender } = render(<PivotTable result={result} />);
  const drawn = () => container.querySelectorAll("tbody tr").length;
  expect(drawn()).toBe(200);
  expect(container.querySelector("[data-pivot-total]")!.textContent).toContain("450");
  fireEvent.click(getByRole("button", { name: "더 보기 (200 / 450)" }));
  expect(drawn()).toBe(400);
  fireEvent.click(getByRole("button", { name: "더 보기 (400 / 450)" }));
  expect([drawn(), queryByRole("button", { name: /더 보기/ })]).toEqual([450, null]);
  rerender(<PivotTable result={result} rowBatchSize={500} />);
  expect(drawn()).toBe(450);
});
