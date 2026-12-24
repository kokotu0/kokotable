import { useEffect, useMemo, useReducer } from "react";
import type { RowData } from "@tanstack/react-table";
import type { TableColumnDefs } from "../types/column";
import type { TableData, TableDataOptions, TableMode, RefetchReason } from "../types/data";
import { FilterValueError } from "../columnFilters/applyColumnFilters";
import { paginateRows } from "../pagination/paginateRows";
import { filterAndSortRows, type ClientQueryOptions } from "../client/runClientQuery";
import { subscribeRowEdits } from "../client/rowEdits";
import { paginateTopGroups } from "../grouping/groupRows";
import { createRowValueReader } from "../client/rowValue";

/** `useTableData` 의 옵션이다 — 요청·원본 행과 함께 클라이언트 모드 필터링에 쓸 컬럼·조회 상태·묶은 열을 받는다. */
export interface UseTableDataOptions<T extends RowData>
  extends TableDataOptions<T>, ClientQueryOptions<T> {
  /** 클라이언트 모드 필터링에 쓸 컬럼 정의 */
  columns: TableColumnDefs<T>;
  /** 원본 배열의 조회 상태 — `ClientTableStatus` 참고 */
  status?: ClientTableStatus;
  /**
   * 묶은 열(상위 → 하위). 비어 있지 않으면 서버처럼 **맨 위 그룹**으로 쪽을 나눈다 —
   * `rows` 는 이 쪽에 든 그룹들의 행 전부, `total` 은 맨 위 그룹 수, `meta.row_count` 는 거른 행 수.
   */
  grouping?: string[];
}

/**
 * 원본 배열을 밖에서(react-query 등) 받아 오는 화면의 조회 상태.
 *
 * 클라이언트 모드는 배열을 **이미 가진 것**으로 보므로 `isLoading` 이 늘 false 다. 그래서 원본을
 * 비동기로 받는 화면은 조회 중에도 "표시할 데이터가 없습니다" 가 먼저 뜨고, 스켈레톤·진행 막대·
 * `dimWhileLoading` 이 전부 죽는다. 이 자리에 넘기면 `TableData` 에 그대로 실려 콘텐츠 구역이 읽는다.
 *
 * 미지정이면 지금과 같다(전부 false, `refetch` 는 no-op).
 */
export interface ClientTableStatus {
  /** 조회가 진행 중인지 여부.
   * @default false
   */
  isLoading?: boolean;
  /** 첫 로드인가 — 참이면 스켈레톤, 거짓이면 기존 행을 둔 채 갱신으로 본다 */
  isInitialLoading?: boolean;
  /** 재조회 이유. 미지정이면 `"request"` — 원본을 받는 쪽이 무효화 재조회를 가릴 수 있으면 `"background"` 를 넘긴다 */
  refetchReason?: RefetchReason;
  /** 조회가 실패했는지 여부.
   * @default false
   */
  isError?: boolean;
  /** 실패 원인을 담은 오류. react-query 처럼 '없음'을 `null` 로 주어도 된다 — `status: useQuery(…)` 를 그대로 넘기는 길 */
  error?: Error | null;
  /** 현재 조건으로 데이터를 다시 조회한다.
   * @default 없음 (아무 작업도 하지 않음)
   */
  refetch?: () => void;
}

/** `mode` 가 없으면 `queryFn` 유무로 서버·클라이언트 모드를 판정한다. */
export function resolveMode<T extends RowData>(options: TableDataOptions<T>): TableMode {
  if (options.mode) return options.mode;
  return options.queryFn ? "server" : "client";
}

const noop = () => {};
const EMPTY_ROWS: never[] = [];

/** 확정 콜백 없는 편집은 행을 제자리에서 고친다 — 그 행이 이 원본에 있으면 늘어나는 수. 바뀌면 다시 계산한다 */
export function useRowEdits(data: readonly unknown[] | undefined): number {
  const [revision, bump] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    if (!data) return;
    return subscribeRowEdits((row) => {
      if (data.includes(row)) bump();
    });
  }, [data]);
  return revision;
}

/**
 * 2층 — 데이터. **테이블 인스턴스를 만들지 않는다.**
 *
 * 클라이언트 모드만 맡는다. 서버 모드는 요청 캐싱 · 취소가 필요해 `useServerTableData`(표의 요청 관리자)가 맡는다.
 *
 * 파이프라인은 두 단계로 메모이즈한다. `request` 는 페이지만 넘겨도 새 객체가 되므로
 * 통째로 의존하면 페이지 이동마다 필터·정렬(50k 행이면 수십 ms)을 다시 돌린다.
 * 필터·전역검색·정렬에 관여하는 필드만 1단계의 의존성으로 두고, 2단계는 슬라이스만 한다.
 * (`useTableSearch` 는 페이지 이동 시 `columnFilters`/`sorting` 의 참조를 유지한다.)
 *
 * `now` 는 `inPeriod` 의 기준 시각이다. 서버는 서버 시각(KST)으로 계산하므로
 * 브라우저 시간대가 다르면 경계가 어긋날 수 있다 — 맞춰야 하면 주입한다.
 */
export function useTableData<T extends RowData>(
  options: UseTableDataOptions<T>,
): TableData<T> {
  const { columns, request, data, now, globalFilterFields, status, grouping } = options;
  const topGroupKey = grouping?.[0];
  const mode = resolveMode(options);

  const { columnFilters, columnFilterFns, filterStages, globalFilter, sorting, pagination, groupingTransforms, virtualColumns } = request;

  const editRevision = useRowEdits(data);

  // 훅 호출은 조건 없이 — 모드 판정보다 먼저 실행돼야 순서가 흔들리지 않는다
  // 서버가 400 을 낼 필터 값(텍스트 논리식 문법 위반)은 던지지 않고 오류 상태로 싣는다 — 서버 모드의 400 과 같은 화면
  const { filtered, filterError } = useMemo(
    (): { filtered: T[]; filterError?: FilterValueError } => {
      const source = data ?? (EMPTY_ROWS as T[]);
      let result: T[];
      try {
        result = filterAndSortRows(
          source,
          columns,
          { columnFilters, columnFilterFns, filterStages, globalFilter, sorting, virtualColumns },
          { now, globalFilterFields },
        );
      } catch (error) {
        if (error instanceof FilterValueError) return { filtered: EMPTY_ROWS as T[], filterError: error };
        throw error;
      }
      // 거르기·정렬이 없으면 원본 참조가 그대로 나와 TanStack 이 행 모델(칸 값 캐시)을 다시 만들지 않는다
      return { filtered: editRevision > 0 && result === source ? result.slice() : result };
    },
    [data, columns, columnFilters, columnFilterFns, filterStages, globalFilter, sorting, virtualColumns, now, globalFilterFields, editRevision],
  );

  const page = useMemo(
    () => (topGroupKey !== undefined
      ? paginateTopGroups(filtered, topGroupKey, {
        sorting, pagination, read: createRowValueReader(columns), transforms: groupingTransforms,
      })
      : { rows: paginateRows(filtered, pagination), groupCount: undefined }),
    [filtered, pagination, sorting, topGroupKey, columns, groupingTransforms],
  );
  const rows = page.rows;
  const total = page.groupCount ?? filtered.length;

  // 상태 객체는 호출부에서 인라인으로 오기 쉬우므로 **필드별로** 의존한다 — 통째로 의존하면 렌더마다 새 값이다
  const { isLoading, isInitialLoading, refetchReason, isError, refetch } = status ?? {};
  const error = status?.error ?? undefined;
  const isRefetching = !!isLoading && !isInitialLoading;
  const value = useMemo(
    (): TableData<T> => ({
      rows,
      total,
      meta: page.groupCount !== undefined
        ? { total_count: total, row_count: filtered.length }
        : { total_count: total },
      groups: null,
      isLoading: isLoading ?? false,
      isInitialLoading: isInitialLoading ?? false,
      isRefetching,
      refetchReason: isRefetching ? (refetchReason ?? "request") : undefined,
      // 원본 조회 실패가 먼저다 — 그때는 거른 결과보다 원본이 문제다
      isError: (isError ?? false) || filterError !== undefined,
      error: isError ? error : (filterError ?? error),
      refetch: refetch ?? noop,
      mode: "client",
    }),
    [rows, total, page.groupCount, filtered.length, isLoading, isInitialLoading, isRefetching, refetchReason, isError, error, filterError, refetch],
  );

  if (mode === "server") {
    throw new Error(
      "[koko-table] useTableData 는 클라이언트 모드만 계산합니다 — " +
        'useServerTableData 를 쓰거나 mode: "client" 로 두세요.',
    );
  }

  return value;
}
