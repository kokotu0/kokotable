'use client';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Row, RowData, Table } from "@tanstack/react-table";
import {
  resolveRowActions, resolveRowSelect,
  type TableBundle, type TableColumnsTransform, type TableDefinition, type TableFeatures, type TableRowAction,
  type TableRowDefinition, type TableRowSelect,
} from "../../../../core/src/definition/types";
import type { TableMore } from "../../../../core/src/pagination/infinite";
import type { TableColumnDefs } from "../../../../core/src/types/column";
import type { ExpandState, FlatItem, GroupPath, GroupTreeNode } from "../../../../core/src/grouping/grouping";
import type { ContentSource, PaginationSource, SortSource } from "../../../../core/src/types/sources";
import { rowContextOf } from "../../../../core/src/rows/rowId";
import { contentSource, paginationSource, sortSource } from "../../../../core/src/adapters/sources";
import { deriveAggregation, type AggregationSpec } from "../../../../core/src/grouping/aggregate";
import { useAppDefaults as useAppTableDefaults } from "../../../../core/src/options/appDefaults";
import { useTableDefaults, useTableLabels } from "../provider";
import { formatLocaleNumber } from "../../../../core/src/defaults";
import { slotClass } from "../slots";
import { resolveSurroundDensity, type Density, type SurroundDensitySpec } from "../density";
import type { CellAlign } from "../cellAlign";
import type { GroupedColumnMode } from "../config";
import type { ColumnResizeSpill } from "../resizeSpill";
import { ALL_TABLE_MEMORY_FIELDS, useTableMemory } from "../tableMemory";
import { countActiveConditions } from "../searchSummary";
import { aggregatableColumns } from "../grouping/aggregation";
import { useVirtualColumns, type UseVirtualColumnsReturn } from "../formulaColumns/useVirtualColumns";
import { virtualColumnDefs, virtualColumnFields } from "../formulaColumns/virtualColumnDefs";
import type { VirtualColumnField } from "../formulaColumns/expression";
import { editingOf, rowButtonsOf, type EditingOptions } from "../body/useTableEditing";
import { bundleOf } from "../../../../core/src/options/instance";
import type { KokoTableInstance } from "../../../../core/src/options/types";

/** 번들러가 `process.env.NODE_ENV` 를 치환한다 — 치환되지 않은 브라우저에서는 참조가 throw 하므로 아래에서 감싼다 */
declare const process: { env: Record<string, string | undefined> };

function isDevelopment(): boolean {
  try {
    return process.env.NODE_ENV !== "production";
  } catch {
    return false;
  }
}

/** 쪽을 끈 표가 일부만 받았다는 경고도 표마다 한 번 */
const partialRowsWarned = new Set<string>();

// ── 표시 전용 열 옵션 ──

/**
 * 정의의 `row` 가 정하는 표시 전용 열(번호 · 선택 · 펼침 · 작업)의 옵션 — 렌더러의 `withDisplayColumns` 가 받는 꼴.
 */
export interface DisplayColumnOptions<T extends RowData> {
  /** 행 번호 열. */
  rowNumber?: boolean | { header?: ReactNode; size?: number; id?: string };
  /** 행 선택 열. */
  selection?: boolean | { selectAll?: boolean; size?: number; id?: string };
  /** 행 펼침 열. */
  expand?: boolean | { expandAll?: boolean; size?: number; iconSize?: number; id?: string };
  /** 행 작업 열 — 작업 목록 또는 그리기. */
  rowActions?: {
    actions?: ReadonlyArray<TableRowAction<T>>;
    render?: (row: Row<T>, table: Table<T>) => ReactNode;
    position?: "first" | "last";
    header?: ReactNode;
    size?: number;
    id?: string;
    /** 행 끝 글자 단추(편집 '수정' · '삭제' · '저장' · '취소')를 작업 앞에 놓는다 — 표 옵션 `edit` 가 정한다. */
    editButtons?: boolean;
  };
}

/**
 * 행 칸의 **원시 값만** 추린 키 — 정의 객체가 인라인이어도 컬럼 등록이 렌더마다 반복되지 않게.
 * @param row - 정의의 `row`.
 */
export function displayColumnsKey<T extends RowData>(row: TableRowDefinition<T> | undefined): string {
  const r = row ?? {};
  const headerKey = (header: unknown) => (typeof header === "string" ? header : !!header);
  const numbers = typeof r.numbers === "object"
    ? { id: r.numbers.id, size: r.numbers.size, header: headerKey(r.numbers.header) }
    : !!r.numbers;
  const select = typeof r.select === "object"
    ? { selectAll: r.select.selectAll, multi: r.select.multi, size: r.select.size, id: r.select.id }
    : !!r.select;
  const detail = r.detail
    ? { expandAll: r.detail.expandAll, size: r.detail.size, iconSize: r.detail.iconSize, id: r.detail.id }
    : false;
  const resolved = resolveRowActions(r.actions);
  const actions = resolved
    ? {
        ...resolved.column,
        header: headerKey(resolved.column.header),
        items: resolved.items?.map((item) => [item.id, item.label, !!item.danger, !!item.icon]),
        render: !!resolved.render,
      }
    : false;
  return JSON.stringify({ numbers, select, detail, actions });
}

/**
 * 정의의 `row` → 표시 전용 열 옵션. `latest` 를 주면 작업의 `onClick` · `show` · 그리기는 부를 때의 최신 정의를 읽는다
 * (컬럼 등록은 행 칸의 원시 값이 바뀔 때만 다시 하므로, 인라인 함수가 낡지 않게).
 * @param row - 정의의 `row`.
 * @param latest - 부를 때의 최신 `row` 를 돌려준다.
 */
export function displayColumnOptionsFrom<T extends RowData>(
  row: TableRowDefinition<T> | undefined,
  latest: () => TableRowDefinition<T> | undefined = () => row,
  editButtons = false,
): DisplayColumnOptions<T> {
  const options: DisplayColumnOptions<T> = {};
  if (!row) return editButtons ? { rowActions: { editButtons, size: EDIT_BUTTONS_SIZE } } : options;
  if (row.numbers) options.rowNumber = typeof row.numbers === "object" ? row.numbers : true;
  if (row.select) {
    const { selectAll, size, id } = row.select === true ? {} : row.select;
    options.selection = { selectAll, size, id };
  }
  if (row.detail) {
    const { expandAll, size, iconSize, id } = row.detail;
    options.expand = { expandAll, size, iconSize, id };
  }
  const resolved = resolveRowActions(row.actions);
  if (resolved?.items) {
    const current = (action: TableRowAction<T>) =>
      resolveRowActions(latest()?.actions)?.items?.find((item) => item.id === action.id) ?? action;
    options.rowActions = {
      ...resolved.column,
      actions: resolved.items.map((action) => ({
        ...action,
        onClick: (data, ctx) => current(action).onClick(data, ctx),
        show: (data, ctx) => current(action).show?.(data, ctx) ?? true,
      })),
    };
  } else if (resolved?.render) {
    const fallback = resolved.render;
    options.rowActions = {
      ...resolved.column,
      render: (tanRow) => (resolveRowActions(latest()?.actions)?.render ?? fallback)(tanRow.original, rowContextOf(tanRow)),
    };
  }
  if (editButtons) {
    options.rowActions = options.rowActions
      ? { ...options.rowActions, editButtons, size: (options.rowActions.size ?? 96) + EDIT_BUTTONS_SIZE }
      : { editButtons, size: EDIT_BUTTONS_SIZE };
  }
  return options;
}

/** 행 끝 글자 단추 둘('수정' · '삭제', 편집 중 '저장' · '취소')이 들어가는 폭 — MUI 단추는 글자가 짧아도 64px이라 단추 둘 · 사이 4 · 칸 여백 32를 더한 값보다 넓게 둔다 */
const EDIT_BUTTONS_SIZE = 168;

// ── 화면 ──

/** 표 본문에 잇는 것 — 번들 · 정의에서 파생한 본문 props (렌더러의 `TableContent` 가 받는 이름 그대로). */
export interface TableScreenContentWiring<T extends RowData> {
  /** 행 · 상태 출처. */
  content: ContentSource<T>;
  /** 정렬 출처. */
  sort: SortSource;
  /** 그룹이 걸렸을 때의 펼친 목록. */
  groupItems?: Array<FlatItem<T>>;
  /** 그룹 줄 펼치기 · 접기. */
  onToggleGroup?: (node: GroupTreeNode<T>) => void;
  /** 그룹 줄이 펼쳐졌나. */
  isGroupExpanded?: (node: GroupTreeNode<T>) => boolean;
  /** 그룹 줄 메뉴 "N단계까지 펼치기" — 그 노드 아래만. */
  onExpandGroupToDepth?: (depth: number, node: GroupTreeNode<T>) => void;
  /** 그룹 더 불러오기. */
  onLoadMore?: (path: GroupPath) => void;
  /** 그룹 다시 불러오기. */
  onRetryGroup?: (path: GroupPath) => void;
  /** 상세 패널 그리기 (정의의 `row.detail`). */
  renderDetailPanel?: (row: Row<T>) => ReactNode;
  /** 행 클릭으로 선택. */
  selectOnRowClick?: boolean;
  /** 빈 상태의 "조건 초기화". */
  onResetFilters: () => void;
  /** 그룹 열 배치. */
  groupedColumnMode: GroupedColumnMode;
  /** 그룹 펼침 상태 (그룹이 걸렸을 때). */
  groupExpand?: ExpandState;
  /** 집계 (그룹이 걸렸을 때). */
  aggregation?: AggregationSpec;
  /** 집계 바꾸기 — 단추 없는 조작이라 바로 적용한다. */
  onAggregationChange?: (next: AggregationSpec) => void;
  /** 열 머리 메뉴 "그룹 기준에 추가/제거" — 그룹핑 기능이 있으면 늘 있다. */
  onGroupingChange?: (grouping: string[]) => void;
  /** 정의의 밀도. */
  density?: Density;
  /** 정의의 칸 정렬. */
  cellAlign?: CellAlign;
  /** 열 머리 메뉴. */
  enableColumnMenu?: boolean;
  /** 열 끌어 옮기기. */
  enableColumnDrag?: boolean;
  /** 열 폭 넘침. */
  columnResizeSpill?: ColumnResizeSpill;
  /** 열 폭 바꾸는 방식. */
  columnResizeMode?: "onChange" | "onEnd" | "guide";
  /** 무한 스크롤 — 본문 끝이 보이면 `load()` 를 부른다. */
  more?: TableMore;
  /** 편집 설정 — 표 옵션 `edit`, 없으면 편집 열이 있을 때 칸 편집. 편집이 없는 표면 없다. */
  editing?: EditingOptions<T>;
}

/** `useTableScreen` 의 입력. */
export interface UseTableScreenOptions<T extends RowData> {
  /** `useKokoTable` 이 준 표. */
  table?: KokoTableInstance<T>;
  /** @internal 안쪽 묶음 — 키트가 이미 꺼낸 것을 넘긴다. `table` 과 둘 중 하나 */
  bundle?: TableBundle<T>;
  /** 필터 위치. @default "top" */
  layout?: "top" | "side";
  /** 화면 밀도 (`KokoTable density`) — 없으면 Provider 기본. 본문과 둘레 간격이 함께 따른다. */
  density?: Density;
  /** 위쪽 검색창 자리 (`KokoTable searchPlacement`) — 검색 막대 왼쪽(기본) 또는 표 위 툴바. 끄기는 표 옵션 `features.search` */
  searchPlacement?: "searchBar" | "toolbar";
  /** 묶은 열의 처음 배치 (`KokoTable groupedColumnMode`) — 없으면 Provider 기본. 뒤로는 묶기 설정에서 바꾼다 */
  groupedColumnMode?: GroupedColumnMode;
  /** 묶기 기능을 켠 표에서 첫 기준을 고르기 전에도 그룹 표시줄을 보인다. 기본값은 false. */
  showEmptyGroupingBar?: boolean;
  /** 필터 배치 재정의 — 없으면 side 는 세로, top 은 격자. */
  filterDirection?: "column" | "grid";
  /**
   * 표시 전용 열을 끼운다 — 렌더러마다 그리는 부품이 다르므로 받는다(MUI 는 `withDisplayColumns`).
   * 변환이 다시 만들어질 때(행 칸 · 식 열이 바뀔 때)만 부른다. 없으면 열을 그대로 둔다.
   */
  applyDisplayColumns?: (columns: TableColumnDefs<T>, options: DisplayColumnOptions<T>) => TableColumnDefs<T>;
  /** 툴바 왼쪽에 앱 슬롯이 있나. */
  hasToolbarLeft?: boolean;
  /** 툴바 오른쪽에 앱 슬롯이 있나. */
  hasToolbarRight?: boolean;
}

/** `useTableScreen` 이 돌려주는 것 — 화면 몸통이 그리기 전에 정하는 값 전부. */
export interface UseTableScreenReturn<T extends RowData> {
  /** 정의의 기능 묶음. */
  features: TableFeatures<T>;
  /** 화면 밀도 (`density` → Provider). */
  density: Density | undefined;
  /** 밀도가 정한 둘레 간격. */
  surround: SurroundDensitySpec;
  /** 그룹 열 배치 — 처음은 정의, 뒤로는 그룹 설정에서 바꾼다. */
  groupedColumnMode: GroupedColumnMode;
  /** 그룹 열 배치를 바꾼다. */
  setGroupedColumnMode: (mode: GroupedColumnMode) => void;
  /** 행 선택 설정 — 없으면 선택 바를 그리지 않는다. */
  selection: TableRowSelect<T> | undefined;
  /** 식 열. */
  virtualColumns: {
    /** `useVirtualColumns` 결과 — 섹션 · 필터 슬롯이 같은 인스턴스를 쓴다. */
    state: UseVirtualColumnsReturn<T>;
    /** 정의가 켰나 (모드 무관). */
    requested: boolean;
    /** 섹션을 그리나 — 두 모드 모두 `requested` 와 같다. */
    enabled: boolean;
    /** 카드에 필터 입력을 붙이나. */
    enableFilter: boolean;
    /** 수식에 쓸 필드. */
    fields: ReadonlyArray<VirtualColumnField>;
  };
  /** 정의에 작업 목록(`row.actions` 배열)이 있나 — 행 메뉴에 작업을 덧붙일지. */
  hasRowActionList: boolean;
  /** 부를 때의 최신 작업 목록. */
  getRowActionItems: () => ReadonlyArray<TableRowAction<T>> | undefined;
  /** 열 표시 · 순서 · 폭 · 고정을 정의 기본값으로 — 열 표시 메뉴의 "기본값으로 초기화". */
  resetColumns: () => void;
  /** 툴바에 무엇을 둘지. */
  toolbar: {
    /** 전역 검색 자리 — 검색 바 왼쪽 · 툴바 · 없음. */
    globalFilter: "searchBar" | "toolbar" | false;
    /** 표 위 '추가' 단추 — 표 옵션 `edit.onCreate` 가 있을 때(임베드 제외). */
    addRow: boolean;
    /** 적용 조건 단추. */
    filterStatus: boolean;
    /** 열 표시 메뉴. */
    columnVisibilityMenu: boolean;
    /** 왼쪽 줄을 그리나. */
    hasLeft: boolean;
    /** 오른쪽 줄을 그리나. */
    hasRight: boolean;
  };
  /** 필터 구역. */
  filter: {
    /** 내장 필터 구역을 그리나 — 필터 칸 · 식 열 · 검색 바 전역 검색 중 하나라도 있으면. */
    visible: boolean;
    /** 필터 칸 구역(`FilterArea`)을 그리나 — 표 옵션 `features.filters` 가 끄면 false (처음 필터는 그대로 걸린다). */
    fields: boolean;
    /** 필터 칸이 있나. */
    hasFilterFields: boolean;
    /** 배치. */
    direction: "column" | "grid";
  };
  /** 검색 바 — `useSearchBar` 에 그대로 넘긴다. */
  searchBar: { onSearch: () => void; onReset: () => void; isDirty: boolean; autoApply: boolean };
  /** 그룹핑 바. */
  groupingBar: {
    /** 그리나 — 묶기 도구가 켜졌고(`features.group`) 묶음이 있거나 빈 표시줄을 켰으면. */
    visible: boolean;
    /** 그룹 설정 톱니를 보이나 — 그룹이 걸렸을 때. */
    showSettings: boolean;
    /** 집계할 수 있는 열이 있나. */
    aggregatable: boolean;
    /** 지금 집계. */
    aggregation: AggregationSpec;
    /** 집계 바꾸기 — 집계할 열이 없으면 없다. */
    onAggregationChange?: (next: AggregationSpec) => void;
  };
  /** 그룹이 걸렸나. */
  groupingActive: boolean;
  /** 본문 연결. */
  content: TableScreenContentWiring<T>;
  /** 페이지네이션 — 소스와 세는 단위(묶였으면 그룹). `visible` 은 표 옵션 `features.page` 가 끄면 false. */
  pagination: { source: PaginationSource; unit: "rows" | "groups"; visible: boolean; /** 무한 스크롤 — 있으면 쪽 번호 대신 받은 건수를 그린다 */ more?: TableMore };
  /**
   * 쪽을 끈 표(`features.page: false`)가 서버 상한에 걸려 일부만 받았을 때의 건수 — 받은 행 · 전체.
   * 모두 받았거나 쪽을 켠 표면 없다.
   */
  partialRows?: { shown: number; total: number; /** 보일 문구 — `labels.ui.partialRows` */ text: string };
  /** 적용 중인 조건 수 (접힌 필터 배지). */
  activeCount: number;
  /** 바깥 · 툴바 자리 class. */
  classNames: { root: string; toolbar: string };
}

const keepColumns = <C,>(columns: C): C => columns;

/**
 * 정의 한 장으로 그리는 화면(`KokoTableScreen`)이 그리기 전에 정하는 것 — 어떤 기능을 켤지, 표시 전용 열 등록, 식 열,
 * 표 기억(초기화), 본문 · 그룹핑 바 · 페이지네이션 연결. 렌더러는 이 값으로 자기 부품을 배치만 한다.
 * @param options - 번들 · 레이아웃 · 밀도 · 표시 전용 열 끼우기.
 */
export function useTableScreen<T extends RowData>(options: UseTableScreenOptions<T>): UseTableScreenReturn<T> {
  const { layout = "top", applyDisplayColumns = keepColumns, hasToolbarLeft = false, hasToolbarRight = false } = options;
  const bundle = options.bundle ?? bundleOf(options.table!);
  const { definition, search, data, tanstack: table, grouping, mode } = bundle;
  const features = definition.features ?? {};
  // 끈 기능은 도구만 사라진다 — 개발자가 준 처음 상태(필터 · 묶기)는 그대로 걸린다
  const filtersOn = features.filters !== false;
  const pageOn = features.page !== false;
  const groupToolsOn = features.group !== false;
  // 표 본체와 같은 밀도로 둘레(필터 구역·툴바·페이지네이션)의 간격도 정한다
  const { density: appDensity, groupedColumnMode: appGroupedColumnMode } = useTableDefaults();
  const appDefaults = useAppTableDefaults();
  const density = options.density ?? appDensity;
  const rowDef = definition.row;
  const selection = resolveRowSelect(definition);
  // 그룹 컬럼 배치 — 처음은 화면 props(없으면 Provider), 이후 그룹 설정 톱니로 바꾼다
  const declaredGroupedMode = options.groupedColumnMode ?? appGroupedColumnMode;
  const [groupedColumnMode, setGroupedColumnMode] = useState<GroupedColumnMode>(declaredGroupedMode);
  // 정의(또는 Provider 기본값)가 바뀌면 그 값을 따른다 — 앱이 설정 화면에서 배치를 정하는 경우
  const [lastDeclaredMode, setLastDeclaredMode] = useState(declaredGroupedMode);
  if (lastDeclaredMode !== declaredGroupedMode) {
    setLastDeclaredMode(declaredGroupedMode);
    setGroupedColumnMode(declaredGroupedMode);
  }

  // ── 식 열 (필터 섹션 + 값 열) ──
  const vcFeature = typeof features.virtualColumns === "object" ? features.virtualColumns : {};
  // 식은 서버 모드면 서버가, 클라이언트 모드면 엔진이 계산한다 — 두 모드 같은 뜻
  const vcEnabled = !!features.virtualColumns;
  const vcFields = useMemo(() => virtualColumnFields(definition.columns), [definition.columns]);
  const vc = useVirtualColumns(search, {
    applyImmediately: vcFeature.applyImmediately ?? true,
    maxSlots: vcFeature.maxSlots,
    fields: vcFields,
  });
  const virtualSpec = bundle.request.virtualColumns;
  const virtualDefs = useMemo(
    () => virtualColumnDefs<T>(virtualSpec, { names: vc.names }),
    [virtualSpec, vc.names],
  );

  // ── 표시 전용 열 등록 ──
  const editButtons = !!rowButtonsOf(editingOf(definition));
  const rKey = displayColumnsKey(rowDef) + (editButtons ? "|edit" : "");
  // 완성된 목록이 아니라 **변환**을 등록한다 — 코어가 렌더 중에 `definition.columns` 에 적용한다.
  // 그래서 컬럼 배열이 렌더마다 새로 만들어져도(useMemo 없는 인라인 정의) 등록이 반복되지 않고,
  // 셀 렌더러는 그 렌더의 새 클로저를 그대로 쓴다. 변환 자체는 행 칸·식 열이 바뀔 때만 새로 만든다.
  const definitionRef = useRef(definition);
  definitionRef.current = definition;
  const applyRef = useRef(applyDisplayColumns);
  applyRef.current = applyDisplayColumns;
  const columnsTransform = useMemo((): TableColumnsTransform<T> => {
    // 같은 열에는 같은 배열을 돌려준다 — 아래에서 먼저 건넨 열과 등록 뒤의 열이 같아야 칸을 다시 그리지 않는다
    let last: { base: TableColumnDefs<T>; columns: TableColumnDefs<T> } | undefined;
    return (base) => {
      if (last?.base !== base) {
        const displayOptions = displayColumnOptionsFrom(definitionRef.current.row, () => definitionRef.current.row, editButtons);
        last = { base, columns: applyRef.current(virtualDefs.length ? [...base, ...virtualDefs] : base, displayOptions) };
      }
      return last.columns;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [virtualDefs, rKey]);

  // 상세 패널은 `row.detail` 이 바뀔 때 새 함수 — 열린 패널이 앱 상태를 읽어도 새 값으로 다시 그려진다.
  // 정의를 모듈 상수나 useMemo 로 두면 참조가 그대로라 행 메모가 깨지지 않는다
  const detail = rowDef?.detail;
  const renderDetailPanel = useMemo(
    () => (detail ? (tanRow: Row<T>) => detail.render(tanRow.original, rowContextOf(tanRow)) : undefined),
    [detail],
  );
  const hasRowActionList = !!resolveRowActions(rowDef?.actions)?.items;
  // 오른쪽 클릭 메뉴의 작업은 메뉴를 열 때 만들므로 고정한 함수가 최신 정의를 읽는다
  const getRowActionItems = useCallback(() => resolveRowActions(definitionRef.current.row?.actions)?.items, []);

  const { setTableColumns, tableColumns } = bundle;
  // 등록은 그린 뒤에야 할 수 있다(표는 부모의 것이다). 이번 렌더가 곧 등록할 열로 그리게 먼저 건네지 않으면 모든 칸을 두 번 그린다.
  // 묶음 선언(`tableOptions.columns`)을 합친 표의 열은 코어만 만들 수 있어 등록을 기다린다
  const registeredTransform = useRef<TableColumnsTransform<T>>(undefined);
  if (registeredTransform.current !== columnsTransform && table.options.columns === tableColumns) {
    const columns = columnsTransform(definition.columns);
    if (columns !== tableColumns) table.setOptions((prev) => ({ ...prev, columns }));
  }
  useLayoutEffect(() => {
    registeredTransform.current = columnsTransform;
    setTableColumns(columnsTransform);
  }, [setTableColumns, columnsTransform]);

  // ── 사용자 설정 기억 (컬럼 폭·순서·표시·고정·페이지 크기·그룹 컬럼 배치) ──
  // 최상위 `remember` 가 정식 자리고 `features.remember` 는 과도기 호환 — 둘 다 있으면 최상위가 이긴다.
  // `false` 를 명시한 것과 아예 안 준 것을 구분해야 하므로 `??` 로 고른다.
  // 셋 다 없으면 앱 기본(`<KokoProvider defaults={{ remember }}>`) — 표 71곳에 같은 줄을 적지 않게
  const remember = definition.remember ?? features.remember ?? appDefaults.remember;
  const rememberInclude = typeof remember === "object" ? remember.include : undefined;
  const rememberOn = !!remember;
  // 꺼진 기능의 설정은 기억에서 읽지도 쓰지도 않는다 — 끈 도구로 바꿀 수 없는 상태가 기억으로 되살아나지 않게
  const rememberOff = new Set<string>([
    ...(definition.tableOptions?.enableColumnResizing === false ? ["columnSizing"] : []),
    ...(features.columnDrag === false ? ["columnOrder"] : []),
    ...(features.columnVisibilityMenu === false ? ["columnVisibility"] : []),
    ...(pageOn ? [] : ["pageSize"]),
  ]);
  const rememberFields = (rememberInclude ?? ALL_TABLE_MEMORY_FIELDS).filter((field) => !rememberOff.has(field));
  // `clear` 는 remember 가 꺼져 있어도 표시·순서·폭·고정을 정의 기본값으로 되돌린다(스토어에는 지울 것이 없을 뿐) —
  // 컬럼 표시 메뉴의 "기본값으로 초기화" 가 이걸 부른다
  const { clear: resetColumns } = useTableMemory<T>({
    // `clear` 만 쓴다 — 저장마다 화면 전체가 다시 그려지지 않게 구독을 끈다
    watch: false,
    key: definition.key, table, search, groupedColumnMode, onGroupedColumnModeChange: setGroupedColumnMode,
    include: rememberOn ? rememberFields : [],
  });

  // ── 툴바 ──
  // 전역검색은 기본으로 검색 바(초기화·검색 버튼 줄) 왼쪽 — 조건 구역 안에 있어야 "검색" 의 일부로 읽힌다. "toolbar" 면 표 위 툴바
  const globalFilter = features.globalFilter === false ? false : (options.searchPlacement ?? "searchBar");
  const filterStatus = !!features.filterStatus;
  const columnVisibilityMenu = !!features.columnVisibilityMenu;
  const addRow = !!editingOf(definition)?.onCreate;

  // ── 필터 구역 ──
  const direction = options.filterDirection ?? (layout === "side" ? "column" : "grid");
  const hasFilterFields = search.getFilterFields().length > 0;

  // ── 그룹핑 · 본문 ──
  const groupingActive = !!grouping && grouping.enabled;
  const aggregation = search.params.aggregation ?? deriveAggregation(definition.columns) ?? {};
  const aggregatable = grouping
    ? aggregatableColumns(definition.columns, { serverOnly: mode === "server" }).length > 0
    : false;
  const onAggregationChange = (next: AggregationSpec) => search.patchImmediate({ aggregation: next });

  const content: TableScreenContentWiring<T> = {
    content: contentSource(data),
    sort: sortSource(search, { multi: table.options.enableMultiSort }),
    groupItems: groupingActive ? grouping.items : undefined,
    onToggleGroup: grouping ? (node) => grouping.expand.toggle(node.path) : undefined,
    isGroupExpanded: grouping ? (node) => grouping.expand.isExpanded(node.path) : undefined,
    // 그룹 줄 행 메뉴 "N단계까지 펼치기 / 하위 펼치기" — 그 노드 아래만. 클라이언트·서버 그룹핑 둘 다 단다
    onExpandGroupToDepth: grouping?.expand.expandNodeToDepth
      ? (depth, node) => grouping.expand.expandNodeToDepth?.(node.path, depth)
      : undefined,
    onLoadMore: grouping?.loadMore,
    onRetryGroup: grouping?.retry,
    renderDetailPanel,
    selectOnRowClick: selection?.onRowClick,
    onResetFilters: search.reset,
    groupedColumnMode,
    groupExpand: groupingActive ? grouping.expand : undefined,
    aggregation: groupingActive ? aggregation : undefined,
    // 집계는 단추 없는 조작이다 — 아직 검색하지 않은 필터 입력·전역 검색 글자를 지우지 않는다
    onAggregationChange: groupToolsOn && groupingActive ? onAggregationChange : undefined,
    /**
     * 열 머리 메뉴의 "그룹 기준에 추가/제거" — 이게 없으면 그룹 바에서만 되고 메뉴에는 항목이 안 생긴다.
     *
     * 조건은 `groupingActive` 가 **아니라** `grouping` 이다. `grouping.enabled` 는 "기능이 켜졌나" 가 아니라
     * **"지금 그룹이 걸려 있나"** 라, 그걸로 막으면 첫 그룹을 거는 항목이 영영 안 나온다.
     * 그룹 바도 같은 이유로 `grouping` 하나만 본다.
     */
    onGroupingChange: grouping && groupToolsOn ? grouping.setGrouping : undefined,
    density,
    cellAlign: features.cellAlign,
    enableColumnMenu: features.columnMenu,
    enableColumnDrag: features.columnDrag,
    columnResizeSpill: features.columnResizeSpill,
    columnResizeMode: features.columnResizeMode,
    more: bundle.more,
    editing: editingOf(definition),
  };

  // 쪽을 끈 표는 조건에 맞는 행 전부를 받는다 — 서버 상한에 걸려 덜 받았으면 'N / 전체' 줄을 보이고 개발 경고를 한 번 낸다
  const shown = data.rows.length;
  const partialUi = useTableLabels().ui;
  const partialRows = !pageOn && !bundle.more && !groupingActive && shown < data.total
    ? { shown, total: data.total, text: partialUi.partialRows(formatLocaleNumber(shown, undefined, appDefaults.locale), formatLocaleNumber(data.total, undefined, appDefaults.locale)) }
    : undefined;
  const partial = !!partialRows;
  useEffect(() => {
    if (!partial || !isDevelopment() || typeof console === "undefined" || partialRowsWarned.has(definition.key)) return;
    partialRowsWarned.add(definition.key);
    console.warn(
      `[koko-table] "${definition.key}": features.page 가 꺼진 표인데 조건에 맞는 ${data.total}건 가운데 ${shown}건만 받았습니다 — ` +
        "서버의 쪽 크기 상한에 걸린 것입니다. 상한을 올리거나 쪽 나누기를 켜세요.",
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partial, definition.key]);

  return {
    features,
    density,
    surround: resolveSurroundDensity(density),
    groupedColumnMode,
    setGroupedColumnMode,
    selection,
    virtualColumns: {
      state: vc,
      requested: vcEnabled,
      enabled: vcEnabled,
      enableFilter: vcFeature.enableFilter ?? true,
      fields: vcFields,
    },
    hasRowActionList,
    getRowActionItems,
    resetColumns,
    toolbar: {
      globalFilter,
      filterStatus,
      columnVisibilityMenu,
      addRow,
      hasLeft: globalFilter === "toolbar" || hasToolbarLeft,
      hasRight: filterStatus || columnVisibilityMenu || hasToolbarRight || addRow,
    },
    filter: {
      visible: (filtersOn && hasFilterFields) || vcEnabled || globalFilter === "searchBar",
      fields: filtersOn,
      hasFilterFields,
      direction,
    },
    searchBar: { onSearch: search.apply, onReset: search.reset, isDirty: search.isDirty, autoApply: search.searchMode === "auto" },
    groupingBar: {
      visible: !!grouping && groupToolsOn && (grouping.grouping.length > 0 || !!options.showEmptyGroupingBar),
      showSettings: groupToolsOn && !!grouping && grouping.enabled,
      aggregatable,
      aggregation,
      onAggregationChange: aggregatable ? onAggregationChange : undefined,
    },
    groupingActive,
    content,
    pagination: { source: paginationSource(search, data), unit: groupingActive ? "groups" : "rows",
      // 막대를 꺼도 보이는 때 둘 — 무한 스크롤 표를 묶으면 쪽 막대가 있어야 뒤 그룹에 닿고, 다음 행을 못 받으면 '다시 시도'를 누를 자리가 있어야 한다
      visible: pageOn || (!!features.infinite && !bundle.more) || (!!bundle.more?.error && bundle.more.loaded > 0), more: bundle.more },
    ...(partialRows ? { partialRows } : {}),
    activeCount: countActiveConditions(search.params, search.operators),
    classNames: { root: slotClass("root"), toolbar: slotClass("toolbar") },
  };
}

/**
 * 정의 → 표시 전용 열 옵션. 직접 조립하는 화면이 `bundle.setTableColumns(withDisplayColumns(columns, displayColumnOptionsOfDefinition(def)))` 로 쓴다.
 * @param definition - 표 정의.
 */
export function displayColumnOptionsOfDefinition<T extends RowData>(definition: TableDefinition<T>): DisplayColumnOptions<T> {
  return displayColumnOptionsFrom(definition.row, undefined, !!rowButtonsOf(editingOf(definition)));
}
