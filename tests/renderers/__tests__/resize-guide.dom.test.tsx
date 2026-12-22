/**
 * 안내선 폭 조절 · 묶이지 않은 열의 손잡이.
 *
 * jsdom 에는 레이아웃이 없으므로 `getBoundingClientRect` 는 전부 0 이다. 그래서
 * - 폭은 **모두 선언**해 둔다(못 박기 단계가 0px 을 박지 않도록),
 * - 배율(`rendered / start`)은 1 로 떨어져 **마우스 px = 선언 폭** 이 된다,
 * - 머리 줄 높이가 필요한 2번 시험에서만 `<tr>` 의 rect 를 가짜로 세운다.
 *
 * 안내선과 손잡이의 실제 위치는 Storybook의 `묶음 머리 › 안내선과묶이지않은열`에서 확인한다.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { useMemo } from "react";
import { type TableColumnDefs } from "@koko-table/core";
import { buildColumns } from "../../../packages/core/src/columns/ColumnBuilder";
import { configureTableDefaults, getTableDefaults } from "../../../packages/core/src/defaults";
import { createColumnHelper } from "../../../packages/core/src/columns/helper";
import { defineTable } from "../../../packages/core/src/definition/types";
import { useDataTable, useTableData, useTableSearch, type DataTable } from "kokotable/engine";
import { useTableFromDefinition } from "../../../packages/core/src/definition/useDefinition";
import { contentSource } from "kokotable/engine";
import { TableContent } from "#kit";
import { KokoTableScreen } from "../../../packages/renderers/core/src/view/KokoTable";

interface Row { idx: number; a: string; b: string; c: string }

const h = createColumnHelper<Row>();
const DATA: Row[] = Array.from({ length: 3 }, (_, i) => ({ idx: i + 1, a: `a${i}`, b: `b${i}`, c: `c${i}` }));

/** 폭을 다 선언한다 — 안 그러면 못 박기가 jsdom 의 0px 을 박는다 */
function columns(): TableColumnDefs<Row> {
  return buildColumns<Row>([
    h.number({ key: "idx", header: "번호", size: 80 }),
    h.text({ key: "a", header: "A", size: 120 }),
    h.text({ key: "b", header: "B", size: 100, minSize: 60 }),
    h.text({ key: "c", header: "C", size: 140 }),
  ]);
}

interface Harness { tableRef: { current: DataTable<Row> | null }; renders: { count: number } }

function setup(mode: "guide" | "onChange", grouped = false): Harness {
  const tableRef: Harness["tableRef"] = { current: null };
  const renders = { count: 0 };

  function Screen() {
    renders.count += 1;
    const cols = useMemo(() => columns(), []);
    const search = useTableSearch<Row>({ columns: cols });
    const tableData = useTableData<Row>({ columns: cols, request: search.request, data: DATA });
    const grouping = useMemo(() => {
      if (!grouped) return undefined;
      const at = (id: string) => cols.find((column) => column.id === id)!;
      // "a" 는 어느 묶음에도 안 들어간다 — 위 줄이 placeholder 가 되는 열
      return [{ id: "head", header: "머리", columns: [at("idx")] }, at("a"),
        { id: "tail", header: "꼬리", columns: [at("b"), at("c")] }] as never;
    }, [cols]);
    const table = useDataTable<Row>({
      columns: cols, search, data: tableData,
      tableOptions: {
        enableColumnResizing: true,
        // 안내선 모드는 TanStack 이 모르는 방식이라 자기 핸들러가 아무것도 안 하도록 onEnd 로 둔다
        columnResizeMode: mode === "guide" ? "onEnd" : "onChange",
        ...(grouping ? { columns: grouping } : {}),
      },
    });
    tableRef.current = table;
    return <TableContent table={table} content={contentSource(tableData)} columnResizeMode={mode} />;
  }

  render(<Screen />);
  return { tableRef, renders };
}

const handleOf = (id: string) =>
  document.querySelector<HTMLElement>(`th[data-column-id="${id}"] [role="separator"][aria-orientation="vertical"]`);
const guide = () => document.querySelector<HTMLElement>("[data-koko-resize-guide]");

function mouse(type: string, target: EventTarget, clientX: number, buttons: number) {
  act(() => {
    target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY: 0, button: 0, buttons }));
  });
}

/** 손잡이를 잡고 `steps` 번 1px 씩 민다 — 놓지는 않는다 */
function dragFrom(id: string, steps: number): number {
  const handle = handleOf(id)!;
  mouse("mousedown", handle, 0, 1);
  for (let i = 1; i <= steps; i += 1) mouse("mousemove", document, i, 1);
  return steps;
}

afterEach(() => { document.body.style.cssText = ""; });

describe("안내선 폭 조절", () => {
  it("끄는 동안 폭이 하나도 안 바뀌고, 놓을 때 끄는 열과 오른쪽 이웃만 바뀐다", () => {
    const { tableRef } = setup("guide");
    const before = { ...tableRef.current!.getState().columnSizing };

    const moved = dragFrom("a", 30);
    // 끄는 동안 — 폭도, TanStack 의 진행 상태도 그대로다
    expect(tableRef.current!.getState().columnSizing).toEqual(before);
    expect(tableRef.current!.getState().columnSizingInfo.isResizingColumn).toBe(false);

    mouse("mouseup", document, moved, 0);
    const after = tableRef.current!.getState().columnSizing;
    expect(after.a).toBe(120 + 30);   // 끄는 열
    expect(after.b).toBe(100 - 30);   // 바로 오른쪽 이웃이 그만큼 내준다
    expect(after.idx).toBeUndefined(); // 왼쪽 열은 손대지 않는다
    expect(after.c).toBeUndefined();   // 이웃 너머도 그대로
  });

  /**
   * 끄는 동안 렌더가 **0** 이다. `onChange` 는 움직임마다 한 번씩이라 20번 밀면 20번 넘는다.
   * (브라우저 실측: 30번 밀기에 onChange 33회 · 안내선 2회. 스토리 `렌더 비용 › 폭조절비용`)
   */
  it("끄는 동안 표가 다시 그려지지 않는다 — onChange 는 움직임마다 그린다", () => {
    const guided = setup("guide");
    const g0 = guided.renders.count;
    const moved = dragFrom("a", 20);
    expect(guided.renders.count - g0).toBe(0);
    mouse("mouseup", document, moved, 0);
    const guideTotal = guided.renders.count - g0;

    cleanup();
    const changing = setup("onChange");
    const c0 = changing.renders.count;
    dragFrom("a", 20);
    const duringChange = changing.renders.count - c0;
    mouse("mouseup", document, 20, 0);

    expect(duringChange).toBeGreaterThanOrEqual(20);  // 움직임마다 한 번씩
    expect(guideTotal).toBeLessThanOrEqual(2);        // 놓을 때 한 번(+상태 정리 한 번)
    expect(guideTotal * 5).toBeLessThan(duringChange);
  });

  it("이웃은 자기 minSize 아래로 내주지 않는다", () => {
    const { tableRef } = setup("guide");
    // b 는 100 에서 minSize 60 까지, 곧 40 만 내줄 수 있다
    const moved = dragFrom("a", 400);
    mouse("mouseup", document, moved, 0);
    const after = tableRef.current!.getState().columnSizing;
    expect(after.a).toBe(120 + 40);
    expect(after.b).toBe(60);
  });

  it("안내선은 잡을 때 보이고 놓을 때 사라진다 — 끄는 동안 left 가 따라온다", () => {
    setup("guide");
    expect(guide()!.style.display).toBe("none");
    const moved = dragFrom("a", 12);
    expect(guide()!.style.display).toBe("block");
    expect(parseFloat(guide()!.style.left)).toBe(12);
    mouse("mouseup", document, moved, 0);
    expect(guide()!.style.display).toBe("none");
  });

  it("창 밖에서 손을 떼면 그만둔다 — 폭을 쓰지 않는다", () => {
    const { tableRef } = setup("guide");
    const before = { ...tableRef.current!.getState().columnSizing };
    dragFrom("a", 10);
    mouse("mousemove", document, 11, 0);  // 버튼이 떼져 있다
    expect(guide()!.style.display).toBe("none");
    // 그 뒤의 움직임은 아무 영향이 없다
    mouse("mousemove", document, 200, 1);
    mouse("mouseup", document, 200, 0);
    expect(tableRef.current!.getState().columnSizing).toEqual(before);
  });

  it("창이 포커스를 잃으면 그만둔다", () => {
    const { tableRef } = setup("guide");
    const before = { ...tableRef.current!.getState().columnSizing };
    dragFrom("a", 10);
    act(() => { window.dispatchEvent(new Event("blur")); });
    expect(guide()!.style.display).toBe("none");
    mouse("mouseup", document, 200, 0);
    expect(tableRef.current!.getState().columnSizing).toEqual(before);
  });

  it("안내선 모드가 아니면 안내선이 없고 TanStack 이 끈다", () => {
    const { tableRef } = setup("onChange");
    expect(guide()).toBeNull();
    const handle = handleOf("a")!;
    mouse("mousedown", handle, 0, 1);
    expect(tableRef.current!.getState().columnSizingInfo.isResizingColumn).toBe("a");
    mouse("mouseup", document, 0, 0);
  });
});

describe("묶이지 않은 열의 손잡이", () => {
  /** 머리 줄에 높이를 준다 — jsdom 은 전부 0 이라 sticky 오프셋이 안 생긴다 */
  const withRowHeight = (height: number) => {
    const spy = vi.spyOn(HTMLTableRowElement.prototype, "getBoundingClientRect")
      .mockImplementation(() => ({
        x: 0, y: 0, top: 0, left: 0, right: 0, bottom: height, width: 0, height,
        toJSON: () => ({}),
      }) as DOMRect);
    return () => spy.mockRestore();
  };

  it("묶음의 오른쪽 끝 잎과 똑같이 위 줄까지 올라간다", () => {
    const restore = withRowHeight(30);
    try {
      setup("guide", true);
      // idx 는 "머리" 묶음의 오른쪽 끝, a 는 묶이지 않은 열, c 는 "꼬리" 묶음의 오른쪽 끝
      const top = (id: string) => getComputedStyle(handleOf(id)!).top;
      expect(top("idx")).toBe("-30px");
      expect(top("a")).toBe("-30px");   // 전에는 0px 이라 위 줄 빈 칸에서 못 잡았다
      expect(top("c")).toBe("-30px");
      // 묶음 **안쪽** 열은 그 자리가 묶음의 오른쪽 끝이 아니므로 안 올라간다
      expect(top("b")).toBe("");
      expect(handleOf("b")!.classList.contains("top-0")).toBe(true);
    } finally { restore(); }
  });

  it("한 줄짜리 머리에서는 아무도 안 올라간다", () => {
    const restore = withRowHeight(30);
    try {
      setup("guide", false);
      for (const id of ["idx", "a", "b", "c"]) {
        expect(handleOf(id)!.classList.contains("top-0")).toBe(true);
        expect(getComputedStyle(handleOf(id)!).top).toBe("");
      }
    } finally { restore(); }
  });
});

/**
 * 앱 기본값으로 켜는 길.
 *
 * 표마다 설정한 `tableOptions.columnResizeMode: "onEnd"` 가
 * 앱 기본값을 이긴다고 보고 네 곳을 지웠다. 그렇지 않다 — 그 자리의 값은 **TanStack 에게 하는 말**이고
 * 안내선 스위치가 아니다. 지울 필요가 없었다는 것을 여기서 고정한다.
 */
describe("안내선을 켜는 축", () => {
  function Screen({ tableResizeMode, featureMode }: {
    tableResizeMode?: "onChange" | "onEnd";
    featureMode?: "onChange" | "onEnd" | "guide";
  }) {
    const definition = useMemo(() => defineTable<Row>({
      key: `guide-axis-${tableResizeMode}-${featureMode}`,
      columns: columns(),
      data: DATA,
      row: { id: (row) => String(row.idx) },
      features: { ...(featureMode ? { columnResizeMode: featureMode } : {}) },
      tableOptions: {
        enableColumnResizing: true,
        ...(tableResizeMode ? { columnResizeMode: tableResizeMode } : {}),
      },
    }), []);
    return <KokoTableScreen bundle={useTableFromDefinition(definition)} />;
  }

  const withDefaults = (mode: "guide" | "onChange", body: () => void) => {
    const before = getTableDefaults();
    try {
      configureTableDefaults({ enableColumnResizing: true, columnResizeMode: mode });
      body();
    } finally {
      configureTableDefaults({
        enableColumnResizing: before.enableColumnResizing,
        columnResizeMode: before.columnResizeMode,
      });
    }
  };

  it("앱 기본값 'guide' 는 tableOptions.columnResizeMode 가 박혀 있어도 켜진다", () => {
    withDefaults("guide", () => {
      render(<Screen tableResizeMode="onEnd" />);
      expect(guide()).not.toBeNull();
      cleanup();
      render(<Screen tableResizeMode="onChange" />);
      expect(guide()).not.toBeNull();
    });
  });

  it("표 하나만 끄려면 features.columnResizeMode 를 쓴다 — 그쪽이 앱 기본값을 이긴다", () => {
    withDefaults("guide", () => {
      render(<Screen featureMode="onChange" />);
      expect(guide()).toBeNull();
    });
  });

  it("features.columnResizeMode 로 한 표만 켤 수도 있다", () => {
    withDefaults("onChange", () => {
      render(<Screen featureMode="guide" />);
      expect(guide()).not.toBeNull();
    });
  });
});
