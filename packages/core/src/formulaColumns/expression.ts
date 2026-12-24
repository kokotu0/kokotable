/**
 * 식 열 수식 문법 — 토큰화·검증 (평가는 `formulaColumns/evaluate.ts`).
 *
 * 서버 `servers/python/src/kokotable_server/query/expression.py` 의 문법을 그대로 옮겼다. 서버가 400 을
 * 줄 식은 **여기서 먼저 거른다** — 다이얼로그가 저장을 막고 이유를 보여 줄 수 있어야 하고,
 * URL·프리셋에서 들어온 식(`sanitizeSearchState`)도 같은 규칙으로 걸러야 한다.
 * 그래서 문법은 core 에 하나만 두고 mui 는 이것을 다시 내보낸다.
 *
 * 1. 산술 수식 (`number` / `boolean`): 식별자 · 숫자 · `+ - * /` · 괄호 ·
 *    함수 `DATE_TRUNC('month', col)` / `EXTRACT('year', col)`.
 *    컬럼 참조는 `{column}` 으로 통일한다 (서버가 `{x}` → `x` 로 정규화한다).
 * 2. 문자열 템플릿 (`string`): `"{product} / {option}"` — `{field}` 참조가 하나 이상 있어야 한다.
 */

export type VirtualColumnType = "number" | "string" | "boolean";

/** 식 열 수식이 참조할 수 있는 필드 하나다 — 서버 필드명(`key`)과 사용자에게 보이는 이름(`header`). */
export interface VirtualColumnField {
  /** 컬럼 id — 서버 필드명 */
  key: string;
  /** 사용자에게 보이는 이름 */
  header: string;
}

/**
 * 수식 오류의 종류다 — 화면 문구는 이 코드와 `params` 로 만든다(코어는 화면 언어를 모른다).
 * `message` 는 한국어 기본 문구(`formatExpressionError`)라, 렌더러가 다른 언어로 바꿔 보여 줄 수 있다.
 */
export type ExpressionErrorCode =
  | "empty"
  | "unknownChar"
  | "unknownIdentifier"
  | "unknownFunction"
  | "literalOutsideFunction"
  | "invalidPrecision"
  | "invalidExtractField"
  | "unknownOperator"
  | "parenExtraClose"
  | "parenExtraOpen"
  | "parenMismatch"
  | "functionArgs"
  | "commaMisplaced"
  | "missingOperand"
  | "notSingleResult"
  | "templateNoField"
  | "unknownTemplateField"
  | "dateResult";

/**
 * 수식 오류 문구에 끼우는 값이다 — 어느 코드에 어떤 키가 오는지:
 * `unknownChar` → `char` · `pos`, `unknownIdentifier` · `unknownTemplateField` → `name` · (`allowed`),
 * `unknownFunction` → `name`, `literalOutsideFunction` → `value`, `invalidPrecision` · `invalidExtractField` → `value` · `allowed`,
 * `unknownOperator` · `missingOperand` → `op`, `functionArgs` → `fn` · `expected`, `dateResult` → `fn`.
 * `allowed` 는 쉼표로 이은 허용 목록이다.
 */
export type ExpressionErrorParams = Partial<Record<"char" | "pos" | "name" | "allowed" | "value" | "op" | "fn" | "expected", string | number>>;

/** `validateExpression` 의 결과다 — 통과하면 `{ ok: true }`, 아니면 `{ ok: false, message }` 로 이유를 준다.
 * 수식 검사에서 난 오류는 `code` · `params` 도 실어, 렌더러가 그 언어의 문구로 바꿀 수 있다. */
export type ExpressionValidation =
  | { ok: true }
  | { ok: false; message: string; code?: ExpressionErrorCode; params?: ExpressionErrorParams };

/**
 * 수식 오류의 한국어 기본 문구 — `validateExpression` 의 `message` 와 MUI 기본 문구가 이것을 쓴다.
 * @param code - 오류 종류.
 * @param params - 문구에 끼울 값.
 */
export function formatExpressionError(code: ExpressionErrorCode, params: ExpressionErrorParams = {}): string {
  const p = params;
  const hint = p.allowed !== undefined ? ` 사용 가능한 컬럼: ${p.allowed}` : "";
  switch (code) {
    case "empty": return "빈 수식입니다.";
    case "unknownChar": return `수식에서 인식할 수 없는 문자: '${p.char}' (위치 ${p.pos})`;
    case "unknownIdentifier": return `허용되지 않는 식별자: '${p.name}'.${hint}`;
    case "unknownFunction": return `허용되지 않는 함수: '${p.name}'`;
    case "literalOutsideFunction": return `문자열 리터럴 '${p.value}'은(는) 함수 인자로만 사용할 수 있습니다.`;
    case "invalidPrecision": return `DATE_TRUNC의 유효하지 않은 precision: '${p.value}'. 허용값: ${p.allowed}`;
    case "invalidExtractField": return `EXTRACT의 유효하지 않은 field: '${p.value}'. 허용값: ${p.allowed}`;
    case "unknownOperator": return `허용되지 않는 연산자: '${p.op}'`;
    case "parenExtraClose": return "괄호 짝이 맞지 않습니다: 닫는 괄호 초과";
    case "parenExtraOpen": return "괄호 짝이 맞지 않습니다: 여는 괄호 초과";
    case "parenMismatch": return "괄호 짝이 맞지 않습니다.";
    case "functionArgs": return `${p.fn} 는 인자 ${p.expected}개가 필요합니다.`;
    case "commaMisplaced": return "쉼표 위치가 올바르지 않습니다.";
    case "missingOperand": return `연산자 '${p.op}'에 대한 피연산자가 부족합니다.`;
    case "notSingleResult": return "수식이 올바르지 않습니다: 최종 결과가 하나가 아닙니다.";
    case "templateNoField": return "템플릿에 {field} 참조가 없습니다.";
    case "unknownTemplateField": return `허용되지 않는 필드: '${p.name}'.${hint}`;
    case "dateResult": return `결과가 날짜인 식(${p.fn})은 아직 지원하지 않습니다. EXTRACT 로 연·월 같은 숫자를 꺼내 쓰세요.`;
  }
}

/** 코드와 값을 싣는 수식 오류 — `message` 는 한국어 기본 문구 */
export class ExpressionError extends Error {
  readonly code: ExpressionErrorCode;
  readonly params: ExpressionErrorParams;
  constructor(code: ExpressionErrorCode, params: ExpressionErrorParams = {}) {
    super(formatExpressionError(code, params));
    this.name = "ExpressionError";
    this.code = code;
    this.params = params;
  }
}

const fail = (code: ExpressionErrorCode, params?: ExpressionErrorParams) => new ExpressionError(code, params);

export type TokenType =
  | "identifier" | "number" | "operator" | "lparen" | "rparen"
  | "function" | "string_literal" | "comma";

/** `tokenizeExpression` 이 수식을 나눈 토큰 하나다 — 종류(`type`)와 원문 조각(`value`)을 담는다. */
export interface Token {
  /** 표현식 토큰 종류. */
  type: TokenType;
  /** 토큰의 원문 문자열. */
  value: string;
}

const OPERATOR_PRECEDENCE: Record<string, number> = { "+": 1, "-": 1, "*": 2, "/": 2 };
const ALLOWED_FUNCTIONS: Record<string, { args: number }> = {
  DATE_TRUNC: { args: 2 },
  EXTRACT: { args: 2 },
};
const VALID_DATE_PRECISIONS = new Set(["year", "quarter", "month", "week", "day", "hour", "minute", "second"]);
const VALID_EXTRACT_FIELDS = new Set([
  "year", "quarter", "month", "week", "day", "hour", "minute", "second", "dow", "doy", "epoch",
]);

/** 서버 `TOKEN_PATTERN` 과 같은 순서: 문자열 리터럴 > 숫자 > 식별자 > 연산자 > 쉼표 > 괄호 > 공백 */
const TOKEN_PATTERN = /('(?:[^']*)')|(\d+\.?\d*)|([a-zA-Z_]\w*(?:\.\w+)*)|([+\-*/])|(,)|(\()|(\))|(\s+)/y;

/** `{field}` / `{relation.field}` 참조 */
export const TEMPLATE_FIELD_PATTERN = /\{([\w.]+)\}/g;

/** 산술 수식에서 `{field}` → `field` (서버 `_normalize_expr`)
 * @param expr - 값을 계산할 식 열 표현식.
 */
export function normalizeExpression(expr: string): string {
  return expr.replace(TEMPLATE_FIELD_PATTERN, "$1");
}

/** 수식·템플릿이 참조하는 필드 목록 (중복 제거, 등장 순)
 * @param expr - 값을 계산할 식 열 표현식.
 */
export function referencedFields(expr: string, type: VirtualColumnType = "number"): string[] {
  const seen = new Set<string>();
  if (type === "string") {
    for (const match of expr.matchAll(TEMPLATE_FIELD_PATTERN)) seen.add(match[1]!);
    return [...seen];
  }
  try {
    for (const token of tokenizeExpression(normalizeExpression(expr))) {
      if (token.type === "identifier") seen.add(token.value);
    }
  } catch {
    // 토큰화가 안 되는 식이면 참조도 없다 — 검증이 따로 이유를 만든다
  }
  return [...seen];
}

/** 수식을 토큰으로 나눈다. 인식할 수 없는 문자가 있으면 throw
 * @param expr - 값을 계산할 식 열 표현식.
 */
export function tokenizeExpression(expr: string): Token[] {
  const tokens: Token[] = [];
  let pos = 0;
  while (pos < expr.length) {
    TOKEN_PATTERN.lastIndex = pos;
    const match = TOKEN_PATTERN.exec(expr);
    if (!match || match.index !== pos) {
      throw fail("unknownChar", { char: expr[pos]!, pos });
    }
    if (match[1] !== undefined) {
      tokens.push({ type: "string_literal", value: match[1].slice(1, -1) });
    } else if (match[2] !== undefined) {
      tokens.push({ type: "number", value: match[2] });
    } else if (match[3] !== undefined) {
      const name = match[3];
      const upper = name.toUpperCase();
      if (upper in ALLOWED_FUNCTIONS && expr.slice(pos + name.length).trimStart().startsWith("(")) {
        tokens.push({ type: "function", value: upper });
      } else {
        tokens.push({ type: "identifier", value: name });
      }
    } else if (match[4] !== undefined) {
      tokens.push({ type: "operator", value: match[4] });
    } else if (match[5] !== undefined) {
      tokens.push({ type: "comma", value: "," });
    } else if (match[6] !== undefined) {
      tokens.push({ type: "lparen", value: "(" });
    } else if (match[7] !== undefined) {
      tokens.push({ type: "rparen", value: ")" });
    }
    pos += match[0].length;
  }
  if (tokens.length === 0) throw fail("empty");
  return tokens;
}

/**
 * 안전한 필드 경로인가 — 빈 세그먼트·밑줄로 시작하는 세그먼트가 없어야 한다.
 * 서버가 무조건 거부하는 규칙이다 (`__class__` · `__proto__` 류 내부 경로 차단).
 */
export function isSafeIdentifier(name: string): boolean {
  return name.split(".").every((part) => part.length > 0 && !part.startsWith("_"));
}

function validateTokens(tokens: Token[], allowed: ReadonlySet<string> | null): void {
  let depth = 0;
  const funcStack: string[] = [];
  const funcArgCount: number[] = [];

  tokens.forEach((token, i) => {
    const prev = tokens[i - 1];
    switch (token.type) {
      case "identifier": {
        const known = allowed === null ? true : allowed.has(token.value);
        if (!isSafeIdentifier(token.value) || !known) {
          throw fail("unknownIdentifier", allowed ? { name: token.value, allowed: [...allowed].sort().join(", ") } : { name: token.value });
        }
        break;
      }
      case "function":
        if (!(token.value in ALLOWED_FUNCTIONS)) throw fail("unknownFunction", { name: token.value });
        break;
      case "string_literal": {
        const fn = funcStack[funcStack.length - 1];
        if (!fn) throw fail("literalOutsideFunction", { value: token.value });
        const value = token.value.toLowerCase();
        if (fn === "DATE_TRUNC" && !VALID_DATE_PRECISIONS.has(value)) {
          throw fail("invalidPrecision", { value: token.value, allowed: [...VALID_DATE_PRECISIONS].sort().join(", ") });
        }
        if (fn === "EXTRACT" && !VALID_EXTRACT_FIELDS.has(value)) {
          throw fail("invalidExtractField", { value: token.value, allowed: [...VALID_EXTRACT_FIELDS].sort().join(", ") });
        }
        break;
      }
      case "operator":
        if (!(token.value in OPERATOR_PRECEDENCE)) throw fail("unknownOperator", { op: token.value });
        break;
      case "lparen":
        depth += 1;
        if (prev?.type === "function") {
          funcStack.push(prev.value);
          funcArgCount.push(1);
        } else {
          funcStack.push("");
          funcArgCount.push(0);
        }
        break;
      case "rparen": {
        depth -= 1;
        if (depth < 0) throw fail("parenExtraClose");
        const fn = funcStack.pop();
        const count = funcArgCount.pop() ?? 0;
        if (fn) {
          const expected = ALLOWED_FUNCTIONS[fn]!.args;
          if (count !== expected) throw fail("functionArgs", { fn, expected });
        }
        break;
      }
      case "comma": {
        const fn = funcStack[funcStack.length - 1];
        if (!fn) throw fail("commaMisplaced");
        funcArgCount[funcArgCount.length - 1] = (funcArgCount[funcArgCount.length - 1] ?? 0) + 1;
        break;
      }
      default:
        break;
    }
  });
  if (depth > 0) throw fail("parenExtraOpen");
}

/**
 * Shunting-yard → 후위 표기. 구조 오류(피연산자 부족 등)는 여기서 드러난다.
 * 함수 호출은 `function` 토큰 하나로 접어 인자를 뒤에 둔다: `'month' col DATE_TRUNC`.
 */
function toPostfix(tokens: Token[]): Token[] {
  const output: Token[] = [];
  const stack: Token[] = [];
  for (const token of tokens) {
    switch (token.type) {
      case "number":
      case "identifier":
      case "string_literal":
        output.push(token);
        break;
      case "function":
        stack.push(token);
        break;
      case "comma":
        while (stack.length > 0 && stack[stack.length - 1]!.type !== "lparen") output.push(stack.pop()!);
        if (stack.length === 0) throw fail("commaMisplaced");
        break;
      case "operator": {
        const prec = OPERATOR_PRECEDENCE[token.value]!;
        while (stack.length > 0) {
          const top = stack[stack.length - 1]!;
          if (top.type === "operator" && OPERATOR_PRECEDENCE[top.value]! >= prec) output.push(stack.pop()!);
          else break;
        }
        stack.push(token);
        break;
      }
      case "lparen":
        stack.push(token);
        break;
      case "rparen": {
        while (stack.length > 0 && stack[stack.length - 1]!.type !== "lparen") output.push(stack.pop()!);
        if (stack.length === 0) throw fail("parenMismatch");
        stack.pop();
        if (stack.length > 0 && stack[stack.length - 1]!.type === "function") output.push(stack.pop()!);
        break;
      }
      default:
        break;
    }
  }
  while (stack.length > 0) {
    const top = stack.pop()!;
    if (top.type === "lparen") throw fail("parenMismatch");
    output.push(top);
  }
  return output;
}

/** 후위식이 값 하나로 닫히는지 — 평가 없이 스택 깊이만 센다 */
function checkPostfix(postfix: Token[]): void {
  let depth = 0;
  for (const token of postfix) {
    if (token.type === "operator") {
      if (depth < 2) throw fail("missingOperand", { op: token.value });
      depth -= 1;
    } else if (token.type === "function") {
      const args = ALLOWED_FUNCTIONS[token.value]!.args;
      if (depth < args) throw fail("functionArgs", { fn: token.value, expected: args });
      depth -= args - 1;
    } else {
      depth += 1;
    }
  }
  if (depth !== 1) throw fail("notSingleResult");
}

/**
 * 산술 수식 → 검증된 후위 토큰열. 평가기(`formulaColumns/evaluate.ts`)가 이것을 돌린다.
 * `allowed` 를 주면 식별자를 그 집합으로 제한한다. 문법 오류는 throw.
 */
export function compileExpression(expr: string, allowed: ReadonlySet<string> | null = null): Token[] {
  const tokens = tokenizeExpression(normalizeExpression(expr));
  validateTokens(tokens, allowed);
  const postfix = toPostfix(tokens);
  checkPostfix(postfix);
  return postfix;
}

function checkTemplate(expr: string, allowed: ReadonlySet<string> | null): void {
  if (!expr.trim()) throw fail("empty");
  const refs = referencedFields(expr, "string");
  if (refs.length === 0) throw fail("templateNoField");
  for (const field of refs) {
    if (!isSafeIdentifier(field) || (allowed && !allowed.has(field))) {
      throw fail("unknownTemplateField", allowed ? { name: field, allowed: [...allowed].sort().join(", ") } : { name: field });
    }
  }
}

/** 날짜를 내는 함수 — 식 열 종류(숫자·글자·참거짓)에 날짜가 없어 결과 칸이 늘 빈칸이 된다 */
const DATE_RESULT_FUNCTIONS = new Set(["DATE_TRUNC"]);

/** 맨 바깥 결과가 날짜인 식을 거절한다 — 조용히 빈 칸이 생기지 않고 카드에서 바로 알려 준다. 서버 검사와 같은 규칙 */
function checkResultNotDate(postfix: Token[]): void {
  const last = postfix[postfix.length - 1];
  if (last?.type === "function" && DATE_RESULT_FUNCTIONS.has(last.value)) {
    throw fail("dateResult", { fn: last.value });
  }
}

/**
 * 수식 검증. `fields` 를 주면 식별자를 그 목록으로 제한한다(서버의 모델 컬럼 검사와 같은 역할).
 * 주지 않으면 문법만 본다. 맨 바깥 결과가 날짜인 식(`DATE_TRUNC(...)`)은 거절한다 — 날짜 종류의 식 열은 아직 없다.
 *
 * @param expr - 값을 계산할 식 열 표현식.
 * @param options - 결과 타입과 참조 가능한 필드의 검증 제한.
 */
export function validateExpression(
  expr: string,
  options: { type?: VirtualColumnType; fields?: ReadonlyArray<VirtualColumnField | string> | ReadonlySet<string> } = {},
): ExpressionValidation {
  const { type = "number", fields } = options;
  const allowed: ReadonlySet<string> | null = !fields
    ? null
    : fields instanceof Set
      ? fields
      : new Set((fields as ReadonlyArray<VirtualColumnField | string>).map((f) => (typeof f === "string" ? f : f.key)));
  try {
    if (typeof expr !== "string") throw fail("empty");
    if (type === "string") checkTemplate(expr, allowed);
    else checkResultNotDate(compileExpression(expr, allowed));
    return { ok: true };
  } catch (error) {
    if (error instanceof ExpressionError) return { ok: false, message: error.message, code: error.code, params: error.params };
    return { ok: false, message: error instanceof Error ? error.message : String(error) };
  }
}
