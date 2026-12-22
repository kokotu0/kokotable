'use client';
import {
  useCallback, useEffect, useRef, useState,
  type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent,
  type TouchEvent as ReactTouchEvent,
} from "react";
import type { Column, Header, RowData } from "@tanstack/react-table";
import { explicitWidth } from "./pinning";

/** `useResizeWidth` 의 옵션 — 지금 폭(`width`)과 범위, 방향, 폭이 바뀔 때·끌기가 끝날 때의 콜백을 받는다. */
export interface UseResizeWidthOptions {
  /** 현재 패널 폭(px). */
  width: number;
  /** 가장 좁은 폭(px) @default 200 */
  min?: number;
  /** 가장 넓은 폭(px) @default 800 */
  max?: number;
  /** true 면 포인터가 왼쪽으로 갈 때 넓어진다 (패널이 오른쪽에 있을 때) */
  reversed?: boolean;
  /** 드래그 중 매 이동마다 · 화살표 키로 바꿀 때마다 호출 */
  onChange?: (width: number) => void;
  /** 드래그가 끝날 때 · 화살표 키로 바꾼 직후 호출 — 바뀐 폭을 기억하는 자리 */
  onDragEnd?: (width: number) => void;
  /** 화살표 키 한 번에 바뀌는 폭 (px, 기본 16) */
  keyboardStep?: number;
}

/** `useResizeWidth` 의 결과 — 끌기 상태와 손잡이에 붙일 포인터·키 처리기, 지금 폭·범위를 담는다. `ResizeHandle` 에 그대로 펼쳐 넘긴다. */
export interface ResizeHandleBinding {
  /** 폭 조절 손잡이를 끌고 있는지 여부. */
  isDragging: boolean;
  /** 마우스·터치·펜을 한 길로 받는 끌기 시작 */
  onPointerDown?: (event: ReactPointerEvent<HTMLElement>) => void;
  /**
   * 마우스로 폭 조절을 시작하는 핸들러.
   * `onPointerDown` 이 있으면 `ResizeHandle` 은 이것을 붙이지 않는다(한 번 누름에 두 번 시작하지 않게).
   */
  onMouseDown: (event: ReactMouseEvent<HTMLElement>) => void;
  /** 왼쪽·오른쪽 화살표로 폭을 조금씩 바꾼다 */
  onKeyDown?: (event: ReactKeyboardEvent<HTMLElement>) => void;
  /** 지금 폭과 범위 — 손잡이의 `aria-valuenow`·`aria-valuemin`·`aria-valuemax` */
  width?: number;
  /** 손잡이 접근성 정보에 표시할 최소 폭(px). */
  min?: number;
  /** 손잡이 접근성 정보에 표시할 최대 폭(px). */
  max?: number;
}

/**
 * 폭을 정수로 반올림해 `min`~`max` 범위 안으로 자른다.
 * @see demo-site/docs/guides/filter-layout.md#옆-패널-폭
 *
 * @param width - 현재 폭(px).
 * @param min - 허용할 최소 폭(px).
 * @param max - 허용할 최대 폭(px).
 */
export function clampWidth(width: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(width)));
}

const KEYBOARD_STEP = 16;

/**
 * 끌어서·화살표 키로 폭을 바꾸는 훅.
 * 폭 상태는 호출부가 가진다(`width` + `onChange`) — 제어/비제어를 호출부가 고른다.
 */
export function useResizeWidth({
  width, min = 200, max = 800, reversed = false, onChange, onDragEnd, keyboardStep = KEYBOARD_STEP,
}: UseResizeWidthOptions): ResizeHandleBinding {
  const [isDragging, setDragging] = useState(false);
  const start = useRef<{ x: number; width: number }>({ x: 0, width });
  const latest = useRef(width);
  latest.current = width;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onDragEndRef = useRef(onDragEnd);
  onDragEndRef.current = onDragEnd;
  // 끝 처리를 한 번만 — pointerup 과 pointercancel 이 함께 올 수 있다
  const draggingRef = useRef(false);

  const begin = useCallback((clientX: number) => {
    start.current = { x: clientX, width: latest.current };
    draggingRef.current = true;
    setDragging(true);
  }, []);

  const onPointerDown = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    // 마우스는 왼쪽 단추만 — 터치·펜은 button 이 0 이다
    if (event.button !== undefined && event.button > 0) return;
    event.preventDefault();
    // 포인터를 잡아 두면 손잡이 밖(표·iframe 위)으로 나가도 이동·놓기를 놓치지 않는다
    const target = event.currentTarget;
    if (event.pointerId !== undefined && typeof target.setPointerCapture === "function") {
      try { target.setPointerCapture(event.pointerId); } catch { /* 이미 끝난 포인터 */ }
    }
    begin(event.clientX);
  }, [begin]);

  const onMouseDown = useCallback((event: ReactMouseEvent<HTMLElement>) => {
    event.preventDefault();
    begin(event.clientX);
  }, [begin]);

  const onKeyDown = useCallback((event: ReactKeyboardEvent<HTMLElement>) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    // 화면에서 손잡이가 움직이는 쪽으로 — 패널이 오른쪽이면 왼쪽 화살표가 넓힌다
    const direction = event.key === "ArrowRight" ? 1 : -1;
    const next = clampWidth(latest.current + (reversed ? -direction : direction) * keyboardStep, min, max);
    if (next === latest.current) return;
    latest.current = next;
    onChangeRef.current?.(next);
    // 키 하나가 끌기 한 번 — 끌기가 끝날 때와 같이 그 자리에서 기억한다
    onDragEndRef.current?.(next);
  }, [reversed, keyboardStep, min, max]);

  useEffect(() => {
    if (!isDragging) return;
    const move = (event: PointerEvent | MouseEvent) => {
      const delta = event.clientX - start.current.x;
      const next = clampWidth(start.current.width + (reversed ? -delta : delta), min, max);
      if (next !== latest.current) {
        latest.current = next;
        onChangeRef.current?.(next);
      }
    };
    const up = () => {
      if (!draggingRef.current) return;
      draggingRef.current = false;
      setDragging(false);
      onDragEndRef.current?.(latest.current);
    };
    // 옛 `onMouseDown` 으로 시작한 끌기도 마우스의 포인터 사건으로 따라간다
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerup", up);
    document.addEventListener("pointercancel", up);
    // 포인터 사건이 없는 환경(옛 브라우저)에서 마우스로 시작한 끌기
    document.addEventListener("mousemove", move);
    document.addEventListener("mouseup", up);
    const { userSelect, cursor } = document.body.style;
    document.body.style.userSelect = "none";
    document.body.style.cursor = "col-resize";
    return () => {
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", up);
      document.removeEventListener("pointercancel", up);
      document.removeEventListener("mousemove", move);
      document.removeEventListener("mouseup", up);
      document.body.style.userSelect = userSelect;
      document.body.style.cursor = cursor;
    };
  }, [isDragging, min, max, reversed]);

  return { isDragging, onPointerDown, onMouseDown, onKeyDown, width, min, max };
}

/** 헤더 폭 조절 손잡이에 붙일 처리기 — 누르면 TanStack 폭 조절을 시작하고, 두 번 누르면 폭을 되돌린다. */
export interface ColumnResizeHandlers {
  /**
   * 마우스로 폭 조절 시작 — `preventDefault` 로 헤더 칸(`draggable`)의 열 끌기가 함께 시작되지 않게 끊는다.
   * 손잡이에 `draggable={false}` 를 주는 것으로는 안 된다: 드래그 원본은 가장 가까운 `draggable` 조상인 칸이다.
   */
  onMouseDown: (event: ReactMouseEvent<HTMLElement>) => void;
  /** 터치로 폭 조절 시작. */
  onTouchStart: (event: ReactTouchEvent<HTMLElement>) => void;
  /** 손잡이 누름이 헤더의 정렬 누름으로 번지지 않게 끊는다. */
  onClick: (event: ReactMouseEvent<HTMLElement>) => void;
  /** 두 번 누르면 정의 폭으로 되돌린다. */
  onDoubleClick: () => void;
  /** 왼쪽 · 오른쪽 화살표로 폭을 16px 씩 바꾼다. */
  onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => void;
  /** 키보드로 손잡이에 닿게 한다. */
  tabIndex: 0;
  /** 손잡이 자신은 끌리지 않는다. */
  draggable: false;
}

/**
 * 헤더 폭 조절 손잡이의 처리기 — 렌더 함수(헤더 슬롯) 안에서도 부를 수 있게 훅이 아닌 순수 함수다.
 * @param header - 손잡이가 붙는 TanStack 헤더.
 */
export function columnResizeHandlers<T extends RowData>(header: Header<T, unknown>): ColumnResizeHandlers {
  const column = header.column;
  const { table } = header.getContext();
  /** 지금 폭. 폭을 정하지 않은 열은 남는 자리만큼 넓게 그려져 `getSize()`(기본 150)와 다르다 — 그려진 폭에서 시작해야 튀지 않는다 */
  const widthNow = (handle: HTMLElement) =>
    (explicitWidth(column, table) === undefined && handle.closest("th")?.getBoundingClientRect().width) || column.getSize();
  const start = (event: ReactMouseEvent<HTMLElement> | ReactTouchEvent<HTMLElement>) => {
    const width = widthNow(event.currentTarget);
    header.getResizeHandler()(event);
    table.setColumnSizingInfo((info) => (info.isResizingColumn === column.id && width !== info.startSize
      ? { ...info, startSize: width, columnSizingStart: [[column.id, width]] } : info));
  };
  return {
    onMouseDown: (event) => {
      event.preventDefault();
      event.stopPropagation();
      start(event);
    },
    onTouchStart: (event) => {
      event.stopPropagation();
      start(event);
    },
    onClick: (event) => event.stopPropagation(),
    onDoubleClick: () => column.resetSize(),
    onKeyDown: (event) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      event.stopPropagation();
      const { minSize = 20, maxSize = Number.MAX_SAFE_INTEGER } = column.columnDef;
      const size = clampWidth(widthNow(event.currentTarget) + (event.key === "ArrowRight" ? KEYBOARD_STEP : -KEYBOARD_STEP), minSize, maxSize);
      table.setColumnSizing((sizes) => ({ ...sizes, [column.id]: size }));
    },
    tabIndex: 0,
    draggable: false,
  };
}

/** `useColumnResize` 의 결과 — 폭 조절 가능 여부 · 끄는 중 · 지금 폭과 손잡이 처리기. */
export interface UseColumnResizeReturn {
  /** 표가 폭 조절을 켰고 이 열이 조절 가능한가. */
  canResize: boolean;
  /** 지금 이 열을 끄는 중인가. */
  isResizing: boolean;
  /** 지금 폭(px). */
  width: number;
  /** 손잡이에 펼쳐 붙일 처리기. */
  handlers: ColumnResizeHandlers;
  /** 정의 폭으로 되돌린다. */
  reset: () => void;
}

/**
 * 헤더 한 칸의 폭 조절 — TanStack `enableColumnResizing` 위에서 손잡이 처리기와 상태를 준다.
 * 헤더 정의의 `rules.canResize` 까지 본 값은 `useHeaderCell(...).canResize` 다.
 *
 * @param header - 대상 TanStack 헤더.
 */
export function useColumnResize<T extends RowData>(header: Header<T, unknown>): UseColumnResizeReturn {
  const column: Column<T, unknown> = header.column;
  const table = header.getContext().table;
  return {
    canResize: !!table.options.enableColumnResizing && column.getCanResize(),
    isResizing: column.getIsResizing(),
    width: column.getSize(),
    handlers: columnResizeHandlers(header),
    reset: () => column.resetSize(),
  };
}
