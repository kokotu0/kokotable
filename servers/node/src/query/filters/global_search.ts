import type { RawBuilder, SqlBool } from "kysely";
import { PathError } from "../../errors.js";
import type { Scope } from "../scope.js";
import { FALSE, normalizeSearchText, or, rejectSizeOperator } from "./common.js";
import { fuzzyCondition } from "./text.js";

/**
 * 전역 검색 — 서버가 적은 칸만, 칸과 검색어 양쪽 공백을 지우고 대소문자 무시 부분 일치. 칸끼리는 또는.
 *
 * `fields`(요청의 `globalFilterFields`)를 주면 표의 `globalSearch` 와 겹치는 칸만 본다 — 허용 밖 이름은
 * 오류 없이 버린다(숨은 열을 검색어로 떠보는 길을 막는다). 실제로 본 칸을 `scope.globalFilterFields` 에 남긴다.
 */
export function applyGlobalFilter(scope: Scope, globalFilter: string, operator: string, fields?: readonly string[]): void {
  if (!globalFilter) return;
  const needle = normalizeSearchText(globalFilter);
  if (!needle) return;
  rejectSizeOperator("globalfilterFns", "text", operator);
  const allowed = scope.table.globalSearch;
  const paths = fields ? [...new Set(fields)].filter((path) => allowed.includes(path)) : allowed;
  const conditions: RawBuilder<SqlBool>[] = [];
  const searched: string[] = [];
  for (const path of paths) {
    try {
      const field = scope.field(path);
      if (field.kind !== "value") continue;
      conditions.push(scope.wrap(field, fuzzyCondition(scope.dialect, field.sql, needle)));
      searched.push(path);
    } catch (error) {
      if (!(error instanceof PathError)) throw error;
    }
  }
  if (fields) scope.globalFilterFields = searched;
  // 볼 칸이 하나도 없으면 맞는 행도 없다 — 조건 없이 두면 찾지 못한 검색어에 모든 행이 나간다
  scope.conditions.push(conditions.length > 0 ? or(conditions) : FALSE);
}
