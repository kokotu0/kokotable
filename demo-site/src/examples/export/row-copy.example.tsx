import { useMemo } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, Grade, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "행 복사 — 셀에 보이는 이름 그대로",
  try: "행을 우클릭해 '행 복사'를 누르고 스프레드시트에 붙여 보세요. 셀마다 나뉘어 들어갑니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "gradeLabels", label: "등급 한글 라벨", default: true },
];

// 저장값과 라벨이 다른 선택지 — 칸 · 행 복사 · 내보내기가 같은 라벨을 쓴다
const GRADES: Array<{ value: Grade; label: string }> = [
  { value: "VIP", label: "최우수" },
  { value: "GOLD", label: "우수" },
  { value: "NORMAL", label: "일반" },
];

const gradeColumns = (grades: typeof GRADES) => defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200 },
  { type: "text", key: "customer.name", header: "고객" },
  { type: "text", key: "customer.grade", header: "고객 등급", options: grades },
  { type: "number", key: "amount", header: "금액" },
  { type: "text", key: "memo", header: "메모", cell: { placeholder: "-" } },
]);

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const columns = useMemo(
    () => gradeColumns(opts.gradeLabels ? GRADES : GRADES.map(({ value }) => ({ value, label: value }))),
    [opts.gradeLabels],
  );
  const table = useKokoTable({
    ...source,
    columns,
    initial: { pageSize: 10 },
  });
  return <KokoTable table={table} />;
}
