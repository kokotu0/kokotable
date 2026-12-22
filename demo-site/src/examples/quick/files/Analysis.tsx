import { useEffect, useMemo, useState } from "react";
import { filterAndSortRows } from "kokotable/engine";
import { KokoTable, PivotTable, useKokoTable } from "kokotable/table";
import { useDemoSettings } from "../../../siteMode";
import appearance from "../../_frame/appearance.css?raw";
import { fileColumns, filePivot } from "./code";
import helpers from "./code.tsx?raw";
import type { Field, Row } from "./types";

const literal = (value: unknown) => (JSON.stringify(value) ?? "undefined").replaceAll("<", "\\u003c");
const limit = "피벗은 행 200종, 열 40종까지 표시합니다. 필터로 범위를 좁히거나 기준을 바꿔 주세요.";

export function Analysis({ fields, rows, onCode }: {
  fields: Field[];
  rows: Row[];
  onCode: (code: string) => void;
}) {
  const { renderer, searchMode, density, spacing, striped, lines } = useDemoSettings();
  const columns = useMemo(() => fileColumns(fields, rows), [fields, rows]);
  const table = useKokoTable({
    features: { group: true },
    rows, columns, history: true,
    apply: searchMode === "auto" ? "instant" : "button",
    initial: { pageSize: 10 },
  });
  const failed = table.status === "error";
  const filtered = useMemo(() => failed ? [] : filterAndSortRows(rows, columns, table.request),
    [rows, columns, table.request, failed]);
  const [pivot, setPivot] = useState(false);
  const numbers = fields.filter(field => field.type === "number");
  const [measure, setMeasure] = useState(() => (numbers.find(f => f.format === "currency") ?? numbers[0])?.key ?? "");
  const [vertical, setVertical] = useState(() =>
    (fields.find(f => /등급|grade/i.test(f.header)) ?? fields.find(f => /channel|채널/i.test(f.header)) ?? fields.find(f => f.type !== "number" && f.format !== "badge") ?? fields[0]).key);
  const [horizontal, setHorizontal] = useState(() =>
    (fields.find(f => f.key !== vertical && f.format === "badge") ?? fields.find(f => f.key !== vertical) ?? fields[0]).key);
  const result = useMemo(() => pivot ? filePivot(filtered, vertical, horizontal, measure) : undefined,
    [pivot, filtered, vertical, horizontal, measure]);
  const title = (key: string) => fields.find(f => f.key === key)?.header;
  const corner = fields.find(f => f.key === vertical)?.label ?? title(vertical);
  // 지금 표의 묶기 · 정렬 · 연산자를 복사할 코드의 처음 상태로 싣는다
  const initial = {
    pageSize: 10,
    ...(table.sort.by.length && { sort: table.sort.by }),
    ...(table.group.by.length && { groupBy: table.group.by }),
    ...(Object.keys(table.filters.operators).length && { operators: table.filters.operators }),
  };
  const source = `import { useMemo } from "react";
import { filterAndSortRows } from "kokotable/engine";
import { KokoProvider, KokoTable, PivotTable, useKokoTable } from "kokotable/table";
import { ${renderer}Renderer } from "kokotable/renderers/${renderer}";
${helpers}
const fields: Column[] = ${literal(fields.map(({ key, header, type, format }) => ({ key, header, type, format })))};
const empty: Row[] = [];
export default function MyTable({ rows = empty }: { rows?: Row[] } = {}) {
  const columns = useMemo(() => fileColumns(fields, rows), [rows]);
  const table = useKokoTable({
    features: { group: true },
    rows, columns, history: true,${searchMode === "auto" ? `\n    apply: "instant",` : ""}
    initial: ${literal(initial)},
  });
  const filtered = table.status === "error" ? [] : filterAndSortRows(rows, columns, table.request);
  const pivot = filePivot(filtered, ${literal(vertical)}, ${literal(horizontal)}, ${literal(measure)});
  return (
    <KokoProvider renderer={${renderer}Renderer} defaults={{ density: ${literal(density)} }}><div className="koko-demo" data-spacing={${literal(spacing)}} data-striped={${literal(striped)}} data-lines={${literal(lines)}}>
      <style>{${literal(appearance)}}</style>
      <p>조건에 맞는 행 {filtered.length}건</p>
      <KokoTable table={table} searchPlacement="toolbar" />
      <details open={${pivot}}>
        <summary>피벗 보기</summary>
        {pivot ? <PivotTable result={pivot} showTotal corner={${literal(corner)}} /> : <p>${limit}</p>}
      </details>
    </div></KokoProvider>
  );
}`;
  useEffect(() => { onCode(source); }, [source, onCode]);

  const options = fields.map(f => <option key={f.key} value={f.key}>{f.header}</option>);
  const total = filtered.reduce((sum, row) => sum + Number(row[measure] ?? 0), 0);
  return <div className="ex-live shop-shadcn" style={{ minWidth: 0 }}>
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, marginBlock: 12 }}>
      <strong role="status">조건에 맞는 행 {filtered.length.toLocaleString("ko-KR")}건
        {measure && ` · ${title(measure)} 합계 ${total.toLocaleString("ko-KR")}`}</strong>
      {numbers.length > 0 && <label>합계 열 <select value={measure} onChange={e => setMeasure(e.target.value)}>
        <option value="">건수만</option>
        {numbers.map(f => <option key={f.key} value={f.key}>{f.header}</option>)}
      </select></label>}
      <button type="button" className="ex-btn" aria-expanded={pivot} onClick={() => setPivot(!pivot)}>
        {pivot ? "피벗 닫기" : "피벗 보기"}
      </button>
    </div>
    {pivot && <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginBottom: 10 }}>
        <label>행 기준 <select value={vertical} onChange={e => setVertical(e.target.value)}>{options}</select></label>
        <label>열 기준 <select value={horizontal} onChange={e => setHorizontal(e.target.value)}>{options}</select></label>
      </div>
      {!filtered.length ? <p>조건에 맞는 행이 없습니다.</p> : result ?
        <div style={{ overflowX: "auto" }}><PivotTable result={result} showTotal corner={corner} /></div>
        : <p role="alert">{limit}</p>}
    </>}
    <KokoTable table={table} density={density} searchPlacement="toolbar" />
  </div>;
}
