// 전역검색은 기본으로 검색 바(초기화·검색 버튼 줄) 왼쪽 — 조건 구역의 일부로 읽힌다
import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { useMemo } from "react";
import { defineTable } from "../../../packages/core/src/definition/types";
import { useTableFromDefinition } from "../../../packages/core/src/definition/useDefinition";
import { SearchBar } from "#kit";
import { KokoTableScreen } from "../../../packages/renderers/core/src/view/KokoTable";
import { makeColumns, rows, type Row } from "./fixture";

function Screen({ globalFilter, searchPlacement }: { globalFilter?: boolean; searchPlacement?: "toolbar" | "searchBar" }) {
  const definition = useMemo(() => defineTable<Row>({ key: "gf", columns: makeColumns(), data: rows, features: globalFilter === undefined ? {} : { globalFilter } }), [globalFilter]);
  const bundle = useTableFromDefinition(definition);
  return <KokoTableScreen bundle={bundle} title="표" searchPlacement={searchPlacement} />;
}

const searchButton = () => screen.getByRole("button", { name: "검색" });
const rowOf = (el: HTMLElement) => el.parentElement!;

describe("전역검색 위치", () => {
  it("SearchBar start 슬롯은 버튼과 같은 줄 왼쪽에 놓인다", () => {
    render(<SearchBar onSearch={() => {}} onReset={() => {}} start={<input aria-label="전역" />} />);
    const row = rowOf(rowOf(screen.getByLabelText("전역")));
    expect(within(row).getByRole("button", { name: "검색" })).toBeTruthy();
  });

  it("TableScreen 기본: 전역검색 입력이 검색 버튼과 같은 줄에 있다", () => {
    render(<Screen />);
    const input = screen.getByPlaceholderText("검색어를 입력하세요");
    const bar = searchButton().closest(".koko-search-bar")!;
    expect(bar.contains(input)).toBe(true);
  });

  it('searchPlacement="toolbar" 면 표 위 툴바로, features.search(globalFilter) false 면 없다', () => {
    const { unmount } = render(<Screen searchPlacement="toolbar" />);
    const input = screen.getByPlaceholderText("검색어를 입력하세요");
    expect(searchButton().closest(".koko-search-bar")!.contains(input)).toBe(false);
    unmount();
    render(<Screen globalFilter={false} />);
    expect(screen.queryByPlaceholderText("검색어를 입력하세요")).toBeNull();
  });
});
