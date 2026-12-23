import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "표 맨 아래 합계 줄",
  try: "다음 페이지로 넘기세요. 합계 줄은 현재 페이지의 주문만 계산하므로 값이 달라집니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "summary", label: "금액 요약", default: "sum", remount: true,
    choices: [{ value: "sum", label: "합계" }, { value: "avg", label: "평균" }],
  },
];

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const columns = useMemo(() => defineColumns<OrderRow>([
    { type: "text", key: "order_no", header: "주문번호", size: 200, props: { footer: opts.summary === "sum" ? "이 페이지 합계" : "이 페이지 평균" } },
    { type: "text", key: "customer.name", header: "고객" },
    { type: "number", key: "quantity", header: "수량" },
    { type: "number", key: "amount", header: "금액", total: opts.summary, cell: { format: { currency: "KRW" } } },
  ]), [opts.summary]);
  const table = useKokoTable({
    ...source,
    columns,
    initial: { pageSize: 10 },
  });
  return <KokoTable table={table} />;
}
