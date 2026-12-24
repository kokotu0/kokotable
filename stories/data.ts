import { defineColumns, type TableColumnDefs } from "kokotable";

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
  planned_process_date: string | null;
  planned_finish_date: string | null;
  actual_process_date: string | null;
  actual_finish_date: string | null;
  items: Array<{ name: string; quantity: number; unit: "EA" | "BOX"; sku_idx: number }>;
}

const CHANNELS = ["쿠팡", "네이버", "자사몰", "오프라인"];
const REGIONS = ["서울", "부산", "대구", "광주"];
const STATUSES = ["대기", "진행", "완료", "취소"];
const CUSTOMERS = [
  "한 빛 상사", "ACME Corp", "무진상사", "한빛물산", "가온유통",
  "새벽무역", "온누리상사", "다솜코퍼레이션",
];

/** 결정적 난수 — 스토리가 새로고침마다 달라지면 시각 회귀를 볼 수 없다 */
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 선형결합 필터의 대상 후보 — `sku_idx` 가 값에 실린다 */
export const SKUS = [
  { idx: 1, name: "볼트", code: "SP601" },
  { idx: 2, name: "너트", code: "SP602" },
  { idx: 3, name: "와셔", code: "SP603" },
  { idx: 4, name: "브라켓", code: "SP604" },
];

export function makeRows(count = 120): SalesRow[] {
  const random = mulberry32(20260825);
  const pick = <T,>(list: T[]): T => list[Math.floor(random() * list.length)]!;

  return Array.from({ length: count }, (_, index) => {
    const month = 1 + Math.floor(random() * 6);
    const day = 1 + Math.floor(random() * 28);
    const ordered = `2025-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    // 10% 는 금액이 비어 있다 — NULL 처리(정렬 위치·isEmpty 필터)를 눈으로 확인하려고 일부러 섞는다
    const amount = random() < 0.1 ? null : Math.round(random() * 4_800_000 + 20_000);

    return {
      idx: index + 1,
      customer: pick(CUSTOMERS),
      channel: pick(CHANNELS),
      region: pick(REGIONS),
      status: pick(STATUSES),
      amount,
      quantity: 1 + Math.floor(random() * 30),
      ordered_at: `${ordered}T${String(Math.floor(random() * 24)).padStart(2, "0")}:00:00`,
      memo: random() < 0.3 ? null : "특이사항 없음",
      active: random() > 0.25,
      planned_process_date: `${ordered}`,
      planned_finish_date: `2025-${String(month).padStart(2, "0")}-${String(Math.min(day + 5, 28)).padStart(2, "0")}`,
      actual_process_date: random() < 0.5 ? ordered : null,
      actual_finish_date: null,
      items: Array.from({ length: 1 + Math.floor(random() * 3) }, () => {
        const sku = SKUS[Math.floor(random() * SKUS.length)]!;
        return { name: sku.name, quantity: 1 + Math.floor(random() * 10), unit: sku.idx % 2 ? "EA" : "BOX", sku_idx: sku.idx };
      }),
    };
  });
}

// 주문번호는 합계에서 빼고 여러 번호를 한 번에 찾을 수 있게 한다.
export const orderNumber = {
  type: "number", key: "idx", header: "참조번호", cell: { chip: true },
  filter: { operators: ["inArray", "equals"], defaultOperator: "inArray" },
} as const;

export function makeColumns(): TableColumnDefs<SalesRow> {
  return defineColumns<SalesRow>([
    orderNumber,
    { type: "text", key: "customer", group: true, header: "거래처", size: 160 },
    { type: "text", key: "channel", group: true, header: "채널", options: CHANNELS },
    { type: "text", key: "region", group: true, header: "지역", options: REGIONS, filter: "multiSelect" },
    { type: "text", key: "status", group: true, header: "상태", options: STATUSES },
    { type: "number", key: "amount", header: "금액", size: 130 },
    { type: "number", key: "quantity", header: "수량", size: 90 },
    { type: "date", key: "ordered_at", group: true, header: "주문일", withTime: true, size: 150 },
    { type: "boolean", key: "active", group: true, header: "사용" },
    // 표시는 접고 필터만 남긴다 — FilterArea 의 "상세 조건" 그룹으로 내려간다
    { type: "text", key: "memo", header: "메모", hidden: true },
  ]);
}

/** 관계·선형 필터를 함께 보여주는 확장 컬럼 세트 */
export function makeAdvancedColumns(): TableColumnDefs<SalesRow> {
  return defineColumns<SalesRow>([
    ...makeColumns(),
    { type: "date", key: "planned_process_date", header: "예정 시작", sort: { expandsTo: ["planned_process_date", "idx"] } },
    {
      type: "relation", key: "items", header: "품목",
      fields: [
        { key: "name", header: "품목명", type: "text" },
        { key: "quantity", header: "수량", type: "number" },
        { key: "unit", header: "단위", type: "select", options: [{ value: "EA", label: "개" }, { value: "BOX", label: "박스" }] },
      ],
      cell: ({ row }) => row.items.map((item) => item.name).join(", "),
    },
    {
      // 행에 없는 필드라 key 대신 id — 값은 품목 목록이다
      type: "linear", id: "items_linear", value: (row) => row.items, header: "구성(수량)",
      config: { relation: "items", target_fk: "sku_idx", quantity_field: "quantity" },
      // 대상은 검색해서 고른다 — 화면에 idx(PK) 를 보이지 않는다. 실제 앱에서는 서버를 부른다
      editor: {
        label: "품목",
        searchFn: async (keyword) =>
          SKUS.filter((sku) => !keyword || sku.name.includes(keyword) || sku.code.includes(keyword)),
      },
    },
  ]);
}
