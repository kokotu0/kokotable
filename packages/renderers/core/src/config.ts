import type { CellAlign } from "./cellAlign";
import type { Density } from "./density";
import type { Column, Table } from "@tanstack/react-table";
import type { Registry } from "../../../core/src/registry";
import type { AggregationDef } from "../../../core/src/grouping/aggregate";
import type { ExportFormatterDef } from "../../../core/src/addons/exportData";
import type { CellRendererDef } from "./cells";
import type { KokoTableAppDefaults } from "../../../core/src/options/appDefaults";
import type { TableFeature } from "../../../core/src/options/types";

/** 그룹 행 배치 — `"columns"`(기본)는 컬럼별 셀에 그룹값·집계 칩을, `"inline"` 은 한 셀에 그룹값과 집계를 줄줄이 붙인다. */
export type GroupRowLayout = "columns" | "inline";

/** 그룹 기준 컬럼의 배치 — `"remove"`(기본)는 표에서 빼고(그룹 줄이 값을 보인다), `"reorder"` 는 앞으로 당기고, `false` 는 선언 순서 그대로 둔다. */
export type GroupedColumnMode = "reorder" | "remove" | false;

/**
 * Provider `defaults` 로 정하는 표 전체 기본값 — 밀도·페이지 크기 후보·그룹 행 모양·헤더 고정 같은 것이다.
 * `TableContent`·`Pagination` 의 미지정 prop 이 이 값을 보고, 내장 값은 `DEFAULT_TABLE_DEFAULTS` 다.
 */
export interface KokoTableDefaults {
  /**
   * 표 밀도. 지정하면 각 표의 dense보다 우선한다.
   * @default 없음 (TableContent dense → comfortable)
   */
  density?: Density;
  /**
   * 페이지 크기 선택지.
   * @default [15, 30, 50, 100]
   */
  pageSizeOptions: number[];
  /**
   * 초기 조회 중 그릴 스켈레톤 행 수. 0이면 로딩 문구를 그린다.
   * @default 5
   */
  skeletonRows: number;
  /**
   * 그룹 행 집계를 열별 셀에 놓거나 inline 한 셀에 모은다.
   * @default "columns"
   */
  groupRowLayout: GroupRowLayout;
  /**
   * 그룹 기준 열의 배치. remove·reorder·false를 받는다.
   * @default "remove"
   */
  groupedColumnMode: GroupedColumnMode;
  /**
   * 앱 전체의 기능 설정 — `{ columnMenu: false, columnDrag: false }`. 표의 `features` 가 위에 덮인다.
   * 표 옵션 없이 부품(`TableContent`)만 쓸 때도 열 메뉴 · 열 끌기의 기본을 여기서 읽는다.
   * @default group만 꺼짐
   */
  features?: Partial<Record<TableFeature, boolean>>;
  /** 개별 열에서 group을 생략했을 때의 묶기 허용 여부. 내장값은 false */
  columnDefaults?: { group?: boolean };
  /**
   * 그리드 필터 구역에서 요약 배치 대상인 필터를 한 줄 + 팝오버로 접는다 (기본 true). 컬럼 `filter.layout` 이 우선
   * @default true
   */
  compactFilters: boolean;
  /**
   * 세로 스크롤 중 헤더를 위에 고정한다.
   * @default true
   */
  stickyHeader: boolean;
  /**
   * 재조회 중 표를 흐리게 (기본 false — 진행 막대만).
   * 첫 조회(스켈레톤)에는 걸지 않고 **이미 행이 있는 상태의 재조회**에만 건다.
   */
  /**
   * 재조회 중 표 흐림 — `true` 모든 재조회 · `"request"` 조건이 바뀐 재조회만 (`TableContent dimWhileLoading`)
   * @default false
   */
  dimWhileLoading: boolean | "request";
  /**
   * 폭 조절 스필 — `"right"` 끄는 열의 오른쪽 열만 움직인다 · `"none"`(기본) 브라우저 비례 재분배 (`TableContent columnResizeSpill`)
   * @default "none"
   */
  columnResizeSpill: "right" | "none";
  /**
   * 페이지네이션에 "페이지로 이동" 팝오버를 둔다 (기본 false)
   * @default false
   */
  paginationJumpTo: boolean;
  /**
   * 본문 셀이 내용을 자를지 (기본 `"visible"`). 폭을 바꿀 수 있는 열의 글은 이 값과 무관하게 말줄임한다.
   * `"hidden"` 이면 폭을 좁혀도 진척 막대·긴 칩이 옆 열을 침범하지 않는다.
   * 컬럼 `setSizing({ ellipsis })` 는 이 값과 무관하게 그 컬럼만 말줄임한다.
   * @default "visible"
   */
  cellOverflow: "visible" | "hidden";
  /**
   * 상세 패널 배경 (기본 `"background.default"` — 표보다 한 단 어둡다). 표와 같게 하려면 `"background.paper"`
   * @default "background.default"
   */
  detailPanelBackground: string;
  /**
   * 폭 조절 손잡이를 언제 보일지 (기본 `"hover"` — 지금 동작).
   * `"always"` 면 조절 가능한 열의 오른쪽 가장자리에 늘 1px 구분선이 서서 잡을 자리가 보인다.
   * @default "hover"
   */
  resizeHandleVisibility: "hover" | "always";
  /**
   * 표 스크롤 컨테이너 최대 높이. 각 표의 maxHeight가 우선한다.
   * @default 없음
   */
  maxHeight?: number | string;
  /**
   * 검색 입력 debounce(ms) — 값만 내려준다. 실제 적용은 검색 훅·입력 컴포넌트 몫
   * @default 300
   */
  debounceMs: number;
  /**
   * 표 전체 셀 정렬 기본값 (컬럼 `setAlign` 이 우선). 기본 center
   * @default "center"
   */
  cellAlign: CellAlign;
  /**
   * 페이지네이션 왼쪽 문구 — `"range"`(기본) "1–30 / 1,332건" · `"count"` "1,332건" (`Pagination total` 이 우선)
   * @default "range"
   */
  paginationTotal: "range" | "count";
  /**
   * 페이지 번호 버튼에 그 페이지의 행 범위("31–60") 툴팁 (기본 false, `Pagination pageTooltip` 이 우선)
   * @default false
   */
  paginationPageTooltip: boolean;
  /**
   * 그룹 줄 값 옆 건수 `(n)` (기본 `"always"`, `TableContent groupCount` 가 우선).
   * `"multiple"` 은 한 건짜리 묶음에서 `(1)` 을 뺀다 — 펼치면 바로 그 한 줄이라 건수가 정보가 없다. `"never"` 는 늘 뺀다.
   * @default "always"
   */
  groupCount: GroupCountDisplay;
  /**
   * 그룹 모드에서 묶인 열의 말단 셀 (기본 `"show"`, `TableContent groupedLeafCells` 가 우선).
   * `"hide"` 면 칸은 남기고 값을 그리지 않는다 — 머리 줄이 이미 그 칸에 값을 그렸다. 묶이지 않은 열·그룹이 없을 때는 무관하다.
   * @default "show"
   */
  groupedLeafCells: "show" | "hide";
  /**
   * 내장 필터 입력의 모양·크기. 지정하지 않으면 키트의 기본 모양을 쓴다.
   * 전역 검색처럼 테두리 모양으로 맞추려면 `{ variant: "outlined" }`. 자리 `slotProps.filterInput` 이 주면 그 값이 이긴다.
   * 중첩 Provider 에서는 준 키만 바뀐다(`{ size: "medium" }` 만 주면 바깥의 `variant` 는 남는다).
   * @default { size: "small" }
   */
  filterInput: KokoFilterInputDefaults;
  /**
   * 모든 피벗 표의 기본 설정. 표마다 준 prop 이 우선한다. 중첩 Provider 에서는 준 키만 바뀐다.
   * 열 끌기 · 폭 조절 · 정렬 · 열 메뉴(`features`)와 밀도 · 최대 높이 같은 나머지는 일반 표의 값을 그대로 따른다.
   * @default 없음
   */
  pivot?: KokoPivotDefaults;
}

/** 피벗 표에만 있는 설정의 앱 기본값 — `KokoTableDefaults.pivot`. 키마다 같은 이름의 `PivotTable` prop 이 이긴다. */
export interface KokoPivotDefaults {
  /** 행 단계를 한 열에 들여 쓸지(`"compact"`), 단계마다 열로 나눌지(`"tabular"`). @default "compact" */
  layout?: "compact" | "tabular";
  /** 소계를 그룹의 위 · 아래에 둘지, 숨길지. @default "top" */
  subtotalPosition?: "top" | "bottom" | "off";
  /** 오른쪽 행 합계 열. @default true */
  showRowTotal?: boolean;
  /** 아래 열 합계 줄. @default true */
  showColumnTotal?: boolean;
  /** 합계 열과 합계 줄을 스크롤해도 보이게 붙인다. @default false */
  stickyTotals?: boolean;
  /** 시작할 때 접을 행. @default "none" */
  defaultCollapsed?: "none" | "all" | number;
  /** 값 칸과 값 열 헤더의 정렬. @default "right" */
  cellAlign?: CellAlign;
  /** 값이 클수록 칸을 진하게 칠한다. @default false */
  heatmap?: boolean;
  /** 합계 칸에 길이 막대를 그린다. @default false */
  totalBars?: boolean;
  /** 열 메뉴에 집계 조건 항목을 둔다. @default true */
  criteria?: boolean;
  /** 처음 그리고 「더 보기」로 이어 그릴 행 수. 계산과 합계, 내보내기는 늘 전체다. `VirtualPivotTable` 은 보이는 줄만 그려 쓰지 않는다. @default 200 */
  rowBatchSize?: number;
}

/**
 * 표마다 준 값 위에 앱의 피벗 기본값을 깐다.
 * @param props - `PivotTable` 에 준 설정.
 * @param defaults - Provider 의 표 기본값.
 */
export function resolvePivotProps<P extends KokoPivotDefaults & { showTotal?: boolean }>(props: P, defaults: KokoTableDefaults): P & Required<KokoPivotDefaults> {
  const app = defaults.pivot ?? {};
  return {
    ...props,
    layout: props.layout ?? app.layout ?? "compact",
    subtotalPosition: props.subtotalPosition ?? app.subtotalPosition ?? "top",
    showRowTotal: props.showRowTotal ?? props.showTotal ?? app.showRowTotal ?? true,
    showColumnTotal: props.showColumnTotal ?? props.showTotal ?? app.showColumnTotal ?? true,
    stickyTotals: props.stickyTotals ?? app.stickyTotals ?? false,
    defaultCollapsed: props.defaultCollapsed ?? app.defaultCollapsed ?? "none",
    cellAlign: props.cellAlign ?? app.cellAlign ?? "right",
    heatmap: props.heatmap ?? app.heatmap ?? false,
    totalBars: props.totalBars ?? app.totalBars ?? false,
    criteria: props.criteria ?? app.criteria ?? true,
    rowBatchSize: props.rowBatchSize ?? app.rowBatchSize ?? 200,
  };
}

/**
 * `<KokoProvider defaults>` 가 받는 값 — 모양 기본값(밀도 · 쪽 크기 후보 …)과 표 기본값(`features` · `columnDefaults` · `apply` · `pageSize` ·
 * `debounceMs` · `groupBatchSize` · `rowId` · `remember` · `columnResizeMode` · `editActivate` · `dateCloseOnSelect` · `locale`).
 * 표 기본값은 코어 컨텍스트로도 내려가 `useKokoTable` 이 읽는다.
 */
export type KokoProviderDefaults = Partial<KokoTableDefaults> & KokoTableAppDefaults;

/** 내장 필터 입력의 모양·크기 기본값 — `KokoTableDefaults.filterInput` */
export interface KokoFilterInputDefaults {
  /** 내장 필터 입력의 MUI 모양.
   * @default 키트 기본 모양
   */
  variant?: "standard" | "outlined" | "filled";
  /** 내장 필터 입력의 MUI 크기.
   * @default "small"
   */
  size?: "small" | "medium";
}

/** 그룹 줄 건수 `(n)` 표시 — `KokoTableDefaults.groupCount` · `TableContent groupCount` */
export type GroupCountDisplay = "always" | "multiple" | "never";

/** 내장 표 기본값 — Provider `defaults` 로 준 키만 이 값 위에 덮인다. */
export const DEFAULT_TABLE_DEFAULTS: KokoTableDefaults = {
  pageSizeOptions: [15, 30, 50, 100],
  skeletonRows: 5,
  groupRowLayout: "columns",
  groupedColumnMode: "remove",
  compactFilters: true,
  stickyHeader: true,
  dimWhileLoading: false,
  columnResizeSpill: "none",
  paginationJumpTo: false,
  cellOverflow: "visible",
  detailPanelBackground: "background.default",
  resizeHandleVisibility: "hover",
  debounceMs: 300,
  cellAlign: "center",
  paginationTotal: "range",
  paginationPageTooltip: false,
  groupCount: "always",
  groupedLeafCells: "show",
  filterInput: { size: "small" },
};

/** 바깥 기본값 위에 준 키만 덮는다 — `filterInput` 은 키마다 합친다
 * @param base - 바깥 기본값.
 * @param input - 덮을 키.
 */
export function mergeDefaults(base: KokoTableDefaults, input: KokoProviderDefaults | undefined): KokoTableDefaults {
  if (!input) return base;
  const merged = { ...base, ...input };
  // `filterInput: undefined` 를 넘겨도 바깥 값이 사라지지 않게 늘 키마다 합친다
  merged.filterInput = { ...base.filterInput, ...input.filterInput };
  if (base.pivot || input.pivot) merged.pivot = { ...base.pivot, ...input.pivot };
  if (base.features || input.features) merged.features = { ...base.features, ...input.features };
  if (base.columnDefaults || input.columnDefaults) merged.columnDefaults = { ...base.columnDefaults, ...input.columnDefaults };
  return merged;
}

/** 셀 렌더러 · 집계 · export 포맷터 레지스트리 — 항목 타입은 각 담당 파일이 채운다 */
export interface KokoTableRegistries {
  /** 셀 렌더러 레지스트리. */
  cells: Registry<CellRendererDef>;
  /** 집계 함수 레지스트리. */
  aggregations: Registry<AggregationDef>;
  /** 내보내기 포맷터 레지스트리. */
  exportFormatters: Registry<ExportFormatterDef>;
}

/** 컬럼 메뉴 "필터 열기" — 있을 때만 항목이 보인다 */
export type OpenFilterHandler = (column: Column<any, unknown>, table: Table<any>) => void;

/**
 * `props ?? defaults` — `TableContent`/`Pagination` 가 미지정 prop 을 Provider 기본값으로 채울 때 쓴다.
 * 명시한 prop(undefined 가 아닌 것)은 그대로다.
 *
 * @param props - 부품에 전달할 속성.
 */
export function resolveTableProps<P extends {
  density?: Density;
  skeletonRows?: number;
  groupRowLayout?: GroupRowLayout;
  groupedColumnMode?: GroupedColumnMode;
  enableColumnMenu?: boolean;
  enableColumnDrag?: boolean;
  stickyHeader?: boolean;
  dimWhileLoading?: boolean | "request";
  columnResizeSpill?: "right" | "none";
  cellOverflow?: "visible" | "hidden";
  detailPanelBackground?: string;
  resizeHandleVisibility?: "hover" | "always";
  maxHeight?: number | string;
  cellAlign?: CellAlign;
  groupCount?: GroupCountDisplay;
  groupedLeafCells?: "show" | "hide";
}>(props: P, defaults: KokoTableDefaults): P {
  return {
    ...props,
    density: props.density ?? defaults.density,
    skeletonRows: props.skeletonRows ?? defaults.skeletonRows,
    groupRowLayout: props.groupRowLayout ?? defaults.groupRowLayout,
    groupedColumnMode: props.groupedColumnMode ?? defaults.groupedColumnMode,
    enableColumnMenu: props.enableColumnMenu ?? defaults.features?.columnMenu ?? true,
    enableColumnDrag: props.enableColumnDrag ?? defaults.features?.columnDrag ?? true,
    stickyHeader: props.stickyHeader ?? defaults.stickyHeader,
    dimWhileLoading: props.dimWhileLoading ?? defaults.dimWhileLoading,
    columnResizeSpill: props.columnResizeSpill ?? defaults.columnResizeSpill,
    cellOverflow: props.cellOverflow ?? defaults.cellOverflow,
    detailPanelBackground: props.detailPanelBackground ?? defaults.detailPanelBackground,
    resizeHandleVisibility: props.resizeHandleVisibility ?? defaults.resizeHandleVisibility,
    maxHeight: props.maxHeight ?? defaults.maxHeight,
    cellAlign: props.cellAlign ?? defaults.cellAlign,
    groupCount: props.groupCount ?? defaults.groupCount,
    groupedLeafCells: props.groupedLeafCells ?? defaults.groupedLeafCells,
  };
}
