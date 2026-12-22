import type { Header, Row } from "@tanstack/react-table";
import { defineColumns, type KokoTableInstance } from "kokotable";
import { useKokoTable } from "kokotable/table";
import { renderCellContent, useGlobalSearch, useHeaderCell, usePagination, useRow, useTableBody } from "kokotable/renderers/core";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "HTML로 직접 그린 표",
  try: "금액 헤더를 두 번 누르면 금액이 큰 주문부터 보입니다. '한 페이지에'를 '4행'으로 바꾸면 페이지 번호가 늘어납니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio",
    key: "pageSize",
    label: "한 페이지에",
    default: 8,
    remount: true,
    choices: [
      { value: 4, label: "4행" },
      { value: 8, label: "8행" },
      { value: 16, label: "16행" },
    ],
  },
];


const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200 },
  { type: "text", key: "customer.name", header: "고객" },
  { type: "text", key: "status", header: "상태" },
  { type: "number", key: "amount", header: "금액" },
  { type: "date", key: "ordered_at", header: "주문일" },
]);

// 모양은 이 파일의 것 — 훅은 class(koko-*)와 상태만 내고 색 · 여백은 모른다
const CELL = { padding: "6px 10px", borderBottom: "1px solid var(--line, #e2e8f0)" } as const;

// 머리 칸 하나 — useHeaderCell 이 표의 정렬 상태 · 누르기 처리 · 머리 글 · class(koko-header-cell)를 낸다
function HeaderCell({ header, table }: { header: Header<OrderRow, unknown>; table: KokoTableInstance<OrderRow> }) {
  const cell = useHeaderCell(header, { table, enableColumnMenu: false });
  const arrow = cell.sortDirection === "asc" ? " ▲" : cell.sortDirection === "desc" ? " ▼" : "";
  return (
    <th className={cell.className} style={{ ...CELL, textAlign: cell.align, whiteSpace: "nowrap" }}
      aria-sort={cell.sortDirection === "asc" ? "ascending" : cell.sortDirection === "desc" ? "descending" : undefined}>
      {cell.sortable ? (
        <button type="button" style={{ cursor: "pointer", font: "inherit", color: "inherit", background: "none", border: 0, padding: "6px 0" }}
          {...cell.sortHandlers}>{cell.content}{arrow}</button>
      ) : cell.content}
    </th>
  );
}

// 행 하나 — useRow 가 class(koko-row · 고르면 koko-selected)와 행 속성을 낸다. 칸 값은 열 정의(cell.format …)대로 그린다
function BodyRow({ row, table }: { row: Row<OrderRow>; table: KokoTableInstance<OrderRow> }) {
  const state = useRow(row, { table });
  return (
    <tr className={state.className} {...state.rowProps}>
      {row.getVisibleCells().map((cell) => (
        <td key={cell.id} className="koko-cell" style={{ ...CELL, textAlign: cell.column.id === "amount" ? "right" : undefined }}>
          {renderCellContent(cell)}
        </td>
      ))}
    </tr>
  );
}

export default function Orders({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    searchIn: ["order_no", "customer.name", "memo", "status", "channel", "items.product.name"],
    initial: { pageSize: opts.pageSize },
  });
  // renderers/core 훅은 모두 표를 받는다 — 본문(줄 · 상태), 쪽 막대, 위쪽 검색창
  const body = useTableBody({ table });
  const page = usePagination({ table });
  const search = useGlobalSearch({ table });

  return (
    <div className="koko-root" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 8 }}>
      <div style={{ display: "flex", gap: 6 }}>
        <input
          ref={search.inputRef} className={search.className} aria-label={search.label} placeholder={search.placeholder}
          value={search.value} onChange={(e) => search.setValue(e.target.value)} onBlur={search.onBlur} onKeyDown={search.onKeyDown}
          style={{ flex: 1, minWidth: 0, maxWidth: 280, padding: "6px 8px", border: "1px solid currentColor", borderRadius: 6, font: "inherit", color: "inherit", background: "transparent" }}
        />
        {/* 검색 단추 방식이면 걸지 않은 입력이 있을 때 굵게 — 누르면 칸이 비켜나며 글자를 넘기고 표가 건다 */}
        <button type="button" onClick={table.apply} style={{ fontWeight: table.unapplied ? 700 : 400 }}>검색</button>
      </div>
      <div style={{ overflowX: "auto" }}>
        <table className={body.classNames.table} style={{ width: "100%", borderCollapse: "collapse", whiteSpace: "nowrap", fontSize: 14 }}>
          <thead>
            <tr>
              {table.tanstack.getHeaderGroups()[0]!.headers.map((header) => (
                <HeaderCell key={header.id} header={header} table={table} />
              ))}
            </tr>
          </thead>
          <tbody>
            {body.status.view === "rows"
              ? Array.from({ length: body.itemCount }, (_, i) => {
                const item = body.getItem(i);
                return item.kind === "leaf" ? <BodyRow key={item.key} row={item.row} table={table} /> : null;
              })
              : (
                <tr>
                  <td colSpan={body.columnCount} style={CELL} className={body.status.view === "empty" ? body.classNames.emptyState : undefined}>
                    {body.status.view === "empty" ? body.resolved.emptyMessage : body.status.view === "error" ? "불러오지 못했습니다" : "불러오는 중…"}
                  </td>
                </tr>
              )}
          </tbody>
        </table>
      </div>
      <nav aria-label="주문 목록 페이지 이동" className={page.className} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 4 }}>
        <span style={{ marginRight: 8 }}>{page.totalText}</span>
        <button type="button" aria-label="이전 페이지" onClick={page.prev} disabled={!page.canPrev}>‹</button>
        {page.items.map((item, i) => item.type === "page" ? (
          <button key={`p${item.page}`} type="button" aria-current={item.selected ? "page" : undefined} disabled={item.disabled}
            onClick={() => page.setPage(item.page!)} style={{ fontWeight: item.selected ? 700 : 400 }}>
            {item.page}
          </button>
        ) : item.type.endsWith("ellipsis") ? <span key={`e${i}`}>…</span> : null)}
        <button type="button" aria-label="다음 페이지" onClick={page.next} disabled={!page.canNext}>›</button>
      </nav>
    </div>
  );
}
