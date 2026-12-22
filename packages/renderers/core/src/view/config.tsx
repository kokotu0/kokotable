// 표 화면 설정 — Provider 가 내려준 문구 · 레지스트리 · 교체 부품 · 자리 props 를 합친 값
import { useMemo } from "react";
import {
  DEFAULT_HEADLESS_CONFIG, mergeHeadlessConfig, useKokoHeadlessConfig, useRenderer,
  type KokoHeadlessConfig, type RendererFilters,
} from "kokotable/renderers/core";
import { useParts, type KokoTableComponents } from "./kit";
import { combineSlotProps, useTableSlots, type KokoTableSlotProps, type KokoTableSlotPropsMap } from "./slots";
import type { KokoProviderProps } from "./provider/KokoProvider";
import type { renderAggregateCellContent } from "./grouping/AggregateChip";

/** 문구와 레지스트리, 편집기, 교체 부품, 자리 설정을 합친 결과. */
export interface KokoTableConfig<T = unknown> extends KokoHeadlessConfig, Required<RendererFilters> {
  components: Partial<KokoTableComponents>;
  slotProps: KokoTableSlotProps<T>;
}

/** 중첩할 수 있는 표 설정. */
export type KokoTableConfigInput<T = unknown> = Omit<KokoProviderProps<T>,
  "children" | "classNames" | "styles" | "pivotStyles" | "pivotSlotProps" | "locale">;

/** Provider가 없을 때 사용하는 문구, 등록 항목과 빈 화면 설정. */
export const DEFAULT_KOKO_TABLE_CONFIG: KokoTableConfig = {
  ...DEFAULT_HEADLESS_CONFIG, components: {}, filterInputs: {}, filterKinds: {}, slotProps: {},
};

/** 바깥 설정 위에 앱의 부품과 편집기를 얹는다. */
export function mergeKokoTableConfig<T = unknown>(base: KokoTableConfig<T>, input: KokoTableConfigInput<T>): KokoTableConfig<T> {
  const filterKinds = { ...base.filterKinds };
  for (const [id, display] of Object.entries(input.filterKinds ?? {})) {
    filterKinds[id] = { ...filterKinds[id], ...display };
  }
  return {
    ...mergeHeadlessConfig(base, input),
    components: { ...base.components, ...input.components },
    filterInputs: { ...base.filterInputs, ...input.filterInputs },
    filterKinds,
    slotProps: combineSlotProps(base.slotProps, input.slotProps) ?? {},
  };
}

/** 현재 문맥의 표 설정과 앱에서 바꾼 부품을 함께 읽는다. */
export function useKokoTableConfig<T = unknown>(): KokoTableConfig<T> {
  const base = useKokoHeadlessConfig();
  const parts = useParts();
  const renderer = useRenderer();
  const slots = useTableSlots<T>();
  return useMemo(() => ({
    ...base, components: { ...parts, ...renderer.components },
    filterInputs: renderer.filterInputs, filterKinds: renderer.filterKinds, slotProps: slots ?? {},
  }), [base, parts, renderer, slots]);
}

/** 열에 선언한 편집기와 값 확정 설정. */
export type EditSpecMeta = NonNullable<import("kokotable/engine").ColumnMeta["edit"]>;
/** 필터 방식마다 앱이 지정한 입력기. */
export type KokoFilterInputs = NonNullable<import("kokotable/renderers/core").RendererFilters["filterInputs"]>;
/** 필터 입력에 적용할 모양과 크기. */
export type KokoFilterInputSlotProps = KokoTableSlotPropsMap["filterInput"];
/** 열의 값과 행 문맥을 화면 요소로 바꾼다. */
export type CellRenderer<T = unknown> = (props: import("kokotable/renderers/core").CellContext<T>) => import("react").ReactNode;
/** 집계 칸의 값과 표시할 함수 설정. */
export type AggregateCellContentOptions<T = unknown> = Parameters<typeof renderAggregateCellContent<T>>[0];

