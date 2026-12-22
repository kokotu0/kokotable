import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "화면 기능 켜고 끄기 — features",
  try: "상태 헤더의 메뉴에서 '그룹 기준에 추가'를 누르면 상태별 금액 합계가 나옵니다. '헤더 메뉴'를 끄면 메뉴 버튼만 사라지고 합계는 그대로입니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "cellAlign", label: "셀 정렬", default: "left",
    choices: [
      { value: "left", label: "왼쪽" },
      { value: "center", label: "가운데" },
      { value: "right", label: "오른쪽" },
    ],
  },
  { kind: "switch", key: "columnMenu", label: "헤더 메뉴", default: true },
];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 210 },
  { type: "text", key: "status", group: true, header: "상태", align: "center", options: ["대기", "진행", "완료", "취소"] },
  { type: "text", key: "channel", group: true, header: "채널" },
  { type: "text", key: "customer.name", group: true, header: "고객" },
  { type: "number", key: "amount", header: "금액", agg: "sum" },
]);

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    features: { group: true, columnMenu: opts.columnMenu },
  });
  return <KokoTable table={table} searchPlacement="toolbar" contentProps={{ cellAlign: opts.cellAlign }} />;
}
