import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useMemo } from "react";
import { buildColumns } from "../../../packages/core/src/columns/ColumnBuilder";
import { defineTable } from "../../../packages/core/src/definition/types";
import { encodeUrlSearchState } from "kokotable/engine";
import { useTableFromDefinition } from "../../../packages/core/src/definition/useDefinition";
import { contentSource } from "kokotable/engine";
import { TableContent } from "#kit";
import { KokoTableScreen } from "../../../packages/renderers/core/src/view/KokoTable";
import { helper, makeColumns, rows, useScreen, type Row } from "./fixture";

/**
 * 신뢰할 수 없는 입력이 렌더러에 닿는 두 자리 — 행 값으로 만든 링크 주소, 주소창의 검색 상태(`tp=`).
 */

// ── 링크 셀 ──

function LinkHarness({ to, external, onNavigate, columnKey = "customer" }: {
  to: (row: Row) => string;
  external?: boolean;
  onNavigate?: (href: string) => void;
  columnKey?: "customer" | "channel" | "memo";
}) {
  const columns = useMemo(() => buildColumns<Row>([
    helper.text({ key: columnKey, header: "링크", cell: { link: { to: (p) => to(p.row as Row), external } } }),
  ]), []);
  const { table, data } = useScreen({ columns });
  return <TableContent table={table} content={contentSource(data)} onNavigate={onNavigate} />;
}

describe("링크 셀 — 행 값으로 만든 주소는 safeLinkHref 를 통과해야 링크가 된다", () => {
  it("javascript: 주소는 <a> 없이 글자만, 나머지 행은 그대로 링크", () => {
    render(<LinkHarness to={(row) => (row.customer === "ACME" ? "javascript:alert(document.domain)" : `/customer/${row.idx}`)} />);
    expect(screen.queryByRole("link", { name: "ACME" })).toBeNull();
    expect(screen.getByText("ACME")).toBeTruthy();
    expect(screen.getByRole("link", { name: "도 담 상사" }).getAttribute("href")).toBe("/customer/1");
    expect(document.querySelector('a[href^="javascript"]')).toBeNull();
  });

  it("//host · /\\host (다른 호스트) 는 링크가 아니다", () => {
    render(<LinkHarness to={(row) => (row.idx === 1 ? "//evil.test" : "/\\evil.test")} />);
    expect(screen.queryAllByRole("link")).toHaveLength(0);
  });

  it("외부 http(s) 는 external 을 켠 열에서만 링크다", () => {
    const { unmount } = render(<LinkHarness to={() => "https://example.com/x"} />);
    expect(screen.queryAllByRole("link")).toHaveLength(0);
    unmount();
    render(<LinkHarness to={() => "https://example.com/x"} external />);
    expect(screen.getAllByRole("link")[0]!.getAttribute("href")).toBe("https://example.com/x");
  });

  it("onNavigate 에는 걸러진(정리된) 주소만 간다", () => {
    const onNavigate = vi.fn();
    render(<LinkHarness to={(row) => `  /customer/${row.idx}\t`} onNavigate={onNavigate} />);
    const link = screen.getByRole("link", { name: "ACME" });
    expect(link.getAttribute("href")).toBe("/customer/2");
    act(() => { fireEvent.click(link); });
    expect(onNavigate).toHaveBeenCalledWith("/customer/2", expect.objectContaining({ idx: 2 }), expect.anything());
  });

  it("거부된 주소는 개발 모드에서 열마다 한 번만 경고한다", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const { rerender } = render(<LinkHarness columnKey="channel" to={() => "javascript:alert(1)"} />);
      rerender(<LinkHarness columnKey="channel" to={() => "javascript:alert(1)"} />);
      const calls = warn.mock.calls.filter(([message]) => String(message).includes('링크 열 "channel"'));
      expect(calls).toHaveLength(1);
    } finally {
      warn.mockRestore();
    }
  });
});

// ── 주소창 tp= ──

/** 임의의 JSON 텍스트 → koko 인코딩(UTF-8 base64url) */
const encodeRaw = (json: string) => {
  const bytes = new TextEncoder().encode(json);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

let seq = 0;
function UrlScreen() {
  const definition = useMemo(
    () => defineTable<Row>({ key: `untrusted-url-${seq++}`, columns: makeColumns(), data: rows, urlSync: true }),
    [],
  );
  return <KokoTableScreen bundle={useTableFromDefinition(definition)} />;
}

describe("TableScreen + urlSync — 모양이 틀린 공유 링크도 화면을 죽이지 않는다", () => {
  afterEach(() => window.history.replaceState(null, "", "/"));

  for (const json of [
    '{"columnFilters":"abc"}',
    '{"sorting":{"a":1}}',
    '{"grouping":"abc"}',
    '{"columnFilters":[null]}',
    '{"columnFilters":[{"id":"nope","value":1}],"columnFilterFns":{"customer":"whatever"},"pagination":{"pageIndex":0,"pageSize":10000000}}',
    '{"__proto__":{"polluted":1},"columnFilterFns":{"__proto__":{"polluted":2}}}',
  ]) {
    it(json, () => {
      window.history.replaceState(null, "", `/?tp=${encodeRaw(json)}`);
      expect(() => render(<UrlScreen />)).not.toThrow();
      expect(screen.getByText("ACME")).toBeTruthy();
      expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    });
  }

  it("정상 링크는 그대로 적용된다", () => {
    const tp = encodeUrlSearchState({ columnFilters: [{ id: "customer", value: "ACME" }], columnFilterFns: { customer: "equals" } });
    window.history.replaceState(null, "", `/?tp=${tp}`);
    render(<UrlScreen />);
    expect(screen.getByText("ACME")).toBeTruthy();
    expect(screen.queryByText("무진상사")).toBeNull();
  });
});
