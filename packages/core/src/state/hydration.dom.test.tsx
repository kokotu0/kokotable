import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "@testing-library/react";
import { StrictMode, startTransition, useEffect, useState, type ReactNode } from "react";
import { createRoot, hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { defineColumns } from "@koko-table/core";
import { bundleOf } from "../options/instance";
import type { KokoTableInstance } from "../options/types";
import { useKokoTable } from "../options/useKokoTable";
import type { PivotSpec } from "../pivot/runClientPivot";
import { decodePivotView } from "../pivot/viewUrl";
import { usePivot, type PivotState } from "../server/usePivot";
import { encodeUrlSearchState, readUrlSearchState } from "./useUrlSync";

/** 서버가 그린 화면(Next.js 등)에서 공유 링크를 열 때 — 서버는 주소를 모르므로 처음 상태로 그려 보낸다 */
type Row = { idx: number; name: string; kind: string };
const ALL: Row[] = Array.from({ length: 30 }, (_, i) => ({ idx: i + 1, name: `n${i + 1}`, kind: i % 2 ? "가" : "나" }));
const columns = defineColumns<Row>([
  { type: "number", key: "idx", header: "번호" },
  { type: "text", key: "name", header: "이름" },
  { type: "text", key: "kind", header: "종류" },
]);
const initial = { pageSize: 5 };

let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  vi.restoreAllMocks();
  document.body.innerHTML = "";
  window.history.replaceState(null, "", "/");
});

/** 창 없이 그린 HTML 을 이 주소에서 이어받는다 — React 가 알린 어긋남을 돌려준다 */
async function hydrate(node: ReactNode, search: string) {
  const { window: w, document: d } = globalThis;
  vi.stubGlobal("window", undefined);
  vi.stubGlobal("document", undefined);
  const html = renderToString(node);
  vi.stubGlobal("window", w);
  vi.stubGlobal("document", d);
  window.history.replaceState(null, "", `/${search}`);
  const host = document.createElement("div");
  document.body.append(host);
  host.innerHTML = html;
  const errors: string[] = [];
  await act(async () => { root = hydrateRoot(host, node, { onRecoverableError: (error) => errors.push(String(error)) }); });
  return { html, host, errors };
}

const page3 = `?tp=${encodeUrlSearchState({ pagination: { pageIndex: 2, pageSize: 5 } })}`;

describe("서버가 그린 표에서 공유 링크 열기", () => {
  it.each([["", false], [" (StrictMode)", true]])("클라이언트 모드 — 어긋남 없이 이어받고 링크의 쪽을 보인다%s", async (_name, strict) => {
    let table!: KokoTableInstance<Row>;
    function App() {
      table = useKokoTable<Row>({ rows: ALL, columns, initial, urlSync: true, history: true });
      return <p>{table.rows.map((row) => row.name).join()}</p>;
    }
    const { html, host, errors } = await hydrate(strict ? <StrictMode><App /></StrictMode> : <App />, page3);
    expect(html).toContain("n1,n2,n3,n4,n5");
    expect(errors).toEqual([]);
    expect(host.textContent).toBe("n11,n12,n13,n14,n15");
    expect(readUrlSearchState()?.pagination).toEqual({ pageIndex: 2, pageSize: 5 });
    // 처음부터 링크로 뜬 화면과 같다 — 되돌릴 이력이 없고, 초기화하면 링크의 조건으로 간다
    expect(bundleOf(table).history).toMatchObject({ canGoBack: false, size: 1 });
    act(() => table.page.set({ index: 0 }));
    act(() => table.reset());
    expect(host.textContent).toBe("n11,n12,n13,n14,n15");
  });

  it("서버 모드 — 링크의 조건으로 한 번만 부른다", async () => {
    const asked: number[] = [];
    const getRows = async ({ pagination }: { pagination?: { pageIndex: number; pageSize: number } }) => {
      asked.push(pagination!.pageIndex);
      return { rows: ALL.slice(pagination!.pageIndex * 5, pagination!.pageIndex * 5 + 5), total: ALL.length };
    };
    function App() {
      const table = useKokoTable<Row>({ getRows, columns, initial, urlSync: true });
      return <p>{table.status} {table.rows.map((row) => row.name).join()}</p>;
    }
    const { host, errors } = await hydrate(<App />, page3);
    expect(errors).toEqual([]);
    expect(asked).toEqual([2]);
    expect(host.textContent).toBe("ready n11,n12,n13,n14,n15");
  });

  it("링크가 없으면 처음 상태로 한 번 부르고, 앱이 뜨자마자 건 조건도 남는다", async () => {
    const asked: unknown[] = [];
    const getRows = async (request: { globalFilter?: string }) => { asked.push(request.globalFilter); return { rows: ALL.slice(0, 5), total: 5 }; };
    function App() {
      const table = useKokoTable<Row>({ getRows, columns, initial, urlSync: true });
      useEffect(() => { table.search.set("n1"); table.apply(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
      return <p>{table.status}</p>;
    }
    const { errors } = await hydrate(<App />, "");
    expect(errors).toEqual([]);
    expect(asked).toEqual(["n1"]);
  });

  it("지운 처음 필터도 링크대로 — 초기화해도 되살아나지 않는다", async () => {
    let table!: KokoTableInstance<Row>;
    const defaulted = defineColumns<Row>([{ type: "text", key: "name", header: "이름", filter: { defaultValue: "n1" } }]);
    function App() {
      table = useKokoTable<Row>({ rows: ALL, columns: defaulted, initial, urlSync: true });
      return <p>{table.total}</p>;
    }
    const { host, errors } = await hydrate(<App />, `?tp=${encodeUrlSearchState({ columnFilters: [] })}`);
    expect(errors).toEqual([]);
    expect(host.textContent).toBe("30");
    act(() => table.reset());
    expect(host.textContent).toBe("30");
  });

  it("행 id 가 순번이어도 앱이 준 선택을 지우지 않는다", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const onSelectedChange = vi.fn();
    const plain = ALL.map(({ name }) => ({ name }));
    function App() {
      const table = useKokoTable<{ name: string }>({
        rows: plain, columns: columns.slice(1, 2) as never, initial, urlSync: true, select: { selected: ["0"], onSelectedChange },
      });
      return <p>{table.rows[0]?.name}</p>;
    }
    const { host } = await hydrate(<App />, page3);
    expect(host.textContent).toBe("n11");
    expect(onSelectedChange).not.toHaveBeenCalled();
  });

  it.each<[string, boolean, boolean]>([
    ["", false, true], [" (앱이 명세를 startTransition 으로 바꿔도)", true, true], [" (브라우저에서만 그리는 앱도)", true, false],
  ])("피벗 — 링크의 명세와 갈래로 열고 주소를 지키며, 서버에는 그 명세로 한 번만 묻는다%s", async (_name, deferred, fromServer) => {
    const first: PivotSpec = { axes: [[{ source: "name" }], []], values: [{ source: "idx", agg: "sum" }] };
    const second: PivotSpec = { axes: [[{ source: "kind" }, { source: "name" }], []], values: [{ source: "idx", agg: "sum" }], depth: { rows: 1 } };
    const view = (search: string) => decodePivotView(new URLSearchParams(search).get("pv") ?? "");
    let pivot!: PivotState;
    const asked: string[][] = [];
    function App({ start }: { start: PivotSpec }) {
      const [spec, setSpec] = useState(start);
      const table = useKokoTable<Row>({ getRows: async () => ({ rows: ALL.slice(0, 5), total: 30 }), columns, urlSync: true });
      pivot = usePivot(table, spec, {
        onSpecChange: deferred ? (next) => startTransition(() => setSpec(next)) : setSpec,
        getPivot: async (body) => { asked.push(body.spec.axes[0].map((axis) => axis.source)); return { facts: [] } as never; },
      });
      return <p>{pivot.levels.rows.join()}</p>;
    }
    await hydrate(<App start={second} />, "");
    act(() => pivot.setPath("rows", [{ value: "가", label: "가" }]));
    const link = window.location.search;
    expect(view(link)?.path.rows).toEqual([{ value: "가", label: "가" }]);
    act(() => root!.unmount());
    asked.length = 0;

    let host = document.body.appendChild(document.createElement("div"));
    if (fromServer) {
      const opened = await hydrate(<App start={first} />, link);
      expect(opened.html).toBe("<p>이름</p>");
      expect(opened.errors).toEqual([]);
      host = opened.host;
    } else {
      window.history.replaceState(null, "", `/${link}`);
      await act(async () => { root = createRoot(host); root.render(<App start={first} />); });
    }
    expect(host.textContent).toBe("종류,이름");
    expect(pivot.path.rows).toEqual([{ value: "가", label: "가" }]);
    expect(view(window.location.search)).toEqual(view(link));
    expect(asked).toEqual([["kind", "name"]]);
    // 뒤로 가기로 온 링크도 같다
    act(() => pivot.setSpec!(first));
    expect(pivot.path.rows).toEqual([]);
    window.history.replaceState(null, "", `/${link}`);
    await act(async () => { window.dispatchEvent(new PopStateEvent("popstate")); });
    expect(pivot.path.rows).toEqual([{ value: "가", label: "가" }]);
    expect(view(window.location.search)).toEqual(view(link));
  });
});
