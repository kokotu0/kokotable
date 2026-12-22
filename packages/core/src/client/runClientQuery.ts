import type { RowData } from "@tanstack/react-table";
import type { TableColumnDefs } from "../types/column";
import type { TableRequest } from "../contract";
import type { MatchContext } from "../filters/registry";
import { applyGlobalFilter } from "../globalFilter/applyGlobalFilter";
import { isValidFilterStages } from "../columnFilters/filterStages";
import { applyColumnFilters, FilterValueError } from "../columnFilters/applyColumnFilters";
import { applySorting } from "../sorting/applySorting";
import { createQueryReader } from "./rowValue";
import { applyFormulaColumns } from "../formulaColumns/evaluate";
import { applyPagination } from "../pagination/paginateRows";
import { DEFAULT_PAGE_SIZE } from "../defaults";

/** `runClientQuery` · `filterAndSortRows` 의 선택 인자 — 필터 판정 문맥(`now`)과 전역 검색 대상 필드. */
export interface ClientQueryOptions<T extends RowData> extends MatchContext {
  /**
   * globalFilter 대상 필드. 미지정이면 **선언된 텍스트 계열 컬럼**의 경로를 쓴다
   * (`defaultGlobalFilterFields` — enum/select 포함, number/date/boolean/
   * 관계·선형 제외).
   *
   * 서버는 모델의 varchar/text/enum 컬럼과 FK 대상 테이블의 텍스트 컬럼을 자동
   * 탐색하므로(`GlobalFilterMixin._collect_auto_columns`), 화면에 선언하지 않은
   * 컬럼까지 훑는다. 클라이언트는 선언된 컬럼만 볼 수 있어 이 지점만은 완전한
   * 동치가 불가능하다 — 필요하면 여기에 명시적으로 넘긴다.
   */
  globalFilterFields?: string[];
}

/** `runClientQuery` 의 결과 — 페이지 행 · 페이지 전 건수 · 페이지 전 전체 행. */
export interface ClientQueryResult<T> {
  /** 필터·정렬·페이지까지 적용된 행 */
  rows: T[];
  /** 페이지 적용 **전** 건수 — 서버 `meta.total_count` 에 대응 */
  total: number;
  /** 페이지 적용 전 전체 행 (집계·내보내기용) */
  filtered: T[];
}

/**
 * 페이지 **앞** 단계 — 식 열 값 → 컬럼 필터 → 전역 필터 → 명시한 단계 → 정렬.
 * 식 열(`virtualColumns`)이 있으면 행마다 값을 얹은 **새 행**을 돌려준다 — 서버 응답 행처럼 슬롯 값을 싣는다.
 *
 * `runClientQuery` 에서 떼어 낸 이유: 훅이 이 결과를 따로 메모이즈해 두면 페이지
 * 이동에는 슬라이스만 다시 하고, 50k 행 정렬을 매 페이지마다 반복하지 않는다.
 *
 * @param rows - 처리할 원본 행 목록.
 */
export function filterAndSortRows<T extends RowData>(
  rows: T[],
  columns: TableColumnDefs<T>,
  request: TableRequest,
  options: ClientQueryOptions<T> = {},
): T[] {
  const { filterStages } = request;
  if (filterStages !== undefined && !isValidFilterStages(filterStages)) {
    throw new FilterValueError("filterStages", "필터 단계의 형식이 올바르지 않습니다.");
  }
  const ctx: MatchContext = { now: options.now };
  const formula = applyFormulaColumns(rows, columns, request.virtualColumns, createQueryReader(columns));
  columns = formula.columns;
  let result = applyColumnFilters(formula.rows, columns, request, ctx);
  result = applyGlobalFilter(result, columns, request, options);
  const read = createQueryReader(columns, request.sorting);
  for (const stage of filterStages ?? []) {
    result = applyColumnFilters(result, columns, stage, ctx);
  }
  return applySorting(result, request, read);
}

/**
 * 클라이언트 모드의 전체 파이프라인 — 서버 QueryBuilder 와 같은 순서로 적용한다.
 * (기존 필터 → 명시한 단계 → 정렬 → 페이지)
 * 서버가 400 을 내는 필터 값이면 `FilterValueError`(`status` 400)를 던진다.
 *
 * @param rows - 처리할 원본 행 목록.
 */
export function runClientQuery<T extends RowData>(
  rows: T[],
  columns: TableColumnDefs<T>,
  request: TableRequest,
  options: ClientQueryOptions<T> = {},
): ClientQueryResult<T> {
  const filtered = filterAndSortRows(rows, columns, request, options);
  return {
    rows: applyPagination(filtered, request),
    total: filtered.length,
    filtered,
  };
}

export { DEFAULT_PAGE_SIZE };
