import type { FieldErrors } from "../../../../core/src/types/data";

/** 셀 하나의 검증 오류 상태 — `getCellError` 가 돌려주며, 오류가 있으면 `hasError` 가 참이고 `message` 에 문구가 담긴다. */
export interface CellErrorInfo {
  /** 해당 셀에 오류가 있는지 여부. */
  hasError: boolean;
  /** 셀에 표시할 오류 메시지. */
  message?: string;
}

/** `fieldErrors[rowId][columnId]` 를 읽는다. `rowId` 는 TanStack `row.id`(표의 행 id)다
 * @param fieldErrors - 행 id → 열 id → 오류 지도.
 * @param rowId - 오류를 찾을 행 ID.
 * @param columnId - 대상 열의 ID.
 */
export function getCellError(
  fieldErrors: FieldErrors, rowId: string, columnId: string,
): CellErrorInfo {
  const cellError = fieldErrors?.[rowId]?.[columnId];
  if (!cellError) return { hasError: false };
  const message = typeof cellError === "object" && "message" in cellError
    ? (cellError as { message?: string }).message
    : undefined;
  return { hasError: true, message };
}

/** 칸 하나의 상태 키 — 기다리는 확정·확정 오류
 * @param rowId - 행 ID.
 * @param columnId - 열 ID.
 */
export function cellStateKey(rowId: string, columnId: string): string {
  return `${rowId}\u0000${columnId}`;
}
