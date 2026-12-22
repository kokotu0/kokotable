import { defineColumns } from "kokotable";
import { KokoProvider, KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow, OrderStatus } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "테마와 문구 — 선택한 행 강조하고 문구 바꾸기",
  try: "행을 하나 고르고 '테마'를 '주황'으로 바꾸세요. 고른 행의 색이 주황으로 바뀝니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "theme", label: "테마", default: "기본",
    choices: [
      { value: "기본", label: "기본" },
      { value: "주황", label: "주황" },
      { value: "어두운", label: "어두운" },
    ],
  },
  {
    kind: "radio", key: "language", label: "문구", default: "ko",
    choices: [
      { value: "ko", label: "한국어" },
      { value: "en", label: "English" },
    ],
  },
];

const STATUSES = ["대기", "진행", "완료", "취소"];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200 },
  { type: "text", key: "status", header: "상태", options: STATUSES, filter: "multiSelect" },
  { type: "text", key: "customer.name", header: "고객" },
  { type: "number", key: "amount", header: "금액", cell: { format: { currency: "KRW" } } },
  { type: "date", key: "ordered_at", header: "주문일" },
]);

export default function Orders({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    select: true,
  });
  const dark = opts.theme === "어두운";
  const selectedColor = opts.theme === "주황" ? "#ea580c44" : "#2563eb44";
  return (
    <KokoProvider locale={opts.language}>
      <div style={{ background: dark ? "#20232a" : "#fff", color: dark ? "#fff" : "#171717", colorScheme: dark ? "dark" : "light", paddingBlock: 8, borderRadius: 8 }}>
        <KokoTable table={table} filterProps={{ gridCols: { xs: 1, sm: 2, md: 2, lg: 2, xl: 2 } }}
          styles={{
            row: { style: { backgroundColor: dark ? "#20232a" : "#fff" } },
            cell: ({ selected }) => ({ style: { color: dark ? "#fff" : "#171717", backgroundColor: selected ? selectedColor : dark ? "#20232a" : "#fff" } }),
          }} />
      </div>
    </KokoProvider>
  );
}
