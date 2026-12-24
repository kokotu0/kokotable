import type { NumberFormat } from "../columns/cellDecor";
import { finishPivot } from "./finishPivot";
import type { RowData } from "@tanstack/react-table";
import type { TableColumnDefs } from "../types/column";
import { createLabelResolver, type LabelResolver } from "../columns/labels";
import { createRowValueReader, type RowValueReader } from "../client/rowValue";
import { compareValues } from "../utils/compare";
import { aggregateValues, type AggFnKey, type AggregationDef } from "../grouping/aggregate";
import type { Registry } from "../registry";
import { bucketLabel, relabelBucket, type BucketLabel } from "../grouping/transforms";
import { applyTransform, PARENT_TRANSFORM, TRANSFORMS_BY_TYPE, type ColumnTransform, type TransformedValue } from "./transforms";

/**
 * 피벗 집계 함수 — 열 `agg` 와 같은 id(`"sum"` · `"count"` · `"avg"` · `"min"` · `"max"` · `"count_distinct"`).
 * 백엔드 계약 이름인 대문자(`"SUM"`)도 받는다. 서버에는 늘 대문자로 보내고, 값 키(`amount_SUM`)도 대문자로 만든다.
 */
export type PivotAggFunc =
  | "sum" | "count" | "avg" | "min" | "max" | "count_distinct"
  | "SUM" | "COUNT" | "AVG" | "MIN" | "MAX" | "COUNT_DISTINCT";

/** 계약 이름(대문자) — 서버로 보내는 `agg` 와 값 키(`source_AGG`)에 쓴다 */
export function contractAggOf(agg: PivotAggFunc): Uppercase<PivotAggFunc> {
  return agg.toUpperCase() as Uppercase<PivotAggFunc>;
}

/** 컬럼 타입별 사용 가능한 집계(열 `agg` 와 같은 소문자 id) — 백엔드 `COLUMN_TYPE_AGG_FUNCS` */
export const AGG_FUNCS_BY_TYPE: Record<string, Lowercase<PivotAggFunc>[]> = {
  number: ["sum", "count", "avg", "min", "max", "count_distinct"],
  date: ["count", "min", "max", "count_distinct"],
  datetime: ["count", "min", "max", "count_distinct"],
  text: ["count", "count_distinct"],
  boolean: ["count", "count_distinct"],
  enum: ["count", "count_distinct"],
  common_code: ["count", "count_distinct"],
  other: ["count", "count_distinct"],
};

/** 피벗 축의 한 단계 — 원본 컬럼(`source`)과 값 변환(`transform`, 기본 `"none"`), 키 이름(`alias`)을 정한다. */
export interface PivotColumnSpec {
  /** 같은 부모 아래에서 라벨로 거른 뒤 집계값 순으로 남긴다. */
  filter?: {
    operator?: "contains" | "startsWith";
    text?: string;
    topN?: { valueKey: string; count: number; bottom?: boolean };
  };
  /** 피벗 축 값을 읽을 원본 필드 경로. */
  source: string;
  /** 축 값에 적용할 날짜·금액 변환.
   * @default "none"
   */
  transform?: ColumnTransform;
  /** 연-월 · 연-분기 · 날짜에 위 단계를 자동으로 붙인다. 한 줄로 보이려면 false. */
  hierarchy?: boolean;
  /** 결과에 사용할 축 이름. */
  alias?: string;
}

/** 합계 대비 비율 또는 같은 부모 아래 행끼리의 누계 · 차이 · 순위. */
export type PivotShowAs = "value" | "grand" | "row" | "column" | "parent" | "running" | "difference" | "rank";

/** 피벗 값의 단위 · 소수 자리와 백분율 표시. */
export interface PivotValueFormat extends NumberFormat {
  /** 0.25를 25%로 표시한다. */
  percent?: boolean;
}

/** 피벗 셀에 넣을 값 하나 — `source` 컬럼에 집계 함수 `agg` 를 적용하고, 값 키는 `alias` 나 `source_AGG` 다. */
export interface PivotValueSpec {
  /**
   * 값 대신 보일 계산 — 합계 대비 비율, 누계, 차이, 순위.
   * @default "value"
   */
  showAs?: PivotShowAs;
  /** 단위 · 소수 자리 · 백분율 표시. */
  format?: PivotValueFormat;
  /** 기존 두 값의 키로 계산한다. 결과에는 별도 alias를 준다. */
  ratio?: { numerator: string; denominator: string; scope: "cell" | "row" | "column" | "grand" };
  /** 피벗 값에 사용할 집계 함수. */
  agg: PivotAggFunc;
  /** 집계할 원본 필드 경로. */
  source: string;
  /** 결과 집계 값의 이름.
   * @default source_AGG
   */
  alias?: string;
}

/** HAVING 조건의 비교 연산자 — 같음 · 다름 · 초과 · 이상 · 미만 · 이하. */
export type HavingOperator = "eq" | "ne" | "gt" | "gte" | "lt" | "lte";

/** 피벗 HAVING 조건 — 말단 행 묶음의 집계값(`agg(source)`)을 `value` 와 비교해 통과한 행만 남긴다. */
export interface PivotHaving {
  /** 계산 값은 원본 집계 대신 이 키의 행 합계에 조건을 건다. */
  valueKey?: string;
  /** 그룹 결과에서 비교할 집계 함수. */
  agg: PivotAggFunc;
  /** 집계할 원본 필드 경로. */
  source: string;
  /** 집계 결과 비교 연산자. */
  operator: HavingOperator;
  /** 집계 결과와 비교할 숫자. */
  value: number;
}

/** 축 키마다 표시 이름 대신 원본 값을 보존하는 열 경로. */
export type PivotColumnRef = Record<string, string | number | boolean | null>;

/** 특정 열이나 합계의 집계 값에 적용하는 수치 또는 비율 조건. */
export interface PivotValueFilter {
  /** 견줄 값의 키(`amount_SUM` 또는 `alias`). */
  valueKey: string;
  /** 견줄 열. 없으면 행 합계. */
  column?: PivotColumnRef;
  /** 비교 연산자. `top_pct` · `bottom_pct` 는 위 · 아래에서 몇 퍼센트까지인지 본다. */
  operator: HavingOperator | "top_pct" | "bottom_pct";
  /** 견줄 숫자. 비율 연산자면 퍼센트(0~100). */
  value: number;
}

/** 행 축 또는 집계 값에 적용하는 정렬 기준 한 개. */
export interface PivotSort {
  /** 이름순으로 세울 행 축의 키. `valueKey` 와 함께 적지 않는다. */
  axis?: string;
  /** 생략하면 행 축, 지정하면 열 경로나 행 합계를 비교한다. */
  valueKey?: string;
  /** 값을 볼 열. 없으면 행 합계. */
  column?: PivotColumnRef;
  /** 오름차순 또는 내림차순. */
  direction: "asc" | "desc";
}

/** 피벗 명세 — 두 축(`axes`) · 값(`values`) · HAVING · 열 상한을 담고, 공통 서버 요청에는 지원하는 항목만 담는다. */
export interface PivotSpec {
  /** 첫 행 축 집계 조건. 수치 조건을 통과한 그룹 전체에서 각 비율 순위를 구해 교집합을 남긴다. */
  valueFilters?: PivotValueFilter[];
  /** 앞 항목부터 비교한다. 기존 rowSort보다 우선한다. */
  prioritySort?: PivotSort[];
  /** 달력 기준 직전 구간과의 차이 또는 증감률. */
  compare?: { period: "year" | "month"; mode: "diff" | "pct" };
  /** 표시 순서대로 나열한 원본 열 경로. */
  columnOrder?: PivotColumnRef[];
  /** 같은 부모의 행 순서. 값 키를 생략하면 라벨순, 열 키를 생략하면 행 합계순이다. */
  rowSort?: { valueKey?: string; leafKey?: string; direction: "asc" | "desc"; column?: Record<string, unknown> };
  /** 맨 위 단계에서 남길 행 수. */
  topN?: { valueKey: string; count: number; bottom?: boolean; leafKey?: string };
  /**
   * 정확히 2 개의 **동등한** 축. `axes[0]` 이 행 자리, `axes[1]` 이 열 자리다.
   * 빈 축은 전체 한 묶음으로 센다.
   */
  axes: [PivotColumnSpec[], PivotColumnSpec[]];
  /** 계산할 집계 값 명세(하나 이상). */
  values: PivotValueSpec[];
  /** 피벗 그룹에 적용할 집계 결과 조건. */
  having?: PivotHaving[];
  /** 열 축 leaf 의 distinct 값 상한 — 초과분은 버린다 (성능·UI 보호) */
  maxPivotValues?: number;
  /**
   * 축마다 보일 깊이 — `{ rows: 1, columns: 2 }` 면 행은 첫 단계, 열은 둘째 단계까지만 센다.
   * 그 깊이로 줄인 축을 한 번에 세므로(`GROUP BY` 한 번) 고유 개수 · 평균도 그 깊이에서 정확하다. 없으면 축 전부.
   */
  depth?: PivotDepth;
  /**
   * 축마다 들어간 갈래 — `{ rows: ["서울"] }` 이면 행 축 첫 단계가 서울인 것만 세고, 행은 그 아래 단계부터 보인다.
   * 값은 변환한 축 값(`PivotAxisNode.value`)이다. 깊이는 경로보다 늘 한 단계 깊다.
   */
  path?: PivotPath;
}

/** 피벗 축마다 보일 깊이(1 부터). 축 길이보다 크면 축 전부 */
export interface PivotDepth {
  /** 행 축에서 보일 단계 수. */
  rows?: number;
  /** 열 축에서 보일 단계 수. */
  columns?: number;
}

/** 피벗 축마다 들어간 갈래 — 위 단계부터의 축 값 */
export interface PivotPath {
  /** 행 축에서 들어간 값 — 위 단계부터. */
  rows?: readonly unknown[];
  /** 열 축에서 들어간 값 — 위 단계부터. */
  columns?: readonly unknown[];
}

/** 계산 직전에 달력 변환의 위 단계를 채운다. 저장된 축과 직접 지정한 단계는 그대로 둔다. */
export function expandPivotSpec(spec: PivotSpec): PivotSpec {
  const names = new Set(spec.axes.flat().map(axisKeyOf));
  const expand = (axis: PivotColumnSpec[]) => {
    const result: PivotColumnSpec[] = [];
    const append = (step: PivotColumnSpec) => {
      const parent = step.hierarchy !== false && step.transform && PARENT_TRANSFORM[step.transform];
      const previous = result[result.length - 1];
      if (parent && !(previous?.source === step.source && previous.transform === parent)) {
        // 다른 축이나 앞쪽에서 같은 열의 같은 단계를 이미 썼다면 서버 차원 이름을 구별한다.
        const added: PivotColumnSpec = { source: step.source, transform: parent };
        const name = axisKeyOf(added);
        let n = 2;
        while (names.has(axisKeyOf(added))) added.alias = name + "_" + n++;
        names.add(axisKeyOf(added));
        append(added);
      }
      result.push(step);
    };
    axis.forEach(append);
    return result.length === axis.length ? axis : result;
  };
  const [rows, columns] = spec.axes;
  const axes: PivotSpec["axes"] = [expand(rows), expand(columns)];
  return axes[0] === rows && axes[1] === columns ? spec : { ...spec, axes };
}

/** 같은 열의 상위 구간이 보일 때는 그 아래 단위만 쓴다. 서버가 따로 정한 이름("성수기")은 그대로 둔다. */
export function pivotAxisLabel(axis: PivotColumnSpec[], depth: number, value: unknown, label: string): string {
  if (value == null || !underParent(axis[depth], axis[depth - 1])) return label;
  const transform = axis[depth]!.transform!;
  return label === bucketLabel(value, transform) || label === String(value) ? bucketLabel(value, transform, true) : label;
}

/** 바로 위 단계가 같은 열의 상위 구간(해 › 달 › 날)인가 — 그러면 짧은 이름을 쓴다 */
export function underParent(step?: Pick<PivotColumnSpec, "source" | "transform">, parent?: Pick<PivotColumnSpec, "source" | "transform">): boolean {
  return !!step?.transform && !!parent?.transform && step.source === parent.source && PARENT_TRANSFORM[step.transform] === parent.transform;
}

/**
 * 엔진이 붙인 구간 · 빈 값 · 전체의 이름을 `format` 의 이름으로 바꾼 결과 — 바꿀 것이 없으면 받은 그대로다.
 * `axes`(보이는 축)를 주면 `transform` 이 없는 노드(이 칸이 생기기 전 모양의 응답)를 그 축으로 채운다.
 */
export function relabelPivot(result: PivotResult, format: BucketLabel = bucketLabel, axes: PivotSpec["axes"] = [[], []]): PivotResult {
  const visit = <N extends PivotAxisNode>(given: N[], axis: PivotColumnSpec[], depth = 0, parent?: PivotAxisNode): N[] => {
    const step = axis[depth];
    let changed = false;
    const next = given.map((original) => {
      const node = !original.transform && step?.transform && step.source === original.source ? { ...original, transform: step.transform } : original;
      const all = node.source === "" && node.key === "" && node.value === null;
      const label = relabelBucket(node.label, node.value, all ? "all" : node.transform ?? "none", format, underParent(node, parent));
      const children = node.children && visit(node.children, axis, depth + 1, node);
      if (node === original && label === node.label && children === node.children) return node;
      changed = true;
      return { ...node, label, children };
    });
    return changed ? next : given;
  };
  const rows = visit(result.rows, axes[0]);
  const columns = visit(result.columns, axes[1]);
  if (columns === result.columns) return rows === result.rows ? result : { ...result, rows };
  const leafLabels = { ...result.leafLabels };
  const collect = (nodes: PivotAxisNode[], above: string[]) => {
    for (const node of nodes) {
      if (node.children) collect(node.children, [...above, node.label]);
      else leafLabels[node.key] = [...above, node.label];
    }
  };
  collect(columns, []);
  return { ...result, rows, columns, leafLabels };
}

/** 빈 축은 길이가 0인 경로 하나로 표시한다. */
export function allPivotNode(): Omit<PivotAxisNode, "children"> {
  return { key: "", source: "", depth: 0, value: null, label: "전체" };
}

/**
 * `depth` 를 적용한 명세 — 축을 그 깊이까지 자르고 `depth` 는 뗀다(두 번 불러도 같다).
 * 클라이언트 계산 · 서버 요청 · 서버 응답 풀이가 모두 이것을 거쳐 두 모드가 같은 축을 센다.
 * @param spec - 피벗 명세.
 */
export function pivotSpecAtDepth(spec: PivotSpec): PivotSpec {
  spec = expandPivotSpec(spec);
  const { depth, path, ...rest } = spec;
  if (!depth && !path) return spec;
  // 경로는 축 마지막 단계 앞까지, 깊이는 경로보다 한 단계 깊게
  const pathOf = (axis: PivotColumnSpec[], steps: readonly unknown[] | undefined) => (steps ?? []).slice(0, Math.max(0, axis.length - 1));
  const rowsPath = pathOf(rest.axes[0], path?.rows);
  const columnsPath = pathOf(rest.axes[1], path?.columns);
  const cut = (axis: PivotColumnSpec[], n: number | undefined, steps: readonly unknown[]) => {
    // 숫자가 아닌 깊이(NaN · 남이 만든 값)는 없는 것으로 — 축 전부
    const want = n === undefined || !Number.isFinite(n) ? axis.length : Math.floor(n);
    return axis.slice(0, Math.max(1, steps.length + 1, Math.min(axis.length, want)));
  };
  const axes: PivotSpec["axes"] = [cut(rest.axes[0], depth?.rows, rowsPath), cut(rest.axes[1], depth?.columns, columnsPath)];
  return rowsPath.length || columnsPath.length
    ? { ...rest, axes, path: { ...(rowsPath.length && { rows: rowsPath }), ...(columnsPath.length && { columns: columnsPath }) } }
    : { ...rest, axes };
}

/**
 * 경로를 푼다 — 경로 단계를 축에서 떼어 낸 보일 명세와, 행 · fact 가 그 갈래인지 볼 조건.
 * 클라이언트는 원본 행을, 서버 응답은 fact 를 이 조건으로 거른 뒤 보일 명세로 센다 — 두 모드 같은 갈래.
 * @param spec - `pivotSpecAtDepth` 를 거친 명세.
 */
export function splitPivotPath(spec: PivotSpec): { view: PivotSpec; match: Array<{ axis: PivotColumnSpec; value: unknown }> } {
  const { path, ...rest } = spec;
  if (!path) return { view: spec, match: [] };
  const rows = path.rows ?? [];
  const columns = path.columns ?? [];
  const match = [
    ...rows.map((value, i) => ({ axis: rest.axes[0][i]!, value })),
    ...columns.map((value, i) => ({ axis: rest.axes[1][i]!, value })),
  ];
  return { view: { ...rest, axes: [rest.axes[0].slice(rows.length), rest.axes[1].slice(columns.length)] }, match };
}

/** 원본 축은 자료형을 지킨다. 서버가 변환한 숫자 구간은 글자로도 받을 수 있다. */
export function samePivotValue(a: unknown, b: unknown, transform?: ColumnTransform): boolean {
  if (a == null || b == null) return a == null && b == null;
  return transform && transform !== "none" ? String(a) === String(b) : pivotSegment(a) === pivotSegment(b);
}

/** 피벗 축 트리의 노드 하나 — 축 값과 라벨, 상위 경로를 이은 `key`, 깊이와 하위 노드를 담는다. */
export interface PivotAxisNode {
  /** 위 단계 값부터 이 노드 값까지 `PIVOT_SEPARATOR`(`|`)로 이은 경로 키 — 열 leaf 이면 셀 · 합계 맵의 키가 된다 */
  key: string;
  /** 헤더에 보일 글 — 변환 없는 축은 컬럼의 값 라벨(코드 → 이름), 아니면 변환한 값의 글 */
  label: string;
  /** 이 노드의 축 값(변환을 거친 값) */
  value: unknown;
  /** 이 단계 축의 원본 컬럼 필드(`PivotColumnSpec.source`) */
  source: string;
  /** 이 단계 축의 변환 — 화면이 구간 이름("5월")을 고른 언어로 바꿀 때 읽는다 */
  transform?: ColumnTransform;
  /** 축 안 단계 — 맨 위가 0 */
  depth: number;
  /** 다음 단계 노드들. 마지막 단계(leaf)에서는 없다 */
  children?: PivotAxisNode[];
}

/** 피벗 행 축의 노드 — 축 노드에 열 leaf 별 셀 집계 · 행 합계 · 원본 행 수를 더한다. */
export interface PivotRowNode extends PivotAxisNode {
  /** 열 leaf 키 → 값 키 → 집계값 */
  cells: Record<string, Record<string, unknown>>;
  /** 이 행 전체(모든 열)의 집계 */
  total: Record<string, unknown>;
  /** 이 행에 속한 원본 행 수 */
  count: number;
  children?: PivotRowNode[];
}

/** `runClientPivot` 의 결과 — 행 트리 · 열 헤더 트리 · leaf 키 · 값 키 · 총계 · 열 합계를 담는다. */
export interface PivotResult {
  /** 들어간 열 갈래의 원본 값. 아래 단계 머리에서도 전체 열 경로를 만든다. */
  columnPath?: readonly unknown[];
  /** 값 키 → 걸려 있는 값 보기 방식(비율 · 누계 …). */
  showAs?: Record<string, PivotShowAs>;
  /** 집계 조건을 걸어 센 결과인가 — 합계가 보이는 행의 합과 다를 수 있다. */
  hasHaving?: boolean;
  /** 이 결과에 걸린 행 정렬. */
  rowSort?: PivotSpec["rowSort"];
  /** 값 키 → 표시 형식. */
  formats?: Record<string, PivotValueFormat>;
  /** 값 하나를 그 값 키의 형식으로 적는다. 형식이 없으면 `undefined`. */
  formatValue?(key: string, value: unknown, locale?: string): string | undefined;
  /** 행 축의 계층 트리. */
  rows: PivotRowNode[];
  /** 중첩 열 헤더 */
  columns: PivotAxisNode[];
  /** 열 leaf 키 (화면 왼→오 순서) */
  leafKeys: string[];
  /** leaf 키 → 라벨 경로 */
  leafLabels: Record<string, string[]>;
  /** 값 키 목록 (`source_AGG` 또는 alias) */
  valueKeys: string[];
  /** 전체 총계 */
  grandTotal: Record<string, unknown>;
  /**
   * 열 합계 — 열 leaf 키 → 값 키 → 집계값. 행 `total`·`grandTotal` 과 같은 규칙으로
   * **원본 행 기준**으로 계산한다 (행별 셀 값을 다시 집계하지 않는다 — AVG 를 셀
   * 평균의 평균으로 내면 가중치가 사라진다). 원본 행이 없는 열은 키가 없다.
   */
  colTotals: Record<string, Record<string, unknown>>;
  /** `maxPivotValues` 로 잘려나간 열 leaf 수 — 0 이 아니면 화면에 알려야 한다 */
  droppedColumns: number;
}

/** `runClientPivot` 의 선택 인자 — 축 라벨을 찾을 컬럼 정의 · 라벨 해석기 · 집계 레지스트리. */
export interface PivotOptions<T extends RowData> {
  /**
   * 축 라벨을 찾을 컬럼 정의.
   *
   * 선택지 축은 셀에 idx 가 들어 있어서 그대로 쓰면 "완료" 대신 "3" 이 뜬다.
   * 그룹핑(`groupRows`)과 **같은 해석기**를 쓴다 — 둘이 다르면 같은 컬럼이
   * 그룹 헤더에서는 이름으로, 피벗 축에서는 숫자로 나온다.
   */
  columns?: TableColumnDefs<T>;
  /** 직접 지정하는 라벨 해석기. 주면 `columns` 보다 우선한다 */
  labelOf?: LabelResolver;
  /** 집계 레지스트리 — 미지정 시 전역 `aggregations`. 피벗 함수(`sum` 등)는 같은 id 의 정의로 계산한다 */
  aggregations?: Registry<AggregationDef>;
  /** 구간 · 빈 값 · 전체의 이름. 없으면 한국어("5월" · "10만~20만" · "(비어 있음)") */
  bucketLabel?: BucketLabel;
}

/** 피벗 축 노드 키에서 상위 값과 하위 값을 잇는 구분자(`|`) — 열 leaf 키가 `값1|값2` 꼴이 된다. */
export const PIVOT_SEPARATOR = "|";

/** 구분자·빈 문자열·다른 자료형과 겹칠 수 있는 문자열만 이스케이프한다. */
export function pivotSegment(value: unknown, siblings?: ReadonlyMap<string, unknown>): string {
  if (typeof value !== "string") return String(value);
  return !value || value.includes("|") || value.startsWith("~") || value in Object.prototype
    || (!siblings || siblings.has(value)) && ["true", "false", "null", "undefined", String(Number(value))].includes(value)
    ? "~" + value.replaceAll("~", "~~").replaceAll("|", "~p") : value;
}

/** 값 명세의 키 — `alias` 가 있으면 그것, 없으면 `source_AGG`(`amount_SUM`). `agg: "sum"` 이어도 `amount_SUM` 이다. */
export function valueKeyOf(spec: PivotValueSpec): string {
  return spec.alias ?? `${spec.source}_${contractAggOf(spec.agg)}`;
}

/** 축 명세의 키 — `alias` 가 있으면 그것, 변환이 없으면 `source`, 있으면 `source_transform`. */
export function axisKeyOf(spec: PivotColumnSpec): string {
  if (spec.alias) return spec.alias;
  const transform = spec.transform ?? "none";
  return transform === "none" ? spec.source : `${spec.source}_${transform}`;
}

function aggregate(
  readValue: RowValueReader, rows: unknown[], source: string, agg: PivotAggFunc, registry?: Registry<AggregationDef>,
): unknown {
  const fn = agg.toLowerCase() as Lowercase<PivotAggFunc>;
  if (fn === "count") {
    // 백엔드 COUNT 는 NULL 이 아닌 값의 개수다
    return rows.filter((row) => {
      const value = readValue(row, source);
      return value !== null && value !== undefined;
    }).length;
  }
  return aggregateValues(rows.map((row) => readValue(row, source)), fn as AggFnKey, {}, registry);
}

function passesHaving(
  readValue: RowValueReader, rows: unknown[], having: PivotHaving[], registry?: Registry<AggregationDef>,
): boolean {
  for (const condition of having) {
    const actual = Number(aggregate(readValue, rows, condition.source, condition.agg, registry));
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

interface Bucket<T> {
  segment: string;
  value: unknown;
  label: string;
  rows: T[];
}

type AxisReader = (row: unknown, source: string, transform: ColumnTransform) => TransformedValue;

function createAxisReader(readValue: RowValueReader): AxisReader {
  // 축 트리와 셀 키가 반복해서 쓰는 짧은 날짜 문자열만 이번 피벗 안에서 재사용한다.
  // 계산 열은 매번 읽고, 제자리에서 바뀔 수 있는 Date 객체도 매번 변환한다.
  const dates = new Map<ColumnTransform, Map<string, TransformedValue>>();
  return (row, source, transform) => {
    const raw = readValue(row, source);
    if (transform === "none" || typeof raw !== "string" || raw.length > 64 || !TRANSFORMS_BY_TYPE.date?.includes(transform)) {
      return applyTransform(raw, transform);
    }
    let byDate = dates.get(transform);
    if (!byDate) {
      byDate = new Map();
      dates.set(transform, byDate);
    }
    const cached = byDate.get(raw);
    if (cached) return cached;
    const result = applyTransform(raw, transform);
    if (byDate.size < 512) byDate.set(raw, result);
    return result;
  };
}

/** 한 축 레벨로 행을 나눈다. 순서는 값 오름차순, NULL 은 뒤 */
function bucketize<T>(
  rows: T[],
  spec: PivotColumnSpec,
  resolveLabel: LabelResolver,
  readAxis: AxisReader,
): Bucket<T>[] {
  const map = new Map<string, Bucket<T>>();
  const transform = spec.transform ?? "none";
  for (const row of rows) {
    const { value, label } = readAxis(row, spec.source, transform);
    // 변환이 걸린 축은 변환 라벨("1월", "10만~20만")이 이미 의미를 갖는다.
    // 변환 없는 축만 컬럼 선택지에서 이름을 찾는다.
    const resolved =
      transform === "none" ? resolveLabel(spec.source, value) ?? label : label;
    const key = pivotSegment(value);
    const bucket = map.get(key);
    if (bucket) bucket.rows.push(row);
    else map.set(key, { value, segment: key, label: resolved, rows: [row] });
  }
  for (const bucket of map.values()) bucket.segment = pivotSegment(bucket.value, map);
  return [...map.values()].sort((a, b) => {
    const aNull = a.value === null || a.value === undefined;
    const bNull = b.value === null || b.value === undefined;
    if (aNull || bNull) return aNull && bNull ? 0 : aNull ? 1 : -1;
    return compareValues(a.value, b.value);
  });
}

/** 열 축 트리를 만들고 leaf 키 순서를 함께 낸다 */
function buildColumnAxis<T>(
  rows: T[],
  specs: PivotColumnSpec[],
  maxPivotValues: number,
  resolveLabel: LabelResolver,
  readAxis: AxisReader,
  groups: Map<string, T[]>,
  leafKeyOf: Map<T, string>,
): { nodes: PivotAxisNode[]; leafKeys: string[]; leafLabels: Record<string, string[]>; dropped: number } {
  if (!specs.length) return { nodes: [allPivotNode()], leafKeys: [""], leafLabels: { "": ["전체"] }, dropped: 0 };
  const leafKeys: string[] = [];
  const leafLabels: Record<string, string[]> = {};
  let dropped = 0;

  const build = (
    subset: T[], depth: number, parentKey: string, parentLabels: string[],
  ): PivotAxisNode[] => {
    const spec = specs[depth]!;
    const buckets = bucketize(subset, spec, resolveLabel, readAxis);
    const nodes: PivotAxisNode[] = [];

    for (const bucket of buckets) {
      const key = parentKey ? `${parentKey}${PIVOT_SEPARATOR}${bucket.segment}` : bucket.segment;
      const label = pivotAxisLabel(specs, depth, bucket.value, bucket.label);
      const labels = [...parentLabels, label];
      const isLeaf = depth === specs.length - 1;
      if (!isLeaf && spec.filter?.topN) groups.set(key, bucket.rows);

      if (isLeaf) {
        if (leafKeys.length >= maxPivotValues) {
          dropped += 1;
          continue;
        }
        for (const row of bucket.rows) leafKeyOf.set(row, key);
        leafKeys.push(key);
        leafLabels[key] = labels;
      }

      nodes.push({
        key,
        label,
        value: bucket.value,
        source: spec.source,
        transform: spec.transform,
        depth,
        children: isLeaf ? undefined : build(bucket.rows, depth + 1, key, labels),
      });
    }

    // 하위가 전부 잘려나간 중간 노드는 헤더만 남으므로 제거한다
    return nodes.filter((node) => node.children === undefined || node.children.length > 0);
  };

  const nodes = build(rows, 0, "", []);
  return { nodes, leafKeys, leafLabels, dropped };
}

/**
 * 클라이언트 피벗 — 백엔드 `PivotBuilder` 와 같은 계약으로 계산한다.
 *
 * 두 축은 **동등**하다. 행/열 전환은 `axes` 를 뒤집으면 되고 별도 경로가 없다.
 *
 * @param rows - 처리할 원본 행 목록.
 */
export function runClientPivot<T extends RowData>(
  rows: T[],
  spec: PivotSpec,
  options: PivotOptions<T> = {},
): PivotResult {
  const request = pivotSpecAtDepth(spec);
  const { view, match } = splitPivotPath(request);
  spec = view;
  const readValue = createRowValueReader(options.columns);
  const readAxis = createAxisReader(readValue);
  if (match.length > 0) {
    rows = rows.filter((row) => match.every(({ axis, value }) => samePivotValue(readAxis(row, axis.source, axis.transform ?? "none").value, value, axis.transform)));
  }
  const [rowSpecs, colSpecs] = spec.axes;
  if (spec.values.length === 0) throw new Error("[koko-table] pivot: values 는 최소 1개 필요합니다");

  const maxPivotValues = spec.maxPivotValues ?? 50;
  const having = spec.having?.filter(c => c.valueKey === undefined) ?? [];
  const valueKeys = spec.values.map(valueKeyOf);

  const resolveLabel = createLabelResolver(options.columns, options.labelOf);
  const groups = new Map<string, T[]>();
  const leafKeyOf = new Map<T, string>();
  const { nodes: columns, leafKeys, leafLabels, dropped } =
    buildColumnAxis(rows, colSpecs, maxPivotValues, resolveLabel, readAxis, groups, leafKeyOf);

  /** 이 행 묶음에서 열 leaf 별 셀을 만든다 — subset 을 한 번만 훑는다 */
  const cellsFor = (subset: T[]): Record<string, Record<string, unknown>> => {
    if (!colSpecs.length) return { "": totalsFor(subset) };
    const byLeaf = new Map<string, T[]>();
    for (const row of subset) {
      const key = leafKeyOf.get(row);
      // 상한(maxPivotValues)으로 잘려나간 열은 셀도 만들지 않는다
      if (key === undefined) continue;
      const bucket = byLeaf.get(key);
      if (bucket) bucket.push(row);
      else byLeaf.set(key, [row]);
    }

    const cells: Record<string, Record<string, unknown>> = {};
    for (const [leafKey, matched] of byLeaf) {
      cells[leafKey] = totalsFor(matched);
    }
    return cells;
  };

  const totalsFor = (subset: T[]): Record<string, unknown> => {
    const totals: Record<string, unknown> = {};
    spec.values.forEach((valueSpec, index) => {
      if (!valueSpec.ratio) totals[valueKeys[index]!] = aggregate(readValue, subset, valueSpec.source, valueSpec.agg, options.aggregations);
    });
    return totals;
  };

  const buildRows = (subset: T[], depth: number, parentKey: string): PivotRowNode[] => {
    if (!rowSpecs.length) {
      if (!passesHaving(readValue, subset, having, options.aggregations)) return [];
      return [{ ...allPivotNode(), cells: colTotals, total: totalsFor(subset), count: subset.length }];
    }
    const rowSpec = rowSpecs[depth]!;
    const buckets = bucketize(subset, rowSpec, resolveLabel, readAxis);
    const nodes: PivotRowNode[] = [];

    for (const bucket of buckets) {
      // HAVING 은 말단 행에만 적용한다 — 상위 그룹에 걸면 하위가 통째로 사라진다
      const isLeaf = depth === rowSpecs.length - 1;
      if (isLeaf && having.length > 0 && !passesHaving(readValue, bucket.rows, having, options.aggregations)) continue;

      const key = parentKey ? `${parentKey}${PIVOT_SEPARATOR}${bucket.segment}` : bucket.segment;
      const children = isLeaf ? undefined : buildRows(bucket.rows, depth + 1, key);
      if (children && children.length === 0) continue; // 하위가 전부 걸러지면 상위도 뺀다

      nodes.push({
        key,
        label: pivotAxisLabel(rowSpecs, depth, bucket.value, bucket.label),
        value: bucket.value,
        source: rowSpec.source,
        transform: rowSpec.transform,
        depth,
        cells: cellsFor(bucket.rows),
        total: totalsFor(bucket.rows),
        count: bucket.rows.length,
        children,
      });
    }
    return nodes;
  };

  // 열 합계 — 전체 원본 행을 열 leaf 로 나눠 행 total 과 같은 규칙으로 집계한다.
  // (cellsFor(rows) 와 같은 계산이지만 뜻이 다르므로 이름을 따로 둔다)
  const colTotals = cellsFor(rows);

  return finishPivot(spec, {
    rows: buildRows(rows, 0, ""),
    columns,
    leafKeys,
    leafLabels,
    valueKeys,
    grandTotal: totalsFor(rows),
    colTotals,
    droppedColumns: dropped,
  }, options.columns, key => totalsFor(groups.get(key) ?? []), request, options.bucketLabel);
}

/** 행/열 축 전환 — 두 축이 동등하므로 swap 이면 끝난다 */
export function transposePivot(spec: PivotSpec): PivotSpec {
  return { ...spec, axes: [spec.axes[1], spec.axes[0]] };
}
