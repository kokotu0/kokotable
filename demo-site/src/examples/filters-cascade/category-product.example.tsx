import { useMemo } from "react";
import { defineColumns, cascade, load } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import { lookup } from "../_shared/lookup";
import type { ExampleProps, ExampleMeta, ExampleControl, ProductRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "분류 → 상품 — 고른 분류의 상품만 고르기",
  try: "분류에서 ‘가구’를 고른 뒤 상품 목록을 여세요. 가구에 속한 상품만 나옵니다.",
  modes: ["server", "client"],
  resource: "products",
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "categoryImmediate", label: "분류 즉시 조회", default: false, disabledValue: false, disabled: (_, { searchMode }) => searchMode === "button" && "검색 버튼을 쓸 때는 검색을 눌러야 적용됩니다." },
  { kind: "switch", key: "productImmediate", label: "상품 즉시 조회", default: false, disabledValue: false, disabled: (_, { searchMode }) => searchMode === "button" && "검색 버튼을 쓸 때는 검색을 눌러야 적용됩니다." },
];

export default function Example({ source, opts }: ExampleProps<ProductRow>) {
  const columns = useMemo(() => defineColumns<ProductRow>([
    {
      type: "text",
      key: "category",
      header: "분류",
      options: load(async () => (await lookup("/lookups/categories")).map((c) => ({ value: c, label: c }))),
      filter: { variant: "multiSelect", apply: opts.searchMode === "auto" ? "instant" : undefined, debounceMs: opts.categoryImmediate ? 0 : undefined },
    },
    {
      type: "text",
      key: "name",
      header: "상품",
      options: cascade({
        dependsOn: "category",
        items: load(async () => (await lookup("/lookups/products")).map((p) => ({ value: p.name, label: p.name, parent: p.category }))),
      }),
      filter: { variant: "multiSelect", apply: opts.searchMode === "auto" ? "instant" : undefined, debounceMs: opts.productImmediate ? 0 : undefined },
    },
    { type: "number", key: "price", header: "가격" },
  ]), [opts.categoryImmediate, opts.productImmediate, opts.searchMode]);
  const table = useKokoTable({
    ...source,
    columns,
  });
  return <KokoTable table={table} />;
}
