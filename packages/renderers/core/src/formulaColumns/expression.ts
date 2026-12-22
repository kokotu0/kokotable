/**
 * 식 열 수식 — 클라이언트 검증·평가.
 *
 * 문법(토큰화·검증)은 core `formulaColumns/expression.ts` 에 있다 — URL·프리셋에서 들어온 식을
 * 거르는 core `sanitizeSearchState` 와 편집 다이얼로그가 **같은 규칙**을 써야 하기 때문이다.
 * 여기서는 그것과 core 의 평가기(`formulaColumns/evaluate.ts`)를 다시 내보내고(공개 API 는 그대로), 오류 문구 번역 · 읽기 문구를 둔다.
 *
 * 1. 산술 수식 (`number` / `boolean`): 식별자 · 숫자 · `+ - * /` · 괄호 ·
 *    함수 `DATE_TRUNC('month', col)` / `EXTRACT('year', col)`.
 *    컬럼 참조는 `{column}` 으로 통일한다 (서버가 `{x}` → `x` 로 정규화한다).
 * 2. 문자열 템플릿 (`string`): `"{product} / {option}"` — `{field}` 참조가 하나 이상 있어야 한다.
 */
import {
  TEMPLATE_FIELD_PATTERN,
  type VirtualColumnField,
  type ExpressionValidation, type ExpressionErrorCode, type ExpressionErrorParams,
} from "../../../../core/src/formulaColumns/expression";

export {
  TEMPLATE_FIELD_PATTERN, normalizeExpression, referencedFields, tokenizeExpression, validateExpression,
} from "../../../../core/src/formulaColumns/expression";
export type {
  VirtualColumnType, VirtualColumnField, ExpressionValidation, TokenType, Token,
  ExpressionErrorCode, ExpressionErrorParams,
} from "../../../../core/src/formulaColumns/expression";

/**
 * 검사 결과의 오류 문구를 화면 언어로 바꾼다 — 코어가 실은 `code` · `params` 가 있으면 `format`(보통
 * `labels.ui.virtualColumnExpressionError`)으로 다시 만들고, 없으면(앱이 준 검사 · 이름 오류) 그대로 둔다.
 */
export function localizeExpressionValidation<T extends ExpressionValidation>(
  check: T,
  format: (code: ExpressionErrorCode, params: ExpressionErrorParams) => string,
): T {
  if (check.ok || !check.code) return check;
  return { ...check, message: format(check.code, check.params ?? {}) };
}

// 평가는 core 에 있다 — 클라이언트 모드 엔진이 같은 평가기로 식 열 값을 얹는다
export {
  applyVirtualColumns, evaluateExpression, evaluateTemplate, evaluateVirtualColumn,
} from "../../../../core/src/formulaColumns/evaluate";

/** 수식의 `{key}` / `key` 를 컬럼 헤더로 바꿔 사람이 읽을 형태로 만든다 (카드·미리보기용)
 * @param expr - 값을 계산할 식 열 표현식.
 * @param fields - 표현식에서 참조할 수 있는 필드 목록.
 */
export function describeExpression(expr: string, fields: ReadonlyArray<VirtualColumnField>): string {
  const byKey = new Map(fields.map((f) => [f.key, f.header] as const));
  const withBraces = expr.replace(TEMPLATE_FIELD_PATTERN, (whole, key: string) => byKey.get(key) ?? whole);
  // 괄호 없이 쓴 식별자도 치환한다 — 긴 키부터 바꿔야 접두 충돌이 없다.
  // 치환값은 함수로 넘긴다 — 헤더에 든 `$&`·`$'` 가 치환 패턴으로 해석되지 않게
  const sorted = [...byKey.entries()].sort((a, b) => b[0].length - a[0].length);
  let result = withBraces;
  for (const [key, header] of sorted) {
    result = result.replace(new RegExp(`(?<![\\w.{])${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w.}])`, "g"), () => header);
  }
  return result;
}
