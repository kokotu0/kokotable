import type { RowData } from "@tanstack/react-table";
import type { SelectOption, TableColumnDefs } from "../types/column";
import type { ColumnFilterEntry } from "../contract";
import { ALL_FILTER_VALUE } from "../filters/list";
import { columnKey } from "./deriveOperators";
import { flattenColumnDefs, selectOptionsOf } from "../columns/read";
import { dependentFilterOf } from "./dependentFilter";
import { cascadeItemsOf } from "../columns/options";

/** 컬럼 id → 상위 선택으로 좁혀진 선택지 */
export type CascadeOptionMap = Map<string, SelectOption[]>;

function filterValueOf(filters: ColumnFilterEntry[], id: string): unknown {
  return filters.find((f) => f?.id === id)?.value;
}

/** 필터 값에서 고른 값들을 글자로 뽑는다('전체' 는 뺌). 비었으면 null */
function selections(value: unknown): Set<string> | null {
  if (value === null || value === undefined || value === "") return null;
  const list = (Array.isArray(value) ? value : [value])
    .filter((v) => v !== null && v !== undefined && v !== "" && v !== ALL_FILTER_VALUE)
    .map(String);
  return list.length > 0 ? new Set(list) : null;
}

/** 원래 선택지에 "전체" 센티널이 있었으면 좁힌 목록에도 유지한다 */
function keepAllSentinel(original: SelectOption[] | undefined, narrowed: SelectOption[]): SelectOption[] {
  const all = original?.find((option) => option.value === ALL_FILTER_VALUE);
  return all ? [all, ...narrowed] : narrowed;
}

/**
 * 상위 필터 값에 따라 하위 컬럼의 선택지를 좁힌다 — `options: cascade({ dependsOn, items })` 열.
 * 항목의 `parent` 가 상위 열에서 고른 값(글자로 비교 — 필터 값은 글자로 실린다)인 것만 남긴다.
 *
 * **상위가 안 골라졌으면 빈 목록**이다. 전체를 보여 주면 상위와 무관한 값을 고를 수
 * 있게 되고, 그렇게 만들어진 조합은 서버에서 0건이 된다. 항목을 아직 불러오는 중이면 건너뛴다.
 */
export function resolveCascadeOptions<T extends RowData>(
  columns: TableColumnDefs<T>,
  filters: ColumnFilterEntry[],
): CascadeOptionMap {
  const map: CascadeOptionMap = new Map();

  for (const column of flattenColumnDefs(columns)) {
    const id = columnKey(column);
    if (!id) continue;
    const dependent = dependentFilterOf(column);
    if (!dependent) continue;
    const items = cascadeItemsOf(dependent.items);
    if (!items) continue;
    const declared = selectOptionsOf(column);

    const parent = selections(filterValueOf(filters, dependent.dependsOn));
    if (parent === null) {
      map.set(id, keepAllSentinel(declared, []));
      continue;
    }
    const narrowed = items
      .filter((item) => item.parent !== null && item.parent !== undefined && parent.has(String(item.parent)))
      .map((item) => {
        // 계층 체인이 있으면 그걸 보여 준다 — 같은 이름의 하위가 여럿일 때 구분된다
        const chain = (item as { ancestorChain?: string }).ancestorChain;
        return { label: chain || item.label, value: String(item.value) };
      });
    map.set(id, keepAllSentinel(declared, narrowed));
  }

  return map;
}

/**
 * 상위가 바뀌어 더 이상 고를 수 없게 된 하위 **값**을 걷어낸다.
 *
 * 안 걷어내면 화면에는 없는 값이 조건으로 남아 조용히 0건이 된다.
 * 값 단위로 거른다 — 고른 둘 중 하나만 무효가 됐다고 조건을 통째로 버리면 결과가 조용히
 * **넓어져서**, 막으려던 것과 같은 크기의 사고가 반대 방향으로 난다.
 * 남는 값이 없을 때만 그 필터를 버린다(빈 목록은 뜻이 모호하다).
 * 선택지가 **비어 있으면 건너뛴다** — 선택지가 아직 안 실린 상태일 수 있어서,
 * 그때 지우면 사용자가 고른 조건이 로딩 타이밍 때문에 날아간다.
 */
export function pruneCascadeValues(
  filters: ColumnFilterEntry[],
  options: CascadeOptionMap,
): ColumnFilterEntry[] {
  if (options.size === 0) return filters;

  /** 살아남은 값 — 배열이면 걸러진 배열, 스칼라면 그대로. `undefined` 면 남은 것이 없다 */
  const kept = new Map<string, unknown>();
  for (const [id, valid] of options) {
    if (valid.length === 0) continue;
    const current = filterValueOf(filters, id);
    if (current === null || current === undefined || current === "") continue;

    const allowed = new Set(valid.map((option) => option.value));
    if (Array.isArray(current)) {
      const survivors = current.filter((value) => allowed.has(String(value)));
      if (survivors.length !== current.length) kept.set(id, survivors.length > 0 ? survivors : undefined);
      continue;
    }
    if (!allowed.has(String(current))) kept.set(id, undefined);
  }

  if (kept.size === 0) return filters;
  return filters.flatMap((entry) => {
    if (!kept.has(entry.id)) return [entry];
    const survivors = kept.get(entry.id);
    return survivors === undefined ? [] : [{ ...entry, value: survivors }];
  });
}
