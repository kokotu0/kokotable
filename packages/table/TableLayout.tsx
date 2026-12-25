'use client';
import { replaceable } from "./replaceable";
import { Badge, useVariants } from "./ui";
import { cn } from "../renderers/core/src/elements/controls";
import { useSyncExternalStore, type ReactNode } from "react";
import {
  resolveToolbarLayout, slotClass, useCollapsibleFilter, useFilterPanelWidth, useResizeWidth, useTableLabels,
  resolveSurroundDensity, useTableDefaults, type Density,
} from "kokotable/renderers/core";
import { ResizeHandle } from "./layout/ResizeHandle";
import { TableSlotsProvider, type KokoTableSlotProps, useSlotClass } from "./kit";
import { ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon, ChevronUpIcon, FilterIcon } from "./icons";

const NARROW_QUERY = "(max-width: 639px)";

function subscribeNarrow(onChange: () => void) {
  const media = window.matchMedia(NARROW_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

/** 좁은 화면(Tailwind sm 아래)인가 — 서버 렌더와 첫 렌더는 넓은 화면으로 본다(수화 불일치를 막으려고) */
export function useIsNarrow(): boolean {
  return useSyncExternalStore(subscribeNarrow, () => window.matchMedia(NARROW_QUERY).matches, () => false);
}

/** 두 레이아웃이 함께 받는 props — 구역(필터 · 본문 · 쪽 나눔)과 툴바 슬롯. */
export interface TableLayoutProps {
  filter?: ReactNode;
  content: ReactNode;
  pagination?: ReactNode;
  title?: ReactNode;
  toolbar?: ReactNode;
  spacing?: number;
  toolbarGutter?: number;
  density?: Density;
  toolbarLeft?: ReactNode;
  toolbarRight?: ReactNode;
  /** 툴바 위 한 줄 — 프리셋 막대처럼 표 전체에 걸치는 것 */
  header?: ReactNode;
  /** 툴바를 맨 위(`top`) 또는 필터 아래 표 바로 위(`aboveContent`)에 둔다 */
  toolbarPlacement?: "top" | "aboveContent";
  /** 바깥이 준 높이를 채우고 표 안에서만 스크롤한다 — 부모가 높이를 정해야 한다 */
  fillHeight?: boolean;
  slotProps?: Pick<KokoTableSlotProps, "root" | "toolbar" | "filter">;
  className?: string;
}

/** 필터 접기 — 두 레이아웃이 같이 받는다 */
export interface CollapsibleFilterProps {
  collapsible?: boolean;
  collapsed?: boolean;
  defaultCollapsed?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
  activeCount?: number;
  filterTitle?: ReactNode;
  collapsedSummary?: ReactNode;
  storageKey?: string;
  keepFilterMounted?: boolean;
}

function CountBadge({ count }: { count?: number }) {
  if (!count) return null;
  return <Badge className="h-5 min-w-5 justify-center rounded-full px-1.5 text-[11px] tabular-nums">{count}</Badge>;
}


function filterPadding(density?: Density) {
  const value = resolveSurroundDensity(density).filterPadding;
  return typeof value === "string" ? value : value * 8;
}

function spacingUnit(value?: number) {
  return value === undefined ? undefined : `${value * 0.5}rem`;
}

/** 제목과 좌우 동작 영역을 배치한다. */
export const ToolbarRow = replaceable("ToolbarRow", function ToolbarRow({ title, left, right, layout, density }: {
  title?: ReactNode; left?: ReactNode; right?: ReactNode; layout: ReturnType<typeof resolveToolbarLayout>; density?: Density;
}) {
  const toolbarClass = useSlotClass("toolbar");
  const titleClass = useSlotClass("title");
  return (
    <div style={{
      paddingTop: spacingUnit(layout.paddingTop),
      rowGap: density && spacingUnit(resolveSurroundDensity(density).toolbarRowGap),
      ...toolbarClass.style,
    }} className={toolbarClass(layout.className, "flex flex-wrap items-center justify-between gap-x-3 gap-y-2")}>
      <div className="flex min-w-0 flex-auto items-center gap-3">
        {title && <h2 style={titleClass.style} className={titleClass("koko-title", "min-w-0 truncate text-lg font-semibold")}>{title}</h2>}
        {left && <div className="flex min-w-0 flex-auto items-center gap-2">{left}</div>}
      </div>
      {right && <div className="flex shrink-0 items-center gap-2">{right}</div>}
    </div>
  );
});

// ── 위 필터 ──

/** 표 위에 놓는 검색 조건과 본문 배치 설정. */
export interface TopFilterLayoutProps extends TableLayoutProps, CollapsibleFilterProps {}

/** 필터 / 본문 / 쪽 나눔을 세로로 쌓는다. `collapsible` 이면 필터 틀 머리를 눌러 접는다. */
export const TopFilterLayout = replaceable("TopFilterLayout", function TopFilterLayout(props: TopFilterLayoutProps) {
  return <TableSlotsProvider value={props.slotProps}><TopFilterLayoutBody {...props} /></TableSlotsProvider>;
});

function TopFilterLayoutBody(props: TopFilterLayoutProps) {
  const { buttonVariants } = useVariants();
  const {
    filter, content, pagination, title, toolbarLeft, toolbarRight, header, toolbarPlacement = "top", spacing, toolbarGutter,
    fillHeight = false, collapsible = false, activeCount, className,
  } = props;
  const right = toolbarRight ?? props.toolbar;
  const defaults = useTableDefaults();
  const density = props.density ?? defaults.density;
  const padding = density || collapsible ? filterPadding(density) : 0;
  const rootClass = useSlotClass("root");
  const filterClass = useSlotClass("filter");
  const narrow = useIsNarrow();
  const fold = useCollapsibleFilter({ ...props, isNarrow: narrow });
  const toolbar = resolveToolbarLayout({
    title, left: toolbarLeft, right, spacing, toolbarGutter, placement: toolbarPlacement, hasFilter: !!filter,
  });
  const toolbarRow = toolbar.visible
    ? <ToolbarRow title={title} left={toolbarLeft} right={right} layout={toolbar} density={density} />
    : null;

  return (
    <div style={{ gap: 12, ...rootClass.style, ...(spacing === undefined ? {} : { gap: spacingUnit(spacing) }) }} className={rootClass(slotClass("root"), "flex flex-col gap-4", fillHeight && "min-h-0 flex-1", className)}>
      {header}
      {!toolbar.aboveContent && toolbarRow}
      {filter && (
        <section
          style={{ padding: collapsible ? undefined : padding, ...filterClass.style }} className={filterClass(
            fold.className, "bg-card text-card-foreground", collapsible && "rounded-lg border",
            // 필터 구역 부품(FilterArea · SearchBar)을 모두 비우면 빈 상자 · 여백을 남기지 않는다
            !collapsible && "p-3 empty:hidden has-[>[data-koko-filter-stack]:empty]:hidden", fillHeight && "max-h-[50%] shrink-0 overflow-auto",
          )}
        >
          {collapsible && (
            <div
              onClick={fold.toggle}
              className={cn(
                "flex cursor-pointer items-center justify-between gap-2 px-3 py-2 select-none hover:bg-muted/50",
                !fold.collapsed && "border-b",
              )}
            >
              <div className="flex min-w-0 items-center gap-2">
                <FilterIcon className="text-muted-foreground" />
                <span className="text-sm font-medium whitespace-nowrap">{fold.filterTitle}</span>
                <CountBadge count={activeCount} />
                {fold.collapsed && (
                  <span className="truncate text-sm text-muted-foreground" data-testid="koko-collapsed-summary">{fold.summary}</span>
                )}
              </div>
              <button
                type="button"
                aria-label={fold.toggleLabel}
                aria-expanded={!fold.collapsed}
                className={buttonVariants({ variant: "ghost", size: "icon", className: "size-7" })}
                onClick={(event) => { event.stopPropagation(); fold.toggle(); }}
              >
                {fold.collapsed ? <ChevronDownIcon /> : <ChevronUpIcon />}
              </button>
            </div>
          )}
          {collapsible
            ? <div hidden={fold.collapsed} style={{ padding }} className="p-3">{!fold.collapsed || fold.keepPanelAlive ? filter : null}</div>
            : filter}
        </section>
      )}
      <div className={cn(fillHeight && "flex min-h-0 flex-1 flex-col")}>
        {toolbar.aboveContent && toolbarRow && <div style={{ marginBottom: spacingUnit(toolbar.aboveContentGap) }}>{toolbarRow}</div>}
        {content}
      </div>
      {pagination}
    </div>
  );
}

// ── 옆 필터 ──

/** 본문 옆에 두는 필터의 폭과 접힘 상태. */
export interface SideFilterLayoutProps extends TableLayoutProps, CollapsibleFilterProps {
  /** 패널 폭(px) @default 280 */
  filterWidth?: number;
  /**
   * 접었을 때의 세로 탭 폭(px).
   * @default 44
   */
  collapsedWidth?: number;
  /**
   * 접고 펼 때 폭을 부드럽게 바꿀지. 좁은 화면에서는 쓰지 않는다.
   * @default false
   */
  collapseTransition?: boolean;
  /** 패널 자리 @default "right" */
  filterPosition?: "left" | "right";
  /** 안쪽 변을 끌어 폭을 바꾼다 */
  resizable?: boolean;
  /**
   * 끌어 줄일 수 있는 가장 좁은 폭(px).
   * @default 200
   */
  minWidth?: number;
  /**
   * 끌어 넓힐 수 있는 가장 넓은 폭(px).
   * @default 640
   */
  maxWidth?: number;
  /** 폭이 바뀔 때마다 — 끄는 동안에도 부른다. */
  onFilterWidthChange?: (width: number) => void;
}

/** 필터를 옆 패널로 뺀다 — 접으면 세로 탭, 좁은 화면에서는 가로 막대. */
export const SideFilterLayout = replaceable("SideFilterLayout", function SideFilterLayout(props: SideFilterLayoutProps) {
  return <TableSlotsProvider value={props.slotProps}><SideFilterLayoutBody {...props} /></TableSlotsProvider>;
});

function SideFilterLayoutBody(props: SideFilterLayoutProps) {
  const { buttonVariants } = useVariants();
  const {
    filter, content, pagination, title, toolbarLeft, toolbarRight, header, toolbarPlacement = "top", spacing, toolbarGutter,
    fillHeight = false, filterWidth = 280, filterPosition = "right", collapsible = false, resizable = false,
    minWidth = 200, maxWidth = 640, onFilterWidthChange, storageKey, activeCount, className,
  } = props;
  const ui = useTableLabels().ui;
  const right = toolbarRight ?? props.toolbar;
  const defaults = useTableDefaults();
  const density = props.density ?? defaults.density;
  const padding = density || collapsible ? filterPadding(density) : 0;
  const rootClass = useSlotClass("root");
  const filterClass = useSlotClass("filter");
  const narrow = useIsNarrow();
  const fold = useCollapsibleFilter({ ...props, isNarrow: narrow });
  const panel = useFilterPanelWidth({ filterWidth, minWidth, maxWidth, resizable, storageKey, onFilterWidthChange });
  const grip = useResizeWidth({
    width: panel.width, min: minWidth, max: maxWidth, reversed: filterPosition === "right",
    onChange: panel.onResize, onDragEnd: panel.onResizeEnd,
  });
  const left = filterPosition === "left";

  const collapsedTab = narrow ? (
    <button
      type="button"
      aria-label={ui.filterExpand}
      aria-expanded={false}
      onClick={() => fold.setCollapsed(false)}
      className={buttonVariants({ variant: "outline", size: "sm", className: "w-full justify-start gap-2" })}
    >
      <FilterIcon />
      {fold.filterTitle}
      <CountBadge count={activeCount} />
    </button>
  ) : (
    <button
      type="button"
      aria-label={ui.filterExpand}
      aria-expanded={false}
      title={ui.filterExpand}
      style={{ width: props.collapsedWidth }}
      onClick={() => fold.setCollapsed(false)}
      className="flex min-h-40 w-11 shrink-0 flex-col items-center gap-2 self-stretch rounded-lg border bg-card py-2 text-muted-foreground hover:bg-muted/50"
    >
      {left ? <ChevronRightIcon /> : <ChevronLeftIcon />}
      <FilterIcon />
      <CountBadge count={activeCount} />
      <span className="text-xs tracking-wider whitespace-nowrap [writing-mode:vertical-rl]">{fold.filterTitle}</span>
    </button>
  );

  const expanded = (
    <section
      style={{ width: narrow ? undefined : panel.width, padding, ...filterClass.style }} className={filterClass(
        fold.className, "relative w-full shrink-0 rounded-lg border bg-card p-3 text-card-foreground",
        !grip.isDragging && "transition-[width] duration-200",
        fillHeight && "max-h-full overflow-auto",
      )}
    >
      {resizable && <ResizeHandle {...grip} position={left ? "right" : "left"} label={ui.filterPanelResize} />}
      <div
        onClick={collapsible ? () => fold.setCollapsed(true) : undefined}
        className={cn(
          "mb-2 flex items-center justify-between border-b pb-2",
          collapsible && "-mx-1 cursor-pointer rounded-md px-1 select-none hover:bg-muted/50",
        )}
      >
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium">{fold.filterTitle}</span>
          <CountBadge count={activeCount} />
        </div>
        {collapsible && (
          <button
            type="button"
            aria-label={ui.filterCollapse}
            aria-expanded
            onClick={(event) => { event.stopPropagation(); fold.setCollapsed(true); }}
            className={buttonVariants({ variant: "ghost", size: "icon", className: "size-7" })}
          >
            {narrow ? <ChevronUpIcon /> : left ? <ChevronLeftIcon /> : <ChevronRightIcon />}
          </button>
        )}
      </div>
      {filter}
    </section>
  );

  // 접힌 동안에도 패널을 같은 자리에 둔다 — 자리가 바뀌면 React 가 다시 만들어 입력 상태가 사라진다
  const panelContents = filter && (
    <>
      {fold.collapsed && collapsedTab}
      {(!fold.collapsed || fold.keepPanelAlive) && (
        <div hidden={fold.collapsed} className={fold.collapsed ? "hidden" : "contents"}>{expanded}</div>
      )}
    </>
  );

  const sidePanel = props.collapseTransition && !narrow && panelContents ? (
    <div data-testid="koko-filter-pane" className="flex shrink-0 overflow-clip" style={{
      width: fold.collapsed ? props.collapsedWidth ?? 44 : panel.width,
      transition: grip.isDragging ? undefined : "width 200ms ease",
    }}>{panelContents}</div>
  ) : panelContents;

  const toolbar = resolveToolbarLayout({
    title, left: toolbarLeft, right, spacing, toolbarGutter, placement: toolbarPlacement, side: true,
  });
  const toolbarRow = toolbar.visible
    ? <ToolbarRow title={title} left={toolbarLeft} right={right} layout={toolbar} density={density} />
    : null;

  return (
    <div style={{ gap: 12, ...rootClass.style, ...(spacing === undefined ? {} : { gap: spacingUnit(spacing) }) }} className={rootClass(slotClass("root"), "flex flex-col gap-4", fillHeight && "min-h-0 flex-1", className)}>
      {header}
      {!toolbar.aboveContent && toolbarRow}
      <div style={{ gap: spacingUnit(spacing) }} className={cn("flex flex-col gap-4 md:flex-row", fillHeight ? "min-h-0 flex-1 items-stretch" : "md:items-start")}>
        {left && sidePanel}
        <div className={cn("flex w-full min-w-0 flex-1 flex-col", fillHeight && "min-h-0")}>
          {toolbar.aboveContent && toolbarRow && <div style={{ marginBottom: spacingUnit(toolbar.aboveContentGap) }}>{toolbarRow}</div>}
          {content}
          {pagination}
        </div>
        {!left && sidePanel}
      </div>
    </div>
  );
}
