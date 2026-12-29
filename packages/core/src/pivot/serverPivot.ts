import { finishPivot } from "./finishPivot";
import { createLabelResolver, type LabelResolver } from "../columns/labels";
import type {
  PivotAggFunc, PivotAxisNode, PivotColumnSpec, PivotHaving, PivotResult, PivotRowNode, PivotSpec,
} from "./runClientPivot";
import { pivotSegment, PIVOT_SEPARATOR, pivotAxisLabel, axisKeyOf, contractAggOf, valueKeyOf } from "./axes";
import { allPivotNode, pivotSpecAtDepth, samePivotValue, splitPivotPath } from "./runClientPivot";
import { compareValues } from "../utils/compare";
import type { BucketLabel } from "../grouping/transforms";

/**
 * 백엔드의 피벗 응답.
 *
 * 서버는 **평평한 행**과 **컬럼 메타 트리**를 준다. 행에는 축 컬럼 값과
 * `채널|1월` 처럼 합쳐진 피벗 키가 한 객체에 섞여 있다.
 */
export interface ServerPivotResponse {
  /** 평평한 결과 행 — 축 값 + 피벗 키가 한 객체에 섞여 있다 */
  data: Array<Record<string, unknown>>;
  /** 열 축 메타 트리 */
  columns: ServerPivotColumn[];
  /** 행 축 컬럼명 (상위 → 하위) */
  rowKeys?: string[];
  /** 값 키 (`payment_amount_SUM` 등) */
  valueKeys?: string[];
  /** 전체 행 수 등 서버 응답 메타데이터. */
  meta?: { total_count?: number | null } | null;
}

export interface ServerPivotColumn {
  key: string;
  label: string;
  /** `row` = 행 축 컬럼, `value` = 집계 값, `group` = 열 축 그룹 */
  type?: "row" | "value" | "group";
  columns?: ServerPivotColumn[];
}

/** `serverPivotResult` 의 옵션 — 축 값 라벨 바꾸기·값 키·행 순서를 정한다. */
export interface ServerPivotOptions {
  /** 축 값 → 라벨. 선택지 값 를 이름으로 바꿀 때 쓴다 */
  labelOf?: LabelResolver;
  /** 값 키. 미지정이면 응답의 `valueKeys`, 그것도 없으면 첫 leaf 에서 유추 */
  valueKeys?: string[];
  /**
   * 행 순서. `"value"`(기본) 는 클라이언트 피벗과 같이 축 값 오름차순·NULL 맨 뒤,
   * `"response"` 는 응답에 나온 순서 그대로 — 서버가 `sort` 로 집계값 순서를 정해 보냈을 때 쓴다.
   * @default "value"
   */
  rowOrder?: "value" | "response";
}

const isEmptyValue = (value: unknown): boolean => value === null || value === undefined;

/** 클라이언트 피벗의 축 순서와 같은 비교 — 값 오름차순, NULL 은 뒤 */
function compareAxisValues(a: unknown, b: unknown): number {
  const aNull = isEmptyValue(a);
  const bNull = isEmptyValue(b);
  if (aNull || bNull) return aNull && bNull ? 0 : aNull ? 1 : -1;
  return compareValues(a, b);
}

function orderBuckets<B extends { value: unknown }>(buckets: B[], order: "value" | "response"): B[] {
  return order === "response" ? buckets : [...buckets].sort((a, b) => compareAxisValues(a.value, b.value));
}

/** 칸들(열 leaf → 값 키 → 값)에서 한 값 키의 숫자를 더한다. 숫자가 하나도 없으면 null */
function sumCells(cells: Record<string, Record<string, unknown>>, valueKey: string): number | null {
  let total = 0;
  let seen = false;
  for (const perValue of Object.values(cells)) {
    const value = perValue[valueKey];
    if (typeof value === "number") {
      total += value;
      seen = true;
    }
  }
  return seen ? total : null;
}

function collectLeafKeys(nodes: ServerPivotColumn[], into: string[] = []): string[] {
  for (const node of nodes) {
    if (node.columns && node.columns.length > 0) collectLeafKeys(node.columns, into);
    else into.push(node.key);
  }
  return into;
}

function toAxisNodes(
  nodes: ServerPivotColumn[],
  depth: number,
  labels: Record<string, string[]>,
  parentLabels: string[],
): PivotAxisNode[] {
  return nodes.map((node) => {
    const chain = [...parentLabels, node.label];
    const children = node.columns && node.columns.length > 0
      ? toAxisNodes(node.columns, depth + 1, labels, chain)
      : undefined;
    if (!children) labels[node.key] = chain;
    return {
      key: node.key,
      label: node.label,
      // 서버 키는 이미 합쳐진 문자열이라 원자 값이 없다 — 마지막 조각을 쓴다
      value: node.key.split(PIVOT_SEPARATOR).pop() ?? node.key,
      source: "",
      depth,
      children,
    } satisfies PivotAxisNode;
  });
}

/**
 * 서버 피벗 응답 → 렌더러가 쓰는 `PivotResult`.
 *
 * 클라이언트 계산(`runClientPivot`)과 **같은 타입**을 내므로 `PivotTable` 은
 * 어느 쪽에서 왔는지 몰라도 된다. 데이터 규모에 따라 계산 위치만 갈아끼운다.
 *
 * 서버는 평평한 행을 주므로 행 축 컬럼값을 따라 트리로 되접는다.
 */
export function serverPivotResult(
  response: ServerPivotResponse,
  options: ServerPivotOptions = {},
): PivotResult {
  const leafLabels: Record<string, string[]> = {};
  const groupColumns = response.columns.filter((column) => column.type !== "row" && column.type !== "value");
  const columns = toAxisNodes(groupColumns, 0, leafLabels, []);
  const leafKeys = collectLeafKeys(groupColumns);
  if (!groupColumns.length) {
    columns.push(allPivotNode());
    leafKeys.push("");
    leafLabels[""] = ["전체"];
  }

  const rowKeys =
    response.rowKeys ??
    response.columns.filter((column) => column.type === "row").map((column) => column.key);

  const valueKeys =
    options.valueKeys ??
    response.valueKeys ??
    response.columns.filter((column) => column.type === "value").map((column) => column.key);

  const label = (source: string, value: unknown): string =>
    options.labelOf?.(source, value) ?? (value === null || value === undefined ? "(비어 있음)" : String(value));

  const sumOf = (rows: Array<Record<string, unknown>>, key: string): unknown => {
    let total = 0;
    let seen = false;
    for (const row of rows) {
      const value = row[key];
      if (typeof value === "number") {
        total += value;
        seen = true;
      }
    }
    return seen ? total : null;
  };

  /**
   * 행 축 값으로 트리를 되접는다.
   *
   * 상위 노드의 값은 **하위 합**이다. 서버가 소계 행을 따로 주지 않기 때문인데,
   * `AVG`/`MIN`/`MAX` 는 합으로 굴릴 수 없다 — 그런 집계를 상위에서 봐야 하면
   * 서버가 소계를 내려 주거나 클라이언트 계산을 써야 한다.
   */
  const build = (
    rows: Array<Record<string, unknown>>,
    depth: number,
    parentKey: string,
  ): PivotRowNode[] => {
    const source = rowKeys[depth];
    if (!source) return [];

    const buckets = new Map<string, { value: unknown; rows: Array<Record<string, unknown>> }>();
    for (const row of rows) {
      const value = row[source];
      const bucketKey = String(value);
      const bucket = buckets.get(bucketKey);
      if (bucket) bucket.rows.push(row);
      else buckets.set(bucketKey, { value, rows: [row] });
    }

    const nodes: PivotRowNode[] = [];
    for (const bucket of orderBuckets([...buckets.values()], options.rowOrder ?? "value")) {
      const key = parentKey ? `${parentKey}${PIVOT_SEPARATOR}${String(bucket.value)}` : String(bucket.value);
      const isLeaf = depth === rowKeys.length - 1;

      const cells: Record<string, Record<string, unknown>> = {};
      for (const leafKey of leafKeys) {
        const perValue: Record<string, unknown> = {};
        let any = false;
        for (const valueKey of valueKeys) {
          // 서버 행의 셀 키는 `열키` 또는 `열키__값키` 형태를 모두 허용한다
          const combined = `${leafKey}${PIVOT_SEPARATOR}${valueKey}`;
          const has = bucket.rows.some((row) => combined in row);
          const cellKey = has ? combined : groupColumns.length ? leafKey : valueKey;
          const value = sumOf(bucket.rows, cellKey);
          if (value !== null) any = true;
          perValue[valueKey] = value;
        }
        if (any) cells[leafKey] = perValue;
      }

      // 서버가 행 합계 필드(`값키`)를 실어 주면 그것을 쓴다. 없으면 이 행의 모든 열 칸을 더한다 —
      // 클라이언트 피벗의 행 합계(그 행의 원본 전체 집계)와 SUM·COUNT 에서 같은 값이다.
      const total: Record<string, unknown> = {};
      for (const valueKey of valueKeys) {
        total[valueKey] = sumOf(bucket.rows, valueKey) ?? sumCells(cells, valueKey);
      }

      nodes.push({
        key,
        label: label(source, bucket.value),
        value: bucket.value,
        source,
        depth,
        cells,
        total,
        count: bucket.rows.length,
        children: isLeaf ? undefined : build(bucket.rows, depth + 1, key),
      });
    }
    return nodes;
  };

  const rows = build(response.data, 0, "");

  // 열 합계 — 응답 행 전체에서 열 leaf 별 셀을 합산한다. 행 트리의 상위 노드와 같은
  // 이유로 SUM 만 정확하다 (서버가 열 소계를 내려 주지 않는다).
  const colTotals: Record<string, Record<string, unknown>> = {};
  for (const leafKey of leafKeys) {
    const perValue: Record<string, unknown> = {};
    let any = false;
    for (const valueKey of valueKeys) {
      const combined = `${leafKey}${PIVOT_SEPARATOR}${valueKey}`;
      const has = response.data.some((row) => combined in row);
      const value = sumOf(response.data, has ? combined : groupColumns.length ? leafKey : valueKey);
      if (value !== null) any = true;
      perValue[valueKey] = value;
    }
    if (any) colTotals[leafKey] = perValue;
  }

  const grandTotal: Record<string, unknown> = {};
  for (const valueKey of valueKeys) {
    grandTotal[valueKey] = sumOf(response.data, valueKey) ?? sumCells(colTotals, valueKey);
  }

  return {
    rows: rowKeys.length ? rows : [{ ...allPivotNode(), cells: colTotals, total: grandTotal, count: response.data.length }],
    columns,
    leafKeys,
    leafLabels,
    valueKeys,
    grandTotal,
    colTotals,
    // 서버는 상한을 넘긴 열을 응답에서 이미 빼고 준다 — 여기선 알 수 없다
    droppedColumns: 0,
  };
}

// ── long 형식 응답 ──

/** 축 하나의 메타 — `source` 는 서버 `result_name`(= `axisKeyOf(축 스펙)`) 이다 */
export interface ServerPivotDimension {
  source: string;
  transform?: string;
  label: string;
  type?: string;
  /** 응답에 나온 값과 표시 라벨 · 표시 형식에 쓸 속성 */
  values: Array<{ raw: unknown; label: string; attributes?: PivotAxisNode["attributes"] }>;
}

export interface ServerPivotValueMeta {
  source: string;
  label: string;
  available_aggs?: string[];
}

/** 축 값 조합 하나의 집계 — `values` 의 키는 `원본컬럼@@집계` (`amount@@SUM`) */
export interface ServerPivotFact {
  dim_values: Record<string, unknown>;
  values: Record<string, number | null>;
  /**
   * 명세의 `subtotals: true` 로 더 받은 소계 · 총계 fact 에서 접은 축 이름들(`axisKeyOf`). `dim_values` 에는 남은 축만 있다.
   * 맨 아래 칸에는 없다.
   */
  rolled_up?: string[];
}

/**
 * `kokotable-server` 의 `TableQuery.pivot` 이 주는 long 형식 응답(`PivotLongResult`).
 *
 * 행/열 구분이 없다 — 모든 축 값 조합마다 fact 하나다. 어느 축이 행인지는 요청한 `PivotSpec` 이 정한다.
 */
export interface ServerPivotLongResponse {
  /** 서버가 반환한 축 정의 목록. */
  dimensions: ServerPivotDimension[];
  /** 집계 값의 키·함수·원본 필드 메타데이터. */
  values_meta: ServerPivotValueMeta[];
  /** 축 값과 집계 값을 담은 사실 레코드 목록. */
  facts: ServerPivotFact[];
  /** 피벗 집계 대상 원본 행 수. */
  total_source_rows?: number | null;
  /** 서버가 계산한 전체 행 그룹 수. */
  total_row_groups?: number | null;
}

/** `serverPivotResultFromLong` 의 옵션 — 축 값 라벨 바꾸기와 행 순서를 정한다. */
export interface ServerPivotLongOptions<T = unknown> {
  /** 표의 열 정의 — 선택지가 있는 축의 값에 이름을 붙인다. */
  columns?: import("../types/column").TableColumnDefs<T>;
  /** 변환 없는 축의 값 → 라벨. `undefined` 면 서버가 준 라벨을 쓴다 */
  labelOf?: LabelResolver;
  /** 구간 · 빈 값 · 전체의 이름 — `runClientPivot` 의 것과 같다. 서버가 기본과 다르게 준 이름은 그대로 둔다 */
  bucketLabel?: BucketLabel;
  /**
   * 행 순서 — `ServerPivotOptions.rowOrder` 와 같다
   * @default "value"
   */
  rowOrder?: "value" | "response";
}

const EMPTY_LABEL = "(비어 있음)";
const LONG_KEY_SEPARATOR = "@@";

/**
 * fact 여러 개를 한 집계값으로 접는다 — 상위 행·합계 칸은 여러 fact 를 덮는다.
 *
 * 서버는 값마다 타입이 허용하는 집계를 전부 실어 보내므로 `AVG` 는 같은 원본의 `SUM`·`COUNT` 로
 * 가중 평균을 낸다(평균의 평균이 아니다). `COUNT_DISTINCT` 는 fact 끼리 합칠 수 없어
 * fact 가 하나일 때만 값이 있다 — 명세에 `subtotals: true` 를 실어 받은 꼭짓점 fact 가 있으면 그 칸은 이 함수 대신 그 값을 쓴다.
 */
function combineFacts(facts: ServerPivotFact[], source: string, given: PivotAggFunc): unknown {
  // 긴 꼴 응답의 키는 계약 이름(`amount@@SUM`)이다 — 명세의 `"sum"` 도 같은 키로 읽는다
  const agg = contractAggOf(given);
  const numbersOf = (fn: ReturnType<typeof contractAggOf>): number[] => {
    const out: number[] = [];
    for (const fact of facts) {
      // long 응답은 입력이 모두 NULL 인 칸도 0 으로 싣는다. COUNT 가 함께 오면 실제 0 과 구별한다.
      if ((fn === "MIN" || fn === "MAX" || fn === "AVG" || fn === "SUM") &&
          fact.values[`${source}${LONG_KEY_SEPARATOR}COUNT`] === 0) continue;
      const value = fact.values[`${source}${LONG_KEY_SEPARATOR}${fn}`];
      if (typeof value === "number") out.push(value);
    }
    return out;
  };
  const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

  if (agg === "COUNT") return sum(numbersOf("COUNT"));
  // 덮는 칸이 없으면(빈 결과의 총계) 고유 개수는 0 — 클라이언트 피벗과 같다
  if (agg === "COUNT_DISTINCT" && facts.length === 0) return 0;
  const own = numbersOf(agg);
  if (agg === "SUM") return own.length === 0 ? null : sum(own);
  if (agg === "MIN") return own.length === 0 ? null : own.reduce((a, b) => Math.min(a, b));
  if (agg === "MAX") return own.length === 0 ? null : own.reduce((a, b) => Math.max(a, b));
  if (facts.length === 1) return own[0] ?? null;
  if (agg === "AVG") {
    const sums = numbersOf("SUM");
    const counts = numbersOf("COUNT");
    if (counts.length !== facts.length || sums.length !== counts.filter((count) => count !== 0).length) return null;
    const count = sum(counts);
    return count === 0 ? null : sum(sums) / count;
  }
  return null;
}

function passesHaving(facts: ServerPivotFact[], having: PivotHaving[]): boolean {
  for (const condition of having) {
    const actual = Number(combineFacts(facts, condition.source, condition.agg));
    if (Number.isNaN(actual)) return false;
    const target = condition.value;
    const ok =
      condition.operator === "eq" ? actual === target
      : condition.operator === "ne" ? actual !== target
      : condition.operator === "gt" ? actual > target
      : condition.operator === "gte" ? actual >= target
      : condition.operator === "lt" ? actual < target
      : actual <= target;
    if (!ok) return false;
  }
  return true;
}

/**
 * long 형식 서버 피벗 응답 → `PivotResult`.
 *
 * `spec` 은 그 응답을 받으려고 보낸 피벗 스펙이다 — 응답에는 행/열 구분이 없어서 축 순서·값 키를 거기서 읽는다.
 * 같은 원본에 `runClientPivot(rows, spec)` 을 돌린 결과와 같은 모양·같은 뜻을 낸다:
 * 축 값 오름차순(NULL 뒤), 열 상한 `maxPivotValues`, 말단 행 `having`, 합계는 덮는 fact 전체의 집계.
 * 응답에 꼭짓점 fact(`rolled_up`, 명세의 `subtotals: true`)가 있으면 상위 행 · 행 합계 · 열 합계 · 총계는 그 값(원본에서 다시 센 값)이다.
 * 다른 점은 `count` 가 원본 행 수가 아니라 그 행이 덮는 fact 수라는 것 하나다.
 */
export function serverPivotResultFromLong<T = unknown>(
  response: ServerPivotLongResponse,
  spec: PivotSpec,
  options: ServerPivotLongOptions<T> = {},
): PivotResult {
  // 직접 보낸 명세에는 hierarchy가 없다. 응답과 단계가 이미 일치하면 한 줄로 요청한 날짜 축을 다시 펼치지 않는다.
  const names = new Set(response.dimensions.map(d => d.source));
  const axes = spec.axes.flat();
  const sent = !spec.depth && !spec.path && axes.length === names.size && axes.every(step => names.has(axisKeyOf(step)));
  const request = sent ? spec : pivotSpecAtDepth(spec);
  const { view, match } = splitPivotPath(request);
  spec = view;
  // 소계 꼭짓점 fact(`rolled_up`)는 칸 · 축을 세우는 데 쓰지 않고 합계 칸을 정확한 값으로 바꾸는 데만 쓴다
  const isRolled = (fact: ServerPivotFact) => (fact.rolled_up?.length ?? 0) > 0;
  // 경로 단계도 GROUP BY 에 있었으니 그 갈래의 fact 만 남기면 갈래 안 숫자가 그대로 정확하다 — 경로 축을 접은 꼭짓점은 갈래 밖이다
  const inPath = (fact: ServerPivotFact) => match.every(({ axis, value }) => {
    const name = axisKeyOf(axis);
    return !fact.rolled_up?.includes(name) && samePivotValue(fact.dim_values[name] ?? null, value, axis.transform);
  });
  const rolled = response.facts.filter((fact) => isRolled(fact) && inPath(fact));
  response = { ...response, facts: response.facts.filter((fact) => !isRolled(fact) && inPath(fact)) };
  const [rowSpecs, colSpecs] = spec.axes;
  if (spec.values.length === 0) throw new Error("[kokotable] pivot: values 는 최소 1개 필요합니다");

  const maxPivotValues = spec.maxPivotValues ?? 50;
  const having = spec.having?.filter(c => c.valueKey === undefined) ?? [];
  const valueKeys = spec.values.map(valueKeyOf);
  const rowOrder = options.rowOrder ?? "value";

  type DimensionEntry = ServerPivotDimension["values"][number];
  const serverLabels = new Map<string, Map<string, DimensionEntry>>();
  for (const dimension of response.dimensions) {
    serverLabels.set(
      dimension.source,
      new Map(dimension.values.map((entry) => [pivotSegment(entry.raw), entry])),
    );
  }
  const nameOf = (axis: PivotColumnSpec): string => {
    const name = axisKeyOf(axis);
    // 스펙과 응답이 어긋나면 축 전체가 "undefined" 한 묶음으로 접혀 조용히 틀린다
    if (!serverLabels.has(name)) {
      throw new Error(`[kokotable] pivot: 응답에 축 "${name}" 이 없습니다 — 응답을 받은 그 PivotSpec 을 넘기세요`);
    }
    return name;
  };
  const rowNames = rowSpecs.map(nameOf);
  const colNames = colSpecs.map(nameOf);

  const resolveLabel = createLabelResolver(options.columns, options.labelOf);
  const labelFor = (axis: PivotColumnSpec, entry: DimensionEntry | undefined, value: unknown): string => {
    // 클라이언트 피벗과 같이 변환 없는 축만 해석기에 묻는다 — 변환 라벨("1월")은 이미 뜻이 있다
    const resolved = (axis.transform ?? "none") === "none" ? resolveLabel(axis.source, value) : undefined;
    if (resolved !== undefined) return resolved;
    // 서버는 NULL 을 "NULL" 로 적는다 — 클라이언트 피벗·그룹핑과 같은 말로 맞춘다
    if (isEmptyValue(value)) return EMPTY_LABEL;
    return entry?.label ?? String(value);
  };

  const dimValue = (fact: ServerPivotFact, name: string): unknown => fact.dim_values[name] ?? null;

  const bucketize = (
    facts: ServerPivotFact[], name: string, order: "value" | "response",
  ): Array<{ value: unknown; segment: string; facts: ServerPivotFact[] }> => {
    const map = new Map<string, { value: unknown; facts: ServerPivotFact[] }>();
    for (const fact of facts) {
      const value = dimValue(fact, name);
      const key = pivotSegment(value);
      const bucket = map.get(key);
      if (bucket) bucket.facts.push(fact);
      else map.set(key, { value, facts: [fact] });
    }
    return orderBuckets([...map.values()].map(bucket => ({ ...bucket, segment: pivotSegment(bucket.value, map) })), order);
  };

  // 열 축 — 서버 정렬은 행에만 걸리므로 열은 늘 값 순서다
  const leafKeys: string[] = [];
  const leafLabels: Record<string, string[]> = {};
  let droppedColumns = 0;
  const groups = new Map<string, ServerPivotFact[]>();
  const leafKeyOf = new Map<ServerPivotFact, string>();
  const columnNodes = (
    facts: ServerPivotFact[], depth: number, parentKey: string, parentLabels: string[],
  ): PivotAxisNode[] => {
    if (!colSpecs.length) {
      for (const fact of facts) leafKeyOf.set(fact, "");
      leafKeys.push("");
      leafLabels[""] = ["전체"];
      return [allPivotNode()];
    }
    const axis = colSpecs[depth]!;
    const name = colNames[depth]!;
    const isLeaf = depth === colSpecs.length - 1;
    const nodes: PivotAxisNode[] = [];
    for (const bucket of bucketize(facts, name, "value")) {
      const key = parentKey ? `${parentKey}${PIVOT_SEPARATOR}${bucket.segment}` : bucket.segment;
      if (!isLeaf && axis.filter?.topN) groups.set(key, bucket.facts);
      const entry = serverLabels.get(name)?.get(pivotSegment(bucket.value));
      const label = pivotAxisLabel(colSpecs, depth, bucket.value, labelFor(axis, entry, bucket.value));
      const labels = [...parentLabels, label];
      if (isLeaf) {
        if (leafKeys.length >= maxPivotValues) {
          droppedColumns += 1;
          continue;
        }
        for (const fact of bucket.facts) leafKeyOf.set(fact, key);
        leafKeys.push(key);
        leafLabels[key] = labels;
      }
      nodes.push({
        key,
        label,
        value: bucket.value,
        ...(entry?.attributes && { attributes: entry.attributes }),
        source: axis.source,
        transform: axis.transform,
        depth,
        children: isLeaf ? undefined : columnNodes(bucket.facts, depth + 1, key, labels),
      });
    }
    return nodes.filter((node) => node.children === undefined || node.children.length > 0);
  };
  const columns = columnNodes(response.facts, 0, "", []);

  // 꼭짓점 fact 찾기 — (행 앞 r 단계 값, 열 앞 c 단계 값) → 원본에서 다시 센 fact
  const exactKey = (rowValues: unknown[], colValues: unknown[]) =>
    JSON.stringify([rowValues.length, colValues.length, ...rowValues, ...colValues]);
  const exact = new Map<string, ServerPivotFact>();
  for (const fact of rolled) {
    const keptRows = rowNames.filter((name) => !fact.rolled_up!.includes(name));
    const keptCols = colNames.filter((name) => !fact.rolled_up!.includes(name));
    exact.set(exactKey(keptRows.map((name) => dimValue(fact, name)), keptCols.map((name) => dimValue(fact, name))), fact);
  }
  const leafValues = new Map<string, unknown[]>();
  for (const [fact, key] of leafKeyOf) leafValues.set(key, colNames.map((name) => dimValue(fact, name)));
  /** 꼭짓점 fact 가 있으면 그것으로, 없으면 덮는 칸들을 접어서(고유 개수는 칸이 둘 이상이면 빈칸) */
  const exactOr = (facts: ServerPivotFact[], rowValues: unknown[], colValues: unknown[]) => {
    const found = exact.get(exactKey(rowValues, colValues));
    return totalsFor(found ? [found] : facts);
  };

  const totalsFor = (facts: ServerPivotFact[]): Record<string, unknown> => {
    const totals: Record<string, unknown> = {};
    spec.values.forEach((valueSpec, index) => {
      if (!valueSpec.ratio) totals[valueKeys[index]!] = combineFacts(facts, valueSpec.source, valueSpec.agg);
    });
    return totals;
  };

  const cellsFor = (facts: ServerPivotFact[]): Record<string, Record<string, unknown>> => {
    const byLeaf = new Map<string, ServerPivotFact[]>();
    for (const fact of facts) {
      const key = leafKeyOf.get(fact);
      if (key === undefined) continue;
      const bucket = byLeaf.get(key);
      if (bucket) bucket.push(fact);
      else byLeaf.set(key, [fact]);
    }
    const cells: Record<string, Record<string, unknown>> = {};
    for (const [leafKey, matched] of byLeaf) cells[leafKey] = totalsFor(matched);
    return cells;
  };

  /** 칸들 — 꼭짓점 fact 가 있는 열은 그 값으로 바꾼다. 맨 아래 행(r = R)은 칸 fact 그대로다 */
  const exactCells = (facts: ServerPivotFact[], rowValues: unknown[]) => {
    if (!colSpecs.length) return { "": exactOr(facts, rowValues, []) };
    const cells = cellsFor(facts);
    if (exact.size === 0 || rowValues.length === rowNames.length) return cells;
    for (const leafKey of Object.keys(cells)) {
      const found = exact.get(exactKey(rowValues, leafValues.get(leafKey)!));
      if (found) cells[leafKey] = totalsFor([found]);
    }
    return cells;
  };

  const buildRows = (facts: ServerPivotFact[], depth: number, parentKey: string, parentValues: unknown[]): PivotRowNode[] => {
    if (!rowSpecs.length) {
      const exactRow = exact.get(exactKey([], []));
      if (!passesHaving(exactRow ? [exactRow] : facts, having)) return [];
      return [{ ...allPivotNode(), cells: exactCells(facts, []), total: exactOr(facts, [], []), count: facts.length }];
    }
    const axis = rowSpecs[depth]!;
    const name = rowNames[depth]!;
    const isLeaf = depth === rowSpecs.length - 1;
    const nodes: PivotRowNode[] = [];
    for (const bucket of bucketize(facts, name, rowOrder)) {
      // HAVING 은 말단 행에만 — 클라이언트 피벗과 같은 자리다
      // 고유 개수처럼 칸끼리 못 접는 값은 그 행의 꼭짓점 fact(원본에서 다시 센 값)로 본다 — 클라이언트와 같은 행이 남는다
      if (isLeaf && having.length > 0) {
        const exactRow = exact.get(exactKey([...parentValues, bucket.value], []));
        if (!passesHaving(exactRow ? [exactRow] : bucket.facts, having)) continue;
      }
      const key = parentKey ? `${parentKey}${PIVOT_SEPARATOR}${bucket.segment}` : bucket.segment;
      const rowValues = [...parentValues, bucket.value];
      const children = isLeaf ? undefined : buildRows(bucket.facts, depth + 1, key, rowValues);
      if (children && children.length === 0) continue;
      const entry = serverLabels.get(name)?.get(pivotSegment(bucket.value));
      nodes.push({
        key,
        label: pivotAxisLabel(rowSpecs, depth, bucket.value, labelFor(axis, entry, bucket.value)),
        value: bucket.value,
        ...(entry?.attributes && { attributes: entry.attributes }),
        source: axis.source,
        transform: axis.transform,
        depth,
        cells: exactCells(bucket.facts, rowValues),
        total: exactOr(bucket.facts, rowValues, []),
        count: bucket.facts.length,
        children,
      });
    }
    return nodes;
  };

  return finishPivot(spec, {
    rows: buildRows(response.facts, 0, "", []),
    columns,
    leafKeys,
    leafLabels,
    valueKeys,
    grandTotal: exactOr(response.facts, [], []),
    colTotals: exactCells(response.facts, []),
    droppedColumns,
    ...(response.total_row_groups != null && { partialRows: true }),
  }, options.columns, (key, depth) => {
    const facts = groups.get(key)!;
    return exactOr(facts, [], colNames.slice(0, depth + 1).map(name => dimValue(facts[0]!, name)));
  }, request, options.bucketLabel);
}
