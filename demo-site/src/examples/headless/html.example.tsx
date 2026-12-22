import { defineColumns } from "kokotable";
import { useKokoTable } from "kokotable/table";
import {
  defineRenderer, HtmlTable, htmlComponents, htmlRenderer, RendererProvider, type RendererTextInputProps,
} from "kokotable/renderers/core";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "기본 HTML 표에서 스타일과 상태 입력칸 바꾸기",
  try: "상태에 '진행'을 입력하고 검색하면 진행 중인 주문만 남습니다. '상태를 선택 상자로'를 켜도 조건은 그대로입니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "styled", label: "앱 공통 스타일", default: false },
  { kind: "switch", key: "selectStatus", label: "상태를 선택 상자로", default: false },
];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200, filter: false },
  { type: "text", key: "status", header: "상태" },
  { type: "number", key: "amount", header: "금액", cell: { format: { currency: "KRW" } }, filter: false },
]);

const statuses = ["대기", "진행", "완료", "취소"];

function StatusInput(props: RendererTextInputProps) {
  if (props.columnId !== "status") return <htmlComponents.TextInput {...props} />;
  const { value, onValueChange, className, style, disabled } = props;
  return (
    <select
      aria-label={props["aria-label"]} aria-invalid={props["aria-invalid"]} aria-describedby={props["aria-describedby"]}
      className={className} style={style} disabled={disabled}
      value={value} onChange={(event) => onValueChange(event.currentTarget.value)}
    >
      <option value="">전체</option>
      {value && !statuses.includes(value) && <option value={value}>{value}</option>}
      {statuses.map((status) => <option key={status}>{status}</option>)}
    </select>
  );
}

const orderRenderer = defineRenderer(htmlRenderer, { parts: { TextInput: StatusInput } });

export default function Orders({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    searchIn: ["order_no", "customer.name", "memo", "status", "channel", "items.product.name"],
    initial: { pageSize: 8 },
  });
  const styled = opts.styled;
  // 바깥 Provider 는 앱 공통 스타일, HtmlTable 의 styles 는 이 표에만 — 안쪽이 위에 덮인다
  return (
    <RendererProvider styles={styled ? {
      headerCell: { style: { background: "#174b47", color: "white" } },
      filterInput: { style: { borderRadius: 10, padding: "6px 10px", border: "1px solid #679890" } },
      row: ({ original }) => ({
        style: (original as OrderRow).status === "진행" ? { backgroundColor: "#ddf5ec", color: "#173c33" } : {},
      }),
    } : undefined}>
      <HtmlTable
        table={table}
        renderer={opts.selectStatus ? orderRenderer : htmlRenderer}
        styles={{
          headerCell: { style: { padding: 12 } },
          cell: ({ columnId }) => columnId === "amount" ? { style: { fontVariantNumeric: "tabular-nums" } } : undefined,
        }}
      />
    </RendererProvider>
  );
}
