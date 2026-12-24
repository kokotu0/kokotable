// compare.mjs 의 타입 — vitest 실행기가 TypeScript 라서 둔다.

export interface ConformanceExpect {
  ids?: Array<number | string>;
  ordered?: boolean;
  rowCount?: number;
  rows?: Array<Record<string, unknown>>;
  groups?: Array<{ path?: Array<{key: string; value: unknown}>; value: unknown; count: number; aggregates?: Record<string, Record<string, unknown>> }>;
  pivot?: Array<{ dims: Record<string, unknown>; values: Record<string, number> }>;
  error?: { status: number; detail?: string; detailPrefix?: string; detailContains?: string };
  /** 응답 `meta.globalFilterFields`(집합) — 전역 검색이 실제로 본 열 */
  globalFilterFields?: string[];
}

export interface ConformanceCase {
  case: string;
  area: string;
  table: string;
  modes: Array<"client" | "server">;
  request: Record<string, unknown>;
  requestRef?: string;
  note?: string;
  /** 이 기능이 없는 서버는 기대값 대신 400 이어야 한다 */
  needs?: "lists";
  pivot?: Record<string, unknown>;
  knownClientGap?: string;
  expect: ConformanceExpect;
}

export interface ColumnDecl {
  type: "integer" | "number" | "text" | "enum" | "boolean" | "date" | "datetime";
  nullable?: boolean;
  exposed?: boolean;
  values?: string[];
}

export interface RelationDecl {
  kind: "manyToOne" | "oneToMany";
  table: string;
  localKey: string;
  remoteKey: string;
  columns: string[];
  softDelete?: string;
}

export interface TableDecl {
  primaryKey: string;
  columns: Record<string, ColumnDecl>;
  relations?: Record<string, RelationDecl>;
  computed?: Record<string, { type: ColumnDecl["type"]; expr: string }>;
  softDelete?: string;
  globalSearch: string[];
}

export interface ActualResult {
  ids?: unknown[];
  rowCount?: number;
  rows?: Array<Record<string, unknown>>;
  groups?: Array<{ path?: Array<{key: string; value: unknown}>; value: unknown; count: number; aggregates?: Record<string, Record<string, unknown>> }>;
  pivot?: Array<{ dims: Record<string, unknown>; values: Record<string, unknown> }>;
  error?: { status: number; detail: string };
  globalFilterFields?: unknown;
}

export const CONFORMANCE_DIR: string;
export const REPO_ROOT: string;
export function readRepoJson(relative: string): unknown;
export function loadCaseFiles(): Array<{ file: string; doc: { description: string; cases: unknown[] } }>;
export function loadCases(): ConformanceCase[];
export function loadTables(): Record<string, TableDecl>;
export function loadRows(): Record<string, Array<Record<string, unknown>>>;
export function isOrdered(c: ConformanceCase): boolean;
export function sameValue(expected: unknown, actual: unknown): boolean;
/** `without` 의 기능이 필요한 케이스를 그 기능이 없는 서버의 기대(400)로 바꾼다. */
export function withoutFeatures(cases: ConformanceCase[], without: string[]): ConformanceCase[];
export function compareCase(c: ConformanceCase, actual: ActualResult, primaryKey?: string): string[];
export function fromTableResponse(body: unknown, primaryKey?: string): ActualResult;
export function fromPivotResponse(body: unknown): ActualResult;
