import type { FilterOperator } from "../filters/operators";
import type { SearchState, SearchStatePatch } from "./search";

/**
 * `patchImmediate` 의 병합 — `columnFilterFns` 는 얕게 합치고 값이 undefined 인 키는 지운다.
 * 남겨 두면 `{ ...derived, ...fns }` 에서 컬럼 기본 연산자를 undefined 로 가린다
 */
export function applySearchStatePatch(state: SearchState, part: SearchStatePatch): SearchState {
  const { columnFilterFns: fnsPatch, ...rest } = part;
  const next: SearchState = { ...state, ...rest };
  if (fnsPatch) {
    const fns: Record<string, FilterOperator> = { ...state.columnFilterFns };
    for (const [id, op] of Object.entries(fnsPatch)) {
      if (op === undefined) delete fns[id];
      else fns[id] = op;
    }
    next.columnFilterFns = fns;
  }
  return next;
}
