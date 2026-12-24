import type { RowData } from "@tanstack/react-table";
import { type TableColumnDefs, type TableRequest, type TableResponse } from "kokotable";
import { DEFAULT_PAGINATION } from "../packages/core/src/defaults";
import { type AggregationSpec, type GroupExpansionRequest } from "kokotable/engine";
import { aggregateRows, defaultGlobalFilterFields, getValue, groupRows, normalizeSearchText, runClientQuery } from "kokotable/engine";
import { makeColumns, makeRows, type SalesRow } from "./data";

const ALL = makeRows(400);
const COLUMNS: TableColumnDefs<SalesRow> = makeColumns();

/** 네트워크가 있는 것처럼 지연 — 로딩 상태를 눈으로 보려고 */
const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const AGGREGATION: AggregationSpec = { amount: ["sum", "avg"], quantity: ["sum"] };

export type FakeQueryFn<T> = (
  request: TableRequest,
  context: { signal: AbortSignal },
) => Promise<TableResponse<T>>;

export interface FakeServerOptions {
  /** 요청에 `aggregation` 이 없을 때 쓰는 집계. 요청에 있으면 **요청이 우선**한다 */
  defaultAggregation?: AggregationSpec;
  globalFilterFields?: string[];
  /** 응답 지연(ms) */
  latency?: number;
}

/**
 * 가짜 서버 — 데이터·컬럼을 받아 `queryFn` 을 만든다.
 *
 * 요청 해석을 **클라이언트 엔진으로 그대로 처리**한다. 두 모드의 의미가 같다는
 * 전제를 스토리에서도 지키기 위해서다 — 서버만 다르게 해석하면 스토리가
 * 실제 동작을 대변하지 못한다.
 *
 * 그룹 규칙은 백엔드 `GroupMixin`(`core/group/group.py`) 그대로다:
 * - `grouping` 이 있으면 `groupExpansion` 을 쓰고, 없으면
 *   `{ path: [], offset: pageIndex*pageSize, limit: pageSize }` 로 동작한다.
 * - `path` 깊이 < `grouping` 깊이 → 다음 레벨 `groups.nodes`(offset/limit 페이지),
 *   `meta.total_count` = 그 레벨의 전체 그룹 수.
 * - `path` 깊이 = `grouping` 깊이 → 말단 행 `data`(offset/limit 페이지),
 *   `meta.total_count` = 그 경로의 전체 행 수.
 *
 * 실제 백엔드처럼 요청의 `aggregation` 을 존중한다. 노드의 `aggregates` 는 요청에
 * 실린 함수만 계산해 준다 (없으면 `defaultAggregation`).
 */
export function createFakeServer<T extends RowData>(
  rows: T[],
  columns: TableColumnDefs<T>,
  options: FakeServerOptions = {},
): FakeQueryFn<T> {
  const { defaultAggregation, globalFilterFields, latency = 350 } = options;

  const aggregationOf = (request: TableRequest): AggregationSpec | undefined => {
    const requested = request.aggregation as AggregationSpec | undefined;
    if (requested && Object.keys(requested).length > 0) return requested;
    return defaultAggregation;
  };

  // 서버가 허용한 전역 검색 열 — 요청의 `globalFilterFields` 는 이것과 겹치는 것만 본다(실제 백엔드와 같은 규칙)
  const allowedSearch = globalFilterFields ?? defaultGlobalFilterFields(columns);

  return async (request) => {
    await delay(latency);
    const requested = request.globalFilterFields;
    const searchFields = requested ? allowedSearch.filter((field) => requested.includes(field)) : allowedSearch;
    const response = answer(request, searchFields);
    // 실제 백엔드처럼 본 열을 돌려준다 — 프론트가 보낸 목록과 견준다
    if (requested && normalizeSearchText(request.globalFilter ?? "")) response.meta = { ...response.meta, globalFilterFields: searchFields };
    return response;
  };

  function answer(request: TableRequest, searchFields: string[]): TableResponse<T> {

    const grouping = request.grouping ?? [];
    const aggregation = aggregationOf(request);

    // ── 그룹 조회 (백엔드 apply_grouping 과 같은 기본값) ──
    if (grouping.length > 0) {
      const expansion: GroupExpansionRequest = request.groupExpansion ?? defaultExpansion(request);
      const { path, offset, limit } = expansion;
      const { filtered } = runClientQuery(rows, columns, { ...request, pagination: undefined }, { globalFilterFields: searchFields });

      // 노드를 만드는 `groupRows` 와 같이 빈 값(null · 없음 · 빈 글자)은 하나로, 글자 "null" 은 따로 본다
      const textOf = (value: unknown) => (value === null || value === undefined || value === "" ? null : String(value));
      const matched = filtered.filter((row) =>
        path.every((step) => textOf(getValue(row, step.key)) === textOf(step.value)),
      );

      const nextKey = grouping[path.length];
      if (nextKey) {
        // depth < grouping 깊이 → 다음 레벨 노드 (GROUP BY + 집계)
        const tree = groupRows(matched, { grouping: [nextKey], columns, aggregation });
        const page = tree.slice(offset, offset + limit);
        return {
          data: [],
          meta: { total_count: tree.length },
          groups: {
            nodes: page.map((node) => ({
              group_key: node.groupKey,
              group_value: node.groupValue,
              count: node.count,
              aggregates: (node.aggregates ?? {}) as Record<string, Record<string, unknown>>,
            })),
          },
        };
      }

      // depth = grouping 깊이 → 말단 행을 페이지 단위로 (정렬은 filtered 가 이미 반영했다)
      return {
        data: matched.slice(offset, offset + limit),
        meta: { total_count: matched.length },
        groups: null,
      };
    }

    // ── 평범한 목록 조회 ──
    const result = runClientQuery(rows, columns, request, { globalFilterFields: searchFields });
    return {
      data: result.rows,
      meta: { total_count: result.total },
      groups: null,
    };
  }
}

/** 백엔드 기본값 — `groupExpansion` 이 없을 때 `pagination` 으로 최상위 페이지를 만든다 */
function defaultExpansion(request: TableRequest): GroupExpansionRequest {
  const { pageIndex, pageSize } = request.pagination ?? DEFAULT_PAGINATION;
  return { path: [], offset: pageIndex * pageSize, limit: pageSize };
}

/** 기본 가짜 서버 — 판매 주문 400건 */
export const fakeQueryFn: FakeQueryFn<SalesRow> = createFakeServer(ALL, COLUMNS, {
  defaultAggregation: AGGREGATION,
});

/** 실패 상황을 보여 주는 서버 */
export async function failingQueryFn(): Promise<TableResponse<SalesRow>> {
  await delay(400);
  throw new Error("서버가 응답하지 않습니다 (스토리용 가짜 오류)");
}

export interface RequestLogEntry {
  /** 몇 번째 요청 */
  seq: number;
  /**
   * 요청 종류 — 화면에서 한눈에 구분하려고 미리 분류한다.
   * `groupNodes` = 최상위 그룹 노드 페이지(`groupExpansion.path: []`),
   * `groupExpansion` = 특정 경로의 하위 확장(`path` 가 비어 있지 않음)
   */
  kind: "list" | "groupNodes" | "groupExpansion";
  request: TableRequest;
  at: number;
}

/** 요청 종류 분류 — 백엔드가 보는 기준(`grouping` + `groupExpansion.path` 깊이)과 같다 */
export function classifyRequest(request: TableRequest): RequestLogEntry["kind"] {
  const grouping = request.grouping ?? [];
  if (grouping.length === 0) return "list";
  const depth = request.groupExpansion?.path.length ?? 0;
  return depth > 0 ? "groupExpansion" : "groupNodes";
}

/**
 * 요청을 기록하는 래퍼 — 어떤 요청이 언제 나가는지 스토리 옆에 보여 준다.
 * (최상위 노드가 먼저 오고, 펼칠 때 경로가 있는 `groupExpansion` 이 나가는 순서를 눈으로 확인)
 */
export function withRequestLog<T, C extends { signal: AbortSignal }>(
  queryFn: (request: TableRequest, context: C) => Promise<TableResponse<T>>,
  onRequest: (entry: RequestLogEntry) => void,
): (request: TableRequest, context: C) => Promise<TableResponse<T>> {
  let seq = 0;
  return (request, context) => {
    seq += 1;
    onRequest({ seq, kind: classifyRequest(request), request, at: Date.now() });
    return queryFn(request, context);
  };
}

/** 집계 헬퍼 재수출 — 스토리에서 소계를 직접 계산할 때 */
export { aggregateRows };
