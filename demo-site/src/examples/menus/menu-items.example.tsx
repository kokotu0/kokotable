import { Button } from "../_shared/inputs";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable, copyToClipboard } from "kokotable/table";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "표 하나의 메뉴 고치기와 선택 막대",
  try: "금액과 상태 헤더의 ⋮를 각각 누르세요. 금액에는 '숨기기'가 없습니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "columnMenu", label: "열 메뉴", default: true },
  { kind: "switch", key: "rowMenu", label: "행 메뉴", default: true },
  { kind: "switch", key: "sum", label: "선택 합계", default: true },
];

const STATUS = ["대기", "진행", "완료", "취소"];

const columns = defineColumns<OrderRow>([
  { type: "number", key: "amount", header: "금액", size: 130 },
  { type: "text", key: "status", header: "상태", align: "center", options: STATUS, size: 100 },
  { type: "text", key: "order_no", header: "주문번호", size: 210 },
  { type: "text", key: "customer.name", header: "고객", size: 110 },
]);

export default function Orders({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    select: {
      multi: true,
      actions: opts.sum ? (rows) => (
        <Button size="small" onClick={() => window.alert(`${rows.length}건 금액 합계 ${rows.reduce((s, r) => s + r.amount, 0).toLocaleString("ko-KR")}원`)}>
          금액 합계
        </Button>
      ) : undefined,
    },
    rowActions: opts.rowMenu ? {
      position: "first", header: "작업", size: 116,
      items: [{ id: "amount", label: "금액만 복사", onClick: (row) => copyToClipboard(String(row.amount)) }],
    } : undefined,
    initial: { pageSize: 10 },
    features: { columnMenu: opts.columnMenu },
  });
  return (
    <KokoTable
      table={table}
      layoutProps={{ collapsible: true, defaultCollapsed: true }}
      contentProps={{
        // 금액 열 메뉴에서는 '숨기기'를 뺀다
        columnMenuItems: ({ column, defaultItems }) =>
          column.id === "amount" ? defaultItems.filter((item) => item.key !== "hide") : defaultItems,
        rowMenuItems: opts.rowMenu ? undefined : () => [],
      }}
      selectionBarProps={{ actionsAlign: "end" }}
    />
  );
}
