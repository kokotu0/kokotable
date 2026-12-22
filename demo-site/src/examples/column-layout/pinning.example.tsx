import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "왼쪽과 오른쪽에 열 고정하기",
  try: "표를 가로로 밀면 주문번호와 고객은 왼쪽에, 금액은 오른쪽에 남습니다. 상태 헤더의 ⋮에서 '왼쪽 고정'을 누르면 상태가 고객 옆에 붙습니다.",
  modes: ["server", "client"],
  resource: "orders",
};

// 열의 pin 은 표를 처음 열 때 읽는다 — 바꾸면 표를 새로 띄운다
export const controls: ExampleControl[] = [
  { kind: "switch", key: "order", label: "주문번호 ← 왼쪽", default: true, remount: true },
  { kind: "switch", key: "customer", label: "고객 ← 왼쪽", default: true, remount: true },
  { kind: "switch", key: "grade", label: "등급 ← 왼쪽", default: false, remount: true },
  { kind: "switch", key: "quantity", label: "수량 → 오른쪽", default: false, remount: true },
  { kind: "switch", key: "amount", label: "금액 → 오른쪽", default: true, remount: true },
];

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  // 같은 쪽 열은 선언한 순서대로 붙는다. 데이터 열을 왼쪽에 고정하면 번호 열도 따라 들어간다.
  // 열이 많아 가로 스크롤이 생기도록 폭을 넉넉히 준다
  const columns = useMemo(() => defineColumns<OrderRow>([
    { type: "text", key: "order_no", header: "주문번호", size: 200, pin: opts.order ? "left" : undefined },
    { type: "text", key: "customer.name", header: "고객", size: 120, pin: opts.customer ? "left" : undefined },
    { type: "text", key: "customer.grade", header: "등급", size: 120, pin: opts.grade ? "left" : undefined },
    { type: "text", key: "customer.region", header: "지역", size: 160 },
    { type: "text", key: "status", header: "상태", size: 120 },
    { type: "text", key: "channel", header: "채널", size: 120 },
    { type: "date", key: "ordered_at", header: "주문일", size: 160 },
    { type: "number", key: "quantity", header: "수량", size: 120, pin: opts.quantity ? "right" : undefined },
    { type: "text", key: "memo", header: "메모", size: 240, cell: { ellipsis: true } },
    { type: "number", key: "amount", header: "금액", size: 140, cell: { format: { currency: "KRW" } }, pin: opts.amount ? "right" : undefined },
  ]), [opts.order, opts.customer, opts.grade, opts.quantity, opts.amount]);
  const table = useKokoTable({
    ...source,
    columns,
    rowNumbers: true,
  });
  return <KokoTable table={table} />;
}
