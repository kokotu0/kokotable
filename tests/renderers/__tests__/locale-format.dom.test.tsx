// 숫자 로캘이 Provider `defaults.locale` 에서 칸 · 집계 · 행 번호 · 쪽 건수까지 간다 — 전역 `configureTableDefaults` 없이
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { defineColumns, type KokoTableOptions } from "kokotable";
import { KokoProvider, KokoTable, useKokoTable } from "#kit";
import { AggregateChip } from "../../../packages/renderers/core/src/view/grouping/AggregateChip";

interface Row { idx: number; channel: string; price: number; amount: number }
const columns = defineColumns<Row>([
  { type: "number", key: "idx", header: "번호" },
  { type: "text", key: "channel", header: "채널" },
  { type: "number", key: "price", header: "가격", agg: "sum" },
  { type: "number", key: "amount", header: "금액", cell: { format: { currency: "USD", decimals: 2 } } },
]);
const rows: Row[] = Array.from({ length: 1500 }, (_, i) => ({ idx: i + 1, channel: i % 2 ? "B" : "A", price: 1234.5, amount: 1234.5 }));

function Screen(options: Partial<KokoTableOptions<Row>>) {
  const table = useKokoTable<Row>({ columns, rows: rows, ...options } as KokoTableOptions<Row>);
  return <KokoTable<Row> table={table} />;
}
const text = () => document.body.textContent ?? "";

describe("Provider defaults.locale → 숫자 표기", () => {
  it("기본은 ko-KR — 1,234.5 · US$1,234.50 · 1,500건", () => {
    render(<Screen key="ko" />);
    expect(screen.getAllByText("1,234.5").length).toBeGreaterThan(0);
    expect(screen.getAllByText("US$1,234.50").length).toBeGreaterThan(0);
    expect(text()).toContain("1,500");
  });

  it("en-US 면 통화가 $1,234.50, de-DE 면 1.234,5 · 행 번호 1.001 · 건수 1.500", () => {
    const en = render(<KokoProvider defaults={{ locale: "en-US" }}><Screen /></KokoProvider>);
    expect(screen.getAllByText("1,234.5").length).toBeGreaterThan(0);
    expect(screen.getAllByText("$1,234.50").length).toBeGreaterThan(0);
    expect(screen.queryByText("US$1,234.50")).toBeNull();
    en.unmount();

    render(
      <KokoProvider defaults={{ locale: "de-DE" }}>
        <Screen rowNumbers initial={{ page: 100, pageSize: 10 }} />
      </KokoProvider>,
    );
    expect(screen.getAllByText("1.234,5").length).toBeGreaterThan(0);
    expect(screen.getAllByText("1.234,50 $").length).toBeGreaterThan(0);
    // 행 번호(100쪽 첫 줄)와 번호 열이 같은 1001 이다
    expect(screen.getAllByText("1.001")).toHaveLength(2);
    expect(text()).toContain("1.500");
    expect(text()).not.toContain("1,500");
  });

  it("묶음 집계 칩 · 칩 컴포넌트도 Provider 로캘을 따른다", () => {
    render(
      <KokoProvider defaults={{ locale: "de-DE" }}>
        <Screen initial={{ groupBy: ["channel"] }} />
        <AggregateChip aggFn="avg" value={1234.5678} />
      </KokoProvider>,
    );
    // 묶음마다 가격 합계 750 × 1234.5 = 925875
    expect(text()).toContain("925.875");
    expect(screen.getByText((_, el) => !!el?.hasAttribute("data-agg-fn") && el.textContent?.endsWith(": 1.234,57") === true)).toBeTruthy();
  });
});
