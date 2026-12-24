'use client';
import { createContext, useContext, useMemo, type ReactNode } from "react";
import { aggregations as defaultAggregations } from "../../../core/src/grouping/aggregate";
import { AggregationRegistryContext } from "../../../core/src/grouping/aggregationRegistry";
import type { BucketLabel } from "../../../core/src/grouping/transforms";
import { createRegistry, isRegistry, type Registry } from "../../../core/src/registry";
import type { AggregationDef } from "../../../core/src/grouping/aggregate";
import type { ExportFormatterDef } from "../../../core/src/addons/exportData";
import type { CellRendererDef } from "./cells";
import {
  DEFAULT_TABLE_DEFAULTS, mergeDefaults,
  type KokoProviderDefaults, type KokoTableDefaults, type KokoTableRegistries, type OpenFilterHandler,
} from "./config";
import { KokoAppContext, type KokoAppContextValue, type KokoTableAppDefaults } from "../../../core/src/options/appDefaults";
import { DEFAULT_LABELS, mergeLabels, type KokoTableLabelsInput, type ResolvedTableLabels } from "./labels";
import { headlessColumnMenuRegistry, type ColumnMenuItemDef, type ColumnMenuPatch } from "./menus/columnMenu";
import { headlessRowMenuRegistry, type RowMenuItemDef, type RowMenuPatch } from "./menus/rowMenu";
import type { HeaderDef } from "./columns/headerTypes";
import { useStableProps } from "./stableProps";

/** 해석된 메뉴 레지스트리 — 열 머리 메뉴와 행 우클릭 메뉴의 항목을 여기서 꺼낸다. */
export interface KokoHeadlessMenus {
  /** 열 메뉴 항목 레지스트리. */
  column: Registry<ColumnMenuItemDef<any>>;
  /** 행·그룹 행 메뉴 항목 레지스트리. */
  row: Registry<RowMenuItemDef<any>>;
}

/** Provider `menus` 입력 — 기본 컬럼·행 메뉴에 얹을 패치(add · remove · replace · order)다. */
export interface KokoHeadlessMenusInput {
  /** 기본 열 메뉴에 적용할 패치. */
  column?: ColumnMenuPatch<any>;
  /** 기본 행 메뉴에 적용할 패치. */
  row?: RowMenuPatch<any>;
}

/**
 * 화면 키트가 함께 읽는 설정 — 문구 · 기본값 · 레지스트리.
 * 그리는 부품(`components`)이나 자리 스타일(`slotProps`)처럼 키트마다 다른 것은 여기 두지 않는다.
 */
export interface KokoHeadlessConfig {
  /** 표시 문구 묶음(한국어 기본, `EN_LABELS` 로 영어). */
  labels: ResolvedTableLabels;
  /** 표 전체 기본값 — 쪽 크기 후보 · 검색 debounce · 열 끌기 같은 것. */
  defaults: KokoTableDefaults;
  /** 셀 렌더러 · 집계 · 내보내기 포맷터 레지스트리. */
  registries: KokoTableRegistries;
  /** 열 메뉴의 "필터 열기" 동작 — 있을 때만 그 항목이 보인다. */
  onOpenFilter?: OpenFilterHandler;
  /** 열 · 행 메뉴 레지스트리 — 기본은 아이콘 없는 내장 세트, `KokoProvider` 는 아이콘을 붙인 세트를 내린다. */
  menus: KokoHeadlessMenus;
  /** 헤더 정의 — 안쪽 Provider 것이 앞에 온다(`when` 이 참인 첫 정의가 이긴다). */
  headers: Array<HeaderDef<any>>;
}

/** Provider 가 없을 때의 설정 — 한국어 문구 · 내장 기본값 · 빈 레지스트리. */
export const DEFAULT_HEADLESS_CONFIG: KokoHeadlessConfig = {
  labels: mergeLabels(DEFAULT_LABELS),
  defaults: DEFAULT_TABLE_DEFAULTS,
  registries: {
    cells: createRegistry<CellRendererDef>(),
    aggregations: createRegistry<AggregationDef>(),
    exportFormatters: createRegistry<ExportFormatterDef>(),
  },
  menus: { column: headlessColumnMenuRegistry, row: headlessRowMenuRegistry },
  headers: [],
};

/**
 * 화면 계약의 설정 문맥. MUI 의 `KokoProvider` 도 자기 설정을 여기에 그대로 내려,
 * MUI 부품 안의 훅과 shadcn 부품 안의 훅이 같은 문구 · 기본값을 본다.
 * @internal 렌더러 패키지가 다리를 놓을 때만 쓴다 — 앱은 `KokoHeadlessProvider` 를 쓴다.
 */
export const KokoHeadlessContext = createContext<KokoHeadlessConfig>(DEFAULT_HEADLESS_CONFIG);

/** `KokoHeadlessProvider` 가 받는 것 — 준 것만 바깥 설정 위에 덮인다. */
export interface KokoHeadlessProviderProps {
  /** 표시 문구 — 준 키만 바뀐다(`EN_LABELS` 를 주면 영어). */
  labels?: KokoTableLabelsInput;
  /**
   * 앱 기본값 — 준 키만 바뀐다. 모양(밀도 · 쪽 크기 후보 …)과 표 기본값(`features` · `apply` · `pageSize` · `debounceMs` ·
   * `groupBatchSize` · `rowId` · `remember` …)을 함께 받는다. 표 기본값은 `useKokoTable` 도 읽는다.
   */
  defaults?: KokoProviderDefaults;
  /** JSON 꼴 `<KokoTable options={{ endpoint: "/api/…", columns }}>` 가 부르는 `fetch` — 헤더 · 인증을 앱에서 한 번 정한다. 없으면 바깥 Provider, 그것도 없으면 전역 `fetch` */
  fetch?: typeof fetch;
  /** 셀 렌더러 정의 배열(바깥 위에 더함) 또는 레지스트리(통째로 바꿈). */
  cellRenderers?: CellRendererDef[] | Registry<CellRendererDef>;
  /** 집계 정의 배열(바깥 위에 더함) 또는 레지스트리(통째로 바꿈). */
  aggregations?: AggregationDef[] | Registry<AggregationDef>;
  /** 내보내기 포맷터 정의 배열(바깥 위에 더함) 또는 레지스트리(통째로 바꿈). */
  exportFormatters?: ExportFormatterDef[] | Registry<ExportFormatterDef>;
  /** 열 메뉴 "필터 열기" 동작. */
  onOpenFilter?: OpenFilterHandler;
  /** 열 · 행 메뉴 패치 — 바깥 레지스트리 위에 쌓인다. */
  menus?: KokoHeadlessMenusInput;
  /** 헤더 정의 — 바깥 정의보다 앞에 놓인다. */
  headers?: Array<HeaderDef<any>>;
  /** 이 구역 안에 그릴 것. */
  children?: ReactNode;
}

function mergeRegistry<Def extends { id: string }>(
  base: Registry<Def>, input: Def[] | Registry<Def> | undefined,
): Registry<Def> {
  if (!input) return base;
  if (isRegistry<Def>(input)) return input;
  return base.with({ add: input });
}

/**
 * 바깥 설정 위에 입력을 덮는다 — 문구는 키마다, 기본값은 준 키만, 레지스트리는 배열이면 더하고 레지스트리면 바꾼다.
 * @param base - 바깥 설정.
 * @param input - 덮을 입력.
 */
export function mergeHeadlessConfig(
  base: KokoHeadlessConfig, input: Omit<KokoHeadlessProviderProps, "children">,
): KokoHeadlessConfig {
  return {
    labels: mergeLabels(base.labels, input.labels),
    defaults: mergeDefaults(base.defaults, input.defaults),
    registries: {
      cells: mergeRegistry(base.registries.cells, input.cellRenderers),
      aggregations: mergeRegistry(base.registries.aggregations, input.aggregations),
      exportFormatters: mergeRegistry(base.registries.exportFormatters, input.exportFormatters),
    },
    onOpenFilter: input.onOpenFilter ?? base.onOpenFilter,
    menus: {
      column: input.menus?.column ? base.menus.column.with(input.menus.column) : base.menus.column,
      row: input.menus?.row ? base.menus.row.with(input.menus.row) : base.menus.row,
    },
    headers: input.headers ? [...input.headers, ...base.headers] : base.headers,
  };
}

/**
 * 화면 계약의 Provider — MUI 가 아닌 화면 키트(shadcn …)가 문구 · 기본값 · 레지스트리를 정할 때 쓴다.
 * 중첩하면 안쪽이 바깥 위에 덮인다. MUI 화면은 `KokoProvider` 가 이 일을 함께 한다.
 *
 * @param props - 덮을 설정과 그 안에 그릴 것.
 */
export function KokoHeadlessProvider({ children, fetch: fetchImpl, ...input }: KokoHeadlessProviderProps) {
  const parent = useContext(KokoHeadlessContext);
  const parentApp = useContext(KokoAppContext);
  const { labels, defaults, cellRenderers, aggregations, exportFormatters, onOpenFilter, menus, headers } = useStableProps(input);
  const value = useMemo(
    () => mergeHeadlessConfig(parent, {
      labels, defaults, cellRenderers, aggregations, exportFormatters, onOpenFilter, menus, headers,
    }),
    [parent, labels, defaults, cellRenderers, aggregations, exportFormatters, onOpenFilter, menus, headers],
  );
  const bucketLabel = useBucketLabel(value.labels.ui);
  const app = useMemo(() => {
    const next = mergeAppContext(parentApp, defaults, fetchImpl);
    return labels ? { ...next, bucketLabel } : next;
  }, [parentApp, defaults, fetchImpl, !labels, bucketLabel]);
  const aggregationRegistry = useProviderAggregations(value.registries.aggregations);
  return (
    <KokoAppContext.Provider value={app}>
      <KokoHeadlessContext.Provider value={value}>
        <AggregationRegistryContext.Provider value={aggregationRegistry}>{children}</AggregationRegistryContext.Provider>
      </KokoHeadlessContext.Provider>
    </KokoAppContext.Provider>
  );
}

/** 표 쪽 기본값의 이름 — 코어 컨텍스트에는 이것만 싣는다(모양 값은 화면 키트가 따로 읽는다) */
const APP_DEFAULT_KEYS = [
  "features", "columnDefaults", "apply", "pageSize", "debounceMs", "groupBatchSize", "rowId", "remember",
  "columnResizeMode", "editActivate", "dateCloseOnSelect", "locale",
] as const satisfies ReadonlyArray<keyof KokoTableAppDefaults>;

/**
 * 바깥 앱 컨텍스트 위에 이 Provider 의 표 기본값 · `fetch` 를 얹는다 — 준 키만, `features` 와 `columnDefaults` 는 키마다.
 * 아무것도 주지 않으면 바깥 값을 그대로(참조 그대로) 돌려준다.
 * @param parent - 바깥 Provider 의 값.
 * @param defaults - 이 Provider 의 `defaults`.
 * @param fetchImpl - 이 Provider 의 `fetch`.
 */
export function mergeAppContext(
  parent: KokoAppContextValue | null, defaults: KokoProviderDefaults | undefined, fetchImpl: typeof fetch | undefined,
): KokoAppContextValue | null {
  const own: KokoTableAppDefaults = {};
  for (const key of APP_DEFAULT_KEYS) {
    if (defaults?.[key] !== undefined) (own as Record<string, unknown>)[key] = defaults[key];
  }
  if (!Object.keys(own).length && !fetchImpl) return parent;
  const base = parent?.defaults;
  const merged: KokoTableAppDefaults = { ...base, ...own };
  if (base?.features && own.features) merged.features = { ...base.features, ...own.features };
  if (base?.columnDefaults && own.columnDefaults) merged.columnDefaults = { ...base.columnDefaults, ...own.columnDefaults };
  const next: KokoAppContextValue = { defaults: merged };
  const resolvedFetch = fetchImpl ?? parent?.fetch;
  if (resolvedFetch) next.fetch = resolvedFetch;
  if (parent?.bucketLabel) next.bucketLabel = parent.bucketLabel;
  return next;
}

/**
 * Provider 집계를 내장 집계 위에 얹는다 — 코어 훅(`useClientTable`)의 그룹 행 계산과 집계 칩이 같은 목록을 보게.
 * @param overlay - Provider 가 더한 집계 레지스트리.
 */
export function useProviderAggregations(overlay: Registry<AggregationDef>): Registry<AggregationDef> {
  return useMemo(() => {
    const entries = overlay.list();
    return entries.length === 0 ? defaultAggregations : defaultAggregations.with({ add: entries });
  }, [overlay]);
}

/** 가장 가까운 Provider(`KokoHeadlessProvider` 또는 MUI `KokoProvider`)의 설정. 없으면 기본값. */
export function useKokoHeadlessConfig(): KokoHeadlessConfig {
  return useContext(KokoHeadlessContext);
}

/** 지금 문구 묶음 — 연산자 · UI · 집계 이름. Provider 가 없으면 한국어 기본. */
export function useTableLabels(): ResolvedTableLabels {
  return useContext(KokoHeadlessContext).labels;
}

/**
 * 화면 문구로 짓는 구간 이름 — 빈 값은 `emptyOption`, 빈 피벗 축은 `pivotAll`, 나머지는 `bucketLabel` 문구.
 * 문구 묶음을 렌더마다 새로 만드는 앱에서도 세 문구가 그대로면 같은 함수를 준다(피벗을 다시 세지 않게).
 */
export function useBucketLabel({ bucketLabel, emptyOption, pivotAll }: ResolvedTableLabels["ui"]): BucketLabel {
  return useMemo(() => (value, transform, short) =>
    transform === "all" ? pivotAll : value == null ? emptyOption : bucketLabel(value, transform, short), [bucketLabel, emptyOption, pivotAll]);
}

/** 지금 표 기본값 — Provider `defaults` 를 내장 값 위에 덮은 것. */
export function useTableDefaults(): KokoTableDefaults {
  return useContext(KokoHeadlessContext).defaults;
}
