import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useMemo } from "react";
import { defineTable, type TableDefinition } from "../../../packages/core/src/definition/types";
import { useTableFromDefinition } from "../../../packages/core/src/definition/useDefinition";
import { contentSource } from "kokotable/engine";
import { KokoProvider, SideFilterLayout, TableContent } from "#kit";
import { KokoTableScreen } from "../../../packages/renderers/core/src/view/KokoTable";
import { expandColumn } from "../../../packages/renderers/core/src/view/columns/displayColumns";
import { VirtualKokoTable } from "#kit/virtual";
import { useKokoTable } from "kokotable";
import { makeColumns, makeRows, rows, useScreen, type Row } from "./fixture";

/**
 * 화면 틀·배치의 되살아남 시험 — 접힘 전환 상자의 폭, 폭 손잡이의 화살표 키,
 * `layoutProps.slotProps` 합침, 상세 행 class, `VirtualKokoTable` 높이 차례, 클라이언트 표의 가상 열 카드와 값.
 */

/** jsdom 에는 PointerEvent 가 없다 — 같은 이름의 MouseEvent 로 clientX 를 싣는다(React 는 사건 이름으로 받는다) */
function pointer(target: EventTarget, type: "pointerdown" | "pointermove" | "pointerup", clientX = 0): void {
  act(() => { target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX, button: 0 })); });
}

/** 이 jsdom 에는 localStorage 가 없다 — 메모리 스텁을 꽂아 기억 경로를 실제로 태운다 */
function installLocalStorage(): Map<string, string> {
  const map = new Map<string, string>();
  Object.defineProperty(window, "localStorage", {
    configurable: true,
    value: {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => { map.set(k, String(v)); },
      removeItem: (k: string) => { map.delete(k); },
      clear: () => map.clear(),
    },
  });
  return map;
}

afterEach(() => {
  try { window.localStorage?.clear(); } catch { /* 스텁 없음 */ }
  vi.restoreAllMocks();
});

const pane = () => document.querySelector('[data-testid="koko-filter-pane"]') as HTMLElement;
const handle = () => screen.getByRole("separator", { name: "필터 패널 폭 조절" });

describe("collapseTransition — 전환 상자가 패널의 폭 상태를 따른다", () => {
  it("끌어 바꾼 폭이 전환 상자의 폭이 된다", () => {
    render(
      <SideFilterLayout
        resizable collapsible collapseTransition filterWidth={300} minWidth={220} maxWidth={500}
        filter={<div>필터</div>} content={<div>본문</div>}
      />,
    );
    expect(getComputedStyle(pane()).width).toBe("300px");
    // 패널이 오른쪽 → 왼쪽으로 끌면 넓어진다
    pointer(handle(), "pointerdown", 500);
    pointer(document, "pointermove", 450);
    pointer(document, "pointerup", 450);
    expect(getComputedStyle(pane()).width).toBe("350px");
  });

  it("기억한 폭으로 시작해도 전환 상자가 같은 폭이다", () => {
    installLocalStorage().set("koko-test-pane", JSON.stringify({ width: 410 }));
    render(
      <SideFilterLayout
        resizable collapsible collapseTransition storageKey="koko-test-pane" filterWidth={300}
        filter={<div>필터</div>} content={<div>본문</div>}
      />,
    );
    expect(getComputedStyle(pane()).width).toBe("410px");
  });
});

describe("폭 손잡이 — 포커스와 화살표 키", () => {
  it("포커스를 받고 폭·범위를 알리며, 화살표가 폭을 바꾸고 그 자리에서 기억한다", () => {
    const stored = installLocalStorage();
    const onWidth = vi.fn();
    render(
      <SideFilterLayout
        resizable filterWidth={300} minWidth={220} maxWidth={320} storageKey="koko-test-keys" onFilterWidthChange={onWidth}
        filter={<div>필터</div>} content={<div>본문</div>}
      />,
    );
    const el = handle();
    expect(el.getAttribute("tabindex")).toBe("0");
    expect(el.getAttribute("aria-orientation")).toBe("vertical");
    expect(el.getAttribute("aria-valuenow")).toBe("300");
    expect(el.getAttribute("aria-valuemin")).toBe("220");
    expect(el.getAttribute("aria-valuemax")).toBe("320");

    // 패널이 오른쪽 — 왼쪽 화살표가 넓힌다
    act(() => { fireEvent.keyDown(el, { key: "ArrowLeft" }); });
    expect(onWidth).toHaveBeenLastCalledWith(316);
    expect(JSON.parse(stored.get("koko-test-keys")!).width).toBe(316);
    expect(handle().getAttribute("aria-valuenow")).toBe("316");
    // 최대에서 잘린다
    act(() => { fireEvent.keyDown(handle(), { key: "ArrowLeft" }); });
    expect(onWidth).toHaveBeenLastCalledWith(320);
    act(() => { fireEvent.keyDown(handle(), { key: "ArrowRight" }); });
    expect(onWidth).toHaveBeenLastCalledWith(304);
    expect(JSON.parse(stored.get("koko-test-keys")!).width).toBe(304);
  });

  it("왼쪽 패널은 오른쪽 화살표가 넓힌다 · 다른 키는 무시한다", () => {
    const onWidth = vi.fn();
    render(
      <SideFilterLayout
        resizable filterPosition="left" filterWidth={300} onFilterWidthChange={onWidth}
        filter={<div>필터</div>} content={<div>본문</div>}
      />,
    );
    act(() => { fireEvent.keyDown(handle(), { key: "ArrowRight" }); });
    expect(onWidth).toHaveBeenLastCalledWith(316);
    act(() => { fireEvent.keyDown(handle(), { key: "Enter" }); });
    expect(onWidth).toHaveBeenCalledTimes(1);
  });

  it("포인터 끌기가 끝날 때 폭을 기억한다", () => {
    const stored = installLocalStorage();
    render(
      <SideFilterLayout
        resizable filterWidth={300} storageKey="koko-test-drag"
        filter={<div>필터</div>} content={<div>본문</div>}
      />,
    );
    pointer(handle(), "pointerdown", 500);
    pointer(document, "pointermove", 470);
    expect(stored.get("koko-test-drag")).toBeUndefined();
    pointer(document, "pointerup", 470);
    expect(JSON.parse(stored.get("koko-test-drag")!).width).toBe(330);
    expect(document.body.style.cursor).toBe("");
  });
});

function Screen({ definition, ...props }: { definition: TableDefinition<Row> } & Omit<Parameters<typeof KokoTableScreen<Row>>[0], "bundle">) {
  const bundle = useTableFromDefinition(definition);
  return <KokoTableScreen bundle={bundle} {...props} />;
}

describe("layoutProps.slotProps — 화면의 slotProps 위에 얹힌다", () => {
  it("레이아웃 자리(root·toolbar·filter)에 화면 값과 layoutProps 값이 함께 걸린다", () => {
    const definition = defineTable<Row>({ key: "layout-slot-merge", columns: makeColumns(), data: rows });
    const { container } = render(
      <Screen
        definition={definition}
        title="판매"
        slotProps={{ root: { className: "screen-root" }, toolbar: { className: "screen-toolbar" }, filter: { className: "screen-filter" } }}
        layoutProps={{ slotProps: { toolbar: { className: "layout-toolbar", style: { color: "rgb(1, 2, 3)" } } } }}
      />,
    );
    const root = container.querySelector(".koko-root")!;
    expect(root.classList.contains("screen-root")).toBe(true);
    const toolbar = container.querySelector(".koko-toolbar")!;
    expect(toolbar.classList.contains("screen-toolbar")).toBe(true);
    expect(toolbar.classList.contains("layout-toolbar")).toBe(true);
    expect(getComputedStyle(toolbar).color).toBe("rgb(1, 2, 3)");
    expect(container.querySelector(".koko-filter")!.classList.contains("screen-filter")).toBe(true);
  });
});

describe("상세 행 — 앱의 class 를 기본 class 에 더한다", () => {
  it("getDetailPanelProps().row.className 이 koko-detail-row·data-row-id 를 지우지 않는다", () => {
    function Harness() {
      const columns = useMemo(() => [expandColumn<Row>(), ...makeColumns()], []);
      const { table, data } = useScreen({ columns });
      return (
        <TableContent
          table={table}
          content={contentSource(data)}
          renderDetailPanel={(row) => <div>상세 {row.original.idx}</div>}
          getDetailPanelProps={() => ({ row: { className: "my-detail" } })}
        />
      );
    }
    render(<Harness />);
    act(() => { fireEvent.click(screen.getAllByRole("button", { name: "펼치기" })[0]!); });
    const tr = screen.getByText("상세 1").closest("tr")!;
    expect(tr.classList.contains("koko-detail-row")).toBe(true);
    expect(tr.classList.contains("my-detail")).toBe(true);
    expect(tr.getAttribute("data-row-id")).not.toBeNull();
  });
});

describe("VirtualTableScreen — 높이 차례", () => {
  const scrollBox = (container: HTMLElement) => container.querySelector(".koko-table") as HTMLElement;

  function VirtualScreen({ tableKey, maxHeight }: { tableKey: string; maxHeight?: number }) {
    const table = useKokoTable<Row>({ key: tableKey, columns: makeColumns(), rows: makeRows(40) });
    return <VirtualKokoTable table={table} maxHeight={maxHeight} />;
  }

  it("Provider defaults.maxHeight → 없을 때만 520", () => {
    const withProvider = render(
      <KokoProvider defaults={{ maxHeight: 333 }}><VirtualScreen tableKey="virtual-on" /></KokoProvider>,
    );
    expect(getComputedStyle(scrollBox(withProvider.container)).maxHeight).toBe("333px");
    withProvider.unmount();
    const bare = render(<VirtualScreen tableKey="virtual-on" />);
    expect(getComputedStyle(scrollBox(bare.container)).maxHeight).toBe("520px");
  });

  it("maxHeight prop 이 Provider 기본보다 앞선다", () => {
    const { container } = render(
      <KokoProvider defaults={{ maxHeight: 333 }}><VirtualScreen tableKey="virtual-prop-height" maxHeight={444} /></KokoProvider>,
    );
    expect(getComputedStyle(scrollBox(container)).maxHeight).toBe("444px");
  });
});

describe("가상 열 — 클라이언트 표도 카드 구역을 그리고 식을 계산한다", () => {
  it("카드 구역이 있고, 처음 식 열 값이 칸에 보이며 경고하지 않는다", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const definition = defineTable<Row>({
      key: "client-virtual-columns", columns: makeColumns(), data: rows, features: { virtualColumns: true },
      initial: {
        virtualColumns: { vc_1: { expr: "{amount} * 2" }, vc_2: { expr: "[{channel}] {customer}", type: "string" } },
        virtualColumnNames: { vc_1: "두 배", vc_2: "라벨" },
      },
    });
    render(<Screen definition={definition} />);
    expect(screen.getByRole("button", { name: "식 열 추가" })).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: /두 배/ })).toBeTruthy();
    expect(screen.getByText("10,000")).toBeTruthy();
    expect(screen.getByText("[네이버] ACME")).toBeTruthy();
    expect(warn.mock.calls.filter(([message]) => String(message).includes("virtualColumns"))).toHaveLength(0);
  });
});
