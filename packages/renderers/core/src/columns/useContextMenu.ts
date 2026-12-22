'use client';
import { useCallback, useState, type MouseEvent } from "react";
import type { Row, RowData, Table } from "@tanstack/react-table";
import type { MenuItemSpec } from "../menus/menuSpec";
import type { Registry } from "../registry";
import type { GroupRowCtx, RowMenuItemDef } from "../menus/rowMenu";
import { useKokoHeadlessConfig } from "../provider";
import { slotClassName } from "../slots";
import type { MenuPosition } from "./headerTypes";
import {
  createRowMenuCtx, defaultRowMenuItems, resolveMenuEntries,
  type MenuEntry, type RowMenuContext, type RowMenuItem, type RowMenuItemsFn,
} from "./menuItems";

/** `useContextMenu` 의 입력 — 커서 위치(null 이면 닫힘)·항목·항목 문맥·닫기. */
export interface UseContextMenuOptions<Ctx> {
  /** 커서 위치. null 이면 닫힘. */
  position: MenuPosition | null;
  /** 메뉴 항목 목록. */
  items: Array<MenuItemSpec<Ctx>>;
  /** 항목 콜백에 넘길 문맥. */
  ctx: Ctx;
  /** 메뉴를 닫는다 — 항목을 누른 뒤에도 부른다. */
  onClose: () => void;
}

/** `useContextMenu` 의 결과 — 열림 · 위치 · 그릴 줄 · 자리 class. */
export interface UseContextMenuReturn {
  /** 열려 있는가. */
  open: boolean;
  /** 메뉴를 띄울 화면 좌표 — 닫혀 있으면 null. */
  position: MenuPosition | null;
  /** 그릴 줄 — 구분선 또는 항목(누르면 동작 뒤 닫힘). */
  entries: MenuEntry[];
  /** 닫기. */
  close: () => void;
  /** 자리 class `koko-context-menu`. */
  className: string;
}

/**
 * 커서 위치에 뜨는 우클릭 메뉴의 상태 — 항목을 그릴 줄로 굳히고 누르면 닫는다.
 * 화면 키트는 `position` 에 판을 띄우고 `entries` 를 그린다.
 *
 * @param options - 위치 · 항목 · 문맥 · 닫기.
 */
export function useContextMenu<Ctx>({ position, items, ctx, onClose }: UseContextMenuOptions<Ctx>): UseContextMenuReturn {
  return {
    open: !!position,
    position,
    entries: resolveMenuEntries(items, ctx, onClose),
    close: onClose,
    className: slotClassName("contextMenu"),
  };
}

/** `useRowContextMenu` 의 입력 — 표 · 항목 손질 함수 · (선택) 행 메뉴 레지스트리. */
export interface UseRowContextMenuOptions<T extends RowData> {
  /** 표 인스턴스 — 닫혀 있을 때의 빈 문맥에 쓴다. */
  table: Table<T>;
  /** 기본 항목을 받아 손본 항목을 돌려준다 (`TableContent rowMenuItems`). */
  rowMenuItems?: RowMenuItemsFn<T>;
  /** 행 메뉴 레지스트리 — 없으면 Provider `menus.row`. */
  registry?: Registry<RowMenuItemDef<any>>;
}

/** 우클릭으로 연 행 메뉴 하나 — 위치 · 문맥 · 항목. */
export interface RowContextMenuState<T extends RowData> {
  /** 커서 위치. */
  position: MenuPosition;
  /** 행 메뉴 문맥(기본 항목 포함). */
  ctx: RowMenuContext<T>;
  /** 보일 항목. */
  items: Array<RowMenuItem<T>>;
}

/** `useRowContextMenu` 의 결과 — 열린 메뉴 상태, 여는 사건 처리기, 닫기, 그릴 줄. */
export interface UseRowContextMenuReturn<T extends RowData> {
  /** 열린 메뉴 — 닫혀 있으면 null. */
  menu: RowContextMenuState<T> | null;
  /**
   * 행 · 그룹 행의 `contextmenu` 처리기 — 항목이 없거나 이미 처리된 사건이면 아무 일도 하지 않는다.
   * 정체성이 문구 · 레지스트리 · 손질 함수가 바뀔 때만 바뀌어 행 메모를 깨지 않는다.
   */
  openRowMenu: (
    event: MouseEvent<HTMLElement>, target: { row?: Row<T>; table: Table<T>; group?: GroupRowCtx<T> },
  ) => void;
  /** 닫기. */
  close: () => void;
  /** 그릴 줄과 자리 class (`useContextMenu` 결과). */
  contextMenu: UseContextMenuReturn;
  /** 그리는 부품에 넘길 문맥 — 닫혀 있으면 빈 문맥. */
  ctx: RowMenuContext<T>;
}

/**
 * 행 우클릭 메뉴 — 말단 행은 행 복사, 그룹 행은 펼치기 · 접기 · 단계 펼치기. 레지스트리를 해석하고
 * `rowMenuItems` 가 마지막으로 손본다. 항목이 없으면 브라우저 메뉴를 막지 않는다.
 *
 * @param options - 표 · 항목 손질 · 레지스트리.
 */
export function useRowContextMenu<T extends RowData>({
  table, rowMenuItems, registry,
}: UseRowContextMenuOptions<T>): UseRowContextMenuReturn<T> {
  const config = useKokoHeadlessConfig();
  const labels = config.labels;
  const rowRegistry = registry ?? config.menus.row;
  const [menu, setMenu] = useState<RowContextMenuState<T> | null>(null);
  const openRowMenu = useCallback((
    event: MouseEvent<HTMLElement>, partial: { row?: Row<T>; table: Table<T>; group?: GroupRowCtx<T> },
  ) => {
    if (event.defaultPrevented) return;
    const defaultItems = defaultRowMenuItems(partial, labels, rowRegistry);
    const ctx: RowMenuContext<T> = { ...createRowMenuCtx(partial, labels), defaultItems };
    const items = rowMenuItems ? rowMenuItems(ctx) : defaultItems;
    if (items.length === 0) return;
    event.preventDefault();
    event.stopPropagation();
    setMenu({ position: { top: event.clientY, left: event.clientX }, ctx, items });
  }, [labels, rowRegistry, rowMenuItems]);
  const close = useCallback(() => setMenu(null), []);
  const ctx = menu?.ctx ?? { ...createRowMenuCtx({ table }, labels), defaultItems: [] };
  const contextMenu = useContextMenu({ position: menu?.position ?? null, items: menu?.items ?? [], ctx, onClose: close });
  return { menu, openRowMenu, close, contextMenu, ctx };
}
