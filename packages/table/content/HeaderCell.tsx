'use client';
import { TableHead } from "../ui";
import { cn } from "../../renderers/core/src/elements/controls";
import { useTableSlots, resolveSlotValue } from "../kit";
// 열 머리 칸 — 정렬 · 폭 조절 · 끌어 옮기기(놓을 자리 세로선) · 열 메뉴 · 오른쪽 클릭 메뉴. 상태는 `useHeaderCell`.
import { useState, type CSSProperties, type ReactNode } from "react";
import type { Column, Header, RowData, Table } from "@tanstack/react-table";
import { headerMetaOf, type AggregationSpec, type SortSource } from "kokotable/engine";
import {
  columnPinOffset, headerGroupPinOffset, useHeaderCell, useRenderer,
  type CellAlign, type ColumnDropTarget, type ColumnMenuItemsFn, type HeaderDef, type PinOffsets, type RenderHeaderContext,
} from "kokotable/renderers/core";
import { useSlotClass } from "../kit";
import { LayersIcon } from "../icons";
import { ColumnMenu } from "./ColumnMenu";
import { HeaderText, BUILTIN_HEADERS, materializeHeader } from "../headers/defaultHeader";

/** 열 머리와 고정 위치, 정렬, 너비, 메뉴 설정. */
export interface HeaderCellProps<T extends RowData> {
  header: Header<T, unknown>;
  sort?: SortSource;
  table?: Table<T>;
  enableColumnMenu?: boolean;
  stickyHeader?: boolean;
  /** 다단 머리에서 이 줄의 sticky top(px) */
  stickyTop?: number;
  widthFromColgroup?: boolean;
  dropTarget?: ColumnDropTarget | null;
  onDropTargetChange?: (next: ColumnDropTarget | null) => void;
  groupHeaderRow?: boolean;
  handleLiftTop?: number;
  /** 묶음 경계 세로선을 이 칸 오른쪽에 긋는다 */
  boundary?: boolean | string;
  /** 밀도의 칸 좌우 여백(px) */
  paddingX?: number;
  resizeHandleVisibility?: "hover" | "always";
  draggableGroup?: boolean;
  draggableOrder?: boolean;
  columnMenuItems?: ColumnMenuItemsFn<T>;
  grouping?: string[];
  onGroupingChange?: (grouping: string[]) => void;
  aggregation?: AggregationSpec;
  onAggregationChange?: (next: AggregationSpec) => void;
  onOpenFilter?: (column: Column<T, unknown>, table: Table<T>) => void;
  renderHeader?: (ctx: RenderHeaderContext<T>) => ReactNode;
  headerDef?: HeaderDef<T>;
  /** 좁은 자리에서 붙여 둘 고정 열 — 없으면 고정한 그대로 */
  pins?: PinOffsets;
  /** 내용 앞 노드 — 단계 펼치기 단추 */
  leading?: ReactNode;
  cellAlign?: CellAlign;
  cellProps?: import("react").ThHTMLAttributes<HTMLTableCellElement>;
  className?: string;
}

const ALIGN_CLASS = { left: "text-left", center: "text-center", right: "text-right" } as const;

/** 정렬·메뉴·끌기·크기 변경 동작을 제공하는 표 머리 칸. */
export function HeaderCell<T extends RowData>({
  header, sort, table: tableProp, enableColumnMenu = true, stickyHeader = true, stickyTop = 0, widthFromColgroup = false,
  dropTarget = null, onDropTargetChange, groupHeaderRow = false, handleLiftTop = 0, boundary = false, paddingX,
  resizeHandleVisibility = "hover", draggableGroup, draggableOrder, columnMenuItems, grouping, onGroupingChange,
  aggregation, onAggregationChange, onOpenFilter, renderHeader, headerDef, pins, leading, cellAlign, className, cellProps,
}: HeaderCellProps<T>) {
  const CustomHead = useRenderer().components.HeaderCell;
  const Head = CustomHead ?? TableHead;
  const column = header.column;
  const slotClass = useSlotClass("headerCell", {
    columnId: column.id, pinned: !!column.getIsPinned(), sorted: !!column.getIsSorted(),
  });
  const table = tableProp ?? header.getContext().table;
  const { className: headerClass, style: headerStyle, ...attrs } =
    resolveSlotValue(useTableSlots<T>()?.headerCell, { header, column, table }) ?? {};
  const { onFocusCapture } = { ...cellProps, ...attrs };
  const cell = useHeaderCell(header, {
    sort, table: tableProp, enableColumnMenu, widthFromColgroup, dropTarget, onDropTargetChange, groupHeaderRow,
    handleLiftTop, size: "small", draggableGroup, draggableOrder, grouping, cellAlign, renderHeader, headerDef,
    builtinHeaders: BUILTIN_HEADERS,
  });
  const { def, isDisplay, canResize, canDrag, dragging, dropSide, width, align, grouped, menu } = cell;
  const { render, slots } = materializeHeader(def);
  // 메뉴는 이 칸에 처음 초점이 오거나 처음 열 때 만들고 그 뒤로 둔다(닫히는 움직임과 초점 되돌리기를 메뉴가 맡는다).
  // 초점에서 미리 만드는 까닭: 메뉴는 자기가 있을 때 눌린 키만 알아서, 키보드로 열면 첫 항목에 초점을 두는 일이 첫 번에 빠진다
  // 앱이 그린 머리 칸은 초점 처리기를 넘기지 않을 수 있어 처음부터 둔다
  const [menuMounted, setMenuMounted] = useState(!!CustomHead);
  if (menu.anchor && !menuMounted) setMenuMounted(true);

  const groupedMark = grouped ? (
    <span title={grouped.label} aria-label={grouped.label} data-grouped-indicator={grouped.level} className="ml-1 inline-flex shrink-0 text-primary/80">
      <LayersIcon size={12} />
    </span>
  ) : null;
  // 표시 열(맨 앞 펼침 열)에 단계 펼치기가 오면 그 자리를 대신한다 — 그룹핑 중 상세 '모두 펼치기' 와 둘이 서지 않게
  const defaultContent = leading && isDisplay ? leading : leading || groupedMark ? (
    <>
      {leading && <span className="mr-1 inline-flex shrink-0 align-middle" {...cell.leadingProps}>{leading}</span>}
      <HeaderText>{cell.content}</HeaderText>
      {groupedMark}
    </>
  ) : cell.content;

  // 고정 칸은 sticky 라 바탕이 불투명해야 하고, 묶음 칸(윗줄)은 아래 잎이 모두 같은 쪽에 고정됐을 때 따라간다
  const pin = pins ? pins.get(column.id) : columnPinOffset(column);
  const groupPin = pin || pins ? undefined : headerGroupPinOffset(header);
  const inset = isDisplay && paddingX !== undefined
    ? `var(--koko-cell-px, ${paddingX}px)` : "var(--koko-cell-px, var(--koko-header-px, 8px))";
  const style: CSSProperties = {
    width, minWidth: width, maxWidth: canResize ? width : undefined,
    paddingLeft: inset, paddingRight: inset,
    ...(stickyHeader ? { position: "sticky", top: stickyTop, zIndex: 2 } : null),
    ...(pin ? { position: "sticky", top: stickyTop, zIndex: 3, [pin.side]: pin.offset } : null),
    ...(groupPin ? { position: "sticky", top: stickyTop, zIndex: 3, [groupPin.side]: groupPin.offset } : null),
    textAlign: align,
    ...(boundary ? {
      borderRightWidth: 1, borderRightStyle: "solid",
      borderRightColor: typeof boundary === "string" ? boundary : "var(--border,var(--color-border))",
    } : null),
    ...(pin?.boundary ? { boxShadow: `inset ${pin.side === "left" ? -1 : 1}px 0 0 var(--border,var(--color-border))` } : null),
  };
  const drag = cell.dragHandlers;
  // 화면 읽기 프로그램이 열 이름만 읽게 — 없으면 메뉴 단추 · 폭 손잡이의 글까지 이름에 붙는다. 앱이 그린 머리는 그 내용에 맡긴다
  const name = headerMetaOf(column.columnDef).headerText ?? (typeof cell.content === "string" ? cell.content : undefined);

  return (
    <Head
      aria-label={header.isPlaceholder ? undefined : name}
      {...cellProps}
      {...attrs}
      colSpan={header.colSpan}
      data-column-id={column.id}
      data-header-def={def.id}
      aria-sort={cell.sortDirection === "asc" ? "ascending" : cell.sortDirection === "desc" ? "descending" : undefined}
      draggable={drag.draggable}
      data-dragging={dragging || undefined}
      data-drop-side={dropSide ?? undefined}
      onDragStart={drag.onDragStart}
      onDragEnd={drag.onDragEnd}
      onDragOver={drag.onDragOver}
      onDragLeave={drag.onDragLeave}
      onDrop={drag.onDrop}
      onContextMenu={cell.onContextMenu}
      onFocusCapture={(event) => { onFocusCapture?.(event); setMenuMounted(true); }}
      style={{ ...style, ...slotClass.style, ...cellProps?.style, ...headerStyle }}
      className={slotClass(
        cell.className, cellProps?.className, headerClass,
        "group/header relative aria-[sort]:text-foreground",
        ALIGN_CLASS[align],
        // 묶이지 않은 열의 위 줄 빈 칸은 아래 선을 지워 위아래 한 칸으로 읽히게 한다
        groupHeaderRow && header.isPlaceholder ? "border-b-0" : "border-b border-border",
        canDrag && "cursor-grab",
        dragging && "opacity-50",
        boundary && "border-r border-r-foreground/25",
        canResize && !boundary && resizeHandleVisibility === "always"
          && "after:pointer-events-none after:absolute after:top-2 after:right-0 after:bottom-2 after:w-px after:bg-border",
        className,
      )}
    >
      {render(cell.renderContext(defaultContent), slots)}
      {dropSide && (
        <span
          aria-hidden="true"
          className={cn("pointer-events-none absolute top-0 bottom-0 z-[4] w-[3px] rounded-sm bg-primary", dropSide === "before" ? "-left-px" : "-right-px")}
        />
      )}
      {menu.enabled && menuMounted && (
        <ColumnMenu
          table={table}
          column={column}
          header={header}
          sort={sort}
          grouping={grouping}
          onGroupingChange={onGroupingChange}
          aggregation={aggregation}
          onAggregationChange={onAggregationChange}
          onOpenFilter={onOpenFilter}
          items={columnMenuItems}
          hideButton
          anchor={menu.anchor}
          onAnchorClose={menu.close}
        />
      )}
    </Head>
  );
}
