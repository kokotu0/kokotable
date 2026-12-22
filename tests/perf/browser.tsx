import { useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { ThemeProvider } from "@mui/material";
import { defineColumns, type PivotSpec } from "kokotable";
import { runClientPivot, transposePivot } from "kokotable/engine";
import { KokoProvider, PivotTable, useKokoTable } from "kokotable/table";
import { VirtualKokoTable } from "kokotable/table/virtual";
import { muiRenderer } from "kokotable/renderers/mui";
import { shadcnRenderer } from "kokotable/renderers/shadcn";
import { PivotTable as ShopPivot } from "@/components/kokotable/pivot-table";
import { light } from "../../demo-site/src/themes";
import ShopTable from "../../demo-site/src/shadcn/ShopTable";
import { makeRows } from "../../stories/data";
import "../../demo-site/src/site.css";

const params = new URLSearchParams(location.search);
const shop = params.get("kit") === "shadcn";
const data = makeRows(Number(params.get("rows"))).map(({ customer, ...row }) => ({
  ...row, customer: { name: customer },
}));
type Order = (typeof data)[number];
const columns = defineColumns<Order>([
  { type: "number", key: "idx", header: "번호" },
  { type: "text", key: "customer.name", group: true, header: "거래처" },
  { type: "text", id: "customerLabel", header: "거래처 표시", value: (row) => `${row.customer.name} (${row.quantity})` },
  { type: "number", key: "quantity", header: "수량", edit: true },
  { type: "number", key: "amount", header: "금액", agg: ["sum", "avg"] },
  { type: "text", key: "channel", group: true, header: "채널" },
  { type: "text", key: "region", group: true, header: "지역" },
  { type: "text", key: "status", group: true, header: "상태" },
]);
const screen = {
  contentProps: { editing: { mode: "cell", activate: "singleClick" } as const },
  paginationProps: { pageSizeOptions: [100, 500, 1000] },
};

function Orders() {
  const table = useKokoTable({
    features: { group: true },
    key: "orders-perf", data, columns, rowId: row => String(row.idx),
    apply: "instant",
    searchIn: ["customerLabel"],
    history: true,
    initial: { pageSize: 1000 },
  });
  const [marked, setMarked] = useState(false);
  return (
    <div data-total={table.total}>
      <button id="group" onClick={() => table.group.set(["channel", "region"])}>두 단계 묶기</button>
      <button id="undo" onClick={table.history?.back}>되돌리기</button>
      <button id="column" onClick={() => table.tanstack.getColumn("amount")!.toggleVisibility()}>금액 열 표시 전환</button>
      {shop && <button id="mark" onClick={() => setMarked(!marked)}>강조 표시 전환</button>}
      {shop ? <ShopTable table={table} screen={screen} density="comfortable" virtual
        classNames={marked ? { row: "marked-row", cell: "marked-cell" } : undefined} />
        : <VirtualKokoTable table={table} maxHeight={480} estimateRowHeight={37} {...screen} />}
    </div>
  );
}

// 사이트의 축·값 전환 예제처럼 값 선택은 계산해 둔 결과를 바꿔 그린다.
const spec: PivotSpec = {
  axes: [[{ source: "channel" }, { source: "region" }], [{ source: "status" }]],
  values: [{ agg: "SUM", source: "amount" }, { agg: "AVG", source: "amount" }, { agg: "COUNT", source: "idx" }],
};
function Pivot() {
  const [axis, setAxis] = useState(false);
  const [average, setAverage] = useState(false);
  const result = useMemo(() => runClientPivot(data, axis ? transposePivot(spec) : spec, { columns }), [axis]);
  const Table = shop ? ShopPivot : PivotTable;
  return (
    <div className={shop ? "shop-shadcn" : undefined}>
      <button id="axis" onClick={() => setAxis(!axis)}>축 뒤집기</button>
      <button id="value" onClick={() => setAverage(!average)}>합계·평균 바꾸기</button>
      <Table result={result} valueKey={average ? "amount_AVG" : "amount_SUM"} maxHeight={480} showTotal />
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <ThemeProvider theme={light}>
    <KokoProvider renderer={shop ? shadcnRenderer : muiRenderer}>{params.has("pivot") ? <Pivot /> : <Orders />}</KokoProvider>
  </ThemeProvider>,
);
