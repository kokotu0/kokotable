import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import { KitRenderer } from "./kits";
import type { DemoSettings } from "./siteMode";
import "./examples/_frame/appearance.css";

const ORDERS = [
  { idx: 1, order_no: "A-001", status: "완료", amount: 1500 },
  { idx: 2, order_no: "A-002", status: "진행", amount: 800 },
  { idx: 3, order_no: "A-003", status: "취소", amount: 2300 },
  { idx: 4, order_no: "A-004", status: "완료", amount: 4200 },
  { idx: 5, order_no: "A-005", status: "진행", amount: 950 },
];

const columns = defineColumns<(typeof ORDERS)[number]>([
  { type: "text", key: "order_no", header: "주문", size: 80 },
  { type: "text", key: "status", header: "상태", size: 74 },
  { type: "number", key: "amount", header: "금액", size: 80 },
]);

export default function DemoPreview({ renderer, density, spacing, striped, lines }: Pick<DemoSettings, "renderer" | "density" | "spacing" | "striped" | "lines">) {
  // 미리보기는 표 모양만 — 필터 칸 · 쪽 막대는 끈다
  const table = useKokoTable({ rows: ORDERS, columns, features: { filters: false, page: false } });
  return (
    <KitRenderer renderer={renderer}><div inert className="demo-preview koko-demo shop-shadcn" data-renderer={renderer} data-spacing={spacing} data-striped={striped} data-lines={lines}>
      <KokoTable table={table} density={density} />
    </div></KitRenderer>
  );
}
