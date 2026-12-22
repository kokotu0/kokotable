import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { checkFilters } from "./filters.mjs";

// 키트 폴더 없이 앱이 안내서의 기본 부품 12개로 렌더러를 만든다 — 빌드 단계도 키트 등록도 없다.
async function writeRenderer(src, dir, replace) {
  const guide = await readFile(join(src, "packages/renderers/core/README.md"), "utf8");
  const snippets = Array.from(guide.matchAll(/^```tsx\n([\s\S]*?)^```/gm), m => m[1]);
  assert(snippets[0].includes("satisfies RendererPrimitives"));
  await writeFile(join(dir, "primitives.tsx"), snippets[0]);
  // 교체는 공개 진입점만으로 한다 — 기본 구현을 감싸려면 같은 렌더러 객체에서 꺼낸다
  await writeFile(join(dir, "renderer.tsx"), `
import { defineRenderer, htmlRenderer, type RendererPrimitives } from "kokotable/renderers/core";
import * as primitives from "./primitives";
export const minimalRenderer = defineRenderer(htmlRenderer, { parts: { ...(primitives satisfies RendererPrimitives) } });
${replace ? `export const replacedRenderer = defineRenderer(minimalRenderer, {
  Boundary: ({ children }) => <div data-override="boundary">{children}</div>,
  parts: {
    ChevronDownIcon: ({ size, ...props }) => <svg {...props} width={size} data-override="icon" />,
    EmptyState: ({ message }) => <span data-override="empty">{message}</span>,
    TextFilterInput: ({ field }) => <input aria-label="이름 교체" value={String(field.value ?? "")}
      onChange={event => field.onChange(event.currentTarget.value)} />,
    ToolbarRow: ({ title }) => <header data-override="toolbar">{title}</header>,
    NativeCheckbox: ({ indeterminate, ...props }) => <input type="checkbox" data-override="checkbox" {...props} />,
  },
});` : ""}
`);
}

export async function minimalConsumer({ src, dir, vars, run, serve, browser, expect, replace }) {
  await writeRenderer(src, dir, replace);
  await writeFile(join(dir, "filters.tsx"), await readFile("tests/optional-renderers/filters.tsx"));
  await writeFile(join(dir, "app.tsx"), `
    import "./app.css";
    import { createRoot } from "react-dom/client";
    import { KokoProvider, KokoTable } from "kokotable/table";
    import { ${replace ? "replacedRenderer as renderer" : "minimalRenderer as renderer"} } from "./renderer";
    import Filters from "./filters";
    createRoot(document.getElementById("app")!).render(<KokoProvider renderer={renderer}>
      <Filters />
      ${replace ? '<section><KokoTable title="시험" options={{ key: "extra", columns: [{ type: "text", key: "name", header: "품명" }], rows: [{ name: "연필" }], select: true }} /></section>' : ""}
    </KokoProvider>);`);
  await run(dir, "./node_modules/.bin/tsc", ["--noEmit", "--strict", "--skipLibCheck", "--module", "esnext",
    "--moduleResolution", "bundler", "--target", "es2022", "--jsx", "react-jsx", "app.tsx"], vars);
  await run(dir, "./node_modules/.bin/vite", ["build"], vars);
  await serve(join(dir, "dist"), async base => {
    const page = await browser.newPage({ locale: "ko-KR" });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    page.setDefaultTimeout(5000);
    try {
      await page.goto(base);
      if (replace) {
        await expect(page.locator("section [data-override=toolbar]")).toContainText("시험");
        const box = page.locator("section tbody [data-override=checkbox]").first();
        await box.press("Space");
        await expect(box).toBeChecked();
        const field = page.locator("main").getByLabel("이름 교체");
        await field.fill("바다");
        await expect(page.locator("main tbody tr")).toHaveCount(1);
        await expect(page.locator("main [data-override=boundary] tbody")).toContainText("ORD-B");
        await field.fill("없는 고객");
        await expect(page.locator("main [data-override=empty]")).toBeVisible();
        await page.getByRole("navigation").getByRole("button", { name: "select", exact: true }).click();
        // 선택지가 열 개 이하면 선택 상자(SingleSelect)로 그린다 — 그 펼침 아이콘을 바꿨다
        const city = page.getByRole("combobox", { name: "도시" });
        await expect(city.locator("[data-override=icon]")).toHaveCount(1);
        await city.click();
        await page.getByRole("option", { name: "부산" }).click();
        await expect(page.locator("main tbody tr")).toHaveCount(1);
        await expect(page.locator("main tbody")).toContainText("ORD-C");
      } else await checkFilters(page, expect);
      assert.deepEqual(errors, []);
    } catch (error) {
      console.error(errors, (await page.locator("body").innerText()).slice(-600));
      throw error;
    } finally {
      await page.close();
    }
  });
}
