import { aggregationOf, columnValueKind, flattenColumnDefs, isNeverVisible } from "../../../../core/src/columns/read";
import type { RowData } from "@tanstack/react-table";
import type { AggregationDef, AggregationId, AggregationSpec } from "../../../../core/src/grouping/aggregate";
import type { Registry } from "../../../../core/src/registry";
import type { TableColumnDefs } from "../../../../core/src/types/column";
import { aggregations as defaultAggregations, aggregationKeysFor } from "../../../../core/src/grouping/aggregate";
import { columnKey } from "../../../../core/src/columnFilters/deriveOperators";

/** 집계를 걸 수 있는 컬럼 하나 — id·표시 이름·허용 함수 목록. */
export interface AggregatableColumn {
  /** 컬럼 id */
  id: string;
  /** 표시 이름 (`filterLabel` → 글자 `header` → id) */
  label: string;
  /** 이 컬럼에 걸 수 있는 집계 함수 */
  keys: AggregationId[];
}

/** `aggregatableColumns` 의 선택 — 서버 지원 여부·대상 열 ID·집계 레지스트리 제한. */
export interface AggregatableColumnsOptions {
  /** 서버가 계산할 수 있는 함수만 */
  serverOnly?: boolean;
  /** 이 열들만 */
  columnIds?: string[];
  /** 집계 레지스트리 — 미지정 시 내장 */
  registry?: Registry<AggregationDef>;
}

/**
 * 집계를 걸 수 있는 컬럼과 그 컬럼에 허용되는 함수 목록.
 *
 * 함수 후보는 레지스트리 정의의 `applies(dataType)` 로 정한다 (내장: 숫자 → sum·avg·median·min·max·stddev·고유·개수·점유율,
 * boolean → 고유·개수·점유율, 나머지 → 고유·개수·점유율·최빈값). 사용자 집계(`p90` 등)도 `applies` 가 참이면 뜬다.
 * `enableAgg` 가 꺼져 있어도 숫자/enum/boolean 은 후보에 올린다 — 칩은 "켤 수 있는 것"
 * 을 보여 주는 UI 라서, 선언에 없는 컬럼을 사용자가 즉석에서 집계할 수 있어야 한다.
 *
 * @param options - 서버 지원 여부·대상 열 ID·집계 레지스트리 제한.
 */
export function aggregatableColumns<T extends RowData>(
  columns: TableColumnDefs<T>,
  options: AggregatableColumnsOptions = {},
): AggregatableColumn[] {
  const registry = options.registry ?? defaultAggregations;
  const list: AggregatableColumn[] = [];
  for (const column of flattenColumnDefs(columns)) {
    const id = columnKey(column);
    if (!id) continue;
    if (options.columnIds && !options.columnIds.includes(id)) continue;
    if (isNeverVisible(column)) continue;
    // enableAgg: false 는 "집계 대상 아님" 명시 — 식별 번호처럼
    // 숫자지만 합계·평균이 뜻이 없는 컬럼이 여기 든다
    const agg = aggregationOf(column);
    if (agg.disabled) continue;
    // 선택지가 있는 글자 열은 enum 과 같이 즉석 집계 후보다
    const dataType = columnValueKind(column);
    const typed = dataType === "number" || dataType === "enum" || dataType === "boolean";
    if (!agg.enabled && !typed) continue;

    const keys = aggregationKeysFor(dataType, registry, { serverOnly: options.serverOnly });
    if (keys.length === 0) continue;

    const header = column.filterLabel ?? column.header;
    list.push({ id, label: typeof header === "string" ? header : id, keys });
  }
  return list;
}

/** 명세에서 함수 하나를 켜거나 끈다. 컬럼의 함수가 모두 꺼지면 키 자체를 지운다
 * @param columnId - 대상 열의 ID.
 */
export function toggleAggregation(
  spec: AggregationSpec,
  columnId: string,
  fn: AggregationId,
): AggregationSpec {
  const current = spec[columnId] ?? [];
  const next = current.includes(fn) ? current.filter((key) => key !== fn) : [...current, fn];
  const result: AggregationSpec = { ...spec };
  if (next.length === 0) delete result[columnId];
  else result[columnId] = next;
  return result;
}
