/**
 * 호환 시험(`../compat.test.ts`)이 쓰는 열 정의 — 이야기 자료(`stories/data*.ts`, `stories/*.stories.tsx`)의 열을 옮겨 적고
 * 이야기에 없는 프리셋(합성 집계·단계·링크)을 더했다.
 *
 * 공개 API 의 모양을 바꾸는 일은 **이 파일의 정의만** 새 모양으로 고쳐 쓴다. `compat.json` 은 손대지 않는다 —
 * 새 모양으로 쓴 같은 열이 서버 요청·`tp=` 값·프리셋 상태·표 기억 키를 똑같이 내는지가 시험의 뜻이다.
 * 이야기 파일을 직접 가져오지 않는 까닭: 이야기는 보여 주려고 열을 더하거나 고치는데, 그때마다 이 시험이 깨지면 안 된다.
 */
import { defineColumns } from "../../columns/defineColumns";
import { cascade, type TableColumnDefs } from "../../index";
import type { TableColumnDef } from "../../types/column";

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
  items: Array<{ name: string; quantity: number; unit: string; sku_idx: number }>;
}

const CHANNELS = ["쿠팡", "네이버", "자사몰", "오프라인"];
const REGIONS = ["서울", "부산", "대구", "광주"];
const STATUSES = ["대기", "진행", "완료", "취소"];
const optionsOf = (values: string[]) => values.map((value) => ({ label: value, value }));

const numberList = {
  agg: false,
  filter: { operators: ["inArray", "equals"], defaultOperator: "inArray" },
} as const;

/** `stories/data.ts` 의 `makeColumns` */
export function salesColumns(): TableColumnDefs<SalesRow> {
  return defineColumns<SalesRow>([
    { type: "number", ...numberList, key: "idx", header: "번호" },
    { type: "text", key: "customer", header: "거래처", size: 160, group: true },
    { type: "text", key: "channel", header: "채널", options: optionsOf(CHANNELS), group: true },
    { type: "text", key: "region", header: "지역", options: optionsOf(REGIONS), filter: { variant: "multiSelect" }, group: true },
    { type: "text", key: "status", header: "상태", options: optionsOf(STATUSES), group: true },
    { type: "number", key: "amount", header: "금액", size: 130 },
    { type: "number", key: "quantity", header: "수량", size: 90 },
    { type: "date", key: "ordered_at", header: "주문일", withTime: true, size: 150 },
    { type: "boolean", key: "active", header: "사용" },
    { type: "text", key: "memo", header: "메모", hidden: true },
  ]);
}

/** `stories/data.ts` 의 `makeAdvancedColumns` — 관계·선형 */
export function advancedColumns(): TableColumnDefs<SalesRow> {
  return defineColumns<SalesRow>([
    ...salesColumns(),
    {
      type: "relation", key: "items",
      header: "품목",
      fields: [
        { key: "name", header: "품목명", type: "text" },
        { key: "quantity", header: "수량", type: "number" },
        { key: "unit", header: "단위", type: "select", options: [{ value: "EA", label: "개" }, { value: "BOX", label: "박스" }] },
      ],
      cell: ({ row }) => row.items.map((item) => item.name).join(", "),
    },
    {
      type: "linear", key: "items_linear" as keyof SalesRow & string,
      header: "구성(수량)",
      config: { relation: "items", target_fk: "sku_idx", quantity_field: "quantity" },
      editor: { label: "품목", searchFn: async () => [] },
    },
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

/** `stories/data.grouping.ts` 의 `makeGroupColumns` — 집계 */
export function groupColumns(): TableColumnDefs<GroupRow> {
  return defineColumns<GroupRow>([
    { type: "number", ...numberList, key: "idx", header: "번호" },
    { type: "text", key: "customer", header: "거래처", size: 150, group: true },
    { type: "text", key: "channel", header: "채널", options: optionsOf(CHANNELS), group: true },
    { type: "text", key: "region", header: "지역", options: optionsOf(REGIONS), group: true },
    {
      type: "text", key: "status_code", header: "상태", group: true,
      options: [{ label: "대기", value: "S1" }, { label: "진행", value: "S2" }, { label: "완료", value: "S3" }, { label: "취소", value: "S4" }],
    },
    { type: "number", key: "amount", header: "금액", size: 130, agg: ["sum", "avg"] },
    { type: "number", key: "quantity", header: "수량", size: 90, agg: ["sum", "min", "max"] },
    { type: "boolean", key: "active", header: "사용", agg: "count_true" },
    { type: "date", key: "ordered_at", header: "주문일", withTime: true, size: 150 },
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

/** 이야기에 없는 열 — 합성 집계·단계·숫자 목록·링크·표시 전용 */
export function partsColumns(): TableColumnDefs<PartsRow> {
  // 연산자를 정해 둔 채 필터 구역에서만 뺀다 — `filter: false` 는 연산자를 적을 자리가 없어 만든 정의에 덮는다
  const [idx] = defineColumns<PartsRow>([{ type: "number", ...numberList, key: "idx", header: "번호", hidden: true }]);
  return defineColumns<PartsRow>([
    { ...idx!, filter: { ...idx!.filter, hidden: true } } as TableColumnDef<PartsRow>,
    { type: "number", ...numberList, key: "order_no", header: "주문번호" },
    { type: "text", key: "name", header: "품명", cell: { link: { to: ({ row }) => `/parts/${row.idx}` } } },
    { type: "text", key: "vendor_name", header: "거래처", cell: ({ value }) => String(value) },
    { type: "number", key: "cost", header: "원가", cell: { format: { decimals: 0 } }, agg: "sum" },
    { type: "number", key: "price", header: "판가", edit: { onCommit: () => {} } },
    {
      type: "composite", key: "margin" as keyof PartsRow & string,
      header: "이익률",
      components: [{ key: "cost_total", agg: "sum" }, { key: "price_total", agg: "sum" }],
      cell: () => "-",
    },
    {
      type: "text", key: "category_major", header: "분류",
      options: cascade({ levels: ["category_major", "category_minor"], items: [{ label: "식품", value: 10 }, { label: "가전", value: 20 }] }),
    },
    {
      type: "text", key: "note", header: "비고", sort: false, group: false, filter: false,
      cell: ({ value }) => String(value ?? ""),
    },
  ]);
}
