import type { RowData } from "@tanstack/react-table";
import type { TableColumnDef, TableColumnDefs } from "../types/column";
import type { FilterOperator } from "./operators";
import { isRetiredOperator, isSizeOperator, isValuelessOperator } from "./operators";
import type { TableRequest } from "../contract";
import { resolveFilterKind } from "./kind";
import { isBuiltinOperator } from "./filterStages";
import { isRecord } from "../state/restore";
import { columnMap } from "./deriveOperators";
import {
  matchColumnFilter, type MatchContext,
} from "./registry";
import { isUnsetFilterValue } from "../utils/getValue";
import { ALL_FILTER_VALUE, EMPTY_FILTER_VALUE } from "./list";
import type { RelationFilterValue } from "./relation";
import { TextLogicError, hasLogicGlyph } from "./text";
import { relationColumnsOf } from "../columns/relation";
import { normalizeSearchText } from "../utils/compare";

/**
 * 필터 값을 해석할 수 없다 — 서버가 400 으로 거절하는 요청을 클라이언트 모드도 같은 자리에서 거절한다.
 *
 * `status` 가 400 이라 `TableErrorState` 이 서버 400 과 같은 "필터를 해석할 수 없습니다" 로 그린다.
 * `useTableData` 는 이것을 던지지 않고 `isError` · `error` 로 싣는다. `runClientQuery` 를 직접 부르면 던진다.
 * 텍스트 논리식 문법 위반(`TextLogicError`), 참거짓 열의 알 수 없는 값, 글자 열의 크기 비교이고, 문구는 서버 400 의 `detail` 과 같다.
 */
export class FilterValueError extends Error {
  /** HTTP 상태와 같은 뜻 — 늘 400. */
  readonly status = 400;
  /** 값을 해석하지 못한 필터의 경로. */
  readonly column: string;
  constructor(column: string, message: string) {
    super(message);
    this.name = "FilterValueError";
    this.column = column;
  }
}

/** 판정 중 난 오류를 화면용으로 바꾼다 — 텍스트 논리식 위반만 `FilterValueError` 가 되고 나머지는 그대로다. */
function asFilterValueError(error: unknown, path: string): unknown {
  if (error instanceof TextLogicError) {
    return new FilterValueError(path, `${path}: 텍스트 논리식이 올바르지 않습니다 — ${error.message}`);
  }
  return error;
}

/** `matchColumnFilter` — 텍스트 논리식 위반은 경로를 붙인 `FilterValueError` 로 바꿔 던진다. */
function matchOrReject<T extends RowData>(
  row: unknown, path: string, value: unknown, operator: FilterOperator, column: TableColumnDef<T> | undefined, ctx: MatchContext,
): boolean {
  try {
    return matchColumnFilter(row, path, value, operator, column, ctx);
  } catch (error) {
    throw asFilterValueError(error, path);
  }
}

/**
 * 행이 없어도 문법 위반을 알린다 — 서버는 행과 상관없이 400 이다.
 * 빈 행 하나로 판정을 한 번 돌려 텍스트 판정까지 가는지 본다(연산자 분기를 다시 쓰지 않으려고).
 * 논리식 위반 말고 빈 행이라 난 오류는 무시한다 — 진짜 행에서 다시 판정된다.
 */
function probeFilterValue<T extends RowData>(
  path: string, value: unknown, operator: FilterOperator, column: TableColumnDef<T> | undefined, ctx: MatchContext,
): void {
  if (typeof value !== "string" || !hasLogicGlyph(value)) return;
  try {
    matchColumnFilter({}, path, value, operator, column, ctx);
  } catch (error) {
    if (error instanceof TextLogicError) throw asFilterValueError(error, path);
  }
}

/** 필터 id 를 잇는 글자 — 서버 `ANY_OF_SEPARATOR`. 열 이름에 쓰일 수 없어 보통 경로와 섞이지 않는다 */
const ANY_OF_SEPARATOR = "|";

/** `a|b` 꼴이면 경로 목록, 경로가 하나뿐이면 undefined */
function anyOfPaths(id: string): string[] | undefined {
  if (!id.includes(ANY_OF_SEPARATOR)) return undefined;
  const paths = id.split(ANY_OF_SEPARATOR).map((part) => part.trim()).filter(Boolean);
  return paths.length > 1 ? paths : undefined;
}

/** 선언된 데이터 타입 — 손으로 쓴 정의에 `dataType` 이 없으면 `undefined`(서버 열 타입을 모르니 막지 않는다) */
const declaredDataType = (column: TableColumnDef<any> | undefined): string | undefined =>
  (column?.meta as { dataType?: string } | undefined)?.dataType;

/** 파이썬 `repr` 과 같은 값 표기 — 서버 400 문구와 글자까지 맞춘다 */
function pyRepr(value: unknown): string {
  if (typeof value === "string") return value.includes("'") && !value.includes('"') ? `"${value}"` : `'${value.replace(/'/g, "\\'")}'`;
  if (value === null || value === undefined) return "None";
  if (typeof value === "boolean") return value ? "True" : "False";
  return String(value);
}

/** 참거짓 필터 값으로 읽히는가 — 서버 `_to_bool` 과 같다(참 · 거짓, 0 · 1, "true" · "false" · "1" · "0", "EMPTY") */
function isBooleanFilterItem(item: unknown): boolean {
  if (typeof item === "boolean") return true;
  if (typeof item === "number") return item === 0 || item === 1;
  if (typeof item === "string") return item === EMPTY_FILTER_VALUE || ["true", "1", "false", "0"].includes(item.trim().toLowerCase());
  return false;
}

/**
 * 행을 보기 전에 참거짓 열의 알 수 없는 값을 서버와 같은 문구로 거절한다.
 */
function rejectInvalidValue<T extends RowData>(
  path: string, value: unknown, operator: FilterOperator, column: TableColumnDef<T> | undefined,
): void {
  if (declaredDataType(column) === "boolean" && operator === "equals") {
    for (const item of Array.isArray(value) ? value : [value]) {
      if (!isBooleanFilterItem(item)) throw new FilterValueError(path, `${path}: 불리언 필터 값이 아니다: ${pyRepr(item)}`);
    }
  }
}

/** 크기 비교는 숫자와 날짜 열의 것이다 — 글자 · 참거짓으로 선언한 열이면 서버처럼 거절한다. 그 연산자를 직접 만든 필터 종류는 그대로 쓴다 */
function rejectSizeOperator<T extends RowData>(path: string, operator: FilterOperator, column: TableColumnDef<T> | undefined): void {
  const type = declaredDataType(column);
  if (!isSizeOperator(operator) || type === undefined || ["number", "date", "datetime"].includes(type)) return;
  if (resolveFilterKind(column)?.operatorNames.includes(operator)) return;
  throw sizeOperatorError(path, operator);
}

const sizeOperatorError = (path: string, operator: string) =>
  new FilterValueError(path, `${path}: 크기 비교(${operator})는 숫자 · 날짜 열에만 쓸 수 있다`);

/** 관계 조건의 크기 비교 — 안쪽 필드에 적은 `type` 이 글자 · 참거짓이면 서버처럼 거절한다. 적지 않은 필드는 서버의 열 타입을 몰라 막지 않는다 */
function rejectRelationSize<T extends RowData>(path: string, value: unknown, column: TableColumnDef<T> | undefined): void {
  const groups = (value as Partial<RelationFilterValue> | null)?.groups;
  if (!Array.isArray(groups)) return;
  for (const { column: key, operator, value: bound } of groups.flatMap((group) => group?.conditions ?? [])) {
    if (bound == null || !isSizeOperator(operator)) continue;
    const type = relationColumnsOf(column)?.find((field) => field.key === key)?.type;
    if (type === "text" || type === "boolean") throw sizeOperatorError(`${path}.${key}`, operator);
  }
}

/**
 * 컬럼 필터 적용 — 미입력 필터와 "전체" 선택은 건너뛴다. id `a|b` 는 두 경로 중 하나라도 맞으면 남긴다.
 * 서버가 400 을 내는 값(텍스트 논리식 문법 위반)은 `FilterValueError` 를 던진다 — 행이 없어도 같다.
 *
 * @param rows - 처리할 원본 행 목록.
 */
export function applyColumnFilters<T extends RowData>(
  rows: T[],
  columns: TableColumnDefs<T>,
  request: TableRequest,
  ctx: MatchContext = {},
): T[] {
  if (request.globalfilterFns !== undefined && !isBuiltinOperator(request.globalfilterFns)) {
    throw new FilterValueError("globalfilterFns", "지원하지 않는 필터 연산자입니다.");
  }
  // 전역 검색은 글자를 찾는다 — 크기 비교를 적은 검색을 부분 일치로 읽지 않는다
  if (isSizeOperator(request.globalfilterFns ?? "") && normalizeSearchText(String(request.globalFilter ?? ""))) {
    throw sizeOperatorError("globalfilterFns", request.globalfilterFns!);
  }
  const filters = request.columnFilters ?? [];
  const operators = request.columnFilterFns;
  if (operators !== undefined && !isRecord(operators)) {
    throw new FilterValueError("columnFilterFns", "필터 연산자 목록의 형식이 올바르지 않습니다.");
  }
  if (filters.length === 0 && !operators) return rows;

  const byId = columnMap(columns);
  for (const [id, op] of Object.entries(operators ?? {})) {
    if (isBuiltinOperator(op)) continue;
    // 직접 등록한 연산자는 그 열의 kind가 판정할 수 있을 때만 허용한다.
    if (typeof op === "string" && !isRetiredOperator(op) && resolveFilterKind(byId.get(id))?.operatorNames.includes(op)) continue;
    throw new FilterValueError(id, `${id}: 지원하지 않는 필터 연산자입니다.`);
  }
  let result = rows;

  for (const filter of filters) {
    if (!filter) continue;
    const operator = (operators?.[filter.id] ?? "fuzzy") as FilterOperator;

    // 값을 안 쓰는 연산자(empty/isEmpty/hasChild …)는 미입력이어도 적용된다
    if (!isValuelessOperator(operator) && isUnsetFilterValue(filter.value)) continue;

    // "전체" 센티널 — 서버가 필터를 통째로 건너뛴다
    if (filter.value === ALL_FILTER_VALUE) continue;
    if (Array.isArray(filter.value) && filter.value.includes(ALL_FILTER_VALUE)) continue;

    rejectInvalidValue(filter.id, filter.value, operator, byId.get(filter.id));

    const paths = anyOfPaths(filter.id);
    if (paths) {
      // 한 칸이 여러 경로를 본다 — 서버 `_any_of_condition` 와 같이 경로마다 걸어 하나라도 맞으면 남긴다
      const declared = byId.get(filter.id);
      for (const path of paths) {
        rejectSizeOperator(path, operator, byId.get(path) ?? declared);
        probeFilterValue(path, filter.value, operator, byId.get(path) ?? declared, ctx);
      }
      result = result.filter((row) =>
        paths.some((path) => matchOrReject(row, path, filter.value, operator, byId.get(path) ?? declared, ctx)),
      );
      continue;
    }
    const column = byId.get(filter.id);
    rejectSizeOperator(filter.id, operator, column);
    rejectRelationSize(filter.id, filter.value, column);
    probeFilterValue(filter.id, filter.value, operator, column, ctx);
    result = result.filter((row) => matchOrReject(row, filter.id, filter.value, operator, column, ctx));
  }

  return result;
}
