import { sql, type RawBuilder, type SqlBool } from "kysely";
import { escapeLike, type Dialect } from "../../dialect.js";
import { pyStr } from "../../errors.js";
import { TEXT_OPERATORS, TextLogicError, normalizeSearchText, readTextLogic, includes, and, or, not } from "./common.js";

/** 칸 값을 소문자 · 공백 제거 글자로 — `fuzzy` 와 전역 검색이 칸과 검색어 양쪽 공백을 다 지우고 견준다. */
function noSpaceLower(dialect: Dialect, expr: RawBuilder<unknown>): RawBuilder<unknown> {
  return sql`lower(regexp_replace(${dialect.castText(expr)}, ${sql.raw("'\\s+'")}, '', 'g'))`;
}

/** 전역 검색 · fuzzy 의 조건 하나 — needle 은 이미 정규화(공백 제거 · 소문자)된 검색어. */
export function fuzzyCondition(dialect: Dialect, expr: RawBuilder<unknown>, needle: string): RawBuilder<SqlBool> {
  return dialect.ilike(noSpaceLower(dialect, expr), `%${escapeLike(needle)}%`) as RawBuilder<SqlBool>;
}

function textTerm(dialect: Dialect, expr: RawBuilder<unknown>, operator: string, text: string): RawBuilder<SqlBool> {
  const columnText = dialect.castText(expr);
  if (operator === "equals") return sql<SqlBool>`${columnText} = ${text}`;
  if (operator === "notEquals") return sql<SqlBool>`${columnText} <> ${text}`;
  // empty 는 NULL · 빈 글자 · 공백만. 값이 거짓이면 방향이 뒤집힌다(notEmpty)
  if (operator === "empty" && !["False", "false", "0"].includes(text)) {
    return sql<SqlBool>`(${expr} IS NULL OR ${columnText} = '' OR trim(${columnText}) = '')`;
  }
  if (operator === "notEmpty" || operator === "empty") {
    return sql<SqlBool>`(${expr} IS NOT NULL AND ${columnText} <> '' AND trim(${columnText}) <> '')`;
  }
  const lowered = sql`lower(${columnText})`;
  const needle = escapeLike(text.toLowerCase());
  const like = (pattern: string) => dialect.ilike(lowered, pattern) as RawBuilder<SqlBool>;
  if (operator === "notContains") return not(like(`%${needle}%`));
  if (operator === "startsWith") return like(`${needle}%`);
  if (operator === "endsWith") return like(`%${needle}`);
  if (operator === "fuzzy") {
    const normalized = normalizeSearchText(text);
    // 공백만인 검색어는 정규화하면 빈 글자다 — 그때는 원문 그대로 부분 일치(Python 과 같은 폴백)
    if (normalized !== "") return fuzzyCondition(dialect, expr, normalized);
    return dialect.ilike(columnText, `%${escapeLike(text)}%`) as RawBuilder<SqlBool>;
  }
  // contains 와 그 밖(lessThan 같은 글자 비교 연산자)은 부분 일치 — Python `_apply_term` 의 기본값
  return like(`%${needle}%`);
}

/** 텍스트 필터 — 글리프(∨ ∧ ¬)가 든 글자만 논리식으로 읽는다(코어 `readTextLogic`, 문법이 틀리면 TextLogicError). */
export function textCondition(dialect: Dialect, expr: RawBuilder<unknown>, operator: string, value: unknown): RawBuilder<SqlBool> {
  const op = includes(TEXT_OPERATORS, operator) ? operator : "contains";
  if (typeof value === "string" && op !== "empty" && op !== "notEmpty") {
    const logic = readTextLogic(value);
    if (logic !== null) {
      const terms = logic.terms.map((term) => (term.not ? not(textTerm(dialect, expr, op, term.text)) : textTerm(dialect, expr, op, term.text)));
      return logic.chain === "and" ? and(terms) : or(terms);
    }
  }
  return textTerm(dialect, expr, op, value === null || value === undefined ? "" : pyStr(value));
}
