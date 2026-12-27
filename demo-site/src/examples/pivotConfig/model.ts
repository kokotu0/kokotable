import type { PivotAggFunc, PivotResult, PivotRowNode, PivotSpec, PivotValueSpec } from "kokotable";
import type { ColumnTransform, PivotHaving } from "kokotable/engine";
import {
  AGG_FUNCS_BY_TYPE, TRANSFORM_LABELS, compareValues, runClientPivot, TRANSFORMS_BY_TYPE, valueKeyOf,
} from "kokotable/engine";

export { TRANSFORM_LABELS };
export const measureKey = valueKeyOf;

export interface Field {
  id: string;
  label: string;
  type: "text" | "date" | "number";
  axis?: boolean;
  /** 숫자를 묶을 단위 — 적은 것만 고를 수 있다 */
  units?: ColumnTransform[];
}

export interface Config extends PivotSpec {
  totals?: boolean;
  metric?: string;
  filters: { source: string; value: string }[];
  having: PivotHaving[];
  sort: { key: string; desc: boolean }[];
}

type Cell = string | number | null;

export interface Dataset {
  id: string;
  label: string;
  fields: Field[];
  rows: Record<string, Cell>[];
  initial: Config;
  validate?: (config: Config) => string;
}

export const AGG_LABELS: Record<Lowercase<PivotAggFunc>, string> = {
  sum: "합계", count: "개수", avg: "평균", min: "최솟값", max: "최댓값", count_distinct: "고유 개수",
};

export const aggLabel = (agg: PivotAggFunc) => AGG_LABELS[agg.toLowerCase() as Lowercase<PivotAggFunc>];

export function measureLabel(dataset: Dataset, spec: PivotValueSpec) {
  const field = dataset.fields.find(({ id }) => id === spec.source);
  return `${field?.label ?? spec.source} ${aggLabel(spec.agg)}`;
}

export function selectedMetric(config: Config): string {
  return config.metric && config.values.some(v => measureKey(v) === config.metric)
    ? config.metric : measureKey(config.values[0]);
}

export function editConfig(previous: Config, next: Config): Config {
  const before = new Set(previous.values.map(measureKey));
  const added = next.values.map(measureKey).find(key => !before.has(key));
  const requested = next.metric ?? selectedMetric(previous);
  const metric = added ?? selectedMetric({ ...next, metric: requested });
  return { ...next, metric };
}

export function aggOptions(field: Field): Lowercase<PivotAggFunc>[] {
  // 날짜의 최솟값과 최댓값은 숫자 차트와 집계 조건에서 비교할 수 없다.
  return AGG_FUNCS_BY_TYPE[field.type].filter(agg =>
    field.type !== "date" || (agg !== "min" && agg !== "max"));
}

export function transformOptions(field: Field): ColumnTransform[] {
  return ["none", ...(field.type === "number" ? field.units ?? [] : TRANSFORMS_BY_TYPE[field.type])];
}

function filterValue(value: Cell) {
  return String(value ?? "(빈 값)");
}

export function filterOptions(dataset: Dataset, source: string) {
  return [...new Set(dataset.rows.map(row => filterValue(row[source])))];
}

function unique(keys: string[]) {
  return new Set(keys).size === keys.length;
}

export function validConfig(dataset: Dataset, input: unknown): input is Config {
  if (!input || typeof input !== "object") return false;
  const { axes, values, filters, having, sort, maxPivotValues, totals } = input as Partial<Config>;
  const fieldOf = (source: string) => dataset.fields.find(field => field.id === source);
  if (!Array.isArray(axes) || axes.length !== 2 || !axes.every(axis =>
    Array.isArray(axis) && axis.length && axis.every(spec => {
      const field = fieldOf(spec?.source);
      return field && field.axis !== false && spec.alias === undefined && transformOptions(field).includes(spec.transform ?? "none");
    }))) return false;
  if (!unique(axes.flat().map(spec => spec.source))) return false;
  if (!Array.isArray(values) || !values.length || !values.every(spec => {
    const field = fieldOf(spec?.source);
    return field && spec.alias === undefined && (aggOptions(field) as string[]).includes(spec.agg);
  })) return false;
  const keys = values.map(valueKeyOf);
  return unique(keys)
    && (totals === undefined || typeof totals === "boolean")
    && (maxPivotValues === undefined || (Number.isInteger(maxPivotValues) && maxPivotValues >= 1 && maxPivotValues <= 50))
    && Array.isArray(filters) && filters.every(filter =>
      fieldOf(filter?.source) && filterOptions(dataset, filter.source).includes(filter.value))
    && unique(filters.map(filter => filter.source))
    && Array.isArray(having) && having.every(rule =>
      values.some(spec => spec.source === rule?.source && spec.agg === rule.agg)
      && ["eq", "ne", "gt", "gte", "lt", "lte"].includes(rule.operator) && Number.isFinite(rule.value))
    && Array.isArray(sort) && sort.every(rule =>
      (rule?.key === "label" || values.some(v => measureKey(v) === rule?.key && (dataset.rows.length || v.agg !== "count_distinct"))) && typeof rule.desc === "boolean")
    && unique(sort.map(rule => rule.key));
}

export function compute(dataset: Dataset, config: Config): PivotResult {
  const rows = dataset.rows.filter(row =>
    config.filters.every(({ source, value }) => filterValue(row[source]) === value));
  return sortResult(runClientPivot(rows, config), config);
}

export function sortResult(result: PivotResult, config: Config) {
  function sortGroups(nodes: PivotRowNode[]): PivotRowNode[] {
    return [...nodes].sort((a, b) => {
      for (const { key, desc } of config.sort) {
        const left = key === "label" ? a.label : a.total[key];
        const right = key === "label" ? b.label : b.total[key];
        if (left == null && right == null) continue;
        if (left == null) return 1;
        if (right == null) return -1;
        const diff = compareValues(left, right);
        if (diff) return desc ? -diff : diff;
      }
      return 0;
    }).map(node => node.children ? { ...node, children: sortGroups(node.children) } : node);
  }
  return config.sort.length ? { ...result, rows: sortGroups(result.rows) } : result;
}
