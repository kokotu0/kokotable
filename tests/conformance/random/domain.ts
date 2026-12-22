/**
 * 무작위 공통 시험의 바탕 — 표 선언(`seed/tables.json`)과 씨앗 행(`seed/rows.json`)에서 생성기가 쓸 열 목록과 값 후보를 만든다.
 * 생성기는 고정 케이스를 고르지 않고 이 선언과 계약 스키마로 요청을 짓는다.
 */
import { compareValues } from "../../../packages/core/src/utils/compare";
import { loadRows, loadTables, type ColumnDecl, type TableDecl } from "../compare.mjs";

export type Row = Record<string, unknown>;
export type ColumnType = ColumnDecl["type"];

/** 요청에서 이름 댈 수 있는 열 하나. */
export interface ColumnInfo {
  /** 요청의 열 id — `name`, `customer.name`, `items.sku`, `line_total`. */
  id: string;
  type: ColumnType;
  nullable: boolean;
  /** 어디서 왔나: 표의 열 · N:1 관계 대상의 열 · 1:N 관계 자식의 열 · 계산 필드. */
  origin: "column" | "manyToOne" | "oneToMany" | "computed";
  /** enum 의 값 목록. */
  enumValues?: string[];
  /** 살아 있는 행(soft delete 뺀)에서 나온 값 — NULL 은 빼고 겹치지 않게, 처음 나온 차례. 1:N 은 살아 있는 자식 값. */
  values: unknown[];
  /** 클라이언트 비교 순서(소문자 · trim · 숫자로 읽기)가 DB 코드 포인트 순과 모든 값 쌍에서 같은가. 글자 아닌 열은 true. */
  collationSafe: boolean;
}

export interface TableInfo {
  name: string;
  decl: TableDecl;
  primaryKey: string;
  /** 이름 댈 수 있는 열 전부(숨긴 열 · soft delete 열 제외). */
  columns: ColumnInfo[];
  /** 살아 있는 행(soft delete 뺀 원본 행, 숨긴 열 포함). */
  liveRows: Row[];
}

export interface Domain {
  tables: Record<string, TableInfo>;
  /** 원본 씨앗 행(지운 행 포함) — 표 이름 → 행 배열. */
  seed: Record<string, Row[]>;
}

function distinct(values: unknown[]): unknown[] {
  const seen = new Set<string>();
  const out: unknown[] = [];
  for (const value of values) {
    if (value === null || value === undefined) continue;
    const key = JSON.stringify(value);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(value);
  }
  return out;
}

const codePointCompare = (a: string, b: string): number => {
  const x = Array.from(a);
  const y = Array.from(b);
  for (let i = 0; i < Math.min(x.length, y.length); i += 1) {
    const d = x[i]!.codePointAt(0)! - y[i]!.codePointAt(0)!;
    if (d !== 0) return d;
  }
  return x.length - y.length;
};

/** 글자 열에서 두 순서가 모든 값 쌍에서 같은지 — 같으면 정렬 · 묶기 순서를 네 구현이 똑같이 견줄 수 있다. */
function isCollationSafe(type: ColumnType, values: unknown[]): boolean {
  if (type !== "text" && type !== "enum") return true;
  const strings = values.filter((v): v is string => typeof v === "string");
  for (let i = 0; i < strings.length; i += 1) {
    for (let j = 0; j < strings.length; j += 1) {
      if (i === j) continue;
      if (Math.sign(compareValues(strings[i], strings[j])) !== Math.sign(codePointCompare(strings[i]!, strings[j]!))) return false;
    }
  }
  return true;
}

const alive = (rows: Row[], softDelete: string | undefined): Row[] => rows.filter((row) => !(softDelete && row[softDelete]));

export function loadDomain(): Domain {
  const decls = loadTables();
  const seed = loadRows() as Record<string, Row[]>;
  const tables: Record<string, TableInfo> = {};
  for (const [name, decl] of Object.entries(decls)) {
    const live = alive(seed[name] ?? [], decl.softDelete);
    const columns: ColumnInfo[] = [];
    const add = (id: string, col: { type: ColumnType; nullable?: boolean; values?: string[] }, origin: ColumnInfo["origin"], raw: unknown[]) => {
      const values = distinct(raw);
      columns.push({
        id, type: col.type, nullable: Boolean(col.nullable) || raw.some((v) => v === null || v === undefined), origin,
        enumValues: col.values, values, collationSafe: isCollationSafe(col.type, values),
      });
    };
    for (const [key, col] of Object.entries(decl.columns)) {
      if (col.exposed === false) continue;
      add(key, col, "column", live.map((row) => row[key]));
    }
    for (const [relName, rel] of Object.entries(decl.relations ?? {})) {
      const target = decls[rel.table]!;
      const targetRows = seed[rel.table] ?? [];
      for (const key of rel.columns) {
        const col = target.columns[key]!;
        if (rel.kind === "manyToOne") {
          const raw = live.map((row) => targetRows.find((t) => t[rel.remoteKey] === row[rel.localKey])?.[key] ?? null);
          add(`${relName}.${key}`, col, "manyToOne", raw);
        } else {
          const children = alive(targetRows, rel.softDelete).filter((child) => live.some((row) => row[rel.localKey] === child[rel.remoteKey]));
          add(`${relName}.${key}`, col, "oneToMany", children.map((child) => child[key]));
        }
      }
    }
    for (const [key, computed] of Object.entries(decl.computed ?? {})) {
      const names = computed.expr.split("*").map((part) => part.trim());
      const raw = live.map((row) => names.reduce<number | null>((acc, n) => (acc === null || typeof row[n] !== "number" ? null : acc * (row[n] as number)), 1));
      add(key, { type: computed.type }, "computed", raw);
    }
    tables[name] = { name, decl, primaryKey: decl.primaryKey, columns, liveRows: live };
  }
  return { tables, seed };
}
