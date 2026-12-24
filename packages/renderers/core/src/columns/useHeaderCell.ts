'use client';
import { useMemo, useState, type DragEvent, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { flexRender, type Header, type RowData, type Table } from "@tanstack/react-table";
import type { ColumnSortState, SortSource } from "../../../../core/src/types/sources";
import { headerMetaOf } from "../../../../core/src/columns/headerMeta";
import { sortSource } from "../../../../core/src/adapters/sources";
import { bundleOfInput, tanstackOf, type TableInput } from "../tableInput";
import { isDisplayColumnId } from "../displayColumnIds";
import { resolveCellAlign, type CellAlign } from "../cellAlign";
import {
  canDropColumn, columnBlockIds, getDraggingColumn, isOrderFixed, liftDropTarget, moveColumnTo, setDraggingColumn,
  type DropSide,
} from "../columnOrder";
import type { Registry } from "../registry";
import { useKokoHeadlessConfig } from "../provider";
import { slotClass } from "../slots";
import type {
  HeaderCapabilities, HeaderContext, HeaderDef, HeaderRenderContext, MenuAnchor,
} from "./headerTypes";
import {
  applyHeaderRules, createHeaderContext, headlessDefaultHeader, headlessHeaderRegistry, resolveHeaderDef,
} from "./defineHeader";
import { explicitWidth, headerGroupPinOffset } from "./pinning";

/** 헤더 드래그의 dataTransfer 키 — 그룹 바도 같은 키를 받아 그룹 기준으로 쓴다 */
export const COLUMN_DRAG_TYPE = "text/koko-column";

/** 끌고 있는 열을 놓을 자리 — 놓을 대상 열 id 와 그 앞 · 뒤. */
export interface ColumnDropTarget {
  /** 놓을 대상 열(또는 묶음) id. */
  id: string;
  /** 대상의 앞 · 뒤. */
  side: DropSide;
}

/** `TableContent renderHeader` 가 받는 것 — 헤더 인스턴스·표와 기본 헤더 내용(`defaultContent`)이다. 돌려준 것이 헤더 내용이 된다. */
export interface RenderHeaderContext<T extends RowData> {
  /** 열 머리글. */
  header: Header<T, unknown>;
  /** 헤더 렌더링에 사용할 표 인스턴스. */
  table?: Table<T>;
  /** 기본 규칙으로 만든 헤더 내용 (`columnDef.header` 렌더 결과) */
  defaultContent: ReactNode;
}

/** `useHeaderCell` 의 입력 — 헤더 칸이 받는 그리기 설정 중 화면 키트와 무관한 것. */
export interface UseHeaderCellOptions<T extends RowData> {
  /** 정렬 소스 — 없으면 `table` 에 준 표 객체의 정렬. */
  sort?: SortSource;
  /** `useKokoTable` 이 준 표(또는 TanStack 표) — 열 메뉴 · 묶음 안내선에 필요하다. 없으면 `header.getContext().table` 로 그리기만 한다. */
  table?: TableInput<T>;
  /** 열 메뉴 표시. 기본 true. 우클릭 메뉴도 같이 꺼진다. */
  enableColumnMenu?: boolean;
  /** 폭을 `<colgroup>` 이 든다 — 켜면 `width` 가 undefined 다. */
  widthFromColgroup?: boolean;
  /** 표 전체가 공유하는 놓을 자리. */
  dropTarget?: ColumnDropTarget | null;
  /** 놓을 자리를 바꾼다. */
  onDropTargetChange?: (next: ColumnDropTarget | null) => void;
  /** 이 칸이 마지막이 아닌 머리 줄(그룹 줄)에 있나 — 그룹 줄에는 폭 조절 손잡이를 두지 않는다. */
  groupHeaderRow?: boolean;
  /** 폭 조절 손잡이를 위로 늘릴 px — 그룹의 맨 오른쪽 잎에만 준다. */
  handleLiftTop?: number;
  /** 입력이나 버튼의 크기 — 헤더 정의에 그대로 넘긴다. */
  size?: "small" | "medium";
  /** 헤더를 끌어 그룹 바에 놓을 수 있게 — 기본은 묶기(`table.options.enableGrouping === true`)와 열 끌기가 둘 다 켜졌을 때. */
  draggableGroup?: boolean;
  /** 헤더를 끌어 열 순서를 바꿀 수 있게 — 기본 Provider `defaults.features.columnDrag`. */
  draggableOrder?: boolean;
  /** 현재 그룹 기준 — 없으면 `table.getState().grouping`. */
  grouping?: string[];
  /** 표 전체 셀 정렬 기본값 — 없으면 Provider `defaults.cellAlign`. */
  cellAlign?: CellAlign;
  /** 헤더 내용 규칙 덮어쓰기 — `defaultContent` 를 감싸거나 대체한다. */
  renderHeader?: (ctx: RenderHeaderContext<T>) => ReactNode;
  /** 이 칸에만 쓸 헤더 정의 — 열의 `header: { label, def }` 와 Provider `headers` 보다 우선. */
  headerDef?: HeaderDef<T>;
  /** 헤더 정의 목록 — 없으면 Provider `headers`. */
  headers?: ReadonlyArray<HeaderDef<T>>;
  /** 화면 키트의 내장 헤더 정의(id 로 찾는 레지스트리와 기본 정의) — 없으면 슬롯 없는 내장 정의. */
  builtinHeaders?: { registry: Registry<HeaderDef<any>>; fallback: HeaderDef<any> };
}

/** 헤더 칸의 끌기 처리기 — 칸 요소에 그대로 펼친다. 끌 수 없으면 처리기가 undefined 다. */
export interface HeaderDragHandlers {
  /** 끌 수 있으면 true, 아니면 undefined(속성을 달지 않는다). */
  draggable: true | undefined;
  /** 끌기 시작 — dataTransfer 에 `COLUMN_DRAG_TYPE` = 열 id 를 싣는다. */
  onDragStart?: (event: DragEvent<HTMLElement>) => void;
  /** 끌기 끝 — 놓을 자리와 끄는 표시를 지운다. */
  onDragEnd?: (event: DragEvent<HTMLElement>) => void;
  /** 끄는 동안 — 놓을 수 있는지 판정하고 앞 · 뒤를 고른다. */
  onDragOver?: (event: DragEvent<HTMLElement>) => void;
  /** 표 밖으로 나갈 때 놓을 자리를 지운다. */
  onDragLeave?: (event: DragEvent<HTMLElement>) => void;
  /** 놓기 — 열 순서를 바꾼다. */
  onDrop?: (event: DragEvent<HTMLElement>) => void;
}

/** 정렬 누름 처리기 — 누르면 정렬, Shift+누름은 정렬 추가, Enter/Space 도 같다. */
export interface HeaderSortHandlers {
  /** 누름 — Shift 면 다중 정렬. */
  onClick: (event: MouseEvent<HTMLElement>) => void;
  /** Enter / Space. */
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
}

/**
 * 헤더 정렬 버튼의 처리기 — 렌더 함수(헤더 슬롯) 안에서도 부를 수 있게 순수 함수다.
 * @param sort - 정렬 소스.
 * @param columnId - 대상 열 id.
 */
export function headerSortHandlers(sort: SortSource | undefined, columnId: string): HeaderSortHandlers {
  return {
    onClick: (event) => sort?.toggleSort(columnId, { multi: event.shiftKey }),
    onKeyDown: (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        sort?.toggleSort(columnId, { multi: event.shiftKey });
      }
    },
  };
}

/** 헤더 칸의 열 메뉴 상태 — 메뉴 부품에 앵커와 닫기를 넘긴다. */
export interface HeaderCellMenu {
  /** 메뉴를 쓸 수 있는가(표 있음 · `enableColumnMenu` · 표시 전용/placeholder 아님). */
  enabled: boolean;
  /** 지금 열린 자리 — 닫혀 있으면 null. */
  anchor: MenuAnchor | null;
  /** 연다 — `enabled` 가 아니면 아무 일도 없다. */
  open: (anchor: MenuAnchor) => void;
  /** 닫는다. */
  close: () => void;
}

/** `useHeaderCell` 의 결과 — 헤더 칸이 그리는 데 필요한 모든 값과 처리기. */
export interface UseHeaderCellReturn<T extends RowData> {
  /** 해석된 헤더 정의. */
  def: HeaderDef<T>;
  /** 헤더 문맥(정렬 상태 포함). */
  headerContext: HeaderContext<T>;
  /** 기능 — 그룹 줄의 손잡이 · placeholder 의 정렬을 뺀 값. 슬롯이 읽는 `renderContext(...).can` 과 같다. */
  can: HeaderCapabilities;
  /** 이 열의 정렬 상태 — 정렬 중이 아니면 null. */
  sortState: ColumnSortState | null;
  /** 다중 정렬 순번(1부터) — 단일이면 null. */
  multiSortIndex: number | null;
  /** `aria-sort` 용 방향 — 정렬 중이 아니면 false. */
  sortDirection: "asc" | "desc" | false;
  /** 정렬할 수 있는가(정렬 소스 있음 · `can.canSort`). */
  sortable: boolean;
  /** 정렬 토글 — Shift 처럼 `multi` 면 정렬 추가. */
  toggleSort: (options?: { multi?: boolean; desc?: boolean }) => void;
  /** 이 열 정렬을 정한다. */
  setSort: (desc: boolean) => void;
  /** 이 열 정렬을 푼다. */
  clearSort: () => void;
  /** 정렬 버튼 처리기(누름 · Enter/Space). */
  sortHandlers: HeaderSortHandlers;
  /** 헤더 정렬 — 표시 전용 열은 center. */
  align: CellAlign;
  /** 표시 전용 열(선택 · 펼침 · 작업 · 번호)인가. */
  isDisplay: boolean;
  /** placeholder(쪼개진 묶음 조각) 칸인가. */
  isPlaceholder: boolean;
  /** 그룹 기준 순서(0부터) — 그룹 기준이 아니면 -1. */
  groupDepth: number;
  /** 그룹 기준 표시 — 그룹 기준이면 단계(1부터)와 접근명. */
  grouped: { level: number; label: string } | null;
  /** 고정 표시 — 잎은 자기 고정, 묶음 칸은 잎이 모두 같은 쪽에 고정됐을 때. */
  pinned: boolean;
  /** 칸에 박을 폭(px) — 내용에 맡길 때 · `widthFromColgroup` 이면 undefined. */
  width: number | undefined;
  /** 폭 조절 손잡이를 그리나. */
  canResize: boolean;
  /** 그룹 바로 끌 수 있나. */
  canDragGroup: boolean;
  /** 열 순서 끌기를 받을 수 있나. */
  canDragOrder: boolean;
  /** 끌 수 있나. */
  canDrag: boolean;
  /** 이 칸을 끄는 중인가. */
  dragging: boolean;
  /** 이 칸에 그릴 안내선 쪽 — 없으면 null. */
  dropSide: DropSide | null;
  /** 칸 요소에 펼칠 끌기 처리기. */
  dragHandlers: HeaderDragHandlers;
  /** 열 메뉴 상태. */
  menu: HeaderCellMenu;
  /** 칸의 `contextmenu` 처리기 — 메뉴가 켜져 있고 아직 처리되지 않은 사건이면 커서 자리에 메뉴를 연다. */
  onContextMenu: (event: MouseEvent<HTMLElement>) => void;
  /** 열의 `header` 를 그린 것(`renderHeader` 적용 후) — placeholder 면 null. */
  content: ReactNode;
  /** 내용 앞 노드(단계 펼치기 단추)를 감쌀 요소에 펼칠 것 — 그 안의 사건이 헤더(정렬 · 끌기 · 메뉴)로 번지지 않게. */
  leadingProps: LeadingProps;
  /** 슬롯 · `render` 가 받는 문맥 — 화면 키트가 만든 기본 내용을 넣어 만든다. */
  renderContext: (defaultContent: ReactNode) => HeaderRenderContext<T>;
  /** 자리 class `koko-header-cell` (+ 고정이면 `koko-pinned`). */
  className: string;
}

/** 내용 앞 노드를 감쌀 요소의 처리기 — 사건 전파를 끊고 끌리지 않는다. */
export interface LeadingProps {
  /** 전파를 끊는다. */
  onMouseOver: (event: { stopPropagation(): void }) => void;
  /** 전파를 끊는다. */
  onMouseMove: (event: { stopPropagation(): void }) => void;
  /** 전파를 끊는다. */
  onMouseOut: (event: { stopPropagation(): void }) => void;
  /** 전파를 끊는다. */
  onMouseDown: (event: { stopPropagation(): void }) => void;
  /** 전파를 끊는다. */
  onPointerDown: (event: { stopPropagation(): void }) => void;
  /** 전파를 끊는다. */
  onClick: (event: { stopPropagation(): void }) => void;
  /** 전파를 끊는다. */
  onContextMenu: (event: { stopPropagation(): void }) => void;
  /** 전파를 끊는다. */
  onDragStart: (event: { stopPropagation(): void }) => void;
  /** 끌리지 않는다. */
  draggable: false;
}

// leading(단계 펼치기 아이콘)의 마우스·포인터 이벤트가 헤더로 번지면 헤더 hover·툴팁·정렬 클릭·드래그가 함께 반응한다
const stop = (event: { stopPropagation(): void }) => event.stopPropagation();
const LEADING_PROPS: LeadingProps = {
  onMouseOver: stop, onMouseMove: stop, onMouseOut: stop, onMouseDown: stop, onPointerDown: stop,
  onClick: stop, onContextMenu: stop, onDragStart: stop, draggable: false,
};

/**
 * 헤더 칸 하나의 상태 — 헤더 정의 해석 · 규칙(`rules`) · 정렬 · 정렬 위치 · 폭 · 고정 · 끌기(열 순서 · 그룹 바) ·
 * 열 메뉴 · 우클릭을 한곳에서 계산한다. 화면 키트는 `<th>` 에 `className` · `dragHandlers` · `onContextMenu` 를 붙이고
 * `renderContext(기본 내용)` 으로 헤더 정의의 `render`/`slots` 를 부른다.
 *
 * 정의 적용 순서: `headerDef` → 열의 `header: { label, def }`(id 또는 정의) → Provider `headers[]` 중 `when` 이 참인 첫 정의 → 기본.
 *
 * @param header - 대상 TanStack 헤더.
 * @param options - 그리기 설정.
 */
export function useHeaderCell<T extends RowData>(
  header: Header<T, unknown>, options: UseHeaderCellOptions<T> = {},
): UseHeaderCellReturn<T> {
  const {
    sort: sortProp, table: tableInput, enableColumnMenu = true, widthFromColgroup = false, dropTarget = null, onDropTargetChange,
    groupHeaderRow = false, handleLiftTop = 0, size, draggableGroup, draggableOrder, grouping, cellAlign,
    renderHeader, headerDef, headers, builtinHeaders,
  } = options;
  const config = useKokoHeadlessConfig();
  const { labels } = config;
  const column = header.column;
  const inputBundle = tableInput ? bundleOfInput(tableInput) : undefined;
  const tableProp = tableInput ? tanstackOf(tableInput) : undefined;
  const sort = sortProp ?? (inputBundle ? sortSource(inputBundle.search, { multi: inputBundle.tanstack.options.enableMultiSort }) : undefined);
  const table = tableProp ?? header.getContext().table;
  const rule = headerMetaOf(column.columnDef);
  const isDisplay = isDisplayColumnId(column.id);
  const resizingEnabled = !!table.options.enableColumnResizing;
  const [menuAnchor, setMenuAnchor] = useState<MenuAnchor | null>(null);

  // ── 헤더 정의 해석 ──
  const baseCtx = createHeaderContext<T>({ header, column, table, sort, labels });
  const def = headerDef ?? resolveHeaderDef(
    baseCtx, (headers ?? config.headers) as ReadonlyArray<HeaderDef<T>>,
    builtinHeaders?.registry ?? headlessHeaderRegistry, builtinHeaders?.fallback ?? headlessDefaultHeader,
  );
  const rawCan = applyHeaderRules(baseCtx, def);

  // 머리 끌기는 열 끌기 기능(`features.columnDrag`) 하나가 켠다 — 그룹 바로 끌어 묶기도 묶기(`features.group`)와 함께 그때만
  const dragOn = draggableOrder ?? config.defaults.features?.columnDrag ?? true;
  const canDragGroup = (draggableGroup ?? (table.options.enableGrouping === true && dragOn))
    && !isDisplay && !header.isPlaceholder && rawCan.canGroup;
  // 그룹 헤더도 끌 수 있다 — 그룹 간 이동은 **그룹 헤더를 끄는 것**이고, 그러면 leaf 블록이 통째로
  // 움직여 헤더가 쪼개지지 않는다. placeholder(쪼개진 조각)는 여전히 끌 수 없다.
  const canDragOrder = dragOn
    && !isOrderFixed(column) && !header.isPlaceholder
    && !(table.getState().grouping ?? []).includes(column.id);
  const canDrag = canDragGroup || canDragOrder;
  /**
   * 이 칸이 안내선을 그려야 하나 — 놓을 대상 자신이거나, 그 블록의 **가장자리 잎**이면 그린다.
   * 둘이 세로로 같은 자리라 선이 머리 두 줄을 관통해 한 줄로 보인다.
   */
  const dropSide: DropSide | null = useMemo(() => {
    if (!dropTarget) return null;
    if (dropTarget.id === column.id) return dropTarget.side;
    if (!tableProp) return null;
    const block = columnBlockIds(tableProp, dropTarget.id);
    if (block.length < 2) return null;
    const edge = dropTarget.side === "before" ? block[0] : block[block.length - 1];
    return edge === column.id ? dropTarget.side : null;
  }, [dropTarget, column.id, tableProp]);
  const setDropTarget = onDropTargetChange ?? (() => {});
  const [dragging, setDragging] = useState(false);
  // 그룹 줄에는 손잡이를 두지 않는다 — 아래 잎의 손잡이가 위로 늘어나 그 자리를 맡는다
  const canResize = resizingEnabled && rawCan.canResize && !groupHeaderRow;
  /**
   * placeholder 칸에는 정렬·고정 표시를 두지 않는다.
   *
   * placeholder 는 **문구 없이** 아래 잎 자리를 채우는 조각인데 `header.column` 은 그 잎이라
   * `getCanSort()` 가 참이다. 그대로 두면 빈 칸 한가운데에 화살표만 떠서, 아래 잎과 한 칸으로 읽히게 하려고
   * 테두리까지 지운 것과 어긋난다. 묶음 깊이가 고르지 않을 때(품목은 1단, 분기별은 2단) 생긴다.
   */
  const canSort = rawCan.canSort && !header.isPlaceholder;
  // 그룹 줄의 손잡이·placeholder 의 정렬 표시를 없애려면 슬롯이 읽는 `can` 까지 바꿔야 한다
  const can = rawCan.canResize === canResize && rawCan.canSort === canSort ? rawCan : { ...rawCan, canResize, canSort };
  // 그룹 헤더에서도 메뉴를 연다 — 항목은 `columnGroup.*`(그룹 숨기기·고정) 만 남는다.
  // placeholder(쪼개진 조각)는 제외 — 같은 그룹이 두 번 그려진 자리라 조작의 대상이 아니다
  const showMenu = !!tableProp && enableColumnMenu && !isDisplay && !header.isPlaceholder;
  const width = widthFromColgroup ? undefined : explicitWidth(column, table);
  const align: CellAlign = isDisplay ? "center" : (rule.headerAlign ?? resolveCellAlign(column.columnDef, cellAlign ?? config.defaults.cellAlign));

  const rawContent = header.isPlaceholder ? null : flexRender(column.columnDef.header, header.getContext());
  const content = renderHeader ? renderHeader({ header, table, defaultContent: rawContent }) : rawContent;
  // 그룹 기준 컬럼이면 라벨 옆에 작은 표시 — 동작은 없고 "지금 그룹핑 중" 만 알린다
  const groupingState = grouping ?? table.getState().grouping ?? [];
  const groupDepth = isDisplay ? -1 : groupingState.indexOf(column.id);
  const grouped = groupDepth >= 0 ? { level: groupDepth + 1, label: labels.ui.groupedIndicator(groupDepth + 1) } : null;

  const openMenu = (anchor: MenuAnchor) => { if (showMenu) setMenuAnchor(anchor); };
  const renderContext = (defaultContent: ReactNode): HeaderRenderContext<T> => ({
    ...baseCtx,
    can,
    defaultContent,
    align,
    handleLiftTop,
    menuEnabled: showMenu,
    openMenu,
    size,
  });

  // 묶음 칸(윗줄)은 열의 `getIsPinned()` 가 잎 하나만 고정돼도 참이라, 이 칸에 걸린 잎이 모두 같은 쪽에 고정됐을 때만 — sticky 와 같은 판정
  const pinned = header.subHeaders.length > 0 && !header.isPlaceholder
    ? !!headerGroupPinOffset(header)
    : !!column.getIsPinned();
  const state = baseCtx.sortState;

  const dragHandlers: HeaderDragHandlers = {
    draggable: canDrag || undefined,
    onDragStart: canDrag ? (event) => {
      event.dataTransfer.effectAllowed = "copyMove";
      event.dataTransfer.setData(COLUMN_DRAG_TYPE, column.id);
      // dragover 에서 getData 가 비어 있는 브라우저가 있어 원본 id 를 밖에도 둔다
      setDraggingColumn(column.id);
      setDragging(true);
    } : undefined,
    onDragEnd: canDrag ? () => {
      setDraggingColumn(null);
      setDropTarget(null);
      setDragging(false);
    } : undefined,
    onDragOver: canDragOrder ? (event) => {
      if (!Array.from(event.dataTransfer.types ?? []).includes(COLUMN_DRAG_TYPE)) return;
      // **끄는 동안** 판정한다 — `preventDefault` 를 안 하면 브라우저가 not-allowed 커서를 띄운다
      // 전역 ref 가 주 경로다. `getData` 는 브라우저에 따라 dragover 에서 빈 문자열이라 폴백으로만 쓴다
      const sourceId = getDraggingColumn() || event.dataTransfer.getData(COLUMN_DRAG_TYPE);
      if (!sourceId) return;
      const targetId = liftDropTarget(table, sourceId, column.id);
      if (!canDropColumn(table, sourceId, targetId)) {
        setDropTarget(null);
        return;
      }
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      // 앞/뒤는 **놓을 대상 블록**의 가운데로 가른다 — 포인터가 아래 줄 잎에 있어도 블록 기준이어야 한다
      // `CSS.escape` 는 jsdom 에 없고 컬럼 id 에 따옴표가 들어갈 수도 있다 — 셀렉터를 만들지 않고 훑는다
      const owner = Array.from(
        event.currentTarget.closest("table")?.querySelectorAll<HTMLElement>("th[data-column-id]") ?? [],
      ).find((cell) => cell.dataset.columnId === targetId) ?? null;
      const rect = (owner ?? event.currentTarget).getBoundingClientRect();
      const side: DropSide = event.clientX < rect.left + rect.width / 2 ? "before" : "after";
      if (dropTarget?.id !== targetId || dropTarget.side !== side) setDropTarget({ id: targetId, side });
    } : undefined,
    onDragLeave: canDragOrder ? (event) => {
      if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
      // 다른 헤더로 넘어가는 중이면 그쪽 dragover 가 곧 덮어쓴다 — 표 밖으로 나갈 때만 지운다
      const next = event.relatedTarget as Node | null;
      if (next && event.currentTarget.closest("table")?.contains(next)) return;
      setDropTarget(null);
    } : undefined,
    onDrop: canDragOrder ? (event) => {
      const sourceId = event.dataTransfer.getData(COLUMN_DRAG_TYPE) || getDraggingColumn() || "";
      const targetId = liftDropTarget(table, sourceId, column.id);
      const side = dropTarget?.id === targetId ? dropTarget.side : null;
      setDropTarget(null);
      setDraggingColumn(null);
      // drop 의 판정은 방어선으로 그대로 둔다
      if (!sourceId || !side || !canDropColumn(table, sourceId, targetId)) return;
      event.preventDefault();
      moveColumnTo(table, sourceId, targetId, side);
    } : undefined,
  };

  const onContextMenu = (event: MouseEvent<HTMLElement>) => {
    if (!showMenu || event.defaultPrevented) return;
    event.preventDefault();
    setMenuAnchor({ top: event.clientY, left: event.clientX });
  };

  const columnId = column.id;
  return {
    def,
    headerContext: baseCtx,
    can,
    sortState: state,
    multiSortIndex: baseCtx.multiSortIndex,
    sortDirection: state ? (state.desc ? "desc" : "asc") : false,
    sortable: can.canSort && !!sort,
    toggleSort: (opts) => sort?.toggleSort(columnId, opts),
    setSort: (desc) => sort?.toggleSort(columnId, { desc }),
    clearSort: () => sort?.clearSort(columnId),
    sortHandlers: headerSortHandlers(sort, columnId),
    align,
    isDisplay,
    isPlaceholder: header.isPlaceholder,
    groupDepth,
    grouped,
    pinned,
    width,
    canResize,
    canDragGroup,
    canDragOrder,
    canDrag,
    dragging,
    dropSide,
    dragHandlers,
    menu: { enabled: showMenu, anchor: menuAnchor, open: openMenu, close: () => setMenuAnchor(null) },
    onContextMenu,
    content,
    leadingProps: LEADING_PROPS,
    renderContext,
    className: slotClass("headerCell", { pinned }),
  };
}
