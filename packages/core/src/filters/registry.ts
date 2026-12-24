import type { RowData } from "@tanstack/react-table";
import type { TableColumnDef } from "../types/column";
import type { FilterOperator } from "./operators";
import {
  BOOLEAN_OPERATORS, DATE_OPERATORS, LINEAR_OPERATORS, LIST_OPERATORS,
  NUMBER_OPERATORS, RELATION_OPERATORS, TEXT_OPERATORS, isRetiredOperator, isSizeOperator,
} from "./operators";
import { resolveVariant } from "./deriveOperators";
import { getValue, isPathAccessor } from "../utils/getValue";
import { warnOnce } from "../utils/warnOnce";
import { matchText } from "./text";
import { matchIsEmpty, matchNumber } from "./number";
import { matchDate } from "./date";
import { matchBooleanFilter, matchList, matchListBetween, readListItem, toListFilterValue } from "./list";
import { matchRelation, type RelationOperatorName } from "./relation";
import { matchLinear, type LinearOperatorName } from "./linear";
import { resolveFilterKind } from "./kind";

const has = (list: readonly string[], op: string) => list.includes(op);

/**
 * 필터를 고르는 기준이 되는 데이터 종류.
 * 백엔드는 SQLAlchemy 컬럼 타입(`path_info.column_type`)으로 고르는데,
 * 클라이언트의 대응물은 `meta.dataType` 이고 없으면 `filter.variant` 로 유추한다.
 */
export type DataKind = "number" | "date" | "boolean" | "relation" | "text";

/**
 * 컬럼 타입과 무관하게 **가상 경로**로 해석되는 필터 UI 종류.
 * 서버도 이 연산자들은 `column_type` 을 보기 전에 갈라낸다.
 */
const VIRTUAL_VARIANTS = new Set(["relation", "linear"]);

/** 컬럼이 가상 경로(관계 · 선형 필터)로 해석되는지 본다 — 이런 컬럼은 데이터 타입과 무관하게 판정된다. */
export function isVirtualColumn<T extends RowData>(column?: TableColumnDef<T>): boolean {
  return !!column && VIRTUAL_VARIANTS.has(resolveVariant(column));
}

/**
 * 열의 계산 accessor — 앱이 넣은 `accessorFn` 이면 그것, key 경로를 읽기만 하는 기본 accessor 면 `undefined`.
 *
 * 관계 · 선형 열은 자기 경로(품목 배열)를 따로 읽으므로 계산 열로 보지 않는다.
 * 조회 단계에는 행 번호가 없어 accessor 의 두 번째 인자는 `-1` 이다.
 *
 * @param column - 검사할 열 정의.
 */
export function computedAccessorOf<T extends RowData>(
  column: TableColumnDef<T> | undefined,
): ((row: unknown) => unknown) | undefined {
  if (!column) return undefined;
  const fn = (column as { accessorFn?: (row: T, index: number) => unknown }).accessorFn;
  if (typeof fn !== "function" || isPathAccessor(fn)) return undefined;
  if (isVirtualColumn(column)) return undefined;
  return (row) => fn(row as T, -1);
}

/**
 * 컬럼 필터를 고를 데이터 종류(`DataKind`)를 정한다 — 백엔드 `column_type` 의 클라이언트 대응물이다.
 * kind 의 `dataKind` → 관계 variant → `meta.dataType` → `filter.variant` 순으로 보고, 모르면 `"text"`.
 */
export function resolveDataKind<T extends RowData>(column?: TableColumnDef<T>): DataKind {
  // kind 가 서버 `column_type` 대응을 선언했으면 그것이 가장 구체적이다
  const kindDataKind = resolveFilterKind(column)?.dataKind;
  if (kindDataKind) return kindDataKind;

  // `filter.variant` 가 가상 경로(관계·선형)면 dataType 보다 먼저 판정한다.
  // `defineColumns` 는 dataType 을 항상 채우기 때문에(`ColumnIsRelation` 도 "text"),
  // dataType 을 먼저 보면 관계 필터가 텍스트 fuzzy 폴백으로 떨어져 hasChild 가
  // 0건, hasAny/hasAll 이 조건을 무시하는 결함이 있었다.
  if (column?.filter?.variant === "relation") return "relation";

  // 일부러 `columnDataType` 을 안 쓴다 — 기본 "text" 를 채우면 미선언 컬럼의 variant 폴백(아래)이 막힌다
  const dataType = column?.meta?.dataType;
  if (dataType === "number") return "number";
  if (dataType === "date" || dataType === "datetime") return "date";
  if (dataType === "boolean") return "boolean";
  if (dataType) return "text";

  if (!column) return "text";
  switch (resolveVariant(column)) {
    case "number": return "number";
    case "date":
    case "datetime": return "date";
    case "boolean": return "boolean";
    case "relation": return "relation";
    default: return "text";
  }
}

/** 필터 판정에 쓰는 바깥 문맥 — 지금은 상대 기간 기준 시각(`now`) 하나다. */
export interface MatchContext {
  /** 상대 기간(`inPeriod`) 해석 기준 시각. 테스트에서 고정한다 */
  now?: Date;
}

/**
 * 컬럼 필터 하나를 행에 적용한다.
 *
 * 분기 순서는 네 백엔드와 같다 —
 * 순서가 어긋나면 같은 요청이 client/server 에서 다른 결과를 낸다.
 * (예: `between` 은 숫자·날짜·리스트 셋 다 지원하므로 컬럼 종류가 먼저 결정돼야 한다)
 *
 * @param row - 대상 행.
 * @param columnId - 대상 열의 ID.
 * @param filterValue - 필터 입력으로 받은 조건 값.
 */
export function matchColumnFilter<T extends RowData>(
  row: unknown,
  columnId: string,
  filterValue: unknown,
  operator: FilterOperator,
  column?: TableColumnDef<T>,
  ctx: MatchContext = {},
): boolean {
  if (isRetiredOperator(operator)) throw new Error(`지원하지 않는 필터 연산자: ${operator}`);
  // 1. custom — 서버가 필터를 건너뛴다 (호출부가 값 해석을 전담)
  if (operator === "custom") return true;

  // 1'. kind 경로 — 컬럼이 kind 를 선언했고 연산자가 그 kind 에 있으면 `operators[op].client` 가 판정한다.
  // 내장 kind 는 아래 분기와 같은 함수를 부르므로 결과가 같다 (kinds.test.ts 가 대조한다).
  // 연산자가 kind 에 없으면(사용자가 다른 연산자를 골랐을 때) 아래 variant 경로로 떨어진다.
  const computed = computedAccessorOf(column);
  const kind = resolveFilterKind(column);
  const kindOperator = kind?.operators[operator];
  if (kind && kindOperator) {
    return kindOperator.client(computed ? computed(row) : getValue(row, columnId), filterValue, { row, columnId, now: ctx.now });
  }

  // 2. Linear (가상 경로 — 컬럼 타입과 무관하게 먼저)
  if (has(LINEAR_OPERATORS, operator)) {
    return matchLinear(row, columnId, filterValue, operator as LinearOperatorName);
  }

  const dataKind = resolveDataKind(column);
  // 계산 열은 셀과 같은 값(accessorFn 의 결과)으로 판정한다
  const cellValue = computed ? computed(row) : getValue(row, columnId);

  // 3. Relation
  if (dataKind === "relation" && has(RELATION_OPERATORS, operator)) {
    return matchRelation(row, columnId, filterValue, operator as RelationOperatorName);
  }

  // 4. Number
  if (dataKind === "number" && has(NUMBER_OPERATORS, operator)) {
    return matchNumber(cellValue, filterValue, operator);
  }

  // 5. Date
  if (dataKind === "date" && has(DATE_OPERATORS, operator)) {
    return matchDate(cellValue, filterValue, operator, ctx.now);
  }

  // 5'. 크기 비교 — 고르기 필터를 단 숫자 열도 서버처럼 선언한 종류로 견준다. 종류를 모르거나 글자면 맞는 행이 없다
  if (isSizeOperator(operator)) {
    const type = column?.meta?.dataType;
    if (type === "number") return matchNumber(cellValue, filterValue, operator);
    if (type === "date" || type === "datetime") return matchDate(cellValue, filterValue, operator, ctx.now);
    warnOnce(`"${columnId}" 열에 크기 비교(${operator})를 걸었지만 숫자나 날짜 열이 아니라 맞는 행이 없습니다. 열에 type: "number" 나 "date" 를 적으세요.`);
    return false;
  }

  // 6. Boolean — 백엔드는 equals 만 지원한다
  if (dataKind === "boolean" && has(BOOLEAN_OPERATORS, operator)) {
    return matchBooleanFilter(cellValue, filterValue);
  }
  if (dataKind === "boolean" && operator === "notEquals") return cellValue != null && !matchBooleanFilter(cellValue, filterValue);

  // 6'. isEmpty — 열 종류와 상관없이 NULL 여부다(서버와 같다). 빈 글자 · 공백은 값이다
  if (operator === "isEmpty") return matchIsEmpty(cellValue, filterValue);

  // 7. List (컬럼 종류와 무관)
  if (has(LIST_OPERATORS, operator)) {
    if (operator === "between") return matchListBetween(cellValue, filterValue);
    const wanted = toListFilterValue(filterValue).map((item) => readListItem(item, dataKind));
    return matchList(readListItem(cellValue, dataKind), wanted, operator === "notIn" || operator === "notInArray");
  }

  // 8. Text
  if (has(TEXT_OPERATORS, operator)) {
    return matchText(cellValue, filterValue, operator);
  }

  // 9. 전부 미해당 — 백엔드도 fuzzy 로 떨어진다
  return matchText(cellValue, filterValue, "fuzzy");
}
