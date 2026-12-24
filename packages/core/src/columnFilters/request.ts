import type { AnyFilterKind, ColumnFilterEntry } from "./filter";
import type { FilterOperator } from "../filters/operators";
import { isListValueOperator, isValuelessOperator } from "../filters/operators";
import { isFilterValueEmpty, wireOperator } from "../filters/kind";
import { toListFilterValue } from "../filters/list";
import { toContractRelationValue } from "../filters/relation";

export type KindMap = ReadonlyMap<string, AnyFilterKind>;

/**
 * 미입력 필터를 걷어낸 비교·요청용 형태.
 *
 * 값을 쓰지 않는 연산자(`empty`/`isEmpty`/`hasChild` …)의 항목은 **값이 비어 있어도
 * 남긴다** — 서버는 `value None` 인 필터를 통째로 건너뛰므로 항목이 사라지면
 * 연산자만 바뀌고 아무 일도 일어나지 않는다. 값은 `true` 로 정규화한다
 * (`false` 는 방향 반전이라 그대로 둔다).
 *
 * 컬럼에 kind 가 있으면 "비어 있음" 은 `kind.isEmpty`, "값 없는 연산자" 는
 * `operators[op].valueless` 가 정한다. 연산자가 kind 에 없으면 공통 규칙으로 떨어진다.
 */
export function normalizeFilters(
  filters: ColumnFilterEntry[],
  operators: Readonly<Record<string, FilterOperator>>,
  kinds?: KindMap,
): ColumnFilterEntry[] {
  const result: ColumnFilterEntry[] = [];
  for (const filter of filters) {
    if (!filter) continue;
    const operator = operators[filter.id];
    const kind = kinds?.get(filter.id);
    const def = kind && operator ? kind.operators[operator] : undefined;
    const unset = isFilterValueEmpty(kind, filter.value);
    const valueless = def ? def.valueless === true : !!operator && isValuelessOperator(operator);
    if (valueless) {
      result.push(unset ? { ...filter, value: true } : filter);
      continue;
    }
    if (!unset) result.push(filter);
  }
  return result;
}

/**
 * 요청에 실을 필터 값 정규화 — 리스트 연산자의 스칼라 값을 `[value]` 로 감싼다.
 *
 * 단일 select 컬럼의 기본 연산자가 `inArray` 인데 값이 문자열 하나면, 서버
 * `ListFilter.apply` 가 문자열을 글자 단위로 쪼개 enum 컬럼에서 500 을 낸다.
 * 센티널(`EMPTY`/`_ALL_SELECTED`)도 배열 원소로 감싸져 의미가 보존된다.
 *
 * 컬럼 kind 에 연산자가 있으면 `operators[op].serialize` 가 값을 정한다 (내장 enum 류가
 * 같은 배열 감싸기를 한다). 값 없는 연산자의 `true` 는 직렬화하지 않는다. kind 없이 `variant` 만 적은
 * 관계 열의 조건 연산자는 여기서 계약 이름으로 바꾼다.
 */
export function toRequestFilters(
  filters: ColumnFilterEntry[],
  operators: Readonly<Record<string, FilterOperator>>,
  kinds?: KindMap,
): ColumnFilterEntry[] {
  let changed = false;
  const result = filters.flatMap((filter): ColumnFilterEntry | ColumnFilterEntry[] => {
    const operator = operators[filter.id];
    const kind = kinds?.get(filter.id);
    // 한 열의 조건을 단계 필드 여럿으로 나누는 kind(나무 선택 cascade)
    if (kind?.split) {
      changed = true;
      return kind.split(filter.value);
    }
    const def = kind && operator ? kind.operators[operator] : undefined;
    if (def) {
      if (!def.serialize || def.valueless) return filter;
      const value = def.serialize(filter.value);
      if (value === filter.value) return filter;
      changed = true;
      return { ...filter, value };
    }
    if (operator === "hasAny" || operator === "hasAll") {
      const value = toContractRelationValue(filter.value);
      if (value === filter.value) return filter;
      changed = true;
      return { ...filter, value };
    }
    if (!operator || !isListValueOperator(operator) || Array.isArray(filter.value)) return filter;
    changed = true;
    return { ...filter, value: toListFilterValue(filter.value) };
  });
  return changed ? result : filters;
}

/** 실릴 연산자가 없을 때의 **고정 참조** — 매 렌더 새 객체를 만들면 request 메모가 깨진다 */
const EMPTY_OPERATORS: Readonly<Record<string, FilterOperator>> = {};

/** 요청에 실을 연산자 이름 — kind 가 `wire` 를 선언한 것만 바꾼다. 바뀐 것이 없으면 같은 참조 */
function toRequestOperators(
  operators: Readonly<Record<string, FilterOperator>>,
  kinds: KindMap,
): Readonly<Record<string, FilterOperator>> {
  if (kinds.size === 0) return operators;
  let changed = false;
  const result: Record<string, FilterOperator> = {};
  for (const [id, operator] of Object.entries(operators)) {
    const wire = wireOperator(kinds.get(id), operator) as FilterOperator;
    if (wire !== operator) changed = true;
    result[id] = wire;
  }
  return changed ? result : operators;
}

/** 빈 값으로도 걸리는 조건이 있어 요청에 남은 필터의 id로 연산자를 고른다. */
export function requestFilterOperators(
  operators: Readonly<Record<string, FilterOperator>>,
  kindsById: KindMap,
  requestFilters: ColumnFilterEntry[],
): Readonly<Record<string, FilterOperator>> {
  const wired = toRequestOperators(operators, kindsById);
  const sent = new Set(requestFilters.map((f) => f.id));
  if (sent.size === 0) return EMPTY_OPERATORS;
  const result: Record<string, FilterOperator> = {};
  for (const id of sent) {
    const operator = wired[id];
    if (operator) result[id] = operator;
  }
  return result;
}
