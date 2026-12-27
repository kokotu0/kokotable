'use client';
import { useState } from "react";
import type { RowData } from "@tanstack/react-table";
import type { AggregationDef, AggregationSpec } from "../../../../core/src/grouping/aggregate";
import type { Registry } from "../../../../core/src/registry";
import type { TableColumnDefs } from "../../../../core/src/types/column";
import type { GroupedColumnMode } from "../config";
import { useTableLabels } from "../provider";
import { aggregatableColumns } from "./aggregation";
import { flattenColumnDefs, groupTransformOf, groupTransformOptionsOf, isGroupableColumn } from "../../../../core/src/columns/read";
import { columnKey } from "../../../../core/src/filters/deriveOperators";
import type { GroupingTransform } from "../../../../core/src/grouping/transforms";
import { CASCADE_GROUPINGS, cascadeGroupLevels, cascadeLeafAmbiguous, type CascadeGrouping } from "../../../../core/src/grouping/cascade";

/** "더 보기" 배치 선택지 */
export const GROUP_BATCH_SIZE_OPTIONS = [20, 50, 100, 200, 500] as const;

/** 그룹 컬럼 배치 토글의 값 — `false` 는 글자 `"false"` 로 싣는다 (토글 단추 값은 글자라서) */
export type GroupedColumnModeValue = "reorder" | "remove" | "false";

/** `useGroupingSettings` 의 입력 — `GroupingSettingsButton` 의 props 와 같다. */
export interface UseGroupingSettingsOptions<T extends RowData> {
  /** 집계 후보를 고를 컬럼 정의 */
  columns: TableColumnDefs<T>;
  /** 현재 집계 명세 */
  value?: AggregationSpec;
  /** 집계 명세 변경 — 없으면 집계 칸이 안 보인다 */
  onChange?: (value: AggregationSpec) => void;
  /** 서버가 계산할 수 있는 함수만 */
  serverOnly?: boolean;
  /** 집계 레지스트리 */
  registry?: Registry<AggregationDef>;
  /** 그룹 컬럼 배치 */
  groupedColumnMode?: GroupedColumnMode;
  /** 그룹 컬럼 배치 변경 — 없으면 배치 칸이 안 보인다 */
  onGroupedColumnModeChange?: (mode: GroupedColumnMode) => void;
  /** 서버 그룹핑 "더 보기" 배치(기본 100) */
  batchSize?: number;
  /** 배치 크기 변경 — 없으면 배치 크기 칸이 안 보인다 */
  onBatchSizeChange?: (size: number) => void;
  /** 버튼 안내 — 기본 `labels.ui.groupingSettings` */
  tooltip?: string;
  /** 열마다 지금 쓰는 묶는 단위 */
  transforms?: Readonly<Record<string, GroupingTransform>>;
  /** 묶는 단위 변경(`null` = 그대로) — 없으면 묶는 단위 칸이 안 보인다 */
  onTransformChange?: (columnId: string, transform: GroupingTransform | null) => void;
  /** 통합 열마다 지금 쓰는 묶는 방식 */
  cascade?: Readonly<Record<string, CascadeGrouping>>;
  /** 묶는 방식 변경 — 없으면 묶는 방식 칸이 안 보인다 */
  onCascadeChange?: (columnId: string, mode: CascadeGrouping) => void;
}

/** 묶는 방식 칸의 한 줄 — 단계 필드를 가진 통합 열 */
export interface GroupingCascadeRow {
  id: string;
  label: string;
  /** 지금 방식(기본 `levels`) */
  value: CascadeGrouping;
  /** 고를 수 있는 방식 */
  options: readonly CascadeGrouping[];
}

/** 묶는 단위 칸의 한 줄 — 날짜 열과 단위를 적은 숫자 열 */
export interface GroupingTransformRow {
  id: string;
  label: string;
  /** 지금 단위 — `null` 은 그대로 */
  value: GroupingTransform | null;
  /** 고를 수 있는 단위 */
  options: readonly GroupingTransform[];
  /** "그대로"(원래 값)를 고를 수 있는가 — 기본 단위가 있는 열(금액 · 날짜)은 없다 */
  allowRaw: boolean;
}

/** `useGroupingSettings` 가 돌려주는 것. */
export interface UseGroupingSettingsReturn {
  /** 그릴 것인가 — 보일 칸이 하나도 없으면 `false` */
  visible: boolean;
  /** 버튼 안내·접근명 */
  title: string;
  /** 집계 칸을 보이는가 */
  showAggregation: boolean;
  /** 그룹 컬럼 배치 칸을 보이는가 */
  showMode: boolean;
  /** 배치 크기 칸을 보이는가 */
  showBatch: boolean;
  /** 위 칸과 집계 칸 사이 구분선을 넣는가 */
  showDivider: boolean;
  /** 팝오버가 붙을 요소 — 닫혀 있으면 `null` */
  anchor: HTMLElement | null;
  /** 팝오버를 연다 */
  open: (anchor: HTMLElement) => void;
  /** 팝오버를 닫는다 */
  close: () => void;
  /** 배치 토글의 지금 값 */
  modeValue: GroupedColumnModeValue;
  /** 배치 토글 선택지 */
  modeOptions: Array<{ value: "reorder" | "remove"; label: string }>;
  /** 배치 토글을 바꾼다 — `null`(같은 단추 다시 누름)은 무시한다 */
  setMode: (next: string | null) => void;
  /** 배치 크기 선택의 지금 값 (글자) */
  batchValue: string;
  /** 배치 크기 선택지 */
  batchOptions: readonly number[];
  /** 배치 크기를 바꾼다 */
  setBatchSize: (size: number) => void;
  /** 묶는 단위 칸의 줄 — 비어 있으면 칸이 안 보인다 */
  transformRows: GroupingTransformRow[];
  /** 묶는 단위를 바꾼다 */
  setTransform: (columnId: string, transform: GroupingTransform | null) => void;
  /** 묶는 방식 칸의 줄 — 비어 있으면 칸이 안 보인다 */
  cascadeRows: GroupingCascadeRow[];
  /** 묶는 방식을 바꾼다 */
  setCascade: (columnId: string, mode: CascadeGrouping) => void;
}

/**
 * 그룹핑 상세 설정(톱니 하나)의 상태 — **집계 함수**·**그룹 컬럼 배치**·서버 "더 보기" 배치 크기 칸을 보일지와 그 값.
 *
 * 셋 다 일반 사용자가 알 필요 없는 설정이라 바에 늘어놓지 않고 팝오버 하나에 모은다.
 * 집계 칸 자체는 `useAggregationChips` 가 그린다.
 *
 * @param options - 컬럼·집계·배치 값과 콜백.
 */
export function useGroupingSettings<T extends RowData>({
  columns, onChange, serverOnly, registry,
  groupedColumnMode, onGroupedColumnModeChange, batchSize, onBatchSizeChange, tooltip, transforms, onTransformChange, cascade, onCascadeChange,
}: UseGroupingSettingsOptions<T>): UseGroupingSettingsReturn {
  const ui = useTableLabels().ui;
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const title = tooltip ?? ui.groupingSettings;
  const showAggregation = !!onChange && aggregatableColumns(columns, { serverOnly, registry }).length > 0;
  const showMode = !!onGroupedColumnModeChange;
  const showBatch = !!onBatchSizeChange;
  // 고를 것이 둘 이상인 열만 — 날짜 · 시각 열과 단위를 적은 숫자 열
  const transformRows: GroupingTransformRow[] = !onTransformChange ? [] : flattenColumnDefs(columns).flatMap((column) => {
    const id = columnKey(column);
    if (!id || !isGroupableColumn(column)) return [];
    const fallback = groupTransformOf(column) ?? null;
    const allowRaw = fallback === null;
    const value = transforms?.[id] ?? fallback;
    const listed = groupTransformOptionsOf(column);
    // 저장한 보기의 단위가 지금 선택지에 없어도 보여 준다 — 그래야 바꿀 수 있다
    const options = value === null || listed.includes(value) ? listed : [value, ...listed];
    if (options.length + (allowRaw ? 1 : 0) < 2) return [];
    const header = column.filterLabel ?? column.header;
    return [{ id, label: typeof header === "string" ? header : id, value, options, allowRaw }];
  });
  // 단계 필드를 가진 통합 열 — 단계마다 한 겹으로 묶을지, 가장 깊은 단계 하나("경상북도 / 안동시")로 묶을지
  const levels = onCascadeChange ? cascadeGroupLevels(columns) : new Map<string, string[]>();
  const cascadeRows: GroupingCascadeRow[] = flattenColumnDefs(columns).flatMap((column) => {
    const id = columnKey(column);
    // 다른 부모 아래 같은 이름이 있는 열은 "하나로" 가 섞이므로 단계별뿐이다 — 고를 것이 없어 칸도 없다
    if (!id || !levels.has(id) || !isGroupableColumn(column) || cascadeLeafAmbiguous(column)) return [];
    const header = column.filterLabel ?? column.header;
    return [{ id, label: typeof header === "string" ? header : id, value: cascade?.[id] ?? "levels", options: CASCADE_GROUPINGS }];
  });
  return {
    visible: showAggregation || showMode || showBatch || transformRows.length > 0 || cascadeRows.length > 0,
    title,
    showAggregation,
    showMode,
    showBatch,
    showDivider: (showMode || showBatch) && showAggregation,
    anchor,
    open: setAnchor,
    close: () => setAnchor(null),
    modeValue: groupedColumnMode === false ? "false" : groupedColumnMode ?? "remove",
    modeOptions: [
      { value: "reorder", label: ui.groupedColumnReorder },
      { value: "remove", label: ui.groupedColumnRemove },
    ],
    setMode: (next) => {
      if (next === null) return;
      onGroupedColumnModeChange?.(next === "false" ? false : (next as GroupedColumnMode));
    },
    batchValue: String(batchSize ?? 100),
    batchOptions: GROUP_BATCH_SIZE_OPTIONS,
    setBatchSize: (size) => onBatchSizeChange?.(size),
    transformRows,
    setTransform: (columnId, transform) => onTransformChange?.(columnId, transform),
    cascadeRows,
    setCascade: (columnId, mode) => onCascadeChange?.(columnId, mode),
  };
}
