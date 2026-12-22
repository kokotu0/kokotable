import { describe, expect, it } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useMemo } from "react";
import { defineTable } from "../../../packages/core/src/definition/types";
import { useTableFromDefinition } from "../../../packages/core/src/definition/useDefinition";
import { KokoProvider } from "#kit";
import { KokoTableScreen } from "../../../packages/renderers/core/src/view/KokoTable";
import { makeColumns, makeRows, type Row } from "./fixture";

/**
 * 그룹 모드 두 가지.
 * 1. `KokoTableScreen` 이 그룹 줄 행 메뉴 "N단계까지 펼치기 / 하위 펼치기" 를 **그 노드 아래만** 펼치는 핸들러로 단다.
 * 2. `groupedLeafCells: "hide"` 면 묶인 열의 말단 셀을 비운다(칸은 남긴다).
 */

// 쿠팡: 거래처 1·3 / 네이버: 거래처 2·4 — 그룹은 값 순이라 네이버가 먼저
const rows = makeRows(4);

function Screen({ groupedLeafCells }: { groupedLeafCells?: "show" | "hide" }) {
  const definition = useMemo(() => defineTable<Row>({
    key: "r90-grouping",
    columns: makeColumns(),
    data: rows,
    grouping: { enabled: true, initial: ["channel", "customer"] },
  }), []);
  return <KokoTableScreen bundle={useTableFromDefinition(definition)} contentProps={{ groupedLeafCells, groupedColumnMode: "reorder" }} />;
}

const groupRowOf = (text: string) => screen.getAllByText(text)
  .map((el) => el.closest("tr"))
  .find((tr): tr is HTMLTableRowElement => !!tr && tr.hasAttribute("data-group-depth"))!;
const leafRows = () => Array.from(document.querySelectorAll<HTMLTableRowElement>("tbody tr:not([data-group-depth])"))
  .filter((tr) => tr.querySelector("td[data-column-id]"));
const menuNames = () => screen.getAllByRole("menuitem").map((el) => el.textContent);

function expandChildrenOf(text: string) {
  act(() => { fireEvent.contextMenu(groupRowOf(text)); });
  act(() => { fireEvent.click(screen.getByRole("menuitem", { name: "하위 펼치기" })); });
}

describe("TableScreen — 그룹 줄 행 메뉴의 하위 펼치기", () => {
  it("최상위 그룹 줄 메뉴에 단계 항목과 '하위 펼치기' 가 있다", () => {
    render(<Screen />);
    act(() => { fireEvent.contextMenu(groupRowOf("쿠팡")); });
    expect(menuNames()).toEqual(["이 그룹 펼치기", "1단계까지 펼치기 (거래처)", "하위 펼치기"]);
  });

  it("'하위 펼치기' 는 그 노드 아래만 끝까지 펼친다 — 다른 최상위는 접힌 채다", () => {
    render(<Screen />);
    expandChildrenOf("쿠팡");
    expect(leafRows()).toHaveLength(2);
    expect(screen.getAllByText("거래처 1").length).toBeGreaterThan(0);
    expect(screen.getAllByText("거래처 3").length).toBeGreaterThan(0);
    expect(screen.queryByText("거래처 2")).toBeNull();
    expect(screen.queryByText("거래처 4")).toBeNull();
  });

  it("'1단계까지 펼치기' 는 그 노드의 하위 그룹까지만 — 말단은 안 나온다", () => {
    render(<Screen />);
    act(() => { fireEvent.contextMenu(groupRowOf("쿠팡")); });
    act(() => { fireEvent.click(screen.getByRole("menuitem", { name: "1단계까지 펼치기 (거래처)" })); });
    expect(groupRowOf("거래처 1")).toBeTruthy();
    expect(leafRows()).toHaveLength(0);
    expect(screen.queryByText("거래처 2")).toBeNull();
  });
});

describe("그룹 모드 말단 줄의 묶인 열 셀", () => {
  const leafCell = (columnId: string) => leafRows()[0]!.querySelector(`td[data-column-id="${columnId}"]`)!;

  it("기본은 지금처럼 묶인 열 값도 그린다", () => {
    render(<Screen />);
    expandChildrenOf("쿠팡");
    expect(leafCell("channel").textContent).toBe("쿠팡");
    expect(leafCell("customer").textContent).toBe("거래처 1");
  });

  it('"hide" 면 묶인 열의 말단 셀은 비우고 칸은 남긴다 — 묶이지 않은 열은 그대로', () => {
    render(<Screen groupedLeafCells="hide" />);
    expandChildrenOf("쿠팡");
    expect(leafCell("channel").textContent).toBe("");
    expect(leafCell("customer").textContent).toBe("");
    expect(leafCell("amount").textContent).not.toBe("");
  });

  it("Provider defaults.groupedLeafCells 로 앱 전체에 준다 · 표 prop 이 이긴다", () => {
    const { unmount } = render(<KokoProvider defaults={{ groupedLeafCells: "hide" }}><Screen /></KokoProvider>);
    expandChildrenOf("쿠팡");
    expect(leafCell("channel").textContent).toBe("");
    unmount();
    render(<KokoProvider defaults={{ groupedLeafCells: "hide" }}><Screen groupedLeafCells="show" /></KokoProvider>);
    expandChildrenOf("쿠팡");
    expect(leafCell("channel").textContent).toBe("쿠팡");
  });

  it("그룹이 없으면 무관하다 — 값을 그린다", () => {
    function Plain() {
      const definition = useMemo(() => defineTable<Row>({ key: "r90-plain", columns: makeColumns(), data: rows }), []);
      return <KokoTableScreen bundle={useTableFromDefinition(definition)} contentProps={{ groupedLeafCells: "hide", groupedColumnMode: "reorder" }} />;
    }
    render(<Plain />);
    expect(leafRows()[0]!.querySelector('td[data-column-id="channel"]')!.textContent).toBe("쿠팡");
  });
});
