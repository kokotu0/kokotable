import type { RunOptions } from "../query/scope.js";

export type AggFunc = "SUM" | "COUNT" | "AVG" | "MIN" | "MAX" | "COUNT_DISTINCT";
export type ColumnTransform =
  | "none"
  | "month"
  | "quarter"
  | "year"
  | "week"
  | "day_of_week"
  | "date"
  | "year_month"
  | "year_quarter"
  | "range_10k"
  | "range_100k"
  | "range_1m"
  | "range_10m"
  | "range_100m";

export interface PivotColumnSpec {
  source: string;
  transform?: ColumnTransform;
  alias?: string | null;
}
export interface PivotValueSpec {
  agg: AggFunc;
  source: string;
  alias?: string | null;
  /** 함께 셀 집계 — 생략하면 그 열 종류가 받는 집계 전부. */
  aggs?: AggFunc[] | null;
}

/** 피벗 스펙 — Python `PivotSpec` 과 같은 모양. axes[0] 이 행 자리, axes[1] 이 열 자리. */
export interface PivotSpec {
  axes: [PivotColumnSpec[], PivotColumnSpec[]];
  values: PivotValueSpec[];
  having?: { agg: AggFunc; source: string; operator: string; value: number }[];
  max_pivot_values?: number;
  row_grouping?: unknown;
  group_pagination?: { enabled?: boolean; page?: number; page_size?: number; group_column?: string | null } | null;
  sort?: { value: string; agg?: AggFunc; column?: Record<string, unknown> | null; direction?: "asc" | "desc" } | null;
  /** true 면 축 앞부분 조합(꼭짓점)마다 원본에서 다시 센 fact 를 `rolled_up` 과 함께 더 싣는다. HAVING 은 걸지 않는다 */
  subtotals?: boolean;
  /** 목록을 펼치는 축과 고유 개수가 모두 없으면 요청한 소계를 생략할 수 있다. */
  subtotals_if_many?: boolean;
}

export interface PivotRequestBody {
  request?: unknown;
  spec: PivotSpec;
}

export interface PivotFact {
  dim_values: Record<string, unknown>;
  values: Record<string, number>;
  /** `subtotals` 로 더 실은 fact 에서 접은 축 이름들. 맨 아래 칸에는 없다 */
  rolled_up?: string[];
}

export type DimensionAttributes = Record<string, string | number | boolean | null>;
export type DimensionAttributesLoader = (
  source: string, transform: ColumnTransform, rawValues: readonly unknown[],
) => ReadonlyMap<unknown, DimensionAttributes> | Promise<ReadonlyMap<unknown, DimensionAttributes>>;

export interface PivotRunOptions extends RunOptions {
  /** 원본 열과 변환별로 이번 쪽의 고유 값에 붙일 속성을 읽는다. 별도 조회 권한은 앱이 확인한다. */
  dimensionAttributesLoader?: DimensionAttributesLoader;
}

/** 피벗 결과(long) — Python `PivotLongResult` 와 같은 JSON. 화면이 axes 를 바꿔 wide 로 편다. */
export interface PivotLongResult {
  dimensions: { source: string; transform: ColumnTransform; label: string; type: string; values: { raw: unknown; label: string; attributes?: DimensionAttributes }[] }[];
  values_meta: { source: string; label: string; available_aggs: AggFunc[] }[];
  facts: PivotFact[];
  total_source_rows: number | null;
  total_row_groups: number | null;
}
