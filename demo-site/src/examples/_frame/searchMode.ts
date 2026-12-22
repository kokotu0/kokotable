import { useLayoutEffect, useRef } from "react";
import type { SearchMode } from "../../../../packages/core/src/defaults";
import type { TableDefinition } from "../../../../packages/core/src/definition/types";
import type { TableSearch } from "kokotable/engine";

/**
 * 데모 설정의 '필터 적용' 을 정의에 얹는다 — 예제가 `search.mode` 를 적었든 안 적었든 이 값이 이긴다.
 * 지연(`debounceMs`) 같은 나머지 검색 옵션은 예제의 것을 그대로 둔다.
 */
export function withSearchMode<D extends Pick<TableDefinition<any>, "search">>(definition: D, mode: SearchMode): D {
  if (definition.search?.mode === mode) return definition;
  return { ...definition, search: { ...definition.search, mode } };
}

/**
 * 검색 단추에서 자동으로 바꿀 때 아직 적용하지 않은 입력이 있으면 한 번 적용한다.
 * 자동에서 검색 단추로 바꿀 때는 적용된 조건을 그대로 두고 아무것도 보내지 않는다.
 */
export function useApplyDraftWhenAuto(search: TableSearch<any>): void {
  const previous = useRef(search.searchMode);
  useLayoutEffect(() => {
    if (previous.current === search.searchMode) return;
    previous.current = search.searchMode;
    if (search.searchMode === "auto") {
      if (search.isDirty) search.apply();
    } else if (search.pendingApply) {
      // 대기 중인 타이머만 끄는 공개 API가 없어 reset과 두 상태의 복원을 한 번에 처리한다.
      search.reset();
      search.setParams(search.params);
      search.setDraft(search.draft);
    }
  }, [search]);
}
