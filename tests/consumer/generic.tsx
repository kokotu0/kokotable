import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import { defineColumns, useKokoTable } from "kokotable";
import { filterKinds, type FilterKindRegistry } from "kokotable/engine";
import { defineRenderer, htmlRenderer, HtmlTable, RendererProvider } from "kokotable/renderers/core";

type Order = { product: string };
const registered: "commonCode" extends keyof FilterKindRegistry ? true : false = false;
assert.equal(registered, false);
assert.equal(filterKinds.get("commonCode"), undefined);
// 앱이 등록하지 않은 열 종류는 열 정의에서도 막힌다
assert.throws(() => defineColumns<Order>([{ type: "commonCode", key: "product", header: "상품" } as never]), /commonCode/);
const columns = defineColumns<Order>([{ type: "text", key: "product", header: "상품" }]);
const data: Order[] = [{ product: "연필" }];
function Orders() {
  const { tanstack: table } = useKokoTable({ rows: data, columns });
  return <ul>{table.getRowModel().rows.map(row => <li key={row.id}>{row.original.product}</li>)}</ul>;
}
assert.equal(renderToStaticMarkup(<Orders />), "<ul><li>연필</li></ul>");

// @ts-expect-error 없는 부품 이름은 받지 않는다.
defineRenderer(htmlRenderer, { parts: { NoSuchPart: () => null } });
// @ts-expect-error 입력기에는 숫자가 아닌 문자열 값을 전달한다.
defineRenderer(htmlRenderer, { parts: { TextInput: (_: { value: number }) => null } });
const local = defineRenderer(htmlRenderer, {
  parts: {
    TextInput({ columnId, onValueChange, ...input }) {
      return <input {...input} data-filter={columnId} onChange={e => onValueChange(e.target.value)} />;
    },
  },
});
function DefaultOrders() {
  const table = useKokoTable({ key: "orders", rows: data, columns });
  return <RendererProvider styles={{ cell: { className: "order-cell" } }}>
    <HtmlTable table={table} renderer={local} />
  </RendererProvider>;
}
const html = renderToStaticMarkup(<DefaultOrders />);
assert.match(html, /order-cell/);
assert.match(html, /data-filter="product"/);
assert.match(html, /연필/);
