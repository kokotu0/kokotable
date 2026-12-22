import columns from "./app/columns.tsx?raw";
import table from "./app/table.tsx?raw";

/** 예제의 '코드 보기'는 한 파일이므로 홈의 열과 표 선언을 먼저 펼친다. */
export function inlineLanding(source: string) {
  if (!source.includes('from "./app/table"')) return source;
  const options = table.slice(table.indexOf("  const table ="), table.indexOf("  return table;"));
  const detail = table.slice(table.indexOf("function OrderItems"));
  const fields = columns.slice(columns.indexOf("const STATUS"))
    .replace(/^export function orderColumns.*$/m, "")
    .replace(/\bgetList\(/g, "lookup(")
    .replace(/  return \{ columns, advancedColumns \};[\s\S]*/, "")
    .replace(/^  /gm, "");
  return source
    .replace('import { orderColumns } from "./app/columns";', 'import { defineColumns, cascade, load } from "kokotable";')
    .replace('import { useOrders } from "./app/table";', 'import { useKokoTable } from "kokotable/table";\nimport { useRenderer } from "kokotable/renderers/core";')
    .replace(/const sets = orderColumns.*\r?\nexport const .* = sets;/, () => fields + detail)
    .replace("  const table = useOrders(source, sets, opts);", () => options.trimEnd())
    // 코드 보기에는 그룹핑 스위치의 참·거짓이 항상 들어간다.
    .replace("opts.grouping ?? true", "opts.grouping")
    .replace("opts.grouping !== false", "opts.grouping");
}
