import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "필터 — 글자, 목록, 숫자, 날짜, 참거짓",
  try: "상태에서 ‘완료’, 입금에서 ‘거짓’을 고르세요. 완료됐지만 입금하지 않은 주문만 남습니다.",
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
  {
    kind: "radio",
    key: "filterPosition",
    label: "옆 패널 자리",
    default: "right",
    choices: [
      { value: "left", label: "왼쪽" },
      { value: "right", label: "오른쪽" },
    ],
    disabled: (v) => v.layout !== "side" && "필터 위치가 '옆' 일 때만 씁니다.",
  },
  {
    kind: "radio",
    key: "globalFilter",
    label: "전역 검색",
    default: "searchBar",
    choices: [
      { value: "searchBar", label: "검색 바" },
      { value: "toolbar", label: "툴바" },
      { value: "off", label: "없음" },
    ],
    hint: "검색 바는 필터 아래 초기화 · 검색 줄 왼쪽, 툴바는 표 위 줄 왼쪽입니다.",
  },
  { kind: "switch", key: "collapsible", label: "필터 접기", default: true },
  {
    kind: "switch",
    key: "startCollapsed",
    label: "처음부터 접기",
    default: false,
    remount: true,
    hint: "끄면 좁은 화면에서만 접힌 채 시작합니다.",
    disabled: (v) => !v.collapsible && "필터 접기를 켜야 씁니다.",
  },
];

const STATUSES = ["대기", "진행", "완료", "취소"];
const CHANNELS = ["온라인", "매장", "전화"];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200 },                                       // 글자
  { type: "text", key: "customer.name", header: "고객" },                                                // 글자 — 관계 경로
  { type: "text", key: "status", header: "상태", options: STATUSES, filter: "multiSelect" }, // 여럿 고르기
  { type: "text", key: "channel", header: "채널", options: CHANNELS },     // 하나 고르기
  { type: "number", key: "amount", header: "금액" },                                                     // 숫자 범위
  { type: "date", key: "ordered_at", header: "주문일" },                                                 // 날짜 범위
  // 데모 DB 의 입금 칸은 비지 않아(NOT NULL) '(비어 있음)' 을 뺀다
  { type: "boolean", key: "paid", header: "입금" },                       // 참거짓
]);

export default function Orders({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    searchIn: ["order_no", "customer.name", "memo", "status", "channel", "items.product.name"],
    initial: { pageSize: 10 },
    features: { search: opts.globalFilter !== "off" },
  });
  // 필터 구역의 자리와 접기는 화면 props — defaultCollapsed 를 적지 않으면 좁은 화면에서만 접힌 채 시작한다
  return (
    <KokoTable
      table={table}
      layout={opts.layout}
      searchPlacement={opts.globalFilter === "off" ? undefined : opts.globalFilter}
      layoutProps={{
        collapsible: opts.collapsible,
        ...(opts.collapsible && opts.startCollapsed && { defaultCollapsed: true }),
        filterPosition: opts.filterPosition,
        filterWidth: 320,
      }}
    />
  );
}
