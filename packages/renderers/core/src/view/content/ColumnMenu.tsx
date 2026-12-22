'use client';
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger, useVariants } from "../ui";
import { useRenderer } from "kokotable/renderers/core";
// 열 머리 메뉴(정렬 · 고정 · 옮기기 · 숨기기 · 그룹 · 집계 · 폭 되돌리기 …) — 항목은 kokotable/renderers/core 레지스트리가 만든다.
import type { Column, Header, RowData, Table } from "@tanstack/react-table";
import type { AggregationSpec, SortSource } from "kokotable/engine";
import { columnHeaderText, useColumnMenu, useTableLabels, type ColumnMenuItemsFn, type MenuAnchor, type MenuPosition } from "kokotable/renderers/core";
import { pointAnchorStyle, useSlotClass } from "../kit";
import { EllipsisVerticalIcon } from "../icons";
import { MenuEntryList, useMenuClose } from "./menuItems";
import { BUILTIN_HEADERS } from "../headers/defaultHeader";

/** 열과 정렬, 그룹, 집계 상태 및 메뉴를 열 위치. */
export interface ColumnMenuProps<T extends RowData> {
  table: Table<T>;
  column: Column<T, unknown>;
  header?: Header<T, unknown>;
  sort?: SortSource;
  grouping?: string[];
  onGroupingChange?: (grouping: string[]) => void;
  aggregation?: AggregationSpec;
  onAggregationChange?: (next: AggregationSpec) => void;
  onOpenFilter?: (column: Column<T, unknown>, table: Table<T>) => void;
  /** 기본 항목(`ctx.defaultItems`)을 손본다 */
  items?: ColumnMenuItemsFn<T>;
  /** 바깥에서 연 자리 — 머리 칸의 ⋮ 단추(요소) 또는 오른쪽 클릭 자리(좌표) */
  anchor?: MenuAnchor | null;
  onAnchorClose?: () => void;
  /** @deprecated 좌표도 anchor로 전달한다. */
  anchorPosition?: MenuPosition | null;
  /** @deprecated onAnchorClose로 전달한다. */
  onAnchorPositionClose?: () => void;
  /** 머리 칸이 단추를 따로 그리면 감춘다 */
  hideButton?: boolean;
  className?: string;
}

function anchorPoint(anchor: { element: HTMLElement | null; position: MenuPosition | null }): MenuPosition {
  if (anchor.position) return anchor.position;
  // 두 판(radix · base)이 같이 받는 닻은 트리거뿐이라, 요소 자리도 그 아래 한 점으로 바꿔 크기 0 트리거를 세운다
  const rect = anchor.element?.getBoundingClientRect();
  return rect ? { top: rect.bottom, left: rect.left } : { top: 0, left: 0 };
}

/** 열 머리의 작업 단추 또는 지정한 위치에 열 메뉴를 연다. */
export function ColumnMenu<T extends RowData>({
  table, column, header, sort, grouping, onGroupingChange, aggregation, onAggregationChange, onOpenFilter, items,
  anchor, onAnchorClose, anchorPosition, onAnchorPositionClose, hideButton = false, className,
}: ColumnMenuProps<T>) {
  const { buttonVariants } = useVariants();
  const labels = useTableLabels();
  const CustomMenu = useRenderer().components.ColumnMenu;
  const slotClass = useSlotClass("columnMenu", { columnId: column.id });
  const menu = useColumnMenu({
    table, column, header, sort, grouping, onGroupingChange, aggregation, onAggregationChange, onOpenFilter, items,
    anchor: anchor ?? anchorPosition ?? null, onAnchorClose: onAnchorClose ?? onAnchorPositionClose,
    builtinHeaders: BUILTIN_HEADERS,
  });
  const { entries, close } = useMenuClose("columnMenu", menu);
  const point = menu.open ? anchorPoint({ element: menu.anchorElement, position: menu.anchorPosition }) : { top: 0, left: 0 };
  return (
    <>
      {!hideButton && (
        <button
          type="button"
          aria-label={`${column.id} ${labels.ui.columnMenu}`}
          aria-haspopup="menu"
          className={buttonVariants({
            variant: "ghost", size: "icon",
            className: "koko-column-menu-button size-6 opacity-40 hover:opacity-100 aria-expanded:opacity-100",
          })}
          aria-expanded={menu.open}
          onClick={(event) => { event.stopPropagation(); menu.openAt(event.currentTarget); }}
        >
          <EllipsisVerticalIcon size={14} />
        </button>
      )}
      {CustomMenu ? menu.open && (
        <CustomMenu
          columnId={column.id} label={columnHeaderText({ column })}
          entries={entries} close={close} anchorElement={menu.anchorElement} anchorPosition={menu.anchorPosition}
          style={slotClass.style} className={slotClass(menu.className, className)}
        />
      ) : (
        <DropdownMenu open={menu.open} onOpenChange={(open) => { if (!open) close(); }}>
          <DropdownMenuTrigger tabIndex={-1} aria-hidden="true" style={pointAnchorStyle(point.left, point.top)} />
          <DropdownMenuContent
            align="start"
            style={slotClass.style} className={slotClass(menu.className, "min-w-48", className)}
            onClick={(event) => event.stopPropagation()}
            onContextMenu={(event) => { event.preventDefault(); event.stopPropagation(); }}
          >
            <MenuEntryList entries={entries} />
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </>
  );
}
