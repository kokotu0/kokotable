"use client";
import { createContext, useContext, useMemo, type HTMLAttributes, type ReactNode } from "react";
import type { RowData, Row, Cell, Column, Table, Header } from "@tanstack/react-table";
import type { GroupTreeNode } from "kokotable/engine";
import {
  KOKO_SLOT_CLASSES, KOKO_TABLE_SLOTS, RendererProvider, type KokoSlot, type KokoTableSlot,
  type RendererAppearance, type RendererStyles, type KokoPivotSlot, type KokoFilterInputDefaults,
} from "kokotable/renderers/core";

export {
  RendererProvider, defineRenderer, KOKO_TABLE_SLOTS, KOKO_PIVOT_SLOTS, KOKO_SLOT_CLASSES,
  KOKO_STATE_CLASSES, slotClassName, slotClass, useRenderer,
  type RendererComponents, type RendererScreenOptions,
  type RendererState, type KokoTableSlot, type KokoPivotSlot, type KokoSlot, type KokoSlotState,
} from "kokotable/renderers/core";
export type { KokoClassNames, KokoExtraSlot } from "./kit";


/** 표의 한 자리에 얹을 클래스와 인라인 스타일. */
export type KokoSlotStyleProps = RendererAppearance;
type SlotValue<P, C> = [C] extends [never] ? P : P | ((ctx: C) => P);

/** 본문 행 자리가 받는 것 */
export interface KokoRowSlotContext<T extends RowData = RowData> {
  /** 대상 행. */
  row: Row<T>;
  /** 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스. */
  table: Table<T>;
}

/** 본문 칸 자리가 받는 것 */
export interface KokoCellSlotContext<T extends RowData = RowData> {
  /** 대상 TanStack 셀. */
  cell: Cell<T, unknown>;
  /** 대상 행. */
  row: Row<T>;
  /** 대상 열. */
  column: Column<T, unknown>;
  /** 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스. */
  table: Table<T>;
}

/** 헤더·바닥 칸 자리가 받는 것 */
export interface KokoHeaderSlotContext<T extends RowData = RowData> {
  /** 열 머리글. */
  header: Header<T, unknown>;
  /** 대상 열. */
  column: Column<T, unknown>;
  /** 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스. */
  table: Table<T>;
}

/** 그룹 행 자리가 받는 것 */
export interface KokoGroupRowSlotContext<T extends RowData = RowData> {
  /** 대상 그룹 노드. */
  node: GroupTreeNode<T>;
  /** 0부터 시작하는 그룹 깊이. */
  depth: number;
  /** 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스. */
  table: Table<T>;
}

type InteractiveSlot<E extends HTMLElement> = RendererAppearance &
  Pick<HTMLAttributes<E>, "title" | "onClick"> & { [key: `data-${string}`]: unknown };

/** 자리별로 허용하는 꾸밈과 동작 속성. */
export type KokoTableSlotPropsMap = {
  [S in KokoTableSlot]: S extends "filterInput" ? RendererAppearance & KokoFilterInputDefaults
    : S extends "contextMenu" | "columnMenu" ? RendererAppearance & { onClose?: () => void }
    : S extends "pagination" ? RendererAppearance & Pick<HTMLAttributes<HTMLElement>, "onClick">
    : S extends "globalSearch" ? RendererAppearance & { placeholder?: string }
    : S extends "row" | "groupRow" ? InteractiveSlot<HTMLTableRowElement>
    : S extends "cell" | "headerCell" | "detailPanel" | "footerCell" ? InteractiveSlot<HTMLTableCellElement>
    : RendererAppearance;
};

/** 행·셀·그룹 등 자리마다 스타일 함수에 전달할 문맥. */
export interface KokoTableSlotContextMap<T extends RowData = RowData> {
  /** 머리글 셀 자리의 문맥. */
  headerCell: KokoHeaderSlotContext<T>;
  /** 본문 행 자리의 문맥. */
  row: KokoRowSlotContext<T>;
  /** 본문 셀 자리의 문맥. */
  cell: KokoCellSlotContext<T>;
  /** 그룹 행 자리의 문맥. */
  groupRow: KokoGroupRowSlotContext<T>;
  /** 합계 셀 자리의 문맥. */
  footerCell: KokoHeaderSlotContext<T>;
  /** 상세 패널 자리의 행 문맥. */
  detailPanel: KokoRowSlotContext<T>;
}

/** 자리 `S` 의 함수 꼴 값이 받는 것 (없으면 `never`) */
export type KokoSlotContextOf<S extends KokoTableSlot, T extends RowData = RowData> =
  S extends keyof KokoTableSlotContextMap<T> ? KokoTableSlotContextMap<T>[S] : never;

/** 전체 표 또는 부품의 각 자리에 덧붙일 속성. */
export type KokoTableSlotProps<T extends RowData = RowData> = {
  [S in KokoTableSlot]?: SlotValue<KokoTableSlotPropsMap[S], KokoSlotContextOf<S, T>>;
};
/** 피벗 각 자리에 얹을 클래스와 인라인 스타일. */
export type KokoPivotSlotProps = Partial<Record<KokoPivotSlot, RendererAppearance>>;

// ── 자리 값 합치기 ──

/** 자리 값을 푼다 — 함수 꼴이면 그 자리의 행·열을 넘겨 부른다
 * @param value - 객체 또는 문맥을 받는 함수 형태의 자리 값.
 * @param ctx - 실행이나 렌더링에 사용할 문맥.
 */
export function resolveSlotValue<P, C>(value: P | ((ctx: C) => P) | undefined, ctx: C): P | undefined {
  return typeof value === "function" ? (value as (ctx: C) => P)(ctx) : value;
}

type AnyProps = Record<string, unknown> & KokoSlotStyleProps;

function joinClassNames(names: Array<string | undefined>): string {
  const out: string[] = [];
  for (const name of names) {
    if (!name) continue;
    for (const part of name.split(/\s+/)) if (part && !out.includes(part)) out.push(part);
  }
  return out.join(" ");
}

/**
 * 자리의 props 를 겹쳐 합친다 — 앞이 라이브러리 기본값, 뒤로 갈수록 앱이 건 값.
 *
 * - 그 밖의 props 는 뒤가 이긴다.
 * - `className` 은 `koko-<자리>` 와 함께 모두 붙는다.
 * - `on…` 핸들러는 둘 다 부른다. 뒤의 것(앱)이 먼저 불려 `event.preventDefault()` 로 기본 동작(행 선택 등)을 막을 수 있다.
 *
 * @param parts - 앞에서부터 순서대로 병합할 props. 비어 있는 값은 건너뛴다.
 */
export function mergeSlotProps<P extends KokoSlotStyleProps>(
  slot: KokoSlot,
  ...parts: Array<Partial<P> | null | undefined | false>
): P & { className: string } {
  return mergeParts([KOKO_SLOT_CLASSES[slot]], parts) as P & { className: string };
}

function mergeParts(
  baseClassNames: string[],
  parts: ReadonlyArray<Partial<KokoSlotStyleProps> | null | undefined | false>,
): AnyProps {
  const out: AnyProps = {};
  const classNames: Array<string | undefined> = [...baseClassNames];
  for (const part of parts) {
    if (!part) continue;
    for (const [key, value] of Object.entries(part as AnyProps)) {
      if (key === "className") { classNames.push(value as string | undefined); continue; }
      const prev = out[key];
      if (key === "style" && value && typeof value === "object") {
        out.style = { ...prev as object, ...value };
        continue;
      }
      if (/^on[A-Z]/.test(key) && typeof prev === "function" && typeof value === "function") {
        out[key] = (...args: unknown[]) => {
          (value as (...a: unknown[]) => void)(...args);
          (prev as (...a: unknown[]) => void)(...args);
        };
        continue;
      }
      if (value !== undefined) out[key] = value;
    }
  }
  const className = joinClassNames(classNames);
  if (className || baseClassNames.length > 0) out.className = className;
  return out;
}

// ── 두 겹의 자리 값 합치기 (Provider → 표) ──

type AnySlotValue = object;

// 같은 두 값을 합친 결과는 늘 같은 값이어야 한다 — 행·칸 메모가 자리 값 하나하나를 열쇠로 쓰기 때문이다
const combineCache = new WeakMap<AnySlotValue, WeakMap<AnySlotValue, AnySlotValue>>();

/**
 * 같은 자리의 두 값을 하나로 — 앞이 바깥(앱 전체·바깥 Provider), 뒤가 안쪽(안쪽 Provider·표의 prop)이고 뒤가 이긴다.
 * 합치는 규칙은 `mergeSlotProps` 와 같고, 어느 하나가 함수 꼴이면 결과도 함수 꼴이다.
 * 같은 두 값이면 같은 결과(정체성)를 돌려준다.
 *
 * @param outer - 먼저 적용할 바깥쪽 자리 값.
 * @param inner - 그 위에 병합할 안쪽 자리 값.
 */
export function combineSlotValues<V>(outer: V | undefined, inner: V | undefined): V | undefined {
  // `cond && {...}` 처럼 거짓 값이 올 수 있다 — WeakMap 열쇠가 못 되므로 빈 값으로 친다
  if (!isSlotObject(outer)) return isSlotObject(inner) ? inner : undefined;
  if (!isSlotObject(inner)) return outer;
  const a = outer as unknown as AnySlotValue;
  const b = inner as unknown as AnySlotValue;
  let byInner = combineCache.get(a);
  const cached = byInner?.get(b);
  if (cached) return cached as V;
  const combined: AnySlotValue = typeof a === "function" || typeof b === "function"
    ? (ctx: unknown) => mergeParts([], [
        resolveSlotValue(a as KokoSlotStyleProps, ctx),
        resolveSlotValue(b as KokoSlotStyleProps, ctx),
      ])
    : mergeParts([], [a as KokoSlotStyleProps, b as KokoSlotStyleProps]);
  if (!byInner) {
    byInner = new WeakMap();
    combineCache.set(a, byInner);
  }
  byInner.set(b, combined);
  return combined as V;
}

function isSlotObject(value: unknown): boolean {
  return (typeof value === "object" && value !== null) || typeof value === "function";
}

/** 자리마다 `combineSlotValues` — 한쪽에만 있는 자리는 그 값을 그대로(같은 정체성으로) 둔다
 * @param outer - 먼저 적용할 바깥쪽 자리별 props.
 * @param inner - 그 위에 병합할 안쪽 자리별 props.
 */
export function combineSlotProps<M extends object>(outer: M | undefined, inner: M | undefined): M | undefined {
  if (!outer) return inner;
  if (!inner) return outer;
  const out: Record<string, unknown> = { ...(outer as Record<string, unknown>) };
  for (const [key, value] of Object.entries(inner)) {
    out[key] = combineSlotValues((outer as Record<string, unknown>)[key] as object | undefined, value as object | undefined);
  }
  return out as M;
}
const Slots = createContext<object | undefined>(undefined);

/** 가장 가까운 표의 자리 설정을 읽는다. */
export function useTableSlots<T extends RowData>() {
  return useContext(Slots) as KokoTableSlotProps<T> | undefined;
}

/** 아래 표 부품의 자리 설정을 바깥 설정 위에 합친다. */
export function TableSlotsProvider<T extends RowData>({ value, children }: {
  value?: KokoTableSlotProps<T>; children?: ReactNode;
}) {
  // 부모가 묶음만 다시 만들면 개별 자리의 참조는 같으므로 행과 칸을 다시 그리지 않는다.
  const stable = useMemo(() => value, [!!value, ...KOKO_TABLE_SLOTS.map(key => value?.[key])]);
  const parent = useTableSlots<T>();
  const combined = useMemo(() => combineSlotProps(parent, stable), [parent, stable]);
  const styles = useMemo((): RendererStyles | undefined => {
    if (!stable) return;
    const { row, cell, headerCell, footerCell, groupRow, detailPanel, ...staticSlots } = stable;
    return staticSlots;
  }, [stable]);
  if (!stable) return <>{children}</>;
  return (
    <Slots.Provider value={combined}>
      <RendererProvider styles={styles}>{children}</RendererProvider>
    </Slots.Provider>
  );
}
