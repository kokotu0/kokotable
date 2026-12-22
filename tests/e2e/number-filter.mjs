// 입력 이벤트는 비활성 입력칸에도 강제로 보낼 수 있으므로 실제 마우스와 키보드로 확인한다.
import { createRequire } from "node:module";
import { build } from "esbuild";
import { availableKits } from "../../scripts/renderers.mjs";
const { chromium, expect } = createRequire(import.meta.url)("playwright/test");

const source = `
  import { createRoot } from "react-dom/client";
  import { ValueInput as html } from "./packages/renderers/core/src/html/ValueInput";
  ${availableKits.map(k => `import { FilterInput as ${k} } from "kokotable/renderers/${k}";`).join("\n")}
  const kits = {html, ${availableKits.join(",")}};
  const operators = ["equals", "betweenInclusive", "greaterThanOrEqualTo", "inArray"];
  window.changes = {};
  createRoot(document.querySelector("main")).render(
    Object.entries(kits).map(([kit, Input]) => operators.map(operator => [true, false].map(disabled => {
      const id = [kit, operator, disabled].join("-");
      const changes = window.changes[id] = [];
      return <div id={id} key={id}><Input field={{
        id, header: "금액", variant: "number", operator, operatorOptions: operators, disabled,
        value: operator === "inArray" ? [10] : undefined,
        onChange: v => changes.push(v), onOperatorChange: v => changes.push(v),
        apply: () => changes.push("apply")
      }} /></div>
    })))
  );
`;
const result = await build({
  stdin: { contents: source, loader: "tsx", resolveDir: process.cwd() },
  bundle: true, write: false, jsx: "automatic", tsconfig: "tsconfig.json",
  define: { "process.env.NODE_ENV": '"production"' },
});
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.on("pageerror", e => { console.error(e); process.exitCode = 1; });
  await page.setContent("<main></main>");
  await page.addScriptTag({ content: result.outputFiles[0].text });
  for (const kit of ["html", ...availableKits]) {
    for (const [operator, expected] of Object.entries({
      equals: 42, betweenInclusive: [42, 42], greaterThanOrEqualTo: 42, inArray: [10, 42],
    })) {
      for (const disabled of [true, false]) {
        const id = [kit, operator, disabled].join("-");
        const scope = page.locator("#" + id);
        const inputs = scope.locator("input");
        await expect(inputs).toHaveCount(operator === "betweenInclusive" ? 2 : 1);
        for (const input of await inputs.all()) {
          await input.scrollIntoViewIfNeeded();
          const { x, y, width, height } = await input.boundingBox();
          await page.mouse.click(x + width / 2, y + height / 2);
          await page.keyboard.type("42");
          await page.keyboard.press("Tab");
          await page.evaluate(() => document.activeElement.blur());
          if (disabled) {
            await expect(input).toBeDisabled();
            await expect(input).toHaveValue("");
          }
        }
        const changes = await page.evaluate(id => window.changes[id], id);
        if (disabled) {
          expect(changes).toEqual([]);
          await expect(scope.locator("button:enabled")).toHaveCount(0);
        } else {
          expect(changes.at(-1)).toEqual(expected);
        }
      }
    }
    console.log(kit, "숫자·범위·이상·목록 활성 및 비활성 통과");
  }
} finally {
  await browser.close();
}
