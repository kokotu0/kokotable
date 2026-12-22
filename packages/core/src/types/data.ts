import type { RowData } from "@tanstack/react-table";
import type { SelectionSource } from "../columnFilters/filter";
import type { GroupsResult, TableRequest, TableResponse, TableResponseMeta } from "../contract";

/**
 * `"server"` — 요청을 그대로 서버에 보낸다 (필터/정렬/페이지 전부 서버 계산).
 * `"client"` — 메모리 배열에 같은 요청을 적용한다.
 * 미지정이면 `queryFn` 유무로 판단한다.
 */
export type TableMode = "client" | "server";

/**
 * 서버 조회 함수 — 요청 본문과 취소 신호를 받아 응답을 돌려준다.
 *
 * `useServerTableData` / `useServerGrouping` 과 테이블 정의
 * (`TableDefinition.server.queryFn`) 가 같은 타입을 쓴다. 두 번째 인자를 무시하는
 * `(request) => Promise<TableResponse<T>>` 도 그대로 대입된다.
 */
export type TableQueryFn<T> = (
  request: TableRequest,
  context: { signal: AbortSignal },
) => Promise<TableResponse<T>>;

/** 2층 데이터 훅의 기본 옵션 — 요청과, 서버 모드의 `queryFn` · `queryKey` 또는 클라이언트 모드의 원본 배열 `data` 를 받는다. */
export interface TableDataOptions<T extends RowData> {
  /** 데이터 조회에 사용할 요청. */
  request: TableRequest;
  /** 서버 모드 */
  queryFn?: TableQueryFn<T>;
  /** 서버 어댑터의 조회 캐시 키. 코어 useTableData는 이 값을 읽지 않는다. */
  queryKey?: readonly unknown[];
  /** 클라이언트 모드 원본 배열 */
  data?: T[];
  /** 클라이언트·서버 데이터 처리 모드. */
  mode?: TableMode;
  /** 서버 어댑터의 자동 조회 여부. 코어 클라이언트 계산에는 적용되지 않는다. */
  enabled?: boolean;
  /** 서버 어댑터의 캐시 신선도(ms). 코어 useTableData는 이 값을 읽지 않는다. */
  staleTime?: number;
}

/**
 * 2층 — 데이터. **테이블 인스턴스가 없어도 동작한다.**
 * 카드/차트 화면은 여기까지만 쓰고 3층을 만들지 않는다.
 */
/** 재조회 이유 — `TableData.refetchReason` · `ContentStatus.refetchReason` */
export type RefetchReason = "request" | "background";

/**
 * 2층 데이터 — 지금 요청의 행 · 전체 건수 · 응답 meta · 그룹 노드와 조회 상태(불러오는 중 · 오류 · 재조회 이유), `refetch` 를 담는다.
 * 테이블 인스턴스 없이도 쓸 수 있다.
 */
export interface TableData<T extends RowData> {
  /** 지금 쪽에 그릴 행 — 클라이언트 모드는 필터 · 정렬 · 쪽 나누기를 거친 행, 서버 모드는 응답의 `data` */
  rows: T[];
  /** 서버 총 건수. 클라이언트 모드면 필터 적용 후 길이 */
  total: number;
  /** 서버 응답의 `meta`(`total_count` 등). 클라이언트 모드면 null */
  meta?: TableResponseMeta | null;
  /** 서버 그룹 조회 응답의 `groups` (백엔드 `GroupsResult`). 클라이언트 모드면 null */
  groups?: GroupsResult | null;

  /** 조회 중인가 — 첫 조회와 재조회 모두. 클라이언트 모드는 원본 상태(`status`)를 주지 않으면 늘 false */
  isLoading: boolean;
  /** 첫 로드 여부 — 이후 refetch 는 기존 행을 유지한 채 갱신된다 */
  isInitialLoading: boolean;
  /** 이미 행이 있는 상태의 재조회인가 (`isLoading && !isInitialLoading`) */
  isRefetching: boolean;
  /**
   * 재조회 이유 — 재조회 중이 아니면 undefined.
   * `"request"` 조회 조건(요청 키)이 바뀌어 새 결과를 기다린다 · `"background"` 같은 조건의 무효화·백그라운드 재조회.
   * 서버 모드는 마지막으로 **정착한**(fetch 끝난) 요청 키와 지금 요청 키를 비교해 가른다. 클라이언트 모드는 늘 `"request"` 다.
   * 콘텐츠 구역의 `dimWhileLoading: "request"` 가 이걸 본다.
   */
  refetchReason?: RefetchReason;
  /** 마지막 조회가 실패했는가 — 실패는 렌더 중 throw 하지 않고 여기와 `error` 에 싣는다 */
  isError: boolean;
  /** 마지막 조회의 오류. 실패가 아니면 undefined */
  error?: Error;
  /**
   * 같은 조건으로 다시 조회한다 — 오류 UI 의 '다시 시도' 가 부른다. 클라이언트 모드에서 원본 상태를 주지 않으면 아무것도 하지 않는다.
   *
   * 조회 실패를 렌더 중 throw 하지 않는 이유: 상위 ErrorBoundary 가 테이블 트리를 파괴하면 리마운트가 캐시의 error 를
   * 다시 읽어 즉시 재-throw 하므로 경계 리셋으로 복구가 안 된다. 에러는 `isError` · `error` 에 실어 보내고
   * 레이아웃이 제자리에서 재시도 UI 를 그린다.
   */
  refetch: () => void;
  /** 어느 모드의 자료인가 — `"client"` 또는 `"server"` */
  readonly mode: TableMode;
}

/**
 * 칸 오류 — 행 id → 열 id → `{ message, type }`.
 * 키가 행 id(TanStack `row.id`)라 정렬하거나 쪽을 넘겨도 오류가 그 행에 붙는다.
 */
export type FieldErrors =
  | { [rowId: string]: Record<string, { message?: string; type?: string }> | undefined }
  | undefined;

export type { SelectionSource };
