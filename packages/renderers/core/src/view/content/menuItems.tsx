'use client';
import { replaceable } from "../replaceable";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "../ui";
// 화면의 한 점(오른쪽 클릭 자리)에 뜨는 메뉴 — 행 · 그룹 행 · 열 머리가 함께 쓴다.
// 항목 해석(숨김 · 구분선 · 라벨)은 kokotable/renderers/core 의 `useContextMenu` 가 하고 여기서는 그리기만 한다.
import { useEffect, useRef } from "react";
import type { MenuEntry, MenuItemSpec, MenuPosition, UseContextMenuReturn } from "kokotable/renderers/core";
import { resolveMenuEntries, useContextMenu, useRenderer } from "kokotable/renderers/core";
import { pointAnchorStyle, useSlotClass, useTableSlots } from "../kit";

// 항목 선택과 팝업 닫기가 연이어 와도 한 번만 알린다. 숨기기 항목은 열 자체를 없앨 수 있다.
export function useMenuClose(slot: "contextMenu" | "columnMenu", menu: {
  open: boolean; entries: MenuEntry[]; close: () => void; anchorPosition?: MenuPosition | null; anchorElement?: HTMLElement | null; position?: MenuPosition | null;
}) {
  const onClose = useTableSlots()?.[slot]?.onClose;
  const closed = useRef(!menu.open);
  useEffect(() => {
    if (menu.open) closed.current = false;
  }, [menu.open, menu.anchorElement, menu.anchorPosition?.left, menu.anchorPosition?.top, menu.position?.left, menu.position?.top]);

  const finish = (action: () => void) => {
    if (closed.current) return;
    closed.current = true;
    action();
    onClose?.();
  };
  return {
    close: () => finish(menu.close),
    entries: menu.entries.map(entry => entry.divider ? entry : {
      ...entry, onSelect: () => finish(entry.onSelect),
    }),
  };
}

/** 메뉴 줄 목록 — 구분선 또는 항목. 항목의 누름이 뒤의 행(선택 · 그룹 펼침)으로 번지지 않게 끊고 부른다 */
export const MenuEntryList = replaceable("MenuEntryList", function MenuEntryList({ entries }: { entries: MenuEntry[] }) {
  const renderer = useRenderer();
  return (
    <>
      {entries.map((entry) => (entry.divider ? (
        <DropdownMenuSeparator key={entry.key} />
      ) : (
        <DropdownMenuItem
          {...renderer.slot("menuItem", { disabled: entry.disabled })}
          key={entry.key}
          data-menu-key={entry.key}
          disabled={entry.disabled}
          onClick={(event) => { event.stopPropagation(); entry.onSelect(); }}
        >
          {entry.icon}
          {entry.label}
        </DropdownMenuItem>
      )))}
    </>
  );
});

/** 이미 해석된 메뉴(`useRowContextMenu().contextMenu`)를 그 자리에 그린다 */
export const PointMenu = replaceable("PointMenu", function PointMenu({ menu, slot = "contextMenu", className }: {
  menu: UseContextMenuReturn; slot?: "contextMenu" | "columnMenu"; className?: string;
}) {
  const slotClass = useSlotClass(slot);
  const { entries, close } = useMenuClose(slot, menu);
  const position: MenuPosition = menu.position ?? { top: 0, left: 0 };
  return (
    <DropdownMenu open={menu.open} onOpenChange={(open) => { if (!open) close(); }}>
      <DropdownMenuTrigger tabIndex={-1} aria-hidden="true" style={pointAnchorStyle(position.left, position.top)} />
      <DropdownMenuContent
        align="start"
        style={slotClass.style} className={slotClass(menu.className, "min-w-44", className)}
        // 포털 안의 사건도 React 트리로는 행을 거친다 — 행 클릭 · 행 메뉴로 번지지 않게
        onClick={(event) => event.stopPropagation()}
        onContextMenu={(event) => { event.preventDefault(); event.stopPropagation(); }}
      >
        <MenuEntryList entries={entries} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
});

/** 커서 자리에 뜨는 메뉴 — 위치 · 항목 · 문맥을 받는다. `position` 이 null 이면 닫힘 */
export interface ContextMenuProps<Ctx> {
  position: MenuPosition | null; items: Array<MenuItemSpec<Ctx>>; ctx: Ctx; onClose: () => void; className?: string;
}

/** 지정한 좌표에 열거나 닫는 메뉴. */
export const ContextMenu = replaceable("ContextMenu", function ContextMenu<Ctx>({ position, items, ctx, onClose, className }: ContextMenuProps<Ctx>) {
  const menu = useContextMenu({ position, items, ctx, onClose });
  return <PointMenu menu={menu} className={className} />;
});

/** 실제 메뉴에 표시할 항목과 실행할 때 사용할 문맥. */
export interface MenuItemListProps<Ctx> {
  items: Array<MenuItemSpec<Ctx>>;
  ctx: Ctx;
  onPick?: () => void;
}

/** 메뉴 안에서 구분선과 실행 가능한 항목을 표시한다. */
export const MenuItemList = replaceable("MenuItemList", function MenuItemList<Ctx>({ items, ctx, onPick }: MenuItemListProps<Ctx>) {
  return <MenuEntryList entries={resolveMenuEntries(items, ctx, onPick)} />;
});
