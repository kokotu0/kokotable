'use client';
import type { RowData } from "@tanstack/react-table";
import type { AggregationDef, AggregationId, AggregationSpec } from "../../../../core/src/grouping/aggregate";
import type { Registry } from "../../../../core/src/registry";
import type { TableColumnDefs } from "../../../../core/src/types/column";
import { aggregationLabel, isServerAggregation } from "../../../../core/src/grouping/aggregate";
import { useTableLabels } from "../provider";
import { aggregatableColumns, toggleAggregation } from "./aggregation";
import { useAggregations } from "./aggregateChip";

/** `useAggregationChips` 의 입력 — 집계 명세와 후보를 고를 컬럼 정의. */
export interface UseAggregationChipsOptions<T extends RowData> {
  /** 현재 집계 명세 `{ 컬럼: [함수, …] }` */
  value: AggregationSpec;
  /** 바뀐 집계 명세를 받는다 */
  onChange: (value: AggregationSpec) => void;
  /** 집계 후보를 고를 컬럼 정의 — `meta.enableAgg` 이거나 숫자/enum/boolean 컬럼 */
  columns: TableColumnDefs<T>;
  /** 서버가 계산할 수 있는 함수만 보인다 (정의의 `server: true`) */
  serverOnly?: boolean;
  /** 특정 컬럼만 보이게 좁힌다 */
  columnIds?: string[];
  /** 집계 레지스트리 — 미지정 시 Provider(`useAggregations()`) */
  registry?: Registry<AggregationDef>;
}

/** 집계 칩 하나 — 컬럼 하나의 함수 하나. */
export interface AggregationChipItem {
  /** 집계 함수 id */
  fn: AggregationId;
  /** 함수 표시 이름 */
  label: string;
  /** 켜져 있는가 (`aria-pressed`) */
  active: boolean;
  /** 서버가 계산하지 못하는 함수인가 — 클라이언트 전용 표시(점선 테두리 등) */
  serverCannot: boolean;
  /** 안내 문구 — 서버가 못 하면 `aggregationClientOnly(label)`, 아니면 이름 */
  tooltip: string;
  /** 접근명 — `"금액 합계"` */
  ariaLabel: string;
  /** 켜고 끈다 */
  toggle: () => void;
}

/** 집계 칩 한 줄 — 컬럼 하나와 그 컬럼에 걸 수 있는 함수 칩. */
export interface AggregationChipRow {
  /** 컬럼 id */
  id: string;
  /** 컬럼 표시 이름 */
  label: string;
  /** 함수 칩 */
  chips: AggregationChipItem[];
}

/** `useAggregationChips` 가 돌려주는 것. */
export interface UseAggregationChipsReturn {
  /** 컬럼별 줄 — 비어 있으면 `emptyText` 를 보인다 */
  rows: AggregationChipRow[];
  /** 집계할 수 있는 컬럼이 없는가 */
  empty: boolean;
  /** 빈 때의 문구 (`labels.ui.aggregationNoColumns`) */
  emptyText: string;
  /** 묶음의 접근명 (`labels.ui.aggregationSettings`) */
  ariaLabel: string;
  /** 컬럼 하나의 함수 하나를 켜거나 끈다 */
  toggle: (columnId: string, fn: AggregationId) => void;
  /** 함수 id → 표시 이름 */
  labelOf: (fn: AggregationId) => string;
}

/**
 * 집계 함수 선택 칩의 상태 — 컬럼별로 어떤 집계를 그룹 헤더에 띄울지 토글한다.
 *
 * 결과는 `AggregationSpec` 그대로라 `useGrouping({ aggregation })` 에도, 서버 요청의 `aggregation` 에도
 * 같은 값으로 들어간다 — 화면이 모드를 바꿔도 이 상태는 그대로다.
 *
 * @param options - 집계 명세·컬럼 정의·서버 제한.
 */
export function useAggregationChips<T extends RowData>({
  value, onChange, columns, serverOnly = false, columnIds, registry: givenRegistry,
}: UseAggregationChipsOptions<T>): UseAggregationChipsReturn {
  const labels = useTableLabels();
  const provided = useAggregations();
  const registry = givenRegistry ?? provided;
  const aggLabels = labels.aggregations as Record<string, string | undefined>;
  const labelOf = (fn: AggregationId) => aggLabels[fn] ?? aggregationLabel(fn, registry);
  const targets = aggregatableColumns(columns, { serverOnly, columnIds, registry });
  const toggle = (columnId: string, fn: AggregationId) => onChange(toggleAggregation(value, columnId, fn));

  const rows = targets.map((target): AggregationChipRow => {
    const selected = value[target.id] ?? [];
    return {
      id: target.id,
      label: target.label,
      chips: target.keys.map((fn) => {
        const serverCannot = !isServerAggregation(fn, registry);
        const fnLabel = labelOf(fn);
        return {
          fn,
          label: fnLabel,
          active: selected.includes(fn),
          serverCannot,
          tooltip: serverCannot ? labels.ui.aggregationClientOnly(fnLabel) : fnLabel,
          ariaLabel: `${target.label} ${fnLabel}`,
          toggle: () => toggle(target.id, fn),
        };
      }),
    };
  });

  return {
    rows,
    empty: targets.length === 0,
    emptyText: labels.ui.aggregationNoColumns,
    ariaLabel: labels.ui.aggregationSettings,
    toggle,
    labelOf,
  };
}
