import { Ajv2020, type ErrorObject, type ValidateFunction } from "ajv/dist/2020.js";
import tableRequestSchema from "../../../contract/table-request.schema.json" with { type: "json" };
import { badRequest } from "./errors.js";

/** 프론트가 보내는 표 요청 — `contract/table-request.schema.json` 의 모양에 기본값을 채운 것. */
export interface TableRequest {
  columnFilters: { id: string; value: unknown }[];
  columnFilterFns: Record<string, string>;
  filterStages?: {
    columnFilters: TableRequest["columnFilters"];
    columnFilterFns?: TableRequest["columnFilterFns"];
  }[];
  globalFilter: string;
  globalfilterFns: string;
  /** 전역 검색 대상 열 — 프론트가 검색어가 있을 때만 싣는다. 표의 `globalSearch` 와 겹치는 것만 본다. 없으면 `globalSearch` 전부. */
  globalFilterFields?: string[];
  virtualColumns: Record<string, { expr: string; type: "number" | "string" | "boolean" }>;
  pagination: { pageIndex: number; pageSize: number };
  sorting: { id: string; desc: boolean; key?: string | null }[];
  grouping: string[];
  groupExpansion: { path: { key: string; value: unknown }[]; offset: number; limit: number } | null;
  aggregation: Record<string, string[]> | null;
  /** 묶는 단위 — 키는 grouping 에 있는 열(query/grouping/group.ts). */
  groupingTransforms: Record<string, GroupingTransform> | null;
}

/** 그룹 묶는 단위 — 날짜는 날짜 · 연월 · 연분기 · 연도, 시각은 시 · 분 · 초, 숫자는 단위 구간 · 직접 정한 구간(`range:N`). 계약 스키마가 이름을 거른다. */
export type GroupingTransform =
  | "date"
  | "year_month"
  | "year_quarter"
  | "year"
  | "hour"
  | "minute"
  | "second"
  | "range_10k"
  | "range_100k"
  | "range_1m"
  | "range_10m"
  | "range_100m"
  | `range:${number}`;

/** 피벗의 소스 요청 — 어떤 행을 볼 것인가(필터 · 전역 검색 · 가상 열). 쪽 · 정렬 · 묶기는 피벗이 쓰지 않는다. */
export type SourceRequest = Pick<TableRequest, "columnFilters" | "columnFilterFns" | "filterStages" | "globalFilter" | "globalfilterFns" | "globalFilterFields" | "virtualColumns">;

/** '전체' 쪽 크기 — 이 값 이상이면 LIMIT 을 걸지 않는다(프론트 `PAGE_SIZE_ALL`). */
export const PAGE_SIZE_ALL = 999_999;

let validateTable: ValidateFunction | undefined;

function compileSchema(): ValidateFunction {
  // 계약 스키마는 draft 2020-12 다. 모르는 키(additionalProperties: false)까지 계약대로 거른다
  const ajv = new Ajv2020({ strict: false, allErrors: false });
  return ajv.compile(tableRequestSchema);
}

export function describeAjvError(error: ErrorObject | undefined): string {
  if (!error) return "알 수 없는 오류";
  const where = error.instancePath || "/";
  if (/^\/sorting\/\d+\/key$/.test(where)) return `${where} must be string or null`;
  if (/^\/sorting\/\d+$/.test(where) && error.keyword === "required") return `${where}/id must be string`;
  const extra = error.keyword === "additionalProperties" ? ` ('${String((error.params as { additionalProperty?: string }).additionalProperty)}')` : "";
  return `${where} ${error.message ?? error.keyword}${extra}`;
}

/** 계약 스키마로 본문을 검사한다 — 어긋나면 400. */
export function assertContract(body: unknown, origin: string): void {
  validateTable ??= compileSchema();
  if (!validateTable(body)) {
    const path = validateTable.errors?.[0]?.instancePath ?? "";
    if (/^\/(?:filterStages\/\d+\/)?(?:columnFilterFns|globalfilterFns)(?:\/|$)/.test(path)) {
      throw badRequest("지원하지 않는 필터 연산자입니다");
    }
    throw badRequest(`${origin}: 계약(table-request.schema.json)에 맞지 않는다 — ${describeAjvError(validateTable.errors?.[0])}`);
  }
}

/** 계약 검사를 지난 본문에 기본값을 채운다(Python `TableRequest` 의 기본값과 같다). */
export function normalizeRequest(body: unknown): TableRequest {
  const raw = (body ?? {}) as Record<string, any>;
  const pagination = raw.pagination ?? {};
  const expansion = raw.groupExpansion;
  return {
    columnFilters: (raw.columnFilters ?? []).map((f: { id: string; value: unknown }) => ({ id: f.id, value: f.value })),
    columnFilterFns: { ...(raw.columnFilterFns ?? {}) },
    ...(raw.filterStages !== undefined && { filterStages: raw.filterStages }),
    globalFilter: raw.globalFilter ?? "",
    globalfilterFns: raw.globalfilterFns ?? "contains",
    ...(Array.isArray(raw.globalFilterFields) && { globalFilterFields: [...raw.globalFilterFields] }),
    virtualColumns: Object.fromEntries(
      Object.entries((raw.virtualColumns ?? {}) as Record<string, { expr: string; type?: string }>).map(([alias, def]) => [
        alias,
        { expr: def.expr, type: (def.type ?? "number") as "number" | "string" | "boolean" },
      ]),
    ),
    pagination: { pageIndex: pagination.pageIndex ?? 0, pageSize: pagination.pageSize ?? 10 },
    sorting: (raw.sorting ?? []).map((s: { id: string; desc?: boolean; key?: string | null }) => ({ id: s.id, desc: s.desc ?? false, key: s.key ?? null })),
    grouping: [...(raw.grouping ?? [])],
    groupExpansion: expansion
      ? { path: (expansion.path ?? []).map((p: { key: string; value: unknown }) => ({ key: p.key, value: p.value })), offset: expansion.offset ?? 0, limit: expansion.limit ?? 250 }
      : null,
    aggregation: raw.aggregation ?? null,
    groupingTransforms: raw.groupingTransforms ?? null,
  };
}
