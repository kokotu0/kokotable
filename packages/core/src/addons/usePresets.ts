/**
 * 프리셋 훅 — `PresetStore` 를 붙여 목록·저장·적용·기본 지정을 한 곳에서 한다.
 *
 * 조작이 끝날 때마다 `store.list` 를 다시 읽어 서버가 채운 id·시각·기본 플래그를 화면에 반영한다.
 *
 * 적용은 `applyPresetState(table, state, { setDensity })` 그대로다. `table` 이 없으면
 * (검색 상태만 있는 카드 화면 등) `activeId` 만 바뀌고 실제 적용은 `onApply` 가 한다.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RowData } from "@tanstack/react-table";
import type { DataTable } from "../types/table";
import type { KokoTableInstance } from "../options/types";
import { TABLE_BUNDLE, bundleOf } from "../options/instance";
import { applyPresetState, extractPresetState, sanitizePivotSpec, type PresetDensity, type PresetState } from "./preset";
import type { PivotSpec } from "../pivot/runClientPivot";
import type { PresetInput, PresetScope, PresetStore, TablePreset } from "./presetStore";

/** `usePresets` 의 옵션이다 — 표 식별자·저장소·적용할 표와 density, 기본 프리셋 자동 적용 여부를 정한다. */
export interface UsePresetsOptions<T extends RowData> {
  /** `useKokoTable` 이 준 표 — `extractCurrent` / `apply` 가 이 표의 상태를 읽고 쓰고, 프리셋은 표의 `key` 로 묶여 저장된다 */
  table?: KokoTableInstance<T> | DataTable<T>;
  /** 프리셋을 읽고 쓰는 저장소. */
  store: PresetStore;
  /** @internal 표 키 — 표 객체 없이(TanStack 표 · 검색 상태만) 쓸 때. 표 객체를 주면 그 표의 `key` */
  tableKey?: string;
  /** 표에 없는 density 상태 — 저장 시 실리고 적용 시 `setDensity` 로 돌아온다 */
  density?: PresetDensity;
  /** 지금 `usePivot` 에 준 명세 — 저장 시 실리고, 피벗이 든 프리셋을 적용하면 `setPivot` 으로 돌아온다 */
  pivot?: PivotSpec;
  /** 검색 조건과 열 설정을 건드리지 않고 피벗만 저장 · 적용 · 비교한다. */
  pivotOnly?: boolean;
  /** 프리셋의 피벗 명세를 받을 곳(보통 `usePivot` 에 넘기는 상태의 setter) */
  setPivot?: (spec: PivotSpec) => void;
  /** 프리셋의 밀도를 화면에 적용할 콜백. */
  setDensity?: (density: PresetDensity) => void;
  /** 첫 목록 로드 때 기본 프리셋을 자동 적용한다 (마운트 이후라 첫 조회가 한 번 더 나간다) */
  autoApplyDefault?: boolean;
  /** `table` 없이 쓰거나 적용 뒤 추가 작업이 필요할 때 — `apply(id)` 직후 불린다 */
  onApply?: (preset: TablePreset) => void;
  /** 저장소 작업이 실패했을 때 호출한다. */
  onError?: (error: unknown) => void;
}

/** `Presets.save` 의 옵션이다 — 공유 범위·기본 여부와 저장할 상태(없으면 지금 표 상태)를 정한다. */
export interface SavePresetOptions {
  /** 저장할 프리셋의 공개 범위. */
  scope?: PresetScope;
  /** 저장 후 기본 프리셋으로 지정할지 여부. */
  isDefault?: boolean;
  /** 미지정이면 `extractCurrent()` */
  state?: PresetState;
}

/** `Presets.update` 로 바꿀 수 있는 프리셋 필드다 — 이름·범위·기본 여부·상태 중 일부만 넘긴다. */
export type PresetPatch = Partial<Pick<TablePreset, "name" | "scope" | "isDefault" | "state">>;

/** `usePresets` 가 돌려주는 프리셋 도구다 — 목록·활성/기본 프리셋·진행 상태와 저장·수정·삭제·적용·기본 지정 함수를 담는다. */
export interface Presets {
  /** 현재 표에서 불러온 프리셋 목록. */
  presets: TablePreset[];
  /** 현재 검색 상태와 내용이 같은 프리셋 id (없으면 null). 칩 적용뿐 아니라 손으로 같은 조건을 만들어도 켜진다 */
  activeId: string | null;
  /** 현재 적용한 프리셋. 없으면 null. */
  activePreset: TablePreset | null;
  /** 자동 적용할 기본 프리셋. 없으면 null. */
  defaultPreset: TablePreset | null;
  /** 목록을 읽는 중 (첫 로드·refresh) */
  loading: boolean;
  /** 저장·삭제·기본 지정이 진행 중 — 버튼 비활성화용 */
  busy: boolean;
  /** 마지막 저장소 작업의 오류. 없으면 null. */
  error: unknown | null;
  /**
   * 저장소가 기본 지정을 따로 받는가(`PresetStore.setDefault` 가 있음). 그러면 기본 지정이 프리셋 자체를 고치지 않으므로
   * 고칠 수 없는 프리셋(남의 공유 프리셋)도 내 기본으로 고를 수 있다. 없으면 기본 지정이 프리셋의 `isDefault` 를 고쳐 저장한다
   */
  separateDefault: boolean;
  /** 현재 표 상태를 새 프리셋으로 저장하고 활성으로 표시한다 */
  save(name: string, options?: SavePresetOptions): Promise<TablePreset>;
  /** 이름·범위·기본·상태 일부를 바꾼다 */
  update(id: string, patch: PresetPatch): Promise<TablePreset>;
  /** "현재 상태를 덮어쓰기" — `update(id, { state: extractCurrent() })` */
  overwrite(id: string): Promise<TablePreset>;
  /** 프리셋을 삭제하고 목록을 갱신한다. */
  remove(id: string): Promise<void>;
  /** 표에 적용 (동기 — 이미 읽어 둔 목록에서 찾는다) */
  apply(id: string): void;
  /** 기본 프리셋을 지정한다. null이면 해제한다. */
  setDefault(id: string | null): Promise<void>;
  /** 저장소에서 프리셋 목록을 다시 읽는다. */
  refresh(): Promise<void>;
  /** 현재 검색·열 배치 상태를 저장 가능한 형태로 추출한다. */
  extractCurrent(): PresetState;
  /** 활성 프리셋 ID만 바꾼다. 검색 상태는 적용하지 않는다. */
  setActiveId(id: string | null): void;
}

function isRecord(value: unknown): value is Record<string, any> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * 저장소가 돌려준 목록 — 저장소(localStorage·서버)는 손상·조작될 수 있다. 렌더가 죽지 않게
 * 객체가 아닌 항목은 버리고 `name` 은 문자열로, `state` 는 객체로 고친다. 검색 상태 자체는 적용할 때
 * `applyPresetState` 가 `sanitizeSearchState` 로 거른다.
 */
function normalizePresets(list: unknown): TablePreset[] {
  if (!Array.isArray(list)) return [];
  const out: TablePreset[] = [];
  for (const item of list) {
    if (!isRecord(item)) continue;
    const preset = item as TablePreset;
    out.push({
      ...preset,
      name: typeof preset.name === "string" ? preset.name : String(preset.name ?? ""),
      state: isRecord(preset.state) ? preset.state : {},
    });
  }
  return out;
}

/**
 * 프리셋의 "검색 부분" 만 정규화한 비교 키 — 컬럼 UI(표시·폭·고정)·density 는 활성 판정에서 뺀다.
 * 렌더 중에 저장된 상태마다 부르므로 모양이 틀린 상태에도 throw 하지 않는다.
 */
export function searchStateKey(state: PresetState): string {
  const s: PresetState = isRecord(state) ? state : {};
  const filters = (Array.isArray(s.columnFilters) ? [...s.columnFilters] : [])
    .filter((f) => isRecord(f) && typeof f.id === "string"
      && f.value !== undefined && f.value !== null && f.value !== "" && !(Array.isArray(f.value) && f.value.length === 0))
    .sort((a, b) => a.id.localeCompare(b.id));
  const fns = Object.entries(isRecord(s.columnFilterFns) ? s.columnFilterFns : {})
    .filter(([id]) => filters.some((f) => f.id === id)).sort(([a], [b]) => a.localeCompare(b));
  try {
    return JSON.stringify({
      f: filters, fns, stages: s.filterStages,
      g: s.globalFilter ?? "",
      s: (Array.isArray(s.sorting) ? s.sorting : []).filter(isRecord).map((e) => ({ id: e.id, desc: !!e.desc })),
      gr: Array.isArray(s.grouping) ? s.grouping : [],
    });
  } catch {
    // 순환 참조 등 — 어떤 현재 상태와도 같지 않은 키
    return "\u0000invalid";
  }
}

/** 피벗 명세의 비교 키 — 모양 검사를 거친 꼴이라 키 순서 · 갈래 · 틀린 항목이 달라도 같은 보기면 같다 */
function pivotState(spec: unknown): PresetState {
  const pivot = sanitizePivotSpec(spec);
  return pivot ? { pivot } : {};
}

function pivotKey(spec: unknown): string | null {
  const safe = sanitizePivotSpec(spec);
  return safe ? JSON.stringify(safe) : null;
}

/**
 * `PresetStore` 를 붙여 프리셋 목록·저장·적용·기본 지정을 한 곳에서 다루는 훅이다.
 * 조작이 끝날 때마다 `store.list` 를 다시 읽는다. `table` 을 주면 표 상태를 읽고 쓰고, 없으면 `onApply` 가 적용을 맡는다.
 */
export function usePresets<T extends RowData>(options: UsePresetsOptions<T>): Presets {
  const { store, pivotOnly = false, density, setDensity, pivot, setPivot, autoApplyDefault = false, onApply, onError } = options;
  const bundle = options.table && (options.table as unknown as Record<symbol, unknown>)[TABLE_BUNDLE] !== undefined
    ? bundleOf(options.table as KokoTableInstance<T>) : undefined;
  const table = bundle ? bundle.tanstack : options.table as DataTable<T> | undefined;
  const tableKey = options.tableKey ?? bundle?.definition.key;
  if (tableKey === undefined) throw new Error("[koko-table] usePresets: table 에 useKokoTable 이 준 표를 넘기세요 — 프리셋은 표의 key 로 묶여 저장됩니다.");

  const [presets, setPresets] = useState<TablePreset[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown | null>(null);

  // 최신 값을 콜백 안에서 읽는다 — 의존성 배열이 매 렌더 바뀌어 effect 가 재실행되는 것을 막는다
  const latest = useRef({ table, density, setDensity, pivotOnly, pivot, setPivot, onApply, onError, store });
  latest.current = { table, density, setDensity, pivotOnly, pivot, setPivot, onApply, onError, store };

  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  // 늦게 도착한 옛 응답이 새 목록을 덮지 않도록 요청 번호를 매긴다
  const requestSeq = useRef(0);

  const fail = useCallback((err: unknown) => {
    if (!mounted.current) return;
    setError(err);
    latest.current.onError?.(err);
  }, []);

  const load = useCallback(async (opts: { silent?: boolean } = {}) => {
    const seq = ++requestSeq.current;
    if (!opts.silent) setLoading(true);
    try {
      const list = await latest.current.store.list(tableKey);
      if (!mounted.current || seq !== requestSeq.current) return;
      setPresets(normalizePresets(list));
      setError(null);
    } catch (err) {
      if (seq === requestSeq.current) fail(err);
    } finally {
      if (mounted.current && seq === requestSeq.current) setLoading(false);
    }
  }, [tableKey, fail]);

  // tableKey 나 store 가 바뀌면 다시 읽는다
  useEffect(() => {
    void load();
  }, [load, store]);

  const extractCurrent = useCallback((): PresetState => {
    const { table: t, density: d, pivot: pv } = latest.current;
    if (latest.current.pivotOnly) return pivotState(pv);
    if (!t) return {};
    return extractPresetState(t, { ...(d !== undefined && { density: d }), ...(pv && { pivot: pv }) });
  }, []);

  const applyPreset = useCallback((preset: TablePreset) => {
    const { table: t, setDensity: sd, setPivot: sp, onApply: cb } = latest.current;
    if (t) applyPresetState(t, preset.state, { pivotOnly: latest.current.pivotOnly, ...(sd && { setDensity: sd }), ...(sp && { setPivot: sp }) });
    else if (sp && isRecord(preset.state)) {
      // 표 없이 피벗만 쓰는 화면도 프리셋으로 보기를 바꾼다
      const spec = sanitizePivotSpec(preset.state.pivot);
      if (spec) sp(spec);
    }
    setActiveId(preset.id);
    cb?.(preset);
  }, []);

  // 첫 로드 뒤 기본 프리셋 자동 적용 — 한 번만
  const autoApplied = useRef(false);
  useEffect(() => {
    if (!autoApplyDefault || loading || autoApplied.current) return;
    const preset = presets.find((p) => p.isDefault);
    if (!preset) return;
    autoApplied.current = true;
    applyPreset(preset);
  }, [autoApplyDefault, loading, presets, applyPreset]);

  const run = useCallback(async <R,>(work: () => Promise<R>): Promise<R> => {
    setBusy(true);
    try {
      const result = await work();
      await load({ silent: true });
      return result;
    } catch (err) {
      fail(err);
      throw err;
    } finally {
      if (mounted.current) setBusy(false);
    }
  }, [load, fail]);

  const save = useCallback(
    (name: string, opts: SavePresetOptions = {}) =>
      run(async () => {
        const input: PresetInput = {
          tableKey,
          name,
          state: opts.state && latest.current.pivotOnly ? pivotState(opts.state.pivot) : opts.state ?? extractCurrent(),
          scope: opts.scope ?? "user",
          isDefault: opts.isDefault ?? false,
        };
        const s = latest.current.store;
        const saved = await s.save(input);
        // 기본 지정을 따로 받는 저장소는 프리셋의 `isDefault` 칸이 아니라 `setDefault` 로만 기본을 바꾼다 — `update` 와 같은 길
        if (input.isDefault && s.setDefault) await s.setDefault(tableKey, saved.id);
        if (mounted.current) setActiveId(saved.id);
        return input.isDefault ? { ...saved, isDefault: true } : saved;
      }),
    [run, tableKey, extractCurrent],
  );

  const setDefault = useCallback(
    (id: string | null) =>
      run(async () => {
        const s = latest.current.store;
        if (s.setDefault) {
          await s.setDefault(tableKey, id);
          return;
        }
        // setDefault 가 없는 저장소 — 표의 기본 플래그를 save 로 하나씩 맞춘다
        const current = await s.list(tableKey);
        for (const p of current) {
          const shouldBe = id !== null && p.id === id;
          if ((p.isDefault ?? false) !== shouldBe) await s.save({ ...p, isDefault: shouldBe });
        }
      }),
    [run, tableKey],
  );

  const update = useCallback(
    (id: string, patch: PresetPatch) =>
      run(async () => {
        const s = latest.current.store;
        const current = presets.find((p) => p.id === id) ?? (await s.list(tableKey)).find((p) => p.id === id);
        if (!current) throw new Error(`[koko-table] 프리셋을 찾을 수 없습니다: ${id}`);
        const { isDefault, ...rest } = patch;
        if (rest.state && latest.current.pivotOnly) rest.state = pivotState(rest.state.pivot);
        let saved = current;
        if (Object.keys(rest).length > 0) saved = await s.save({ ...current, ...rest });
        if (isDefault !== undefined && isDefault !== (current.isDefault ?? false)) {
          if (s.setDefault) await s.setDefault(tableKey, isDefault ? id : null);
          else saved = await s.save({ ...saved, isDefault });
        }
        return { ...saved, ...(isDefault !== undefined ? { isDefault } : {}) };
      }),
    [run, presets, tableKey],
  );

  const overwrite = useCallback(
    (id: string) => update(id, { state: extractCurrent() }).then((saved) => {
      if (mounted.current) setActiveId(saved.id);
      return saved;
    }),
    [update, extractCurrent],
  );

  const remove = useCallback(
    (id: string) =>
      run(async () => {
        await latest.current.store.remove(id);
        if (mounted.current) setActiveId((prev) => (prev === id ? null : prev));
      }),
    [run],
  );

  const apply = useCallback(
    (id: string) => {
      const preset = presets.find((p) => p.id === id);
      if (!preset) return;
      applyPreset(preset);
    },
    [presets, applyPreset],
  );

  const refresh = useCallback(() => load(), [load]);

  /**
   * 활성 프리셋은 **현재 검색 상태와 내용이 같은 것**이다 — 칩을 눌러 적용했든, 사용자가 손으로 같은
   * 조건(정렬·필터·그룹)을 만들었든 같은 칩이 켜진다. 적용 뒤 조건을 바꾸면 꺼진다(정직하게).
   * 명시적으로 apply 한 id 는 그 상태가 아직 맞을 때만 우선한다.
   */
  const currentSearchKey = table && !pivotOnly ? searchStateKey(extractPresetState(table)) : null;
  // 피벗이 든 프리셋은 지금 보기(축 · 값 · 깊이)까지 같아야 켜진다. 피벗 없는 프리셋은 보기를 건드리지 않으니 보지 않는다
  const currentPivotKey = pivotKey(pivot);
  const matchedId = useMemo(() => {
    if (!pivotOnly && currentSearchKey === null) return null;
    const same = (p: TablePreset) => pivotOnly
      ? currentPivotKey !== null && pivotKey(p.state.pivot) === currentPivotKey
      : searchStateKey(p.state) === currentSearchKey
      && (!isRecord(p.state) || p.state.pivot === undefined || pivotKey(p.state.pivot) === currentPivotKey);
    const explicit = presets.find((p) => p.id === activeId);
    if (explicit && same(explicit)) return explicit.id;
    return presets.find(same)?.id ?? null;
  }, [presets, activeId, currentSearchKey, currentPivotKey, pivotOnly]);
  const effectiveActiveId = table || pivotOnly ? matchedId : activeId;

  const activePreset = useMemo(
    () => presets.find((p) => p.id === effectiveActiveId) ?? null,
    [presets, effectiveActiveId],
  );
  const defaultPreset = useMemo(() => presets.find((p) => p.isDefault) ?? null, [presets]);
  const separateDefault = typeof store.setDefault === "function";

  return useMemo(
    (): Presets => ({
      presets, activeId: effectiveActiveId, activePreset, defaultPreset, loading, busy, error, separateDefault,
      save, update, overwrite, remove, apply, setDefault, refresh, extractCurrent, setActiveId,
    }),
    [
      presets, effectiveActiveId, activePreset, defaultPreset, loading, busy, error, separateDefault,
      save, update, overwrite, remove, apply, setDefault, refresh, extractCurrent,
    ],
  );
}
