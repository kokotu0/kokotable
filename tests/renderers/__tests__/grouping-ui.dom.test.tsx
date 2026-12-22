import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useMemo, useState } from "react";
import { type TableColumnDefs } from "@koko-table/core";
import { buildColumns } from "../../../packages/core/src/columns/ColumnBuilder";
import { createColumnHelper } from "../../../packages/core/src/columns/helper";
import { useGrouping, type AggregationSpec } from "kokotable/engine";
import { GroupingSettingsButton } from "#kit";
import { GroupingBar } from "#kit";
import { StepExpandButton } from "../../../packages/renderers/core/src/view/grouping/StepExpandButton";

interface Row {
  channel: string;
  region: string;
  status: string;
  amount: number;
  ordered_at: string;
}

const helper = createColumnHelper<Row>();
const columns: TableColumnDefs<Row> = buildColumns<Row>([
  helper.text({ key: "channel", header: "채널" }).setGroup(true),
  helper.text({ key: "region", header: "지역" }).setGroup(true),
  helper.text({ key: "status", header: "상태" }).setGroup(true),
  helper.number({ key: "amount", header: "금액" }),
  helper.date({ key: "ordered_at", header: "주문일" }),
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

  it("비어 있으면 드래그 힌트를 보인다", () => {
    render(<Harness />);
    expect(screen.getByText("열을 드래그하여 그룹핑")).toBeTruthy();
    expect(screen.getByTestId("grouping-bar").getAttribute("data-drag-state")).toBe("empty");
  });

  it("기준을 추가한다", () => {
    render(<Harness />);
    act(() => { fireEvent.keyDown(screen.getByRole("button", { name: "그룹 기준 추가" }), { key: "Enter" }); });
    act(() => { fireEvent.click(screen.getByText("채널")); });
    expect(screen.getByTestId("grouping").textContent).toBe("channel");
    expect(screen.getByText("1. 채널")).toBeTruthy();
  });

  it("setGroup(true) 를 선언한 열만 후보다 — 숫자·날짜라서 빠지는 게 아니라 선언이 없어서 빠진다", () => {
    render(<Harness />);
    act(() => { fireEvent.keyDown(screen.getByRole("button", { name: "그룹 기준 추가" }), { key: "Enter" }); });
    expect(screen.getByText("채널")).toBeTruthy();
    expect(screen.queryByText("금액")).toBeNull();
    expect(screen.queryByText("주문일")).toBeNull();
  });

  describe("판정은 enableGrouping === true 하나", () => {
    interface PRow { item_idx: number; qty: number; work_date: string; name: string; memo: string }
    const h = createColumnHelper<PRow>();
    const pcols: TableColumnDefs<PRow> = buildColumns<PRow>([
      h.number({ key: "item_idx", header: "품목" }).setGroup(true),
      h.number({ key: "qty", header: "수량" }),
      h.date({ key: "work_date", header: "작업일" }).setGroup(true),
      h.text({ key: "name", header: "이름" }),
      h.text({ key: "memo", header: "메모" }).setGroup(false),
    ]);
    function PHarness({ initial = [] as string[] }) {
      const [grouping, setGrouping] = useState<string[]>(initial);
      return (
        <>
          <GroupingBar grouping={grouping} onChange={setGrouping} columns={pcols} />
          <span data-testid="grouping">{grouping.join(",")}</span>
        </>
      );
    }

    it("+ 목록 — 선언한 숫자·날짜는 있고, 선언 없는 텍스트·숫자와 false 는 없다", () => {
      render(<PHarness />);
      act(() => { fireEvent.keyDown(screen.getByRole("button", { name: "그룹 기준 추가" }), { key: "Enter" }); });
      const menu = screen.getByRole("menu");
      expect(within(menu).getByText("품목")).toBeTruthy();
      expect(within(menu).getByText("작업일")).toBeTruthy();
      expect(within(menu).queryByText("수량")).toBeNull();
      expect(within(menu).queryByText("이름")).toBeNull();
      expect(within(menu).queryByText("메모")).toBeNull();
    });

    it("칩 라벨은 후보가 아닌 열이어도 헤더로 — id 로 새지 않는다", () => {
      render(<PHarness initial={["item_idx", "qty"]} />);
      expect(screen.getByText("1. 품목")).toBeTruthy();
      expect(screen.getByText("2. 수량")).toBeTruthy();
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

  it("양 끝에서는 이동 버튼이 비활성", () => {
    render(<Harness initial={["channel", "region"]} />);
    expect(screen.getByRole("button", { name: "채널 상위로" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("button", { name: "지역 하위로" }).hasAttribute("disabled")).toBe(true);
  });

  it("칩에서 제거한다", () => {
    render(<Harness initial={["channel", "region"]} />);
    // MUI Chip 의 삭제 아이콘은 CancelIcon
    const chip = screen.getByText("1. 채널").closest("[data-group-index]")!;
    act(() => { fireEvent.click(chip.querySelector("button")!); });
    expect(screen.getByTestId("grouping").textContent).toBe("region");
  });

  it("전체 해제", () => {
    render(<Harness initial={["channel", "region"]} />);
    act(() => { fireEvent.click(screen.getByText("해제")); });
    expect(screen.getByTestId("grouping").textContent).toBe("");
  });

  it("이미 쓴 기준은 추가 목록에 안 나온다", () => {
    render(<Harness initial={["channel"]} />);
    act(() => { fireEvent.keyDown(screen.getByRole("button", { name: "그룹 기준 추가" }), { key: "Enter" }); });
    // 칩의 "1. 채널" 은 있지만 메뉴 항목 "채널" 은 없다
    expect(screen.queryByRole("menuitem", { name: "채널" })).toBeNull();
    expect(screen.getByRole("menuitem", { name: "지역" })).toBeTruthy();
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

  it("그룹이 없으면 아무것도 안 그린다", () => {
    const { container } = render(<Harness grouping={[]} />);
    expect(container.querySelector("button")).toBeNull();
  });

  it("현재 깊이를 보여준다", () => {
    render(<Harness grouping={["channel", "region"]} />);
    expect(screen.getByText("0/2")).toBeTruthy();
  });

  it("한 단계씩 펼친다", () => {
    render(<Harness grouping={["channel", "region"]} />);
    const before = Number(screen.getByTestId("items").textContent);
    act(() => { fireEvent.click(screen.getByRole("button", { name: "한 단계 펼치기" })); });
    expect(screen.getByText("1/2")).toBeTruthy();
    expect(Number(screen.getByTestId("items").textContent)).toBeGreaterThan(before);
  });

  it("끝까지 펼치면 더 못 펼친다", () => {
    render(<Harness grouping={["channel", "region"]} />);
    act(() => { fireEvent.click(screen.getByRole("button", { name: "한 단계 펼치기" })); });
    act(() => { fireEvent.click(screen.getByRole("button", { name: "한 단계 펼치기" })); });
    expect(screen.getByText("2/2")).toBeTruthy();
    expect(screen.getByRole("button", { name: "한 단계 펼치기" }).hasAttribute("disabled")).toBe(true);
  });

  it("한 단계씩 접는다", () => {
    render(<Harness grouping={["channel", "region"]} />);
    act(() => { fireEvent.click(screen.getByRole("button", { name: "한 단계 펼치기" })); });
    act(() => { fireEvent.click(screen.getByRole("button", { name: "한 단계 접기" })); });
    expect(screen.getByText("0/2")).toBeTruthy();
    expect(screen.getByRole("button", { name: "한 단계 접기" }).hasAttribute("disabled")).toBe(true);
  });
});

describe("GroupingBar 옵션 슬롯", () => {
  it("그룹 컬럼 배치 토글은 바에 없고 GroupingSettingsButton 팝오버 안에 있다 — 누르면 콜백이 온다", () => {
    const onMode = vi.fn();
    render(
      <GroupingBar
        grouping={["channel"]} onChange={() => {}} columns={columns}
        extra={<GroupingSettingsButton columns={columns} groupedColumnMode="reorder" onGroupedColumnModeChange={onMode} />}
      />,
    );
    expect(screen.queryByRole("group", { name: "그룹 컬럼 배치" })).toBeNull();
    act(() => { fireEvent.click(screen.getByLabelText("그룹 설정")); });
    const reorder = screen.getByRole("radio", { name: "앞으로 모으기" });
    expect(reorder.getAttribute("aria-checked")).toBe("true");
    act(() => { fireEvent.click(screen.getByRole("radio", { name: "본문에서 빼기" })); });
    expect(onMode).toHaveBeenCalledWith("remove");
  });

  it("배치 크기 선택 UI 는 없다 — 기본값(100)을 쓰고 사용자가 고르지 않는다. extra 슬롯은 오른쪽에 붙는다", () => {
    render(
      <GroupingBar grouping={["channel"]} onChange={() => {}} columns={columns} extra={<span data-testid="extra">X</span>} />,
    );
    expect(screen.queryByRole("combobox", { name: "배치 크기" })).toBeNull();
    expect(screen.getByTestId("extra")).toBeTruthy();
  });
});
