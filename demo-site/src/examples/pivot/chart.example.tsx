import { useMemo } from "react";
import { Area, Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { defineColumns, type PivotChartPlan, type PivotSpec } from "kokotable";
import { KokoTable, PivotTable, useKokoTable } from "kokotable/table";
import { useOrderPivot, orderSearchFields } from "../_shared/orderPivot";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "피벗 결과를 차트로 그리기",
  try: "값을 금액 평균으로 바꾸세요. 쌓은 막대가 선으로 바뀌고 이유가 나옵니다.",
  modes: ["server", "client"],
  resource: "orders",
  pivot: true,
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "agg", label: "값", default: "sum",
    choices: [{ value: "sum", label: "금액 합계" }, { value: "avg", label: "금액 평균" }, { value: "count", label: "주문 수" }],
  },
  {
    kind: "radio", key: "unit", label: "열 단위", default: "year_month",
    choices: [{ value: "year_month", label: "연-월" }, { value: "year_quarter", label: "연-분기" }],
  },
];

const CHANNELS = ["온라인", "매장", "전화"];
const GRADES = ["VIP", "GOLD", "NORMAL"];
const COLORS = ["#2563c5", "#008275", "#c96212", "#8652bf", "#ca375c", "#658524", "#0e7490", "#a16207", "#4f46e5", "#6b7280"];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 210 },
  { type: "text", key: "channel", header: "채널", options: CHANNELS },
  { type: "text", key: "customer.grade", header: "고객 등급", options: GRADES, filter: "multiSelect" },
  { type: "number", key: "amount", header: "금액" },
  { type: "date", key: "ordered_at", header: "주문일" },
]);

export default function Orders({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    searchIn: orderSearchFields,
    initial: { pageSize: 5 },
  });
  const spec = useMemo<PivotSpec>(() => ({
    axes: [[{ source: "channel" }], [{ source: "ordered_at", transform: opts.unit }]],
    values: [{ agg: opts.agg, source: opts.agg === "count" ? "order_no" : "amount" }],
  }), [opts.agg, opts.unit]);
  const pivot = useOrderPivot(table, spec);
  return (
    <>
      <KokoTable table={table} filterProps={{ gridCols: { xs: 1, sm: 2, md: 2, lg: 2, xl: 2 } }} />
      {/* 주문일이 열 그룹이므로 열을 가로축에 놓고 채널별 추이를 본다 */}
      {pivot.result && <PlanChart plan={pivot.chart(undefined, { x: "columns" })!} />}
      <PivotTable pivot={pivot} heatmap maxHeight={240} corner="채널" />
    </>
  );
}

/** 추천 모양을 recharts 로 — 긴 꼴을 눈금마다 한 줄인 넓은 꼴로 편다 */
function PlanChart({ plan }: { plan: PivotChartPlan }) {
  if (plan.mark === "heatmap") return <p role="note">갈래가 너무 많아 차트 대신 아래 표의 셀 색으로 봅니다.</p>;
  const data = plan.ticks.map((tick) => ({
    label: tick.band ? `${tick.band} ${tick.label}` : tick.label,
    ...Object.fromEntries(plan.series.map((s) => [s.key, plan.rows.find((r) => r.x === tick.key && (r.color ?? s.key) === s.key)?.value ?? null])),
  }));
  const stacked = plan.mark === "stackedBar" || plan.mark === "stackedArea";
  const compact = new Intl.NumberFormat("ko-KR", { notation: "compact", maximumFractionDigits: 1 });
  return (
    <figure style={{ margin: "12px 0" }} aria-label="교차표 차트">
      <figcaption style={{ fontSize: 12, opacity: 0.75, marginBottom: 4 }}>
        추천 모양 <code>{plan.mark}</code>{plan.note && ` — ${plan.note}`}
      </figcaption>
      <ResponsiveContainer width="100%" height={260}>
        <ComposedChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 11 }} interval="preserveStartEnd" />
          <YAxis tickFormatter={(v: number) => compact.format(v)} tick={{ fontSize: 11 }} width={48} />
          <Tooltip formatter={(v) => (typeof v === "number" ? Math.round(v).toLocaleString("ko-KR") : "—")} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          {plan.series.map((s, i) => {
            const color = COLORS[i % COLORS.length];
            const common = { dataKey: s.key, name: s.label, ...(stacked && { stackId: "all" }) };
            if (plan.mark === "line") return <Line key={s.key} {...common} type="monotone" stroke={color} dot={false} connectNulls={false} />;
            if (plan.mark === "area" || plan.mark === "stackedArea") return <Area key={s.key} {...common} type="monotone" stroke={color} fill={color} fillOpacity={0.35} />;
            return <Bar key={s.key} {...common} fill={color} />;
          })}
        </ComposedChart>
      </ResponsiveContainer>
    </figure>
  );
}
