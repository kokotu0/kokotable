import { useState } from "react";
import { defineColumns, type PivotSpec } from "kokotable";
import { PivotConfigPanel, PivotView, useKokoTable, usePivot, type PivotViewMode } from "kokotable/table";
import { makeRows, type SalesRow } from "../data";

const rows = makeRows(400);

const columns = defineColumns<SalesRow>([
  { type: "number", key: "idx", header: "번호", filter: false },
  { type: "text", key: "channel", header: "채널", options: ["쿠팡", "네이버", "자사몰", "오프라인"], filter: "multiSelect" },
  { type: "text", key: "region", header: "지역", options: ["서울", "부산", "대구", "광주"], filter: "multiSelect" },
  { type: "text", key: "status", header: "상태", options: ["대기", "진행", "완료", "취소"], filter: false },
  { type: "text", key: "customer", header: "거래처", filter: false },
  { type: "number", key: "amount", header: "금액", filter: false },
  { type: "number", key: "quantity", header: "수량", filter: false },
  { type: "date", key: "ordered_at", header: "주문일" },
]);

/** 채널 × 주문월 · 금액 합계 — 키트 이야기와 피벗 이야기가 같이 쓴다 */
export const FIRST_PIVOT: PivotSpec = {
  axes: [[{ source: "channel" }], [{ source: "ordered_at", transform: "year_month" }]],
  values: [{ source: "amount", agg: "sum" }, { source: "idx", agg: "count" }],
};

/** 설정 패널 왼쪽 · 결과 오른쪽(좁은 화면은 위아래) — 네 키트에서 같은 코드 */
export function PivotWorkspace({ mode = "auto", view, spec: first = FIRST_PIVOT }: { mode?: "auto" | "manual"; view?: PivotViewMode; spec?: PivotSpec }) {
  const table = useKokoTable({ rows, columns, initial: { pageSize: 10 } });
  const [spec, setSpec] = useState<PivotSpec>(first);
  const pivot = usePivot(table, spec, { onSpecChange: setSpec });
  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-start">
      <PivotConfigPanel table={table} spec={spec} onSpecChange={setSpec} pivot={pivot} mode={mode} defaultFiltersOpen defaultCollapsed={view === "chart"} />
      <PivotView pivot={pivot} spec={spec} table={table} defaultView={view} tableProps={{ maxHeight: 520 }} />
    </div>
  );
}
