import type { PivotRowNode } from "./runClientPivot";

export interface PivotDisplayRow {
  row: PivotRowNode;
  path: PivotRowNode[];
  role: "data" | "header" | "subtotal";
}

/** 접힌 묶음은 소계 자리와 상관없이 한 줄에 그 묶음의 값을 보인다. */
export function pivotDisplayRows(
  rows: PivotRowNode[],
  collapsed: ReadonlySet<string>,
  { layout = "compact", subtotalPosition = "top" }: {
    layout?: "compact" | "tabular";
    subtotalPosition?: "top" | "bottom" | "off";
  } = {},
): PivotDisplayRow[] {
  const out: PivotDisplayRow[] = [];
  function walk(nodes: PivotRowNode[], parents: PivotRowNode[]) {
    for (const row of nodes) {
      const path = [...parents, row];
      if (!row.children?.length || collapsed.has(row.key)) {
        out.push({ row, path, role: "data" });
        continue;
      }
      if (subtotalPosition === "top") out.push({ row, path, role: "subtotal" });
      else if (layout === "compact") out.push({ row, path, role: "header" });
      walk(row.children, path);
      if (subtotalPosition === "bottom") out.push({ row, path, role: "subtotal" });
    }
  }
  walk(rows, []);
  return out;
}
