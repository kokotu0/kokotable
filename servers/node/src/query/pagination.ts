import { sql, type RawBuilder, type SqlBool } from "kysely";
import { PAGE_SIZE_ALL, type TableRequest } from "../request.js";
import { materializeRows, rowSelections, toNumberValue, type TableResponse, envelope } from "../serialize.js";
import type { Scope } from "./scope.js";
import { orderings } from "./sorting.js";

export async function count(scope: Scope, extra: readonly RawBuilder<SqlBool>[] = []): Promise<number> {
  const row = await scope.base(extra).select(sql`COUNT(*)`.as("n")).executeTakeFirst();
  return toNumberValue((row as { n?: unknown } | undefined)?.n) ?? 0;
}

export async function rowPage(scope: Scope, request: TableRequest): Promise<TableResponse> {
  const order = orderings(scope, request.sorting);
  scope.rejectInvalid();
  const total = await count(scope);
  const selections = rowSelections(scope);
  let query = scope.base().select(selections);
  for (const item of order) query = query.orderBy(item);
  const { pageIndex, pageSize } = request.pagination;
  // '전체'(PAGE_SIZE_ALL 이상)는 쪽을 자르지 않는다. pageSize 0 은 0건이다
  if (pageSize < PAGE_SIZE_ALL) query = query.limit(pageSize).offset(pageIndex * pageSize);
  const rows = (await query.execute()) as Record<string, unknown>[];
  return envelope(await materializeRows(scope, rows, selections.types, undefined, selections.rowKeys), total, null);
}
