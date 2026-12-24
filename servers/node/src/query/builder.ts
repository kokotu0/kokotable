import type { Kysely } from "kysely";
import { badRequest } from "../errors.js";
import { enforceLimits } from "../limits.js";
import { assertContract, normalizeRequest, type TableRequest } from "../request.js";
import type { TableResponse } from "../serialize.js";
import type { KokoTableOptions } from "../table.js";
import { applyColumnFilters } from "./filters/column.js";
import { applyGlobalFilter } from "./filters/global_search.js";
import { AGGREGATION_SKIPPED } from "./grouping/aggregate.js";
import { groupLabels, groupedPage } from "./grouping/group.js";
import { rowPage } from "./pagination.js";
import { Scope, type RunOptions } from "./scope.js";

/** 요청 검사 · 기본값 · 상한 · 가상 열 · 집계 키 허용 · 전역 검색 · 열 필터 — 표와 피벗이 같이 쓰는 앞부분. */
export function prepareScope(db: Kysely<any>, table: KokoTableOptions, request: TableRequest, options: RunOptions): Scope {
  enforceLimits(request, options.limits);
  const scope = new Scope(db, table, options);
  scope.registerVirtuals(request.virtualColumns);
  // 집계 키도 클라이언트 경로다 — 숨긴 열을 집계로 읽는 통로를 닫는다
  for (const key of Object.keys(request.aggregation ?? {})) {
    if (AGGREGATION_SKIPPED.has(key)) continue;
    scope.authorize(key, "aggregation");
    // 빼고 답하면 합계가 없는 까닭을 알 수 없다 — 관계를 지나는 집계는 아직 하지 않는다
    if (key.includes(".") || Object.hasOwn(table.relations, key)) throw badRequest(`집계할 수 없는 열 — '${key}'`);
  }
  applyGlobalFilter(scope, request.globalFilter, request.globalfilterFns, request.globalFilterFields);
  applyColumnFilters(scope, request.columnFilters, request.columnFilterFns);
  for (const stage of request.filterStages ?? []) {
    applyColumnFilters(scope, stage.columnFilters, stage.columnFilterFns ?? {});
  }
  return scope;
}

/**
 * 표 요청 하나를 실행한다 — 계약 검사 → 전역 검색 → 열 필터 → 단계별 필터 → 정렬 → 쪽 · 묶기 → `TableResponse`.
 * 잘못된 요청은 `TableQueryError`(status 400, detail 문구)를 던진다. 웹 틀을 모른다 — 라우터가 본문을 넘기고 결과를 JSON 으로 낸다.
 *
 * ```ts
 * app.post("/orders/query", async (req, res) => res.json(await runTableRequest(db, orders, req.body)));
 * ```
 */
export async function runTableRequest(db: Kysely<any>, table: KokoTableOptions, body: unknown, options: RunOptions = {}): Promise<TableResponse> {
  // 본문이 없거나 JSON 이 아니면(웹 틀이 undefined 로 넘긴다) 기본 요청으로 바꾸지 않는다 — 조용히 전량을 내는 사고
  if (body === undefined || body === null) throw badRequest("요청 본문은 JSON 이어야 한다");
  assertContract(body, "request");
  const request = normalizeRequest(body);
  // 모르는 척하면 그룹 하나를 물은 자리에 모든 행이 나간다
  if (!request.grouping.length && request.groupExpansion?.path.length) throw badRequest("groupExpansion.path: 묶지 않은 요청에는 펼칠 그룹이 없다");
  const scope = prepareScope(db, table, request, options);

  const labels = groupLabels(scope, request.grouping, request.groupingTransforms);
  const response = await (labels.length ? groupedPage(scope, request, labels) : rowPage(scope, request));
  if (scope.globalFilterFields) response.meta.globalFilterFields = scope.globalFilterFields;
  return response;
}
