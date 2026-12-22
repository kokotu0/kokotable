/**
 * 확장점 공통 레지스트리 (설계 문서 4절).
 *
 * - 모든 확장점(셀 렌더러·집계·export 포맷터·메뉴·헤더·필터 kind)은 `{ id, … }` 항목의 레지스트리다.
 * - `register()` 는 제자리 교체·추가(전역 기본 세트 조립용), `with()` 는 원본을 두고 새 레지스트리를 돌려준다.
 * - core 에 두는 이유: 집계·export 포맷터 레지스트리는 React 를 모르는 core 가 소비한다.
 *   mui 는 같은 것을 re-export 한다(`kokotable/table` 의 `createRegistry` 와 동일 객체).
 */
export interface Registry<Def extends { id: string }> {
  /** 같은 id 가 있으면 교체, 없으면 뒤에 추가 (mutable — 전역 기본 세트 조립용) */
  register(def: Def): void;
  /** id 로 제거 (mutable). 있었으면 true — 전역 등록을 되돌릴 때(테스트·HMR) */
  unregister(id: string): boolean;
  /** ID로 등록 항목을 찾는다. 없으면 undefined를 반환한다. */
  get(id: string): Def | undefined;
  /** 등록 순서대로 모든 항목을 반환한다. */
  list(): Def[];
  /** 해당 ID가 등록되어 있는지 확인한다. */
  has(id: string): boolean;
  /** 불변 파생 — add · remove · replace · order 를 적용한 새 레지스트리 */
  with(overrides: RegistryPatch<Def>): Registry<Def>;
}

/** 레지스트리를 바꾸는 명세다 — `with()`·`applyPatch` 가 replace → add → remove → order 차례로 적용한다. */
export interface RegistryPatch<Def extends { id: string }> {
  /** 뒤에 추가 (같은 id 가 있으면 그 자리에서 교체) */
  add?: Def[];
  /** id 로 제거 */
  remove?: string[];
  /** 같은 id 항목을 제자리에서 교체 (없으면 뒤에 추가) */
  replace?: Def[];
  /** id 배열 순서로 정렬 — 없는 id 는 뒤에 원래 순서 */
  order?: string[];
}

function upsert<Def extends { id: string }>(items: Def[], def: Def): Def[] {
  const idx = items.findIndex((d) => d.id === def.id);
  if (idx < 0) return [...items, def];
  const next = items.slice();
  next[idx] = def;
  return next;
}

/** 항목 배열에 `RegistryPatch` 를 적용한 새 배열을 돌려준다 — 원본은 건드리지 않고, patch 가 없으면 원본 그대로다.
 * @param items - 패치를 적용할 등록 항목 목록.
 */
export function applyPatch<Def extends { id: string }>(items: Def[], patch: RegistryPatch<Def> | undefined): Def[] {
  if (!patch) return items;
  let next = items;
  for (const def of patch.replace ?? []) next = upsert(next, def);
  for (const def of patch.add ?? []) next = upsert(next, def);
  if (patch.remove?.length) {
    const drop = new Set(patch.remove);
    next = next.filter((d) => !drop.has(d.id));
  }
  if (patch.order?.length) {
    const rank = new Map(patch.order.map((id, i) => [id, i] as const));
    const ordered = next.filter((d) => rank.has(d.id)).sort((a, b) => rank.get(a.id)! - rank.get(b.id)!);
    const rest = next.filter((d) => !rank.has(d.id));
    next = [...ordered, ...rest];
  }
  return next;
}

/**
 * `{ id, … }` 항목의 레지스트리를 만든다 — 셀 렌더러·집계·export 포맷터 같은 확장점이 모두 이것을 쓴다.
 * `base` 는 복사해 두므로 원본 배열은 바뀌지 않는다.
 *
 * @param base - 초기에 등록할 항목 목록.
 */
export function createRegistry<Def extends { id: string }>(base: Def[] = []): Registry<Def> {
  let items: Def[] = base.slice();
  const registry: Registry<Def> = {
    register(def) {
      items = upsert(items, def);
    },
    unregister(id) {
      const next = items.filter((d) => d.id !== id);
      const removed = next.length !== items.length;
      items = next;
      return removed;
    },
    get(id) {
      return items.find((d) => d.id === id);
    },
    has(id) {
      return items.some((d) => d.id === id);
    },
    list() {
      return items.slice();
    },
    with(overrides) {
      return createRegistry(applyPatch(items, overrides));
    },
  };
  return registry;
}

/** 값이 레지스트리인지 본다 — `list`·`with` 메서드가 있으면 참이다(배열과 레지스트리를 함께 받는 옵션을 가를 때 쓴다).
 * @param value - 레지스트리 API를 갖췄는지 확인할 값.
 */
export function isRegistry<Def extends { id: string }>(value: unknown): value is Registry<Def> {
  return !!value && typeof value === "object"
    && typeof (value as Registry<Def>).list === "function" && typeof (value as Registry<Def>).with === "function";
}

/** 배열 · 레지스트리 · undefined 를 모두 레지스트리로 (배열은 `base` 위에 add)
 * @param value - 등록 항목 배열·레지스트리 또는 미지정 값.
 * @param base - 입력이 배열일 때 그 앞에 합칠 기본 항목 목록.
 */
export function toRegistry<Def extends { id: string }>(
  value: Def[] | Registry<Def> | undefined, base: Def[] = [],
): Registry<Def> {
  if (!value) return createRegistry(base);
  if (isRegistry<Def>(value)) return value;
  return createRegistry(applyPatch(base, { add: value }));
}
