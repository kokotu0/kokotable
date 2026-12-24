import { compareBound, isEmptyBound } from "../utils/compare";
import { sameMoment } from "./relation";

/**
 * "비어 있음"을 선택지로 쓰는 센티널 값.
 * 백엔드 `list_filter.EMPTY_FILTER_VALUE` 와 같은 문자열이어야 한다.
 */
export const EMPTY_FILTER_VALUE = "EMPTY";

/** "전체" 선택 — 서버가 필터를 통째로 건너뛴다 */
export const ALL_FILTER_VALUE = "_ALL_SELECTED";

/**
 * 리스트 연산자의 값은 **항상 배열**이어야 한다.
 *
 * 서버 `ListFilter.apply` 는 `if "" in value` 를 문자열에도 그대로 돌려 스칼라
 * `"NORMAL"` 을 글자 단위 리스트 `['N','O',…]` 로 쪼갠다 — enum 컬럼에서 500 이
 * 났던 원인이다. 요청을 만드는 쪽(`TableSearch.request`)과 클라이언트 매칭이
 * 같은 규칙으로 감싼다. 센티널(`EMPTY`, `_ALL_SELECTED`)도 배열 원소가 되어
 * 의미가 보존된다.
 *
 * @param value - 선택 값 배열로 정규화할 필터 값.
 */
export function toListFilterValue(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (value === null || value === undefined) return [];
  return [value];
}

/**
 * 리스트 필터 — `inArray` / `notInArray` / `in` / `notIn` 계열.
 *
 * 백엔드 `ListFilter._build_condition_with_empty` 규칙:
 * - 빈 문자열 값은 목록에서 제거한다 (EMPTY 센티널은 유지)
 * - EMPTY 가 선택되면 NULL/빈 문자열도 대상에 포함 (negate 면 반대)
 * - EMPTY 만 선택된 경우, 비어 있지 않은 값은 포함 모드에서 탈락 / 제외 모드에서 통과
 * - 제외 모드(`~column.in_()`)는 SQL 3값 논리라 **NULL 행을 제외**한다 —
 *   NULL 은 "목록에 없음" 이 아니라 "알 수 없음" 이다
 *
 * @param cellValue - 조건과 비교할 셀 값.
 * @param filterValue - 필터 입력으로 받은 조건 값.
 * @param negate - true이면 포함 여부의 결과를 부정한다.
 */
export function matchList(cellValue: unknown, filterValue: unknown, negate: boolean): boolean {
  if (filterValue === null || filterValue === undefined) return true;
  const list = toListFilterValue(filterValue);
  if (list.length === 0) return true;

  // 빈 문자열 제거 (EMPTY 센티널은 유지)
  const values = list.filter((v) => v !== "");
  // 전부 제거되면 걸 조건이 없다 — 백엔드 `_build_condition_with_empty` 도
  // `if not conditions: return 항상 참` 으로 전행을 통과시킨다.
  if (values.length === 0) return true;

  const includeEmpty = values.includes(EMPTY_FILTER_VALUE);
  const actual = values.filter((v) => v !== EMPTY_FILTER_VALUE);

  const isNull = cellValue === null || cellValue === undefined;
  const isEmpty = isNull || cellValue === "";

  if (negate) {
    // notIn + EMPTY: `column IS NOT NULL AND column != ''` 가 AND 로 붙는다
    if (includeEmpty && isEmpty) return false;
    // 실제 값이 없으면(EMPTY 만 선택) 남은 조건이 없어 통과
    if (actual.length === 0) return true;
    // `NULL NOT IN (...)` 은 NULL → 행 제외 (빈 문자열은 값이라 비교된다)
    if (isNull) return false;
    return !actual.some((v) => String(v) === String(cellValue) || sameMoment(cellValue, v));
  }

  // 포함 모드: NULL/빈 문자열은 EMPTY 를 골랐을 때만 통과
  if (isEmpty) return includeEmpty;
  // EMPTY 만 선택됨 — 비어 있지 않은 값은 탈락
  if (actual.length === 0) return false;
  return actual.some((v) => String(v) === String(cellValue) || sameMoment(cellValue, v));
}

/** 서버 `boolean_filter._to_bool` 과 같은 읽기 — true/false · 1/0 · "true"/"false"/"1"/"0"(앞뒤 공백 · 대소문자 무시) */
export function filterValueToBoolean(value: unknown): boolean | undefined {
  if (typeof value === "boolean") return value;
  if (value === 1 || value === 0) return value === 1;
  if (typeof value === "string") {
    const text = value.trim().toLowerCase();
    if (text === "true" || text === "1") return true;
    if (text === "false" || text === "0") return false;
  }
  return undefined;
}

/** 목록의 값과 칸을 열의 종류로 읽는다 — 서버처럼 숫자 열의 `"0.10"` 은 0.1, 참거짓 열의 `" TRUE "` 는 참이다. 못 읽는 값은 그대로 둔다 */
export function readListItem(value: unknown, dataKind: string): unknown {
  if (dataKind === "boolean") return filterValueToBoolean(value) ?? value;
  if (dataKind !== "number" || typeof value !== "string" || value.trim() === "") return value;
  const number = Number(value);
  // 2^53 을 넘는 번호는 number 로 읽으면 이웃한 번호와 같아진다 — 글자로 견준다
  return Math.abs(number) <= Number.MAX_SAFE_INTEGER ? number : value;
}

/** 칸 값 — 숫자는 0 이 아니면 참(서버 식 열의 `expr <> 0`), 글자는 필터 값과 같은 규칙 */
function cellToBoolean(cell: unknown): boolean | undefined {
  if (typeof cell === "number") return Number.isNaN(cell) ? undefined : cell !== 0;
  return filterValueToBoolean(cell);
}

/** 참거짓 값 하나 — `"(비어 있음)"`(`EMPTY`) 은 값이 없는 칸, 나머지는 참거짓으로 읽어 같은지 */
function matchBooleanItem(cell: unknown, item: unknown): boolean {
  if (item === EMPTY_FILTER_VALUE) return cell === null || cell === undefined;
  const wanted = filterValueToBoolean(item);
  const actual = cellToBoolean(cell);
  // 서버는 참거짓으로 못 읽는 값을 400 으로 막는다 — 클라이언트는 예전처럼 글자로 견준다
  if (wanted === undefined || actual === undefined) return String(cell) === String(item);
  return wanted === actual;
}

/** 참거짓 `equals` — 목록이면 하나라도 맞으면(서버 `BooleanFilter.apply` 와 같음) */
export function matchBooleanFilter(cell: unknown, value: unknown): boolean {
  return (Array.isArray(value) ? value : [value]).some((item) => matchBooleanItem(cell, item));
}

/** 리스트 `between` — 백엔드는 닫힌 구간(`>= lo && <= hi`)이고, 한쪽 끝이 비면 그쪽은 열려 있다. 값이 없는 칸은 걸리지 않는다
 * @param cellValue - 조건과 비교할 셀 값.
 * @param filterValue - 필터 입력으로 받은 조건 값.
 */
export function matchListBetween(cellValue: unknown, filterValue: unknown): boolean {
  if (!Array.isArray(filterValue) || filterValue.length !== 2) return true;
  if (cellValue === null || cellValue === undefined) return false;
  const [lo, hi] = filterValue as [unknown, unknown];
  return (isEmptyBound(lo) || compareBound(cellValue, lo) >= 0) && (isEmptyBound(hi) || compareBound(cellValue, hi) <= 0);
}

