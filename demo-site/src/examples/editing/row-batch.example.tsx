import { useSyncExternalStore } from "react";
import { defineColumns, type GetRows } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import { readOrders, type ExampleProps, type ExampleControl, type ExampleMeta, type OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "여러 행을 고쳐 한 번에 저장하기",
  try: "행을 두 번 누르고 수량을 바꾼 뒤 Enter와 Escape를 차례로 누르세요. 바뀐 값이 표 아래에 쌓이고 '저장'을 누르면 한꺼번에 반영됩니다.",
  modes: ["server"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio",
    key: "editMode",
    label: "편집 범위",
    default: "row",
    choices: [
      { value: "row", label: "한 행" },
      { value: "cell", label: "셀 하나" },
    ],
  },
];

const STATUS = ["대기", "진행", "완료", "취소"];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200 },
  { type: "text", key: "status", header: "상태", options: STATUS, edit: true }, // dropdown 고르기
  { type: "number", key: "quantity", header: "수량", edit: true },
  { type: "text", key: "memo", header: "메모", size: 220, edit: true, cell: { placeholder: "-" } },
]);

// 데모 서버는 읽기만 한다 — 저장한 것과 아직 저장하지 않은 것을 브라우저 안에 둔다
type Changes = Record<string, Record<string, unknown>>;   // 행 id → 칸 → 값
let saved: Changes = {};
let pending: Changes = {};
const listeners = new Set<() => void>();
const setPending = (next: Changes) => { pending = next; listeners.forEach((l) => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => void listeners.delete(l); };

// 응답 행에 저장한 것, 그 위에 고치는 중인 것을 덮어 그린다
const withChanges = (read: typeof readOrders): GetRows<OrderRow> => async (request, ctx) => {
  const response = await read(request, ctx);
  return { ...response, data: response.data.map((row) => ({ ...row, ...saved[row.idx], ...pending[row.idx] })) };
};

export default function Orders({ opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    // 서버 모드만 — 받은 응답에 고친 값을 덮는다
    getRows: withChanges(readOrders),
    columns,
    initial: { pageSize: 10 },
    edit: {
      mode: opts.editMode,
      // row 모드도 칸마다 확정된다 — 모으는 것은 앱의 일
      onCommit: (value, row, columnId) => {
        setPending({ ...pending, [row.idx]: { ...pending[row.idx], [columnId]: value } });
        table.refetch();
      },
    },
  });
  const changes = useSyncExternalStore(subscribe, () => pending);
  const dirty = Object.keys(changes).length > 0;
  return (
    <>
      <KokoTable table={table} />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
        <strong>저장할 내용</strong>
        <button type="button" className="ex-btn" disabled={!dirty}
          onClick={() => {
            // 실제 앱이면 여기서 저장 API 에 changes 를 보낸다
            for (const [id, cells] of Object.entries(changes)) saved = { ...saved, [id]: { ...saved[id], ...cells } };
            setPending({});
            table.refetch();
          }}>
          저장
        </button>
        <button type="button" className="ex-btn" disabled={!dirty} onClick={() => { setPending({}); table.refetch(); }}>
          되돌리기
        </button>
      </div>
      <pre style={{ margin: "4px 0 0", fontSize: 12 }}>{JSON.stringify(changes, null, 2)}</pre>
    </>
  );
}
