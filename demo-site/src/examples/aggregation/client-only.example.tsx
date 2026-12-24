import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "서버 모드에서 쓸 수 없는 집계 함수",
  try: "데이터 모드를 바꿔 비교하세요. 중간값과 표준편차는 클라이언트 모드에서만 나옵니다.",
  modes: ["client", "server"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "shared", label: "공통 집계", default: "sum", remount: true,
    choices: [{ value: "sum", label: "합계" }, { value: "avg", label: "평균" }],
  },
];

const GRADES = ["VIP", "GOLD", "NORMAL"];

// 11월 한 달로 좁혀 시작한다 — 펼친 그룹은 그 안의 행을 모두 그리므로(클라이언트 모드)

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const columns = useMemo(() => defineColumns<OrderRow>([
    { type: "text", key: "customer.grade", group: true, header: "고객 등급", options: GRADES },
    // median · stddev 는 브라우저만 계산한다 — 서버로 가는 본문에서는 빠진다
    { type: "number", key: "amount", header: "금액", size: 210, agg: [opts.shared, "median", "stddev"], cell: { format: { currency: "KRW" } } },
    { type: "date", key: "ordered_at", group: true, header: "주문일" },
    { type: "text", key: "order_no", header: "주문번호", size: 210 },
  ]), [opts.shared]);
  const table = useKokoTable({
    features: { group: true },
    ...source,
    columns,
    initial: { groupBy: ["customer.grade"], filters: { ordered_at: ["2026-11-01", "2026-11-30"] }, pageSize: 10 },
  });
  return <KokoTable table={table} />;
}
