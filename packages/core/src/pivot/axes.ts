// 피벗 축과 값의 이름 · 키 — 계산(runClientPivot)과 분석(analysis) · 마무리(finishPivot)가 함께 쓴다.
import { bucketLabel, relabelBucket, type BucketLabel } from "../grouping/transforms";
import type { PivotAggFunc, PivotAxisNode, PivotColumnSpec, PivotResult, PivotSpec, PivotValueSpec } from "./runClientPivot";
import { PARENT_TRANSFORM } from "./transforms";

/** 계약 이름(대문자) — 서버로 보내는 `agg` 와 값 키(`source_AGG`)에 쓴다 */
export function contractAggOf(agg: PivotAggFunc): Uppercase<PivotAggFunc> {
  return agg.toUpperCase() as Uppercase<PivotAggFunc>;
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

/** 축 트리의 키 → 맨 위부터의 값 */
export function valuesByKey(nodes: readonly PivotAxisNode[], parent: unknown[] = [], out = new Map<string, unknown[]>()): Map<string, unknown[]> {
  for (const node of nodes) {
    const here = node.source === "" ? [] : [...parent, node.value];
    out.set(node.key, here);
    if (node.children) valuesByKey(node.children, here, out);
  }
  return out;
}

/** 표시 선택은 조회·집계·갈래의 키에 포함하지 않는다. */
export function withoutDisplay(spec: PivotSpec): PivotSpec {
  if (spec.values.some(value => value.format)) spec = { ...spec, values: spec.values.map(({ format: _format, ...value }) => value) };
  if (!spec.axes.some(axis => axis.some(step => step.display))) return spec;
  const strip = (axis: PivotColumnSpec[]) => axis.map(({ display: _display, ...step }) => step);
  return { ...spec, axes: [strip(spec.axes[0]), strip(spec.axes[1])] };
}
