/** 무한 스크롤 화면 — 표 끝이 보이면 이어 받고, 쪽 번호 대신 받은 건수 줄을 그린다. 네 키트가 같다 */
import { renderers } from "./rendererKits";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { defineColumns, useKokoTable, type KokoTableInstance, type KokoTableOptions } from "kokotable";
import { DEFAULT_LABELS, DEFAULT_UI_LABELS, HtmlTable, mergeLabels, RendererProvider } from "kokotable/renderers/core";

type Item = { id: number; name: string; kind: string };
const columns = defineColumns<Item>([
  { type: "text", key: "name", header: "이름" }, { type: "text", key: "kind", header: "종류", group: true },
]);
const rows: Item[] = Array.from({ length: 25 }, (_, i) => ({ id: i + 1, name: `행 ${i + 1}`, kind: `종류 ${i}` }));

/** 지금 붙어 있는 끝 표식 — `reach()` 가 화면에 들어온 것으로 알린다 */
let watching: Set<() => void>;
const reach = () => act(async () => { for (const hit of [...watching]) hit(); });

beforeEach(() => {
  watching = new Set();
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal("IntersectionObserver", class {
    private hit: () => void;
    constructor(callback: (entries: Array<{ isIntersecting: boolean }>) => void) { this.hit = () => callback([{ isIntersecting: true }]); }
    observe() { watching.add(this.hit); }
    disconnect() { watching.delete(this.hit); }
  });
});
afterEach(() => { vi.unstubAllGlobals(); });

let table: KokoTableInstance<Item>;
function mount({ renderer, view }: (typeof renderers)[number], options: Partial<KokoTableOptions<Item>> = {}) {
  function Example() {
    table = useKokoTable<Item>({ columns, rows, infinite: true, initial: { pageSize: 10 }, ...options } as KokoTableOptions<Item>);
    return <view.KokoTable table={table} />;
  }
  return render(<RendererProvider renderer={renderer}><Example /></RendererProvider>);
}
const shown = () => screen.queryAllByText(/^행 \d+$/).length;

it.each(renderers)("$kit 끝이 보이면 이어 받고 끝까지 받으면 멈춘다", async (kit) => {
  const { container } = mount(kit);
  expect(shown()).toBe(10);
  expect(screen.getByText("10 / 전체 25건")).toBeTruthy();
  expect(container.querySelector("nav")).toBeNull();
  await reach();
  expect(shown()).toBe(20);
  await reach();
  expect(shown()).toBe(25);
  expect(screen.getByText("모두 불러왔습니다")).toBeTruthy();
  expect(watching.size).toBe(0);
});

it.each(renderers)("$kit 단추로도 받고, 묶으면 쪽 막대가 돌아온다", async (kit) => {
  const { container } = mount(kit, { features: { group: true, page: false } });
  // 막대를 꺼도 스크롤은 이어진다
  expect(screen.queryByText("10 / 전체 25건")).toBeNull();
  await reach();
  expect(shown()).toBe(20);
  act(() => table.group.set(["kind"]));
  await waitFor(() => expect(container.querySelector("nav")).toBeTruthy());
  expect(watching.size).toBe(0);
});

it.each(renderers)("$kit 실패하면 저절로 다시 부르지 않고 '다시 시도'를 둔다", async (kit) => {
  let fail = false;
  const getRows = vi.fn(async ({ pagination }: { pagination?: { pageIndex: number; pageSize: number } }) => {
    if (fail) throw new Error("끊김");
    const { pageIndex, pageSize } = pagination!;
    return { rows: rows.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize), total: rows.length };
  });
  mount(kit, { rows: undefined, getRows } as never);
  await waitFor(() => expect(shown()).toBe(10));
  fireEvent.click(await screen.findByRole("button", { name: "더 불러오기" }));
  await waitFor(() => expect(shown()).toBe(20));
  fail = true;
  await waitFor(() => expect(watching.size).toBe(1));
  await reach();
  await screen.findByText("더 불러오지 못했습니다");
  expect(watching.size).toBe(0);
  expect(shown()).toBe(20);
  fail = false;
  fireEvent.click(screen.getByRole("button", { name: "다시 시도" }));
  await waitFor(() => expect(shown()).toBe(25));
  expect(getRows).toHaveBeenCalledTimes(4);
});

/** 둘째 쪽부터 막을 수 있는 서버 */
function breakable() {
  const state = { fail: false };
  const getRows = async ({ pagination }: { pagination?: { pageIndex: number; pageSize: number } }) => {
    if (state.fail) throw new Error("끊김");
    const { pageIndex, pageSize } = pagination!;
    return { rows: rows.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize), total: rows.length };
  };
  return { state, getRows };
}

it.each(renderers)("$kit 아래 줄을 꺼도 실패하면 '다시 시도'가 나오고, 받으면 사라진다", async (kit) => {
  const { state, getRows } = breakable();
  mount(kit, { rows: undefined, getRows, features: { page: false } } as never);
  await waitFor(() => expect(shown()).toBe(10));
  expect(screen.queryByRole("button", { name: "더 불러오기" })).toBeNull();
  state.fail = true;
  await waitFor(() => expect(watching.size).toBe(1));
  await reach();
  await screen.findByText("더 불러오지 못했습니다");
  state.fail = false;
  fireEvent.click(screen.getByRole("button", { name: "다시 시도" }));
  await waitFor(() => expect(shown()).toBe(20));
  expect(screen.queryByText("더 불러오지 못했습니다")).toBeNull();
  expect(screen.queryByText("20 / 전체 25건")).toBeNull();
});

it("기본 HTML 표도 아래 줄을 끈 채 실패하면 '다시 시도'를 둔다", async () => {
  const { state, getRows } = breakable();
  function Example() {
    return <HtmlTable table={useKokoTable<Item>({ columns, getRows, infinite: true, features: { page: false }, initial: { pageSize: 10 } } as KokoTableOptions<Item>)} />;
  }
  render(<Example />);
  await waitFor(() => expect(shown()).toBe(10));
  state.fail = true;
  await waitFor(() => expect(watching.size).toBe(1));
  await reach();
  state.fail = false;
  fireEvent.click(await screen.findByRole("button", { name: "다시 시도" }));
  await waitFor(() => expect(shown()).toBe(20));
});

it("1.0.0 에서 만든 라벨 묶음을 바탕으로 써도 빠진 문구는 기본 문구로 채운다", () => {
  const {
    loadedRows: _a, loadMoreRows: _b, loadMoreFailed: _c, allRowsLoaded: _d,
    exportPage: _e, exportAll: _f, exportFailed: _g, ...ui
  } = DEFAULT_UI_LABELS;
  const merged = mergeLabels({ ...DEFAULT_LABELS, ui: { ...ui, retry: "또" } });
  expect(merged.ui).toMatchObject({ retry: "또", loadMoreRows: "더 불러오기", allRowsLoaded: "모두 불러왔습니다", exportAll: "조건에 맞는 전체" });
  expect(mergeLabels(merged)).toBe(merged);
});

it.each(renderers)("$kit 펼친 상세는 이어 받아도 열려 있고, 조건이 바뀌면 스크롤이 맨 위로 간다", async (kit) => {
  const { container } = mount(kit, { detail: (row: Item) => <p>상세 {row.id}</p> });
  act(() => table.tanstack.getRow("2").toggleExpanded(true));
  expect(screen.getByText("상세 2")).toBeTruthy();
  await reach();
  expect(shown()).toBe(20);
  expect(screen.getByText("상세 2")).toBeTruthy();
  const box = container.querySelector<HTMLElement>(".koko-table")!;
  box.scrollTop = 300;
  await reach();
  expect(box.scrollTop).toBe(300);
  act(() => table.sort.set("-name"));
  expect(box.scrollTop).toBe(0);
  expect(shown()).toBe(10);
});

it("기본 HTML 표도 끝까지 이어 받는다", async () => {
  function Example() {
    return <HtmlTable table={useKokoTable<Item>({ columns, rows, infinite: true, initial: { pageSize: 10 } })} />;
  }
  const { container } = render(<Example />);
  expect(container.querySelector("nav")).toBeNull();
  expect(shown()).toBe(10);
  await reach();
  expect(shown()).toBe(20);
  fireEvent.click(screen.getByRole("button", { name: "더 불러오기" }));
  expect(shown()).toBe(25);
  expect(screen.getByText("모두 불러왔습니다")).toBeTruthy();
});
