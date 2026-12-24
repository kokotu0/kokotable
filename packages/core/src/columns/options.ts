/**
 * 선택지 슬라이스 — 어느 열에나 얹는 `options`(`setOptions`)가 남기는 것과 그것을 읽는 쪽.
 *
 * 고정 목록은 지금처럼 `meta.selectOptions`(`columns/read.ts`)에 글자 값으로 저장된다. `load(fn)` 으로 준 목록은 열 정의에
 * 불러오는 함수만 남고(`optionsLoad`), 표가 처음 그려질 때(`useDataTable`) 한 번 불러 그 결과를 여기 가게에 둔다.
 * 읽는 쪽은 `selectOptionsOf(column)` 하나로 둘을 구별하지 않고 본다 — 아직 못 불렀으면 `undefined`.
 */
import type { SelectOption } from "../types/column";
import { ALL_FILTER_VALUE } from "../filters/list";
import { DEFAULT_OPTION_LABELS } from "./optionLabels";
import type { CascadeItem, LoadedOptions, OptionItem } from "./props";

/** `ColumnMeta` 슬라이스 */
export interface OptionsMeta {
  /** `load(fn)` 으로 준 선택지 — 표가 처음 그려질 때 부른다 */
  optionsLoad?: LoadedOptions<OptionItem<unknown>>;
  /** 불러온 목록 앞에 '전체' 항목을 붙일지 (`filter.allOption`, 기본 true) */
  optionsAll?: boolean;
}

/** `items` 는 마지막으로 받은 목록 — 다시 부르는 동안에도, 그것이 실패해도 남는다 */
interface LoadState {
  status: "loading" | "done" | "error";
  items?: readonly OptionItem<unknown>[];
}

const states = new WeakMap<LoadedOptions<OptionItem<unknown>>, LoadState>();
const listeners = new WeakMap<LoadedOptions<OptionItem<unknown>>, Set<() => void>>();

function notify(loader: LoadedOptions<OptionItem<unknown>>): void {
  for (const listener of listeners.get(loader) ?? []) listener();
}

/**
 * 불러오기를 시작한다 — 표가 마운트될 때 한 번. 같은 불러오기가 아직 도는 중이면 새로 부르지 않는다.
 * 처음부터 실패하면 선택지 없이(값 그대로) 그리고, 다음 마운트에서 다시 부른다. 전에 받은 목록이 있으면 그것을 계속 쓴다.
 */
export function startOptionsLoad(loader: LoadedOptions<OptionItem<unknown>>): void {
  const before = states.get(loader);
  if (before?.status === "loading") return;
  const items = before?.items;
  let result: readonly OptionItem<unknown>[] | Promise<readonly OptionItem<unknown>[]>;
  try {
    result = loader.load();
  } catch {
    states.set(loader, { status: "error", items });
    notify(loader);
    return;
  }
  if (!isPromise(result)) {
    states.set(loader, { status: "done", items: result });
    notify(loader);
    return;
  }
  states.set(loader, { status: "loading", items });
  result.then(
    (loaded) => { states.set(loader, { status: "done", items: loaded }); notify(loader); },
    () => { states.set(loader, { status: "error", items }); notify(loader); },
  );
  // 처음 부르는 것은 부르기 전부터 '불러오는 중' 으로 보인다
  if (before) notify(loader);
}

/** 불러오기가 끝나거나 바뀌면 부른다 — 돌려준 함수로 끊는다 */
export function subscribeOptionsLoad(loader: LoadedOptions<OptionItem<unknown>>, listener: () => void): () => void {
  let set = listeners.get(loader);
  if (!set) listeners.set(loader, (set = new Set()));
  set.add(listener);
  return () => { set!.delete(listener); };
}

/** 마지막으로 불러온 항목 — 한 번도 받지 못했으면 `undefined` */
export function loadedItemsOf<I extends OptionItem<unknown>>(loader: LoadedOptions<I> | undefined): readonly I[] | undefined {
  if (!loader) return undefined;
  return states.get(loader as LoadedOptions<OptionItem<unknown>>)?.items as readonly I[] | undefined;
}

/** 아직 불러오는 중인가(시작 전 포함) — 필터 입력이 '불러오는 중' 을 보인다 */
export function isOptionsLoading(loader: LoadedOptions<OptionItem<unknown>> | undefined): boolean {
  if (!loader) return false;
  const state = states.get(loader);
  return state === undefined || state.status === "loading";
}

/** 지금 목록이 마지막 요청의 답인가 — 다시 부르는 중이거나 그것이 실패했으면 옛 목록이다 */
export function isOptionsCurrent(items: ReadonlyArray<OptionItem<unknown>> | LoadedOptions<OptionItem<unknown>>): boolean {
  return Array.isArray(items) || states.get(items as LoadedOptions<OptionItem<unknown>>)?.status === "done";
}

function isPromise<V>(value: unknown): value is Promise<V> {
  return typeof (value as { then?: unknown } | null)?.then === "function";
}

/** 선택지 항목 → 저장 모양(값은 글자). 코어가 써넣는 문구 자리(`labelKey`)·조상 경로(`ancestorChain`)는 그대로 둔다 */
export function toSelectOptions(items: ReadonlyArray<OptionItem<unknown> & Partial<Pick<SelectOption, "labelKey" | "ancestorChain">> & { parent?: unknown }>): SelectOption[] {
  return items.map((item) => ({
    label: item.label,
    value: String(item.value),
    ...(item.parent !== undefined && item.parent !== null ? { parent: String(item.parent) } : {}),
    ...(item.ancestorChain ? { ancestorChain: item.ancestorChain } : {}),
    ...(item.labelKey ? { labelKey: item.labelKey } : {}),
    ...(item.inactive ? { inactive: true } : {}),
  }));
}

const ALL_OPTION: SelectOption = { label: DEFAULT_OPTION_LABELS.allOption, value: ALL_FILTER_VALUE, labelKey: "allOption" };

/** '전체' 항목을 붙이거나 뗀다 — 이미 붙어 있으면 한 번만 */
export function withAllOption(options: SelectOption[], all: boolean): SelectOption[] {
  const rest = options.filter((option) => option.value !== ALL_FILTER_VALUE);
  return all ? [ALL_OPTION, ...rest] : rest;
}

// 같은 불러온 목록에는 같은 배열을 돌려준다 — 읽는 쪽의 메모가 깨지지 않게
const selectCache = new WeakMap<readonly OptionItem<unknown>[], { all?: SelectOption[]; bare?: SelectOption[] }>();

/** 불러온 항목의 저장 모양 — 아직이면 `undefined` */
export function loadedSelectOptions(meta: OptionsMeta | undefined): SelectOption[] | undefined {
  const items = loadedItemsOf(meta?.optionsLoad);
  if (!items) return undefined;
  const all = meta?.optionsAll !== false;
  let cached = selectCache.get(items);
  if (!cached) selectCache.set(items, (cached = {}));
  const slot = all ? "all" : "bare";
  return (cached[slot] ??= withAllOption(toSelectOptions(items), all));
}

/** 단계 항목(고정 목록 또는 불러온 것) — 아직 못 불렀으면 `undefined` */
export function cascadeItemsOf(
  items: ReadonlyArray<CascadeItem<unknown, unknown>> | LoadedOptions<CascadeItem<unknown, unknown>>,
): ReadonlyArray<CascadeItem<unknown, unknown>> | undefined {
  return Array.isArray(items) ? items : loadedItemsOf(items as LoadedOptions<CascadeItem<unknown, unknown>>);
}

/** 이 열의 `load(fn)` 선택지가 아직 불러오는 중인가
 * @param column - 대상 열.
 */
export function optionsLoadingOf(column: { meta?: unknown } | undefined): boolean {
  return isOptionsLoading((column?.meta as OptionsMeta | undefined)?.optionsLoad);
}
