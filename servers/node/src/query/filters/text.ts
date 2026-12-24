import { sql, type RawBuilder, type SqlBool } from "kysely";
import { escapeLike, type Dialect } from "../../dialect.js";
import { pyStr } from "../../errors.js";
import { TEXT_OPERATORS, normalizeSearchText, includes, and, or, not } from "./common.js";

const OR = "∨";
const AND = "∧";
const NOT = "¬";
/** 논리식의 항 수 상한 — 네 서버와 화면이 같은 값을 쓴다. */
const MAX_LOGIC_TERMS = 20;

/** 논리식 문법이 틀림 — 문구는 네 서버와 화면이 한 글자까지 같다. */
export class TextLogicError extends Error {}

interface TextLogic {
  chain: "or" | "and";
  terms: { text: string; not: boolean }[];
}

const hasGlyph = (text: string) => [OR, AND, NOT].some((glyph) => text.includes(glyph));

/** 항의 양끝 공백 — JS 와 Python 의 공백 집합이 달라 둘을 합친 것을 적는다. */
const trimTerm = (text: string) => text.replace(/^[\s\uFEFF\u0085\u001C-\u001F]+|[\s\uFEFF\u0085\u001C-\u001F]+$/g, "");

/** 글리프(∨ ∧ ¬)가 든 글자를 항으로 나눈다 — 글리프가 없으면 `null`(그대로 찾을 글). */
function readTextLogic(value: string): TextLogic | null {
  if (!hasGlyph(value)) return null;
  const chain = value.includes(AND) ? "and" : "or";
  if (chain === "and" && value.includes(OR)) {
    throw new TextLogicError(`논리식에 '${OR}' 와 '${AND}' 를 섞을 수 없다 — 한 필터에서 하나만 쓴다`);
  }
  const glyph = chain === "and" ? AND : OR;
  const rawTerms = value.split(glyph);
  if (rawTerms.length > MAX_LOGIC_TERMS) {
    throw new TextLogicError(`논리식의 항은 최대 ${MAX_LOGIC_TERMS} 개까지 허용한다 (받은 항 수: ${rawTerms.length})`);
  }
  const terms = rawTerms.map((rawTerm) => {
    const term = trimTerm(rawTerm);
    if (term === "") throw new TextLogicError(`논리식에 빈 항이 있다 — '${glyph}' 를 선두·말단·연속으로 쓸 수 없다`);
    const negated = term.startsWith(NOT);
    const text = negated ? trimTerm(term.slice(NOT.length)) : term;
    if (text === "") throw new TextLogicError(`'${NOT}' 뒤에 검색어가 없다`);
    if (hasGlyph(text)) throw new TextLogicError(`항 중간에는 논리 글리프를 쓸 수 없다 — '${NOT}' 는 항 선두에만 온다 (항: '${text}')`);
    return { text, not: negated };
  });
  return { chain, terms };
}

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

/** 텍스트 필터 — 글리프(∨ ∧ ¬)가 든 글자만 논리식으로 읽는다(문법이 틀리면 TextLogicError). */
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
