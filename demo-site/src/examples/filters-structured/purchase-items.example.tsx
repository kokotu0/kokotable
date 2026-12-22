import { useMemo, useState } from "react";
import { defineColumns, load } from "kokotable";
import { type FilterField, type RelationFilterValue } from "kokotable/engine";
import { KokoTable, MultiSelectFilterInput, useKokoTable } from "kokotable/table";
import { lookup } from "../_shared/lookup";
import type { ExampleProps, ExampleMeta, ExampleControl, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "구매 조회 — 고른 자재 중 하나라도 들어 있는 주문",
  try: "자재에서 ‘철제 책장’과 ‘프리미엄 커피 원두’를 고르세요. 둘 중 하나라도 담은 주문이 나옵니다.",
  modes: ["server", "client"],
  resource: "orders",
  features: ["presets"],
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "immediate", label: "자재 즉시 조회", default: true, disabledValue: false, disabled: (_, { searchMode }) => searchMode === "button" && "검색 버튼을 쓸 때는 검색을 눌러야 적용됩니다." },
];

const MAX_PRODUCTS = 20; // 서버가 받는 묶음 수(max_relation_groups 의 기본값)

function ProductPicker({ field }: { field: FilterField<RelationFilterValue> }) {
  const [tooMany, setTooMany] = useState(false);
  return (<>
    <MultiSelectFilterInput field={{
      ...field,
      render: undefined,
      value: field.value?.groups.flatMap(({ conditions }) => {
        const [item] = conditions;
        return conditions.length === 1 && item?.column === "product_idx" && item.operator === "equals" ? [String(item.value)] : [];
      }),
      onChange: ids => {
        const picked = Array.isArray(ids) ? ids : [];
        setTooMany(picked.length > MAX_PRODUCTS);
        if (picked.length > MAX_PRODUCTS) return;
        field.onChange(picked.length ? {
          groups: picked.map(id => ({
            conditions: [{ column: "product_idx", operator: "equals", value: Number(id) }],
          })),
        } : undefined);
      },
    }} />
    {tooMany && <p role="alert" style={{ margin: "4px 0 0", fontSize: 12 }}>상품은 {MAX_PRODUCTS}개까지 고를 수 있습니다.</p>}
  </>);
}

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const columns = useMemo(() => defineColumns<OrderRow>([
    { type: "text", key: "order_no", header: "주문번호", size: 200, filter: false },
    // 셀은 품목 배열이지만 고르는 값은 상품 ID다.
    {
      type: "relation",
      key: "items", header: "자재", size: 360,
      fields: [{ key: "product_idx", header: "상품 ID", type: "number" }],
      // 선택지 값은 품목이 아니라 상품 ID — 관계 열의 선택지는 셀 값(품목)이 아니라 고르는 값의 목록이다
      options: load(async () => (await lookup("/lookups/products")).map(p => ({ value: p.idx, label: p.name }))),
      filter: { operators: ["hasAny"], layout: "inline", apply: opts.searchMode === "auto" ? "instant" : undefined, debounceMs: opts.immediate ? 0 : undefined, render: (field) => <ProductPicker field={field} /> },
      cell: ({ row }) => row.items.map(item => `${item.product.name} ×${item.quantity}`).join(" · "),
    },
    { type: "number", key: "amount", header: "주문 금액", filter: false },
  ]), [opts.immediate, opts.searchMode]);
  const table = useKokoTable({
    ...source,
    columns,
  });
  return <KokoTable table={table} />;
}
