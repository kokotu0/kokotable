import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "데이터 종류마다 다른 필터 입력",
  try: "상태에서 ‘완료’, 입금에서 ‘거짓’을 고르세요. 두 조건을 모두 만족하는 주문만 남습니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio",
    key: "paid",
    label: "처음 입금 조건",
    default: "",
    remount: true,
    resetConditions: true,
    choices: [
      { value: "", label: "전체" },
      { value: "true", label: "입금" },
      { value: "false", label: "미입금" },
    ],
  },
];

const STATUS = ["대기", "진행", "완료", "취소"];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200 },                 // 글자 — 기본 fuzzy
  { type: "number", key: "amount", header: "금액" },                     // 숫자 — 기본 betweenInclusive, 값 [lo, hi]
  { type: "date", key: "ordered_at", header: "주문일" },                  // 날짜 — 기본 betweenInclusive, 날짜만 실린다
  { type: "text", key: "status", header: "상태", options: STATUS }, // 선택지가 있으면 고르기 — inArray, 값은 배열
  // 참거짓 — equals 하나, 값은 "true" / "false". 데모 DB 의 입금 칸은 비지 않아(NOT NULL) '(비어 있음)' 을 뺀다
  { type: "boolean", key: "paid", header: "입금" },
  { type: "text", key: "customer.name", header: "고객" },                 // 점 경로도 같은 글자 필터
]);

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    initial: { filters: opts.paid ? { paid: opts.paid } : {} },
  });
  return <KokoTable table={table} />;
}
