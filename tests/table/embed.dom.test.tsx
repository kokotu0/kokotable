// 표 옵션 embed — 다른 페이지 안에 띄우는 모양: 조건 칸 · 검색창 · 열 도구를 접고, 보기만, 맨 아래 "원본에서 열기"
import { afterEach, describe, expect, it } from "vitest";
import { fireEvent, render } from "@testing-library/react";
import { defineColumns, type KokoTableOptions } from "kokotable";
import { encodeUrlSearchState } from "kokotable/engine";
import { KokoTable, useKokoTable } from "#kit";

interface Row { idx: number; name: string; qty: number }
const columns = defineColumns<Row>([
  { type: "text", key: "name", header: "품명", edit: true },
  { type: "number", key: "qty", header: "수량" },
]);
const rows: Row[] = [{ idx: 1, name: "사과", qty: 1200 }, { idx: 2, name: "배", qty: 3 }, { idx: 3, name: "감", qty: 40 }];

function Screen(options: Partial<KokoTableOptions<Row>>) {
  const table = useKokoTable<Row>({ rows, columns, select: true, ...options } as KokoTableOptions<Row>);
  return <KokoTable table={table} />;
}

afterEach(() => { window.history.replaceState(null, "", "/"); });

describe("표 옵션 embed", () => {
  it("조건 칸 · 검색창 · 선택 칸을 접고, 걸린 조건은 그대로 건다", () => {
    const full = render(<Screen />);
    expect(full.container.querySelector("input[type=search], input[placeholder]")).not.toBeNull();
    expect(full.container.querySelector("[data-koko-embed-open]")).toBeNull();
    full.unmount();

    const { container } = render(<Screen embed initial={{ filters: { name: "사과" } }} />);
    expect(container.querySelector("input[placeholder]")).toBeNull();
    expect(container.querySelector("input[type=checkbox]")).toBeNull();
    const body = Array.from(container.querySelectorAll("tbody tr")).map((tr) => tr.textContent);
    expect(body).toHaveLength(1);
    expect(body[0]).toContain("사과");
  });

  it("링크(urlSync)에 실린 조건 · 검색어는 조건 칸을 접어도 건다", () => {
    window.history.replaceState(null, "", `/?tp=${encodeUrlSearchState({ columnFilters: [{ id: "name", value: "배" }], globalFilter: "배" }, columns)}&embed=1`);
    const { container } = render(<Screen embed urlSync />);
    const body = Array.from(container.querySelectorAll("tbody tr")).map((tr) => tr.textContent);
    expect(body).toHaveLength(1);
    expect(body[0]).toContain("배");
  });

  it("앱이 끈 조건 칸(잠근 필터)은 임베드여도 링크로 못 연다 — 처음 조건 그대로", () => {
    window.history.replaceState(null, "", `/?tp=${encodeUrlSearchState({ columnFilters: [{ id: "name", value: "배" }] }, columns)}&embed=1`);
    const { container } = render(<Screen embed urlSync features={{ filters: false }} initial={{ filters: { name: "사과" } }} />);
    const body = Array.from(container.querySelectorAll("tbody tr")).map((tr) => tr.textContent);
    expect(body).toHaveLength(1);
    expect(body[0]).toContain("사과");
  });

  it("걸린 조건은 보인다 — 링크가 건 조건을 모른 채 보지 않게", () => {
    const { getByText } = render(<Screen embed initial={{ filters: { name: "사과" } }} />);
    expect(getByText(/적용 조건/)).toBeTruthy();
  });

  it("원본에서 열기는 누를 때의 주소 — 뒤에 쓰인 피벗 보기(pv)까지", () => {
    window.history.replaceState(null, "", "/orders?embed=1");
    const { container } = render(<Screen embed />);
    window.history.replaceState(null, "", "/orders?embed=1&pv=xyz");
    const link = container.querySelector<HTMLAnchorElement>("[data-koko-embed-open]")!;
    link.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(link);
    expect(link.getAttribute("href")).toBe(`${window.location.origin}/orders?pv=xyz`);
  });

  it("보기만 — 편집 열이 있어도 칸을 두 번 눌러 편집기가 열리지 않는다", () => {
    const { container } = render(<Screen embed />);
    const cell = Array.from(container.querySelectorAll("tbody td")).find((td) => td.textContent === "사과")!;
    fireEvent.doubleClick(cell);
    expect(container.querySelector("tbody input")).toBeNull();
  });

  it("원본에서 열기 — 지금 주소에서 embed 만 빼고, 새 창으로. href 를 주면 그것, false 면 없다", () => {
    window.history.replaceState(null, "", "/orders?tp=abc&embed=1");
    const auto = render(<Screen embed />);
    const link = auto.container.querySelector<HTMLAnchorElement>("[data-koko-embed-open]")!;
    expect(link.getAttribute("href")).toBe(`${window.location.origin}/orders?tp=abc`);
    expect(link.target).toBe("_blank");
    expect(link.rel).toContain("noopener");
    auto.unmount();
    const given = render(<Screen embed={{ href: "https://example.com/s/x" }} />);
    expect(given.container.querySelector("[data-koko-embed-open]")!.getAttribute("href")).toBe("https://example.com/s/x");
    given.unmount();
    expect(render(<Screen embed={{ href: false }} />).container.querySelector("[data-koko-embed-open]")).toBeNull();
  });

  it("앱이 features 로 직접 켠 것은 이긴다", () => {
    const { container } = render(<Screen embed features={{ search: true }} />);
    expect(container.querySelector("input[placeholder]")).not.toBeNull();
  });
});
