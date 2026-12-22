import { sql, type RawBuilder } from "kysely";
import type { Dialect } from "../dialect.js";
import { pyStr } from "../errors.js";
import type { ColumnTransform } from "./types.js";

const EXTRACT_FIELD: Partial<Record<ColumnTransform, string>> = { month: "month", quarter: "quarter", year: "year", week: "week", day_of_week: "dow" };

export function dateSql(dialect: Dialect, transform: ColumnTransform, expr: RawBuilder<unknown>): RawBuilder<unknown> {
  if (transform === "date") return dialect.dateOnly(expr);
  // 해를 담은 달 · 분기 — 행 묶기 year_month · year_quarter 와 같은 식(연*100+월, 연*10+분기)
  if (transform === "year_month") return sql`CAST(${dialect.extract("year", expr)} * 100 + ${dialect.extract("month", expr)} AS BIGINT)`;
  if (transform === "year_quarter") return sql`CAST(${dialect.extract("year", expr)} * 10 + ${dialect.extract("quarter", expr)} AS BIGINT)`;
  return dialect.extract(EXTRACT_FIELD[transform]!, expr);
}

export function dateLabel(transform: ColumnTransform, raw: unknown): string {
  const n = typeof raw === "number" ? raw : NaN;
  if (transform === "month" && n >= 1 && n <= 12) return `${n}월`;
  if (transform === "quarter" && n >= 1 && n <= 4) return `Q${n}`;
  if (transform === "year" && Number.isFinite(n)) return `${n}년`;
  if (transform === "year_month" && Number.isInteger(n)) return `${Math.floor(n / 100)}년 ${n % 100}월`;
  if (transform === "year_quarter" && Number.isInteger(n)) return `${Math.floor(n / 10)}년 ${n % 10}분기`;
  if (transform === "week" && n >= 1 && n <= 53) return `${n}주차`;
  if (transform === "day_of_week" && n >= 0 && n <= 6) return "일월화수목금토"[n]!;
  return pyStr(raw);
}
