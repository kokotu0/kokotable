/**
 * 타입 레벨 검증 — `defineColumns` 객체 열. 키가 행의 키면 셀 값 타입이 좁혀지고, 틀린 키 · 종류 · 값은 막힌다.
 * `@ts-expect-error` 줄은 그 줄이 오류여야 통과한다.
 */
import { cascade, defineColumns, defineFilterKind, load, type KokoColumn } from "../src";
import { filterSpec } from "../src/engine";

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

// ─────────────────────────────────────────────────────────────
// 연산자는 열 종류를 따른다 — 그 종류에서 네 서버와 브라우저가 뜻대로 거르는 것만
// ─────────────────────────────────────────────────────────────
/** 자기 안에 자기 목록이 있는 값 — 데이터베이스의 json 칸. 안쪽 경로를 풀다 끝나지 않으면 이 행의 열이 모두 오류가 된다 */
type Json = string | number | boolean | null | Json[] | { [name: string]: Json };

interface Sale {
  idx: number;
  code: string;
  price: string;
  amount: number;
  paid: boolean;
  state: "대기" | "완료" | null;
  sold_at: string;
  shop: { name: string; staff: Array<{ name: string }> } | null;
  details: Array<{ quantity: number; product: { name: string } | null; parts: Array<{ code: string }> }>;
  tags: string[];
  extra: unknown;
  payload: Json;
}

const near = defineFilterKind({
  id: "near",
  operators: { within: { client: (cell, value: number) => Math.abs(Number(cell) - value) < 1, describe: String } },
  defaultOperator: "within",
});

defineColumns<Sale>([
  { type: "text", key: "code", header: "번호", filter: { operators: ["contains", "inArray", "between", "isEmpty", "empty"], defaultOperator: "contains" } },
  { type: "number", key: "amount", header: "금액", filter: { operators: ["betweenInclusive", "inArray", "notInArray", "isEmpty"], defaultOperator: "inArray" } },
  { type: "date", key: "sold_at", header: "판매일", filter: { operators: ["inPeriod", "dateBetween", "in"], defaultOperator: "inPeriod" } },
  { type: "boolean", key: "paid", header: "입금", filter: { operators: ["equals", "notEquals", "inArray", "isEmpty"] } },
  { type: "relation", key: "details", header: "품목", fields: [], filter: { operators: ["hasAny", "hasNotChild"], defaultOperator: "hasAny" } },
  { type: "linear", key: "details", header: "수량", config: {}, filter: { operators: ["linearExists"] } },
  { type: "number", key: "amount", header: "금액", filter: { operators: "all" } },
  // 앱이 직접 거르는 열
  { type: "text", key: "code", header: "번호", filter: { variant: "custom", operators: ["custom"], render: () => null } },
  // 글자로 오는 숫자(소수) — 서버가 글자로 싣는 앱이 있어 막지 않는다
  { type: "number", key: "price", header: "단가", filter: { defaultOperator: "greaterThan" } },
  // 앱이 등록한 집계 이름
  { type: "number", key: "amount", header: "금액", agg: "median" },
  // 직접 만든 필터 종류의 연산자 — 이름까지 검사하려면 filterSpec 으로
  { type: "number", key: "amount", header: "금액", filter: { kind: near, operators: ["within"], defaultOperator: "within" } },
  { type: "number", key: "amount", header: "금액", filter: filterSpec(near, { defaultOperator: "within" }) },
  // @ts-expect-error — filterSpec 은 그 종류의 연산자로 검사한다
  { type: "number", key: "amount", header: "금액", filter: filterSpec(near, { defaultOperator: "fuzzy" }) },
  // @ts-expect-error — 글자 연산자는 숫자 열에 없다
  { type: "number", key: "amount", header: "금액", filter: { operators: ["contains"] } },
  // @ts-expect-error — 처음 연산자도 같다
  { type: "number", key: "amount", header: "금액", filter: { defaultOperator: "fuzzy" } },
  // @ts-expect-error — 양 끝을 넣는 범위는 숫자 · 날짜 열만
  { type: "text", key: "code", header: "번호", filter: { operators: ["betweenInclusive"] } },
  // @ts-expect-error — 크기 비교도 숫자 · 날짜 열만. 글자 열에 걸면 서버가 400 이다
  { type: "text", key: "code", header: "번호", filter: { operators: ["lessThan"] } },
  // @ts-expect-error — 바깥 범위는 숫자 열만
  { type: "date", key: "sold_at", header: "판매일", filter: { operators: ["outsideRange"] } },
  // @ts-expect-error — 참거짓 열에는 크기 비교가 없다
  { type: "boolean", key: "paid", header: "입금", filter: { operators: ["greaterThan"] } },
  // @ts-expect-error — 관계 열에는 관계 연산자만
  { type: "relation", key: "details", header: "품목", fields: [], filter: { defaultOperator: "equals" } },
  // @ts-expect-error — 수량 조건 열에는 수량 연산자만
  { type: "linear", key: "details", header: "수량", config: {}, filter: { operators: ["hasAny"] } },
]);

// ─────────────────────────────────────────────────────────────
// 필터 입력도 열 종류를 따른다 — 고르기와 직접 그리는 것은 어느 종류나
// ─────────────────────────────────────────────────────────────
defineColumns<Sale>([
  { type: "number", key: "amount", header: "금액", filter: "multiSelect" },
  { type: "date", key: "sold_at", header: "판매일", filter: { variant: "datetime" } },
  { type: "number", key: "amount", header: "금액", filter: { kind: near, variant: "text" } },
  // @ts-expect-error — 숫자 열에 관계 입력
  { type: "number", key: "amount", header: "금액", filter: "relation" },
  // @ts-expect-error — 숫자 열에 글자 입력
  { type: "number", key: "amount", header: "금액", filter: "text" },
  // @ts-expect-error — 숫자 열에 날짜 입력
  { type: "number", key: "amount", header: "금액", filter: { variant: "date" } },
]);

// ─────────────────────────────────────────────────────────────
// 열 종류와 필드의 타입
// ─────────────────────────────────────────────────────────────
defineColumns<Sale>([
  // 날짜를 숫자(밀리초)로, 참거짓을 0 · 1 이나 글자로 싣는 서버가 있다. 목록을 앱이 직접 그리는 열도 글자 열이다
  { type: "date", key: "amount", header: "시각" },
  { type: "boolean", key: "amount", header: "사용" },
  { type: "boolean", key: "code", header: "사용" },
  { type: "text", key: "details", header: "품목", cell: ({ value }) => value.length },
  { type: "text", key: "paid", header: "입금" },
  // @ts-expect-error — 값 하나인 필드에는 관계 조건을 걸 것이 없다
  { type: "relation", key: "code", header: "번호", fields: [] },
  // @ts-expect-error — 수량 조건도 같다
  { type: "linear", key: "amount", header: "금액", config: {} },
  // @ts-expect-error — 참거짓은 날짜가 아니다
  { type: "date", key: "paid", header: "입금" },
  // @ts-expect-error — 참거짓은 숫자가 아니다
  { type: "number", key: "paid", header: "입금" },
]);

// ─────────────────────────────────────────────────────────────
// 행 타입을 받는 도우미 — 호출할 때에야 행을 아는 함수 안에서도 열을 적고 셀의 `row` 를 읽는다
// ─────────────────────────────────────────────────────────────
export function withActions<T extends { idx: number; name: string }>(columns: KokoColumn<T>[]) {
  return defineColumns<T>([...columns, { type: "display", id: "actions", header: "", cell: ({ row }) => row.name }]);
}
export function nameColumns<T extends { name: string }>() {
  return [{ type: "text", key: "name", header: "이름" }] as KokoColumn<T>[];
}

// ─────────────────────────────────────────────────────────────
// 관계 열의 안쪽 필드 — 그 목록(이나 객체)의 필드 경로. 안의 목록도 지난다
// ─────────────────────────────────────────────────────────────
defineColumns<Sale>([
  { type: "relation", key: "details", header: "품목", fields: [
    { key: "quantity", header: "수량", type: "number", operators: ["greaterThan"] },
    { key: "product.name", header: "상품명", type: "text" },
    { key: "parts.code", header: "부품" },
    // 나무의 key 는 이름일 뿐이고 단계가 경로다
    { key: "tree", header: "분류", type: "tree", levels: ["product.name", "parts.code"], options: load(() => [{ value: "a", label: "A" }]) },
  ] },
  { type: "relation", key: "shop", header: "매장", fields: [{ key: "staff.name", header: "직원" }] },
  { type: "relation", key: "shop.staff", header: "직원", fields: [{ key: "name", header: "이름" }] },
  // 행의 타입이 안쪽을 모르거나(글자 목록 · unknown) 행에 없는 이름이면 아무 글자나
  { type: "relation", key: "tags", header: "꼬리표", fields: [{ key: "name", header: "이름" }] },
  { type: "relation", key: "extra", header: "그 밖", fields: [{ key: "a.b", header: "값" }] },
  { type: "relation", key: "payload", header: "원본", fields: [{ key: "a.b", header: "값" }] },
  { type: "relation", id: "returns", header: "반품", hidden: "always", fields: [{ key: "reason", header: "사유" }] },
]);
// 안쪽 필드의 연산자는 그 필드의 type 을 따른다. 빈 값 찾기는 어느 type 이나 된다
defineColumns<Sale>([{ type: "relation", key: "details", header: "품목", fields: [
  { key: "quantity", header: "수량", type: "number", operators: ["greaterThan", "isNull"] },
  { key: "product.name", header: "상품명", type: "text", operators: ["contains", "isNotNull"] },
  { key: "product.name", header: "상품명", operators: ["contains", "greaterThan"] },
] }]);
// @ts-expect-error — 숫자 필드에 글자 연산자
defineColumns<Sale>([{ type: "relation", key: "details", header: "품목", fields: [{ key: "quantity", header: "수량", type: "number", operators: ["contains"] }] }]);
// @ts-expect-error — 글자 필드에 크기 비교
defineColumns<Sale>([{ type: "relation", key: "details", header: "품목", fields: [{ key: "product.name", header: "상품명", type: "text", operators: ["greaterThan"] }] }]);
// @ts-expect-error — 안쪽 필드의 오타
defineColumns<Sale>([{ type: "relation", key: "details", header: "품목", fields: [{ key: "product.nmae", header: "상품명", type: "text" }] }]);
// @ts-expect-error — 나무 단계의 오타
defineColumns<Sale>([{ type: "relation", key: "details", header: "품목", fields: [{ key: "tree", header: "분류", type: "tree", levels: ["product.nmae"] }] }]);
// @ts-expect-error — 두 단계 아래 목록의 오타
defineColumns<Sale>([{ type: "relation", key: "details", header: "품목", fields: [{ key: "parts.cod", header: "부품" }] }]);

// ─────────────────────────────────────────────────────────────
// 목록을 지나는 키 — 값이 여럿이라 줄이는 법(reduce)이 있어야 하고, 끝이 또 목록이면 관계 필터를 건다
// ─────────────────────────────────────────────────────────────
defineColumns<Sale>([
  { type: "number", key: "details.quantity", reduce: "sum", header: "총 수량", group: true, agg: "sum", total: "sum", cell: { format: { unit: "개" } } },
  { type: "number", key: "details.quantity", reduce: "count", header: "줄 수", cell: ({ value }) => { const n: number = value; return n.toFixed(); } },
  { type: "number", key: "details.quantity", reduce: "max", header: "최대 수량", cell: ({ value }) => { const n: number | null = value; return n; } },
  { type: "text", key: "details.product.name", reduce: "min", header: "첫 품목", cell: ({ value }) => value?.toUpperCase() },
  { type: "number", key: "details.parts.code", reduce: "count", header: "부품 수" },
  { type: "text", key: "shop.staff.name", reduce: "max", header: "직원" },
  { type: "relation", key: "details.parts", header: "부품", fields: [{ key: "code", header: "번호" }], cell: ({ value }) => value.length },
  // @ts-expect-error — 목록을 지나는 키에는 줄이는 법이 있어야 한다
  { type: "number", key: "details.quantity", header: "수량" },
  // @ts-expect-error — 목록을 지나지 않는 키는 줄일 것이 없다
  { type: "number", key: "amount", reduce: "sum", header: "금액" },
  // @ts-expect-error — 없는 줄이는 법
  { type: "number", key: "details.quantity", reduce: "avg", header: "평균 수량" },
  // @ts-expect-error — 목록 안의 오타
  { type: "number", key: "details.quantty", reduce: "sum", header: "총 수량" },
  // @ts-expect-error — 합계와 개수는 숫자 열이다
  { type: "text", key: "details.product.name", reduce: "count", header: "품목 수" },
  // @ts-expect-error — 더할 수 있는 것은 숫자다(글자로 오는 소수가 있어 글자는 막지 못한다)
  { type: "number", key: "details.product", reduce: "sum", header: "품목" },
  // @ts-expect-error — 줄이 없으면 최대도 없다
  { type: "number", key: "details.quantity", reduce: "max", header: "최대 수량", cell: ({ value }) => value.toFixed() },
  // @ts-expect-error — 여러 줄에서 나온 값은 고칠 수 없다
  { type: "number", key: "details.quantity", reduce: "sum", header: "총 수량", edit: true },
  // @ts-expect-error — id 는 경로와 줄이는 법에서 나온다
  { type: "number", key: "details.quantity", id: "total", reduce: "sum", header: "총 수량" },
  // @ts-expect-error — 안쪽 목록의 필드 오타
  { type: "relation", key: "details.parts", header: "부품", fields: [{ key: "cod", header: "번호" }] },
  // 행의 타입이 안쪽을 모르면 목록인지도 모른다
  { type: "number", key: "extra.lines.qty", reduce: "sum", header: "그 밖" },
]);
defineColumns<Record<string, unknown>>([{ type: "number", key: "details.quantity", reduce: "sum", header: "총 수량" }, { type: "text", key: "code", header: "번호" }]);
defineColumns<Record<string, any>>([{ type: "number", key: "details.quantity", reduce: "max", header: "최대 수량" }, { type: "text", key: "code", header: "번호" }]);

// ─────────────────────────────────────────────────────────────
// 값만 적은 선택지도 { value, label } 처럼 그 열의 값이어야 한다
// ─────────────────────────────────────────────────────────────
const STATES = ["대기", "완료"];
defineColumns<Sale>([
  { type: "text", key: "state", header: "상태", options: ["대기", "완료"] },
  { type: "number", key: "idx", header: "번호", options: [1, 2] },
  { type: "text", key: "tags", header: "꼬리표", options: ["새것"] },
  { type: "text", id: "any", header: "계산", value: () => null, options: ["a", 1, true] },
  { type: "relation", key: "details", header: "품목", fields: [], options: [1, "a"] },
  // 상수로 빼 둔 배열은 타입이 string[] 라 값을 볼 수 없다 — 종류만 맞으면 받는다
  { type: "text", key: "state", header: "상태", options: STATES },
  { type: "text", key: "state", header: "상태", options: cascade({ levels: ["a", "b"], items: ["대기"] }) },
  // @ts-expect-error — 상태 열에 없는 값
  { type: "text", key: "state", header: "상태", options: ["대기", "취소"] },
  // @ts-expect-error — 숫자 열에 글자
  { type: "number", key: "idx", header: "번호", options: ["1"] },
  // @ts-expect-error — 상수로 빼도 종류는 본다
  { type: "number", key: "idx", header: "번호", options: STATES },
]);
