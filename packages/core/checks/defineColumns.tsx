/**
 * 타입 레벨 검증 — `defineColumns` 객체 열. 키가 행의 키면 셀 값 타입이 좁혀지고, 틀린 키 · 종류 · 값은 막힌다.
 * `@ts-expect-error` 줄은 그 줄이 오류여야 통과한다.
 */
import { defineColumns } from "../src";

interface Order {
  idx: number;
  order_no: string;
  amount: number | null;
  status: "대기" | "완료";
  ordered_at: string;
  customer: { name: string; grade: "VIP" | "NORMAL" };
}

export const columns = defineColumns<Order>([
  { type: "text", key: "order_no", header: "주문번호" },
  { type: "text", key: "customer.name", header: "고객", cell: ({ value }) => value.toUpperCase() },
  { type: "number", key: "amount", header: "금액", cell: { format: { currency: "KRW" } } },
  { type: "number", key: "amount", header: "금액", cell: ({ value }) => { const n: number | null = value; return String(n); } },
  { type: "text", key: "status", header: "상태", options: [{ label: "대기", value: "대기" }, { label: "완료", value: "완료" }] },
  { type: "date", key: "ordered_at", header: "주문일", withTime: true },
  { type: "number", id: "double", header: "두 배", value: (row) => row.idx * 2 },
  { type: "display", id: "actions", header: "", cell: ({ row }) => String(row.idx) },
  { type: "text", key: "order_no", header: "주문번호", props: { enableResizing: false } },
  { header: "묶음", columns: [{ type: "text", key: "customer.grade", header: "등급" }] },
  // @ts-expect-error — 행에 없는 키는 key 로 못 쓴다(계산 열은 id + value)
  { type: "text", key: "nope", header: "없음" },
  // @ts-expect-error — 모르는 종류
  { type: "money", key: "amount", header: "금액" },
  // @ts-expect-error — amount 는 number | null 이라 글자 메서드가 없다
  { type: "number", key: "amount", header: "금액", cell: ({ value }) => value.toUpperCase() },
  // @ts-expect-error — format 은 숫자 열만 받는다
  { type: "text", key: "order_no", header: "주문번호", cell: { format: { currency: "KRW" } } },
  // @ts-expect-error — 계산 열에는 value 가 있어야 한다
  { type: "number", id: "double", header: "두 배" },
  // @ts-expect-error — withTime 은 date 열만
  { type: "text", key: "order_no", header: "주문번호", withTime: true },
]);
