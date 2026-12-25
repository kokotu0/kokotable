/**
 * 안내선 폭 조절.
 *
 * jsdom 에는 레이아웃이 없으므로 `getBoundingClientRect` 는 전부 0 이다. 그래서
 * - 폭은 **모두 선언**해 둔다(못 박기 단계가 0px 을 박지 않도록).
 * - 배율(`rendered / start`)은 1 로 떨어져 **마우스 px = 선언 폭** 이 된다.
 */
import { afterEach, describe, expect, it } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { useMemo } from "react";
import { type TableColumnDefs } from "kokotable";
import { defineColumns } from "../../../packages/core/src/columns/defineColumns";
import { configureTableDefaults, getTableDefaults } from "../../../packages/core/src/defaults";
import { tableOptions } from "../../../packages/core/src/definition/types";
import { useDataTable, useTableData, useTableSearch, type DataTable } from "kokotable/engine";
import { useClientTable } from "../../../packages/core/src/definition/useDefinition";
import { contentSource } from "kokotable/engine";
import { TableContent } from "#kit";
import { KokoTableScreen } from "../../../packages/renderers/core/src/view/KokoTable";

interface Row { idx: number; a: string; b: string; c: string }

const DATA: Row[] = Array.from({ length: 3 }, (_, i) => ({ idx: i + 1, a: `a${i}`, b: `b${i}`, c: `c${i}` }));

/** 폭을 다 선언한다 — 안 그러면 못 박기가 jsdom 의 0px 을 박는다 */
function columns(): TableColumnDefs<Row> {
  return defineColumns<Row>([
    { type: "number", key: "idx", header: "번호", size: 80 },
    { type: "text", key: "a", header: "A", size: 120 },
    { type: "text", key: "b", header: "B", size: 100, minSize: 60 },
    { type: "text", key: "c", header: "C", size: 140 },
  ]);
}

function setup() {
  const tableRef: { current: DataTable<Row> | null } = { current: null };

  function Screen() {
    const cols = useMemo(() => columns(), []);
    const search = useTableSearch<Row>({ columns: cols });
    const tableData = useTableData<Row>({ columns: cols, request: search.request, data: DATA });
    const table = useDataTable<Row>({
      columns: cols, search, data: tableData,
      tableOptions: {
        enableColumnResizing: true,
        // 안내선 모드는 TanStack 이 모르는 방식이라 자기 핸들러가 아무것도 안 하도록 onEnd 로 둔다
        columnResizeMode: "onEnd",
      },
    });
    tableRef.current = table;
    return <TableContent table={table} content={contentSource(tableData)} columnResizeMode="guide" />;
  }

  render(<Screen />);
  return { tableRef };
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
    const { tableRef } = setup();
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

  it("이웃은 자기 minSize 아래로 내주지 않는다", () => {
    const { tableRef } = setup();
    // b 는 100 에서 minSize 60 까지, 곧 40 만 내줄 수 있다
    const moved = dragFrom("a", 400);
    mouse("mouseup", document, moved, 0);
    const after = tableRef.current!.getState().columnSizing;
    expect(after.a).toBe(120 + 40);
    expect(after.b).toBe(60);
  });

  it("창 밖에서 손을 떼면 그만둔다 — 폭을 쓰지 않는다", () => {
    const { tableRef } = setup();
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
    const { tableRef } = setup();
    const before = { ...tableRef.current!.getState().columnSizing };
    dragFrom("a", 10);
    act(() => { window.dispatchEvent(new Event("blur")); });
    expect(guide()!.style.display).toBe("none");
    mouse("mouseup", document, 200, 0);
    expect(tableRef.current!.getState().columnSizing).toEqual(before);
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
    featureMode?: "onChange";
  }) {
    const definition = useMemo(() => tableOptions<Row>({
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
    return <KokoTableScreen bundle={useClientTable(definition)} />;
  }

  const withGuideDefault = (body: () => void) => {
    const before = getTableDefaults();
    try {
      configureTableDefaults({ enableColumnResizing: true, columnResizeMode: "guide" });
      body();
    } finally {
      configureTableDefaults({
        enableColumnResizing: before.enableColumnResizing,
        columnResizeMode: before.columnResizeMode,
      });
    }
  };

  it("앱 기본값 'guide' 는 tableOptions.columnResizeMode 가 박혀 있어도 켜진다", () => {
    withGuideDefault(() => {
      render(<Screen tableResizeMode="onEnd" />);
      expect(guide()).not.toBeNull();
      cleanup();
      render(<Screen tableResizeMode="onChange" />);
      expect(guide()).not.toBeNull();
    });
  });

  it("표 하나만 끄려면 features.columnResizeMode 를 쓴다 — 그쪽이 앱 기본값을 이긴다", () => {
    withGuideDefault(() => {
      render(<Screen featureMode="onChange" />);
      expect(guide()).toBeNull();
    });
  });
});
