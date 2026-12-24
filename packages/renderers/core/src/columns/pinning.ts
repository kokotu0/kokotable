'use client';
import { useCallback, useEffect, useState, type RefObject } from "react";
import type { Column, RowData, Table } from "@tanstack/react-table";
import { pinColumnGroup } from "../columnOrder";
import { isDisplayColumnId } from "../displayColumnIds";

/**
 * 앱이 행 바탕을 `tr` 이 아닌 곳(칸마다 등)에서 칠할 때 고정 칸에 한 겹 더 얹을 색을 담는 CSS 변수.
 * 행(`tr`) 이나 그 위에 값을 넣으면 고정 칸이 따라온다. 라이브러리는 이 값을 넣지 않는다 —
 * 선택·hover·편집 색은 고정 칸이 행의 실제 바탕을 CSS 로 물려받아 따라간다.
 */
export const ROW_TONE_VAR = "--koko-row-tone";

/** 고정 열 칸의 sticky 자리 — 어느 쪽에 몇 px 떨어져 붙는지와 고정 묶음의 경계 칸인지. */
export interface PinOffset {
  /** 붙는 쪽. */
  side: "left" | "right";
  /** `left`(왼쪽 고정) 또는 `right`(오른쪽 고정) 값(px). */
  offset: number;
  /** 고정 묶음의 마지막(왼쪽) · 첫(오른쪽) 열인가 — 경계선을 긋는 칸이다. */
  boundary: boolean;
}

/**
 * 고정 열 칸의 sticky 자리 — 왼쪽은 `getStart("left")`, 오른쪽은 `getAfter("right")`. 고정이 아니면 undefined.
 * 화면 키트는 `position: sticky` 와 이 값으로 칸을 붙이고, `boundary` 면 경계선을 긋는다.
 *
 * @param column - 대상 열.
 */
export function columnPinOffset<T extends RowData>(column: Column<T, unknown>): PinOffset | undefined {
  const pinned = column.getIsPinned();
  // 묶음 열은 잎이 고정되면 고정됐다고 답하지만 자리(getStart · getAfter)는 잎에만 있다 — `headerGroupPinOffset` 이 맡는다
  if (!pinned || column.columns?.length) return undefined;
  const isLeft = pinned === "left";
  return {
    side: pinned,
    offset: isLeft ? column.getStart("left") : column.getAfter("right"),
    boundary: isLeft ? column.getIsLastColumn("left") : column.getIsFirstColumn("right"),
  };
}

/** 붙여 둘 열과 그 자리 — 열 id → `PinOffset`. 없는 열은 고정했어도 붙이지 않는다. */
export type PinOffsets = ReadonlyMap<string, PinOffset>;

/**
 * 고정하지 않은 열에 남겨 둘 자리(px) — 보이는 너비의 절반. 넓은 화면에서는 200px 이면 넉넉하다.
 * 절반보다 좁으면 초점이나 링크가 가운데로 옮긴 칸까지 고정 열이 덮는다.
 */
const scrollRoom = (width: number): number => Math.min(width / 2, 200);

/**
 * 고정한 열이 표를 거의 다 덮을 때 붙여 둘 열 — 왼쪽에 고정한 데이터 열 가운데 첫 열 하나만 남기고, 그것도 넓으면 모두 푼다.
 * 휴대폰에서 번호 · 선택 · 고정 열이 화면을 채우면 가로로 밀어도 나머지 열이 나오지 않는다. 고정 상태는 바꾸지 않아 넓어지면 돌아온다.
 * 첫 열이 여러 열의 공통 헤더 아래에 있으면 남기지 않는다 — 공통 헤더는 밀리고 열만 남아 머리와 본문이 어긋난다.
 *
 * @param table - 표 인스턴스.
 * @param width - 표가 보이는 너비(px). 아직 모르면 0.
 * @returns 붙여 둘 열의 자리. `undefined` 면 고정한 그대로 그린다.
 */
export function narrowPinOffsets<T extends RowData>(table: Table<T>, width: number): PinOffsets | undefined {
  if (width <= 0) return undefined;
  const left = table.getLeftVisibleLeafColumns();
  const right = table.getRightVisibleLeafColumns();
  if (left.length + right.length === 0) return undefined;
  if (width - table.getLeftTotalSize() - table.getRightTotalSize() >= scrollRoom(width)) return undefined;
  const first = left.find((column) => !isDisplayColumnId(column.id));
  const kept = new Map<string, PinOffset>();
  const alone = !first?.parent || first.parent.getLeafColumns().filter((column) => column.getIsVisible()).length === 1;
  if (first && alone && width - first.getSize() >= scrollRoom(width)) kept.set(first.id, { side: "left", offset: 0, boundary: true });
  return kept;
}

/**
 * 스크롤 상자의 너비를 재어 `narrowPinOffsets` 를 돌려준다. 고정한 열이 없으면 재지 않는다.
 *
 * @param table - 표 인스턴스.
 * @param ref - 표를 담은 스크롤 상자.
 */
export function useNarrowPins<T extends RowData>(table: Table<T>, ref: RefObject<HTMLElement | null>): PinOffsets | undefined {
  const [width, setWidth] = useState(0);
  const pinning = table.getState().columnPinning;
  const pinned = !!(pinning.left?.length || pinning.right?.length);
  useEffect(() => {
    const node = ref.current;
    if (!pinned || !node || typeof ResizeObserver === "undefined") return undefined;
    const measure = () => setWidth(node.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [pinned, ref]);
  return pinned ? narrowPinOffsets(table, width) : undefined;
}

/** `headerGroupPinOffset` 이 읽는 헤더의 꼴 — TanStack `Header` 가 그대로 맞는다. */
export interface PinnableHeader<T extends RowData> {
  /** 아래 줄 헤더 — 비어 있으면 잎이다. */
  subHeaders: ReadonlyArray<unknown>;
  /** 이 헤더 아래의 잎 헤더들. */
  getLeafHeaders: () => ReadonlyArray<{ column: Column<T, unknown>; subHeaders: ReadonlyArray<unknown> }>;
}

/**
 * 묶음 머리 칸(다단 헤더 윗줄)의 sticky 자리 — **아래 잎이 전부 같은 쪽에 고정됐을 때만** 따라간다.
 *
 * 고정은 잎에 걸린다. 그대로 두면 아랫줄만 sticky 가 되어
 * 가로 스크롤 때 묶음 머리가 떨어진다. 오프셋은 **첫 잎**(오른쪽이면 마지막 잎)의 값을 그대로 쓴다.
 *
 * @param header - 묶음 머리 헤더 — 잎이면 undefined 를 돌려준다.
 */
export function headerGroupPinOffset<T extends RowData>(
  header: PinnableHeader<T> | undefined,
): { side: "left" | "right"; offset: number } | undefined {
  if (!header || header.subHeaders.length === 0) return undefined;
  const leaves = header.getLeafHeaders().filter((leaf) => leaf.subHeaders.length === 0).map((leaf) => leaf.column);
  if (leaves.length === 0) return undefined;
  const side = leaves[0]!.getIsPinned();
  if (!side || !leaves.every((leaf) => leaf.getIsPinned() === side)) return undefined;
  const edge = side === "left" ? leaves[0]! : leaves[leaves.length - 1]!;
  return { side, offset: side === "left" ? edge.getStart("left") : edge.getAfter("right") };
}

/** 컬럼 정의 배열 → `{ id: 선언된 size }` (배열 참조 단위로 캐시) */
const declaredSizeCache = new WeakMap<object, Map<string, number>>();

function declaredSizes(columns: ReadonlyArray<unknown>): Map<string, number> {
  const cached = declaredSizeCache.get(columns as object);
  if (cached) return cached;
  const map = new Map<string, number>();
  const visit = (defs: ReadonlyArray<unknown>) => {
    for (const def of defs) {
      const d = def as { id?: string; accessorKey?: unknown; size?: number; columns?: unknown[] };
      const id = d.id ?? (d.accessorKey != null ? String(d.accessorKey) : undefined);
      if (id && typeof d.size === "number") map.set(id, d.size);
      if (Array.isArray(d.columns)) visit(d.columns);
    }
  };
  visit(columns);
  declaredSizeCache.set(columns as object, map);
  return map;
}

/**
 * 셀 너비를 고정해야 하는가 — 고정하면 그 값, 아니면 `undefined`(내용에 맞게 자동).
 *
 * TanStack 은 미지정 컬럼에도 기본 size 150 을 채워 `column.getSize()` 가 항상 숫자다.
 * 그 값을 그대로 셀에 박으면 참조번호 같은 짧은 컬럼이 150px 을 차지한다. 그래서
 * **컬럼 정의에 size 를 적었거나, 사용자가 드래그해 columnSizing 상태가 생겼거나,
 * 고정(pinned) 컬럼**일 때만 너비를 고정하고 나머지는 브라우저 표 레이아웃에 맡긴다.
 *
 * @param column - 대상 열.
 * @param table - 표 인스턴스.
 */
export function explicitWidth<T extends RowData>(
  column: Column<T, unknown>, table: Table<T>,
): number | undefined {
  const size = column.getSize();
  if (column.getIsPinned()) return size;
  const sizing = table.getState().columnSizing as Record<string, number> | undefined;
  if (sizing && sizing[column.id] !== undefined) return size;
  if (declaredSizes(table.options.columns as ReadonlyArray<unknown>).has(column.id)) return size;
  return undefined;
}

/** `useColumnPinning` 의 결과 — 고정 상태와 sticky 자리, 고정 · 풀기. */
export interface UseColumnPinningReturn {
  /** 고정된 쪽 — 고정이 아니면 false. */
  pinned: false | "left" | "right";
  /** 고정됐는가. */
  isPinned: boolean;
  /** 이 열을 고정할 수 있는가(TanStack `getCanPin`). */
  canPin: boolean;
  /** sticky 자리 — 고정이 아니면 undefined. */
  offset: PinOffset | undefined;
  /** 한쪽에 고정 — 묶음 열이면 그 잎 전체가 함께 고정된다(열 메뉴와 같은 동작). */
  pin: (side: "left" | "right") => void;
  /** 고정을 푼다. */
  unpin: () => void;
}

/**
 * 열 하나의 고정 — 상태 · sticky 자리 · 고정/풀기. 열 메뉴 "왼쪽/오른쪽 고정" 과 같은 동작(`pinColumnGroup`)이다.
 *
 * @param table - 표 인스턴스.
 * @param column - 대상 열.
 */
export function useColumnPinning<T extends RowData>(table: Table<T>, column: Column<T, unknown>): UseColumnPinningReturn {
  const pinned = column.getIsPinned();
  const id = column.id;
  const pin = useCallback((side: "left" | "right") => pinColumnGroup(table, id, side), [table, id]);
  const unpin = useCallback(() => pinColumnGroup(table, id, false), [table, id]);
  return { pinned, isPinned: !!pinned, canPin: column.getCanPin(), offset: columnPinOffset(column), pin, unpin };
}
