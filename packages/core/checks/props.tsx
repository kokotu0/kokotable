/**
 * 타입 레벨 검증 — `defineColumns` 의 열이 받는 칸과 막는 칸.
 * 실행하지 않는다. 타입만 확인한다.
 * `@ts-expect-error` 줄은 그 줄이 오류여야 통과한다 — 막는 칸이 풀리면 여기서 깨진다.
 */
import type { TableColumnDef } from "../src/engine";
import { cascade, customOf, defineColumns, load, type ColumnCustom } from "../src";
import { type Options } from "../src/engine";

// 앱이 한 번 선언하는 custom 의 타입 — 앱에서는 `declare module "kokotable"`. 여기서는 그 진입점 소스(`../src`)를 보강한다
declare module "../src" {
  interface ColumnCustom {
    exportWidth?: number;
    required?: boolean;
  }
}

interface OrderItemRow {
  idx: number;
  status: "wait" | "done";
  memo: string;
  paid: boolean;
  ordered_at: string;
  grade: number | null;
  customer: { id: number; name: string };
  items: Array<{ name: string }>;
}

type Equal<A, B> = (<X>() => X extends A ? 1 : 2) extends (<X>() => X extends B ? 1 : 2) ? true : false;
const expectType = <T extends true>(_ok: T): void => undefined;

// ─────────────────────────────────────────────────────────────
// key 로 셀 값 타입을 추론한다 — 점 경로도. 행에 없는 이름은 key 로 쓰지 못하고 id 와 value 로 만든다
// ─────────────────────────────────────────────────────────────
defineColumns<OrderItemRow>([{ type: "text", key: "memo", header: "메모", size: 160, cell: ({ value }) => { expectType<Equal<typeof value, string>>(true); return value; } }]);
defineColumns<OrderItemRow>([{ type: "number", key: "customer.id", header: "고객", cell: ({ value }) => { expectType<Equal<typeof value, number>>(true); return value; } }]);
defineColumns<OrderItemRow>([{ type: "text", id: "2026-09-19__views", header: "조회수", value: () => 1, cell: ({ value }) => { expectType<Equal<typeof value, unknown>>(true); return null; } }]);
// @ts-expect-error — 행에 없는 이름
defineColumns<OrderItemRow>([{ type: "text", key: "2026-09-19__views", header: "조회수" }]);

// @ts-expect-error — 머리글은 꼭
defineColumns<OrderItemRow>([{ type: "text", key: "memo" }]);

// ─────────────────────────────────────────────────────────────
// 같은 칸을 쓰는 길은 하나 — 필터 숨김은 filter: false, 선택지는 options
// ─────────────────────────────────────────────────────────────
defineColumns<OrderItemRow>([{ type: "text", key: "memo", header: "메모", filter: false }]);
// @ts-expect-error — 필터 숨김은 filter: false 로만
defineColumns<OrderItemRow>([{ type: "text", key: "memo", header: "메모", filter: { hidden: true } }]);
// @ts-expect-error — 선택지는 options 칸에만
defineColumns<OrderItemRow>([{ type: "text", key: "memo", header: "메모", filter: { options: [{ value: "a", label: "A" }] } }]);
// @ts-expect-error — 쓰이지 않던 detail 은 없음
defineColumns<OrderItemRow>([{ type: "text", key: "memo", header: "메모", filter: { detail: true } }]);
// @ts-expect-error — 폭 묶음의 grow 는 없음
defineColumns<OrderItemRow>([{ type: "text", key: "memo", header: "메모", grow: 1 }]);

// dateMode 는 날짜 열만
defineColumns<OrderItemRow>([{ type: "date", key: "ordered_at", header: "주문일", withTime: true, filter: { dateMode: "month" } }]);
// @ts-expect-error — 글자 열에는 dateMode 가 없다
defineColumns<OrderItemRow>([{ type: "text", key: "memo", header: "메모", filter: { dateMode: "month" } }]);
// @ts-expect-error — withTime 은 날짜 열만
defineColumns<OrderItemRow>([{ type: "text", key: "memo", header: "메모", withTime: true }]);

// 머리글은 글자이거나 { label, tooltip, def }
defineColumns<OrderItemRow>([{ type: "text", key: "memo", header: { label: "메모", tooltip: "자유 입력" } }]);
// @ts-expect-error — 머리글 글자는 늘 글자 (그리려면 def)
defineColumns<OrderItemRow>([{ type: "text", key: "memo", header: { label: 3 } }]);

// agg 는 함수 이름 하나, 함수 목록, 또는 false
defineColumns<OrderItemRow>([{ type: "number", key: "idx", header: "번호", agg: false }]);
defineColumns<OrderItemRow>([{ type: "number", key: "idx", header: "번호", agg: ["sum", "avg"] }]);
defineColumns<OrderItemRow>([{ type: "number", key: "customer.id", header: "고객", agg: "max" }]);

// ─────────────────────────────────────────────────────────────
// 선택지 — 값은 열의 값 타입을 따른다
// ─────────────────────────────────────────────────────────────
defineColumns<OrderItemRow>([{ type: "text", key: "status", header: "상태", options: [{ value: "wait", label: "대기" }, { value: "done", label: "완료" }] }]);
defineColumns<OrderItemRow>([{ type: "text", key: "status", header: "상태", options: [{ value: "wait", label: "대기" }], filter: { variant: "multiSelect" } }]);
// @ts-expect-error — 상태 열에 없는 값
defineColumns<OrderItemRow>([{ type: "text", key: "status", header: "상태", options: [{ value: "gone", label: "없음" }] }]);
defineColumns<OrderItemRow>([{ type: "number", key: "grade", header: "등급", options: [{ value: 1, label: "A" }, { value: 2, label: "B" }] }]);
// @ts-expect-error — 숫자 열에 글자 선택지
defineColumns<OrderItemRow>([{ type: "number", key: "grade", header: "등급", options: [{ value: "1", label: "A" }] }]);
defineColumns<OrderItemRow>([{ type: "boolean", key: "paid", header: "입금", options: [{ value: true, label: "입금" }, { value: false, label: "미입금" }] }]);
// 계산한 열은 값 타입을 모르므로 아무 값이나
defineColumns<OrderItemRow>([{ type: "text", id: "extra", header: "추가", value: () => null, options: [{ value: 1, label: "하나" }, { value: "two", label: "둘" }] }]);

// 점 경로 key 의 값 타입이 선택지에도
defineColumns<OrderItemRow>([{ type: "number", key: "customer.id", header: "고객", options: [{ value: 10, label: "고객 A" }] }]);
// @ts-expect-error — 고객 열은 숫자
defineColumns<OrderItemRow>([{ type: "number", key: "customer.id", header: "고객", options: [{ value: "10", label: "고객 A" }] }]);

// 불러오는 선택지 — 함수가 돌려주는 목록에서 값 타입을 읽는다
declare const api: {
  teams(): Promise<Array<{ value: number; label: string }>>;
  codes(): Promise<Array<{ value: string; label: string }>>;
  parts(): Promise<Array<{ value: number; label: string; parent: number }>>;
};
defineColumns<OrderItemRow>([{ type: "number", key: "idx", header: "팀", options: load(() => api.teams()) }]);
// @ts-expect-error — 숫자 열에 글자 목록을 불러옴
defineColumns<OrderItemRow>([{ type: "number", key: "idx", header: "팀", options: load(() => api.codes()) }]);

// 위아래로 이어진 선택지 — levels 또는 dependsOn 하나, items 는 목록이나 load
defineColumns<OrderItemRow>([{ type: "number", key: "idx", header: "부품", options: cascade({ dependsOn: "team_id", items: load(() => api.parts()) }) }]);
defineColumns<OrderItemRow>([{
  type: "number", key: "idx", header: "지역",
  options: cascade({ levels: ["sido_id", "sigungu_id"], items: [{ value: 11, label: "서울" }, { value: 1101, label: "종로구", parent: 11 }] }),
}]);
// @ts-expect-error — 둘 다 줄 수 없다
cascade({ levels: ["a"], dependsOn: "b", items: [] });
// @ts-expect-error — 숫자 열에 글자 단계 항목
defineColumns<OrderItemRow>([{ type: "number", key: "idx", header: "부품", options: cascade({ dependsOn: "team_id", items: [{ value: "x", label: "X" }] }) }]);

const _opts: Options<number> = [{ value: 1, label: "하나" }];
void _opts;

// ─────────────────────────────────────────────────────────────
// custom — 앱이 선언한 ColumnCustom 하나로 쓰기와 읽기를 검사
// ─────────────────────────────────────────────────────────────
defineColumns<OrderItemRow>([{ type: "text", key: "memo", header: "메모", custom: { exportWidth: 40 } }]);
// @ts-expect-error — 선언에 없는 칸(오타)
defineColumns<OrderItemRow>([{ type: "text", key: "memo", header: "메모", custom: { exportWdth: 40 } }]);
// @ts-expect-error — 선언한 타입과 다른 값
defineColumns<OrderItemRow>([{ type: "text", key: "memo", header: "메모", custom: { exportWidth: "40" } }]);

declare const _column: TableColumnDef<OrderItemRow>;
const _width = customOf(_column)?.exportWidth;
expectType<Equal<typeof _width, number | undefined>>(true);
const _custom: ColumnCustom | undefined = customOf(_column);
void _custom;

// ─────────────────────────────────────────────────────────────
// props 는 이름 붙은 칸이 없는 TanStack 칸만
// ─────────────────────────────────────────────────────────────
defineColumns<OrderItemRow>([{ type: "text", key: "memo", header: "메모", props: { footer: "합계", enableHiding: false } }]);
defineColumns<OrderItemRow>([{ type: "text", id: "memo", header: "메모", value: (row) => row.memo.trim() }]);
// @ts-expect-error — meta 를 통째로 쓰는 옆길은 없다
defineColumns<OrderItemRow>([{ type: "text", key: "memo", header: "메모", props: { meta: { custom: {} } } }]);
// @ts-expect-error — 정렬은 sort 가 맡는다
defineColumns<OrderItemRow>([{ type: "text", key: "memo", header: "메모", props: { enableSorting: false } }]);
// @ts-expect-error — 필터는 filter 가 맡는다
defineColumns<OrderItemRow>([{ type: "text", key: "memo", header: "메모", props: { filter: { variant: "select" } } }]);

// ─────────────────────────────────────────────────────────────
// 구조 값 열과 그리기만 하는 열
// ─────────────────────────────────────────────────────────────
defineColumns<OrderItemRow>([{
  type: "relation", key: "items", header: "품목",
  fields: [{ key: "name", header: "이름" }],
  filter: { operators: ["hasAny"] },
}]);
// @ts-expect-error — 관계 열의 연산자는 filter.operators 로 (맨 위 operators 는 없음)
defineColumns<OrderItemRow>([{ type: "relation", key: "items", header: "품목", fields: [], operators: ["hasAny"] }]);
defineColumns<OrderItemRow>([{ type: "composite", id: "total", header: "합", value: () => 0, components: [{ key: "a", agg: "sum" }], cell: ({ value }) => String(value) }]);
defineColumns<OrderItemRow>([{ type: "display", id: "contact", header: "연락처", cell: ({ row }) => `${row.memo} ${row.idx}` }]);
// @ts-expect-error — 그리기만 하는 열은 선택지·필터가 없다
defineColumns<OrderItemRow>([{ type: "display", id: "contact", header: "연락처", cell: () => null, options: [] }]);

// ─────────────────────────────────────────────────────────────
// 셀 — 숫자 표기 format 은 숫자 열만 (셀 정의)
// ─────────────────────────────────────────────────────────────
defineColumns<OrderItemRow>([{ type: "number", key: "grade", header: "등급", cell: { format: { decimals: 1, unit: "점" } } }]);
defineColumns<OrderItemRow>([{ type: "number", key: "customer.id", header: "고객", cell: { format: { currency: "KRW" } } }]);
defineColumns<OrderItemRow>([{ type: "text", key: "memo", header: "메모", cell: { ellipsis: true, tooltip: true, placeholder: "-" } }]);
defineColumns<OrderItemRow>([{ type: "text", key: "memo", header: "메모", cell: { link: { to: ({ row }) => `/memo/${row.idx}` } } }]);
// @ts-expect-error — 글자 열에는 숫자 표기가 없다
defineColumns<OrderItemRow>([{ type: "text", key: "memo", header: "메모", cell: { format: { decimals: 1 } } }]);
// @ts-expect-error — 날짜 열에도 없다
defineColumns<OrderItemRow>([{ type: "date", key: "ordered_at", header: "주문일", cell: { format: { unit: "일" } } }]);
// 셀 렌더러의 value 는 그 열의 값 타입
defineColumns<OrderItemRow>([{ type: "number", key: "grade", header: "등급", cell: ({ value }) => (value === null ? "-" : value.toFixed(1)) }]);
// @ts-expect-error — 숫자 열의 값에 글자 메서드는 없다
defineColumns<OrderItemRow>([{ type: "number", key: "grade", header: "등급", cell: ({ value }) => value?.toUpperCase() }]);
// 편집은 켜고 끄기 또는 묶음
defineColumns<OrderItemRow>([{ type: "number", key: "grade", header: "등급", edit: { onCommit: (value, row, columnId) => void [value, row.idx, columnId] } }]);
defineColumns<OrderItemRow>([{ type: "text", key: "status", header: "상태", edit: { variant: "chip" } }]);

export {};
