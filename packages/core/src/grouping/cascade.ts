/**
 * 단계 필드를 가진 통합 열(`cascade({ levels })`)의 그룹 방식.
 *
 * - `"levels"`(기본): 단계마다 한 겹씩 — `[지역]` → `[시·도, 시·군]`. "경상북도" 아래 "안동시"
 * - `"leaf"`: 가장 깊은 단계 하나로 — `[지역]` → `[시·군]`. "경상북도 / 안동시" 가 한 그룹
 *
 * 요청의 `grouping` 만 단계 필드로 펴서 보내므로 계약은 그대로이고, 클라이언트 · 서버가 같은 키로 묶는다.
 * `"leaf"` 는 깊은 단계 값이 부모끼리 겹치지 않아야 한 그룹이 한 경로다(나무 필터와 같은 전제).
 */
import type { RowData } from "@tanstack/react-table";
import type { SelectOption, TableColumnDefs } from "../types/column";
import { columnKey } from "../columnFilters/deriveOperators";
import { flattenColumnDefs, selectOptionsOf } from "../columns/read";
import { cascadeLevelsOf } from "../columns/presets/cascade";
import type { LabelResolver } from "../columns/labels";

/** 통합 열의 그룹 방식 — 단계마다 한 겹(`levels`) 또는 가장 깊은 단계 하나(`leaf`) */
export type CascadeGrouping = "levels" | "leaf";

/** 고를 수 있는 그룹 방식 — 앞이 기본 */
export const CASCADE_GROUPINGS: readonly CascadeGrouping[] = ["levels", "leaf"];

/** 열 id → 단계 필드(두 단계 이상인 통합 열만). */
export function cascadeGroupLevels<T extends RowData>(columns: TableColumnDefs<T> | undefined): Map<string, string[]> {
  const result = new Map<string, string[]>();
  for (const column of flattenColumnDefs(columns ?? [])) {
    const id = columnKey(column);
    const levels = cascadeLevelsOf(column)?.map((level) => level.key).filter(Boolean);
    if (id && levels && levels.length > 1) result.set(id, levels);
  }
  return result;
}

/**
 * 요청에 싣는 그룹 키 — 통합 열은 방식에 따라 단계 필드로 편다. 펼 것이 없으면 같은 참조.
 * @param grouping - 화면의 그룹 기준(열 id).
 * @param levels - `cascadeGroupLevels` 결과.
 * @param modes - 열 id → 방식(없으면 `levels`).
 */
export function expandCascadeGrouping(
  grouping: string[], levels: ReadonlyMap<string, readonly string[]>, modes?: Readonly<Record<string, CascadeGrouping>>,
): string[] {
  if (levels.size === 0 || !grouping.some((id) => levels.has(id))) return grouping;
  const out: string[] = [];
  for (const id of grouping) {
    const fields = levels.get(id);
    const next = !fields ? [id] : modes?.[id] === "leaf" ? [fields[fields.length - 1]!] : fields;
    // 같은 필드를 두 번 묶지 않는다 — 단계 필드를 따로 묶은 열이 있어도 겹치지 않게
    for (const key of next) if (!out.includes(key)) out.push(key);
  }
  return out;
}

/**
 * 단계 필드 그룹 값의 라벨 — 통합 열 선택지(`parent` 로 이어진 것)에서 찾는다.
 * `leaf` 로 묶은 깊은 단계는 조상 라벨을 이어 "경상북도 / 안동시" 로 보인다.
 * @param base - 열 선택지 해석기(단계 필드가 아닌 키는 이쪽).
 * @param columns - 열 정의.
 * @param grouping - 화면의 그룹 기준(열 id).
 * @param modes - 열 id → 방식.
 */
export function cascadeGroupLabels<T extends RowData>(
  base: LabelResolver,
  columns: TableColumnDefs<T> | undefined,
  grouping: readonly string[],
  modes?: Readonly<Record<string, CascadeGrouping>>,
): LabelResolver {
  const levels = cascadeGroupLevels(columns);
  const owners = new Map<string, { column: string; depth: number; leaf: boolean }>();
  for (const id of grouping) {
    const fields = levels.get(id);
    if (!fields) continue;
    const leaf = modes?.[id] === "leaf";
    fields.forEach((key, depth) => { if (!owners.has(key)) owners.set(key, { column: id, depth, leaf: leaf && depth === fields.length - 1 }); });
  }
  if (owners.size === 0) return base;
  const byId = new Map(flattenColumnDefs(columns ?? []).map((column) => [columnKey(column), column] as const));
  return (key, value) => {
    const owner = owners.get(key);
    if (!owner) return base(key, value);
    const options = selectOptionsOf(byId.get(owner.column));
    if (!options || value === null || value === undefined) return base(key, value);
    const node = optionAtDepth(options, String(value), owner.depth);
    if (!node) return base(key, value);
    if (!owner.leaf) return node.label;
    const labels = [node.label];
    for (let parent = node.parent, depth = owner.depth - 1; parent !== undefined && depth >= 0; depth -= 1) {
      const up = optionAtDepth(options, parent, depth);
      if (!up) break;
      labels.unshift(up.label);
      parent = up.parent;
    }
    return labels.join(" / ");
  };
}

/**
 * "하나로"(`leaf`)를 쓰면 다른 부모의 같은 이름이 한 그룹으로 섞이는가 — 선택지에서 같은 값이 둘 이상의 부모 아래 있으면 참
 * (서울 › 중구 · 부산 › 중구). 요청은 말단 필드 하나로 묶으므로 이런 열은 단계별로만 묶는다. 선택지를 아직 모르면 거짓.
 * @param column - 통합 열 정의.
 */
export function cascadeLeafAmbiguous(column: Parameters<typeof selectOptionsOf>[0]): boolean {
  const parents = new Map<string, Set<string>>();
  for (const option of selectOptionsOf(column) ?? []) {
    if (option.parent === undefined || option.parent === null) continue;
    const value = String(option.value);
    const set = parents.get(value) ?? new Set<string>();
    set.add(String(option.parent));
    parents.set(value, set);
    if (set.size > 1) return true;
  }
  return false;
}

/** 값이 같은 선택지가 여러 단계에 있으면 깊이가 맞는 것 — 깊이는 `parent` 를 따라 센다 */
function optionAtDepth(options: readonly SelectOption[], value: string, depth: number): SelectOption | undefined {
  const matches = options.filter((option) => option.value === value);
  if (matches.length <= 1) return matches[0];
  const depthOf = (option: SelectOption) => {
    let d = 0;
    for (let parent = option.parent; parent !== undefined && d < 10; d += 1) {
      parent = options.find((o) => o.value === parent)?.parent;
    }
    return d;
  };
  return matches.find((option) => depthOf(option) === depth) ?? matches[0];
}
