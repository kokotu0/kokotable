import { describe, expect, it } from "vitest";
import { defineColumns } from "../columns/defineColumns";
import { aggregateValues, aggregations, defineAggregation } from "./aggregate";
import { formatAggValue } from "./aggregateText";

interface Row { idx: number; amount: number; qty: number; score: number; plain: number; day: string; at: string; status: string }
const columns = defineColumns<Row>([
  { type: "number", key: "amount", header: "금액", cell: { format: { currency: "KRW" } } },
  { type: "number", key: "qty", header: "수량", cell: { format: { unit: "개" } } },
  { type: "number", key: "score", header: "점수", cell: { format: { decimals: 1 } } },
  { type: "number", key: "plain", header: "값" },
  { type: "date", key: "day", header: "주문일" },
  { type: "date", key: "at", header: "주문시각", withTime: true },
  { type: "text", key: "status", header: "상태", options: [{ value: "done", label: "완료" }] },
]);
const text = (id: keyof Row, fn: string, value: unknown, registry = aggregations) =>
  formatAggValue(value, fn, registry, "ko-KR", columns.find((column) => column.id === id));

describe("formatAggValue — 집계 값은 열의 표기를 따른다", () => {
  it("합계 · 평균 · 최대는 통화 · 단위 · 소수 자릿수를 물려받고, 개수와 비율은 물려받지 않는다", () => {
    expect(text("amount", "sum", 46000)).toBe("₩46,000");
    expect(text("amount", "avg", 23000.6)).toBe("₩23,001");
    expect(text("amount", "count", 3)).toBe("3");
    expect(text("amount", "count_distinct", 1234)).toBe("1,234");
    expect(text("amount", "ratio", 0.4256)).toBe("42.6%");
    expect(text("score", "max", 3)).toBe("3.0");
    // 단위만 있는 열의 평균은 2자리까지만 — 4.333…개로 늘어지지 않는다
    expect(text("qty", "avg", 13 / 3)).toBe("4.33개");
    expect(text("qty", "sum", 13000)).toBe("13,000개");
  });

  it("날짜 열의 최소 · 최대는 칸과 같은 날짜다 — ISO 글자, Date 에서 나온 ms", () => {
    expect(text("day", "max", "2026-11-30T23:49:00")).toBe("2026-11-30");
    expect(text("at", "max", "2026-11-30T23:49:00")).toBe("2026-11-30 23:49");
    const dates = [new Date(2026, 10, 2, 8, 5), new Date(2026, 10, 30, 23, 49)];
    expect(text("at", "max", aggregateValues(dates, "max"))).toBe("2026-11-30 23:49");
    expect(text("day", "min", aggregateValues(dates, "min"))).toBe("2026-11-02");
    expect(text("day", "count", 2)).toBe("2");
  });

  it("선택지 열의 최빈값은 코드가 아니라 라벨이다", () => {
    expect(text("status", "mode", "done")).toBe("완료");
    expect(text("status", "count_distinct", 2)).toBe("2");
  });

  it("서버가 소수를 글자로 주어도 숫자로 적고, 숫자가 아니면 받은 글자 그대로", () => {
    expect(text("amount", "sum", "46000.00")).toBe("₩46,000");
    expect(text("plain", "sum", "46000.5")).toBe("46,000.5");
    expect(text("plain", "sum", "계산 불가")).toBe("계산 불가");
    expect(text("plain", "sum", "")).toBe("");
  });

  it("사용자 집계는 inheritFormat 을 켰을 때만 열을 따르고, format 이 있으면 그쪽이 이긴다", () => {
    const def = { label: "90분위", shortLabel: "P90", applies: () => true, compute: () => null };
    const registry = aggregations.with({ add: [
      defineAggregation({ ...def, id: "p90", inheritFormat: true }),
      defineAggregation({ ...def, id: "big" }),
      defineAggregation({ ...def, id: "own", inheritFormat: true, format: (value) => `약 ${String(value)}` }),
    ] });
    expect(text("amount", "p90", 1200, registry)).toBe("₩1,200");
    expect(text("amount", "big", 1200, registry)).toBe("1,200");
    expect(text("amount", "own", 1200, registry)).toBe("약 1200");
  });

  it("열을 주지 않으면 숫자 규칙만 쓴다", () => {
    expect(formatAggValue(1234567, "sum")).toBe("1,234,567");
    expect(formatAggValue(1234.5678, "avg")).toBe("1,234.57");
    expect(formatAggValue("2026-11-30", "max")).toBe("2026-11-30");
    expect(formatAggValue(null, "sum")).toBe("");
  });
});
