import { describe, expect, it } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { defineColumns } from "../../../packages/core/src/columns/defineColumns";
import { contentSource, sortSource } from "kokotable/engine";
import { KokoProvider, TableContent, defineHeader } from "#kit";
import { rows, useScreen, type Row } from "./fixture";

function Table({ columns, ...rest }: {
  columns?: ReturnType<typeof defineColumns<Row>>;
} & Partial<Omit<React.ComponentProps<typeof TableContent<Row>>, "table" | "content" | "sort">>) {
  const { table, data, search } = useScreen({ columns, data: rows });
  return (
    <>
      <TableContent table={table} content={contentSource(data)} sort={sortSource(search)} {...rest} />
      <Probe table={table} />
    </>
  );
}

/** 헤더 셀이 그려진 뒤(형제 컴포넌트) TanStack 상태를 읽는다 — 규칙이 columnDef 에 되써졌는지 본다 */
function Probe({ table }: { table: ReturnType<typeof useScreen>["table"] }) {
  return (
    <>
      <span data-testid="sorting">{JSON.stringify(table.getState().sorting)}</span>
      <span data-testid="canHide">{String(table.getColumn("amount")?.getCanHide())}</span>
    </>
  );
}

const th = (columnId: string) => document.querySelector(`th[data-column-id="${columnId}"]`) as HTMLElement;
const openMenu = (columnId: string) => act(() => { fireEvent.contextMenu(th(columnId), { clientX: 10, clientY: 10 }); });
const menuNames = () => screen.getAllByRole("menuitem").map((el) => el.textContent);

describe("defineHeader — slots", () => {
  it("슬롯 일부만 바꾼다: sortIndicator 와 menuTrigger 교체, 나머지는 기본", () => {
    const header = defineHeader<Row>({
      id: "custom",
      slots: {
        sortIndicator: (ctx) => <span data-testid={`sort-${ctx.column.id}`}>{ctx.sortState ? (ctx.sortState.desc ? "v" : "^") : "-"}</span>,
        menuTrigger: (ctx) => (
          <button data-testid={`menu-${ctx.column.id}`} onClick={(e) => ctx.openMenu(e.currentTarget)}>m</button>
        ),
      },
    });
    render(
      <KokoProvider headers={[header]}>
        <Table />
      </KokoProvider>,
    );
    expect(screen.getByTestId("sort-amount").textContent).toBe("-");
    // 기본 메뉴 버튼은 사라지고 교체한 트리거가 메뉴를 연다
    expect(screen.queryByRole("button", { name: "금액 컬럼 메뉴" })).toBeNull();
    act(() => { fireEvent.click(screen.getByTestId("menu-amount")); });
    act(() => { fireEvent.click(screen.getByRole("menuitem", { name: "내림차순 정렬" })); });
    expect(screen.getByTestId("sort-amount").textContent).toBe("v");
    expect(JSON.parse(screen.getByTestId("sorting").textContent!)).toEqual([{ id: "amount", desc: true }]);
    // 헤더 클릭 정렬은 그대로 동작한다 (기본 배치)
    act(() => { fireEvent.click(screen.getByText("거래처")); });
    expect(screen.getByTestId("sort-customer").textContent).toBe("^");
    expect(th("amount").getAttribute("data-header-def")).toBe("custom");
  });
});

describe("defineHeader — rules", () => {
  it("canPin/canHide/canGroup 이 거짓이면 메뉴에서 빠지고 TanStack getCanHide 도 거짓이 된다", () => {
    const header = defineHeader<Row>({
      id: "locked",
      when: (ctx) => ctx.column.id === "amount",
      rules: { canPin: () => false, canHide: () => false, canGroup: () => false },
    });
    render(
      <KokoProvider headers={[header]}>
        <Table onGroupingChange={() => {}} />
      </KokoProvider>,
    );
    openMenu("amount");
    const names = menuNames();
    expect(names).not.toContain("왼쪽 고정");
    expect(names).not.toContain("숨기기");
    expect(names).not.toContain("그룹 기준에 추가");
    expect(names).toContain("오름차순 정렬");
    expect(screen.getByTestId("canHide").textContent).toBe("false");
    act(() => { fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" }); });
    // 규칙이 없는 다른 컬럼은 그대로
    openMenu("customer");
    expect(menuNames()).toContain("왼쪽 고정");
    expect(menuNames()).toContain("그룹 기준에 추가");
  });

  it("canSort 가 거짓이면 헤더 클릭으로 정렬되지 않고 정렬 항목도 없다", () => {
    const header = defineHeader<Row>({ id: "nosort", rules: { canSort: (ctx) => ctx.column.id !== "amount" } });
    render(
      <KokoProvider headers={[header]}>
        <Table />
      </KokoProvider>,
    );
    act(() => { fireEvent.click(screen.getByText("금액")); });
    expect(JSON.parse(screen.getByTestId("sorting").textContent!)).toEqual([]);
    act(() => { fireEvent.click(screen.getByText("거래처")); });
    expect(JSON.parse(screen.getByTestId("sorting").textContent!)).toEqual([{ id: "customer", desc: false }]);
    openMenu("amount");
    expect(menuNames()).not.toContain("오름차순 정렬");
    expect(menuNames()).toContain("왼쪽 고정");
  });
});

// 컬럼이 sort: { descFirst } 로 선언해도 검색 상태 경로가 무시했다
describe("정렬 첫 방향 — sort: { descFirst }", () => {
  const sorting = () => JSON.parse(screen.getByTestId("sorting").textContent!);
  const click = (columnId: string) =>
    act(() => { fireEvent.click(th(columnId).querySelector(".koko-header-sort") as HTMLElement); });

  it("descFirst 컬럼은 내림 → 오름 → 해제 로 돈다", () => {
    const columns = defineColumns<Row>([
      { type: "number", key: "amount", header: "금액", sort: { descFirst: true } },
    ]);
    render(<Table columns={columns} />);
    click("amount");
    expect(sorting()).toEqual([{ id: "amount", desc: true }]);
    click("amount");
    expect(sorting()).toEqual([{ id: "amount", desc: false }]);
    click("amount");
    expect(sorting()).toEqual([]);
  });
});
