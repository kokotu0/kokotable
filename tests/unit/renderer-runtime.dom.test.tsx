import { render } from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { defineRenderer, htmlRenderer } from "kokotable/renderers/core";
import { KokoProvider, KokoTable } from "kokotable/table";

const base = { columns: [{ type: "text" as const, key: "name", header: "품명" }], rows: [] as { name: string }[] };

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => { vi.unstubAllGlobals(); });

const outer = defineRenderer(htmlRenderer, {
  parts: { EmptyState: ({ message }) => <span data-part="outer">{message}</span> },
  styles: { root: { className: "outer-root" } },
  Boundary: ({ children }) => <div data-boundary="outer">{children}</div>,
});
const inner = defineRenderer(htmlRenderer, {
  styles: { root: { className: "inner-root" } },
});

it("렌더러의 부품 · 구역 모양 · 경계가 화면에 쓰인다", () => {
  const { container } = render(<KokoProvider renderer={outer}><KokoTable options={{ key: "a", ...base }} /></KokoProvider>);
  expect(container.querySelector("[data-part=outer]")).not.toBeNull();
  expect(container.querySelector("[data-boundary=outer] .outer-root")).not.toBeNull();
});

it("안쪽 렌더러는 바깥 렌더러를 통째로 바꾸고, 앱이 준 부품은 이어진다", () => {
  const { container } = render(
    <KokoProvider renderer={outer} components={{ Spinner: () => <i data-app="" /> }}>
      <KokoProvider renderer={inner}><KokoTable options={{ key: "b", ...base }} /></KokoProvider>
    </KokoProvider>,
  );
  expect(container.querySelector("[data-part=outer]")).toBeNull();
  expect(container.querySelector(".inner-root")).not.toBeNull();
  expect(container.querySelector(".outer-root")).toBeNull();
});

it("기본 HTML 렌더러는 기본 부품 12개를 선언한 예시다", () => {
  expect(Object.keys(htmlRenderer.parts).sort()).toEqual([
    "Badge", "Button", "Input", "Label", "Separator", "Skeleton",
    "TableBody", "TableCell", "TableFooter", "TableHead", "TableHeader", "TableRow",
  ]);
});

it("아이콘 같은 공통 부품도 렌더러 parts 로 바꾼다", () => {
  const icon = defineRenderer(htmlRenderer, { parts: { ChevronsUpDownIcon: () => <svg data-override="icon" /> } });
  const { container } = render(<KokoProvider renderer={icon}>
    <KokoTable options={{ key: "c", columns: [{ type: "text", key: "name", header: "품명", filter: false }], rows: [{ name: "연필" }] }} />
  </KokoProvider>);
  // 정렬 안 된 머리글의 정렬 표시
  expect(container.querySelector("thead [data-override=icon]")).not.toBeNull();
});

it("앱 뿌리를 렌더러로 감싸도 경계는 표에만 둘러 앱의 나머지에 번지지 않는다", () => {
  const { container } = render(
    <KokoProvider renderer={outer}><p data-app="docs">문서</p><KokoTable options={{ key: "d", ...base }} /></KokoProvider>,
  );
  expect(container.querySelector("[data-boundary=outer] [data-app=docs]")).toBeNull();
  expect(container.querySelector("[data-boundary=outer] .outer-root")).not.toBeNull();
  expect(container.querySelectorAll("[data-boundary=outer]")).toHaveLength(1);
});

it("렌더러를 바꿔도 Provider 안의 앱 화면은 다시 마운트되지 않는다", () => {
  let mounts = 0;
  function Settings() { useEffect(() => { mounts++; }, []); return null; }
  const other = defineRenderer(htmlRenderer, { Boundary: ({ children }) => <section>{children}</section> });
  const { rerender } = render(<KokoProvider renderer={outer}><Settings /><KokoTable options={{ key: "e", ...base }} /></KokoProvider>);
  rerender(<KokoProvider renderer={other}><Settings /><KokoTable options={{ key: "e", ...base }} /></KokoProvider>);
  expect(mounts).toBe(1);
});
