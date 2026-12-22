import { useMemo } from "react";
import { defineColumns, load } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import { lookup } from "../_shared/lookup";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "서버에서 선택지 받기",
  try: "지역 목록을 여세요. 서버에서 받은 지역 이름이 나오고, 하나를 고르면 그 지역의 주문만 남습니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "variant", label: "선택 방식", default: "select",
    choices: [{ value: "select", label: "하나만" }, { value: "multiSelect", label: "여러 개" }],
  },
];

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const columns = useMemo(() => defineColumns<OrderRow>([
    {
      type: "text",
      key: "customer.region", header: "고객 지역",
      options: load(async () => (await lookup("/lookups/regions")).map((value) => ({ label: value, value }))),
      filter: { operators: ["inArray"], variant: opts.variant },
    },
    { type: "text", key: "order_no", header: "주문번호", size: 200, filter: false },
    { type: "number", key: "amount", header: "금액", filter: false },
    { type: "date", key: "ordered_at", header: "주문일", filter: false },
  ]), [opts.variant]);
  const table = useKokoTable({
    ...source,
    columns,
  });
  return <KokoTable table={table} />;
}
