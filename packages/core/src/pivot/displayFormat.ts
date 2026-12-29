import { expandPivotSpec } from "./axes";
import type { PivotAxisNode, PivotColumnSpec, PivotDisplay, PivotResult, PivotSpec } from "./runClientPivot";

/** 묶음 값에 남은 달력 단위만 푼다. 해 없는 월에 임의의 연도를 붙이지 않는다. */
function dateParts({ transform, value }: PivotAxisNode): Record<string, string | number | undefined> {
  if (typeof value !== "string" && typeof value !== "number") return {};
  const n = Number(value);
  if (transform !== "date" && !Number.isInteger(n)) return {};
  let year: number | undefined, month: number | undefined, day: number | undefined, quarter: number | undefined;
  switch (transform) {
    case "year": year = n; break;
    case "year_month": year = Math.floor(n / 100); month = n % 100; break;
    case "year_quarter": year = Math.floor(n / 10); quarter = n % 10; break;
    case "month": month = n; break;
    case "quarter": quarter = n; break;
    case "date": {
      const match = /^(\d+)-(\d{2})-(\d{2})$/.exec(String(value));
      if (!match) return {};
      year = Number(match[1]);
      month = Number(match[2]);
      day = Number(match[3]);
      break;
    }
    default: return {};
  }
  if (month !== undefined && (month < 1 || month > 12)) return {};
  if (day !== undefined && (day < 1 || day > 31)) return {};
  if (quarter !== undefined && (quarter < 1 || quarter > 4)) return {};
  const YYYY = year?.toString().padStart(4, "0");
  const pad = (part: number) => String(part).padStart(2, "0");
  return {
    YYYY, YY: YYYY?.slice(-2), M: month, MM: month && pad(month), D: day, DD: day && pad(day),
    Q: quarter ?? (month && Math.ceil(month / 3)),
  };
}

function displayLabel(node: PivotAxisNode, template: string, display?: PivotDisplay): string {
  if (node.value == null) return node.label;
  let parts: ReturnType<typeof dateParts> | undefined;
  const attributes = node.attributes ?? display?.attributes?.(node.value);
  let missing = false;
  const label = template.replace(/\{([^{}]*)\}/g, (_, key: string) => {
    if (key === "label") return node.label;
    if (key === "value") return String(node.value);
    const value = /^(YYYY|YY|MM|M|DD|D|Q)$/.test(key) ? (parts ??= dateParts(node))[key]
      : attributes && Object.hasOwn(attributes, key) ? attributes[key] : undefined;
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return String(value);
    missing = true;
    return "";
  });
  return missing || !label.trim() ? node.label : label;
}

/** 집계가 끝난 두 축의 이름과 열 경로만 바꾼다. 키 · 셀 · 합계와 바뀌지 않은 가지는 공유한다. */
export function displayPivot(
  result: PivotResult, spec: PivotSpec, fields: readonly { id: string; display?: PivotDisplay }[],
): PivotResult {
  if (!fields.some(field => field.display?.default) && !spec.axes.some(axis => axis.some(step => step.display))) return result;
  const displays = new Map(fields.map(field => [field.id, field.display]));
  // 화면에서 깊이를 바꿨을 수 있으므로 최초 깊이로 자르지 않고 실제 노드를 찾는다.
  const { axes, path } = expandPivotSpec(spec);
  function rule(step: PivotColumnSpec) {
    const display = displays.get(step.source);
    const id = step.display?.id ?? display?.default;
    const transform = step.transform ?? "none";
    const template = id === "custom"
      ? display?.customizable === true ? step.display?.template : undefined
      : display?.options.find(option => option.id === id && (!option.transforms || option.transforms.includes(transform)))?.template;
    return { source: step.source, transform, template, display };
  }
  function axis<N extends PivotAxisNode>(nodes: N[], steps: PivotColumnSpec[], offset = 0) {
    const rules = steps.map(rule);
    if (!rules.some(r => r.template)) return nodes;
    const visit = <T extends PivotAxisNode>(given: T[]): T[] => {
      let changed = false;
      const next = given.map(node => {
        // 서버가 상위 단계를 생략한 경우에도 같은 원본의 해와 연-월을 구별한다.
        const matches = (r: ReturnType<typeof rule>) => r.source === node.source && r.transform === (node.transform ?? "none");
        const atDepth = rules[offset + node.depth];
        const selected = atDepth && matches(atDepth) ? atDepth : rules.find(matches);
        const label = selected?.template ? displayLabel(node, selected.template, selected.display) : node.label;
        const children = node.children && visit(node.children);
        if (label === node.label && children === node.children) return node;
        changed = true;
        return { ...node, label, children };
      });
      return changed ? next : given;
    };
    return visit(nodes);
  }
  const rows = axis(result.rows, axes[0], path?.rows?.length);
  const columns = axis(result.columns, axes[1], result.columnPath?.length ?? path?.columns?.length);
  if (columns === result.columns) return rows === result.rows ? result : { ...result, rows };
  const leafLabels = { ...result.leafLabels };
  function collect(nodes: PivotAxisNode[], path: string[]) {
    for (const node of nodes) {
      const labels = [...path, node.label];
      if (node.children) collect(node.children, labels);
      else leafLabels[node.key] = labels;
    }
  }
  collect(columns, []);
  return { ...result, rows, columns, leafLabels };
}
