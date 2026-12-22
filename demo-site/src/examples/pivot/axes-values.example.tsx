import { useMemo, useState } from "react";
import { defineColumns, type PivotSpec } from "kokotable";
import { KokoTable, PivotTable, useKokoTable, transposePivot } from "kokotable/table";
import { useOrderPivot, orderSearchFields } from "../_shared/orderPivot";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "행을 두 단계로 나누고 값 바꾸기",
  try: "온라인을 접어 채널 합계만 비교하세요. ‘축 뒤집기’를 누르면 행과 열이 서로 바뀝니다.",
  modes: ["server", "client"],
  resource: "orders",
  pivot: true,
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "collapsed", label: "처음에 접기", default: false, remount: true },
  { kind: "switch", key: "total", label: "합계 표시", default: true },
];

const STATUS = ["대기", "진행", "완료", "취소"];
const CHANNELS = ["온라인", "매장", "전화"];
const GRADES = ["VIP", "GOLD", "NORMAL"];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 210 },
  { type: "text", key: "channel", header: "채널", options: CHANNELS },
  { type: "text", key: "customer.grade", header: "고객 등급", options: GRADES },
  { type: "text", key: "status", header: "상태", align: "center", options: STATUS, filter: "multiSelect" },
  { type: "number", key: "amount", header: "금액" },
]);

const spec: PivotSpec = {
  axes: [
    [{ source: "channel" }, { source: "customer.grade" }],
    [{ source: "status" }],
  ],
  // 값이 여럿이어도 PivotTable 은 한 번에 하나(valueKey)를 그린다
  values: [
    { agg: "sum", source: "amount" },
    { agg: "avg", source: "amount" },
    { agg: "count", source: "order_no" },
  ],
};
const VALUES: Array<[string, string]> = [["amount_SUM", "금액 합계"], ["amount_AVG", "금액 평균"], ["order_no_COUNT", "주문 수"]];

export default function Orders({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    searchIn: orderSearchFields,
    initial: { pageSize: 5 },
  });
  const [valueKey, setValueKey] = useState("amount_SUM");
  const [transposed, setTransposed] = useState(false);
  const activeSpec = useMemo(() => transposed ? transposePivot(spec) : spec, [transposed]);
  const pivot = useOrderPivot(table, activeSpec);
  return (
    <>
      <KokoTable table={table} filterProps={{ gridCols: { xs: 1, sm: 2, md: 2, lg: 2, xl: 2 } }} />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
        <div className="seg">
          {VALUES.map(([key, label]) => <button type="button" key={key} aria-pressed={key === valueKey} onClick={() => setValueKey(key)}>{label}</button>)}
        </div>
        <button type="button" className="ex-btn" aria-pressed={transposed} onClick={() => setTransposed((t) => !t)}>축 뒤집기</button>
      </div>
      <PivotTable
        pivot={pivot}
        valueKey={valueKey}
        defaultCollapsed={opts.collapsed ? "all" : "none"}
        showTotal={opts.total}
        maxHeight={360}
        formatValue={(v) => (typeof v === "number" ? Math.round(v).toLocaleString("ko-KR") : "")}
      />
    </>
  );
}
