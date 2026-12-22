import type { RowData } from "@tanstack/react-table";
import type { TableColumnDefs } from "../types/column";

/** 선언 트리의 잎 id 를 모은다 — 묶음 노드(`columns` 가 있는 것)는 건너뛴다 */
function leafIdsOf<T extends RowData>(defs: TableColumnDefs<T>, into: Set<string>): void {
  for (const def of defs) {
    const children = (def as { columns?: unknown }).columns;
    if (Array.isArray(children) && children.length > 0) {
      leafIdsOf(children as TableColumnDefs<T>, into);
      continue;
    }
    const id = (def as { id?: string }).id;
    if (id) into.add(id);
  }
}

/**
 * 머리만 묶은 선언 트리에 **평탄한 목록에만 있는 열**을 되돌려 끼운다.
 *
 * 다단 헤더의 선언 규칙은 "잎은 평탄하게 `columns` 로, 묶음 노드는 `tableOptions.columns` 로만" 이다.
 * 그런데 TanStack 에 넘길 때 `tableOptions` 가 `columns` 를 **통째로** 덮으므로, 렌더러가 끼워 넣는
 * 표시 전용 열(번호·선택·확장·행 액션)과 묶음 선언에서 빠뜨린 열이 **조용히 사라진다**.
 * 화면에서는 "묶음 머리를 켰더니 체크박스와 행 액션이 없다" 로 나타난다.
 *
 * 되돌리는 자리는 평탄한 목록의 순서를 따른다:
 * - 선언 트리의 첫 잎보다 **앞**에 있던 것 → 맨 앞에(번호·선택·확장이 여기 온다)
 * - 마지막 잎보다 **뒤** → 맨 뒤에(행 액션이 여기 온다)
 * - 가운데 → 다음 잎을 품은 최상위 블록 **바로 앞**에
 *
 * 선언 트리에만 있는 열은 건드리지 않는다 — 묶음 노드 자체가 그런 모양이다.
 */
export function mergeDeclaredTree<T extends RowData>(
  flat: TableColumnDefs<T>,
  declared: TableColumnDefs<T>,
): TableColumnDefs<T> {
  const declaredLeaves = new Set<string>();
  leafIdsOf(declared, declaredLeaves);
  if (declaredLeaves.size === 0) return declared;

  // 평탄한 목록에만 있는 열이 없으면 선언 트리를 그대로 쓴다 — 가장 흔한 길이다
  const missing = flat.filter((def) => {
    const id = (def as { id?: string }).id;
    return !!id && !declaredLeaves.has(id);
  });
  if (missing.length === 0) return declared;

  /** 최상위 블록마다 그 안의 잎 id — 가운데 열을 어느 블록 앞에 끼울지 가린다 */
  const blockLeaves = declared.map((def) => {
    const ids = new Set<string>();
    leafIdsOf([def] as TableColumnDefs<T>, ids);
    return ids;
  });

  const out: TableColumnDefs<T> = [];
  let block = 0;
  const flush = (upto: number) => { while (block < upto) out.push(declared[block++]!); };

  for (const def of flat) {
    const id = (def as { id?: string }).id;
    if (id && declaredLeaves.has(id)) {
      // 이 잎을 품은 블록까지 먼저 쏟아낸다
      const owner = blockLeaves.findIndex((ids) => ids.has(id));
      if (owner >= 0) flush(owner + 1);
      continue;
    }
    if (id) out.push(def);
  }
  flush(declared.length);
  return out;
}
