import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "언제 조회하나 — 검색 버튼과 즉시 조회",
  try: "데모 설정의 ‘필터 적용’을 ‘검색 버튼’으로 바꾸고 고객에 이름을 입력하세요. ‘검색’을 누를 때까지 목록이 바뀌지 않습니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "channelImmediate", label: "채널 즉시 조회", default: true, disabledValue: false, disabled: (_, { searchMode }) => searchMode === "button" && "검색 버튼을 쓸 때는 검색을 눌러야 적용됩니다." },
  { kind: "number", key: "debounceMs", disabled: (_, { searchMode }) => searchMode === "button" && "검색 버튼을 쓸 때는 검색을 눌러야 적용됩니다.", label: "고객 입력 대기", default: 500, min: 0, max: 1500, step: 100, unit: "ms" },
];

const CHANNEL = ["온라인", "매장", "전화"];

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const columns = useMemo(() => defineColumns<OrderRow>([
    { type: "text", key: "order_no", header: "주문번호", size: 200 },
    { type: "text", key: "channel", header: "채널", options: CHANNEL, filter: { apply: opts.searchMode === "auto" ? "instant" : undefined, debounceMs: opts.channelImmediate ? 0 : undefined } },
    { type: "text", key: "customer.name", header: "고객", filter: { apply: opts.searchMode === "auto" ? "instant" : undefined, debounceMs: opts.debounceMs } },
    { type: "number", key: "amount", header: "금액" },
  ]), [opts.channelImmediate, opts.debounceMs, opts.searchMode]);
  const table = useKokoTable({
    ...source,
    columns,
  });
  return <KokoTable table={table} />;
}
