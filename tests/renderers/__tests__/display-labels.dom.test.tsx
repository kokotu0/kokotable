import { choices, openSelect, selectedLabel } from "./selectMenu";
// 표시 문구 — 쪽 크기 '전체', 묶었을 때의 그룹 단위(두 모드), EN_LABELS 에서 선택 바·단계 펼침·적용 조건 창이 영어
import { describe, expect, it } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { PAGE_SIZE_ALL } from "@koko-table/core";
import { tableOptions } from "../../../packages/core/src/definition/types";
import { useClientTable } from "../../../packages/core/src/definition/useDefinition";
import { type ExpandState, type SelectionSource } from "kokotable/engine";
import { type TableQueryFn } from "../../../packages/core/src/types/data";
import { useServerTable } from "../../../packages/core/src/server/useServerTable";
import { AppliedFiltersButton, KokoProvider, SelectionBar } from "#kit";
import { EN_LABELS } from "kokotable/renderers/core";
import { StepExpandButton } from "../../../packages/renderers/core/src/view/grouping/StepExpandButton";
import { KokoTableScreen } from "../../../packages/renderers/core/src/view/KokoTable";
import { makeColumns, makeRows, type Row } from "./fixture";

const columns = makeColumns();

describe("쪽 바 문구", () => {
  it("쪽 크기가 전체(PAGE_SIZE_ALL)면 '999999행' 이 아니라 '전체'", () => {
    const definition = tableOptions<Row>({
      key: "labels-all", columns, data: makeRows(40), row: { id: (row) => String(row.idx) },
      initial: { pagination: { pageIndex: 0, pageSize: PAGE_SIZE_ALL } },
    });
    function Screen() {
      return <KokoTableScreen bundle={useClientTable(definition)} />;
    }
    render(<Screen />);
    const select = screen.getByLabelText("페이지당 행 수");
    expect(selectedLabel(select)).toBe("전체");
    openSelect(select);
    const labels = choices().map(option => option.textContent);
    expect(labels).toContain("전체");
    expect(labels).not.toContain(`${PAGE_SIZE_ALL}행`);
  });

  it("EN_LABELS 면 전체 쪽 크기가 'All'", () => {
    const definition = tableOptions<Row>({
      key: "labels-all-en", columns, data: makeRows(40), row: { id: (row) => String(row.idx) },
      initial: { pagination: { pageIndex: 0, pageSize: PAGE_SIZE_ALL } },
    });
    function Screen() {
      return <KokoTableScreen bundle={useClientTable(definition)} />;
    }
    render(<KokoProvider labels={EN_LABELS}><Screen /></KokoProvider>);
    expect(selectedLabel(screen.getByLabelText("Rows per page"))).toBe("All");
  });

  it("클라이언트 모드에서 묶어도 쪽은 맨 위 그룹을 세므로 그룹 문구", () => {
    const definition = tableOptions<Row>({
      key: "labels-client-group", columns, data: makeRows(40), row: { id: (row) => String(row.idx) },
      grouping: { enabled: true, initial: ["channel"] },
      initial: { pagination: { pageIndex: 0, pageSize: 30 } },
    });
    function Screen() {
      return <KokoTableScreen bundle={useClientTable(definition)} />;
    }
    render(<Screen />);
    // 40행이 채널 둘로 묶여 전체 수가 그룹 수 — 서버 모드와 같은 문구
    expect(screen.getByText("1–2 / 2개 그룹")).toBeTruthy();
    expect(selectedLabel(screen.getByLabelText("페이지당 그룹 수"))).toBe("30개 그룹");
  });

  it("서버 모드에서 묶으면 전체 수와 쪽 크기를 그룹으로 부른다", async () => {
    // 묶은 요청에는 맨 위 그룹 노드만, total 은 그룹 수 — 백엔드 GroupMixin 과 같은 모양
    const queryFn: TableQueryFn<Row> = async (request) => {
      if ((request.grouping ?? []).length > 0 && (request.groupExpansion?.path ?? []).length === 0) {
        return {
          data: [],
          meta: { total_count: 2 },
          groups: {
            nodes: [
              { group_key: "channel", group_value: "쿠팡", count: 20, aggregates: {} },
              { group_key: "channel", group_value: "네이버", count: 20, aggregates: {} },
            ],
          },
        };
      }
      const rows = makeRows(40);
      return { data: rows.slice(0, 30), meta: { total_count: rows.length }, groups: null };
    };
    const definition = tableOptions<Row>({
      key: "labels-server-group", columns, row: { id: (row) => String(row.idx) },
      server: { queryFn },
      grouping: { enabled: true, initial: ["channel"] },
      initial: { pagination: { pageIndex: 0, pageSize: 30 } },
    });
    function Screen() {
      return <KokoTableScreen bundle={useServerTable(definition)} />;
    }
    const view = render(<Screen />);
    expect(await screen.findByText("1–2 / 2개 그룹")).toBeTruthy();
    expect(selectedLabel(screen.getByLabelText("페이지당 그룹 수"))).toBe("30개 그룹");
    view.unmount();

    render(<KokoProvider labels={EN_LABELS}><Screen /></KokoProvider>);
    expect(await screen.findByText("1–2 / 2 groups")).toBeTruthy();
    expect(selectedLabel(screen.getByLabelText("Groups per page"))).toBe("30 groups / page");
  });
});

describe("EN_LABELS — 선택 바 · 단계 펼침 · 적용 조건 창", () => {
  it("선택 바가 영어", () => {
    const source: SelectionSource<Row> = {
      getSelectedRows: () => makeRows(2),
      selectAll: () => {},
      deselectAll: () => {},
      isAllSelected: () => false,
      isSomeSelected: () => true,
    };
    render(<KokoProvider labels={EN_LABELS}><SelectionBar source={source} /></KokoProvider>);
    const bar = screen.getByRole("toolbar", { name: "Selection actions" });
    expect(within(bar).getByText("2 selected")).toBeTruthy();
    expect(within(bar).getByRole("checkbox", { name: "Select all" })).toBeTruthy();
    expect(within(bar).getByRole("button", { name: "Clear" })).toBeTruthy();
  });

  it("단계 펼침 단추가 영어 — 아이콘·메뉴·단추 묶음", () => {
    const expand: ExpandState = {
      isExpanded: () => false, toggle: () => {}, expandAll: () => {}, collapseAll: () => {}, expandToDepth: () => {},
      depth: 1, maxDepth: 2, canExpand: true,
    };
    render(
      <KokoProvider labels={EN_LABELS}>
        <StepExpandButton expand={expand} levelLabels={["Channel", "Customer"]} />
        <StepExpandButton expand={expand} variant="buttons" />
      </KokoProvider>,
    );
    // 메뉴가 열리면 뒤의 단추는 aria-hidden 이라 단추 묶음을 먼저 본다
    expect(screen.getByRole("button", { name: "Collapse one level" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Expand one level" })).toBeTruthy();
    const icon = screen.getByRole("button", { name: "Expand to level 2" });
    act(() => { fireEvent.contextMenu(icon); });
    expect(screen.getByRole("menuitem", { name: "Expand to level 1 (Channel)" })).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: "Expand all" })).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: "Collapse all" })).toBeTruthy();
  });

  it("적용 조건 창이 영어 — 제목·구역·즉시 적용 항목", () => {
    const definition = tableOptions<Row>({
      key: "labels-status-en", columns, data: makeRows(5), row: { id: (row) => String(row.idx) },
      initial: { sorting: [{ id: "amount", desc: true }] },
    });
    function Screen() {
      const bundle = useClientTable(definition);
      return <AppliedFiltersButton search={bundle.search} />;
    }
    render(<KokoProvider labels={EN_LABELS}><Screen /></KokoProvider>);
    act(() => { fireEvent.click(screen.getByRole("button", { name: "Show applied filters" })); });
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Applied filters")).toBeTruthy();
    expect(within(dialog).getByText("Column filters")).toBeTruthy();
    expect(within(dialog).getByText("No column filters applied")).toBeTruthy();
    expect(within(dialog).getByText("Applied immediately")).toBeTruthy();
    expect(within(dialog).getByText("Sort: 금액 descending")).toBeTruthy();
    // 걸리지 않은 것은 "(none)" 으로 적지 않는다
    expect(within(dialog).queryByText(/\(none\)/)).toBeNull();
    expect(within(dialog).getAllByRole("button", { name: "Close" }).length).toBeGreaterThan(0);
  });
});
