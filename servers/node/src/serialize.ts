import { sql, type RawBuilder, type SqlBool, type AliasedRawBuilder } from "kysely";
import { formatDate, formatDateTime, wallFromLocalDate } from "./query/filters/date.js";
import type { GroupNode } from "./query/grouping/group.js";
import { type Scope, ROOT, ref, tableFieldSql } from "./query/scope.js";
import { type ColumnType, fieldType, type RelationDefinition } from "./table.js";

/** DB 가 준 시각 → 응답의 ISO 글자('2026-01-10T09:00:00') — Python 응답 모델이 내는 꼴. */
function toIsoDateTime(value: unknown): unknown {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) {
    // pg 는 시간대 없는 timestamp 를 로컬 시각으로 읽는다 — 로컬 마디가 곧 저장된 벽시계 값이다
    const wall = wallFromLocalDate(value);
    return formatDateTime(wall).replace(" ", "T");
  }
  const text = String(value);
  // SQLAlchemy 가 만든 SQLite 파일은 정각에도 '.000000' 을 붙여 저장한다
  return /^\d{4}-\d{2}-\d{2} /.test(text) ? text.replace(" ", "T").replace(/\.0+$/, "") : text;
}

/** DB 가 준 날짜 → 'YYYY-MM-DD'. */
function toIsoDate(value: unknown): unknown {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return formatDate(wallFromLocalDate(value));
  const text = String(value);
  return /^\d{4}-\d{2}-\d{2}[T ]/.test(text) ? text.slice(0, 10) : text;
}

/**
 * DB 값 → 응답 JSON 값. 드라이버마다 같은 값이 다른 모양으로 온다(SQLite 참 · 거짓은 1 · 0, Postgres 의 bigint ·
 * numeric 은 글자, 시각은 Date). 열 종류로 Python 응답 모델과 같은 모양으로 맞춘다.
 */
export function fromDb(type: ColumnType, value: unknown): unknown {
  if (value === null || value === undefined) return null;
  switch (type) {
    case "boolean":
      return typeof value === "boolean" ? value : Number(value) !== 0;
    case "integer":
    case "number":
      return typeof value === "number" ? value : typeof value === "bigint" ? Number(value) : Number(value);
    case "datetime":
      return toIsoDateTime(value);
    case "date":
      return toIsoDate(value);
    default:
      return typeof value === "string" ? value : String(value);
  }
}

/** 집계 · 건수 같은 숫자 — Postgres 는 bigint · numeric 을 글자로 준다. */
export function toNumberValue(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const number = typeof value === "number" ? value : Number(value);
  return Number.isNaN(number) ? null : number;
}

const KEY_PREFIX = "__koko_key_";

/** 응답 행에 실을 칸 — 연 열 · 계산 필드 · 가상 열, 그리고 관계를 붙이려고 숨긴 키도 따로 고른다. */
export function rowSelections(scope: Scope) {
  const table = scope.table;
  const types = new Map<string, ColumnType>();
  const out: AliasedRawBuilder<unknown, string>[] = [];
  for (const [name, column] of Object.entries(table.columns)) {
    if (column.hidden) continue;
    out.push(ref(ROOT, name).as(name));
    types.set(name, column.type);
  }
  for (const [name, computed] of Object.entries(table.computed)) {
    out.push(tableFieldSql(table, ROOT, name, scope.dialect).as(name));
    types.set(name, computed.type);
  }
  // 가상 열은 만든 짧은 이름으로 고르고 응답에서 되돌린다 — 사용자 이름을 SQL 별칭으로 쓰면 PostgreSQL 이 63바이트에서 잘라 값이 빈다
  const rowKeys = new Map<string, string>();
  [...scope.virtuals].forEach(([alias, virtual], i) => {
    const key = `${VIRTUAL_PREFIX}${i}`;
    out.push(sql`${virtual.sql}`.as(key));
    types.set(alias, virtual.type);
    rowKeys.set(alias, key);
  });
  for (const relation of Object.values(table.relations)) {
    if (!relation.filterOnly) out.push(relationKey(ROOT, relation));
  }
  return Object.assign(out, { types, rowKeys });
}

/** 가상 열을 고를 때 쓰는 별칭 머리 — 가상 열 이름으로는 받지 않는다(`Scope.registerVirtuals`). */
export const VIRTUAL_PREFIX = "__koko_v";

function convertRow(row: Record<string, unknown>, types: Map<string, ColumnType>, rowKeys: Map<string, string>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, type] of types) out[key] = fromDb(type, row[rowKeys.get(key) ?? key]);
  return out;
}

function relationKey(alias: string, relation: RelationDefinition) {
  return ref(alias, relation.localKey).as(KEY_PREFIX + relation.name);
}

const keyOf = (value: unknown) => (value === null || value === undefined ? "" : `${typeof value}:${String(value)}`);

/** 관계를 읽는 쿼리 하나에 묶는 키 수 — SQLite 는 32,766개, PostgreSQL 은 65,535개를 넘으면 오류다. Python · Java 와 같은 500. */
const KEY_BATCH = 500;

/**
 * DB 행 → 응답 행. 관계는 행 묶음마다 한 번씩 읽어 붙인다 — N:1 은 객체(없으면 null), 1:N 은 살아 있는 자식의 목록(기본 키 순).
 */
export async function materializeRows(
  scope: Scope,
  rows: Record<string, unknown>[],
  types: Map<string, ColumnType>,
  relations = Object.values(scope.table.relations),
  rowKeys = new Map<string, string>(),
): Promise<Record<string, unknown>[]> {
  const out = rows.map((row) => convertRow(row, types, rowKeys));
  if (rows.length === 0) return out;
  for (const relation of relations) {
    if (relation.filterOnly) continue;
    const keys = [...new Map(rows.map((row) => [keyOf(row[KEY_PREFIX + relation.name]), row[KEY_PREFIX + relation.name]])).values()].filter(
      (key) => key !== null && key !== undefined,
    );
    const byKey = new Map<string, Record<string, unknown>[]>();
    if (keys.length > 0) {
      const alias = "r";
      const childTypes = new Map<string, ColumnType>();
      const nested: RelationDefinition[] = [];
      const selections = relation.columns.map((column) => {
        const type = fieldType(relation.table, column);
        if (type) {
          childTypes.set(column, type);
          return tableFieldSql(relation.table, alias, column, scope.dialect).as(column);
        }
        const target = relation.table.relations[column]!;
        nested.push(target);
        return relationKey(alias, target);
      });
      const conditions: RawBuilder<SqlBool>[] = [];
      if (relation.kind === "oneToMany" && relation.softDelete && !scope.options.loadDeleted) {
        conditions.push(sql<SqlBool>`${ref(alias, relation.softDelete)} = ${scope.dialect.falseLiteral}`);
      }
      let query = scope.db
        .selectFrom(`${relation.table.name} as ${alias}`)
        .select([...selections, ref(alias, relation.remoteKey).as(`${KEY_PREFIX}fk`)]);
      for (const condition of conditions) query = query.where(condition);
      if (relation.kind === "oneToMany") query = query.orderBy(ref(alias, relation.table.primaryKey));
      const related: Record<string, unknown>[] = [];
      for (let start = 0; start < keys.length; start += KEY_BATCH) {
        const batch = sql.join(keys.slice(start, start + KEY_BATCH).map((key) => scope.dialect.value(key)));
        // 한 부모의 자식은 모두 같은 묶음에 있어 기본 키 순서가 그대로다
        for (const child of await query.where(sql<SqlBool>`${ref(alias, relation.remoteKey)} IN (${batch})`).execute()) related.push(child);
      }
      const children = await materializeRows(scope, related, childTypes, nested);
      related.forEach((child, i) => {
        const key = keyOf(child[`${KEY_PREFIX}fk`]);
        const list = byKey.get(key) ?? [];
        list.push(children[i]!);
        byKey.set(key, list);
      });
    }
    rows.forEach((row, i) => {
      const found = byKey.get(keyOf(row[KEY_PREFIX + relation.name])) ?? [];
      out[i]![relation.name] = relation.kind === "manyToOne" ? (found[0] ?? null) : found;
    });
  }
  return out;
}

/** 표 응답 — Python `TableResponse`(StandardResponse) 와 같은 JSON. */
export interface TableResponse<Row = Record<string, unknown>> {
  success: true;
  message: "Success";
  /** 행. 그룹 노드를 돌려줄 때(path 가 grouping 보다 얕을 때)는 빈 배열. */
  data: Row[];
  /** `globalFilterFields` — 요청이 전역 검색 대상 열을 보냈을 때 실제로 본 칸. */
  meta: { total_count: number; failed_count: number; success_count: number; globalFilterFields?: string[] };
  groups: { headers: null; nodes: GroupNode[] } | null;
}

export function envelope(data: Record<string, unknown>[], total: number, nodes: GroupNode[] | null): TableResponse {
  return {
    success: true,
    message: "Success",
    data,
    meta: { total_count: total, failed_count: 0, success_count: 0 },
    groups: nodes === null ? null : { headers: null, nodes },
  };
}
