import { sql, type RawBuilder } from "kysely";
import type { Dialect } from "../dialect.js";
import { pyStr } from "../errors.js";
import type { ColumnTransform } from "./types.js";

export const RANGE_UNIT: Partial<Record<ColumnTransform, number>> = {
  range_10k: 10_000,
  range_100k: 100_000,
  range_1m: 1_000_000,
  range_10m: 10_000_000,
  range_100m: 100_000_000,
};

export function rangeSql(dialect: Dialect, unit: number, expr: RawBuilder<unknown>): RawBuilder<unknown> {
  const width = sql.raw(String(unit));
  return sql`(FLOOR(${dialect.castFloat(expr)} / ${width}) * ${width})`;
}

function koreanAmount(value: number): string {
  if (value === 0) return "0";
  const eok = Math.floor(value / 100_000_000);
  const man = Math.floor((value % 100_000_000) / 10_000);
  const parts = [eok > 0 ? `${eok}억` : "", man > 0 ? `${man}만` : ""].join("");
  return parts || String(value);
}

export function rangeLabel(unit: number, raw: unknown): string {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return pyStr(raw);
  return `${koreanAmount(raw)}~${koreanAmount(raw + unit)}`;
}
