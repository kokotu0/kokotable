import { Button } from "../_shared/inputs";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleMeta, ExampleControl, Grade, OrderItemRow, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "필터, 검색, 그룹, 선택, 상세를 한 화면에",
  try: "상태 열의 헤더 메뉴에서 '그룹 기준에 추가'를 고르면 주문이 상태별로 모입니다. 행을 두 개 고르고 '처리'를 누르면 고른 주문번호가 나옵니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio",
    key: "layout",
    label: "필터 위치",
    default: "top",
    choices: [
      { value: "top", label: "위" },
      { value: "side", label: "옆" },
    ],
  },
  { kind: "switch", key: "columns", label: "열 표시 메뉴", default: true },
  { kind: "switch", key: "status", label: "적용 조건 보기", default: true },
  { kind: "switch", key: "grouping", label: "묶기", default: true, remount: true },
  { kind: "switch", key: "select", label: "행 선택", default: true },
  { kind: "switch", key: "detail", label: "상세 패널", default: true },
];

const won = (n: number) => n.toLocaleString("ko-KR");
const STATUS = ["대기", "진행", "완료", "취소"];
const CHANNEL = ["온라인", "매장", "전화"];
const GRADE: Array<{ value: Grade; label: string }> = [
  { value: "VIP", label: "최우수" },
  { value: "GOLD", label: "우수" },
  { value: "NORMAL", label: "일반" },
];

// 필터 판이 길어지지 않게 주문번호 · 수량 · 메모는 필터 칸을 두지 않는다
const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 210, filter: false },
  { type: "text", key: "customer.name", group: true, header: "고객" },
  { type: "text", key: "customer.grade", group: true, header: "등급", options: GRADE },
  { type: "text", key: "status", group: true, header: "상태", align: "center", options: STATUS, filter: "multiSelect" },
  { type: "text", key: "channel", group: true, header: "채널", options: CHANNEL },
  { type: "number", key: "amount", header: "금액", agg: "sum" },
  { type: "date", key: "ordered_at", group: true, header: "주문일" },
  // 처음엔 숨김 — 툴바의 열 표시 단추로 켠다
  { type: "number", key: "quantity", header: "수량", agg: "sum", hidden: true, filter: false },
  { type: "text", key: "memo", header: "메모", cell: { placeholder: "-" }, hidden: true, filter: false },
]);

function OrderItems({ items }: { items: OrderItemRow[] }) {
  return (
    <table style={{ borderCollapse: "collapse", fontSize: 13 }}>
      <tbody>
        {items.map((item) => (
          <tr key={item.idx}>
            <td style={{ paddingRight: 16 }}>{item.product.name}</td>
            <td style={{ paddingRight: 16 }}>{item.product.category}</td>
            <td align="right" style={{ paddingRight: 16 }}>{item.quantity}개</td>
            <td align="right">{won(item.quantity * item.unit_price)}원</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function Orders({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    select: opts.select && {
      multi: true,
      // rows 는 모든 쪽에서 고른 행
      actions: (rows) => (
        <Button size="small" onClick={() => window.alert(`${rows.length}건을 처리합니다: ${rows.map((r) => r.order_no).join(", ")}`)}>
          처리
        </Button>
      ),
    },
    detail: opts.detail && { render: (row) => <OrderItems items={row.items} /> },
    rowActions: {
      header: "작업",
      // 작업이 둘까지면 단추로 선다 — 아이콘이면 좁은 열에도 한 줄
      items: [
        { id: "open", label: "열기", icon: <span aria-hidden>↗</span>, onClick: (row) => window.alert(`${row.order_no} 열기`) },
        { id: "copy", label: "주문번호 복사", icon: <span aria-hidden>⧉</span>, onClick: (row) => void navigator.clipboard?.writeText(row.order_no) },
        { id: "cancel", label: "취소하기", icon: <span aria-hidden>⊘</span>, danger: true, show: (row) => row.status !== "취소",
          onClick: (row) => window.alert(`${row.order_no} 을 취소합니다(데모 서버는 읽기만 합니다)`) },
      ],
    },
    initial: { pageSize: 10 },
    features: { group: opts.grouping, appliedFilters: opts.status, columnVisibility: opts.columns },
  });
  return <KokoTable table={table} layout={opts.layout} layoutProps={{ filterWidth: 320 }} searchPlacement="toolbar" />;
}
