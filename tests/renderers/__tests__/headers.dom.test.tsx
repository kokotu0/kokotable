import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import type { TableOptions } from "@tanstack/react-table";
import { buildColumns } from "../../../packages/core/src/columns/ColumnBuilder";
import { createColumnHelper } from "../../../packages/core/src/columns/helper";
import { contentSource, sortSource } from "kokotable/engine";
import { KokoProvider, TableContent, defineHeader, type HeaderDef } from "#kit";
import { defaultHeader, compactHeader } from "../../../packages/renderers/core/src/view/headers/defaultHeader";
import { rows, useScreen, type Row } from "./fixture";

const helper = createColumnHelper<Row>();

function Table({ columns, tableOptions, ...rest }: {
  columns?: ReturnType<typeof buildColumns<Row>>;
  tableOptions?: Partial<TableOptions<Row>>;
} & Partial<Omit<React.ComponentProps<typeof TableContent<Row>>, "table" | "content" | "sort">>) {
  const { table, data, search } = useScreen({ columns, data: rows, tableOptions });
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
      <span data-testid="pinning">{JSON.stringify(table.getState().columnPinning)}</span>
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

  it("render 로 헤더 셀 내용을 통째로 바꾼다 — slots 를 받아 일부는 재사용할 수 있다", () => {
    const header = defineHeader<Row>({
      id: "whole",
      render: (ctx, slots) => (
        <div data-testid={`h-${ctx.column.id}`}>
          [{ctx.defaultContent}]{slots.menuTrigger(ctx)}
        </div>
      ),
    });
    render(
      <KokoProvider headers={[header]}>
        <Table />
      </KokoProvider>,
    );
    expect(screen.getByTestId("h-amount").textContent).toBe("[금액]");
    // 기본 메뉴 트리거를 재사용했으므로 버튼이 있다
    expect(screen.getByRole("button", { name: "금액 컬럼 메뉴" })).toBeTruthy();
    // 정렬 화살표(기본 배치)는 없다
    expect(document.querySelector(".koko-sort-indicator")).toBeNull();
  });
});

describe("화면 읽기 프로그램이 읽는 열 이름", () => {
  it("머리 칸 · 메뉴 단추 · 폭 손잡이가 필드 이름이 아니라 보이는 이름을 읽는다", () => {
    render(<Table tableOptions={{ enableColumnResizing: true }} />);
    // 메뉴 단추나 폭 손잡이의 글이 열 이름에 섞이지 않는다
    expect(screen.getByRole("columnheader", { name: "금액" }).dataset.columnId).toBe("amount");
    expect(screen.getByRole("button", { name: "금액 컬럼 메뉴" })).toBeTruthy();
    expect(within(th("amount")).getByRole("separator").getAttribute("aria-label")).toBe("금액 너비 조절");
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

describe("defineHeader — 적용 순서", () => {
  it("meta.header(id 또는 정의) > Provider headers 중 when 이 참인 첫 정의 > 기본", () => {
    const provided = defineHeader<Row>({ id: "provided", when: (ctx) => ctx.column.id !== "memo", rules: { canHide: () => false } });
    const inline: HeaderDef<Row> = defineHeader<Row>({ id: "inline", rules: { canHide: () => true } });
    const columns = buildColumns<Row>([
      helper.text({ key: "customer", header: { label: "거래처", def: inline } }),
      helper.number({ key: "amount", header: { label: "금액", def: "compact" } }),
      helper.text({ key: "memo", header: "메모" }),
      helper.text({ key: "channel", header: "채널", options: [] }),
    ]);
    render(
      <KokoProvider headers={[provided]}>
        <Table columns={columns} />
      </KokoProvider>,
    );
    expect(th("customer").getAttribute("data-header-def")).toBe("inline");
    expect(th("amount").getAttribute("data-header-def")).toBe(compactHeader.id);
    expect(th("memo").getAttribute("data-header-def")).toBe(defaultHeader.id);
    expect(th("channel").getAttribute("data-header-def")).toBe("provided");
    // compact 는 메뉴 버튼이 없지만 우클릭 메뉴는 열린다
    expect(screen.queryByRole("button", { name: "금액 컬럼 메뉴" })).toBeNull();
    expect(screen.getByRole("button", { name: "메모 컬럼 메뉴" })).toBeTruthy();
    openMenu("amount");
    expect(menuNames()).toContain("숨기기");
    act(() => { fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" }); });
    // Provider 규칙(canHide=false)은 channel 에만, 컬럼 단위 정의(canHide=true)는 customer 에
    openMenu("channel");
    expect(menuNames()).not.toContain("숨기기");
    act(() => { fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" }); });
    openMenu("customer");
    expect(menuNames()).toContain("숨기기");
  });

  it("중첩 Provider 는 안쪽 headers 가 앞에 온다", () => {
    const outer = defineHeader<Row>({ id: "outer", slots: { content: () => <span data-testid="outer">O</span> } });
    const inner = defineHeader<Row>({ id: "inner", when: (ctx) => ctx.column.id === "amount", slots: { content: () => <span data-testid="inner">I</span> } });
    render(
      <KokoProvider headers={[outer]}>
        <KokoProvider headers={[inner]}>
          <Table />
        </KokoProvider>
      </KokoProvider>,
    );
    expect(screen.getAllByTestId("inner").length).toBe(1);
    expect(th("amount").getAttribute("data-header-def")).toBe("inner");
    expect(th("customer").getAttribute("data-header-def")).toBe("outer");
    expect(screen.getAllByTestId("outer").length).toBeGreaterThan(1);
  });
});

describe("defineHeader — 정의 ctx", () => {
  it("슬롯은 sortState · can · labels 를 받고, when 은 매 렌더 다시 평가된다", () => {
    const when = vi.fn((ctx: { column: { id: string } }) => ctx.column.id === "amount");
    const header = defineHeader<Row>({
      id: "probe",
      when,
      slots: {
        content: (ctx) => (
          <span data-testid="probe">
            {ctx.labels.ui.sortAsc}|{String(ctx.can.canSort)}|{String(ctx.can.canResize)}|{ctx.sortState ? "sorted" : "none"}
          </span>
        ),
      },
    });
    render(
      <KokoProvider headers={[header]} labels={{ ui: { sortAsc: "ASC" } }}>
        <Table />
      </KokoProvider>,
    );
    expect(screen.getByTestId("probe").textContent).toBe("ASC|true|false|none");
    expect(when).toHaveBeenCalled();
    act(() => { fireEvent.click(screen.getByText("거래처")); });
    expect(screen.getByTestId("probe").textContent).toBe("ASC|true|false|none");
  });
});

// 컬럼 툴팁과 정렬 안내가 중첩돼 한꺼번에 떴다
describe("헤더 툴팁 — 컬럼 설명이 정렬 안내를 이긴다", () => {
  /**
   * 헤더 라벨 위에 마우스를 올린다. 라벨은 정렬 버튼 **안**에 있으므로 이벤트가 위로 번져
   * 두 Tooltip 이 모두 반응한다 — 실제로 겹쳐 뜨던 경로 그대로다.
   */
  const hover = (label: string) => {
    act(() => { fireEvent.mouseOver(screen.getByText(label)); });
    act(() => { vi.advanceTimersByTime(1000); });
  };

  it("컬럼 툴팁이 있으면 그것만 뜬다", () => {
    vi.useFakeTimers();
    const columns = buildColumns<Row>([
      helper.text({ key: "customer", header: { label: "거래처", tooltip: "발주서의 거래처명" } }),
      // Probe 가 읽는 컬럼 — 없으면 TanStack 이 경고를 찍는다
      helper.number({ key: "amount", header: "금액" }),
    ]);
    render(<Table columns={columns} />);
    expect(screen.getByRole("button", { name: "거래처" })).toBeTruthy();
    hover("거래처");
    const tips = [screen.getByText("거래처").closest("[title]")?.getAttribute("title")];
    expect(tips).toEqual(["발주서의 거래처명"]);
    vi.useRealTimers();
  });

  it("정렬 버튼은 열 이름으로 구분하고 정렬 안내는 설명으로 읽는다", () => {
    vi.useFakeTimers();
    render(<Table />);
    expect(screen.getByRole("button", { name: "거래처", description: /Shift/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: "금액", description: /Shift/ })).toBeTruthy();
    hover("거래처");
    const tips = [screen.getByText("거래처").closest("[title]")?.getAttribute("title")];
    expect(tips).toEqual(["클릭: 정렬 · Shift+클릭: 정렬 추가"]);
    vi.useRealTimers();
  });
});

// 컬럼이 setSort({ descFirst }) 로 선언해도 검색 상태 경로가 무시했다
describe("정렬 첫 방향 — setSort({ descFirst })", () => {
  const sorting = () => JSON.parse(screen.getByTestId("sorting").textContent!);
  const click = (columnId: string) =>
    act(() => { fireEvent.click(th(columnId).querySelector(".koko-header-sort") as HTMLElement); });

  it("descFirst 컬럼은 내림 → 오름 → 해제 로 돈다", () => {
    const columns = buildColumns<Row>([
      helper.number({ key: "amount", header: "금액" }).setSort({ descFirst: true }),
    ]);
    render(<Table columns={columns} />);
    click("amount");
    expect(sorting()).toEqual([{ id: "amount", desc: true }]);
    click("amount");
    expect(sorting()).toEqual([{ id: "amount", desc: false }]);
    click("amount");
    expect(sorting()).toEqual([]);
  });

  it("선언하지 않은 컬럼은 지금 그대로 오름 → 내림 → 해제", () => {
    render(<Table />);
    click("customer");
    expect(sorting()).toEqual([{ id: "customer", desc: false }]);
    click("customer");
    expect(sorting()).toEqual([{ id: "customer", desc: true }]);
    click("customer");
    expect(sorting()).toEqual([]);
  });
});
