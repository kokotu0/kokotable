import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "처음 열 때 무엇을 먼저 적용하나 — initial과 주소",
  try: "주문일 헤더를 눌러 정렬하고 새로고침하세요. 주소에 남은 정렬이 처음 정렬(금액이 큰 순)을 대신합니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "limitPageSize", label: "주소에서 최대 10행만 복원", default: false, remount: true },
];

const STATUS = ["대기", "진행", "완료", "취소"];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200 },
  { type: "text", key: "status", header: "상태", options: STATUS },
  { type: "number", key: "amount", header: "금액" },
  { type: "date", key: "ordered_at", header: "주문일" },
]);

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    key: "presets-mount-order",
    columns,
    urlSync: {
      paramKey: "presets_tp",
      sanitize: opts.limitPageSize ? { maxPageSize: 10 } : undefined,
    },
    initial: { filters: { status: ["완료"] }, sort: "-amount" },
  });
  return <KokoTable table={table} />;
}
