import { defineColumns, type PivotSpec } from "kokotable";
import { KokoProvider, KokoTable, PivotTable, SortControl, useKokoTable } from "kokotable/table";
import { useOrderPivot } from "../_shared/orderPivot";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow, OrderStatus, Channel } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "영어 문구 — 그룹 막대, 열 메뉴, 정렬, 피벗",
  try: "'Choose a column to group by'를 누르고 Status를 고르면 상태별 합계가 나옵니다. '문구'를 '한국어'로 바꾸면 버튼 글자만 한국어로 바뀝니다.",
  modes: ["client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "language", label: "문구", default: "en",
    choices: [
      { value: "ko", label: "한국어" },
      { value: "en", label: "English" },
    ],
  },
];

// 값은 데이터 그대로(한국어), 보이는 이름만 영어 — 선택지 이름은 앱이 정한다
const STATUS: Array<{ value: OrderStatus; label: string }> = [
  { value: "대기", label: "Pending" }, { value: "진행", label: "In progress" },
  { value: "완료", label: "Done" }, { value: "취소", label: "Canceled" },
];
const CHANNELS: Array<{ value: Channel; label: string }> = [
  { value: "온라인", label: "Online" }, { value: "매장", label: "Store" }, { value: "전화", label: "Phone" },
];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "Order no.", size: 150 },
  { type: "text", key: "status", group: true, header: "Status", options: STATUS },
  { type: "text", key: "channel", group: true, header: "Channel", options: CHANNELS },
  { type: "number", key: "amount", header: "Amount", agg: "sum" },
  { type: "number", key: "quantity", header: "Qty", agg: "sum" },
  { type: "date", key: "ordered_at", group: true, header: "Ordered" },
]);

const spec: PivotSpec = {
  axes: [[{ source: "channel" }], [{ source: "status" }]],
  values: [{ agg: "sum", source: "amount" }],
};

export default function Orders({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    features: { group: true },
    ...source,
    columns,
    initial: { pageSize: 5 },
  });
  // 표 밖의 정렬 막대 · 피벗도 같은 문구를 보도록 Provider 로 감싼다
  const pivot = useOrderPivot(table, spec);
  return (
    <KokoProvider locale={opts.language}>
      <div data-english-parts="all">
        <div data-english-parts="sort" style={{ marginBottom: 8 }}>
          <SortControl table={table} />
        </div>
        <KokoTable table={table} showEmptyGroupingBar filterProps={{ gridCols: { xs: 1, sm: 2, md: 2, lg: 2, xl: 2 } }} />
        <div data-english-parts="pivot" style={{ marginTop: 12 }}>
          <PivotTable pivot={pivot} maxHeight={260} corner="Channel \ Status" />
        </div>
      </div>
    </KokoProvider>
  );
}
