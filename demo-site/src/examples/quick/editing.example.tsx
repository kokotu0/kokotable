import { defineColumns, type GetRows } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import { readOrders, type ExampleProps, type ExampleMeta, type ExampleControl, type OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "편집 — 셀 편집, 행 편집, 입력 검사",
  try: "수량 셀을 두 번 누르고 0을 입력하세요. 원래 값으로 돌아오고 셀이 빨갛게 바뀝니다.",
  // 클라이언트 모드에서 고친 값을 남기려면 앱이 행 배열을 새로 만들어 정의에 넘겨야 한다 — 이 틀은 행 배열을 쥐고 있어 서버 모드로만 연다
  modes: ["server"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio",
    key: "mode",
    label: "편집 방식",
    default: "cell",
    choices: [
      { value: "cell", label: "셀" },
      { value: "row", label: "행" },
    ],
  },
  {
    kind: "radio",
    key: "activate",
    label: "편집 시작",
    default: "doubleClick",
    choices: [
      { value: "doubleClick", label: "두 번 누르기" },
      { value: "singleClick", label: "한 번 누르기" },
      { value: "always", label: "항상 입력칸" },
    ],
    disabled: (v) => v.mode !== "cell" && "행 방식은 늘 행을 두 번 눌러 엽니다.",
  },
  { kind: "switch", key: "validate", label: "검증", default: true },
];

const STATUSES = ["대기", "진행", "완료", "취소"];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200 },                         // 편집 안 함
  { type: "text", key: "status", header: "상태", options: STATUSES, edit: true, size: 110 }, // 고르기 — 목록은 열의 선택지
  { type: "number", key: "quantity", header: "수량", edit: true, size: 100 },               // 숫자 입력
  { type: "date", key: "ordered_at", header: "주문일", edit: true, size: 150 },             // 날짜 입력
  { type: "text", key: "memo", header: "메모", edit: true, size: 200, cell: { placeholder: "-" } },
  { type: "boolean", key: "paid", header: "입금", edit: true, size: 90 }, // 스위치 — 누르면 바로 확정
]);

// 데모 서버는 읽기만 한다 — 저장은 이 브라우저 안의 표가 대신하고, 응답 행에 덮어 그린다
const saved = new Map<number, Record<string, unknown>>();
const withSaved = (read: typeof readOrders): GetRows<OrderRow> => async (request, ctx) => {
  const response = await read(request, ctx);
  return { ...response, data: response.data.map((row) => ({ ...row, ...saved.get(row.idx) })) };
};

// 어긋나면 까닭을, 맞으면 null
function invalid(columnId: string, value: unknown): string | null {
  if (columnId === "quantity" && (typeof value !== "number" || value < 1 || value > 99)) return "수량은 1 ~ 99";
  if (columnId === "memo" && typeof value === "string" && value.length > 20) return "메모는 20자까지";
  return null;
}

export default function Orders({ opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    // 서버 모드만 — 받은 응답에 저장한 값을 덮는다
    getRows: withSaved(readOrders),
    columns,
    initial: { pageSize: 10 },
    // 편집은 열의 edit 가 켠다 — 표의 edit 는 방식 · 들어가는 몸짓 · 저장만 정한다
    edit: {
      mode: opts.mode,
      // 칸 방식에서만 읽는다 — 행 방식은 행을 두 번 눌러 연다
      activate: opts.mode === "cell" ? opts.activate : undefined,
      onCommit: async (value, row, columnId) => {
        const problem = opts.validate && invalid(columnId, value);
        // 거부(throw)하면 칸이 원래 값으로 돌아가고 빨갛게 그려지며, 툴팁에 Error.message 가 뜬다
        if (problem) throw new Error(problem);
        saved.set(row.idx, { ...saved.get(row.idx), [columnId]: value });
        table.refetch();   // 라이브러리는 원본을 고치지 않는다 — 새 값은 재조회로
      },
    },
  });
  return <KokoTable table={table} />;
}
