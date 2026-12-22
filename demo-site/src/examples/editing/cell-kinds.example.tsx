import { defineColumns, type GetRows } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import { readOrders, type ExampleProps, type ExampleControl, type ExampleMeta, type OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "셀 편집 — 열 종류마다 다른 입력칸",
  try: "상태 셀을 두 번 누르고 다른 상태를 고르세요. 편집 시작을 '항상 표시'로 바꾸면 처음부터 입력칸이 보입니다.",
  modes: ["server"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio",
    key: "activate",
    label: "편집 시작",
    default: "doubleClick",
    choices: [
      { value: "doubleClick", label: "두 번 누르기" },
      { value: "singleClick", label: "한 번 누르기" },
      { value: "always", label: "항상 표시" },
    ],
  },
];

const STATUS = ["대기", "진행", "완료", "취소"];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200 },                                  // 편집 안 함
  { type: "text", key: "status", header: "상태", options: STATUS, edit: { variant: "chip" }, size: 230 }, // 고르기 — 목록은 열의 선택지
  { type: "number", key: "quantity", header: "수량", edit: { inputProps: { min: 1 } } },               // 숫자 입력
  { type: "date", key: "ordered_at", header: "주문일", withTime: true, edit: true, size: 270 },                   // 날짜 · 시각 입력
  { type: "text", key: "memo", header: "메모", size: 200, edit: true, cell: { placeholder: "-" } },    // 글자 입력
  { type: "boolean", key: "paid", header: "입금", edit: true },         // 스위치
]);

// 데모 서버는 읽기만 한다 — 저장은 이 브라우저 안의 표가 대신하고, 응답 행에 덮어 그린다
const saved = new Map<number, Record<string, unknown>>();
const withSaved = (read: typeof readOrders): GetRows<OrderRow> => async (request, ctx) => {
  const response = await read(request, ctx);
  return { ...response, data: response.data.map((row) => ({ ...row, ...saved.get(row.idx) })) };
};

export default function Orders({ opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    // 서버 모드만 — 받은 응답에 저장한 값을 덮는다
    getRows: withSaved(readOrders),
    columns,
    initial: { pageSize: 10 },
    // 편집은 열의 edit 가 켠다 — 표의 edit 는 언제 들어가고 어떻게 저장하나만 정한다
    edit: {
      activate: opts.activate,
      onCommit: (value, row, columnId) => {
        saved.set(row.idx, { ...saved.get(row.idx), [columnId]: value });
        table.refetch();   // 저장 API 뒤 재조회하는 것과 같은 흐름
      },
    },
  });
  return <KokoTable table={table} />;
}
