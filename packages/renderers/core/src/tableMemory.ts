'use client';
/**
 * 사용자 설정 기억 — 프리셋(검색 조건 저장)과는 별개로, 사용자가 표를 만지며 바꾼 **화면 설정**
 * (컬럼 폭·순서·표시·고정·페이지 크기·그룹 컬럼 배치)을 표 key 별로 클라이언트에 남겨 다음 방문 때 그대로 되살린다.
 *
 * 저장소는 작은 내장 persist 스토어(기본 localStorage, key `koko-table-memory`). 스토어는 모듈 하나가 앱 전체를 담당하고
 * `createTableMemoryStore({ storage, name })` 로 다른 저장소(sessionStorage·커스텀)를 쓸 수 있다.
 *
 * 예전에는 zustand `persist` 였다. 쓰는 것이 `getState`·`subscribe`·JSON 저장뿐이라 의존을 걷었다 — optional peer 로
 * 선언해 놓고 `kokotable/table` 이 정적으로 import 하던 탓에 zustand 없이 설치하면 import 단계에서 깨졌다.
 * 저장 형식(`{ state: { tables }, version: 0 }`)은 zustand persist 와 같아서 **이미 저장된 기억을 그대로 읽는다**.
 * 스토어 모양(`getState · getInitialState · setState · subscribe`)도 zustand `StoreApi` 와 같아 zustand 의 `useStore` 에 그대로 넘길 수 있다.
 * 프리셋이 검색 조건을 되살리면 여기 값보다 프리셋이 이긴다 — 프리셋은 명시 선택, 기억은 마지막 상태다.
 */
import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import type { ColumnOrderState, ColumnPinningState, ColumnSizingState, RowData, Table, VisibilityState } from "@tanstack/react-table";
import type { AggregationSpec } from "../../../core/src/grouping/aggregate";
import { isNeverVisible } from "../../../core/src/columns/read";
import { PAGE_SIZE_ALL } from "../../../core/src/defaults";
import { useHydrating } from "../../../core/src/hooks/useHydrating";
import type { TableSearch } from "../../../core/src/state/search";
import type { GroupedColumnMode } from "./config";
import { isDisplayColumnId } from "./displayColumnIds";

/** 기억하는 항목 — 전부 사용자가 화면에서 직접 바꾸는 것들이다 */
export interface TableMemory {
  /** 열 ID별 폭(px). */
  columnSizing?: ColumnSizingState;
  /** 표시할 열 ID의 순서. */
  columnOrder?: ColumnOrderState;
  /** 열 ID별 표시 여부. */
  columnVisibility?: VisibilityState;
  /** 왼쪽·오른쪽에 고정할 열 ID 목록. */
  columnPinning?: ColumnPinningState;
  /** 쪽당 행 수. PAGE_SIZE_ALL이면 전체 행을 표시한다. */
  pageSize?: number;
  /** 그룹 기준 열의 재배치·숨김 방식. */
  groupedColumnMode?: GroupedColumnMode;
  /** 그룹 행 집계 명세 — 그룹핑 설정(톱니)에서 바꾼 값 */
  aggregation?: AggregationSpec;
}

/** 기억할 수 있는 항목 이름 하나 — `TableMemory` 의 키(`columnSizing`·`pageSize` …)다. */
export type TableMemoryField = keyof TableMemory;
/** 기억 항목 전체 목록 — `useTableMemory` 의 `include` 기본값이다. */
export const ALL_TABLE_MEMORY_FIELDS: readonly TableMemoryField[] = [
  "columnSizing", "columnOrder", "columnVisibility", "columnPinning", "pageSize", "groupedColumnMode", "aggregation",
];

/** 기억 스토어의 상태 — 표 key 별 기억(`tables`)과 그것을 고치는 `patch`·`clear` 를 담는다. */
export interface TableMemoryState {
  /** 표 키별로 기억한 열 배치와 쪽 크기. */
  tables: Record<string, TableMemory>;
  /** 지정한 표 키의 기억 상태를 부분 병합한다. */
  patch: (key: string, partial: TableMemory) => void;
  /** 표 키의 기억을 삭제한다. 키를 생략하면 모두 삭제한다. */
  clear: (key?: string) => void;
}

/**
 * 기억 스토어 — zustand `StoreApi` 와 같은 모양(`getState · getInitialState · setState · subscribe`)이다.
 * 그래서 zustand 를 쓰는 앱은 `useStore(tableMemoryStore, selector)` 를 그대로 쓸 수 있다.
 */
export interface TableMemoryStore {
  /** 현재 기억 상태와 변경 API를 반환한다. */
  getState(): TableMemoryState;
  /** 스토어의 초기 상태를 반환한다. */
  getInitialState(): TableMemoryState;
  /** 현재 상태를 부분 병합하거나 replace=true로 교체한다. */
  setState(
    partial: Partial<TableMemoryState> | ((state: TableMemoryState) => Partial<TableMemoryState>),
    replace?: boolean,
  ): void;
  /** 상태 변경을 구독하고 구독 해제 함수를 반환한다. */
  subscribe(listener: (state: TableMemoryState, previous: TableMemoryState) => void): () => void;
}

/** 저장소 — `localStorage`·`sessionStorage` 와 같은 모양. `getItem` 은 Promise 를 돌려줘도 된다(비동기 저장소) */
export interface TableMemoryStorage {
  /** 이름에 해당하는 저장 문자열을 읽는다. */
  getItem(name: string): string | null | Promise<string | null>;
  /** 이름에 해당하는 문자열을 저장한다. */
  setItem(name: string, value: string): unknown;
  /** 이름에 해당하는 저장 값을 지운다. */
  removeItem(name: string): unknown;
}

/** `createTableMemoryStore` 의 옵션 — 저장소 key(`name`)와 저장소(`storage`)를 고른다. */
export interface CreateTableMemoryStoreOptions {
  /** persist 이름(저장소 key). 기본 "koko-table-memory" */
  name?: string;
  /** 저장소. 기본 localStorage — SSR 등 없는 환경이면 메모리에만 남는다 */
  storage?: TableMemoryStorage;
}

/** 저장 형식 버전 — zustand persist 의 기본(0)과 같다. 이미 저장된 기억을 그대로 읽으려고 맞춘다 */
const PERSIST_VERSION = 0;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** 프로토타입을 건드리는 키 — 저장값이 어디서 왔든 받지 않는다 */
const UNSAFE_KEYS: ReadonlySet<string> = new Set(["__proto__", "constructor", "prototype"]);

/** `{ [id]: V }` 중 키가 안전하고 값이 `accept` 를 통과한 것만 */
function cleanRecord<V>(value: unknown, accept: (v: unknown) => v is V): Record<string, V> | undefined {
  if (!isRecord(value)) return undefined;
  const out: Record<string, V> = {};
  for (const [key, item] of Object.entries(value)) {
    if (!UNSAFE_KEYS.has(key) && accept(item)) out[key] = item;
  }
  return out;
}

const isString = (v: unknown): v is string => typeof v === "string";
const isBoolean = (v: unknown): v is boolean => typeof v === "boolean";
const isWidth = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v > 0;
const isStringList = (v: unknown): v is string[] => Array.isArray(v) && v.every(isString);
const stringList = (v: unknown): string[] | undefined => (Array.isArray(v) ? v.filter(isString) : undefined);

/**
 * 기억 한 장의 **항목별** 검사 — 저장소 값은 손상됐거나(옛 버전·직접 편집) 다른 탭이 쓴 것일 수 있다.
 * 모양이 틀린 항목만 버리고 나머지는 살린다. 이 값들이 그대로 TanStack 상태로 들어가므로, 배열 자리에 문자열이
 * 오는 식의 값 하나가 표 전체를 죽이지 않게 한다.
 */
export function sanitizeTableMemory(value: unknown): TableMemory | undefined {
  if (!isRecord(value)) return undefined;
  const out: TableMemory = {};
  const sizing = cleanRecord(value.columnSizing, isWidth);
  if (sizing) out.columnSizing = sizing;
  const order = stringList(value.columnOrder);
  if (order) out.columnOrder = order.filter((id) => !UNSAFE_KEYS.has(id));
  const visibility = cleanRecord(value.columnVisibility, isBoolean);
  if (visibility) out.columnVisibility = visibility;
  if (isRecord(value.columnPinning)) {
    const left = stringList(value.columnPinning.left);
    const right = stringList(value.columnPinning.right);
    out.columnPinning = { ...(left ? { left } : {}), ...(right ? { right } : {}) };
  }
  const pageSize = value.pageSize;
  if (typeof pageSize === "number" && Number.isInteger(pageSize) && pageSize > 0 && pageSize <= PAGE_SIZE_ALL) {
    out.pageSize = pageSize;
  }
  if (value.groupedColumnMode === "reorder" || value.groupedColumnMode === "remove" || value.groupedColumnMode === false) {
    out.groupedColumnMode = value.groupedColumnMode;
  }
  const aggregation = cleanRecord(value.aggregation, isStringList);
  if (aggregation) out.aggregation = aggregation as AggregationSpec;
  return out;
}

/** 저장된 JSON → `tables`. 모양이 틀리면 버린다(빈 기억) — 손상된 저장값 하나로 표가 죽지 않게 */
function readPersisted(raw: string | null): Record<string, TableMemory> | undefined {
  if (!raw) return undefined;
  try {
    const parsed: unknown = JSON.parse(raw);
    const tables = isRecord(parsed) && isRecord(parsed.state) ? parsed.state.tables : undefined;
    if (!isRecord(tables)) return undefined;
    const out: Record<string, TableMemory> = {};
    for (const [key, memory] of Object.entries(tables)) {
      if (UNSAFE_KEYS.has(key)) continue;
      const clean = sanitizeTableMemory(memory);
      if (clean) out[key] = clean;
    }
    return out;
  } catch {
    return undefined;
  }
}

/**
 * 사용자 설정 기억 스토어를 새로 만든다 — 기본은 localStorage 의 `koko-table-memory` key 에 저장한다.
 * sessionStorage·커스텀 저장소를 쓰거나 기억을 앱 기본 스토어와 나누고 싶을 때 쓰고, `useTableMemory({ store })` 로 넘긴다.
 * 만들 때 저장소에서 기억을 읽어 오고(비동기 저장소면 끝나는 대로), 모양이 틀린 저장값은 버린다.
 */
export function createTableMemoryStore(options: CreateTableMemoryStoreOptions = {}): TableMemoryStore {
  const { name = "koko-table-memory", storage } = options;
  const resolved: TableMemoryStorage | undefined = storage ?? defaultStorage();
  const listeners = new Set<(state: TableMemoryState, previous: TableMemoryState) => void>();

  const persist = (tables: Record<string, TableMemory>) => {
    if (!resolved) return;
    try {
      resolved.setItem(name, JSON.stringify({ state: { tables }, version: PERSIST_VERSION }));
    } catch {
      // 용량 초과·사생활 모드 — 기억을 못 남길 뿐 화면은 그대로 동작한다
    }
  };

  const setState: TableMemoryStore["setState"] = (partial, replace) => {
    const previous = state;
    const patch = typeof partial === "function" ? partial(state) : partial;
    const next = (replace ? patch : { ...state, ...patch }) as TableMemoryState;
    if (Object.is(next, previous)) return;
    state = next;
    if (next.tables !== previous.tables) persist(next.tables);
    for (const listener of listeners) listener(state, previous);
  };

  let state: TableMemoryState = {
    tables: {},
    patch: (key, partial) => setState((current) => ({ tables: { ...current.tables, [key]: { ...current.tables[key], ...partial } } })),
    clear: (key) => setState((current) => {
      if (key === undefined) return { tables: {} };
      const next = { ...current.tables };
      delete next[key];
      return { tables: next };
    }),
  };
  const initialState = state;

  // 복원 — 동기 저장소(localStorage)면 여기서 바로, 비동기면 끝나는 대로 얹는다
  const hydrate = (raw: string | null) => {
    const tables = readPersisted(raw);
    if (!tables) return;
    const previous = state;
    state = { ...state, tables: { ...tables, ...state.tables } };
    for (const listener of listeners) listener(state, previous);
  };
  try {
    const raw = resolved?.getItem(name) ?? null;
    if (raw && typeof (raw as Promise<string | null>).then === "function") {
      (raw as Promise<string | null>).then(hydrate, () => undefined);
    } else {
      hydrate(raw as string | null);
    }
  } catch {
    // 저장소 접근이 막힌 환경 — 빈 기억으로 시작한다
  }

  return {
    getState: () => state,
    getInitialState: () => initialState,
    setState,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}

/** 기본 저장소 — localStorage. 접근이 막혀 있거나(SSR·사생활 모드) 없으면 메모리에만 남긴다 */
function defaultStorage(): TableMemoryStorage | undefined {
  try {
    if (typeof window !== "undefined" && typeof window.localStorage !== "undefined") return window.localStorage;
  } catch {
    // SecurityError — 저장소 접근 금지
  }
  const map = new Map<string, string>();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v); }, removeItem: (k) => { map.delete(k); } };
}

/** 스토어 구독 — zustand `useStore(store, selector)` 와 같은 역할. selector 결과가 같으면 다시 그리지 않는다 */
function useStoreSelector<S>(store: TableMemoryStore, selector: (state: TableMemoryState) => S): S {
  const selectorRef = useRef(selector);
  selectorRef.current = selector;
  const subscribe = useCallback((onChange: () => void) => store.subscribe(onChange), [store]);
  const read = useCallback(() => selectorRef.current(store.getState()), [store]);
  return useSyncExternalStore(subscribe, read, read);
}

/** 앱 전체 기본 스토어 — `useTableMemory` 가 `store` 를 안 받으면 이것을 쓴다 */
export const tableMemoryStore: TableMemoryStore = createTableMemoryStore();

/** `useTableMemory` 의 옵션 — 표 key·TanStack 표·기억할 항목·저장 지연 등을 받는다. */
export interface UseTableMemoryOptions<T extends RowData> {
  /** 표 key — `useKokoTable({ key })`. 같은 key 는 같은 기억을 쓴다 */
  key: string;
  /** 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스. */
  table: Table<T>;
  /** 페이지 크기를 기억하려면 넘긴다 */
  search?: Pick<TableSearch<T>, "params" | "setPageSize" | "patchParams">;
  /** 그룹 컬럼 배치(KokoTableScreen 상태) */
  groupedColumnMode?: GroupedColumnMode;
  /** 그룹 기준 열의 배치 방식 변경을 전달한다. */
  onGroupedColumnModeChange?: (mode: GroupedColumnMode) => void;
  /** 기억할 항목. 기본 전부 */
  include?: readonly TableMemoryField[];
  /**
   * 저장된 값(`memory`)을 **구독**할지 (기본 true).
   *
   * 구독하면 저장이 일어날 때마다 이 훅을 부른 컴포넌트가 다시 그려진다 — 폭 조절처럼 저장이 잦은 조작에서는
   * 표 전체 재렌더가 한 번씩 더 붙는다. 반환값 중 `clear` 만 쓰는 화면은 `false` 로 둔다(`KokoTableScreen` 이 그렇다).
   * `false` 면 `memory` 는 **마운트 시점의 값**이고 이후 갱신되지 않는다.
   */
  watch?: boolean;
  /** 기억을 읽고 쓸 스토어. 생략하면 기본 localStorage 스토어를 사용한다. */
  store?: TableMemoryStore;
  /** 저장 지연(ms) — 컬럼 폭 드래그처럼 연속으로 바뀌는 값을 모아 쓴다. 기본 250 */
  debounceMs?: number;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const pickKnown = <V,>(record: Record<string, V> | undefined, ids: Set<string>): Record<string, V> | undefined => {
  if (!record) return undefined;
  const entries = Object.entries(record).filter(([id]) => ids.has(id));
  return entries.length === Object.keys(record).length ? record : Object.fromEntries(entries) as Record<string, V>;
};

/**
 * 기억을 **지금 컬럼 구성에 맞춘다** — 같은 key 로 컬럼이 바뀌는 화면(컬럼 정의가 사용자 데이터라 수시로 바뀌는 경우)에서
 * 저장된 기억이 새 열의 설정을 덮어쓰지 않게 한다.
 *
 * 지금 없는 id 는 순서·표시·폭·고정에서 **버리고**, 지금 있는데 기억에 없는 id 는 **손대지 않는다** —
 * 순서에 없는 컬럼은 TanStack 이 기본 자리(뒤)로 흘리고, 표시·폭·고정은 값이 없으면 정의 기본값이다.
 * 기억 전체를 버리지 않으므로 **남아 있는 열의 폭·순서는 지켜진다**(지문을 key 에 섞는 방식은 그것까지 잃는다).
 *
 * 표시 전용 열(`koko-row-*`)은 사용자가 정한 순서가 아니라 **구조**다. 순서를 복원할 때 지금 표의 자리에
 * 그대로 끼워 넣는다 — 기억된 순서에 없다고 걸러 내면 TanStack 이 뒤로 흘려 "모두 펼치기" 열이 마지막 칸으로
 * 간다. 저장할 때도 빼 두므로, 소비 앱이 표시 열을 켜고 끄더라도 기억이 깨지지 않는다.
 *
 * @param columnIds - 현재 열 ID 목록.
 */
export function reconcileTableMemory(memory: TableMemory, columnIds: readonly string[]): TableMemory {
  const ids = new Set(columnIds);
  return {
    ...memory,
    ...(memory.columnOrder ? { columnOrder: restoreColumnOrder(memory.columnOrder, columnIds) } : {}),
    ...(memory.columnVisibility ? { columnVisibility: pickKnown(memory.columnVisibility, ids) } : {}),
    ...(memory.columnSizing ? { columnSizing: pickKnown(memory.columnSizing, ids) } : {}),
    ...(memory.columnPinning ? {
      columnPinning: {
        ...(memory.columnPinning.left ? { left: memory.columnPinning.left.filter((id) => ids.has(id)) } : {}),
        ...(memory.columnPinning.right ? { right: memory.columnPinning.right.filter((id) => ids.has(id)) } : {}),
      },
    } : {}),
  };
}

/**
 * 저장된 순서 + 지금 컬럼 = 쓸 수 있는 순서.
 *
 * 표시 전용 열은 **지금 표에서의 자리**를 그대로 쓰고, 그 사이를 기억된 순서(지금 없는 id 제외)로 채운다.
 * 기억에 없는 새 데이터 열은 자연 순서 그대로 뒤에 남는다.
 *
 * @param saved - 복원할 저장 열 순서.
 * @param columnIds - 현재 열 ID 목록.
 */
export function restoreColumnOrder(saved: readonly string[], columnIds: readonly string[]): string[] {
  const present = new Set(columnIds);
  // 지금 없는 id 는 버린다. 표시 열은 기억에 있더라도 아래에서 지금 자리로 다시 넣는다
  const kept = saved.filter((id) => present.has(id) && !isDisplayColumnId(id));
  const displays = columnIds.filter(isDisplayColumnId);
  // 기억된 순서가 비었으면(사용자가 옮긴 적 없음) 순서를 정하지 않는다 — 표시 열만 담으면 데이터 열이 그 뒤로 밀린다
  if (displays.length === 0 || kept.length === 0) return kept;

  // 표시 열을 **지금 표에서의 자리**에 끼운다 — 앞쪽(펼침·선택·번호)은 앞에, 행 액션은 뒤에 간다.
  // 목록에 없으면 TanStack 이 뒤로 흘려 "모두 펼치기" 열이 마지막 칸으로 갔다
  const order = [...kept];
  for (const id of displays) {
    order.splice(Math.min(columnIds.indexOf(id), order.length), 0, id);
  }
  return order;
}

/** 말단 열 id 를 **선언 차례**로 — `getAllLeafColumns` 는 지금 순서를 거친 차례라 순서에 없는 표시 열이 이미 끝에 가 있다 */
function declaredLeafIds<T extends RowData>(table: Table<T>): string[] {
  return table.getAllFlatColumns().filter((column) => column.columns.length === 0).map((column) => column.id);
}

/** 저장용 순서 — 표시 전용 열은 구조라 기억하지 않는다
 * @param order - 표시 전용 열 ID를 제거할 열 순서.
 */
export function forgetDisplayColumns(order: readonly string[] | undefined): string[] | undefined {
  return order ? order.filter((id) => !isDisplayColumnId(id)) : order;
}

/**
 * 영구 숨김(`visibility: "never"`) 열의 표시 여부는 **구조이지 사용자가 정한 것이 아니다**.
 *
 * `never` 는 TanStack 상태에서 늘 `false` 라, 그대로 저장하면 기억에 `false` 가 박힌다. 나중에 선언이
 * 바뀌어 그 열이 보여야 할 때 복원이 옛 `false` 로 덮어써서 **코드로 켠 열이 안 보인다.**
 * 표시 전용 열(`koko-row-*`)을 순서에서 빼는 것과 같은 이유다 — 구조는 선언이 정하고, 기억은 손댄 것만 담는다.
 *
 * **저장할 때만** 건다. 복원 쪽에도 같은 걸 걸어 봤자 아무것도 안 바뀐다 — 지금 `never` 인 열은
 * 기억을 버리든 말든 선언이 숨기고, `never` 가 풀린 열은 "구조라서 박힌 false" 와 "사용자가 끈 false" 를
 * 구별할 길이 없다. 그래서 **이미 쓰인 기억은 한 번 지워야** 한다 — 그건 소비 앱 몫이다.
 */
function forgetNeverVisible<T extends RowData>(
  visibility: VisibilityState | undefined, table: Table<T>,
): VisibilityState | undefined {
  if (!visibility) return visibility;
  const out: VisibilityState = {};
  for (const [id, shown] of Object.entries(visibility)) {
    const column = table.getColumn(id);
    if (column && isNeverVisible(column.columnDef as never)) continue;
    out[id] = shown;
  }
  return out;
}

/** 고정 상태의 비교용 정규형 — TanStack 기본값은 `{ left: [], right: [] }` 이고 기억에는 한쪽만 있을 수 있다 */
const normalizePinning = (pinning: ColumnPinningState | undefined): Required<ColumnPinningState> => ({
  left: pinning?.left ?? [], right: pinning?.right ?? [],
});

/**
 * 저장된 값을 TanStack 상태에 넣는다 — **값이 이미 같으면 부르지 않는다.**
 * TanStack 의 `setColumnX` 는 같은 값이라도 상태 객체를 새로 만들어 리렌더를 부르므로,
 * 복원이 두 번 돌아도(StrictMode·key 왕복) 상태가 흔들리지 않으려면 여기서 걸러야 한다.
 */
function applyTableMemory<T extends RowData>(table: Table<T>, saved: TableMemory, has: (field: TableMemoryField) => boolean): void {
  const state = table.getState();
  if (has("columnSizing") && saved.columnSizing && !same(saved.columnSizing, state.columnSizing)) {
    table.setColumnSizing(saved.columnSizing);
  }
  if (has("columnOrder") && saved.columnOrder && !same(saved.columnOrder, state.columnOrder)) {
    table.setColumnOrder(saved.columnOrder);
  }
  if (has("columnVisibility") && saved.columnVisibility) {
    const merged = { ...state.columnVisibility, ...saved.columnVisibility };
    if (!same(merged, state.columnVisibility)) table.setColumnVisibility(merged);
  }
  if (has("columnPinning") && saved.columnPinning) {
    const next = normalizePinning(saved.columnPinning);
    if (!same(next, normalizePinning(state.columnPinning))) table.setColumnPinning(next);
  }
}

/**
 * 표 하나의 화면 설정을 기억·복원한다.
 * - 마운트 때 저장된 값을 TanStack 상태(`setColumnSizing` 등)와 `search.setPageSize` 에 넣는다
 * - 이후 그 상태가 바뀌면(사용자 조작) debounce 뒤 스토어에 쓴다
 * 반환 `clear()` 는 이 표의 기억을 지우고 상태를 정의 기본값(`initialState`)으로 되돌린다 — 기본 숨김 컬럼은 숨김으로 남는다.
 *
 * 복원은 **key(·store) 당 한 번**이다. `table` 은 ref 로 읽고 의존성에 두지 않는다 — 소비 앱이 렌더마다
 * 새 `table` 래퍼·`columns`·`data` 를 넘겨도 복원이 다시 돌지 않는다(복원 → 리렌더 → 새 table → 복원 … 의 무한 루프).
 */
export function useTableMemory<T extends RowData>(options: UseTableMemoryOptions<T>) {
  const {
    key, table, search, groupedColumnMode, onGroupedColumnModeChange,
    include = ALL_TABLE_MEMORY_FIELDS, store = tableMemoryStore, debounceMs = 250, watch = true,
  } = options;
  // 구독은 `memory` 를 읽는 화면만 필요하다 — 안 읽는 화면에서는 저장마다 재렌더가 붙을 뿐이다
  const watched = useStoreSelector(store, (s) => (watch ? s.tables[key] : undefined));
  const initial = useRef<TableMemory | undefined>(store.getState().tables[key]);
  const memory = watch ? watched : initial.current;
  const has = (field: TableMemoryField) => include.includes(field);
  // 복원이 끝난 뒤(다음 tick 부터)의 상태 변화만 사용자 조작으로 보고 저장한다
  const restored = useRef(false);
  // 이미 복원한 (store, key) — 같은 짝이면 다시 돌지 않는다 (StrictMode 의 이펙트 재실행 포함)
  const restoredFor = useRef<{ store: TableMemoryStore; key: string } | null>(null);
  // 렌더마다 바뀔 수 있는 것들은 ref 로 — 복원 이펙트의 의존성에서 뺀다
  const tableRef = useRef(table);
  tableRef.current = table;
  const hasRef = useRef(has);
  hasRef.current = has;
  const modeRef = useRef(onGroupedColumnModeChange);
  modeRef.current = onGroupedColumnModeChange;
  const searchRef = useRef(search);
  searchRef.current = search;
  // 기억을 넣기 전의 검색 조건 조각 — `clear()` 가 여기로 되돌린다
  const beforeRestore = useRef<{ pageSize: number; aggregation: AggregationSpec | undefined } | null>(null);

  // ── 복원: (store, key) 마다 한 번 ──
  // 서버가 그린 화면을 이어받는 렌더에는 링크의 쪽이 아직 없다 — 다음 렌더에서 되살려야 링크의 쪽을 지킨다
  const hydrating = useHydrating();
  useEffect(() => {
    if (hydrating) return;
    const done = restoredFor.current;
    if (!(done && done.store === store && done.key === key)) {
      restoredFor.current = { store, key };
      restored.current = false;

      const current = tableRef.current;
      const stored = store.getState().tables[key];
      // 같은 key 인데 컬럼 구성이 바뀌었을 수 있다 — 지금 컬럼에 맞춰 걸러서 되살린다
      const saved = stored && reconcileTableMemory(stored, declaredLeafIds(current));
      const params = searchRef.current?.params;
      if (params) beforeRestore.current = { pageSize: params.pagination.pageSize, aggregation: params.aggregation };
      if (saved) {
        const has = hasRef.current;
        applyTableMemory(current, saved, has);
        const search = searchRef.current;
        // 마운트 때 이미 첫 쪽이 아닌 쪽이 걸려 있으면 공유 링크(또는 앱 초기값)가 쪽을 준 것이다 —
        // 쪽 크기를 되살리면 `setPageSize` 가 쪽을 0 으로 돌려 링크를 보낸 사람이 본 쪽이 아니게 된다
        const linkGavePage = (search?.params.pagination.pageIndex ?? 0) > 0;
        if (
          has("pageSize") && saved.pageSize && search && !linkGavePage
          && search.params.pagination.pageSize !== saved.pageSize
        ) {
          search.setPageSize(saved.pageSize);
        }
        // 집계는 `TableMemory` 가 아니라 검색 조건에 산다 — 되돌릴 때도 그쪽으로 넣는다
        if (has("aggregation") && saved.aggregation && search && !same(search.params.aggregation, saved.aggregation)) {
          search.patchParams({ aggregation: saved.aggregation });
        }
        if (has("groupedColumnMode") && saved.groupedColumnMode !== undefined) modeRef.current?.(saved.groupedColumnMode);
      }
    }
    // 복원으로 생긴 상태 변경은 저장하지 않는다 — 다음 tick 부터 사용자 조작으로 본다.
    // 타이머는 가드 밖에서 건다 — StrictMode 가 이펙트를 정리·재실행할 때 첫 타이머가 지워지므로, 재실행에서도 다시 걸어야 저장이 열린다
    const id = setTimeout(() => { restored.current = true; }, 0);
    return () => clearTimeout(id);
  }, [key, store, hydrating]);

  // 표시 열(`koko-row-*`)은 복원보다 늦게 등록된다(화면이 레이아웃 이펙트로 끼운다). 그때 되살린 순서에 없으면
  // TanStack 이 뒤로 흘려 선택·펼침 열이 오른쪽 끝에 가므로, 등록된 뒤 제자리(앞·뒤)에 끼운다
  const leafKey = declaredLeafIds(table).join("\u0000");
  useEffect(() => {
    const current = tableRef.current;
    const order = current.getState().columnOrder;
    const ids = declaredLeafIds(current);
    if (order.length === 0 || ids.filter(isDisplayColumnId).every((id) => order.includes(id))) return;
    current.setColumnOrder(restoreColumnOrder(order, ids));
  }, [leafKey]);

  // ── 저장: 상태 조각이 바뀌면 debounce 뒤 patch ──
  const state = table.getState();
  const snapshot: TableMemory = {
    ...(has("columnSizing") ? { columnSizing: state.columnSizing } : {}),
    // 표시 전용 열은 구조라 기억하지 않는다 — 켜고 끌 때 기억이 깨지지 않게
    ...(has("columnOrder") ? { columnOrder: forgetDisplayColumns(state.columnOrder) } : {}),
    // 영구 숨김 열은 구조라 기억하지 않는다 — 나중에 선언이 바뀌어 보여야 할 때 옛 false 가 덮지 않게
    ...(has("columnVisibility") ? { columnVisibility: forgetNeverVisible(state.columnVisibility, table) } : {}),
    ...(has("columnPinning") ? { columnPinning: state.columnPinning } : {}),
    ...(has("pageSize") && search ? { pageSize: search.params.pagination.pageSize } : {}),
    ...(has("aggregation") && search && search.params.aggregation ? { aggregation: search.params.aggregation } : {}),
    ...(has("groupedColumnMode") && groupedColumnMode !== undefined ? { groupedColumnMode } : {}),
  };
  const serialized = JSON.stringify(snapshot);
  // 아직 쓰지 않은 저장 — 지연 중에 표가 사라져도(페이지 이동) 마지막 조작을 잃지 않게 언마운트 때 쓴다
  const pending = useRef<(() => void) | null>(null);
  useEffect(() => {
    pending.current = null;
    if (!restored.current) return;
    const current = store.getState().tables[key] ?? {};
    const next = JSON.parse(serialized) as TableMemory;
    // 저장본과 같으면 쓰지 않는다 — 쓰면 `memory` 참조가 바뀌어 리렌더만 부른다
    if (same({ ...current, ...next }, current)) return;
    const write = () => { pending.current = null; store.getState().patch(key, next); };
    pending.current = write;
    const id = setTimeout(write, debounceMs);
    return () => clearTimeout(id);
  }, [serialized, key, store, debounceMs]);
  useEffect(() => () => pending.current?.(), []);

  // `reset*(true)` 는 빈 상태(`{}`)라 `setVisibility({ column: "hidden" })` 기본 숨김이 전부 살아났다.
  // 인자 없는 reset 은 `initialState` 로 — `useDataTable` 이 정의의 표시 기본값을 거기 싣는다
  const clear = () => {
    pending.current = null;
    store.getState().clear(key);
    table.resetColumnSizing();
    table.resetColumnOrder();
    table.resetColumnVisibility();
    table.resetColumnPinning();
    // 기억하는 검색 조건 조각도 정의 초기값으로 — 안 그러면 지운 기억이 다음 저장에 그대로 다시 쓰인다
    const initial = beforeRestore.current;
    if (search && initial) {
      if (has("pageSize") && search.params.pagination.pageSize !== initial.pageSize) search.setPageSize(initial.pageSize);
      if (has("aggregation") && !same(search.params.aggregation, initial.aggregation)) {
        search.patchParams({ aggregation: initial.aggregation });
      }
    }
  };

  return { memory, clear };
}
