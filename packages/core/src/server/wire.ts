import type { TableRequest, TableResponse } from "../contract";
import type { GetRowsResult, GroupRow } from "../options/types";
import { defaultPagination } from "../defaults";
import { aggregations as defaultAggregations, isServerAggregation, type AggregationDef } from "../grouping/aggregate";
import type { Registry } from "../registry";

/** `toWireRequest` 의 옵션 — 서버로 보낼 본문을 만들 때 서버 집계를 가려낼 레지스트리. */
export interface WireRequestOptions {
  /**
   * 집계 레지스트리 — Provider 로 등록한 서버 집계(`server: true`)도 알아보게 넘긴다.
   * 미지정 시 전역 `aggregations`.
   */
  aggregations?: Registry<AggregationDef>;
  /** 요청에 쪽이 없을 때의 쪽 크기 — 앱 기본값(`<KokoProvider defaults={{ pageSize }}>`)을 풀어 넘긴다. 기본 내장값 */
  pageSize?: number;
}

/**
 * 서버가 계산하지 않는 집계 함수(중간값·표준편차·점유율·최빈값 등)를 뺀 명세.
 * 서버는 모르는 함수를 경고만 남기고 건너뛰므로, 요청을 서버가 실제로 받는 것과 같게 둔다.
 * 빠진 것이 없으면 같은 객체를 돌려준다.
 */
function serverAggregation(
  aggregation: TableRequest["aggregation"], registry: Registry<AggregationDef>,
): TableRequest["aggregation"] {
  if (!aggregation) return aggregation;
  let changed = false;
  const result: Record<string, string[]> = {};
  for (const [column, functions] of Object.entries(aggregation)) {
    const kept = (functions ?? []).filter((fn) => isServerAggregation(fn, registry));
    if (kept.length !== (functions ?? []).length) changed = true;
    if (kept.length > 0) result[column] = kept;
  }
  if (!changed) return aggregation;
  return Object.keys(result).length > 0 ? result : undefined;
}

/**
 * 서버에 실제로 보내는 본문 — 백엔드 `servers/python/src/kokotable_server/request.py` 의 `TableRequest` 모양으로 맞춘다.
 *
 * 다음 규칙으로 요청을 만든다:
 * - `grouping` 이 있으면 최상위에 `groupExpansion: { path: [], offset: pageIndex*pageSize, limit: pageSize }`
 *   를 싣는다 (`pageSize` = 페이지당 최상위 그룹 수). 서버는 이 값으로 최상위 그룹 노드
 *   (`groups.nodes`)를 돌려준다. 하위 확장(`useServerGrouping`)은 이미 `groupExpansion` 을
 *   들고 오므로 그대로 둔다.
 * - `aggregation` 에서 서버가 계산하지 않는 함수를 뺀다(묶지 않은 요청도 같다).
 *
 * 바꿀 것이 없으면 요청 객체를 **그대로**(참조 동일) 돌려준다 — 요청 키를 매 렌더 다시 만들지 않게 하려는 것이다.
 */
export function toWireRequest(request: TableRequest, options: WireRequestOptions = {}): TableRequest {
  const aggregation = serverAggregation(request.aggregation, options.aggregations ?? defaultAggregations);
  let wire = request;
  if (aggregation !== request.aggregation) {
    wire = { ...request };
    if (aggregation) wire.aggregation = aggregation;
    else delete wire.aggregation;
  }

  const grouping = wire.grouping ?? [];
  if (grouping.length === 0) return wire;
  if (wire.groupExpansion) return wire;

  const fallback = defaultPagination();
  const { pageIndex, pageSize } = wire.pagination ?? { ...fallback, pageSize: options.pageSize ?? fallback.pageSize };
  return {
    ...wire,
    groupExpansion: { path: [], offset: pageIndex * pageSize, limit: pageSize },
  };
}

/** 서버가 전체 건수를 주지 않아 받은 수로 채운 `meta` — 무한 스크롤은 이때 받은 쪽이 가득 찼는지로 끝을 안다 */
const unknownTotals = new WeakSet<object>();

/** 응답이 전체 건수를 말하지 않았는가 — `total_count` 가 없거나, 받은 수로 채운 값이다 */
export function hasUnknownTotal(meta: { total_count?: number | null } | null | undefined): boolean {
  return meta?.total_count == null || unknownTotals.has(meta);
}

/** 서버가 본문에 적은 오류가 있나 — 빈 글자 · 빈 목록 · 빈 객체는 오류가 없다는 뜻이다 */
function saysError(body: { error?: unknown; errors?: unknown }): boolean {
  return [body.error, body.errors].some((value) =>
    (value && typeof value === "object" ? Object.keys(value).length > 0 : !!value));
}

const areRecords = (list: unknown[]) => list.every((item) => !!item && typeof item === "object");

/** 계약 응답의 묶음 칸인가 — 없거나, 노드 목록이다. Go 처럼 빈 목록을 `null` 로 적는 서버가 있다 */
function isGroupsPart(groups: unknown): boolean {
  if (groups == null) return true;
  const { nodes } = groups as { nodes?: unknown };
  return nodes === null || (Array.isArray(nodes) && areRecords(nodes));
}

/**
 * `getRows` 결과의 짧은 꼴을 계약 응답 꼴로 — 아래층(행 · 묶음 펼치기 · 내보내기)은 계약 꼴만 읽는다.
 * - `{ rows, total? }` → `{ data, meta: { total_count } }` (`total` 이 없으면 받은 수)
 * - `{ groups, total? }` → `{ data: [], meta: { total_count }, groups: { nodes } }`
 * - 계약 응답(`data` 배열이나 `groups.nodes`)은 그대로
 * - 건수가 0 이면 목록이 `null` 이거나 없어도 빈 결과다 — 빈 목록을 그렇게 적는 서버가 있다
 * - 그 밖은 throw — 그대로 두면 다른 이름의 목록이나 오류 본문이 "자료 없음" 으로 보인다
 */
export function toTableResponse<T>(result: GetRowsResult<T>): TableResponse<T> {
  const given = (result ?? {}) as {
    rows?: T[] | null; groups?: unknown; total?: number; data?: unknown; meta?: TableResponse<T>["meta"]; error?: unknown; errors?: unknown;
  };
  if (Array.isArray(given.rows)) {
    const meta = { total_count: given.total ?? given.rows.length };
    if (given.total == null) unknownTotals.add(meta);
    return { data: given.rows, meta };
  }
  if (Array.isArray(given.groups) && areRecords(given.groups)) {
    const groups = given.groups as GroupRow[];
    return {
      data: [],
      meta: { total_count: given.total ?? groups.length },
      groups: {
        nodes: groups.map((group) => ({
          group_key: group.key, group_value: group.value, count: group.count, aggregates: group.aggregates ?? {},
        })),
      },
    };
  }
  const nodes = (given.groups as TableResponse<T>["groups"])?.nodes;
  if ((Array.isArray(given.data) || (given.data == null && Array.isArray(nodes))) && isGroupsPart(given.groups)) {
    return result as TableResponse<T>;
  }
  if (given.rows == null && given.data == null && given.groups == null && !saysError(given)) {
    if (given.meta?.total_count === 0) return result as TableResponse<T>;
    if (given.total === 0) return { data: [], meta: { total_count: 0 }, ...(given.groups === null && { groups: { nodes: [] } }) };
  }
  throw new TypeError(
    "[kokotable] getRows 의 결과를 읽을 수 없습니다 — { rows, total } · { groups, total } · { data, meta } 가운데 하나를 돌려주고, " +
      "서버가 실패를 알리면 오류를 던지세요.",
  );
}
