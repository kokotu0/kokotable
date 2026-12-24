/**
 * 신뢰할 수 없는 검색 상태 정규화 — 주소창(`tp=`·옛 `filter=`)·뒤로/앞으로(popstate)·프리셋 저장소에서 들어온 값.
 *
 * 왜 필요한가: `readUrlSearchState` 는 base64 JSON 을 `Partial<SearchState>` 로 **캐스팅만** 했다. 그래서 공유 링크 하나로
 * - 모양이 틀린 값(`{"columnFilters":"abc"}` · `{"sorting":{"a":1}}` · `{"grouping":"abc"}` · `{"columnFilters":[null]}`)이
 *   `useTableSearch` 초기화에서 throw 해 **화면 전체가 죽었고**,
 * - 정의에 없는 컬럼·끈 필터의 조건, 임의 연산자, `pageSize: 10000000`, 임의 식 열 수식(`{password_hash}`)이
 *   그대로 서버 요청에 실렸다.
 * 이 함수가 그 입구에서 한 번 거른다. **throw 하지 않는다** — 읽을 수 없는 부분은 버린다.
 *
 * 규칙 — `columns` 를 주면 컬럼 기준까지, 없으면 모양만 본다:
 * - 결과에는 입력에 **있던** 알려진 키(`SearchState` 필드)만 남는다. 모르는 키는 버린다.
 * - `columnFilters` — `{ id, value }` 객체만. id 는 필터를 걸 수 있는 컬럼(`enableColumnFilter: false` 가 아닌 leaf,
 *   통합 cascade 레벨 키, 남은 식 열 슬롯). 값 안의 `prototype` 과 `Object.prototype` 의 이름(`__proto__`/`constructor`/`toString` …)인
 *   키는 지운다. 관계 · 수량 · 기간 연산자의 값은 모양이 틀리거나 모르는 이름이 들면 그 조건을 버린다.
 * - `columnFilterFns` — 그 컬럼의 값 타입이 받는 연산자만 (선언 `filter.operators` + 파생 기본값 + kind 의 연산자,
 *   kind 가 없으면 variant 의 연산자). 다른 타입의 연산자·모르는 이름은 버린다.
 * - `sorting` — 정렬 가능한 컬럼(`enableSorting: false` 가 아닌 leaf, 식 열 슬롯)만. `key` 는 식별자 경로 모양일 때만.
 * - `grouping` — `isGroupableColumn` 인 컬럼만. `aggregation` — 집계를 끄지 않은 컬럼·가상 슬롯만.
 * - `pagination` — 0 이상의 정수. `pageSize` 는 1 이상 `maxPageSize`(기본 1000) 이하로 줄이고,
 *   `PAGE_SIZE_ALL` 은 `allowAll` 일 때만 둔다.
 * - `virtualColumns` — 슬롯 이름이 식별자 모양이고 수식이 문법·참조 검사(`validateExpression`)를 통과한 것만.
 *   참조할 수 있는 필드는 `columns` 의 leaf 키(또는 `virtualColumnFields`) — **둘 다 없으면 통째로 버린다.**
 * - `virtualColumnNames` — 남은 식 열 슬롯(또는 `knownVirtualColumns`)의 이름만, 글자로 `MAX_NAME_LENGTH` 까지.
 * - `trusted`(정의의 `initial`·지금 걸린 상태)에 있는 필터 id·그 연산자·`pageSize` 는 위 규칙에 걸려도 둔다 —
 *   링크가 그 표가 이미 하는 일 이상을 시킬 수는 없다. 권한 경계는 서버 스코프 훅의 몫이다.
 * - 항목이 **전부** 버려진 배열·맵은 키째 뺀다 — 호출부의 기본값(정의의 `initial` 등)이 살아 있게.
 *   입력이 원래 빈 배열·맵이면 그대로 둔다(사용자가 비운 상태). 앱이 필터를 끈 열의 조건만 남은 목록도 비운 것이다.
 *
 * 멱등이다 — 정규화한 값을 다시 넣으면 같은 값이 나온다.
 */
import type { RowData } from "@tanstack/react-table";
import type { TableColumnDef, TableColumnDefs } from "../types/column";
import type { SearchState } from "./search";
import type { ColumnFilterEntry, SortEntry, VirtualColumnSpec } from "../contract";
import {
  BOOLEAN_OPERATORS, DATE_OPERATORS, LINEAR_OPERATORS, LIST_OPERATORS, NUMBER_OPERATORS, OPERATORS_BY_VARIANT, isRetiredOperator,
  RELATION_OPERATORS, TEXT_OPERATORS,
  type FilterOperator, type FilterVariant,
} from "../filters/operators";
import type { AggregationSpec } from "../grouping/aggregate";
import { CASCADE_GROUPINGS, type CascadeGrouping } from "../grouping/cascade";
import { isGroupingTransform, type GroupingTransform } from "../grouping/transforms";
import { sanitizePagination } from "../pagination/restore";
import { isValidFilterStages } from "../columnFilters/filterStages";
import { columnKey, deriveOperators, resolveVariant } from "../columnFilters/deriveOperators";
import { aggregationOf, flattenColumnDefs, groupTransformOptionsOf, isGroupableColumn, isNeverVisible } from "../columns/read";
import { cascadeLevelsOf } from "../columns/presets/cascade";
import { PERIODS } from "../filters/date";
import { resolveFilterKind } from "../filters/kind";
import type { LinearQuantityOp } from "../filters/linear";
import type { RelationCondition } from "../filters/relation";
import { knownSlots, sanitizeVirtualColumns, sanitizeVirtualColumnNames } from "../formulaColumns/restore";
import { DANGEROUS_KEYS, isRecord, keepIf, own, type Dict } from "./restore";

export { DEFAULT_MAX_PAGE_SIZE } from "../pagination/restore";

/** `sanitizeSearchState` 의 옵션이다 — `pageSize` 상한·"전체" 허용·식 열이 참조할 필드·믿는 상태를 정한다. */
export interface SanitizeSearchStateOptions {
  /** `pageSize` 상한. 넘으면 이 값으로 줄인다. 기본 `max(1000, pageSize)` */
  maxPageSize?: number;
  /** 앱 기본 쪽 크기 — 값에 쪽 크기가 없거나 틀리면 이것. 기본 내장값(30) */
  pageSize?: number;
  /** `PAGE_SIZE_ALL`("전체") 을 그대로 둔다. 기본 false — 상한으로 줄인다 */
  allowAll?: boolean;
  /**
   * 식 열 수식이 참조할 수 있는 필드. 기본은 `columns` 의 leaf 키(`visibility: "never"` 제외).
   * `columns` 도 이것도 없으면 식 열은 통째로 버린다.
   */
  virtualColumnFields?: readonly string[];
  /**
   * 이미 신뢰하는 식 열 — 그 슬롯을 알려진 id 로 본다(필터·연산자·정렬·집계).
   * 프리셋을 현재 상태 위에 얹을 때 `current.virtualColumns` 를 넘긴다 — 프리셋에는 식 열 정의가 없다.
   */
  knownVirtualColumns?: Record<string, VirtualColumnSpec>;
  /**
   * 앱이 직접 쓴 믿는 상태 — 정의의 `initial`(URL 읽기) 또는 지금 걸린 상태(프리셋 적용).
   * 여기 있는 필터 id(와 그 연산자)는 컬럼으로 선언되지 않았어도, 여기 있는 `pageSize` 는 상한을 넘어도 둔다.
   * 없으면 `initial.columnFilters: [{ id: "warehouse_idx", … }]` 같은 범위 조건이 새로고침에서 조용히 빠지고,
   * `initial.pagination.pageSize: PAGE_SIZE_ALL` 이 새로고침 뒤 1000 으로 줄었다.
   */
  trusted?: Partial<SearchState>;
  /**
   * 바깥 값을 받지 않는 칸 — 꺼진 기능의 상태(`features: { group: false }` 면 묶기 칸). 주소 · 기억에서 온 값으로 잠근 표를
   * 풀거나, 묶기를 모르는 백엔드에 묶기 요청을 보내지 않게 한다. 그 칸은 `trusted`(앱이 직접 쓴 처음 상태)의 값이고, 없으면 뺀다.
   */
  drop?: ReadonlyArray<keyof SearchState>;
}

/** 필터 값 복제 깊이 상한 — 이보다 깊은 부분은 버린다 (악의적 중첩으로 스택을 넘기지 않게) */
const MAX_VALUE_DEPTH = 32;
const MAX_ID_LENGTH = 256;
/** 연산자·집계 함수 이름 모양 (컬럼을 모를 때의 최소 검사) */
const OPERATOR_NAME = /^[A-Za-z_][\w-]{0,63}$/;
/** 정렬 `key`(서버가 대신 정렬할 필드) — 점 경로 식별자. `_` 로 시작하는 세그먼트는 안 된다 */
const SORT_KEY = /^[A-Za-z]\w*(?:\.[A-Za-z]\w*)*$/;

/** variant → 서버가 받는 연산자 전체(`types.py` 검증 목록). UI 노출 목록(`OPERATORS_BY_VARIANT`)과 합쳐 허용한다 */
const BACKEND_OPERATORS: Partial<Record<FilterVariant, readonly string[]>> = {
  text: TEXT_OPERATORS,
  number: NUMBER_OPERATORS,
  date: DATE_OPERATORS,
  datetime: DATE_OPERATORS,
  boolean: BOOLEAN_OPERATORS,
  select: LIST_OPERATORS,
  multiSelect: LIST_OPERATORS,
  relation: RELATION_OPERATORS,
  linear: LINEAR_OPERATORS,
};

/** 식 열 카드 필터가 쓰는 연산자 — 타입과 무관하게 숫자·문자·불리언 연산자를 받는다 */
const VIRTUAL_SLOT_OPERATORS: ReadonlySet<string> = new Set<string>([
  ...OPERATORS_BY_VARIANT.number, ...NUMBER_OPERATORS,
  ...OPERATORS_BY_VARIANT.text, ...TEXT_OPERATORS,
  ...BOOLEAN_OPERATORS,
]);

function isSafeKey(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= MAX_ID_LENGTH && !DANGEROUS_KEYS.has(value);
}

/** JSON 같은 값을 복제하며 위험한 키를 지운다. 일반 객체·배열만 들어가고 `Date` 등은 그대로 둔다 */
function cleanValue(value: unknown, depth = 0): unknown {
  if (value === null || typeof value !== "object") {
    return typeof value === "function" || typeof value === "symbol" ? undefined : value;
  }
  if (depth >= MAX_VALUE_DEPTH) return undefined;
  if (Array.isArray(value)) return value.map((item) => cleanValue(item, depth + 1));
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) return value;
  const out: Dict = {};
  for (const key of Object.keys(value)) {
    // `toString` 이 함수가 아닌 객체는 글자로 바꾸는 순간 throw 한다 — `Object.prototype` 의 이름은 값의 칸으로 받지 않는다
    if (DANGEROUS_KEYS.has(key) || key in Object.prototype) continue;
    const next = cleanValue((value as Dict)[key], depth + 1);
    if (next !== undefined) out[key] = next;
  }
  return out;
}

function toDesc(value: unknown): boolean {
  return value === true || value === 1 || value === "true" || value === "desc";
}

// ─────────────────────────────────────────────────────────────
// 컬럼 색인 — 무엇이 알려진 id 이고 무엇을 허용하는가
// ─────────────────────────────────────────────────────────────

/** 모양을 볼 수 있는 값 — 관계 조건 묶음 · 수량 조건 · 상대 기간 */
type ValueShape = "relation" | "linear" | "period";

/** 판정 · 요청은 연산자로 값을 읽는 규칙을 고른다 */
function operatorShape(operator: string | undefined): ValueShape | undefined {
  if (operator === "hasAny" || operator === "hasAll") return "relation";
  if (operator === "inPeriod") return "period";
  return (LINEAR_OPERATORS as readonly string[]).includes(operator ?? "") ? "linear" : undefined;
}

function columnShape<T extends RowData>(column: TableColumnDef<T>, operator: string | undefined): ValueShape | undefined {
  const kind = resolveFilterKind(column);
  const id = kind?.id ?? resolveVariant(column);
  if (id === "relation" || id === "linear") return id;
  // 앱이 만든 kind 가 스스로 읽는 연산자의 값은 모양을 모르므로 보지 않는다
  if (kind && id !== "date" && id !== "period" && operator && Object.hasOwn(kind.operators, operator)) return undefined;
  return operatorShape(operator);
}

interface ColumnIndex {
  /** 필터를 걸 수 있는 id → 허용 연산자 */
  filterOps: Map<string, Set<string>>;
  /** 열 → 그 연산자의 값을 읽는 내장 규칙 */
  shapes: Map<string, (operator: string | undefined) => ValueShape | undefined>;
  /** 열에서 정한 처음 연산자 */
  derived: Record<string, FilterOperator | undefined>;
  sortable: Set<string>;
  groupable: Set<string>;
  /** 묶을 수 있는 열 → 고를 수 있는 묶는 단위 (날짜 · 숫자 열) */
  transformable: Map<string, ReadonlySet<string>>;
  /** 단계 필드를 가진 통합 열 — 그룹 방식(`groupingCascade`)을 받는 열 */
  cascadeGroupable: Set<string>;
  aggregatable: Set<string>;
  /** 식 열 수식이 참조할 수 있는 필드 */
  fields: Set<string>;
  /** 선언된 leaf 키 전부 — 가상 슬롯 이름이 실제 컬럼을 가리지 못하게 */
  leafKeys: Set<string>;
}

/**
 * 컬럼이 받는 연산자 — 선언(`filter.operators`·`defaultOperator`)과 파생 기본값, 그리고 값 모양이 같은
 * kind 의 연산자 전체(kind 가 없으면 variant 의 UI 목록 + 서버 검증 목록).
 * 선언 목록은 UI 에 띄울 축약본인 경우가 많다(`ColumnIsDate` 의 `betweenInclusive`·`inPeriod`) — 옛 링크의
 * `dateBetween` 같은, 같은 타입의 서버 연산자까지 막지는 않는다. 다른 타입의 연산자(숫자 열의 `fuzzy`)와 모르는 이름은 막는다.
 */
function allowedOperatorsOf<T extends RowData>(column: TableColumnDef<T>, derived: string | undefined): string[] {
  const spec = column.filter as { operators?: readonly string[]; defaultOperator?: string } | undefined;
  const ops: string[] = [...(spec?.operators ?? [])];
  for (const op of [spec?.defaultOperator, derived]) if (typeof op === "string") ops.push(op);
  const kind = resolveFilterKind(column);
  if (kind) return [...ops, ...kind.operatorNames];
  const variant = resolveVariant(column);
  return [...ops, ...(OPERATORS_BY_VARIANT[variant] ?? []), ...(BACKEND_OPERATORS[variant] ?? [])];
}

function indexColumns<T extends RowData>(columns: TableColumnDefs<T>): ColumnIndex {
  const index: ColumnIndex = {
    filterOps: new Map(), shapes: new Map(), derived: deriveOperators(columns), sortable: new Set(), groupable: new Set(), transformable: new Map(), cascadeGroupable: new Set(), aggregatable: new Set(),
    fields: new Set(), leafKeys: new Set(),
  };
  const addOps = (id: string, ops: ReadonlyArray<string | undefined>) => {
    let set = index.filterOps.get(id);
    if (!set) index.filterOps.set(id, (set = new Set()));
    for (const op of ops) if (op) set.add(op);
  };
  const { derived } = index;

  for (const column of flattenColumnDefs(columns)) {
    const key = columnKey(column);
    if (!key) continue;
    const flags = column as { enableColumnFilter?: boolean; enableSorting?: boolean };
    index.leafKeys.add(key);
    if (flags.enableColumnFilter !== false) addOps(key, allowedOperatorsOf(column, derived[key]));
    index.shapes.set(key, (operator) => columnShape(column, operator));
    // 통합 cascade 레벨 — 컬럼이 없어도 서버 필터 키다 (`deriveOperators` 와 같은 규칙)
    for (const level of cascadeLevelsOf(column) ?? []) {
      if (!level || typeof level.key !== "string" || !level.key) continue;
      addOps(level.key, [level.operator, ...(level.operatorOptions ?? []), derived[level.key], ...LIST_OPERATORS]);
    }
    if (flags.enableSorting !== false) index.sortable.add(key);
    if (isGroupableColumn(column as { enableGrouping?: boolean })) {
      index.groupable.add(key);
      const transforms = groupTransformOptionsOf(column);
      if (transforms.length > 0) index.transformable.set(key, new Set(transforms));
      if ((cascadeLevelsOf(column)?.length ?? 0) > 1) index.cascadeGroupable.add(key);
    }
    if (!aggregationOf(column).disabled) index.aggregatable.add(key);
    if (!isNeverVisible(column)) index.fields.add(key);
  }
  return index;
}

// ─────────────────────────────────────────────────────────────
// 필드별 정규화
// ─────────────────────────────────────────────────────────────

const isListOf = (value: unknown, isItem: (item: Dict) => boolean): boolean =>
  Array.isArray(value) && value.every((item) => isRecord(item) && isItem(item));

const isTextOrUnset = (value: unknown) => value == null || typeof value === "string";
const QUANTITY_OPS: ReadonlySet<unknown> = new Set<LinearQuantityOp>(["eq", "gte", "lte", "gt", "lt"]);
const CONDITION_OPS: ReadonlySet<unknown> = new Set<RelationCondition["operator"]>([
  "equals", "notEquals", "contains", "notContains", "greaterThan", "lessThan", "greaterThanOrEqualTo", "lessThanOrEqualTo",
  "greaterThanOrEqual", "lessThanOrEqual", "isNull", "isNotNull",
]);

/** 판정 · 요청 · 입력칸이 읽을 수 있는 값인가 — 관계 열은 자식 유무의 boolean 처럼 묶음이 없는 값도 받는다 */
function isReadable(value: unknown, shape: ValueShape | undefined): boolean {
  if (shape === undefined || value == null) return true;
  if (shape === "period") return value === "" || (typeof value === "string" && Object.hasOwn(PERIODS, value));
  if (shape === "linear") {
    return isRecord(value) && [value.relation, value.target_fk, value.quantity_field].every(isTextOrUnset)
      && isListOf(value.terms, (term) => isTextOrUnset(term.target_name) && (term.quantity_op == null || QUANTITY_OPS.has(term.quantity_op)));
  }
  if (!isRecord(value) || value.groups == null) return true;
  return isListOf(value.groups, (group) =>
    isListOf(group.conditions, (condition) => typeof condition.column === "string" && CONDITION_OPS.has(condition.operator)));
}

function sanitizeFilters(
  input: unknown, isKnown: (id: string) => boolean, shapesOf: (id: string) => ReadonlyArray<ValueShape | undefined>,
  isLocked: (id: string) => boolean = () => false,
): ColumnFilterEntry[] | undefined {
  if (!Array.isArray(input)) return undefined;
  const out: ColumnFilterEntry[] = [];
  const seen = new Set<string>();
  let locked = 0;
  for (const entry of input) {
    if (!isRecord(entry)) continue;
    const id = own(entry, "id");
    if (!isSafeKey(id) || seen.has(id)) continue;
    if (!isKnown(id)) {
      if (isLocked(id)) locked += 1;
      continue;
    }
    seen.add(id);
    const value = cleanValue(own(entry, "value"));
    if (shapesOf(id).every((shape) => isReadable(value, shape))) out.push({ id, value });
  }
  return keepIf(out, out.length, input.length - locked);
}

function sanitizeOperators(
  input: unknown,
  allowedFor: ((id: string) => ReadonlySet<string> | undefined) | undefined,
): Record<string, FilterOperator> | undefined {
  if (!isRecord(input)) return undefined;
  const ids = Object.keys(input);
  const out: Record<string, FilterOperator> = {};
  let kept = 0;
  for (const id of ids) {
    if (!isSafeKey(id)) continue;
    const op = input[id];
    if (typeof op !== "string" || isRetiredOperator(op) || !OPERATOR_NAME.test(op)) continue;
    if (allowedFor && !allowedFor(id)?.has(op)) continue;
    out[id] = op as FilterOperator;
    kept += 1;
  }
  return keepIf(out, kept, ids.length);
}

function sanitizeSorting(input: unknown, isKnown: (id: string) => boolean): SortEntry[] | undefined {
  if (!Array.isArray(input)) return undefined;
  const out: SortEntry[] = [];
  const seen = new Set<string>();
  for (const entry of input) {
    if (!isRecord(entry)) continue;
    const id = own(entry, "id");
    if (!isSafeKey(id) || seen.has(id) || !isKnown(id)) continue;
    seen.add(id);
    const sort: SortEntry = { id, desc: toDesc(own(entry, "desc")) };
    const key = own(entry, "key");
    if (typeof key === "string" && key.length <= 128 && SORT_KEY.test(key)) sort.key = key;
    out.push(sort);
  }
  return keepIf(out, out.length, input.length);
}

function sanitizeGrouping(input: unknown, isKnown: (id: string) => boolean): string[] | undefined {
  if (!Array.isArray(input)) return undefined;
  const seen = new Set<string>();
  for (const id of input) {
    if (!isSafeKey(id) || seen.has(id) || !isKnown(id)) continue;
    seen.add(id);
  }
  return keepIf([...seen], seen.size, input.length);
}

/** 묶는 단위 — 그 열 타입이 받는 단위나 `null`(그대로)만. 열 정의가 없으면 아는 단위 이름만 */
function sanitizeGroupingTransforms(
  input: unknown, transformable: Map<string, ReadonlySet<string>> | undefined,
): Record<string, GroupingTransform | null> | undefined {
  if (!isRecord(input)) return undefined;
  const result: Record<string, GroupingTransform | null> = {};
  for (const [id, value] of Object.entries(input)) {
    if (!isSafeKey(id)) continue;
    const allowed = transformable ? transformable.get(id) : undefined;
    if (transformable && !allowed) continue;
    if (value === null || (isGroupingTransform(value) && (!allowed || allowed.has(value)))) {
      result[id] = value as GroupingTransform | null;
    }
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

function sanitizeGroupingCascade(
  input: unknown, groupable: ReadonlySet<string> | undefined,
): Record<string, CascadeGrouping> | undefined {
  if (!isRecord(input)) return undefined;
  const result: Record<string, CascadeGrouping> = {};
  for (const [id, value] of Object.entries(input)) {
    if (!isSafeKey(id) || (groupable && !groupable.has(id))) continue;
    if (typeof value === "string" && (CASCADE_GROUPINGS as readonly string[]).includes(value)) result[id] = value as CascadeGrouping;
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

function sanitizeAggregation(input: unknown, isKnown: (id: string) => boolean): AggregationSpec | undefined {
  if (!isRecord(input)) return undefined;
  const ids = Object.keys(input);
  const out: AggregationSpec = {};
  let kept = 0;
  for (const id of ids) {
    if (!isSafeKey(id) || !isKnown(id)) continue;
    const fns = input[id];
    if (!Array.isArray(fns)) continue;
    const list = new Set<string>();
    for (const fn of fns) {
      if (typeof fn === "string" && OPERATOR_NAME.test(fn)) list.add(fn);
    }
    if (list.size === 0) continue;
    out[id] = [...list];
    kept += 1;
  }
  return keepIf(out, kept, ids.length);
}

function sanitize<T extends RowData>(
  raw: unknown,
  columns: TableColumnDefs<T> | undefined,
  options: SanitizeSearchStateOptions,
): Partial<SearchState> {
  if (!isRecord(raw)) return {};
  const index = columns ? indexColumns(columns) : undefined;
  const result: Partial<SearchState> = {};

  // 식 열을 먼저 — 남은 슬롯이 필터·정렬·집계의 알려진 id 가 된다
  const virtualColumns = sanitizeVirtualColumns(own(raw, "virtualColumns"), index, options);
  if (virtualColumns !== undefined) result.virtualColumns = virtualColumns;
  const slots = new Set<string>([...knownSlots(virtualColumns), ...knownSlots(options.knownVirtualColumns)]);

  const virtualColumnNames = sanitizeVirtualColumnNames(own(raw, "virtualColumnNames"), slots);
  if (virtualColumnNames !== undefined) result.virtualColumnNames = virtualColumnNames;

  const known = (set: ReadonlySet<string> | undefined) => (id: string) => !index || !!set?.has(id) || slots.has(id);

  // 앱이 직접 건 조건의 id — 컬럼으로 선언되지 않은 범위 조건(창고·사업장 등)도 복원에서 살린다
  const trusted = options.trusted;
  const trustedFilterIds = new Set(
    Array.isArray(trusted?.columnFilters) ? trusted.columnFilters.map((entry) => entry?.id).filter(isSafeKey) : [],
  );
  const trustedOperator = (id: string): ReadonlySet<string> | undefined => {
    const op = trusted?.columnFilterFns?.[id];
    return typeof op === "string" ? new Set([op]) : undefined;
  };

  const knownFilter = (id: string) => !index || index.filterOps.has(id) || slots.has(id) || trustedFilterIds.has(id);
  const rawOperators = own(raw, "columnFilterFns");
  const allowedFor = index ? (id: string) => {
    if (index.filterOps.has(id)) return index.filterOps.get(id);
    if (slots.has(id)) return VIRTUAL_SLOT_OPERATORS;
    return trustedFilterIds.has(id) ? trustedOperator(id) : undefined;
  } : undefined;
  /** 값을 읽을 연산자 — 적힌 것, 없으면 앱과 열이 정한 처음 것 */
  const shapesWith = (operators: Record<string, FilterOperator> | undefined) => (id: string) => {
    if (!index) return [];
    const given = operators?.[id];
    const shapeOf = index.shapes.get(id) ?? operatorShape;
    return (given ? [given] : [trusted?.columnFilterFns?.[id], index.derived[id]]).map(shapeOf);
  };
  const columnFilterFns = sanitizeOperators(rawOperators, allowedFor);
  const columnFilters = sanitizeFilters(
    own(raw, "columnFilters"),
    (id) => knownFilter(id) && !(isRecord(rawOperators) && isRetiredOperator(own(rawOperators, id))),
    shapesWith(columnFilterFns),
    // 필터를 끈 열의 조건은 앱이 다시 건다 — 이 표가 쓴 주소에는 늘 실려 있다
    (id) => !!index?.leafKeys.has(id) && !index.filterOps.has(id),
  );
  if (columnFilters !== undefined) result.columnFilters = columnFilters;

  if (columnFilterFns !== undefined) result.columnFilterFns = columnFilterFns;

  // 조건 하나만 빠져도 결과가 바뀌므로 온전히 복원되는 단계 목록만 받는다.
  const stages = own(raw, "filterStages");
  if (isValidFilterStages(stages)) {
    const restored = stages.flatMap((stage) => {
      const fns = sanitizeOperators(stage.columnFilterFns, allowedFor);
      const filters = sanitizeFilters(stage.columnFilters, knownFilter, shapesWith(fns));
      if (!filters || filters.length !== stage.columnFilters.length ||
          Object.keys(fns ?? {}).length !== Object.keys(stage.columnFilterFns ?? {}).length) return [];
      return [{ columnFilters: filters, ...(fns && { columnFilterFns: fns }) }];
    });
    if (restored.length === stages.length) result.filterStages = restored;
  }

  const globalFilter = own(raw, "globalFilter");
  if (typeof globalFilter === "string") result.globalFilter = globalFilter;

  const pagination = sanitizePagination(own(raw, "pagination"), options);
  if (pagination !== undefined) result.pagination = pagination;

  const sorting = sanitizeSorting(own(raw, "sorting"), known(index?.sortable));
  if (sorting !== undefined) result.sorting = sorting;

  // 그룹 기준은 가상 슬롯을 받지 않는다 — 식 열은 그룹 기준이 아니다 (`virtualColumnDefs` 의 enableGrouping: false)
  const grouping = sanitizeGrouping(own(raw, "grouping"), (id) => !index || index.groupable.has(id));
  const transforms = own(raw, "groupingTransforms");
  if (grouping !== undefined) {
    // 없어진 단위를 버릴 때 해당 열도 뺀다. 원래 값이나 기본 단위로 묶으면 저장한 보기와 뜻이 달라진다.
    result.grouping = grouping.filter(id => {
      const unit = isRecord(transforms) ? own(transforms, id) : undefined;
      return unit == null || isGroupingTransform(unit);
    });
  }

  const aggregation = sanitizeAggregation(own(raw, "aggregation"), known(index?.aggregatable));
  if (aggregation !== undefined) result.aggregation = aggregation;

  const groupingTransforms = sanitizeGroupingTransforms(transforms, index?.transformable);
  if (groupingTransforms !== undefined) result.groupingTransforms = groupingTransforms;

  const groupingCascade = sanitizeGroupingCascade(own(raw, "groupingCascade"), index?.cascadeGroupable);
  if (groupingCascade !== undefined) result.groupingCascade = groupingCascade;

  return result;
}

/**
 * 신뢰할 수 없는 값(URL·popstate·프리셋 저장소) → 안전한 `Partial<SearchState>`. **throw 하지 않는다.**
 *
 * `columns` 를 주면 그 정의에 없는 id·허용하지 않는 연산자·검증을 못 넘는 식 열을 버린다. 없으면 모양만 고치고
 * 식 열은 버린다. 규칙 전체는 파일 머리 주석.
 *
 * ```ts
 * const initial = sanitizeSearchState(JSON.parse(untrusted), definition.columns);
 * ```
 *
 * @param raw - 외부에서 읽은 검증되지 않은 검색 상태.
 */
export function sanitizeSearchState<T extends RowData = RowData>(
  raw: unknown,
  columns?: TableColumnDefs<T>,
  options: SanitizeSearchStateOptions = {},
): Partial<SearchState> {
  try {
    const safe = sanitize(raw, columns, options ?? {});
    for (const key of options?.drop ?? []) {
      const kept = options.trusted?.[key];
      if (kept === undefined) delete safe[key];
      else (safe as Record<string, unknown>)[key] = kept;
    }
    return safe;
  } catch {
    return {};
  }
}
