import type { PivotColumnRef, PivotSort, PivotSpec } from "kokotable";
import type { SortSource } from "kokotable/engine";

/** 정렬할 수 있는 머리 하나 — 값 열이면 `valueKey`, 합계면 `leafKey` 가 없다. 행 이름 머리는 둘 다 없다. */
export interface PivotSortTarget {
  valueKey?: string;
  leafKey?: string;
  column?: PivotColumnRef;
  /** 단계마다 열을 나눈 표에서 그 단계의 축 */
  axis?: string;
}
type RowSort = NonNullable<PivotSpec["rowSort"]>;
type Entry = PivotSort & { leafKey?: string };

const refKey = (ref: Record<string, unknown> | undefined) => ref && JSON.stringify(Object.keys(ref).sort().map(name => [name, ref[name]]));
function matches(entry: Entry, target: PivotSortTarget): boolean {
  if (entry.valueKey !== target.valueKey || entry.axis !== target.axis) return false;
  if (target.leafKey === undefined) return entry.leafKey === undefined && !entry.column;
  // 단일 정렬은 이미 현재 열 키로 복원했다. 경로만 저장하는 다중 정렬에서만 좌표를 비교한다.
  if (entry.leafKey !== undefined) return entry.leafKey === target.leafKey;
  return !!entry.column && refKey(entry.column) === refKey(target.column);
}

/**
 * 하나뿐인 정렬은 `rowSort`, 여러 개나 단계 정렬은 `prioritySort` 로 적는다 — 설정 패널과 서버가 읽는 꼴 그대로다.
 * `rowSort` 는 `leafKey` 로 열을 가리키므로, 열은 있는데 그 키를 모르면 `prioritySort` 에 둔다.
 */
export function pivotSortPatch(entries: Entry[]): Pick<PivotSpec, "rowSort" | "prioritySort"> {
  if (!entries.length) return { rowSort: undefined, prioritySort: undefined };
  const [only] = entries;
  if (entries.length === 1 && !only!.axis && (!only!.column || only!.leafKey !== undefined)) return { rowSort: only as RowSort, prioritySort: undefined };
  return { rowSort: undefined, prioritySort: entries.filter(entry => entry.leafKey === undefined || entry.column).map(({ leafKey: _leaf, ...entry }) => entry) };
}

/**
 * 피벗의 행 정렬을 일반 표의 정렬 소스로 — 머리 누름 · Shift+누름 · 열 메뉴가 같은 규칙으로 움직인다.
 * 값은 큰 것부터, 이름은 앞 글자부터 시작해 반대 방향, 해제 순서로 돈다.
 */
export function pivotSortSource({ spec, applied, targets, refs, multi, write }: {
  /** 현재 표시한 값과 무관하게 전체 결과에서 저장할 수 있는 열 경로 */
  refs?: ReadonlyMap<string, PivotColumnRef>;
  spec?: PivotSpec;
  /** 결과를 센 정렬. 명세를 모를 때 쓴다 */
  applied?: PivotSpec["rowSort"];
  targets: ReadonlyMap<string, PivotSortTarget>;
  multi: boolean;
  write?: (entries: Entry[]) => void;
}): SortSource {
  const single = spec?.rowSort ?? applied;
  const entries: Entry[] = spec?.prioritySort?.length ? spec.prioritySort : single ? [single as Entry] : [];
  const indexOf = (id: string) => {
    const target = targets.get(id);
    return target ? entries.findIndex(entry => matches(entry, target)) : -1;
  };
  const idOf = (entry: Entry) => {
    for (const [id, target] of targets) if (matches(entry, target)) return id;
    return JSON.stringify(entry);
  };
  // 이전 날짜 열처럼 단일 정렬로만 복원 가능한 기준은 Shift로 추가할 때도 잃지 않는다.
  const leaf = entries.length === 1 ? entries[0]?.leafKey : undefined;
  const singleOnly = leaf !== undefined && !refs?.has(leaf);
  return {
    multi: multi && !singleOnly,
    getSort: () => entries.map(entry => ({ id: idOf(entry), desc: entry.direction === "desc" })),
    getColumnSort: id => {
      const index = indexOf(id);
      return index < 0 ? null : { desc: entries[index]!.direction === "desc", index };
    },
    toggleSort: (id, options = {}) => {
      const target = targets.get(id);
      if (!target || !write || (options.multi && singleOnly)) return;
      const at = indexOf(id);
      const first = target.valueKey === undefined ? "asc" : "desc";
      const opposite = first === "asc" ? "desc" : "asc";
      const direction = options.desc !== undefined ? options.desc ? "desc" : "asc"
        : at < 0 ? first : entries[at]!.direction === first ? opposite : undefined;
      const entry: Entry[] = direction ? [{ ...target, direction }] : [];
      const index = at < 0 ? entries.length : at;
      write(options.multi && multi ? [...entries.slice(0, index), ...entry, ...entries.slice(index + 1)] : entry);
    },
    clearSort: id => write?.(id === undefined ? [] : entries.filter((_, i) => i !== indexOf(id))),
  };
}
