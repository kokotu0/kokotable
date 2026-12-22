import type { RawBuilder } from "kysely";
import type { Dialect } from "../dialect.js";
import { badRequest, pyStr } from "../errors.js";
import { fromDb, toNumberValue } from "../serialize.js";
import type { ColumnType } from "../table.js";
import { dateLabel, dateSql } from "./date.js";
import { RANGE_UNIT, rangeLabel, rangeSql } from "./number.js";
import type { ColumnTransform, PivotColumnSpec } from "./types.js";

export const TRANSFORMS: ColumnTransform[] = ["none", "month", "quarter", "year", "week", "day_of_week", "date", "year_month", "year_quarter", "range_10k", "range_100k", "range_1m", "range_10m", "range_100m"];

export function transformSql(dialect: Dialect, axis: PivotColumnSpec, type: ColumnType, expr: RawBuilder<unknown>): RawBuilder<unknown> {
  const transform = axis.transform ?? "none";
  if (transform === "none") return expr;
  const unit = RANGE_UNIT[transform];
  const fits = unit ? ["number", "integer"] : ["date", "datetime"];
  if (!fits.includes(type)) throw badRequest(`pivot: '${axis.source}' 에는 ${transform} 변환을 쓸 수 없다`);
  return unit ? rangeSql(dialect, unit, expr) : dateSql(dialect, transform, expr);
}

export function dimensionValue(transform: ColumnTransform, type: ColumnType, value: unknown): unknown {
  if (transform === "none") return fromDb(type, value);
  if (transform === "date") return fromDb("date", value);
  const number = toNumberValue(value);
  return number !== null && Number.isFinite(number) ? number : null;
}

export function dimensionLabel(transform: ColumnTransform, raw: unknown): string {
  if (raw === null || raw === undefined) return "NULL";
  if (transform === "none") return pyStr(raw);
  const unit = RANGE_UNIT[transform];
  return unit ? rangeLabel(unit, raw) : dateLabel(transform, raw);
}
