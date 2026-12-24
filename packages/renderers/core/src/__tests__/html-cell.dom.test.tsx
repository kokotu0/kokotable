import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { buildColumns } from "../../../../core/src/columns/ColumnBuilder";
import { createColumnHelper } from "../../../../core/src/columns/helper";
import { tableOptions } from "../../../../core/src/definition/types";
import { useClientTable } from "../../../../core/src/definition/useDefinition";
import { useTableInstance } from "kokotable/engine";
import { HtmlTable, KokoHeadlessProvider } from "kokotable/renderers/core";

afterEach(cleanup);

it("앱이 지정한 칩을 감싼 HTML 링크는 허용한 경로에만 생긴다", () => {
  type Product = { name: string; url: string };
  const h = createColumnHelper<Product>();
  const definition = tableOptions<Product>({
    key: "product-links",
    columns: buildColumns<Product>([h.text({
      key: "name", header: "상품", cell: { chip: true, link: { to: ({ row }) => row.url } },
    })]),
    data: [{ name: "연필", url: "/products/1" }, { name: "공책", url: "https://example.com" }],
  });
  function Products() { return <HtmlTable table={useTableInstance(useClientTable(definition))} />; }
  render(
    <KokoHeadlessProvider cellRenderers={[{ id: "chip", render: ctx => <strong>{ctx.renderedValue}</strong> }]}>
      <Products />
    </KokoHeadlessProvider>,
  );
  const link = screen.getByRole("link", { name: "연필" });
  expect(link.getAttribute("href")).toBe("/products/1");
  expect(link.querySelector("strong")?.textContent).toBe("연필");
  expect(screen.getByText("공책").closest("a")).toBeNull();
});
