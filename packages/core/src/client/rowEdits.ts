/**
 * 확정 콜백 없는 편집이 행 객체를 제자리에서 고쳤다고 알리는 통로.
 *
 * 렌더러는 행을 고쳐도 원본 배열의 참조가 그대로라, `useTableData` 의 거르기·정렬·쪽 자르기와
 * TanStack 의 행 모델(칸 값 캐시 포함)이 다시 계산되지 않는다. 렌더러가 고친 행을 알리면
 * 그 행을 가진 `useTableData` 가 다시 계산한다. 타입·공개 API 를 늘리지 않으려고 모듈 안의 구독으로 둔다.
 */
type Listener = (row: object) => void;

const listeners = new Set<Listener>();

export function notifyRowEdited(row: object): void {
  for (const listener of listeners) listener(row);
}

export function subscribeRowEdits(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
