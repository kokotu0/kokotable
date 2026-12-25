import { describe, expect, it } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useMemo, useState } from "react";
import { type TableColumnDefs } from "kokotable";
import { defineColumns } from "../../../packages/core/src/columns/defineColumns";
import { useGrouping, type AggregationSpec } from "kokotable/engine";
import { GroupingBar } from "#kit";
import { StepExpandButton } from "../../../packages/renderers/core/src/view/grouping/StepExpandButton";

interface Row {
  channel: string;
  region: string;
  status: string;
  amount: number;
  ordered_at: string;
}

const columns: TableColumnDefs<Row> = defineColumns<Row>([
  { type: "text", key: "channel", header: "채널", group: true },
  { type: "text", key: "region", header: "지역", group: true },
  { type: "text", key: "status", header: "상태", group: true },
  { type: "number", key: "amount", header: "금액" },
  { type: "date", key: "ordered_at", header: "주문일" },
]);

const rows: Row[] = [
  { channel: "쿠팡", region: "서울", status: "완료", amount: 100, ordered_at: "2025-01-01" },
  { channel: "쿠팡", region: "부산", status: "대기", amount: 200, ordered_at: "2025-01-02" },
  { channel: "네이버", region: "서울", status: "완료", amount: 300, ordered_at: "2025-01-03" },
];

describe("GroupingBar", () => {
  function Harness({ initial = [] as string[] }) {
    const [grouping, setGrouping] = useState<string[]>(initial);
    return (
      <>
        <GroupingBar grouping={grouping} onChange={setGrouping} columns={columns} />
        <span data-testid="grouping">{grouping.join(",")}</span>
      </>
    );
  }

  it("기준을 추가한다", () => {
    render(<Harness />);
    act(() => { fireEvent.keyDown(screen.getByRole("button", { name: "그룹 기준 추가" }), { key: "Enter" }); });
    act(() => { fireEvent.click(screen.getByText("채널")); });
    expect(screen.getByTestId("grouping").textContent).toBe("channel");
    expect(screen.getByText("1. 채널")).toBeTruthy();
  });

  describe("판정은 enableGrouping === true 하나", () => {
    interface PRow { item_idx: number; qty: number; work_date: string; name: string; memo: string }
    const pcols: TableColumnDefs<PRow> = defineColumns<PRow>([
      { type: "number", key: "item_idx", header: "품목", group: true },
      { type: "number", key: "qty", header: "수량" },
      { type: "date", key: "work_date", header: "작업일", group: true },
      { type: "text", key: "name", header: "이름" },
      { type: "text", key: "memo", header: "메모", group: false },
    ]);
    it("+ 목록 — 선언한 숫자·날짜는 있고, 선언 없는 텍스트·숫자와 false 는 없다", () => {
      render(<GroupingBar grouping={[]} onChange={() => {}} columns={pcols} />);
      act(() => { fireEvent.keyDown(screen.getByRole("button", { name: "그룹 기준 추가" }), { key: "Enter" }); });
      const menu = screen.getByRole("menu");
      expect(within(menu).getByText("품목")).toBeTruthy();
      expect(within(menu).getByText("작업일")).toBeTruthy();
      expect(within(menu).queryByText("수량")).toBeNull();
      expect(within(menu).queryByText("이름")).toBeNull();
      expect(within(menu).queryByText("메모")).toBeNull();
    });

    it("다단 헤더 안의 열도 후보·라벨이 된다", () => {
      const nested = [{ header: "생산", columns: pcols }] as unknown as TableColumnDefs<PRow>;
      render(<GroupingBar grouping={["item_idx"]} onChange={() => {}} columns={nested} />);
      expect(screen.getByText("1. 품목")).toBeTruthy();
      act(() => { fireEvent.keyDown(screen.getByRole("button", { name: "그룹 기준 추가" }), { key: "Enter" }); });
      expect(within(screen.getByRole("menu")).getByText("작업일")).toBeTruthy();
    });
  });

  it("순서가 곧 계층이다 — 좌우로 옮긴다", () => {
    render(<Harness initial={["channel", "region"]} />);
    expect(screen.getByTestId("grouping").textContent).toBe("channel,region");
    act(() => { fireEvent.click(screen.getByRole("button", { name: "지역 상위로" })); });
    expect(screen.getByTestId("grouping").textContent).toBe("region,channel");
    expect(screen.getByText("1. 지역")).toBeTruthy();
  });

  it("칩에서 제거한다", () => {
    render(<Harness initial={["channel", "region"]} />);
    const chip = screen.getByText("1. 채널").closest("[data-group-index]")!;
    act(() => { fireEvent.click(chip.querySelector("button")!); });
    expect(screen.getByTestId("grouping").textContent).toBe("region");
  });
});

describe("StepExpandButton", () => {
  function Harness({ grouping }: { grouping: string[] }) {
    const aggregation = useMemo<AggregationSpec>(() => ({ amount: ["sum"] }), []);
    const group = useGrouping<Row>({ rows, columns, grouping, aggregation });
    return (
      <>
        <StepExpandButton variant="buttons" expand={group.expand} />
        <span data-testid="items">{group.items.length}</span>
      </>
    );
  }

  it("한 단계씩 펼친다", () => {
    render(<Harness grouping={["channel", "region"]} />);
    const before = Number(screen.getByTestId("items").textContent);
    act(() => { fireEvent.click(screen.getByRole("button", { name: "한 단계 펼치기" })); });
    expect(screen.getByText("1/2")).toBeTruthy();
    expect(Number(screen.getByTestId("items").textContent)).toBeGreaterThan(before);
  });
});

