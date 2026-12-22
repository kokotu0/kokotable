/**
 * 필터 kind 런타임 — `defineFilterKind` · 레지스트리 `filterKinds` · 컬럼에서 kind 해석.
 * 타입은 `filters/filterKind.ts`, 내장 kind 는 `filters/kinds/**`.
 */
import type { RowData } from "@tanstack/react-table";
import type { TableColumnDef } from "../types/column";
import type {
  AnyFilterKind, CheckedFilterSpec, FilterKind, FilterKindDef, FilterKindInput, FilterKindRef, FilterOperatorDef,
  FilterSpecOf, FilterVariant,
} from "../types";
import { isUnsetFilterValue } from "../utils/getValue";

/**
 * 정의 → 브랜드된 kind. `operators` 의 키 순서를 `operatorNames` 로 남긴다.
 * 값·연산자 타입은 `operators` 에서 추론된다 (`FilterKindInput` 참조) — 나머지 필드는 그 타입으로 검사된다.
 */
export function defineFilterKind<Id extends string, TValue, TOp extends string, TRow = unknown>(
  def: FilterKindInput<Id, TValue, TOp, TRow>,
): FilterKind<Id, TValue, TOp, TRow> {
  const operatorNames = Object.keys(def.operators) as TOp[];
  if (!(def.defaultOperator in def.operators)) {
    throw new Error(`[koko-table] defineFilterKind("${def.id}"): defaultOperator "${def.defaultOperator}" 가 operators 에 없습니다.`);
  }
  for (const op of def.offered ?? []) {
    if (!(op in def.operators)) {
      throw new Error(`[koko-table] defineFilterKind("${def.id}"): offered "${op}" 가 operators 에 없습니다.`);
    }
  }
  return { ...(def as FilterKindDef<Id, TValue, TOp, TRow>), __filterKind: true as const, operatorNames };
}

/** 값이 `defineFilterKind` 로 만든 kind 객체인지 본다 — 브랜드(`__filterKind`)와 문자열 `id` 를 확인한다.
 * @param value - 필터 kind 계약을 만족하는지 검사할 값.
 */
export function isFilterKind(value: unknown): value is AnyFilterKind {
  return !!value && typeof value === "object" && (value as AnyFilterKind).__filterKind === true
    && typeof (value as AnyFilterKind).id === "string";
}

/**
 * `operators` 표를 이름 목록에서 만든다 — 내장 kind 가 백엔드 연산자 목록(`*_OPERATORS`)을
 * 그대로 키로 써서 1:1 을 유지하는 통로다.
 *
 * @param names - 연산자 정의를 만들 이름 목록.
 * @param build - 각 이름에 해당하는 연산자 정의를 만드는 함수.
 */
export function operatorTable<TOp extends string, TValue, TRow = unknown>(
  names: readonly TOp[],
  build: (op: TOp) => FilterOperatorDef<TValue, TRow>,
): Record<TOp, FilterOperatorDef<TValue, TRow>> {
  const table = {} as Record<TOp, FilterOperatorDef<TValue, TRow>>;
  for (const op of names) table[op] = build(op);
  return table;
}

// ─────────────────────────────────────────────────────────────
// 레지스트리
// ─────────────────────────────────────────────────────────────

/** `with()` 가 받는 덮어쓰기 — kind 전체 또는 표시 부분(editor/chip)만 */
export type FilterKindPatch =
  | AnyFilterKind
  | Partial<Pick<FilterKindDef<string, any, string, any>, "editor" | "chip">>;

/**
 * 필터 kind 저장소 — id 로 kind 를 등록 · 조회하고 `with()` 로 덮어쓴 새 저장소를 만든다.
 * 전역 기본은 `filterKinds`, 새로 만들 때는 `createFilterKindStore`.
 */
export interface FilterKindStore {
  /** 같은 id 가 있으면 교체 */
  register(kind: AnyFilterKind): void;
  /** ID에 해당하는 필터 kind를 찾는다. */
  get(id: string): AnyFilterKind | undefined;
  /** 필터 kind가 등록되어 있는지 확인한다. */
  has(id: string): boolean;
  /** 등록한 모든 필터 kind를 반환한다. */
  list(): AnyFilterKind[];
  /**
   * 불변 파생 — `{ [id]: kind | { editor, chip } }` 또는 kind 배열을 얹은 새 저장소.
   * 표시 부분만 주면 같은 id 의 기존 kind 위에 병합한다 (Provider 가 editor 를 끼우는 통로).
   */
  with(overrides: Record<string, FilterKindPatch> | AnyFilterKind[]): FilterKindStore;
}

/** 필터 kind 저장소를 새로 만든다 — `base` 의 kind 로 시작하고, 같은 id 를 다시 등록하면 교체한다. */
export function createFilterKindStore(base: AnyFilterKind[] = []): FilterKindStore {
  const items = new Map<string, AnyFilterKind>(base.map((k) => [k.id, k]));
  const store: FilterKindStore = {
    register(kind) {
      if (!isFilterKind(kind)) {
        throw new Error("[koko-table] filterKinds.register: defineFilterKind 로 만든 객체만 등록할 수 있습니다.");
      }
      items.set(kind.id, kind);
    },
    get: (id) => items.get(id),
    has: (id) => items.has(id),
    list: () => Array.from(items.values()),
    with(overrides) {
      const next = createFilterKindStore(store.list());
      const entries = Array.isArray(overrides)
        ? overrides.map((k) => [k.id, k] as const)
        : Object.entries(overrides);
      for (const [id, patch] of entries) {
        if (isFilterKind(patch)) {
          next.register(patch.id === id ? patch : { ...patch, id });
          continue;
        }
        const current = items.get(id);
        if (!current) continue; // 정의 없는 id 에 표시 부분만 오면 무시한다 — 판정 근거가 없다
        next.register({ ...current, ...patch });
      }
      return next;
    },
  };
  return store;
}

/** 전역 기본 레지스트리 — 내장 kind 는 `filters/kinds/index.ts` 가 여기 등록한다 */
export const filterKinds: FilterKindStore = createFilterKindStore();

/** `filter.kind` (객체 또는 id) → kind 객체. id 가 미등록이면 undefined (variant 경로로 폴백) */
export function resolveFilterKindRef(ref: FilterKindRef | undefined, store: FilterKindStore = filterKinds): AnyFilterKind | undefined {
  if (!ref) return undefined;
  if (typeof ref === "string") return store.get(ref);
  return isFilterKind(ref) ? ref : undefined;
}

/** 컬럼의 `filter.kind`(객체 또는 등록 id)를 kind 객체로 푼다 — kind 가 없거나 id 가 미등록이면 undefined. */
export function resolveFilterKind<T extends RowData>(
  column: TableColumnDef<T> | undefined,
  store: FilterKindStore = filterKinds,
): AnyFilterKind | undefined {
  return resolveFilterKindRef(column?.filter?.kind as FilterKindRef | undefined, store);
}

/** kind 의 기본 입력 UI 힌트 — `variant` > `dataKind` 유추 > `"custom"` */
export function filterKindVariant(kind: AnyFilterKind): FilterVariant {
  if (kind.variant) return kind.variant;
  switch (kind.dataKind) {
    case "number": return "number";
    case "date": return "date";
    case "boolean": return "boolean";
    case "relation": return "relation";
    case "text": return "text";
    default: return "custom";
  }
}

/** 미입력 판정 — kind 의 `isEmpty`, 없으면 공통 규칙
 * @param value - 해당 kind에서 빈 조건인지 검사할 값.
 */
export function isFilterValueEmpty(kind: AnyFilterKind | undefined, value: unknown): boolean {
  return kind?.isEmpty ? kind.isEmpty(value) : isUnsetFilterValue(value);
}

/** 요청에 실을 값 — `operators[op].serialize`, 없으면 그대로
 * @param operator - 필터 값을 비교할 연산자.
 * @param value - 전송 형식으로 직렬화할 필터 값.
 */
export function serializeFilterValue(kind: AnyFilterKind | undefined, operator: string | undefined, value: unknown): unknown {
  const def = kind && operator ? kind.operators[operator] : undefined;
  return def?.serialize ? def.serialize(value) : value;
}

/** 서버 연산자 이름 — `wire`, 없으면 키 그대로
 * @param operator - 필터 값을 비교할 연산자.
 */
export function wireOperator(kind: AnyFilterKind | undefined, operator: string): string {
  return kind?.operators[operator]?.wire ?? operator;
}

/**
 * 컬럼에 kind 를 주는 타입 안전한 spec — `filter: filterSpec(moneyKind, { defaultOperator: "gte" })`.
 * 레지스트리에 등록하지 않은 kind 객체에 연산자·기본값을 주는 통로다 — 제네릭 `K` 자리에서
 * 연산자·값이 검사되고, 결과는 `CheckedFilterSpec`(브랜드만, 런타임 속성 없음) 으로 `filter` 에 들어간다.
 *
 * @param kind - 필터의 비교·직렬화 규칙을 제공하는 kind.
 * @param spec - 이 kind에 적용할 열별 필터 설정.
 */
export function filterSpec<K extends AnyFilterKind>(
  kind: K,
  spec: Omit<FilterSpecOf<K>, "kind"> = {},
): CheckedFilterSpec {
  return { ...spec, kind } as unknown as CheckedFilterSpec;
}
