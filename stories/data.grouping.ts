import { orderNumber } from "./data";
import { defineColumns, type TableColumnDefs } from "kokotable";

/**
 * 그룹핑·집계·피벗 스토리용 데이터.
 *
 * `data.ts` 의 판매 주문과 비슷하지만 **NULL 과 코드값**을 일부러 섞었다:
 * - `region` 이 일부 null — "(비어 있음)" 그룹이 마지막에 오는 것을 보려고
 * - `amount` 가 일부 null — SUM/AVG 가 NULL 을 무시하는 것(SQL 의미)을 보려고
 * - `status_code` 는 "S1" 같은 코드고 라벨은 `selectOptions` 에만 있다 — 그룹 헤더·피벗 축이
 *   같은 해석기로 "완료" 를 찍는지 보려고
 */
export interface GroupRow {
  idx: number;
  customer: string;
  channel: string;
  region: string | null;
  status_code: string;
  amount: number | null;
  quantity: number;
  active: boolean;
  ordered_at: string;
}

export const CHANNELS = ["쿠팡", "네이버", "자사몰", "오프라인"];
export const REGIONS = ["서울", "부산", "대구", "광주"];
export const STATUS_OPTIONS = [
  { label: "대기", value: "S1" },
  { label: "진행", value: "S2" },
  { label: "완료", value: "S3" },
  { label: "취소", value: "S4" },
];
const CUSTOMERS = ["한 빛 상사", "ACME Corp", "무진상사", "한빛물산", "가온유통", "새벽무역"];

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeGroupRows(count = 200, seed = 20260906): GroupRow[] {
  const random = mulberry32(seed);
  const pick = <T,>(list: T[]): T => list[Math.floor(random() * list.length)]!;
  return Array.from({ length: count }, (_, index) => {
    const month = 1 + Math.floor(random() * 6);
    const day = 1 + Math.floor(random() * 28);
    return {
      idx: index + 1,
      customer: pick(CUSTOMERS),
      channel: pick(CHANNELS),
      // 12% 는 지역 미입력
      region: random() < 0.12 ? null : pick(REGIONS),
      status_code: pick(STATUS_OPTIONS).value,
      // 10% 는 금액 미입력
      amount: random() < 0.1 ? null : Math.round(random() * 4_800_000 + 20_000),
      quantity: 1 + Math.floor(random() * 30),
      active: random() > 0.3,
      ordered_at: `2025-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}T09:00:00`,
    };
  });
}

/**
 * 집계는 컬럼에 선언한다 (`agg`). `useTableSearch.request` 가 `grouping` 이 있을 때
 * 이 선언(`deriveAggregation`)을 `aggregation` 으로 싣고, `SearchState.aggregation` 을
 * 명시하면 그쪽이 우선한다 — `AggregationChips` 가 바꾸는 값이 그것이다.
 */
export function makeGroupColumns(): TableColumnDefs<GroupRow> {
  return defineColumns<GroupRow>([
    { ...orderNumber, group: false },
    { type: "text", key: "customer", group: true, header: "거래처", size: 150 },
    { type: "text", key: "channel", group: true, header: "채널", options: CHANNELS },
    { type: "text", key: "region", group: true, header: "지역", options: REGIONS },
    { type: "text", key: "status_code", group: true, header: "상태", options: STATUS_OPTIONS, agg: "count_distinct" },
    // 값이 행마다 달라 묶음이 뜻이 없는 열은 묶기에서 뺀다
    { type: "number", key: "amount", header: "금액", size: 130, agg: ["sum", "avg"], group: false },
    { type: "number", key: "quantity", header: "수량", size: 90, agg: ["sum", "min", "max"], group: false },
    { type: "boolean", key: "active", group: true, header: "사용", agg: "count_true" },
    { type: "date", key: "ordered_at", header: "주문일", withTime: true, size: 150, group: false },
  ]);
}
