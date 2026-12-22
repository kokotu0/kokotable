import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { AGG_LABELS, type AggFnKey } from "kokotable/engine";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "11월 주문을 그룹으로 묶어 보기",
  try: "묶을 열을 채널로 바꾸고 매장을 펼치세요. 매장 주문이 하나씩 나옵니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio",
    key: "groupBy",
    label: "묶을 열",
    default: "status",
    remount: true,
    choices: [
      { value: "status", label: "상태" },
      { value: "channel", label: "채널" },
      { value: "customer.grade", label: "고객 등급" },
    ],
  },
  {
    kind: "radio",
    key: "agg",
    label: "집계 함수",
    default: "sum",
    remount: true,
    choices: [
      { value: "sum", label: "합계" },
      { value: "avg", label: "평균" },
      { value: "min", label: "최소" },
      { value: "max", label: "최대" },
    ],
  },
  { kind: "switch", key: "total", label: "합계 줄", default: true, hint: "표 바닥 줄 — 지금 페이지의 그룹을 모두 합친 값" },
  {
    kind: "radio",
    key: "groupedColumns",
    label: "묶은 열 자리",
    default: "remove",
    remount: true,
    choices: [
      { value: "remove", label: "그룹 줄에만" },
      { value: "reorder", label: "맨 앞으로" },
      { value: "keep", label: "제자리" },
    ],
    hint: "KokoTable groupedColumnMode — 표를 열 때 읽고, 그 뒤로는 그룹 설정에서 바꿉니다.",
  },
  {
    kind: "radio",
    key: "groupCount",
    label: "그룹 건수",
    default: "always",
    choices: [
      { value: "always", label: "늘" },
      { value: "multiple", label: "둘 이상일 때" },
      { value: "never", label: "숨김" },
    ],
    hint: "그룹 줄의 (n) 표시 — 화면의 contentProps.groupCount",
  },
];

const STATUSES = ["대기", "진행", "완료", "취소"];
const CHANNELS = ["온라인", "매장", "전화"];
const GRADES = ["VIP", "GOLD", "NORMAL"];

export default function Orders({ source, opts }: ExampleProps<OrderRow>) {
  const columns = useMemo(() => defineColumns<OrderRow>([
    { type: "text", key: "order_no", header: "주문번호", size: 210, filter: false, props: { footer: opts.total ? `이 페이지 ${AGG_LABELS[opts.agg as AggFnKey]}` : undefined } },
    { type: "text", key: "status", group: true, header: "상태", align: "center", options: STATUSES, size: 90 },
    { type: "text", key: "channel", group: true, header: "채널", options: CHANNELS, size: 90 },
    { type: "text", key: "customer.grade", group: true, header: "고객 등급", options: GRADES, size: 100 },
    { type: "date", key: "ordered_at", group: true, header: "주문일", size: 110 },
    { type: "number", key: "quantity", header: "수량", size: 110, filter: false, agg: opts.agg, total: opts.total ? opts.agg as "sum" : undefined },
    { type: "number", key: "amount", header: "금액", size: 150, filter: false, agg: opts.agg, total: opts.total ? opts.agg as "sum" : undefined },
  ]), [opts.agg, opts.total]);
  const table = useKokoTable({
    features: { group: true },
    ...source,
    columns,
    // 11월 한 달로 좁혀 시작한다 — 펼친 그룹은 그 안의 행을 모두 그리므로(클라이언트 모드)
    initial: { groupBy: [opts.groupBy], filters: { ordered_at: ["2026-11-01", "2026-11-30"] }, pageSize: 10 },
  });
  // 그룹 줄의 건수 표시는 화면 props
  return (
    <KokoTable table={table} groupedColumnMode={opts.groupedColumns === "keep" ? false : opts.groupedColumns}
      contentProps={{ groupCount: opts.groupCount }} />
  );
}
