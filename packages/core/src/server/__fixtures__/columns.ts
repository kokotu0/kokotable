/**
 * 호환 시험(`../compat.test.ts`)이 쓰는 열 정의 — 이야기 자료(`stories/data*.ts`, `stories/*.stories.tsx`)의 열을 옮겨 적고
 * 이야기에 없는 프리셋(합성 집계·단계·링크)을 더했다.
 *
 * 공개 API 의 모양을 바꾸는 일은 **이 파일의 정의만** 새 모양으로 고쳐 쓴다. `compat.json` 은 손대지 않는다 —
 * 새 모양으로 쓴 같은 열이 서버 요청·`tp=` 값·프리셋 상태·표 기억 키를 똑같이 내는지가 시험의 뜻이다.
 * 이야기 파일을 직접 가져오지 않는 까닭: 이야기는 보여 주려고 열을 더하거나 고치는데, 그때마다 이 시험이 깨지면 안 된다.
 */
import { buildColumns } from "../../columns/ColumnBuilder";
import { createColumnHelper } from "../../columns/helper";
import { cascade, type TableColumnDefs } from "../../index";
import type { NumberProps } from "../../engine";

export interface SalesRow {
  idx: number;
  customer: string;
  channel: string;
  region: string;
  status: string;
  amount: number | null;
  quantity: number;
  ordered_at: string;
  memo: string | null;
  active: boolean;
  items: Array<{ name: string; quantity: number; sku_idx: number }>;
}

const CHANNELS = ["쿠팡", "네이버", "자사몰", "오프라인"];
const REGIONS = ["서울", "부산", "대구", "광주"];
const STATUSES = ["대기", "진행", "완료", "취소"];
const optionsOf = (values: string[]) => values.map((value) => ({ label: value, value }));

const numberList: Pick<NumberProps<SalesRow>, "agg" | "filter"> = {
  agg: false,
  filter: { operators: ["inArray", "equals"], defaultOperator: "inArray" },
};

const sales = createColumnHelper<SalesRow>();

/** `stories/data.ts` 의 `makeColumns` */
export function salesColumns(): TableColumnDefs<SalesRow> {
  return buildColumns<SalesRow>([
    sales.number({ ...numberList, key: "idx", header: "번호", visibility: { column: "visible" } }),
    sales.text({ key: "customer", header: "거래처", size: 160, group: true }),
    sales.text({ key: "channel", header: "채널", options: optionsOf(CHANNELS), group: true }),
    sales.text({ key: "region", header: "지역", options: optionsOf(REGIONS), filter: { variant: "multiSelect" }, group: true }),
    sales.text({ key: "status", header: "상태", options: optionsOf(STATUSES), group: true }),
    sales.number({ key: "amount", header: "금액", size: 130 }),
    sales.number({ key: "quantity", header: "수량", size: 90 }),
    sales.date({ key: "ordered_at", header: "주문일", withTime: true, size: 150 }),
    sales.boolean({ key: "active", header: "사용" }),
    sales.text({ key: "memo", header: "메모", visibility: { column: "hidden" } }),
  ]);
}

/** `stories/data.ts` 의 `makeAdvancedColumns` — 관계·선형 */
export function advancedColumns(): TableColumnDefs<SalesRow> {
  return buildColumns<SalesRow>([
    ...salesColumns(),
    sales.relation({
      key: "items",
      header: "품목",
      innerColumns: [
        { key: "name", label: "품목명", type: "string" },
        { key: "quantity", label: "수량", type: "number" },
        { key: "unit", label: "단위", type: "select", options: [{ value: "EA", label: "개" }, { value: "BOX", label: "박스" }] },
      ],
      cell: ({ row }) => row.items.map((item) => item.name).join(", "),
    }),
    sales.linear({
      key: "items_linear" as keyof SalesRow & string,
      header: "구성(수량)",
      config: { relation: "items", target_fk: "sku_idx", quantity_field: "quantity" },
      editor: { label: "품목", searchFn: async () => [] },
    }),
  ]);
}

export interface GroupRow {
  idx: number;
  customer: string;
  channel: string;
  region: string;
  status_code: string;
  amount: number;
  quantity: number;
  active: boolean;
  ordered_at: string;
}

const grouping = createColumnHelper<GroupRow>();

/** `stories/data.grouping.ts` 의 `makeGroupColumns` — 집계 */
export function groupColumns(): TableColumnDefs<GroupRow> {
  return buildColumns<GroupRow>([
    grouping.number({ ...numberList, key: "idx", header: "번호", visibility: { column: "visible" } }),
    grouping.text({ key: "customer", header: "거래처", size: 150, group: true }),
    grouping.text({ key: "channel", header: "채널", options: optionsOf(CHANNELS), group: true }),
    grouping.text({ key: "region", header: "지역", options: optionsOf(REGIONS), group: true }),
    grouping.text({
      key: "status_code", header: "상태", group: true,
      options: [{ label: "대기", value: "S1" }, { label: "진행", value: "S2" }, { label: "완료", value: "S3" }, { label: "취소", value: "S4" }],
    }),
    grouping.number({ key: "amount", header: "금액", size: 130, agg: { aggregations: ["sum", "avg"] } }),
    grouping.number({ key: "quantity", header: "수량", size: 90, agg: { aggregations: ["sum", "min", "max"] } }),
    grouping.boolean({ key: "active", header: "사용", agg: { aggregations: ["count_true"] } }),
    grouping.date({ key: "ordered_at", header: "주문일", withTime: true, size: 150 }),
  ]);
}

export interface PartsRow {
  idx: number;
  order_no: number;
  name: string;
  vendor_name: string;
  cost: number;
  price: number;
  qty: number;
  category_major: number | null;
  category_minor: number | null;
  note: string;
}

const parts = createColumnHelper<PartsRow>();

/** 이야기에 없는 열 — 합성 집계·단계·숫자 목록·링크·표시 전용 */
export function partsColumns(): TableColumnDefs<PartsRow> {
  return buildColumns<PartsRow>([
    parts.number({ ...numberList, key: "idx", header: "번호", visibility: { column: "hidden", filter: "hidden" } }),
    parts.number({ ...numberList, key: "order_no", header: "주문번호" }),
    parts.text({ key: "name", header: "품명", cell: { link: { to: ({ row }) => `/parts/${row.idx}` } } }),
    parts.text({ key: "vendor_name", header: "거래처", cell: ({ value }) => String(value) }),
    parts.number({ key: "cost", header: "원가", cell: { format: { decimals: 0 } }, agg: { aggregations: ["sum"] } }),
    parts.number({ key: "price", header: "판가", edit: { onCommit: () => {} } }),
    parts.composite({
      key: "margin" as keyof PartsRow & string,
      header: "이익률",
      components: [{ key: "cost_total", agg: "sum" }, { key: "price_total", agg: "sum" }],
      cell: () => "-",
    }),
    parts.text({
      key: "category_major", header: "분류",
      options: cascade({ levels: ["category_major", "category_minor"], items: [{ label: "식품", value: 10 }, { label: "가전", value: 20 }] }),
    }),
    parts.text({
      key: "note", header: "비고", sort: false, group: false, visibility: { filter: "hidden" },
      cell: ({ value }) => String(value ?? ""),
    }),
  ]);
}
