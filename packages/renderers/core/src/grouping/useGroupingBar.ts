'use client';
import { useRef, useState, type DragEvent, type RefObject } from "react";
import type { RowData } from "@tanstack/react-table";
import { flattenColumnDefs, isGroupableColumn } from "../../../../core/src/columns/read";
import type { TableColumnDefs } from "../../../../core/src/types/column";
import { columnKey } from "../../../../core/src/filters/deriveOperators";
import { getDraggingColumn } from "../columns/columnOrder";
import { DEFAULT_UI_LABELS } from "../labels";
import { groupingTransformName, type GroupingTransform } from "../../../../core/src/grouping/transforms";
import { useTableLabels } from "../provider";
import { slotClass } from "../slots";

/**
 * 헤더 셀·그룹 칩이 드래그할 때 `dataTransfer` 에 싣는 MIME 키.
 *
 * `HeaderCell` 의 `draggableGroup` 이 같은 키로 컬럼 id 를 싣는다 — 바는 이 키만
 * 보고 "그룹으로 추가할 컬럼" 인지 판단하므로, 다른 드래그(텍스트·파일)는 무시된다.
 */
export const GROUP_DRAG_COLUMN_TYPE = "text/koko-column";
/** 바 안의 칩을 끌 때 함께 싣는 출발 인덱스 — 있으면 "순서 변경" 이다 */
export const GROUP_DRAG_INDEX_TYPE = "text/koko-group-index";

/** 그룹 불가 컬럼을 놓았을 때의 기본(한국어) 문구 — 화면에는 Provider 의 `labels.ui.groupRejected` 가 나간다 */
export const GROUP_REJECTED_MESSAGE = DEFAULT_UI_LABELS.groupRejected;

/** 그룹 후보 컬럼 — id 와 표시 이름. */
export interface GroupingCandidate {
  /** 컬럼 id */
  id: string;
  /** 표시 이름 (`filterLabel` → 글자 `header` → id) */
  label: string;
}

function headerLabel<T extends RowData>(column: TableColumnDefs<T>[number], id: string): string {
  const header = column.filterLabel ?? column.header;
  return typeof header === "string" ? header : id;
}

/** 그룹으로 묶을 수 있는 컬럼 목록 — 판정은 `isGroupableColumn` 하나라 열 머리 메뉴·머리 끌기와 같은 답을 낸다
 * @param columns - 컬럼 정의.
 */
export function groupingCandidates<T extends RowData>(columns: TableColumnDefs<T>): GroupingCandidate[] {
  const list: GroupingCandidate[] = [];
  for (const column of flattenColumnDefs(columns)) {
    const id = columnKey(column);
    if (!id || !isGroupableColumn(column)) continue;
    list.push({ id, label: headerLabel(column, id) });
  }
  return list;
}

/** `from` 의 항목을 빼서 `to` 위치에 넣은 새 배열
 * @param list - 원래 배열.
 * @param from - 뺄 위치.
 * @param to - 넣을 위치.
 */
export function reorderList<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved!);
  return next;
}

/** 드래그 중 상태 — 무엇을 끌고 있고, 어느 틈(gap)에 놓일지 */
interface DragState {
  /** 칩 순서 변경이면 출발 인덱스, 헤더에서 끌어온 컬럼이면 null */
  fromIndex: number | null;
  /** 끌고 있는 컬럼 id (헤더 드래그는 dragover 시점에 모른다 — 브라우저가 값을 숨긴다) */
  columnId: string | null;
  /** 놓일 틈. `grouping.length` 면 맨 뒤 */
  dropIndex: number | null;
  /** 놓을 수 없는 것(그룹 불가 컬럼·외부 드래그)인가 */
  rejected: boolean;
  /** 바 위에 드래그가 올라와 있는가 (헤더 드래그 포함) */
  over: boolean;
}

const IDLE: DragState = { fromIndex: null, columnId: null, dropIndex: null, rejected: false, over: false };

/** 그룹핑 바의 상태 이름 — `data-drag-state` 값이자 바탕색을 고르는 키 */
export type GroupingBarDragState = "rejected" | "dragging" | "grouped" | "empty";

/** `useGroupingBar` 의 입력 — `GroupingBar` 의 props 와 같다. */
export interface UseGroupingBarOptions<T extends RowData> {
  /** 상위 → 하위 순서의 그룹 컬럼 */
  grouping: string[];
  /** 바뀐 그룹 열 ID 목록을 받는다 */
  onChange: (grouping: string[]) => void;
  /** 그룹 후보 컬럼 */
  columns: TableColumnDefs<T>;
  /** 그룹핑이 꺼져 있을 때 힌트 문구 — 기본은 `labels.ui.groupingPlaceholder` */
  placeholder?: string;
  /** 드래그 조작 (기본 true). 키보드 조작(좌우·제거·추가)은 이 값과 무관하게 늘 된다 */
  enableDrag?: boolean;
  /** 열마다 지금 쓰는 묶는 단위 — 칩에 `주문일 · 월` 처럼 붙인다 */
  transforms?: Readonly<Record<string, GroupingTransform>>;
}

/** 그룹 칩 하나 — 상위부터 센 순서·이름과 이동·제거·끌기. */
export interface GroupingBarGroup {
  /** 컬럼 id */
  id: string;
  /** 컬럼 이름 */
  label: string;
  /** 0 부터 센 순서 */
  index: number;
  /** 칩 글 — `"1. 채널"` */
  text: string;
  /** 왼쪽(상위)으로 옮길 수 있는가 */
  canMoveLeft: boolean;
  /** 오른쪽(하위)으로 옮길 수 있는가 */
  canMoveRight: boolean;
  /** 한 칸 상위로 */
  moveLeft: () => void;
  /** 한 칸 하위로 */
  moveRight: () => void;
  /** 그룹에서 뺀다 */
  remove: () => void;
  /** 「상위로」 단추 접근명 */
  moveLeftLabel: string;
  /** 「하위로」 단추 접근명 */
  moveRightLabel: string;
  /** 지금 이 칩을 끌고 있는가 (흐리게 보인다) */
  isDragSource: boolean;
  /** 칩 요소를 받는 ref — 놓일 틈을 커서 x 로 계산할 때 칩 위치를 읽는다 */
  ref: (element: HTMLElement | null) => void;
  /** 칩에 펼칠 끌기 속성 — 끌기가 꺼져 있으면 `draggable: false` 만 */
  dragProps: {
    draggable: boolean;
    onDragStart?: (event: DragEvent) => void;
    onDragEnd?: (event: DragEvent) => void;
  };
}

/** `useGroupingBar` 가 돌려주는 것. */
export interface UseGroupingBarReturn {
  /** 바 class — `koko-grouping-bar` */
  className: string;
  /** 바 접근명 (`labels.ui.groupingBar`) — `role="group"` 과 함께 */
  ariaLabel: string;
  /** 바 요소 ref — 칩을 바 안에서 놓았는지 rect 로 판정한다 */
  barRef: RefObject<HTMLDivElement | null>;
  /** 바에 펼칠 끌어 놓기 처리기 */
  barHandlers: {
    onDragOver: (event: DragEvent) => void;
    onDragLeave: (event: DragEvent) => void;
    onDrop: (event: DragEvent) => void;
  };
  /** 상태 이름 — `data-drag-state` 로 단다 */
  dragState: GroupingBarDragState;
  /** 그룹이 하나라도 있는가 */
  isGrouped: boolean;
  /** 무언가 끌고 있는가 (칩 또는 헤더) */
  dragging: boolean;
  /** 놓을 수 없는 것을 놓았는가 */
  rejected: boolean;
  /** 칩 순서를 바꾸는 중인가 */
  reordering: boolean;
  /** 틈 `gap` 에 놓일 차례인가 (강조 선) */
  isDropTarget: (gap: number) => boolean;
  /** 틈 `gap` 이 끌고 있는 칩 바로 옆인가 (놓아도 이동이 아님 — 점선) */
  isBesideSource: (gap: number) => boolean;
  /** 힌트 글 — 거부 문구 · 끌기 안내 · 빈 바 안내, 없으면 `""` */
  hint: string;
  /** 힌트 성격 — 오류 · 끌기 중 · 보통 */
  hintTone: "error" | "active" | "idle";
  /** 그룹 칩 (상위 → 하위) */
  groups: GroupingBarGroup[];
  /** 아직 묶지 않은 후보 컬럼 — 추가 메뉴의 항목 */
  addable: GroupingCandidate[];
  /** 맨 뒤에 그룹을 더한다 */
  add: (id: string) => void;
  /** 추가 단추 접근명 (`labels.ui.groupAdd`) */
  addLabel: string;
  /** 추가 단추 안내 — 남은 후보가 없으면 `groupNoMoreColumns` */
  addTooltip: string;
  /** 추가 메뉴가 붙을 요소 — 닫혀 있으면 `null` */
  addMenuAnchor: HTMLElement | null;
  /** 추가 메뉴를 연다 */
  openAddMenu: (anchor: HTMLElement) => void;
  /** 추가 메뉴를 닫는다 */
  closeAddMenu: () => void;
  /** 순서를 바꾼다 */
  reorder: (from: number, to: number) => void;
  /** 모두 해제 */
  clear: () => void;
  /** 모두 해제 단추 글 (`labels.ui.clearAll`) */
  clearLabel: string;
  /** 「상위로」 안내 (`groupMoveUpHint`) */
  moveLeftHint: string;
  /** 「하위로」 안내 (`groupMoveDownHint`) */
  moveRightHint: string;
  /** 컬럼 id → 이름 (후보가 아니어도 전체 열에서 찾는다) */
  labelOf: (id: string) => string;
}

/**
 * 그룹 기준 바의 상태 — 그룹 컬럼 추가·제거·**순서 변경**과 HTML5 끌어 놓기.
 *
 * 순서가 곧 계층이라 제거보다 순서 이동이 더 중요한 조작이다. 끌기는 세 가지다:
 * 1. 칩 → 바 안 다른 틈: 순서 변경
 * 2. 헤더(`GROUP_DRAG_COLUMN_TYPE`) → 바: 그룹 추가 — 그룹 불가 컬럼이면 거부 상태
 * 3. 칩 → 바 밖: 해제 (`dragend` 의 `dropEffect === "none"` 판정)
 *
 * @param options - 그룹 컬럼·변경 콜백·후보 컬럼·끌기 여부.
 */
export function useGroupingBar<T extends RowData>({
  grouping, onChange, columns, placeholder: placeholderProp, enableDrag = true, transforms,
}: UseGroupingBarOptions<T>): UseGroupingBarReturn {
  const ui = useTableLabels().ui;
  const placeholder = placeholderProp ?? ui.groupingPlaceholder;
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const [drag, setDrag] = useState<DragState>(IDLE);
  // 바 안에서 drop 이 실제로 처리됐는지 — dragend 에서 "밖에 놓았다" 를 판정할 때 본다
  const droppedInsideRef = useRef(false);
  const chipRefs = useRef<Map<number, HTMLElement>>(new Map());
  const barRef = useRef<HTMLDivElement | null>(null);

  const all = groupingCandidates(columns);
  // 칩 라벨은 후보가 아니라 **전체 열**에서 찾는다 — 어느 경로로 묶였든(앱이 grouping 을 직접 넣었든) id 로 새지 않게
  const labelOf = (id: string) => {
    const column = flattenColumnDefs(columns).find((c) => columnKey(c) === id);
    return column ? headerLabel(column, id) : id;
  };
  const remaining = all.filter((c) => !grouping.includes(c.id));
  const isCandidate = (id: string) => all.some((c) => c.id === id);
  const isGrouped = grouping.length > 0;

  const move = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= grouping.length) return;
    onChange(reorderList(grouping, index, target));
  };

  // ── 드래그 ──

  /** 커서 x → 칩 중앙 기준으로 놓일 틈 인덱스 */
  const dropIndexFromX = (clientX: number): number => {
    for (let i = 0; i < grouping.length; i += 1) {
      const el = chipRefs.current.get(i);
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (clientX < rect.left + rect.width / 2) return i;
    }
    return grouping.length;
  };

  const handleChipDragStart = (event: DragEvent, index: number) => {
    const id = grouping[index]!;
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData(GROUP_DRAG_INDEX_TYPE, String(index));
    event.dataTransfer.setData(GROUP_DRAG_COLUMN_TYPE, id);
    droppedInsideRef.current = false;
    setDrag({ fromIndex: index, columnId: id, dropIndex: null, rejected: false, over: true });
  };

  const handleChipDragEnd = (event: DragEvent, index: number) => {
    // 바 밖(유효한 드롭 대상이 없는 곳)에 놓으면 브라우저가 dropEffect 를 "none" 으로 준다.
    // 그 경우 그룹에서 뺀다 — 칩을 "끌어내는" 동작이 곧 해제다.
    // 단, Escape 취소도 dropEffect 가 "none" 이므로 좌표로 구분한다: 취소 시 브라우저는
    // (0, 0) 을 주고, 바 rect 안에서 끝난 것도 "밖에 놓은" 게 아니다.
    const cancelled = event.clientX === 0 && event.clientY === 0;
    const barRect = barRef.current?.getBoundingClientRect();
    const insideBar = !!barRect
      && event.clientX >= barRect.left && event.clientX <= barRect.right
      && event.clientY >= barRect.top && event.clientY <= barRect.bottom;
    const outside = !droppedInsideRef.current
      && event.dataTransfer.dropEffect === "none"
      && !cancelled && !insideBar;
    if (outside) {
      const id = grouping[index];
      if (id) onChange(grouping.filter((key) => key !== id));
    }
    droppedInsideRef.current = false;
    setDrag(IDLE);
  };

  const onDragOver = (event: DragEvent) => {
    if (!enableDrag) return;
    const types = Array.from(event.dataTransfer.types ?? []);
    const isChip = types.includes(GROUP_DRAG_INDEX_TYPE);
    const isColumn = types.includes(GROUP_DRAG_COLUMN_TYPE);
    if (!isChip && !isColumn) return; // 텍스트·파일 등 무관한 드래그는 기본 동작

    // 그룹 불가 열은 올라온 순간부터 거부로 보인다 — preventDefault 를 하지 않아 놓기 자체가 막힌다
    const columnId = isChip ? null : getDraggingColumn();
    if (columnId && !isCandidate(columnId)) {
      event.dataTransfer.dropEffect = "none";
      // 놓지 못하고 끝나면 drop·dragleave 가 오지 않을 수 있어 드래그 끝에서 되돌린다
      if (!drag.rejected) document.addEventListener("dragend", () => setDrag(IDLE), { once: true });
      setDrag((prev) => (prev.rejected ? prev : { ...IDLE, rejected: true }));
      return;
    }

    event.preventDefault();
    event.dataTransfer.dropEffect = isChip ? "move" : "copy";
    const dropIndex = dropIndexFromX(event.clientX);
    setDrag((prev) => {
      const fromIndex = prev.fromIndex;
      // 자기 자리(또는 바로 옆 틈)에 놓는 건 이동이 아니다 — 표시하지 않는다
      const noop = fromIndex !== null && (dropIndex === fromIndex || dropIndex === fromIndex + 1);
      const next: DragState = {
        fromIndex, columnId: prev.columnId,
        dropIndex: noop ? null : dropIndex,
        rejected: false,
        over: true,
      };
      return prev.dropIndex === next.dropIndex && prev.rejected === next.rejected
        && prev.fromIndex === next.fromIndex && prev.over
        ? prev
        : next;
    });
  };

  const onDragLeave = (event: DragEvent) => {
    const related = event.relatedTarget as Node | null;
    if (related && event.currentTarget.contains(related)) return;
    setDrag((prev) => {
      // 칩을 끌고 바 밖으로 나가는 중이면 fromIndex 는 남긴다 (dragend 가 정리)
      if (prev.dropIndex === null && !prev.rejected && !prev.over) return prev;
      return { ...prev, dropIndex: null, rejected: false, over: prev.fromIndex !== null };
    });
  };

  const onDrop = (event: DragEvent) => {
    if (!enableDrag) return;
    const rawIndex = event.dataTransfer.getData(GROUP_DRAG_INDEX_TYPE);
    const columnId = event.dataTransfer.getData(GROUP_DRAG_COLUMN_TYPE);
    if (!rawIndex && !columnId) return;
    event.preventDefault();
    droppedInsideRef.current = true;

    const dropIndex = dropIndexFromX(event.clientX);

    if (rawIndex !== "") {
      // 칩 순서 변경
      const from = Number(rawIndex);
      if (Number.isInteger(from) && from >= 0 && from < grouping.length) {
        const insertAt = dropIndex > from ? dropIndex - 1 : dropIndex;
        if (insertAt !== from) onChange(reorderList(grouping, from, insertAt));
      }
    } else if (columnId) {
      // 헤더에서 끌어온 컬럼 — 후보여야 하고, 이미 있으면 그 자리로 옮긴다
      if (!isCandidate(columnId)) {
        setDrag({ ...IDLE, rejected: true });
        return;
      }
      const existing = grouping.indexOf(columnId);
      if (existing >= 0) {
        const insertAt = dropIndex > existing ? dropIndex - 1 : dropIndex;
        if (insertAt !== existing) onChange(reorderList(grouping, existing, insertAt));
      } else {
        const next = [...grouping];
        next.splice(dropIndex, 0, columnId);
        onChange(next);
      }
    }
    setDrag(IDLE);
  };

  const dragging = drag.fromIndex !== null || drag.over;
  const rejected = drag.rejected;
  const reordering = drag.fromIndex !== null;

  const hint = rejected
    ? ui.groupRejected
    : dragging
      ? (reordering ? ui.groupDropReorder : ui.groupDropAdd)
      : !isGrouped ? placeholder : "";

  const groups = grouping.map((id, index): GroupingBarGroup => {
    const label = labelOf(id);
    return {
      id,
      label,
      index,
      text: `${index + 1}. ${label}${transforms?.[id] ? ` · ${groupingTransformName(transforms[id]!, ui.groupTransformNames, { range: ui.groupRangeName })}` : ""}`,
      canMoveLeft: index !== 0,
      canMoveRight: index !== grouping.length - 1,
      moveLeft: () => move(index, -1),
      moveRight: () => move(index, 1),
      remove: () => onChange(grouping.filter((key) => key !== id)),
      moveLeftLabel: ui.groupMoveUp(label),
      moveRightLabel: ui.groupMoveDown(label),
      isDragSource: drag.fromIndex === index,
      ref: (el: HTMLElement | null) => {
        if (el) chipRefs.current.set(index, el);
        else chipRefs.current.delete(index);
      },
      dragProps: {
        draggable: enableDrag,
        onDragStart: enableDrag ? (event) => handleChipDragStart(event, index) : undefined,
        onDragEnd: enableDrag ? (event) => handleChipDragEnd(event, index) : undefined,
      },
    };
  });

  return {
    className: slotClass("groupingBar"),
    ariaLabel: ui.groupingBar,
    barRef,
    barHandlers: { onDragOver, onDragLeave, onDrop },
    dragState: rejected ? "rejected" : dragging ? "dragging" : isGrouped ? "grouped" : "empty",
    isGrouped,
    dragging,
    rejected,
    reordering,
    isDropTarget: (gap) => drag.dropIndex === gap,
    isBesideSource: (gap) => reordering && (drag.fromIndex === gap || drag.fromIndex === gap - 1),
    hint,
    hintTone: rejected ? "error" : dragging ? "active" : "idle",
    groups,
    addable: remaining,
    add: (id) => onChange([...grouping, id]),
    addLabel: ui.groupAdd,
    addTooltip: remaining.length === 0 ? ui.groupNoMoreColumns : ui.groupAdd,
    addMenuAnchor: anchorEl,
    openAddMenu: setAnchorEl,
    closeAddMenu: () => setAnchorEl(null),
    reorder: (from, to) => onChange(reorderList(grouping, from, to)),
    clear: () => onChange([]),
    clearLabel: ui.clearAll,
    moveLeftHint: ui.groupMoveUpHint,
    moveRightHint: ui.groupMoveDownHint,
    labelOf,
  };
}
