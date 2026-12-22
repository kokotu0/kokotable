import { normalizeSearchText } from "../utils/compare";
import { isBlank } from "../utils/getValue";

/**
 * 텍스트 논리식 — `배추 ∨ ¬김치` 처럼 글리프로 항을 잇는다.
 * 백엔드 `TextLogicValue.parse` 와 문법이 같아야 한다 (어긋나면 서버가 400).
 */
export const OP_SYMBOLS = { or: "∨", and: "∧", not: "¬" } as const;

/** 항 수 상한 — 서버 파서와 같은 값. 초과하면 서버가 400 을 낸다 */
export const MAX_TEXT_LOGIC_TERMS = 20;

/** 텍스트 논리식의 항 하나 — 찾을 글(`text`)과 부정(`¬`) 여부. */
export interface TextLogicTerm {
  /** 비교에 사용할 검색 문자열. */
  text: string;
  /** 검색 결과를 부정할지 여부. */
  not: boolean;
}

/** `parseTextLogic` 의 결과 — 항을 잇는 방식(`or` ∨ · `and` ∧)과 항 목록. */
export interface ParsedTextLogic {
  /** 검색어를 OR 또는 AND로 결합하는 방식. */
  chain: "or" | "and";
  /** 파싱한 검색어와 부정 조건 목록. */
  terms: TextLogicTerm[];
}

/** 문자열에 논리식 글리프(∨ · ∧ · ¬)가 하나라도 있는지 본다.
 * @param value - 논리 검색 기호가 있는지 확인할 문자열.
 */
export function hasLogicGlyph(value: string): boolean {
  return (
    value.includes(OP_SYMBOLS.or) ||
    value.includes(OP_SYMBOLS.and) ||
    value.includes(OP_SYMBOLS.not)
  );
}

/**
 * 항 트림 — 백엔드 `TEXT_LOGIC_TRIM` 과 같은 공백 집합.
 * JS `\s` 에는 U+0085 · U+001C–U+001F 가 없고 Python `strip()` 은 U+FEFF 를 안 지운다.
 * 양끝이 같은 항을 보려면 합집합을 명시해야 한다.
 */
const TERM_TRIM_PATTERN = /^[\s\uFEFF\u0085\u001C-\u001F]+|[\s\uFEFF\u0085\u001C-\u001F]+$/g;

/** 논리식 항의 양끝 공백을 지운다 — 백엔드 `strip(TEXT_LOGIC_TRIM)` 과 같은 결과가 나오도록 U+FEFF · U+0085 · U+001C–U+001F 도 지운다.
 * @param text - 양끝 공백과 감싼 따옴표를 제거할 검색어.
 */
export function trimTerm(text: string): string {
  return text.replace(TERM_TRIM_PATTERN, "");
}

/**
 * 텍스트 논리식 문법 위반 — 서버 `TextLogicValue.parse` 의 `ValueError` 와 같은 자리 · 같은 문구다.
 * `message` 는 사유만 담는다. 열 이름을 붙인 화면용 오류는 `runClientQuery` 가 `FilterValueError` 로 감싼다.
 */
export class TextLogicError extends Error {
  constructor(reason: string) {
    super(reason);
    this.name = "TextLogicError";
  }
}

/**
 * 전송 문자열 → 논리식. 글리프가 없으면 `null`(평문), 문법이 어긋나면 `TextLogicError` 를 던진다.
 *
 * 백엔드 `TextLogicValue.parse` 와 검사 순서 · 사유 문구가 같다 — 서버는 같은 입력을 400 으로 거절하고,
 * 클라이언트 모드도 같은 사유로 조회 오류를 낸다(`runClientQuery`).
 *
 * @param value - 논리 검색어와 부정 조건으로 나눌 문자열.
 */
export function readTextLogic(value: string): ParsedTextLogic | null {
  if (!hasLogicGlyph(value)) return null;

  const hasOr = value.includes(OP_SYMBOLS.or);
  const hasAnd = value.includes(OP_SYMBOLS.and);
  if (hasOr && hasAnd) {
    throw new TextLogicError(
      `논리식에 '${OP_SYMBOLS.or}' 와 '${OP_SYMBOLS.and}' 를 섞을 수 없다 — 한 필터에서 하나만 쓴다`,
    );
  }

  const chain: "or" | "and" = hasAnd ? "and" : "or";
  const chainGlyph = hasAnd ? OP_SYMBOLS.and : OP_SYMBOLS.or;
  const rawTerms = value.split(chainGlyph);
  if (rawTerms.length > MAX_TEXT_LOGIC_TERMS) {
    throw new TextLogicError(
      `논리식의 항은 최대 ${MAX_TEXT_LOGIC_TERMS} 개까지 허용한다 (받은 항 수: ${rawTerms.length})`,
    );
  }

  const terms: TextLogicTerm[] = [];
  for (const rawTerm of rawTerms) {
    let text = trimTerm(rawTerm);
    if (text === "") {
      throw new TextLogicError(`논리식에 빈 항이 있다 — '${chainGlyph}' 를 선두·말단·연속으로 쓸 수 없다`);
    }
    const negated = text.startsWith(OP_SYMBOLS.not);
    if (negated) {
      text = trimTerm(text.slice(OP_SYMBOLS.not.length));
      if (text === "") throw new TextLogicError(`'${OP_SYMBOLS.not}' 뒤에 검색어가 없다`);
    }
    if (hasLogicGlyph(text)) {
      throw new TextLogicError(
        `항 중간에는 논리 글리프를 쓸 수 없다 — '${OP_SYMBOLS.not}' 는 항 선두에만 온다 (항: '${text}')`,
      );
    }
    terms.push({ text, not: negated });
  }
  return { chain, terms };
}

/**
 * 논리식 문법 위반의 사유 — 글리프가 없거나 문법이 맞으면 `undefined`. 입력창이 경고 문구로 쓴다.
 *
 * @param value - 검사할 입력 문자열.
 */
export function textLogicError(value: string): string | undefined {
  try {
    readTextLogic(value);
    return undefined;
  } catch (error) {
    if (error instanceof TextLogicError) return error.message;
    throw error;
  }
}

/**
 * 전송 문자열 → 논리식. 글리프가 없거나 문법이 어긋나면 `null` — 입력창처럼 사용자 텍스트를 잃지 않아야 하는 곳의 관대한 판.
 * 필터 판정(`matchText`)은 문법 위반을 평문으로 보지 않는다 — `readTextLogic` 을 쓴다.
 *
 * @param value - 논리 검색어와 부정 조건으로 나눌 문자열.
 */
export function parseTextLogic(value: string): ParsedTextLogic | null {
  try {
    return readTextLogic(value);
  } catch (error) {
    if (error instanceof TextLogicError) return null;
    throw error;
  }
}

/**
 * 항 하나의 매칭 — 백엔드 `TextFilter._apply_term` 과 의미를 맞춘다.
 *
 * - `fuzzy` 는 검색어와 셀 **양쪽 공백을 제거**하고 대소문자 무시 (DB "한 빛" ↔ 검색 "한빛")
 * - `equals`/`notEquals` 는 대소문자를 **구분한다** (SQL `column_str == value`)
 * - 나머지 부분일치 계열은 소문자 비교
 *
 * @param cellValue - 조건과 비교할 셀 값.
 * @param term - 논리 기호를 분리한 검색어 하나.
 * @param operator - 필터 값을 비교할 연산자.
 */
export function matchTextTerm(cellValue: unknown, term: string, operator: string): boolean {
  // NULL 은 SQL 3값 논리상 어떤 조건에도 걸리지 않는다 (부정 항은 결합부에서 처리)
  if (cellValue === null || cellValue === undefined) return false;
  const cell = String(cellValue);
  const lowerCell = cell.toLowerCase();
  const lowerTerm = term.toLowerCase();

  switch (operator) {
    case "fuzzy": {
      const needle = normalizeSearchText(term);
      // 공백만인 검색어는 정규화하면 빈 문자열이 된다. 서버 `create_fuzzy_conditions` 는
      // 이때 조건을 만들지 않고 `ILIKE '%  %'`(원문 그대로 contains) 로 폴백한다 —
      // 빈 needle 을 includes 하면 전행이 통과해 서버와 달라진다.
      if (needle === "") return lowerCell.includes(lowerTerm);
      return normalizeSearchText(cell).includes(needle);
    }
    case "equals":
      return cell === term;
    case "notEquals":
      return cell !== term;
    case "startsWith":
      return lowerCell.startsWith(lowerTerm);
    case "endsWith":
      return lowerCell.endsWith(lowerTerm);
    case "notContains":
      return !lowerCell.includes(lowerTerm);
    case "contains":
    default:
      return lowerCell.includes(lowerTerm);
  }
}

/**
 * `empty` 판정 — 백엔드는 NULL, 빈 문자열, 공백만 셋 다 "비어 있음"으로 본다.
 * 값이 false(문자열 "false"/"False"/"0" 포함)면 방향이 뒤집힌다.
 *
 * @param cellValue - 조건과 비교할 셀 값.
 * @param filterValue - 필터 입력으로 받은 조건 값.
 */
export function matchTextEmpty(cellValue: unknown, filterValue: unknown): boolean {
  const wantEmpty = !(
    filterValue === false ||
    filterValue === "false" ||
    filterValue === "False" ||
    filterValue === "0"
  );
  const empty = isBlank(cellValue);
  return wantEmpty ? empty : !empty;
}

/**
 * 텍스트 필터 전체 — 논리식이면 항별로 매칭 후 결합한다.
 * 서버 `TextFilter.apply` 와 같은 순서: 글리프 파싱 -> 항별 조건 -> or/and 결합.
 * 논리식 문법이 어긋나면 `TextLogicError` 를 던진다 — 서버가 400 을 내는 입력을 평문으로 읽지 않는다.
 *
 * @param cellValue - 조건과 비교할 셀 값.
 * @param filterValue - 필터 입력으로 받은 조건 값.
 * @param operator - 필터 값을 비교할 연산자.
 */
export function matchText(cellValue: unknown, filterValue: unknown, operator: string): boolean {
  if (operator === "empty" || operator === "notEmpty") {
    // notEmpty 는 방향이 고정 — empty 에 false 를 준 것과 같다
    return operator === "notEmpty"
      ? matchTextEmpty(cellValue, false)
      : matchTextEmpty(cellValue, filterValue);
  }

  if (typeof filterValue !== "string") {
    return matchTextTerm(cellValue, String(filterValue ?? ""), operator);
  }

  const parsed = readTextLogic(filterValue);
  if (parsed === null) return matchTextTerm(cellValue, filterValue, operator);

  // NULL 셀은 부정 항으로도 살아나지 않는다 — 서버의 부정 조건이 NULL 을 걸러내는 것과 같다
  if (cellValue === null || cellValue === undefined) return false;

  const results = parsed.terms.map((term) => {
    const matched = matchTextTerm(cellValue, term.text, operator);
    return term.not ? !matched : matched;
  });
  return parsed.chain === "and" ? results.every(Boolean) : results.some(Boolean);
}
