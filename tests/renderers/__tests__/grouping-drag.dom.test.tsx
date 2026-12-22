import { describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { type TableColumnDefs } from "@koko-table/core";
import { buildColumns } from "../../../packages/core/src/columns/ColumnBuilder";
import { createColumnHelper } from "../../../packages/core/src/columns/helper";
import { type AggregationSpec } from "kokotable/engine";
import { GroupingBar } from "#kit";
import { AggregationChips } from "../../../packages/renderers/core/src/view/grouping/AggregationChips";
import { GROUP_REJECTED_MESSAGE, toggleAggregation, aggregatableColumns } from "kokotable/renderers/core";
import { HeaderCell } from "../../../packages/renderers/core/src/view/content/HeaderCell";
import { GROUP_DRAG_COLUMN_TYPE, GROUP_DRAG_INDEX_TYPE } from "kokotable/renderers/core";
import { useScreen } from "./fixture";

interface Row {
  channel: string;
  region: string;
  status: string;
  amount: number;
  active: boolean;
  ordered_at: string;
}

const helper = createColumnHelper<Row>();
const columns: TableColumnDefs<Row> = buildColumns<Row>([
  helper.text({ key: "channel", header: "채널" }).setGroup(true),
  helper.text({ key: "region", header: "지역" }).setGroup(true),
  helper.text({ key: "status", header: "상태", options: [{ label: "완료", value: "완료" }], group: true }),
  helper.number({ key: "amount", header: "금액" }),
  helper.boolean({ key: "active", header: "사용" }),
  helper.date({ key: "ordered_at", header: "주문일" }),
]);

/**
 * jsdom 에는 DataTransfer 가 없다. 브라우저와 같은 인터페이스(setData/getData/types)
 * 를 가진 모의 객체를 만들어 `fireEvent` 의 `dataTransfer` 로 넘긴다.
 */
function fakeDataTransfer(initial: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    effectAllowed: "uninitialized",
    dropEffect: "none",
    get types() { return Array.from(store.keys()); },
    setData(type: string, value: string) { store.set(type, value); },
    getData(type: string) { return store.get(type) ?? ""; },
    clearData() { store.clear(); },
  };
}

/**
 * jsdom 에는 DragEvent 도 없다 — testing-library 는 생성자가 없으면 일반 Event 로
 * 만들어 `clientX` 가 사라진다. 드롭 위치 계산이 clientX 를 보므로 MouseEvent 기반으로 채운다.
 */
if (typeof (window as unknown as { DragEvent?: unknown }).DragEvent === "undefined") {
  (window as unknown as { DragEvent: unknown }).DragEvent = class DragEvent extends MouseEvent {};
}

function Harness({ initial = [] as string[] }) {
  const [grouping, setGrouping] = useState<string[]>(initial);
  return (
    <>
      <GroupingBar grouping={grouping} onChange={setGrouping} columns={columns} />
      <span data-testid="grouping">{grouping.join(",")}</span>
    </>
  );
}

const chipOf = (label: string) => screen.getByText(label).closest("[data-group-index]") as HTMLElement;
const bar = () => screen.getByTestId("grouping-bar");

describe("GroupingBar 드래그", () => {
  it("칩을 끌어 다른 틈에 놓으면 순서가 바뀐다", () => {
    render(<Harness initial={["channel", "region", "status"]} />);
    const dt = fakeDataTransfer();

    // 3번째(상태)를 맨 앞으로 — jsdom 은 rect 가 전부 0 이라 clientX 가 음수면 첫 틈이다
    act(() => { fireEvent.dragStart(chipOf("3. 상태"), { dataTransfer: dt }); });
    expect(dt.getData(GROUP_DRAG_INDEX_TYPE)).toBe("2");
    expect(dt.getData(GROUP_DRAG_COLUMN_TYPE)).toBe("status");

    act(() => { fireEvent.dragOver(bar(), { dataTransfer: dt, clientX: -1 }); });
    act(() => { fireEvent.drop(bar(), { dataTransfer: dt, clientX: -1 }); });
    expect(screen.getByTestId("grouping").textContent).toBe("status,channel,region");

    // 바 안에서 처리됐으니 dragend 에 dropEffect 가 none 이어도 해제되지 않는다
    act(() => { fireEvent.dragEnd(chipOf("1. 상태"), { dataTransfer: dt }); });
    expect(screen.getByTestId("grouping").textContent).toBe("status,channel,region");
  });

  it("칩을 맨 뒤 틈에 놓으면 하위 계층이 된다", () => {
    render(<Harness initial={["channel", "region", "status"]} />);
    const dt = fakeDataTransfer();
    act(() => { fireEvent.dragStart(chipOf("1. 채널"), { dataTransfer: dt }); });
    // rect 가 0 이라 clientX 100 은 모든 칩의 오른쪽 — 마지막 틈
    act(() => { fireEvent.dragOver(bar(), { dataTransfer: dt, clientX: 100 }); });
    act(() => { fireEvent.drop(bar(), { dataTransfer: dt, clientX: 100 }); });
    expect(screen.getByTestId("grouping").textContent).toBe("region,status,channel");
  });

  it("헤더에서 끌어온 컬럼(text/koko-column)을 놓으면 그룹이 추가된다", () => {
    render(<Harness initial={["channel"]} />);
    const dt = fakeDataTransfer({ [GROUP_DRAG_COLUMN_TYPE]: "region" });
    act(() => { fireEvent.dragOver(bar(), { dataTransfer: dt, clientX: 100 }); });
    act(() => { fireEvent.drop(bar(), { dataTransfer: dt, clientX: 100 }); });
    expect(screen.getByTestId("grouping").textContent).toBe("channel,region");
    expect(screen.getByText("2. 지역")).toBeTruthy();
  });

  it("그룹 불가 컬럼(숫자)은 놓아도 추가되지 않고 알린다", () => {
    render(<Harness initial={["channel"]} />);
    const dt = fakeDataTransfer({ [GROUP_DRAG_COLUMN_TYPE]: "amount" });
    act(() => { fireEvent.dragOver(bar(), { dataTransfer: dt }); });
    act(() => { fireEvent.drop(bar(), { dataTransfer: dt }); });
    expect(screen.getByTestId("grouping").textContent).toBe("channel");
    expect(screen.getByText(GROUP_REJECTED_MESSAGE)).toBeTruthy();
    expect(bar().getAttribute("data-drag-state")).toBe("rejected");
  });

  it("칩을 바 밖으로 끌어내 놓으면(dropEffect none, 바 rect 밖 좌표) 해제된다", () => {
    render(<Harness initial={["channel", "region"]} />);
    const dt = fakeDataTransfer();
    act(() => { fireEvent.dragStart(chipOf("2. 지역"), { dataTransfer: dt }); });
    dt.dropEffect = "none";
    // jsdom 의 바 rect 는 (0,0,0,0) — 양수 좌표는 바 밖이다
    act(() => { fireEvent.dragEnd(chipOf("2. 지역"), { dataTransfer: dt, clientX: 300, clientY: 400 }); });
    expect(screen.getByTestId("grouping").textContent).toBe("channel");
  });

  it("Escape 로 취소하면(좌표 0,0) 해제되지 않는다", () => {
    render(<Harness initial={["channel", "region"]} />);
    const dt = fakeDataTransfer();
    act(() => { fireEvent.dragStart(chipOf("2. 지역"), { dataTransfer: dt }); });
    dt.dropEffect = "none";
    act(() => { fireEvent.dragEnd(chipOf("2. 지역"), { dataTransfer: dt, clientX: 0, clientY: 0 }); });
    expect(screen.getByTestId("grouping").textContent).toBe("channel,region");
  });

  it("칩의 x 로도 해제된다 (기존 조작 유지)", () => {
    render(<Harness initial={["channel", "region"]} />);
    const chip = chipOf("1. 채널");
    act(() => { fireEvent.click(chip.querySelector("button")!); });
    expect(screen.getByTestId("grouping").textContent).toBe("region");
  });

  it("enableDrag=false 면 칩이 draggable 이 아니다", () => {
    render(<GroupingBar grouping={["channel"]} onChange={() => {}} columns={columns} enableDrag={false} />);
    expect(chipOf("1. 채널").getAttribute("draggable")).not.toBe("true");
  });
});

describe("HeaderCell draggableGroup", () => {
  function Screen({ enable, order }: { enable: boolean; order?: boolean }) {
    const { table } = useScreen({ tableOptions: enable ? { enableGrouping: true } : undefined });
    const header = table.getHeaderGroups()[0]!.headers.find((h) => h.column.id === "channel")!;
    return (
      <table><thead><tr><HeaderCell header={header} table={table} draggableOrder={order} /></tr></thead></table>
    );
  }

  it("table.options.enableGrouping 이면 헤더가 draggable 이고 컬럼 id 를 싣는다", () => {
    render(<Screen enable />);
    const cell = screen.getByText("채널").closest("th,td")!;
    expect(cell.getAttribute("draggable")).toBe("true");
    const dt = fakeDataTransfer();
    act(() => { fireEvent.dragStart(cell, { dataTransfer: dt }); });
    expect(dt.getData(GROUP_DRAG_COLUMN_TYPE)).toBe("channel");
  });

  it("그룹 드래그가 없어도 순서 드래그(기본 on) 때문에 draggable 이다 — 둘 다 끄면 아니다", () => {
    render(<Screen enable={false} />);
    expect(screen.getByText("채널").closest("th,td")!.getAttribute("draggable")).toBe("true");
    cleanup();
    render(<Screen enable={false} order={false} />);
    expect(screen.getByText("채널").closest("th,td")!.getAttribute("draggable")).toBeNull();
  });
});

describe("AggregationChips", () => {
  function Harness2({ initial = {} as AggregationSpec }) {
    const [value, setValue] = useState<AggregationSpec>(initial);
    return (
      <>
        <AggregationChips value={value} onChange={setValue} columns={columns} />
        <span data-testid="spec">{JSON.stringify(value)}</span>
      </>
    );
  }

  it("숫자·enum·boolean 컬럼만 후보이고 타입별 함수가 다르다", () => {
    const list = aggregatableColumns(columns);
    expect(list.map((c) => c.id)).toEqual(["status", "amount", "active"]);
    expect(list.find((c) => c.id === "amount")!.keys).toContain("sum");
    expect(list.find((c) => c.id === "status")!.keys).not.toContain("sum");
    expect(list.find((c) => c.id === "active")!.keys).toContain("count_true");
    // 서버 전용이면 클라이언트 전용 함수(median 등)가 빠진다
    expect(aggregatableColumns(columns, { serverOnly: true }).find((c) => c.id === "amount")!.keys)
      .not.toContain("median");
  });

  it("칩을 누르면 켜지고 다시 누르면 꺼지며 빈 컬럼 키는 지운다", () => {
    render(<Harness2 initial={{ amount: ["sum"] }} />);
    const avg = screen.getByRole("button", { name: "금액 평균" });
    expect(screen.getByRole("button", { name: "금액 합계" }).getAttribute("aria-pressed")).toBe("true");
    act(() => { fireEvent.click(avg); });
    expect(JSON.parse(screen.getByTestId("spec").textContent!)).toEqual({ amount: ["sum", "avg"] });
    act(() => { fireEvent.click(screen.getByRole("button", { name: "금액 합계" })); });
    act(() => { fireEvent.click(screen.getByRole("button", { name: "금액 평균" })); });
    expect(JSON.parse(screen.getByTestId("spec").textContent!)).toEqual({});
  });

  it("toggleAggregation 은 원본을 바꾸지 않는다", () => {
    const spec: AggregationSpec = { amount: ["sum"] };
    const next = toggleAggregation(spec, "status", "count_distinct");
    expect(spec).toEqual({ amount: ["sum"] });
    expect(next).toEqual({ amount: ["sum"], status: ["count_distinct"] });
  });
});
