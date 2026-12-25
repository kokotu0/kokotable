'use client';
import { replaceable } from "./replaceable";
import { cn } from "../renderers/core/src/elements/controls";
import {
  PartsProvider, TableSlotsProvider, type DetailPanelRowContext, type EmptyStateProps, type GroupRowRenderContext,
  type KokoTableComponents, type KokoTableSlotProps, type LoadingFallbackProps,
} from "./kit";
import { RendererScreenProvider, type RendererScreenOptions } from "kokotable/renderers/core";
import { useCallback, useContext, useMemo, useRef, type ComponentType, type ReactNode } from "react";
import type { RowData } from "@tanstack/react-table";
import { defineColumns, type AggregationId, type FilterOperator, type FilterVariant, type KokoColumnInput, type KokoTableInstance, type KokoTableOptions, type TableFeature, type TableInitial } from "kokotable";
import { type TableSearch } from "kokotable/engine";
import { KokoAppContext, bundleOf, postRequest, useTableInstance, type TableBundle } from "kokotable/engine";
import { useKokoTable } from "kokotable";
import {
  KokoHeadlessProvider, RendererBoundary, resolveFilterGridSize, useTableLabels, useTableScreen,
  type KokoTableLabelsInput, type RowMenuContext, type RowMenuItem,
} from "kokotable/renderers/core";
import { KokoClassNamesProvider, type KokoClassNames } from "./kit";
import { useLocaleLabels } from "./provider/KokoProvider";
import {
  SideFilterLayout, TopFilterLayout, type SideFilterLayoutProps, type TopFilterLayoutProps,
} from "./TableLayout";
import { Pagination, type PaginationProps } from "./pagination/Pagination";
import { ColumnVisibilityMenu } from "./content/ColumnVisibilityMenu";
import { GroupingBar, GroupingSettingsButton, type GroupingBarProps } from "./grouping/GroupingBar";
import { SelectionBar, type SelectionBarProps } from "./content/SelectionBar";
import { FormulaColumnSection } from "./formulaColumns/FormulaColumnSection";
import { SearchField, SearchBar, type SearchBarProps } from "./toolbar/SearchField";
import { FilterArea, type FilterAreaProps } from "./filter/FilterArea";
import { AppliedFiltersButton } from "./addons/FilterStatusModal";
import { TableContent, type TableContentProps } from "./content/TableContent";
import { AddRowButton } from "./content/EditFormDialog";
import { rowActionMenuItems } from "./menus/rowMenu";
import { withDisplayColumns } from "./columns/displayColumns";
import { ScreenInstanceContext, TableRootContext, screenRootParts, type TableRootValue } from "./rootContext";
import { ContentRegionContext } from "./contentRegion";

// ── 화면 (번들을 받는 꼴) ──

/** 화면이 구역마다 넘기는 props — 구역을 바꾼 부품도 이것을 받는다 */
export interface KokoRegionPropsMap<T extends RowData> {
  /** 필터 칸 구역 — `source` 는 화면의 검색 상태 */
  FilterArea: Omit<FilterAreaProps<T>, "source" | "search"> & { source: TableSearch<T> };
  /** 검색 막대(위쪽 검색창 · 검색 · 초기화) */
  SearchBar: SearchBarProps<T>;
  /** 표 본문 */
  TableContent: TableContentProps<T>;
  /** 쪽 막대 */
  Pagination: PaginationProps<T>;
  /** 묶기 막대 */
  GroupingBar: GroupingBarProps<T>;
}

/**
 * 구역을 바꾼 부품의 props — 기본 부품과 같은 props 에 기본 부품 `Default` 를 더 받는다. 감싸려면 `<Default {...props} />`.
 *
 * ```tsx
 * function MyFilters({ Default, ...props }: KokoRegionProps<"FilterArea", Order>) {
 *   return <><FilterModalButton search={props.source} /><Default {...props} /></>;
 * }
 * <KokoTable table={table} components={{ FilterArea: MyFilters }} />
 * ```
 */
export type KokoRegionProps<N extends keyof KokoRegionPropsMap<RowData>, T extends RowData = any> = // eslint-disable-line @typescript-eslint/no-explicit-any
  KokoRegionPropsMap<T>[N] & { Default: ComponentType<KokoRegionPropsMap<T>[N]> };

/** 구역 하나만 바꾸는 부품 — 자리를 옮기려면 `TableRoot` 안에 부품을 직접 놓는다. */
export type KokoTableRegionComponents<T extends RowData = any> = { // eslint-disable-line @typescript-eslint/no-explicit-any
  [N in keyof KokoRegionPropsMap<T>]: ComponentType<KokoRegionProps<N, T>>;
};

/** 표 하나의 `components` — 행 타입이 정해진 꼴로 받는다(`(props: EmptyStateProps<Order>) => …`). */
export type KokoTableScreenComponents<T extends RowData> = Omit<KokoTableComponents, "EmptyState" | "LoadingFallback" | "GroupRow" | "DetailPanelRow"> & {
  EmptyState: ComponentType<EmptyStateProps<T>>;
  LoadingFallback: ComponentType<LoadingFallbackProps<T>>;
  GroupRow: ComponentType<GroupRowRenderContext<T>>;
  DetailPanelRow: ComponentType<DetailPanelRowContext<T>>;
} & KokoTableRegionComponents<T>;

type LayoutPassthrough = Partial<Omit<
  TopFilterLayoutProps & SideFilterLayoutProps,
  "filter" | "content" | "pagination" | "title" | "toolbarLeft" | "toolbarRight" | "density"
>>;

/** 표 · 직렬화 꼴이 함께 받는 화면 props. */
export interface KokoTableScreenOptions<T extends RowData> extends Omit<RendererScreenOptions<T>, "components"> {
  /**
   * 부품 바꾸기 — 이름마다 하나. 구역(`FilterArea` · `SearchBar` · `TableContent` · `Pagination` · `GroupingBar`)을 바꾸면
   * 바꾼 부품이 같은 props 와 기본 부품 `Default` 를 받아 감쌀 수 있다(`<Default {...props} />`).
   * 결과가 없을 때는 `EmptyState`, 받기 실패는 `ErrorFallback`, 받는 중은 `LoadingFallback`.
   */
  components?: Partial<KokoTableScreenComponents<T>>;
  slotProps?: KokoTableSlotProps<T>;
  /** 표 본문에 얹을 props — 정의에서 파생한 값 위에 덮인다 */
  contentProps?: Partial<Omit<TableContentProps<T>, "table" | "density" | "dense" | "renderEmpty" | "renderError" | "editing">>;
  /** 레이아웃 옵션(접기 · 패널 폭 · 머리 줄 · 높이 채우기 …) */
  layoutProps?: LayoutPassthrough;
  paginationProps?: Partial<Omit<PaginationProps<T>, "source" | "density" | "dense">>;
  selectionBarProps?: Partial<Omit<SelectionBarProps<T>, "source" | "renderActions">>;
  className?: string;
}

/** `KokoTableScreen` 의 props — 안쪽 묶음과 화면 옵션. */
export interface KokoTableScreenProps<T extends RowData> extends KokoTableScreenOptions<T> {
  bundle: TableBundle<T>;
}

/**
 * 번들 하나로 화면 전체를 그린다 — 툴바 · 필터 · 그룹 막대 · 선택 막대 · 표 · 쪽 나눔.
 * `useTableScreen`이 정한 기능과 연결에 따라 키트의 화면 부품을 배치한다.
 */
export const KokoTableScreen = replaceable("KokoTableScreen", function KokoTableScreen<T extends RowData>(props: KokoTableScreenProps<T>) {
  const own = useTableInstance(props.bundle);
  const given = useContext(ScreenInstanceContext);
  const instance = given && bundleOf(given) === (props.bundle as unknown) ? given : own;
  const root = useMemo((): TableRootValue => ({
    table: instance as KokoTableInstance<RowData>, parts: screenRootParts(props.bundle as TableBundle<RowData>),
  }), [instance, props.bundle]);
  return (
    <RendererScreenProvider options={{
      ...props,
      // 구역 부품은 `Default` 를 더 받는 모양이라 렌더러 부품 타입과 다르다 — 그리는 쪽(replaceable)이 `Default` 를 채운다
      components: (props.components?.EditCell
        ? { EditInput: props.components.EditCell, ...props.components }
        : props.components) as RendererScreenOptions<T>["components"],
    }}>
      <PartsProvider value={props.components as Partial<KokoTableComponents> | undefined}>
        {/* 완성 화면 안의 부품은 바깥 TableRoot 가 아니라 이 화면의 표를 본다 — 바꾼 부품도 useTableRoot() · prop 없는 부품을 쓴다 */}
        <TableRootContext.Provider value={root}>
          <TableSlotsProvider value={props.slotProps}><ScreenContent {...props} /></TableSlotsProvider>
        </TableRootContext.Provider>
      </PartsProvider>
    </RendererScreenProvider>
  );
});

function ScreenContent<T extends RowData>({
  bundle, layout = "top", title, toolbarLeft, toolbarRight, contentProps: overrides, filterProps,
  layoutProps, paginationProps, selectionBarProps, className, density, searchPlacement, groupedColumnMode, showEmptyGroupingBar,
}: KokoTableScreenProps<T>) {
  const { definition, search, tanstack: table, grouping, mode } = bundle;
  const screen = useTableScreen({
    bundle, layout, density, searchPlacement, groupedColumnMode, showEmptyGroupingBar, filterDirection: filterProps?.direction,
    applyDisplayColumns: withDisplayColumns, hasToolbarLeft: !!toolbarLeft, hasToolbarRight: !!toolbarRight,
  });
  const Content = useContext(ContentRegionContext) ?? TableContent;
  const labels = useTableLabels();

  // 행 메뉴의 작업은 메뉴를 열 때 만들므로 고정한 함수가 최신 정의를 읽는다
  const { getRowActionItems } = screen;
  const appRowMenuItems = useRef(overrides?.rowMenuItems);
  appRowMenuItems.current = overrides?.rowMenuItems;
  const rowMenuItems = useCallback((ctx: RowMenuContext<T>): Array<RowMenuItem<T>> => {
    const base = appRowMenuItems.current ? appRowMenuItems.current(ctx) : ctx.defaultItems;
    const actions = getRowActionItems();
    if (!ctx.row || !actions?.length) return base;
    const extra = rowActionMenuItems(actions, ctx.row);
    return extra.length ? [...base, { key: "divider-row-actions", divider: true }, ...extra] : base;
  }, [getRowActionItems]);

  // '추가' 는 부를 때의 최신 정의를 읽는다 — 인라인 onCreate 가 낡지 않게
  const definitionRef = useRef(definition);
  definitionRef.current = definition;

  // ── 툴바 ──
  // 전역 검색은 기본으로 검색 막대 왼쪽 — 조건 구역 안에 있어야 '검색' 의 일부로 읽힌다
  const globalFilterPlace = screen.toolbar.globalFilter;
  const left = screen.toolbar.hasLeft ? (
    <>
      {globalFilterPlace === "toolbar" && <SearchField search={search} />}
      {toolbarLeft}
    </>
  ) : undefined;
  const right = screen.toolbar.hasRight ? (
    <>
      {toolbarRight}
      {screen.toolbar.addRow && <AddRowButton table={table} onCreate={(values) => definitionRef.current.edit?.onCreate?.(values)} />}
      {screen.toolbar.filterStatus && <AppliedFiltersButton search={search} onApply={search.apply} />}
      {screen.toolbar.columnVisibilityMenu && <ColumnVisibilityMenu table={table} onReset={screen.resetColumns} />}
    </>
  ) : undefined;

  // ── 필터 구역 ──
  const direction = screen.filter.direction;
  const vc = screen.virtualColumns;
  const gridSize = direction === "grid" ? resolveFilterGridSize(filterProps?.gridCols) : undefined;
  const searchBarStart = globalFilterPlace === "searchBar" ? <SearchField search={search} /> : undefined;
  const formulaSection = vc.enabled
    ? <FormulaColumnSection virtualColumns={vc.state} enableFilter={vc.enableFilter} gridSize={gridSize} />
    : null;
  const filterNode = screen.filter.visible ? (
    <div data-koko-filter-stack="" className="flex flex-col" style={{ gap: screen.surround.filterGap * 8 }}>
      {screen.filter.fields ? (
        <FilterArea
          source={search} density={screen.density} direction={direction} gridCols={filterProps?.gridCols}
          collapseDetail={filterProps?.collapseDetail ?? true}
        >
          {formulaSection}
        </FilterArea>
      ) : formulaSection}
      <SearchBar search={search} start={searchBarStart} />
    </div>
  ) : undefined;

  // ── 선택 막대 · 그룹 막대 ──
  const selectionBar = screen.selection ? (
    <SelectionBar source={table} renderActions={screen.selection.actions} {...selectionBarProps} />
  ) : null;

  const groupingBar = grouping && screen.groupingBar.visible ? (
    <GroupingBar
      grouping={grouping.grouping}
      firstAddLabel={showEmptyGroupingBar ? labels.ui.groupFirst : undefined}
      enableDrag={showEmptyGroupingBar ? screen.features.columnDrag : undefined}
      onChange={grouping.setGrouping}
      columns={definition.columns}
      transforms={search.groupingTransforms}
      extra={screen.groupingBar.showSettings ? (
        <GroupingSettingsButton
          value={screen.groupingBar.aggregation}
          onChange={screen.groupingBar.onAggregationChange}
          columns={definition.columns}
          serverOnly={mode === "server"}
          groupedColumnMode={screen.groupedColumnMode}
          onGroupedColumnModeChange={screen.setGroupedColumnMode}
          batchSize={grouping.batchSize}
          onBatchSizeChange={grouping.setBatchSize}
          transforms={search.groupingTransforms}
          onTransformChange={search.setGroupingTransform}
          cascade={search.groupingCascade}
          onCascadeChange={search.setGroupingCascade}
        />
      ) : undefined}
    />
  ) : null;

  // ── 본문 ──
  const contentProps = {
    table,
    ...screen.content,
    fillHeight: layoutProps?.fillHeight,
    ...overrides,
    // 작업 목록은 앱의 `rowMenuItems`(없으면 기본 항목) 뒤에 붙는다
    rowMenuItems: screen.hasRowActionList ? rowMenuItems : overrides?.rowMenuItems,
  } as TableContentProps<T>;
  const contentRegion = (
    <div className={cn("flex flex-col gap-2", layoutProps?.fillHeight && "min-h-0 flex-1")}>
      {selectionBar}
      {groupingBar}
      <Content {...contentProps} />
    </div>
  );

  // ── 쪽 나눔 ──
  // 쪽을 끈 표는 막대가 없다 — 서버 상한에 걸려 일부만 받았으면 'N / 전체' 줄만 둔다
  const partial = screen.partialRows;
  const paginationNode = screen.pagination.visible
    ? <Pagination source={screen.pagination.source} density={screen.density} unit={screen.pagination.unit} more={screen.pagination.more} {...paginationProps} />
    : partial
      ? <p role="status" className="px-2 py-1 text-sm opacity-70" data-koko-partial-rows="">{partial.text}</p>
      : undefined;

  // 임베드 — 맨 아래에 새 창으로 원본을 여는 작은 링크
  const embedHref = definition.embed ? embedLink(definition.embed.href) : undefined;
  const footer = embedHref ? (
    <div className="flex flex-wrap items-center justify-between gap-2">
      {paginationNode ?? <span />}
      <a href={embedHref} target="_blank" rel="noopener noreferrer" data-koko-embed-open=""
        // 누를 때 다시 — 피벗 보기(pv)는 표보다 늦게 주소에 쓰인다
        onClick={(event) => { const next = embedLink(definition.embed?.href); if (next) event.currentTarget.href = next; }}
        className="shrink-0 px-2 text-xs opacity-70 underline-offset-2 hover:underline hover:opacity-100">
        {labels.ui.embedOpen} ↗
      </a>
    </div>
  ) : paginationNode;

  const Layout = layout === "side" ? SideFilterLayout : TopFilterLayout;
  // 상세 패널 안의 표는 이 화면의 본문 부품(가상 스크롤)을 물려받지 않는다
  return (
    <ContentRegionContext.Provider value={null}>
    <Layout
      title={title}
      toolbarLeft={left}
      toolbarRight={right}
      filter={filterNode}
      content={contentRegion}
      pagination={footer}
      density={screen.density}
      activeCount={screen.activeCount}
      {...layoutProps}
      className={cn(className, layoutProps?.className)}
    />
    </ContentRegionContext.Provider>
  );
}

/** "원본에서 열기" 주소 — 준 것, 없으면 지금 주소에서 `embed` 를 뺀 것(조건 `tp` 는 남는다) */
function embedLink(href: string | false | undefined): string | undefined {
  if (href === false) return undefined;
  if (href !== undefined) return href;
  if (typeof window === "undefined") return undefined;
  const url = new URL(window.location.href);
  url.searchParams.delete("embed");
  return url.toString();
}

// ── 직렬화할 수 있는 꼴 ──

/**
 * 서버 컴포넌트가 넘길 수 있는 열 — `defineColumns` 열의 JSON 부분. 함수가 없어 Next.js 의 서버 → 클라이언트 경계를 넘는다.
 * 셀 그리기 · 계산 열처럼 함수가 필요한 열은 클라이언트 모듈에서 `useKokoTable` 로 만들어 `table` 로 넘긴다.
 */
export interface KokoColumnJson {
  /** 열의 종류. */
  type: "text" | "number" | "date" | "boolean";
  /** 행의 필드 경로 — `customer.name` 처럼 점으로 이을 수 있다. */
  key: string;
  /** 헤더에 보일 이름. */
  header: string;
  /** 처음 너비(px). */
  size?: number;
  /** 끌어 줄일 수 있는 가장 좁은 너비(px). */
  minSize?: number;
  /** 끌어 넓힐 수 있는 가장 넓은 너비(px). */
  maxSize?: number;
  /** 숫자는 기본 right */
  align?: "left" | "center" | "right";
  /** 고를 값 — 있으면 필터가 고르기가 된다. 값 배열이면 라벨 = 값 */
  options?: Array<string | number | boolean | { label: string; value: string | number | boolean }>;
  /** 묶은 그룹 줄의 집계. `false` 면 메뉴에서도 더하지 못한다 */
  agg?: AggregationId | AggregationId[] | false;
  /** 표 바닥 합계 줄 */
  total?: "sum" | "count" | "min" | "max" | "avg";
  /** `true` 처음엔 숨김 · `"always"` 표에 안 그림(필터는 남음) */
  hidden?: boolean | "always";
  /** `false` 면 필터 구역에서 뺀다. 종류 이름만 주면 `{ variant }` 의 줄임 */
  filter?: false | FilterVariant | { variant?: FilterVariant; operators?: FilterOperator[] | "all"; allowEmpty?: boolean };
  /** `false` 면 머리글을 눌러도 정렬하지 않는다 */
  sort?: false;
  /** 묶기 기준으로 허용할지 지정한다. 생략하면 columnDefaults.group을 따른다 */
  group?: boolean;
  /** 날짜 열의 시각 표시 */
  withTime?: boolean;
}

type Row = Record<string, unknown>;

/**
 * 직렬화 꼴의 표 옵션 — `useKokoTable` 옵션의 JSON 부분.
 *
 * ```tsx
 * // app/orders/page.tsx (서버 컴포넌트)
 * <KokoTable options={{ key: "orders", endpoint: "/api/orders/query", columns, initial: { pageSize: 50, sort: "-ordered_at" } }} />
 * ```
 */
export type KokoTableJsonOptions = KokoTableJsonSettings & (
  | { /** 행 배열 — 클라이언트 */ rows: readonly object[]; endpoint?: never }
  | { /** 주소 — 서버(`POST` 에 `TableRequest`). 헤더 · 인증은 `<KokoProvider fetch>` */ endpoint: string; rows?: never }
);

/** 직렬화 꼴 표 옵션의 자료 칸을 뺀 나머지 */
export interface KokoTableJsonSettings {
  /** 이름 — 설정 기억 · 주소 공유 */
  key?: string;
  columns: KokoColumnJson[];
  initial?: TableInitial<Row>;
  select?: boolean | { multi?: boolean; selectAll?: boolean; onRowClick?: boolean };
  features?: Partial<Record<TableFeature, boolean>>;
  /** 무한 스크롤 — 끝까지 내리면 다음 행을 이어 받는다 */
  infinite?: boolean;
  /** 개별 열에서 group을 생략했을 때의 묶기 허용 여부 */
  columnDefaults?: { group?: boolean };
}

function JsonScreen({ options, ...screen }: KokoTableScreenOptions<Row> & { options: KokoTableJsonOptions }) {
  // 서버 컴포넌트에서 온 배열은 다시 그릴 때마다 새 참조일 수 있다 — 내용이 같으면 열을 다시 만들지 않는다
  const columnsKey = JSON.stringify(options.columns);
  const columns = useMemo(
    () => defineColumns<Row>(options.columns as unknown as ReadonlyArray<KokoColumnInput<Row>>),
    [columnsKey], // eslint-disable-line react-hooks/exhaustive-deps
  );
  // JSON 에는 함수를 못 실으니 주소로 받고, 계약대로 POST 하는 함수로 바꾼다(헤더 · 인증은 <KokoProvider fetch>)
  const appFetch = useContext(KokoAppContext)?.fetch;
  const { endpoint, rows, ...settings } = options;
  const source = endpoint !== undefined
    ? { getRows: postRequest<Row>(endpoint, appFetch ?? globalThis.fetch.bind(globalThis)) }
    : { rows: rows as Row[] };
  const table = useKokoTable<Row>({ ...settings, ...source, columns } as KokoTableOptions<Row>);
  return (
    <ScreenInstanceContext.Provider value={table as KokoTableInstance<RowData>}>
      <KokoTableScreen {...screen} bundle={bundleOf(table)} />
    </ScreenInstanceContext.Provider>
  );
}

// ── 표 블록 ──

/** 세 꼴이 함께 받는 꾸밈 — 문구 · 언어 · 자리 class. 앱 전체에 줄 것은 `KokoProvider` 에 준다. */
export interface KokoTableLookProps {
  labels?: KokoTableLabelsInput;
  locale?: "ko" | "en";
  classNames?: KokoClassNames;
}

/** `KokoTable` 의 props — `useKokoTable` 로 만든 표(`table`)나 직렬화 꼴(`options`) 가운데 하나와 화면 옵션 · 꾸밈. */
export type KokoTableProps<T extends RowData> = KokoTableLookProps & KokoTableScreenOptions<T> & (
  | { table: KokoTableInstance<T>; options?: never }
  | { options: KokoTableJsonOptions; table?: never }
);

/**
 * 선택한 키트의 부품으로 표를 그린다.
 *
 * - `table`: `useKokoTable(옵션)` 결과를 그린다.
 * - `options`: 표 옵션의 JSON 부분(`key` · `rows` 나 `endpoint` · `columns` · `initial` · `select` · `features`) — 함수가 없어
 *   Next.js 서버 컴포넌트에서 바로 쓸 수 있다.
 *
 * ```tsx
 * const table = useKokoTable({ key: "orders", columns, rows: orders });
 * return <KokoTable table={table} title="주문" />;
 * ```
 */
export const KokoTable = replaceable("KokoTable", function KokoTable<T extends RowData = Row>(props: KokoTableProps<T>) {
  const { labels, locale, classNames, ...rest } = props;
  const resolvedLabels = useLocaleLabels(locale, labels);
  let body: ReactNode;
  if ("table" in rest && rest.table) {
    const { table, ...screen } = rest as KokoTableScreenOptions<T> & { table: KokoTableInstance<T> };
    body = (
      <ScreenInstanceContext.Provider value={table as KokoTableInstance<RowData>}>
        <KokoTableScreen {...screen} bundle={bundleOf(table)} />
      </ScreenInstanceContext.Provider>
    );
  } else {
    const json = rest as unknown as KokoTableScreenOptions<Row> & { options: KokoTableJsonOptions };
    // 주소가 바뀌면 다른 자료다 — 새로 마운트해 앞 주소의 기억을 쓰지 않는다
    body = <JsonScreen key={json.options.endpoint ?? "rows"} {...json} />;
  }
  // Provider 는 늘 두른다 — 값이 생기고 없어질 때 감싸기를 바꾸면 트리 모양이 달라져 표 전체가 다시 마운트된다(상태를 잃는다)
  return (
    <KokoClassNamesProvider value={classNames}>
      <KokoHeadlessProvider labels={resolvedLabels}><RendererBoundary>{body}</RendererBoundary></KokoHeadlessProvider>
    </KokoClassNamesProvider>
  );
});
