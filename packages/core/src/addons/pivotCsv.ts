import { pivotDisplayRows } from "../pivot/displayRows";
import type { PivotResult, PivotRowNode } from "../pivot/runClientPivot";
import { toCsv } from "./exportData";

/** CSV에 표시할 값과 행 머리 · 소계 · 총계 · 접힘 설정. */
export interface PivotCsvOptions {
  valueKeys?: string[];
  valueLabels?: Record<string, string>;
  rowLabels?: readonly string[];
  layout?: "compact" | "tabular";
  subtotalPosition?: "top" | "bottom" | "off";
  showRowTotal?: boolean;
  showColumnTotal?: boolean;
  totalLabel?: string;
  /** 전체 출력용 표시 서식. 생략하면 원래 숫자를 보존한다. */
  formatValue?: (value: unknown, context: { valueKey: string; leafKey?: string; row?: PivotRowNode; total: boolean }) => string | number;
  collapsed?: ReadonlySet<string>;
}

/** 피벗의 머리 단계와 표시 행을 CSV로 내보낸다. 값 보기 계산은 반영하고, 단위와 반올림을 붙이지 않는다. */
export function pivotToCsv(result: PivotResult, options: PivotCsvOptions = {}): string {
  const matrix = pivotMatrix(result, options);
  return matrixCsv(matrix);
}

/** 표의 머리와 표시 행을 같은 순서로 추출한다. 파일 작성기와 인쇄가 공유한다. */
export function pivotMatrix(result: PivotResult, options: PivotCsvOptions = {}): (number | string | null)[][] {
  const { valueKeys = result.valueKeys, totalLabel = "합계", collapsed = new Set<string>() } = options;
  const rows = pivotDisplayRows(result.rows, collapsed, options);
  const tabular = options.layout === "tabular";
  const sources: string[] = [];
  let node: PivotRowNode | undefined = result.rows[0];
  while (node) {
    sources.push(node.source);
    node = node.children?.[0];
  }
  const width = tabular ? Math.max(1, sources.length) : 1;
  const rowHeads = Array.from({ length: width }, (_, i) => options.rowLabels?.[i] ?? sources[i] ?? "");
  const leaves: (string | null)[] = [...result.leafKeys];
  if (options.showRowTotal !== false && result.columns[0]?.source !== "") leaves.push(null);

  const matrix: (number | string | null)[][] = [];
  const blank = Array<string>(width).fill("");
  const levels = result.leafLabels[result.leafKeys[0]!]?.length || 1;
  for (let i = 0; i < levels; i++) {
    const labels = leaves.flatMap(leaf => {
      const label = leaf === null ? (i === 0 ? totalLabel : "") : result.leafLabels[leaf]?.[i] ?? "";
      return valueKeys.map(() => label);
    });
    matrix.push([...(i === 0 ? rowHeads : blank), ...labels]);
  }
  if (valueKeys.length > 1) {
    matrix.push([...blank, ...leaves.flatMap(() => valueKeys.map(key => options.valueLabels?.[key] ?? key))]);
  }
  const values = (group?: Pick<PivotRowNode, "cells" | "total">) => leaves.flatMap(leaf =>
    valueKeys.map(key => {
      const value = (leaf === null ? group?.total : group?.cells[leaf])?.[key];
      if (value == null) return null;
      const row = group && "key" in group ? group as PivotRowNode : undefined;
      return options.formatValue?.(value, { valueKey: key, leafKey: leaf ?? undefined, row, total: !row || leaf === null })
        ?? (typeof value === "number" ? value : String(value));
    }));
  for (const { row, role, path } of rows) {
    const labels = tabular ? blank.map((_, i) => path[i]?.label ?? "") : ["  ".repeat(row.depth) + row.label];
    if (role === "subtotal" && options.subtotalPosition === "bottom") labels[tabular ? row.depth : 0] += " " + totalLabel;
    matrix.push([...labels, ...values(role === "header" ? undefined : row)]);
  }
  if (options.showColumnTotal !== false && result.rows[0]?.source !== "") {
    matrix.push([totalLabel, ...blank.slice(1), ...values({ cells: result.colTotals, total: result.grandTotal })]);
  }
  return matrix;
}

function matrixCsv(matrix: (number | string | null)[][]) {
  // 머리도 행으로 보내 모든 단계에 같은 따옴표와 수식 주입 방어를 적용한다.
  return toCsv({
    headers: [], rows: matrix, columnKeys: matrix[0]!.map((_, i) => String(i)),
    readValue: (row, key) => (row as unknown[])[Number(key)],
  }, { showColumnHeaders: false, format: value => String(value ?? "") });
}
