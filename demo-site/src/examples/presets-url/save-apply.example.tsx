import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "프리셋 — 지금 조건에 이름을 붙여 저장하고 다시 적용",
  try: "상태에서 '완료'를 고르고 프리셋을 저장하세요. 초기화한 뒤 프리셋을 누르면 완료 주문만 다시 나옵니다.",
  modes: ["server", "client"],
  resource: "orders",
  // 틀이 표의 toolbarLeft 에 PresetBar 를 띄운다 — '앱에 넣을 코드' 에는 usePresets 와 PresetBar 가 함께 나온다(안내서 2.1)
  features: ["presets"],
};

export const controls: ExampleControl[] = [
  {
    kind: "radio",
    key: "tableKey",
    label: "프리셋을 저장할 표",
    default: "presets-save-apply",
    choices: [
      { value: "presets-save-apply", label: "주문표" },
      { value: "presets-settlement", label: "정산표" },
    ],
  },
];

const STATUS = ["대기", "진행", "완료", "취소"];
const CHANNEL = ["온라인", "매장", "전화"];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200 },
  { type: "text", key: "status", header: "상태", options: STATUS, filter: "multiSelect" },
  { type: "text", key: "channel", header: "채널", options: CHANNEL },
  { type: "number", key: "amount", header: "금액" },
  { type: "date", key: "ordered_at", header: "주문일" },
]);

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    key: opts.tableKey,
    columns,
    initial: { pageSize: 10 },
  });
  return <KokoTable table={table} />;
}
