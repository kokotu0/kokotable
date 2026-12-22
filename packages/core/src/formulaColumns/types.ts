/**
 * 식 열 하나의 정의 — 서버(클라이언트 모드는 표 엔진)가 평가할 식 `expr`(필드는 `{key}` 꼴)과 값 타입. 요청 `virtualColumns` 에 슬롯 이름을 키로 실린다.
 * `type` 을 빼면 `"number"` 로 본다.
 */
export interface VirtualColumnSpec {
  /** 식 열의 계산식 또는 문자열 템플릿. */
  expr: string;
  /** 식 열 결과의 값 타입. */
  type?: "number" | "string" | "boolean";
}
