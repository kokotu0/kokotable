import { sql, type RawBuilder } from "kysely";
import type { Dialect } from "../dialect.js";
import type { ColumnType } from "../table.js";

/**
 * 가상 열 식 · 계산 필드 식 — Python `ExpressionParser` 와 같은 문법 · 같은 오류 문구.
 *
 * 숫자 식: 열 이름(관계 경로 `customer.name` 포함) · 숫자 · `+ - * /` · 괄호 · `EXTRACT('month', 열)` · `DATE_TRUNC('month', 열)`.
 * 글자 식(템플릿): `[{order_no}]{name}` — `{열}` 자리에 그 값을 글자로 넣는다(NULL 은 빈 글자).
 * 식은 SQL 로만 옮긴다 — `eval` 을 쓰지 않고, 식별자는 서버가 연 경로로만 풀린다.
 */

export class ExpressionError extends Error {}

interface Token {
  type: "identifier" | "number" | "operator" | "lparen" | "rparen" | "function" | "string_literal" | "comma";
  value: string;
}

const ALLOWED_FUNCTIONS: Record<string, number> = { DATE_TRUNC: 2, EXTRACT: 2 };
const PRECEDENCE: Record<string, number> = { "+": 1, "-": 1, "*": 2, "/": 2 };
const VALID_DATE_PRECISIONS = new Set(["year", "quarter", "month", "week", "day", "hour", "minute", "second"]);
const VALID_EXTRACT_FIELDS = new Set([...VALID_DATE_PRECISIONS, "dow", "doy", "epoch"]);

// 순서가 뜻이다: 문자열 리터럴 > 숫자 > 식별자 > 연산자 > 쉼표 > 괄호 > 공백 (Python TOKEN_PATTERN)
const TOKEN =
  /('(?:[^']*)')|(\d+\.?\d*)|([a-zA-Z_][\p{L}\p{N}_]*(?:\.[\p{L}\p{N}_]+)*)|([+\-*/])|(,)|(\()|(\))|(\s+)/uy;
/** `{field}` · `{relation.field}` — 점을 받지 않으면 `{item.code}` 가 글자 그대로 남는다. */
const TEMPLATE_FIELD = /\{([\p{L}\p{N}_.]+)\}/gu;

export interface ParsedExpression {
  readonly kind: "number" | "string";
  readonly source: string;
  /** 숫자 식의 토큰. */
  readonly tokens: readonly Token[];
  /** 글자 식의 마디 — 짝수 칸은 글자, 홀수 칸은 필드 이름. */
  readonly parts: readonly string[];
  /** 식이 가리키는 식별자(나온 차례, 겹침 없음) — 경로 허용 검사가 이것을 본다. */
  readonly identifiers: readonly string[];
}

/** 식을 읽기만 한다(토큰 · 식별자). 식별자가 풀리는지 · 괄호 짝 · 결과 모양은 `buildNumberSql` 이 본다. */
export function parseExpression(source: string, kind: "number" | "string"): ParsedExpression {
  if (kind === "string") {
    const parts = source.split(new RegExp(TEMPLATE_FIELD.source, "u"));
    const identifiers = unique(parts.filter((_, i) => i % 2 === 1));
    return { kind, source, tokens: [], parts, identifiers };
  }
  const tokens = tokenize(source.replace(TEMPLATE_FIELD, "$1"));
  const identifiers = unique(tokens.filter((t) => t.type === "identifier").map((t) => t.value));
  return { kind, source, tokens, parts: [], identifiers };
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  let pos = 0;
  while (pos < text.length) {
    TOKEN.lastIndex = pos;
    const match = TOKEN.exec(text);
    if (!match) {
      const index = [...text.slice(0, pos)].length;
      const char = String.fromCodePoint(text.codePointAt(pos)!);
      throw new ExpressionError(`수식에서 인식할 수 없는 문자: '${char}' (위치 ${index})`);
    }
    const [, literal, number, name, operator, comma, lparen, rparen] = match;
    if (literal !== undefined) tokens.push({ type: "string_literal", value: literal.slice(1, -1) });
    else if (number !== undefined) tokens.push({ type: "number", value: number });
    else if (name !== undefined) {
      const upper = name.toUpperCase();
      const isCall = upper in ALLOWED_FUNCTIONS && text.slice(TOKEN.lastIndex).trimStart().startsWith("(");
      tokens.push(isCall ? { type: "function", value: upper } : { type: "identifier", value: name });
    } else if (operator !== undefined) tokens.push({ type: "operator", value: operator });
    else if (comma !== undefined) tokens.push({ type: "comma", value: "," });
    else if (lparen !== undefined) tokens.push({ type: "lparen", value: "(" });
    else if (rparen !== undefined) tokens.push({ type: "rparen", value: ")" });
    pos = TOKEN.lastIndex;
  }
  if (tokens.length === 0) throw new ExpressionError("빈 수식입니다.");
  return tokens;
}

/** 식별자 하나가 가리키는 값 — SQL 조각과 열 종류. 풀 수 없으면 resolve 가 `null` 을 준다. */
export interface Operand {
  sql: RawBuilder<unknown>;
  type: ColumnType;
}
export type Resolve = (identifier: string) => Operand | null;

const isDateType = (type: ColumnType) => type === "date" || type === "datetime";

function toPostfix(tokens: readonly Token[]): Token[] {
  const output: Token[] = [];
  const stack: Token[] = [];
  for (const token of tokens) {
    if (token.type === "number" || token.type === "identifier" || token.type === "string_literal") output.push(token);
    else if (token.type === "function" || token.type === "lparen") stack.push(token);
    else if (token.type === "comma") {
      while (stack.length && stack.at(-1)!.type !== "lparen") output.push(stack.pop()!);
      if (!stack.length) throw new ExpressionError("쉼표 위치가 올바르지 않습니다.");
    } else if (token.type === "operator") {
      while (stack.length && stack.at(-1)!.type === "operator" && PRECEDENCE[stack.at(-1)!.value]! >= PRECEDENCE[token.value]!) {
        output.push(stack.pop()!);
      }
      stack.push(token);
    } else if (token.type === "rparen") {
      while (stack.length && stack.at(-1)!.type !== "lparen") output.push(stack.pop()!);
      if (!stack.length) throw new ExpressionError("괄호 짝이 맞지 않습니다.");
      stack.pop();
      if (stack.length && stack.at(-1)!.type === "function") output.push(stack.pop()!);
    }
  }
  while (stack.length) {
    const top = stack.pop()!;
    if (top.type === "lparen") throw new ExpressionError("괄호 짝이 맞지 않습니다.");
    output.push(top);
  }
  return output;
}

export interface NumberSqlOptions {
  /** 값이 없는 칸을 0 으로 — 가상 열은 그렇게 셈한다(Python 의 COALESCE(…, 0)). 서버의 계산 필드는 NULL 을 그대로 둔다. */
  coalesceNulls: boolean;
}

/**
 * 숫자 식 → SQL. 검사 차례와 문구는 Python `_validate` · `_check_postfix` 와 같다.
 * 나눗셈은 실수 나눗셈이고 0 으로 나누면 NULL — 정수 열끼리 나눠도 클라이언트 모드(JS)와 같은 값이 나오게.
 */
export function buildNumberSql(parsed: ParsedExpression, resolve: Resolve, dialect: Dialect, options: NumberSqlOptions): RawBuilder<unknown> {
  const resolved = new Map<string, Operand>();
  let depth = 0;
  const functionStack: string[] = [];
  parsed.tokens.forEach((token, i) => {
    if (token.type === "identifier") {
      if (!resolved.has(token.value)) {
        const operand = resolve(token.value);
        if (operand === null) throw new ExpressionError(`허용되지 않는 식별자: '${token.value}'`);
        resolved.set(token.value, operand);
      }
    } else if (token.type === "string_literal") {
      const current = functionStack.at(-1);
      if (current === undefined) throw new ExpressionError(`문자열 리터럴 '${token.value}'은(는) 함수 인자로만 사용할 수 있습니다.`);
      const value = token.value.toLowerCase();
      if (current === "DATE_TRUNC" && !VALID_DATE_PRECISIONS.has(value)) {
        throw new ExpressionError(`DATE_TRUNC의 유효하지 않은 precision: '${token.value}'. 허용값: ${pyList([...VALID_DATE_PRECISIONS].sort())}`);
      }
      if (current === "EXTRACT" && !VALID_EXTRACT_FIELDS.has(value)) {
        throw new ExpressionError(`EXTRACT의 유효하지 않은 field: '${token.value}'. 허용값: ${pyList([...VALID_EXTRACT_FIELDS].sort())}`);
      }
    } else if (token.type === "lparen") {
      depth += 1;
      const previous = parsed.tokens[i - 1];
      if (previous?.type === "function") functionStack.push(previous.value);
    } else if (token.type === "rparen") {
      depth -= 1;
      if (depth < 0) throw new ExpressionError("괄호 짝이 맞지 않습니다: 닫는 괄호 초과");
      functionStack.pop();
    }
  });
  if (depth !== 0) throw new ExpressionError("괄호 짝이 맞지 않습니다: 여는 괄호 초과");

  const postfix = toPostfix(parsed.tokens);
  // 값 하나로 닫히는지, 값마다 타입이 맞는지 — 평가 없이 스택만 센다.
  // 사칙연산은 숫자끼리, EXTRACT · DATE_TRUNC 는 날짜 · 시각에만(날짜 열에는 시 · 분 · 초가 없다). 틀리면 DB 오류 500 이 아니라 400
  type Kind = "number" | "date" | "datetime" | "other" | "literal";
  const invalid = (reason: string) => new ExpressionError(`수식이 올바르지 않습니다. (${reason})`);
  const TIME_PARTS = new Set(["hour", "minute", "second", "epoch"]);
  const kinds: Kind[] = [];
  const literals: string[] = [];
  for (const token of postfix) {
    if (token.type === "operator") {
      if (kinds.length < 2) throw new ExpressionError(`연산자 '${token.value}'에 대한 피연산자가 부족합니다.`);
      const operands = kinds.splice(-2, 2);
      if (operands.some((kind) => kind !== "number")) throw invalid(`연산자 '${token.value}' 는 숫자끼리만 셈한다`);
      kinds.push("number");
    } else if (token.type === "function") {
      const args = ALLOWED_FUNCTIONS[token.value]!;
      if (kinds.length < args) throw new ExpressionError(`${token.value} 는 인자 ${args}개가 필요합니다.`);
      const [part, target] = kinds.splice(kinds.length - args, args);
      if (target !== "date" && target !== "datetime") throw invalid(`${token.value} 는 날짜 · 시각 열에만 쓴다`);
      const name = part === "literal" ? literals.pop()! : "";
      // 빈 괄호 `()` 가 끼면 앞의 검사는 바깥 함수의 이름으로 본다 — 짝이 정해진 여기서 다시 본다
      if (!(token.value === "DATE_TRUNC" ? VALID_DATE_PRECISIONS : VALID_EXTRACT_FIELDS).has(name)) throw invalid(`${token.value} 의 첫 인자가 올바르지 않다`);
      if (target === "date" && TIME_PARTS.has(name) && name !== "epoch") throw invalid(`날짜 열에는 '${name}' 가 없다`);
      kinds.push(token.value === "DATE_TRUNC" ? target : "number");
    } else if (token.type === "identifier") {
      const type = resolved.get(token.value)!.type;
      kinds.push(type === "date" || type === "datetime" ? type : type === "number" || type === "integer" ? "number" : "other");
    } else if (token.type === "string_literal") {
      kinds.push("literal");
      literals.push(token.value.toLowerCase());
    } else {
      if (!Number.isFinite(Number(token.value))) throw invalid("숫자가 너무 크다");
      kinds.push("number");
    }
  }
  if (kinds.length !== 1) throw new ExpressionError("수식이 올바르지 않습니다: 최종 결과가 하나가 아닙니다.");
  if (kinds[0] === "other" || kinds[0] === "literal") throw invalid("숫자 식의 결과가 숫자가 아니다");
  if (kinds[0] === "date" || kinds[0] === "datetime") throw new ExpressionError("날짜 결과는 아직 지원하지 않습니다 — 가상 컬럼 결과는 숫자·글자·참/거짓만 됩니다.");

  // 숫자 하나뿐인 식 — 맨 숫자는 ORDER BY · GROUP BY 에서 값이 아니라 열 번호로 읽힌다
  if (postfix.length === 1 && postfix[0]!.type === "number") return dialect.castFloat(sql.raw(postfix[0]!.value));

  type Item = RawBuilder<unknown> | { literal: string };
  const stack: Item[] = [];
  const asSql = (item: Item): RawBuilder<unknown> => {
    if ("literal" in item) throw new ExpressionError(`문자열 리터럴 '${item.literal}'은(는) 함수 인자로만 사용할 수 있습니다.`);
    return item;
  };
  for (const token of postfix) {
    if (token.type === "identifier") {
      const operand = resolved.get(token.value)!;
      // PostgreSQL 정수 칸끼리의 셈은 32비트에서 넘친다 — 숫자 칸은 실수로 바꿔 셈한다(Java 와 같다)
      const value = dialect.name === "postgres" && !isDateType(operand.type) ? dialect.castFloat(operand.sql) : operand.sql;
      stack.push(options.coalesceNulls && !isDateType(operand.type) ? sql`COALESCE(${value}, 0)` : value);
    } else if (token.type === "number") {
      // 토큰 정규식이 숫자만 통과시킨다 — 글자 그대로 SQL 에 싣는다(묶은 값은 Postgres 가 타입을 짐작하지 못한다)
      stack.push(sql.raw(token.value));
    } else if (token.type === "string_literal") {
      stack.push({ literal: token.value.toLowerCase() });
    } else if (token.type === "function") {
      const target = asSql(stack.pop()!);
      const argument = stack.pop()!;
      const name = "literal" in argument ? argument.literal : "";
      stack.push(token.value === "EXTRACT" ? dialect.extract(name, target) : dialect.dateTrunc(name, target));
    } else if (token.type === "operator") {
      const right = asSql(stack.pop()!);
      const left = asSql(stack.pop()!);
      if (token.value === "/") stack.push(sql`(${dialect.castFloat(left)} / NULLIF(${right}, 0))`);
      else stack.push(sql`(${left} ${sql.raw(token.value)} ${right})`);
    }
  }
  return asSql(stack[0]!);
}

function pyList(values: string[]): string {
  return `[${values.map((v) => `'${v}'`).join(", ")}]`;
}

/** 글자 식(템플릿) → SQL — `{열}` 은 그 값을 글자로(NULL 은 빈 글자), 나머지는 글자 그대로 잇는다. */
export function buildTemplateSql(parsed: ParsedExpression, resolve: Resolve, dialect: Dialect): RawBuilder<unknown> {
  if (parsed.identifiers.length === 0) throw new ExpressionError("템플릿에 {field} 참조가 없습니다.");
  const pieces: RawBuilder<unknown>[] = [];
  parsed.parts.forEach((part, i) => {
    if (i % 2 === 0) {
      if (part !== "") pieces.push(dialect.text(part));
      return;
    }
    const operand = resolve(part);
    if (operand === null) throw new ExpressionError(`허용되지 않는 필드: '${part}'`);
    pieces.push(sql`COALESCE(CAST(${operand.sql} AS TEXT), '')`);
  });
  return pieces.length === 1 ? pieces[0]! : sql`(${sql.join(pieces, sql` || `)})`;
}
