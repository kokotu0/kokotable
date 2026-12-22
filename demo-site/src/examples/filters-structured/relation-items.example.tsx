import { defineColumns, load } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import { lookup } from "../_shared/lookup";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "관계 필터 — 조건에 맞는 품목이 하나라도 있는 주문",
  try: "‘처음 품목 조건: 이어폰 5개 초과’를 켜고 품목 필터를 여세요. 한 묶음에 상품명과 수량 조건이 함께 들어 있어, 이어폰을 5개 넘게 담은 주문만 나옵니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "headphones", label: "처음 품목 조건: 이어폰 5개 초과", default: false, remount: true, resetConditions: true },
];

// 나무 — "식품 전체" 또는 "식품 › 사과"를 펼쳐 고른다. 요청에는 경로마다 분류 = · 상품명 = 조건 묶음으로 실린다
const productTree = {
  key: "product", header: "분류 › 상품", type: "tree" as const, levels: ["product.category", "product.name"],
  options: load(async () => {
    const products = await lookup("/lookups/products");
    const categories = [...new Set(products.map((p) => p.category))].sort((a, b) => a.localeCompare(b, "ko"));
    return [
      ...categories.map((c) => ({ value: c, label: c })),
      ...[...products].sort((a, b) => a.name.localeCompare(b.name, "ko")).map((p) => ({ value: p.name, label: p.name, parent: p.category })),
    ];
  }),
};

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200 },
  {
    type: "relation",
    key: "items",                                   // 자식 배열 경로 = 서버 relationship 이름
    header: "품목",
    size: 260,
    // 조건을 걸 자식 필드 — 점 경로로 자식의 관계(product)까지 들어간다
    fields: [
      { key: "product.name", header: "상품명", type: "text" },
      { key: "product.category", header: "분류", type: "text" },
      productTree,
      { key: "quantity", header: "수량", type: "number" },
      { key: "unit_price", header: "단가", type: "number" },
    ],
    cell: ({ row }) => row.items.map((item) => `${item.product.name} ×${item.quantity}`).join(", "),
  },
  { type: "number", key: "amount", header: "금액" },
]);

// 이어폰을 6개 이상 담은 주문 — 한 묶음 안의 조건은 같은 품목에 함께 걸린다
const headphones = {
  groups: [{
    conditions: [
      { column: "product.name", operator: "contains", value: "이어폰" },
      { column: "quantity", operator: "greaterThan", value: 5 },
    ],
  }],
};

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    initial: { filters: opts.headphones ? { items: headphones } : {} },
  });
  return <KokoTable table={table} />;
}
