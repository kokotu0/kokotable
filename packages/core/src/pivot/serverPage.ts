import { axisKeyOf, contractAggOf, valueKeyOf } from "./axes";
import { pivotSpecAtDepth, type PivotSpec } from "./runClientPivot";
import { serverPivotResultFromLong, type ServerPivotLongOptions, type ServerPivotLongResponse } from "./serverPivot";
import type { PivotPage } from "./usePagedPivot";

function invalid(reason: string): never {
  throw new Error(`[kokotable] pivot: ${reason}`);
}

/** SQL에서 먼저 쪽을 나누거나 일부 칸만 보내면 전체 기준의 조건과 순위를 계산할 수 없다. */
function checkFacts(response: ServerPivotLongResponse, spec: PivotSpec) {
  const { facts, dimensions, total_row_groups, total_source_rows } = response;
  if (total_row_groups != null) invalid("group_pagination 없이 전체 그룹을 요청하세요.");
  if (!Array.isArray(facts) || !Array.isArray(dimensions) || !Array.isArray(response.values_meta)) {
    invalid("전체 long 응답이 필요합니다.");
  }
  const [rows, columns] = spec.axes.map(axis => axis.map(axisKeyOf));
  const names = [...rows, ...columns];
  const unseen = new Map(dimensions.map(d => [d.source, new Set(d.values.map(v => v.raw))]));
  if (unseen.size !== dimensions.length || new Set(names).size !== names.length ||
      unseen.size !== names.length || names.some(name => !unseen.has(name))) {
    invalid("응답의 축이 명세와 다르거나 중복됩니다.");
  }
  const keys = spec.values.map(valueKeyOf);
  if (new Set(keys).size !== keys.length || keys.includes("__proto__")) invalid("집계 값 키가 올바르지 않거나 중복됩니다.");

  const required = new Set<string>();
  let subtotals = facts.some(f => f.rolled_up?.length);
  const having = spec.having?.filter(h => h.valueKey === undefined) ?? [];
  for (const item of [...spec.values.filter(v => !v.ratio), ...having]) {
    const agg = contractAggOf(item.agg);
    if (agg === "COUNT_DISTINCT") subtotals = true;
    // 여러 칸을 합칠 때 평균의 평균이 아니라 원본의 가중 평균이 필요하다.
    for (const fn of agg === "AVG" ? [agg, "SUM", "COUNT"] : [agg]) required.add(`${item.source}@@${fn}`);
  }

  const leaves = new Set<string>();
  const rolled = new Set<string>();
  const parents = new Set<string>();
  for (const { dim_values: dims, values, rolled_up = [] } of facts) {
    if (!dims || !values || !Array.isArray(rolled_up)) invalid("피벗 칸이 올바르지 않습니다.");
    for (const key of required) {
      if (values[key] !== null && !Number.isFinite(values[key])) invalid(`집계 값 ${key}이 없거나 올바르지 않습니다.`);
    }
    const folded = new Set(rolled_up);
    if (folded.size !== rolled_up.length || folded.size + Object.keys(dims).length !== names.length) {
      invalid("피벗 칸의 축이 누락되었거나 중복됩니다.");
    }
    const read = (name: string) => {
      if (!Object.hasOwn(dims, name) || dims[name] === undefined) invalid(`피벗 칸에 축 ${name}이 없습니다.`);
      if (!folded.size) unseen.get(name)!.delete(dims[name]);
      return dims[name];
    };
    const prefix = (axis: string[]) => {
      const kept = axis.filter(name => !folded.has(name));
      if (kept.some((name, i) => name !== axis[i])) invalid("소계의 축 순서가 올바르지 않습니다.");
      return kept.map(read);
    };
    const row = prefix(rows), column = prefix(columns);
    const set = folded.size ? rolled : leaves;
    const key = JSON.stringify([row, column]);
    if (set.has(key)) invalid("같은 피벗 칸이나 소계가 중복됩니다.");
    set.add(key);
    // 네 백엔드 모두 행·열 앞부분의 모든 조합을 보낸다. 각 칸에서 한 단계씩 접으면 총계까지 빠짐없이 확인된다.
    if (subtotals && row.length) parents.add(JSON.stringify([row.slice(0, -1), column]));
    if (subtotals && column.length) parents.add(JSON.stringify([row, column.slice(0, -1)]));
  }
  if (total_source_rows != null && (!Number.isSafeInteger(total_source_rows) || total_source_rows < 0 ||
      (total_source_rows > 0 && !leaves.size) || (names.length && leaves.size > total_source_rows))) {
    invalid("전체 피벗 칸과 원본 행 수가 맞지 않습니다.");
  }
  for (const values of unseen.values()) if (values.size) invalid("축 값에 해당하는 피벗 칸이 없습니다.");
  for (const key of parents) if (!rolled.has(key)) invalid("소계 또는 총계가 누락되었습니다.");
  if (parents.size !== rolled.size) invalid("피벗 칸에 대응하지 않는 소계가 있습니다.");
}

/**
 * 앱 서버에서 `toServerSpec(pivotSpecAtDepth(spec))`로 받은 전체 long 응답을 `usePagedPivot`의 한 쪽으로 바꾼다.
 * 조건 · 순위 · 정렬 · 합계는 전체에서 계산하고 첫 행 축의 그룹만 자른다. `page`는 0부터다.
 */
export function serverPivotPageFromLong<T = unknown>(
  response: ServerPivotLongResponse,
  spec: PivotSpec,
  options: ServerPivotLongOptions<T> & { page: number; pageSize: number },
): PivotPage {
  const { page, pageSize } = options;
  const start = page * pageSize;
  if (!Number.isSafeInteger(page) || page < 0 || !Number.isSafeInteger(pageSize) || pageSize < 1 || !Number.isSafeInteger(start)) {
    throw new RangeError("[kokotable] pivot: page는 0 이상의 정수, pageSize는 양의 정수여야 합니다.");
  }
  const request = pivotSpecAtDepth(spec);
  checkFacts(response, request);
  const result = serverPivotResultFromLong(response, request, options);
  if (result.droppedColumns) invalid("피벗 열이 잘렸습니다. maxPivotValues를 늘리세요.");
  const groupCount = result.rows.length;
  // 조회 중 그룹이 줄었을 때도 전체 수를 돌려줘야 usePagedPivot이 첫 쪽으로 돌아간다.
  return { groupCount, result: { ...result, rows: result.rows.slice(start, start + pageSize) } };
}
