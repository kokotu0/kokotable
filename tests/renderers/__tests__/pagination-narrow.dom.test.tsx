// 좁은 화면의 쪽 바 — 앞뒤 번호를 빼 마지막 쪽 번호가 다음 줄로 떨어지지 않게 한다
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { PaginationSource } from "kokotable/engine";
import { Pagination } from "#kit";

/** 3,000쪽 가운데 5쪽 — 30,000행을 10행씩 */
const source: PaginationSource = {
  getPagination: () => ({ pageIndex: 4, pageSize: 10, total: 30_000, pageCount: 3_000 }),
  setPageIndex: () => {},
  setPageSize: () => {},
};

/** jsdom 에는 matchMedia 가 없다 — 테마 sm(600px) 아래인지 흉내 낸다 */
function mockWidth(narrow: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: narrow && query.includes("max-width"),
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
}

afterEach(() => {
  cleanup();
  // @ts-expect-error 시험이 끝나면 jsdom 기본(없음)으로 되돌린다
  delete window.matchMedia;
});

describe("PaginationArea — 좁은 화면", () => {
  it("넓은 화면은 지금 쪽 앞뒤 번호를 보인다", () => {
    mockWidth(false);
    render(<Pagination source={source} />);
    expect(screen.getByText("4", { selector: "button" })).toBeTruthy();
    expect(screen.getByText("6", { selector: "button" })).toBeTruthy();
  });

  it("좁은 화면은 앞뒤 번호를 빼고 첫 · 지금 · 마지막 쪽만 한 줄로 둔다", () => {
    mockWidth(true);
    render(<Pagination source={source} />);
    expect(screen.queryByText("4", { selector: "button" })).toBeNull();
    expect(screen.queryByText("6", { selector: "button" })).toBeNull();
    expect(screen.getByText("1", { selector: "button" })).toBeTruthy();
    expect(screen.getByText("5", { selector: "button" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByText("3000", { selector: "button" })).toBeTruthy();
  });
});
