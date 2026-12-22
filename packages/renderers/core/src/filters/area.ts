'use client';
import type { RowData } from "@tanstack/react-table";
import type { FilterField } from "../../../../core/src/columnFilters/filter";
import type { AnyFilterSource } from "../../../../core/src/types/table";
import { toFilterSource } from "../../../../core/src/adapters/sources";
import { bundleOf } from "../../../../core/src/options/instance";
import type { KokoTableInstance } from "../../../../core/src/options/types";
import { resolveSurroundDensity, type Density } from "../density";
import { useTableDefaults } from "../provider";
import { slotClass } from "../slots";
import { isCompactFilter } from "./compact";
import { isDateRangeField } from "./date";

/** 필터 격자 한 줄에 놓을 칸 수 — 12분할 격자에 나누어떨어지는 값만 받는다. */
export type GridColCount = 1 | 2 | 3 | 4 | 6 | 12;

/** 필터 구역 너비별 필터 칸 수 — 창이 아니라 필터가 놓인 자리의 너비로 고른다(sm 640 · md 768 · lg 1024 · xl 1280px). 기본은 xs 1 · sm 2 · md 3 · lg 4 · xl 6 이다. */
export interface GridColsConfig {
  /** xs 너비에서 한 줄에 놓을 필터 수. */
  xs: GridColCount;
  /** sm 너비에서 한 줄에 놓을 필터 수. */
  sm: GridColCount;
  /** md 너비에서 한 줄에 놓을 필터 수. */
  md: GridColCount;
  /** lg 너비에서 한 줄에 놓을 필터 수. */
  lg: GridColCount;
  /** xl 너비에서 한 줄에 놓을 필터 수. */
  xl: GridColCount;
}

/** 필터 구역 너비별 12분할 칸 폭 — `resolveFilterGridSize` 의 결과. 렌더러가 `Record<string, number>` 로 넘길 수 있게 type 으로 둔다 */
export type FilterGridSize = {
  /** xs 너비의 칸 폭(12분할). */
  xs: number;
  /** sm 너비의 칸 폭. */
  sm: number;
  /** md 너비의 칸 폭. */
  md: number;
  /** lg 너비의 칸 폭. */
  lg: number;
  /** xl 너비의 칸 폭. */
  xl: number;
};

/** 반응형 열 수 → 12분할 격자의 칸 폭. 식 열 섹션 등과 공유한다
 * @param gridCols - 한 줄의 필터 수 또는 필터 구역 너비별 필터 수.
 */
export function resolveFilterGridSize(gridCols?: Partial<GridColsConfig> | GridColCount): FilterGridSize {
  let merged: GridColsConfig = { xs: 1, sm: 2, md: 3, lg: 4, xl: 6 };
  if (typeof gridCols === "number") {
    merged = { xs: gridCols, sm: gridCols, md: gridCols, lg: gridCols, xl: gridCols };
  } else if (gridCols) {
    merged = { ...merged, ...gridCols };
  }
  const size = (cols: number) => Math.floor(12 / cols);
  return { xs: size(merged.xs), sm: size(merged.sm), md: size(merged.md), lg: size(merged.lg), xl: size(merged.xl) };
}

/** `useFilterArea` 가 받는 것. */
export interface UseFilterAreaOptions<T extends RowData> {
  /** `useKokoTable` 이 준 표. */
  table?: KokoTableInstance<T>;
  /** @internal 필터 소스(TanStack 표 · 검색 상태) — 키트가 이미 꺼낸 것을 넘긴다. `table` 과 둘 중 하나 */
  source?: AnyFilterSource<T>;
  /** `column` = 세로 일렬(사이드 패널 · 모달), `grid` = 반응형 다열(상단 필터). 기본 `column`. */
  direction?: "column" | "grid";
  /** grid 배치에서 필터 구역 너비별 필터 열 수. 숫자 하나면 모든 너비에서 같다. */
  gridCols?: Partial<GridColsConfig> | GridColCount;
  /** 필터 칸 사이 간격을 정하는 밀도 — 없으면 Provider `defaults.density`. */
  density?: Density;
}

/** `useFilterArea` 의 결과 — 그릴 필드와 배치 값. */
export interface UseFilterAreaReturn {
  /** 그릴 필터 필드 — 숨긴 필터는 이미 빠져 있다. */
  fields: FilterField[];
  /** 배치. */
  direction: "column" | "grid";
  /** grid 배치의 칸 폭(12분할) — column 배치면 undefined. */
  gridSize: FilterGridSize | undefined;
  /** 이 필드의 칸 폭 — 날짜 범위(시작 ~ 끝 + 달력)는 한 칸에 들지 않아 두 칸(12 를 넘지 않게). column 배치면 undefined. */
  gridSizeOf: (field: FilterField) => FilterGridSize | undefined;
  /** 필터 칸 사이 간격(테마 간격 단위). */
  gap: number;
  /** 요약 배치(`useCompactFilter`)를 쓸 수 있는가 — grid 배치 + Provider `defaults.compactFilters`. */
  compactEnabled: boolean;
  /** 이 필드를 요약 한 줄 + 팝오버로 접을지. */
  isCompact: (field: FilterField) => boolean;
  /** 바깥 틀 자리 class (`koko-filter`). */
  className: string;
  /** 이름표 자리 class (`koko-filter-label`). */
  labelClassName: string;
}

/**
 * 필터 구역의 배치 — 그릴 필드, 격자 칸 폭, 간격, 요약 배치 여부.
 * `getFilterFields()` 만 요구하므로 표 인스턴스 없이 검색 상태만으로도 그린다(카드 · 차트 화면).
 *
 * @param options - 필터 소스와 배치.
 */
export function useFilterArea<T extends RowData>({
  table, source: sourceProp, direction = "column", gridCols, density,
}: UseFilterAreaOptions<T>): UseFilterAreaReturn {
  const source: AnyFilterSource<T> = sourceProp ?? bundleOf(table!).search;
  const defaults = useTableDefaults();
  const gap = resolveSurroundDensity(density ?? defaults.density).filterGap;
  const fields = toFilterSource(source).getFilterFields();
  // 그리드에서는 조건 줄이 쌓이는 필터를 요약 한 줄 + 팝오버로 — 세로 일렬은 컬럼이 `layout: "compact"` 를 명시할 때만 접는다
  const compactEnabled = direction === "grid" && defaults.compactFilters;
  const gridSize = direction === "grid" ? resolveFilterGridSize(gridCols) : undefined;
  const wideSize = gridSize && (Object.fromEntries(Object.entries(gridSize).map(([k, v]) => [k, Math.min(12, v * 2)])) as FilterGridSize);
  return {
    fields,
    direction,
    gridSize,
    gridSizeOf: (field) => (isDateRangeField(field) ? wideSize : gridSize),
    gap,
    compactEnabled,
    isCompact: (field) => isCompactFilter(field, compactEnabled),
    className: slotClass("filter"),
    labelClassName: slotClass("filterLabel"),
  };
}
