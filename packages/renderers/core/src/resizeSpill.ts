'use client';
import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import type { ColumnSizingState, RowData, Table } from "@tanstack/react-table";
import { explicitWidth } from "./columns/pinning";
import { isDisplayColumnId } from "./displayColumnIds";

/** 폭 조절 스필 — `"right"` 는 끄는 열의 오른쪽 열이 내주고 왼쪽 열은 움직이지 않는다. `"none"` 은 지금(브라우저가 비례 재분배) */
export type ColumnResizeSpill = "right" | "none";

/** 폭 조절 스필에서 폭을 내줄 오른쪽 이웃 열 하나 — 열 id, 끌기 시작 때의 폭, 내줄 수 있는 최소 폭이다. `spillRight` 가 받는다. */
export interface SpillNeighbor {
  /** 폭을 나눠 받을 이웃 열 ID. */
  id: string;
  /** 끌기 시작 때의 폭 */
  start: number;
  /** 이 아래로는 내주지 않는다 */
  min: number;
}

/**
 * 오른쪽 이웃이 내줄 폭 — 늘리면(`delta > 0`) 가까운 열부터 `min` 까지 내주고 남으면 다음 열, 줄이면(`delta < 0`) 바로 오른쪽 이웃이 다 받는다.
 * 이웃이 전부 `min` 이면 남은 만큼은 표가 넓어진다(끄는 열은 TanStack 이 그대로 늘린다).
 *
 * @param right - 오른쪽 이웃의 현재 폭과 최소·최대 폭.
 * @param delta - 이웃에게 나눠 줄 폭 변화량(px).
 */
export function spillRight(right: ReadonlyArray<SpillNeighbor>, delta: number): ColumnSizingState {
  const out: ColumnSizingState = {};
  if (delta > 0) {
    let remaining = delta;
    for (const c of right) {
      const give = Math.min(remaining, Math.max(0, c.start - c.min));
      out[c.id] = c.start - give;
      remaining -= give;
    }
  } else {
    right.forEach((c, i) => { out[c.id] = i === 0 ? c.start - delta : c.start; });
  }
  return out;
}

interface SpillPlan { id: string; right: SpillNeighbor[] }

/**
 * `columnResizeSpill: "right"` — 폭 조절 중 오른쪽 열만 움직이게 한다.
 *
 * `tableLayout: fixed; width: 100%` 에서 한 열만 바꾸면 열 폭 합이 표 폭과 달라져 브라우저가 **모든** 열을 비례로 다시 나눈다 —
 * 손대지 않은 왼쪽 열까지 움직여 "어디를 끌었는지" 가 눈에서 사라진다. 그래서 끌기 시작에
 * ① 자동 폭이던 열을 지금 그려진 폭으로 `columnSizing` 에 못 박고(합이 표 폭과 같아진다) ② 오른쪽 이웃(표시 전용 열 제외)의 시작 폭·minSize 를 기억한 뒤,
 * 끄는 동안 `columnSizingInfo.deltaOffset` 만큼 이웃이 내주게 `columnSizing` 을 같이 쓴다. 끄는 열 자체는 TanStack 이 움직인다.
 * `columnResizeMode: "onChange"` 와 함께 쓰는 것을 전제한다 — `onEnd` 면 끄는 열은 끝에, 이웃은 끄는 동안 움직여 잠깐 어긋난다.
 */
export function useColumnResizeSpill<T extends RowData>(
  table: Table<T>, containerRef: RefObject<HTMLElement | null>, spill: ColumnResizeSpill,
): void {
  const info = table.getState().columnSizingInfo;
  const resizing = spill === "right" && info.isResizingColumn ? info.isResizingColumn : null;
  const delta = resizing ? info.deltaOffset ?? 0 : 0;
  const plan = useRef<SpillPlan | null>(null);

  // ── 시작: 자동 폭 열을 그려진 폭으로 못 박고 오른쪽 이웃을 기억 ──
  useLayoutEffect(() => {
    if (!resizing) { plan.current = null; return; }
    if (plan.current?.id === resizing) return;
    const leaf = table.getVisibleLeafColumns();
    const sizing = table.getState().columnSizing;
    const rendered = new Map<string, number>();
    const drawn: string[] = [];
    containerRef.current?.querySelectorAll<HTMLElement>("thead th[data-column-id]").forEach((th) => {
      const width = th.getBoundingClientRect().width;
      if (width > 0) rendered.set(th.dataset.columnId!, width);
      drawn.push(th.dataset.columnId!);
    });
    // "오른쪽 이웃" 은 그려진 차례다 — 열 상태 차례는 고정(왼·오른쪽) 열과 표시 열 자리를 모른다
    const byId = new Map(leaf.map((column) => [column.id, column]));
    const visual = drawn.flatMap((id) => byId.get(id) ?? []);
    const ordered = visual.length === leaf.length ? visual : leaf;
    /**
     * 못 박을 것은 **폭을 선언하지 않은 열뿐**이다.
     *
     * `columnSizing` 에 없다고 다 못 박으면 `size` 를 선언한 열까지 **그려진 폭**으로 덮어쓴다.
     * 고정 레이아웃은 남는 폭을 비례 배분하므로 그려진 폭은 선언 폭과 다르고, 그 값을 박는 순간
     * 선언 폭의 합이 바뀌어 **배분 비율이 통째로 달라진다** — 손대지 않은 왼쪽 열까지 움직인다.
     * 선언 여부는 `columnDef.size` 로 알 수 없다 — TanStack 이 기본값 150 을 채워 둔다.
     */
    const freeze: ColumnSizingState = {};
    for (const column of leaf) {
      if (explicitWidth(column, table) !== undefined) continue;
      const width = rendered.get(column.id);
      if (width) freeze[column.id] = width;
    }
    const index = ordered.findIndex((column) => column.id === resizing);
    const right: SpillNeighbor[] = ordered.slice(index + 1)
      .filter((column) => !isDisplayColumnId(column.id))
      .map((column) => ({
        id: column.id,
        start: freeze[column.id] ?? sizing[column.id] ?? column.getSize(),
        min: column.columnDef.minSize ?? 20,
      }));
    plan.current = { id: resizing, right };
    // 못 박기는 이미 있는 값(끄는 열 포함)을 덮지 않는다
    if (Object.keys(freeze).length > 0) table.setColumnSizing((prev) => ({ ...freeze, ...prev }));
  }, [resizing, table, containerRef]);

  // ── 진행: delta 만큼 오른쪽이 내준다 ──
  useLayoutEffect(() => {
    const current = plan.current;
    if (!resizing || !current || current.id !== resizing) return;
    const next = spillRight(current.right, delta);
    table.setColumnSizing((prev) => {
      let changed = false;
      for (const id of Object.keys(next)) if (prev[id] !== next[id]) { changed = true; break; }
      return changed ? { ...prev, ...next } : prev;
    });
  }, [resizing, delta, table]);
}

/**
 * 폭 조절이 **끝났는데 끝난 줄 모르는** 경우를 끊는다.
 *
 * TanStack 은 `document` 의 `mouseup` 으로 끝을 안다. 그런데 두 경우에 그 이벤트가 오지 않는다 —
 * **창 밖에서 손을 뗀 경우**와 **창이 포커스를 잃은 경우**(다른 앱으로 전환·탭 전환). 그러면
 * `columnSizingInfo.isResizingColumn` 이 그대로 남아 손잡이가 눌린 모양으로 굳고, 오른쪽 열 폭 조절이 끝나지 않아
 * 다음 마우스 움직임에 폭이 따라 움직인다.
 *
 * 그래서 끄는 동안만 둘을 지켜본다.
 * - `mousemove` 에 **왼쪽 버튼이 눌려 있지 않으면**(`buttons & 1` 이 0) 이미 뗀 것이다
 * - `blur` 가 오면 더 볼 수 없으니 끝으로 본다
 *
 * 끝낼 때는 TanStack 이 `mouseup` 에서 하는 것과 같은 모양으로 상태를 되돌린다 — 폭(`columnSizing`)은
 * 그대로 두고 **진행 상태만** 비운다. 그래서 그때까지 끈 폭은 지켜진다.
 */
export function useColumnResizeSafety<T extends RowData>(table: Table<T>, enabled: boolean): void {
  const resizing = table.getState().columnSizingInfo.isResizingColumn;

  useEffect(() => {
    if (!enabled || !resizing) return;
    const end = () => {
      table.setColumnSizingInfo((prev) => ({
        ...prev,
        isResizingColumn: false,
        startOffset: null,
        startSize: null,
        deltaOffset: null,
        deltaPercentage: null,
        columnSizingStart: [],
      }));
    };
    const onMove = (event: MouseEvent) => {
      // 버튼 정보를 주지 않는 이벤트(합성·터치 변환)는 건드리지 않는다
      if (event.buttons === undefined) return;
      if ((event.buttons & 1) === 0) end();
    };
    window.addEventListener("blur", end);
    document.addEventListener("mousemove", onMove, true);
    return () => {
      window.removeEventListener("blur", end);
      document.removeEventListener("mousemove", onMove, true);
    };
  }, [enabled, resizing, table]);
}
