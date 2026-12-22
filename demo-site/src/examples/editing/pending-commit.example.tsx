import { defineColumns, type GetRows } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import { readOrders, type ExampleProps, type ExampleControl, type ExampleMeta, type OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "저장이 끝날 때까지 기다리기 — onCommit이 Promise를 돌려줄 때",
  try: "최소 수량을 5로 올리고 수량 셀에 3을 입력하세요. 셀이 잠깐 흐려졌다가 원래 값으로 돌아오고 빨갛게 바뀝니다.",
  modes: ["server"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  { kind: "number", key: "minimum", label: "최소 수량", default: 1, min: 1, max: 5 },
];


const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200 },
  { type: "text", key: "customer.name", header: "고객" },
  { type: "number", key: "quantity", header: "수량", edit: true },
  { type: "number", key: "amount", header: "금액" },
]);

// 데모 서버는 읽기만 한다 — '저장 API' 를 브라우저 안에서 흉내 내고, 응답 행에 덮어 그린다
const saved = new Map<number, Record<string, unknown>>();
const withSaved = (read: typeof readOrders): GetRows<OrderRow> => async (request, ctx) => {
  const response = await read(request, ctx);
  return { ...response, data: response.data.map((row) => ({ ...row, ...saved.get(row.idx) })) };
};
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function saveQuantity(idx: number, value: unknown, minimum: number) {
  await wait(800);
  if (typeof value !== "number" || value < minimum) throw new Error(`수량은 ${minimum} 이상`);
  saved.set(idx, { ...saved.get(idx), quantity: value });
}

export default function Orders({ opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    // 서버 모드만 — 받은 응답에 저장한 값을 덮는다
    getRows: withSaved(readOrders),
    columns,
    initial: { pageSize: 10 },
    edit: {
      activate: "singleClick",
      // Promise 를 돌려주면 칸이 기다린다. 거부되면 값을 되돌리고 오류로 그린다
      onCommit: async (value, row) => {
        await saveQuantity(row.idx, value, opts.minimum);
        table.refetch();   // 라이브러리는 원본을 고치지 않는다 — 새 값은 재조회로
      },
    },
  });
  return <KokoTable table={table} />;
}
