import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";
import { lookup } from "../_shared/lookup";

export const meta: ExampleMeta = {
  title: "선형 필터 — 이 상품을 몇 개 이상",
  try: "구성 필터에서 상품을 찾아 고르고 수량에 3을 넣으세요. 그 상품을 3개 이상 담은 주문만 나옵니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio",
    key: "operator",
    label: "처음 구성 연산자",
    default: "linearContains",
    remount: true,
    resetConditions: true,
    choices: [
      { value: "linearContains", label: "포함" },
      { value: "linearExists", label: "수량 무관" },
      { value: "linearExact", label: "정확히" },
    ],
  },
];

// 대상 칸 자동완성 — 상품 목록에서 이름으로 찾는다
async function searchProducts(keyword: string) {
  const products = await lookup("/lookups/products");
  return products.filter((p) => p.name.includes(keyword)).slice(0, 20).map((p) => ({ idx: p.idx, name: p.name, code: p.category }));
}

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200 },
  {
    type: "linear",
    key: "items",
    header: "구성(수량)",
    size: 260,
    // 두 모드 모두 기본값 idx는 품목 번호이므로 상품 번호를 담은 외래 키 product_idx를 지정한다
    config: { relation: "items", target_fk: "product_idx", quantity_field: "quantity" },
    // 화면 재료 — 요청에는 실리지 않는다
    editor: { label: "상품", searchFn: searchProducts },
    cell: ({ row }) => row.items.map((item) => `${item.product.name} ×${item.quantity}`).join(", "),
  },
  { type: "number", key: "amount", header: "금액" },
]);

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    initial: { operators: { items: opts.operator } },
  });
  return <KokoTable table={table} />;
}
