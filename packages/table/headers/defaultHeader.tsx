'use client';
import { replaceable } from "../replaceable";
import { cn } from "../../renderers/core/src/elements/controls";
// 공통 화면의 내장 헤더 정의 — 자리(내용 · 정렬 화살표 · 고정 표시 · 메뉴 단추 · 폭 손잡이)마다 기본 그림.
// 앱은 열의 `header: { label, def }` 나 Provider `headers` 로 자리 일부만 바꾼다(규칙 해석은 kokotable/renderers/core).
import type { ReactNode, HTMLAttributes } from "react";
import type { RowData } from "@tanstack/react-table";
import {
  useRenderer, columnHeaderText, columnResizeHandlers, createRegistry, defineHeader, headerSortHandlers, isDisplayColumnId,
  type BuiltinHeaders, type HeaderAlign, type HeaderDef, type HeaderRenderContext, type HeaderSlots,
} from "kokotable/renderers/core";
import { titleWhenCut } from "../kit";
import { ArrowDownIcon, ChevronsUpDownIcon, EllipsisIcon, PinIcon } from "../icons";

function MenuButton({ ctx }: { ctx: HeaderRenderContext<unknown> }) {
  // 키트 단추(테두리 있는 꼴)를 쓰지 않는다 — 열마다 상자가 서면 머리 줄이 시끄럽다. 흐리게 두고 올리거나 초점이 오면 짙게
  return (
    <button
      type="button"
      aria-label={`${columnHeaderText(ctx)} ${ctx.labels.ui.columnMenu}`}
      aria-haspopup="menu"
      className="koko-column-menu-button -mr-1 ml-0.5 inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent p-0 text-muted-foreground opacity-50 hover:bg-accent hover:text-foreground hover:opacity-100 focus-visible:opacity-100 aria-expanded:opacity-100"
      onClick={(event) => { event.stopPropagation(); ctx.openMenu(event.currentTarget); }}
    >
      <EllipsisIcon size={16} />
    </button>
  );
}

function SortButton({ children, title, className, onClick, onKeyDown }: HTMLAttributes<HTMLElement>) {
  const Trigger = useRenderer().components.Button;
  if (Trigger) {
    return <Trigger type="button" title={title} className={className} onClick={onClick} onKeyDown={onKeyDown}>{children}</Trigger>;
  }
  return (
    <span role="button" tabIndex={0} title={title} className={className} onClick={onClick} onKeyDown={onKeyDown}>
      {children}
    </span>
  );
}

const JUSTIFY: Record<HeaderAlign, string> = { left: "justify-start", center: "justify-center", right: "justify-end" };

function headerTooltipOf<T extends RowData>(ctx: HeaderRenderContext<T>): string | undefined {
  const tip = (ctx.column.columnDef.meta as { headerTooltip?: unknown } | undefined)?.headerTooltip;
  return typeof tip === "string" && tip ? tip : undefined;
}

/** 정렬 화살표 — 정렬 전에는 흐린 양방향, 정렬 중이면 방향과 다중 정렬 순번 */
export const SortIndicator = replaceable("SortIndicator", function SortIndicator({ ctx }: { ctx: HeaderRenderContext<unknown> }) {
  const { sortState, multiSortIndex } = ctx;
  return (
    // 좁은 열에서는 정렬 전의 흐린 화살표가 먼저 줄어 열 이름에 자리를 내준다
    <span className={cn("koko-sort-indicator ml-1 inline-flex items-center text-muted-foreground", sortState ? "shrink-0" : "min-w-0 shrink-9999 overflow-hidden")} aria-hidden="true">
      {sortState ? (
        <ArrowDownIcon size={14} className={cn("text-foreground transition-transform", !sortState.desc && "rotate-180")} />
      ) : (
        <ChevronsUpDownIcon size={15} className="shrink-0 group-hover/sort:text-foreground" />
      )}
      {multiSortIndex !== null && <span className="text-[10px] tabular-nums">{multiSortIndex}</span>}
    </span>
  );
});

/** 글자로 준 열 이름 — 좁으면 말줄임으로 자르고, 올려 보면 다 읽힌다. 앱이 그린 내용은 그대로 둔다 */
export function HeaderText({ children }: { children: ReactNode }) {
  if (typeof children !== "string") return children;
  return <span className="min-w-0 truncate" onMouseEnter={event => titleWhenCut(event.currentTarget)}>{children}</span>;
}

/** 머리글의 내용, 정렬, 고정, 메뉴와 크기 조절 부품. */
export const defaultHeaderSlots: HeaderSlots<unknown> = {
  content: (ctx) => {
    const tooltip = headerTooltipOf(ctx);
    if (!tooltip || ctx.header.isPlaceholder) return ctx.defaultContent;
    return <span title={tooltip} className="min-w-0 truncate underline decoration-dotted underline-offset-4">{ctx.defaultContent}</span>;
  },
  sortIndicator: (ctx) => (ctx.can.canSort && ctx.sort ? <SortIndicator ctx={ctx} /> : null),
  // 사용자가 풀 수 없는 고정과 다단 머리의 빈 칸에는 표시하지 않는다
  pinIndicator: (ctx) => (ctx.column.getIsPinned() && ctx.can.canPin && !ctx.header.isPlaceholder ? (
    <PinIcon
      size={12}
      aria-label={ctx.labels.ui.unpin}
      className={cn("koko-pin-indicator mr-1 text-muted-foreground", ctx.column.getIsPinned() === "right" && "-scale-x-100")}
    />
  ) : null),
  menuTrigger: (ctx) => ctx.menuEnabled ? <MenuButton ctx={ctx} /> : null,
  resizeHandle: (ctx) => {
    if (!ctx.can.canResize) return null;
    const { column, header } = ctx;
    return (
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={ctx.labels.ui.resizeHandle(columnHeaderText(ctx))}
        aria-valuenow={column.getSize()}
        {...columnResizeHandlers(header)}
        // 다단 머리에서는 위 줄 높이만큼 끌어올려 두 줄에 걸친 막대 하나로 보이게 한다
        style={ctx.handleLiftTop ? { top: -ctx.handleLiftTop, zIndex: 5 } : undefined}
        className={cn(
          "koko-resize-handle absolute top-0 right-0 bottom-0 w-1.5 cursor-col-resize touch-none select-none",
          "hover:bg-primary/50 active:bg-primary/70 focus-visible:bg-primary focus-visible:outline-none",
          column.getIsResizing() && "bg-primary/70",
        )}
      />
    );
  },
};

/**
 * 열 머리 문맥과 선택한 부품으로 머리를 그린다.
 * `ownContent` 를 주면 그것이 이름 자리에 서고 정렬은 화살표만 맡는다 — 이름 자체가 단추인 머리(피벗의 들어가기)용.
 */
export function renderDefaultHeader<T extends RowData>(
  ctx: HeaderRenderContext<T>, slots: HeaderSlots<T>, ownContent?: ReactNode,
): ReactNode {
  const { sort, column, align } = ctx;
  const sortable = ctx.can.canSort && !!sort;
  // 열 설명 툴팁이 있으면 정렬 안내를 겹쳐 띄우지 않는다 — 설명이 앞선다
  // 안내는 Shift 로 더하는 법이라, 한 열로만 정렬하는 표에는 붙이지 않는다
  const sortHint = headerTooltipOf(ctx) || ctx.sort?.multi === false ? undefined : ctx.labels.ui.sortHint;
  // 표시 전용 열의 머리는 단추라 말줄임으로 자르면 아이콘이 밀린다
  const display = isDisplayColumnId(column.id);
  const clip = display ? "" : "overflow-hidden";
  const content = ownContent === undefined ? slots.content(ctx) : null;
  const body = <>{display ? content : <HeaderText>{content}</HeaderText>}{slots.sortIndicator(ctx)}</>;
  const handlers = headerSortHandlers(sort, column.id);
  return (
    <>
      <div className={cn("flex min-w-0 items-center", JUSTIFY[align ?? "left"])}>
        {slots.pinIndicator(ctx)}
        {ownContent !== undefined && <span className="min-w-0 overflow-hidden text-ellipsis">{ownContent}</span>}
        {sortable ? (
          <SortButton
            title={sortHint}
            className={cn(
              "koko-header-sort group/sort inline-flex min-w-0 cursor-pointer items-center select-none hover:text-foreground/80",
              "rounded-sm focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
              clip,
              // 이름 없이 화살표만 있는 정렬 단추도 누를 만한 크기로
              ownContent !== undefined && "min-h-6 min-w-6 justify-center",
            )}
            onClick={handlers.onClick}
            onKeyDown={handlers.onKeyDown}
          >
            {body}
          </SortButton>
        ) : (
          <span className={cn("inline-flex min-w-0 items-center", clip)}>{body}</span>
        )}
        {slots.menuTrigger(ctx)}
      </div>
      {slots.resizeHandle(ctx)}
    </>
  );
}

/** 정렬과 메뉴, 폭 조절을 포함하는 기본 열 머리. */
export const defaultHeader: HeaderDef<unknown> = defineHeader({ id: "default", slots: defaultHeaderSlots, render: renderDefaultHeader });

/** 촘촘한 머리 — 메뉴 단추 · 폭 손잡이 · 고정 표시를 뺀다 */
export const compactHeader: HeaderDef<unknown> = defineHeader({
  id: "compact",
  slots: { menuTrigger: () => null, resizeHandle: () => null, pinIndicator: () => null },
});

/** 기본 머리와 축약 머리를 이름으로 찾는 레지스트리. */
export const headerRegistry = createRegistry<HeaderDef<unknown>>([defaultHeader, compactHeader]);

/** `useHeaderCell` · `useColumnMenu` 의 `builtinHeaders` — 머리 칸과 열 메뉴가 같은 정의를 보게 */
export const BUILTIN_HEADERS: BuiltinHeaders = { registry: headerRegistry, fallback: defaultHeader };

/** 정의의 빈 자리를 기본 그림으로 채운다 */
export function materializeHeader<T extends RowData>(def: HeaderDef<T>): {
  render: NonNullable<HeaderDef<T>["render"]>; slots: HeaderSlots<T>;
} {
  const slots = { ...(defaultHeaderSlots as HeaderSlots<T>), ...def.slots };
  return { render: def.render ?? renderDefaultHeader, slots };
}
