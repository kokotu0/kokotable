import { useEffect, useId, useMemo, useState } from "react";
import { PAGE_SIZE_ALL, defineColumns } from "kokotable";
import { TableContent, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, ProductRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "발주 품목 — 수량과 단가로 합계 계산하기",
  try: "첫 줄의 수량을 4로 바꾸고 Enter를 누르세요. 발주 합계가 36,000원에서 60,000원이 됩니다.",
  modes: ["client"],
  resource: "products",
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "readOnly", label: "읽기 전용", default: false },
];

type PurchaseLine = Pick<ProductRow, "idx" | "name"> & { quantity: number; unitPrice: number };
const lineAmount = (line: PurchaseLine) => line.quantity * line.unitPrice;

export default function PurchaseLines({ source, opts }: ExampleProps<ProductRow>) {
  // 클라이언트 모드만 — 앱이 받아 둔 상품 앞 두 개로 발주 줄을 만들고, 고친 값은 초안에 쌓는다
  const products = source.rows;
  const original = useMemo(() => products?.slice(0, 2).map(({ idx, name }, i) => ({
    idx, name, quantity: i === 0 ? 2 : 3, unitPrice: i === 0 ? 12000 : 4000,
  })), [products]);
  const [draft, setDraft] = useState<PurchaseLine[]>();
  const lines = draft ?? original;
  const [rejection, setRejection] = useState("");
  const readOnly = opts.readOnly;
  // 읽기 전용이면 수량 · 단가의 edit 를 끈다 — 편집은 열의 edit 가 켠다
  const columns = useMemo(() => defineColumns<PurchaseLine>([
    { type: "text", key: "name", header: "품목", size: 136 },
    { type: "number", key: "quantity", header: "수량", edit: !readOnly, size: 80 },
    { type: "number", key: "unitPrice", header: "단가(원)", edit: !readOnly, size: 106 },
    { type: "number", id: "amount", header: "줄 금액", value: lineAmount, cell: ({ row }) => `${lineAmount(row).toLocaleString("ko-KR")}원` },
  ]), [readOnly]);
  const table = useKokoTable({
    rows: lines,
    columns,
    initial: { pageSize: PAGE_SIZE_ALL },
    // 발주서 칸 — 줄 순서를 정렬로 바꾸거나 열 메뉴를 열 일이 없다(머리는 Tab 길에서도 빠진다)
    features: { sort: false, columnMenu: false },
    edit: {
      activate: "always",
      onCancel: () => setRejection(""),
      onCommit: async (value, row, columnId) => {
        setHint(undefined);
        const quantity = columnId === "quantity";
        const max = quantity ? 9999 : 999999999;
        if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > max) {
          const originalValue = quantity ? row.quantity : row.unitPrice;
          const message = `${row.name} · ${quantity ? "수량" : "단가"} 입력값 ‘${value ?? "빈칸"}’ 대신 이전 값 ${originalValue.toLocaleString("ko-KR")} 유지. 1~${max.toLocaleString("ko-KR")} 사이의 정수를 입력하세요.`;
          setRejection(message);
          throw new Error(message);
        }
        setRejection("");
        setDraft((prev) => (prev ?? original)!.map((line) => (line.idx === row.idx ? { ...line, [columnId]: value } : line)));
      },
    },
  });
  const descriptionId = useId();
  const [hint, setHint] = useState<{ input: HTMLInputElement; message: string; top: number; left: number }>();
  useEffect(() => {
    if (!hint || readOnly) return;
    const { input } = hint;
    input.setAttribute("aria-describedby", descriptionId);
    return () => input.removeAttribute("aria-describedby");
  }, [hint, descriptionId, readOnly]);

  if (!lines || !original) return <p role="status">품목을 불러오는 중입니다.</p>;
  const total = lines.reduce((sum, line) => sum + lineAmount(line), 0);
  return (
    <div
      style={{ position: "relative" }}
      onFocus={({ target, currentTarget }) => {
        // 마지막 거절은 표 아래에 남기고, 다른 칸을 다시 찾으면 그 칸의 거절 사유도 보여 준다.
        if (!(target instanceof HTMLInputElement)) return;
        const message = target.closest<HTMLTableCellElement>('td[aria-invalid="true"]')?.title;
        if (!message) return;
        const box = currentTarget.getBoundingClientRect();
        const input = target.getBoundingClientRect();
        setHint({ input: target, message, top: input.bottom - box.top + 4, left: input.left - box.left });
      }}
      onBlur={() => setHint(undefined)}
      onKeyDownCapture={event => { if (event.key === "Escape") setHint(undefined); }}
    >
      {/* 필터 · 쪽 막대 없이 본문만 — 발주서 칸 */}
      <TableContent table={table} density="compact" />
      {hint && !readOnly && hint.message !== rejection && (
        <div id={descriptionId} role="tooltip" style={{
          position: "absolute", top: hint.top, left: `clamp(0px, ${hint.left}px, 100% - 20rem)`,
          width: "min(20rem, 100%)", boxSizing: "border-box", zIndex: 3, pointerEvents: "none",
          background: "#292524", color: "white", borderRadius: 6, padding: 8, fontSize: 13, overflowWrap: "anywhere",
        }}>{hint.message}</div>
      )}
      {rejection && !readOnly && <p role="alert" id={hint?.message === rejection ? descriptionId : undefined}>{rejection}</p>}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
        <strong aria-live="polite">발주 합계 {total.toLocaleString("ko-KR")}원</strong>
        <button type="button" className="ex-btn" disabled={!draft} onClick={() => { setRejection(""); setDraft(undefined); }}>초안 버리기</button>
      </div>
    </div>
  );
}
