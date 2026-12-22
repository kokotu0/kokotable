import { sql, type RawBuilder } from "kysely";
import { PathError } from "../errors.js";
import type { TableRequest } from "../request.js";
import { type Scope, ROOT, ref } from "./scope.js";

/** 정렬 — NULL 은 방향과 상관없이 맨 뒤(SQLite · Postgres 의 기본이 서로 달라 늘 적는다). */
export function orderings(scope: Scope, sorting: TableRequest["sorting"]): RawBuilder<unknown>[] {
  const out: RawBuilder<unknown>[] = [];
  for (const sort of sorting) {
    if (sort.key) scope.authorize(sort.key, "sorting.key");
    let path = sort.id;
    // 여러 열을 보는 칸(`a|b`)은 첫 경로로 세운다 — 그 칸의 대표값이다
    if (path.includes("|")) path = path.split("|").map((part) => part.trim()).find(Boolean) ?? "";
    if (sort.key && (Object.hasOwn(scope.table.columns, sort.key) || Object.hasOwn(scope.table.computed, sort.key))) path = sort.key;
    scope.authorize(path, "sorting");
    try {
      const field = scope.field(path);
      if (field.kind !== "value") throw new PathError(`관계 컬럼 ${path}는 정렬할 수 없습니다.`);
      if (field.child) throw new PathError("1:N 관계의 열로는 정렬할 수 없다");
      out.push(sql`${field.sql} ${sql.raw(sort.desc ? "DESC" : "ASC")} NULLS LAST`);
    } catch (error) {
      if (error instanceof PathError) scope.invalid.push(`정렬 경로 오류 - ${path}: ${error.message}`);
      else throw error;
    }
  }
  // 정렬이 없으면 기본 키 내림차순(최신순), 정렬이 있어도 끝에 기본 키를 붙여 동점의 순서와 쪽 사이 순서를 정한다
  out.push(sql`${ref(ROOT, scope.table.primaryKey)} DESC`);
  return out;
}
