import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "채널별 주문 건수와 합계, 평균",
  try: "온라인 줄에서 금액의 합계를 누르고 평균을 고르세요. 모든 채널의 금액이 평균으로 바뀝니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "average", label: "금액 평균", default: true, remount: true },
  { kind: "switch", key: "quantity", label: "수량 합계", default: true, remount: true },
];

const STATUS = ["대기", "진행", "완료", "취소"];
const CHANNELS = ["온라인", "매장", "전화"];

// 11월 한 달로 좁혀 시작한다 — 펼친 그룹은 그 안의 행을 모두 그리므로(클라이언트 모드)

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const columns = useMemo(() => defineColumns<OrderRow>([
    { type: "text", key: "channel", group: true, header: "채널", options: CHANNELS },
    { type: "number", key: "amount", header: "금액", size: 210, agg: opts.average ? ["sum", "avg"] : "sum", cell: { format: { currency: "KRW" } } }, // 숫자 열은 합계
    { type: "number", key: "quantity", header: "수량", size: 140, agg: opts.quantity ? "sum" : undefined },
    { type: "text", key: "status", group: true, header: "상태", align: "center", options: STATUS, agg: "count_distinct" }, // 글자 열은 고유 개수
    { type: "date", key: "ordered_at", group: true, header: "주문일", agg: "max" }, // 날짜 열은 가장 늦은 날
    { type: "text", key: "order_no", header: "주문번호", size: 210 },
  ]), [opts.average, opts.quantity]);
  const table = useKokoTable({
    features: { group: true },
    ...source,
    columns,
    initial: { groupBy: ["channel"], filters: { ordered_at: ["2026-11-01", "2026-11-30"] }, pageSize: 10 },
  });
  return <KokoTable table={table} />;
}
