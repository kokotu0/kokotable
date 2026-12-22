import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "열 고정과 배치 — 열이 많은 주문 표",
  try: "표를 가로로 밀면 고정한 열은 제자리에 남습니다. '왼쪽에 붙일 열'을 '주문번호'로 바꾸면 고객도 함께 밀려납니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "pinLeft", label: "왼쪽 고정", default: true, remount: true },
  {
    kind: "radio",
    key: "leftPins",
    label: "왼쪽에 붙일 열",
    default: "customer",
    remount: true,
    choices: [
      { value: "order", label: "주문번호" },
      { value: "customer", label: "주문번호 · 고객" },
    ],
    disabled: (v) => !v.pinLeft && "왼쪽 고정을 켜면 고를 수 있습니다.",
  },
  { kind: "switch", key: "pinRight", label: "오른쪽 고정", default: true, remount: true, hint: "금액" },
  {
    kind: "radio", key: "rightPins", label: "오른쪽에 붙일 열", default: "amount", remount: true,
    choices: [{ value: "amount", label: "금액" }, { value: "quantity", label: "수량 · 금액" }],
    when: (v) => !!v.pinRight && !v.headerGroups,
  },
  { kind: "switch", key: "resize", label: "열 크기 조절", default: true },
  { kind: "switch", key: "headerGroups", label: "헤더 묶기", default: false, remount: true },
];

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  // 열의 pin 은 표를 처음 열 때만 읽는다 — 그 뒤로는 머리 메뉴가 바꾼다. 같은 쪽 열은 선언한 순서대로 붙는다.
  // 열이 많아 가로 스크롤이 생기도록 폭을 넉넉히 준다. 필터는 주문번호 · 고객 · 등급 · 상태만 — 판이 표를 밀어내지 않게
  const columns = useMemo(() => {
    // 머리만 묶는다 — 필터 · 검색 · 열 표시 메뉴는 묶음 안의 잎 열을 본다. 묶음 안 열을 고정하면 묶음째 고정되니 고정할 열은 묶음 밖에 둔다
    const headerTree = defineColumns<OrderRow>([
      { type: "text", key: "order_no", header: "주문번호", size: 200, pin: opts.pinLeft ? "left" : undefined },
      { type: "text", key: "customer.name", header: "고객", size: 110, pin: opts.pinLeft && opts.leftPins === "customer" ? "left" : undefined },
      { header: "고객 정보", columns: [
        { type: "text", key: "customer.grade", header: "등급", size: 100 },
        { type: "text", key: "customer.region", header: "지역", size: 120, filter: false },
      ] },
      { header: "주문", columns: [
        { type: "text", key: "status", header: "상태", size: 100 },
        { type: "text", key: "channel", header: "채널", size: 100, filter: false },
        { type: "date", key: "ordered_at", header: "주문일", size: 140, filter: false },
        { type: "number", key: "quantity", header: "수량", size: 90, filter: false, pin: opts.pinRight && opts.rightPins === "quantity" && !opts.headerGroups ? "right" : undefined },
        { type: "text", key: "memo", header: "메모", size: 220, cell: { ellipsis: true }, hidden: true, filter: false },
      ] },
      { type: "number", key: "amount", header: "금액", size: 140, filter: false, cell: { format: { currency: "KRW" } }, pin: opts.pinRight ? "right" : undefined },
    ]);
    // 머리 묶음을 끄면 묶음을 풀어 잎 열만 넘긴다
    return opts.headerGroups ? headerTree : headerTree.flatMap((group) => ("columns" in group && group.columns) || [group]);
  }, [opts.pinLeft, opts.leftPins, opts.pinRight, opts.rightPins, opts.headerGroups]);
  const table = useKokoTable({
    ...source,
    columns,
    initial: { pageSize: 10 },
    features: { columnResize: opts.resize },
  });
  return <KokoTable table={table} />;
}
