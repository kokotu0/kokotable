import type { TableSource } from "kokotable";
import { useKokoTable } from "kokotable/table";
import { useRenderer } from "kokotable/renderers/core";
import type { OrderRow } from "./data";
import type { orderColumns } from "./columns";

type Options = { selection?: boolean; rowNumbers?: boolean; grouping?: boolean; columnSet?: string };

export function useOrders(source: TableSource<OrderRow>, { columns, advancedColumns }: ReturnType<typeof orderColumns>, opts: Options = { rowNumbers: true, selection: true, grouping: true }) {
  const table = useKokoTable({
    ...source,
    key: "landing-orders",
    columns: opts.columnSet === "advanced" ? advancedColumns : columns,
    rowNumbers: opts.rowNumbers,
    select: opts.selection ? { multi: true } : undefined,
    detail: row => <OrderItems row={row} />,
    searchIn: ["order_no", "memo", "customer.name", "items.product.name", "status", "channel"],
    initial: { pageSize: 10 },
    features: {
      group: opts.grouping ?? true, // 열을 그룹핑 바에 올려 묶는다. 끄려면 false
      search: true, columnMenu: true, columnDrag: true,
      appliedFilters: true, columnVisibility: true,
    },
  });
  return table;
}

function OrderItems({ row }: { row: OrderRow }) {
  const { Badge = "span", TableRow = "tr", TableFooter = "tfoot" } = useRenderer().components;
  const won = (value: number) => value.toLocaleString("ko-KR") + "원";
  const line = "1px solid color-mix(in srgb, currentColor 14%, transparent)";
  const tint = "color-mix(in srgb, var(--primary, #4677db) 6%, transparent)";
  return (
    <section aria-label="주문 상세" style={{
      display: "flex", flexWrap: "wrap", width: "min(880px, 100cqi - 36px)", position: "sticky", left: 12, marginInlineStart: "max(0px, (100cqi - 920px) / 2)",
      border: line, borderRadius: 12, overflow: "hidden", background: "var(--koko-panel-paper, var(--background, Canvas))",
      textAlign: "left", fontSize: 13, fontVariantNumeric: "tabular-nums", whiteSpace: "normal", wordBreak: "keep-all",
    }}>
      <div style={{ flex: "1 1 440px", padding: "12px clamp(8px, 2cqi, 18px)" }}>
        <table style={{ width: "100%", borderSpacing: "5px 6px", borderCollapse: "separate", lineHeight: 1.6 }}>
          <thead><TableRow><th align="left">상품</th><th align="center">분류</th><th align="center">수량</th><th align="right">금액</th></TableRow></thead>
          <tbody>{row.items.map(({ idx, product, quantity, unit_price }) =>
            <TableRow key={idx}><td>{product.name}</td><td align="center">{product.category}</td>
              <td align="center">{quantity}개</td><td align="right">{won(quantity * unit_price)}</td></TableRow>)}</tbody>
          <TableFooter><tr style={{ borderTop: line, fontWeight: 700 }}>
            <td colSpan={2}>품목 {row.items.length}건</td><td align="center">합계</td><td align="right">{won(row.amount)}</td>
          </tr></TableFooter>
        </table>
      </div>
      <div style={{ flex: "1 1 160px", background: tint, display: "grid", gridTemplateColumns: "1fr auto", alignContent: "center", gap: 10, padding: "16px 22px" }}>
        고객<strong>{row.customer.name}</strong>주문일<strong>{row.ordered_at.slice(0, 10)}</strong>
        입금<span><Badge>{row.paid ? "입금 완료" : "미입금"}</Badge></span>
      </div>
    </section>
  );
}
