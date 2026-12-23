// ── 헤더 정의 ──
export type {
  HeaderAlign, HeaderContext, HeaderCapabilities, HeaderRenderContext, HeaderSlot, HeaderSlots, HeaderRules, HeaderDef,
  HeaderDefMeta, MenuPosition, MenuAnchor,
} from "./headerTypes";
export {
  defineHeader, headerDefOf, resolveHeaderDef, applyHeaderRules, createHeaderContext,
  headlessDefaultHeader, headlessCompactHeader, headlessHeaderRegistry,
} from "./defineHeader";

// ── 헤더 칸 ──
export { useHeaderCell, headerSortHandlers, COLUMN_DRAG_TYPE } from "./useHeaderCell";
export type {
  UseHeaderCellOptions, UseHeaderCellReturn, HeaderDragHandlers, HeaderSortHandlers, HeaderCellMenu, LeadingProps,
  ColumnDropTarget, RenderHeaderContext,
} from "./useHeaderCell";

// ── 열 메뉴 · 행 메뉴 ──
export {
  headlessColumnMenuDefs, headlessColumnMenuRegistry, COLUMN_MENU_GROUP, columnHeaderText, withMenuIcons,
} from "../menus/columnMenu";
export type { ColumnMenuCtx, ColumnMenuItemDef, ColumnMenuPatch } from "../menus/columnMenu";
export {
  headlessRowMenuDefs, headlessRowMenuRegistry, ROW_MENU_GROUP, rowCopyText, visibleRowActions, resolveRowActionMenuItems,
} from "../menus/rowMenu";
export type { GroupRowCtx, RowMenuCtx, RowMenuItemDef, RowMenuPatch } from "../menus/rowMenu";
export {
  createColumnMenuCtx, defaultColumnMenuItems, createRowMenuCtx, defaultRowMenuItems, defaultGroupRowMenuItems,
  visibleMenuItems, resolveMenuEntries,
} from "./menuItems";
export type {
  ColumnMenuContext, ColumnMenuItem, ColumnMenuItemsContext, ColumnMenuItemsFn, RowMenuContext, RowMenuItem,
  RowMenuItemsFn, RowMenuTarget, MenuEntry, BuiltinHeaders,
} from "./menuItems";
export { useColumnMenu, isElementAnchor } from "./useColumnMenu";
export type { UseColumnMenuOptions, UseColumnMenuReturn } from "./useColumnMenu";
export { useContextMenu, useRowContextMenu } from "./useContextMenu";
export type {
  UseContextMenuOptions, UseContextMenuReturn, UseRowContextMenuOptions, UseRowContextMenuReturn, RowContextMenuState,
} from "./useContextMenu";
export type { KokoHeadlessMenus, KokoHeadlessMenusInput } from "../provider";

// ── 표시 · 고정 · 폭 · 정렬 ──
export { useColumnVisibility, columnHeaderLabel } from "./useColumnVisibility";
export type {
  UseColumnVisibilityOptions, UseColumnVisibilityReturn, ColumnVisibilityItem,
} from "./useColumnVisibility";
export {
  useColumnPinning, columnPinOffset, headerGroupPinOffset, explicitWidth, useNarrowPins, ROW_TONE_VAR,
} from "./pinning";
export type { UseColumnPinningReturn, PinOffset, PinOffsets, PinnableHeader } from "./pinning";
export { useResizeWidth, clampWidth, useColumnResize, columnResizeHandlers } from "./resize";
export type {
  UseResizeWidthOptions, ResizeHandleBinding, UseColumnResizeReturn, ColumnResizeHandlers,
} from "./resize";
export { useSortControl } from "./useSortControl";
export type {
  UseSortControlOptions, UseSortControlReturn, SortCandidate, SortControlEntry,
} from "./useSortControl";
