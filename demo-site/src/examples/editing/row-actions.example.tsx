import { useMemo, useState } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, ProductRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "행 끝의 수정·삭제 버튼과 추가 창",
  try: "첫 행의 '수정'을 누르고 가격만 바꿔 '저장'하세요. 아래 기록에 바뀐 가격 하나만 나옵니다.",
  modes: ["client"],
  resource: "products",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio",
    key: "editMode",
    label: "편집 방식",
    default: "modal",
    choices: [
      { value: "modal", label: "편집 창" },
      { value: "row", label: "한 행" },
    ],
  },
];

const CATEGORIES = ["과일", "채소", "음료", "생활"];

const columns = defineColumns<ProductRow>([
  { type: "number", key: "idx", header: "번호", size: 80 },
  { type: "text", key: "name", header: "상품명", size: 180, edit: true },
  { type: "text", key: "category", header: "분류", options: CATEGORIES, edit: true },
  { type: "number", key: "price", header: "가격", edit: { inputProps: { min: 0 } } },
]);

// 받는 동안 넘길 빈 배열 — 그릴 때마다 새로 만들면 표가 계속 다시 그려진다
const NONE: ProductRow[] = [];

export default function RowActions({ source, opts }: ExampleProps<ProductRow>) {
  // 클라이언트 모드만 — 받아 둔 상품 앞 여덟 개를 앱 상태로 들고 고친다(데모 서버는 읽기만 한다)
  const products = source.rows;
  const first = useMemo(() => products?.slice(0, 8), [products]);
  const [draft, setDraft] = useState<ProductRow[]>();
  const rows = draft ?? first;
  const [log, setLog] = useState<string[]>([]);
  const note = (line: string) => setLog((prev) => [line, ...prev].slice(0, 5));
  const table = useKokoTable({
    rows: rows ?? NONE,
    columns,
    rowId: (row) => String(row.idx),
    initial: { pageSize: 10 },
    edit: {
      mode: opts.editMode,
      // 바뀐 칸만 온다 — 저장 API 에 그대로 PATCH 하면 된다
      onSave: (patch, row) => {
        note(`onSave(${JSON.stringify(patch)}, #${row.idx})`);
        setDraft((rows ?? []).map((r) => (r.idx === row.idx ? { ...r, ...patch } : r)));
      },
      onCreate: (values) => {
        const idx = Math.max(0, ...(rows ?? []).map((r) => r.idx)) + 1;
        note(`onCreate(${JSON.stringify(values)})`);
        setDraft([{ idx, name: "", category: "", price: 0, ...values }, ...(rows ?? [])]);
      },
      onDelete: (row) => {
        note(`onDelete(#${row.idx})`);
        setDraft((rows ?? []).filter((r) => r.idx !== row.idx));
      },
    },
  });
  if (!rows) return <p role="status">상품을 불러오는 중입니다.</p>;
  return (
    <>
      <KokoTable table={table} />
      <pre style={{ marginTop: 8, fontSize: 12, minHeight: 40 }}>{log.join("\n") || "아직 부른 것이 없습니다"}</pre>
    </>
  );
}
