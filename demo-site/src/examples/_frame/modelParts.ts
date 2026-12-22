import type { DemoResource } from "../_shared/contract";

/** 표마다 응답 모양 · 테이블 모델 · TableQuery 변수 — 데모 백엔드 `models.py` · `tablequery.py` 의 이름 */
export const RESOURCE_PARTS: Record<DemoResource, { rows: string[]; table: string; query: string }> = {
  orders: { rows: ["OrderRow", "CustomerRef", "OrderItemRow", "ProductRef"], table: "Order", query: "orders" },
  customers: { rows: ["CustomerRow"], table: "Customer", query: "customers" },
  products: { rows: ["ProductRow"], table: "Product", query: "products" },
  order_items: { rows: ["OrderLineRow", "ProductRef"], table: "OrderItem", query: "order_items" },
};

/**
 * 파이썬 소스에서 맨 왼쪽에서 시작하는 선언(`class X` · `x = …`) 하나를, 바로 위 주석과 함께 잘라 낸다.
 * 다음 맨 왼쪽 줄(주석 · 빈 줄 · 닫는 괄호 말고)에서 끝난다.
 */
export function pythonBlock(source: string, name: string): string | null {
  const lines = source.split("\n");
  const head = new RegExp(`^(class ${name}\\b|${name}\\s*=)`);
  const at = lines.findIndex((l) => head.test(l));
  if (at < 0) return null;
  let from = at;
  while (from > 0 && lines[from - 1]?.startsWith("#")) from--;
  let to = at + 1;
  while (to < lines.length && (lines[to] === "" || /^[\s)\]}]/.test(lines[to]!))) to++;
  while (to > at + 1 && lines[to - 1] === "") to--;
  return lines.slice(from, to).join("\n");
}

