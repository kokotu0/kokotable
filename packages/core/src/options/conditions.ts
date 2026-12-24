import type { TableRequest } from "../contract";

/** 걸린 조건 가운데 행을 거르는 부분과 그 조건이 가리키는 식 열 — 쪽 · 정렬 · 묶기를 뺀 것 */
export type TableConditions = Pick<TableRequest, "columnFilters" | "columnFilterFns" | "globalFilter" | "globalfilterFns" | "filterStages" | "virtualColumns">
  & { globalFilterFields?: string[] };

/**
 * 표의 요청에서 행을 거르는 조건만 꺼낸다 — 피벗 · 집계 · 내보내기가 표와 같은 행을 보게 한다.
 * 쪽이 바뀌거나 정렬해도 값이 같아서 캐시 키로 써도 다시 세지 않는다.
 *
 * ```ts
 * const pivot = useQuery({ queryKey: ["pivot", conditions(table.request)], queryFn: … });
 * ```
 */
export function conditions(request: TableRequest): TableConditions {
  const { columnFilters, columnFilterFns, globalFilter, globalfilterFns, filterStages, virtualColumns } = request;
  const out: Record<string, unknown> = { columnFilters, columnFilterFns, globalFilter, globalfilterFns, filterStages };
  const fields = (request as { globalFilterFields?: unknown }).globalFilterFields;
  if (fields !== undefined) out.globalFilterFields = fields;
  if (virtualColumns && Object.keys(virtualColumns).length) out.virtualColumns = virtualColumns;
  return out as TableConditions;
}
