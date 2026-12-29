import { useState } from "react";
import { createLocalStoragePresetStore, usePresets, defineColumns, type PivotSpec } from "kokotable";
import { type PivotField, PresetBar, PivotConfigPanel, PivotView, useKokoTable } from "kokotable/table";
import { useOrderPivot, orderSearchFields } from "../_shared/orderPivot";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "패널에서 행, 열, 값 바꾸기",
  try: "값에 주문 수를 더하고, 데이터 필터에서 고객 등급을 VIP로 고르세요. 오른쪽 위의 ‘차트’를 누르면 같은 결과가 차트로 바뀝니다.",
  modes: ["server", "client"],
  resource: "orders",
  pivot: true,
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "mode", label: "실행 방식", default: "auto",
    choices: [{ value: "auto", label: "자동" }, { value: "manual", label: "수동" }],
  },
  {
    kind: "radio", key: "view", label: "처음 보기", default: "table", remount: true,
    choices: [{ value: "table", label: "표" }, { value: "chart", label: "차트" }],
  },
];

const store = createLocalStoragePresetStore("kokotable-docs:pivot");
const CHANNELS = ["온라인", "매장", "전화"];
const GRADES = ["VIP", "GOLD", "NORMAL"];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", filter: false },
  { type: "text", key: "channel", header: "채널", options: CHANNELS },
  { type: "text", key: "customer.grade", header: "고객 등급", options: GRADES, filter: "multiSelect" },
  { type: "number", key: "amount", header: "금액", group: { transforms: ["range_100k", "range_1m"] } },
  { type: "date", key: "ordered_at", header: "주문일" },
]);

const fields: PivotField[] = [
  { id: "order_no", label: "주문번호", type: "text" },
  { id: "channel", label: "채널", type: "text", display: {
    customizable: true, options: [
      { id: "name", label: "채널명", template: "{label}" },
      { id: "full", label: "코드 + 채널명", template: "[{code}] {label}" },
    ], default: "name", attributes: value => ({ code: ({ 온라인: "ON", 매장: "ST", 전화: "TEL" } as Record<string, string>)[String(value)] ?? null }),
  } },
  { id: "customer.grade", label: "고객 등급", type: "text" },
  { id: "amount", label: "금액", type: "number", transforms: ["none", "range_100k", "range_1m"], numberFormats: [
    { label: "원", format: { unit: "원", decimals: 0 } },
    { label: "만원", format: { unit: "만원", scale: 10000, decimals: 1 } },
  ] },
  { id: "ordered_at", label: "주문일", type: "date", display: { customizable: true, options: [
    { id: "month", label: "연월 (2026-03)", template: "{YYYY}-{MM}", transforms: ["year_month"] },
    { id: "short", label: "월 (03)", template: "{MM}", transforms: ["year_month", "month"] },
    { id: "year", label: "연도 (2026)", template: "{YYYY}", transforms: ["year"] },
    { id: "date", label: "날짜 (03.01)", template: "{MM}.{DD}", transforms: ["date"] },
  ] } },
];

const first: PivotSpec = {
  axes: [[{ source: "channel" }], [{ source: "ordered_at", transform: "year_month" }]],
  values: [{ agg: "sum", source: "amount" }],
};

// 긴 목록은 앞 20개만 글로 만든다
const brief = (_: string, value: unknown) => Array.isArray(value) && value.length > 20 ? [...value.slice(0, 20), `… 외 ${value.length - 20}개`] : value;

export default function Orders({ source, opts }: ExampleProps<OrderRow>) {
  // 표는 그리지 않는다 — 고를 거리(열)와 데이터 필터(검색 조건)를 패널에 주고, 교차표가 그 조건을 센다
  const table = useKokoTable({
    ...source,
    key: "order-pivot",
    urlSync: { paramKey: "analysis" },
    columns,
    searchIn: orderSearchFields,
  });
  const [spec, setSpec] = useState<PivotSpec>(first);
  const presets = usePresets({ table, store, pivot: spec, setPivot: setSpec, pivotOnly: true });
  const [exchange, setExchange] = useState<unknown>();
  const pivot = useOrderPivot(table, spec, setSpec, setExchange, fields);
  return (
    // 넓은 화면은 패널 옆에 결과, 좁은 화면은 패널(폭 전체) 아래에 결과
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-start", gap: 16 }}>
      <div style={{ width: "100%" }}>
        <PresetBar presets={presets} scopes={["user"]} saveVariant="button" messages={{ empty: "피벗 보기만 저장합니다" }} />
      </div>
      <PivotConfigPanel fields={fields} conditions={opts.mode === "manual" ? "panel" : "result"} criteria table={table} spec={spec} onSpecChange={setSpec} pivot={pivot} mode={opts.mode} defaultFiltersOpen />
      <PivotView fields={fields} resultConditions={opts.mode !== "manual"} exportable layoutPicker showAsPicker pivot={pivot} spec={spec} table={table} defaultView={opts.view} tableProps={{ maxHeight: 720 }} />
      <details style={{ width: "100%", minWidth: 0 }}>
        <summary>피벗 설정 · 결과{table.mode === "server" ? " · 마지막 서버 요청과 응답" : ""} JSON</summary>
        <pre style={{ maxHeight: 360, overflow: "auto" }}>
          {JSON.stringify({ spec, depth: pivot.depth, path: pivot.path, exchange, result: pivot.result }, brief, 2)}
        </pre>
      </details>
    </div>
  );
}
