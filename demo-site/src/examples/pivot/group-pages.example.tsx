import { useState } from "react";
import { usePagedPivot, type PivotSpec } from "kokotable";
import { decodePivotView, encodePivotView, runClientPivot } from "kokotable/engine";
import { PivotConfigPanel, PivotView, type PivotDocument, type PivotField, type PivotOutputOptions } from "kokotable/table";
import type { ExampleMeta, ExampleProps, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "그룹마다 페이지를 나눠 보고 전체 내보내기",
  try: "다음 페이지로 넘겨 다른 채널을 보세요. ‘내보내기’에서 고른 파일에는 모든 채널이 들어 있습니다.",
  modes: ["client"],
  resource: "orders",
  local: true,
  pivot: true,
};

export const controls: ExampleControl[] = [
  { kind: "number", key: "groupsPerPage", label: "한 페이지의 그룹 수", default: 1, min: 1, max: 3, step: 1 },
];

// 예제 안에서만 전체 주문을 센다. 앱에서는 getPage와 getAll을 각 서버 요청으로 바꾼다.
const orders = [
  { channel: "매장", status: "대기", amount: 120000, day: "2025-11-04" },
  { channel: "매장", status: "취소", amount: 60000, day: "2026-11-03" },
  { channel: "온라인", status: "완료", amount: 450000, day: "2026-10-03" },
  { channel: "온라인", status: "완료", amount: 900000, day: "2026-11-04" },
  { channel: "전화", status: "대기", amount: 320000, day: "2026-10-01" },
  { channel: "전화", status: "대기", amount: 160000, day: "2026-11-05" },
];
const fields: PivotField[] = [
  { id: "channel", label: "채널", type: "text" },
  { id: "status", label: "상태", type: "text" },
  { id: "day", label: "주문일", type: "date" },
  { id: "amount", label: "금액", type: "number" },
];
const initial: PivotSpec = {
  axes: [[{ source: "channel" }], [{ source: "status" }]],
  values: [{ source: "amount", agg: "sum" }],
};
function all(spec: PivotSpec) {
  const result = runClientPivot(orders, spec);
  return { groupCount: result.rows.length, result };
}

async function excel({ rows, signal }: PivotDocument) {
  const { default: write } = await import("write-excel-file/browser");
  const blob = await write(rows).toBlob();
  if (signal.aborted) return;
  const href = URL.createObjectURL(blob);
  Object.assign(document.createElement("a"), { href, download: "orders.xlsx" }).click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

export function GroupPages({ preview = false, pageSize = 1 }: { preview?: boolean; pageSize?: number }) {
  const [spec, setSpec] = useState(initial);
  const [saved, save] = useState("");
  const [request, setRequest] = useState<unknown>();
  const [document, show] = useState<{ title: string; data: PivotDocument }>();
  const [panel, setPanel] = useState(false);
  const [generation, refresh] = useState(0);
  const { pivot, importSpec } = usePagedPivot({
    key: "group-pages", spec, onSpecChange: setSpec, pageSize,
    async getPage({ spec, page, pageSize }) {
      setRequest({ spec, page, pageSize });
      const { result, groupCount } = all(spec);
      const start = page * pageSize;
      return { groupCount, result: { ...result, rows: result.rows.slice(start, start + pageSize) } };
    },
    async getAll({ spec }) { return all(spec); },
  });
  const output: PivotOutputOptions = preview ? {
    csv: data => show({ title: "CSV", data }),
    xlsx: data => show({ title: "XLSX", data }),
    print: data => show({ title: "인쇄", data }),
  } : { xlsx: excel };
  const restore = (next: unknown) => {
    if (importSpec(next)) refresh(n => n + 1);
  };

  const button = { border: "1px solid #94a3b8", borderRadius: 6, padding: "5px 10px", fontSize: 14, cursor: "pointer" };
  return <section data-group-pages="" className={preview ? "shop-shadcn" : undefined} style={{ display: "grid", gap: 12, gridTemplateColumns: "minmax(0, 1fr)" }}>
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
      <button style={button} type="button" aria-expanded={panel} onClick={() => setPanel(!panel)}>피벗 설정 {panel ? "닫기" : "열기"}</button>
      <button style={button} type="button" onClick={() => restore(initial)}>상태별 주문</button>
      <button style={button} type="button" onClick={() => restore({
        ...initial, axes: [initial.axes[0], [{ source: "day", transform: "year_month", hierarchy: false }]],
        compare: { period: "month", mode: "diff" },
      })}>전월 비교 예시</button>
      <button style={button} type="button" onClick={() => save(encodePivotView({ spec, depth: pivot.depth, path: { rows: [...pivot.path.rows], columns: [...pivot.path.columns] } }))}>보기 저장</button>
      <button style={button} type="button" disabled={!saved} onClick={() => restore(decodePivotView(saved)?.spec)}>보기 복원</button>
    </div>
    {preview && <small>‘내보내기’에서 형식을 고르면 저장이나 인쇄 전에 전체 결과를 미리 봅니다.</small>}
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-start", gap: 12 }}>
      <div hidden={!panel} style={{ maxHeight: 480, overflow: "auto", maxWidth: "100%" }}>
        <PivotConfigPanel key={generation} criteria pivot={pivot} spec={spec} fields={fields} initialSpec={initial}
          onSpecChange={setSpec} collapsible={false} />
      </div>
      <div style={{ flex: "1 1 480px", minWidth: 0 }}>
        <PivotView pivot={pivot} spec={spec} fields={fields} output={output} fullscreen exportable showAsPicker
          tableProps={{ corner: spec.axes[0].map(axis => fields.find(field => field.id === axis.source)?.label).join(" › "),
            rowLabels: spec.axes[0].map(axis => fields.find(field => field.id === axis.source)?.label ?? axis.source),
            stickyTotals: true, maxHeight: 360 }} />
      </div>
    </div>
    {document && <dialog aria-label="전체 결과 미리보기" ref={el => { if (el && !el.open) el.showModal(); }}
      style={{ margin: "auto", padding: 20, maxWidth: "90vw", maxHeight: "85vh", overflow: "auto" }}
      onClose={() => show(undefined)}>
      <strong>전체 {document.title} 미리보기</strong>
      {document.title === "CSV" ? <pre>{document.data.csv}</pre> :
        <table><tbody>{document.data.rows.map((row, i) => <tr key={i}>{row.map((cell, j) =>
          <td key={j} style={{ padding: 8, border: "1px solid #999" }}>{cell}</td>)}</tr>)}</tbody></table>}
      <button style={button} type="button" onClick={() => show(undefined)}>닫기</button>
    </dialog>}
    <details><summary>요청 · 결과 JSON</summary>
      <pre style={{ maxHeight: 300, overflow: "auto" }}>{JSON.stringify({ request, spec, result: pivot.result }, null, 2)}</pre>
    </details>
  </section>;
}

export default function Orders({ opts }: ExampleProps<OrderRow>) {
  return <GroupPages pageSize={opts.groupsPerPage} />;
}
