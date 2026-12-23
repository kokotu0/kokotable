// 문서의 복사 단추로 받은 파일을 수정 없이 별도 앱에서 실행한다.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { build, preview } from "vite";
import tailwindcss from "@tailwindcss/vite";
import koko from "../../package.json" with { type: "json" };
import { demoKits, hasRegistry, kitPeers } from "../../scripts/renderers.mjs";

const { expect } = createRequire(import.meta.url)("playwright/test");
const button = (root, name) => root.getByRole("button", { name, exact: true });

export async function copyBoth(page, example) {
  await button(example, "코드 보기").press("Enter");
  const panel = example.locator(".ld-example-code");
  const code = panel.locator("pre code");
  const copy = button(panel, "파일 전체 복사");
  const sources = [];
  for (const view of ["사용 부분", "전체 파일"]) {
    await button(panel, view).press("Enter");
    await expect(button(panel, view)).toHaveAttribute("aria-pressed", "true");
    await expect(code.locator(".token.keyword").first()).toBeVisible();
    await page.evaluate(() => navigator.clipboard.writeText(""));
    await copy.press("Space");
    await expect(panel.getByRole("status")).toHaveText("복사했습니다.");
    const file = await page.evaluate(() => navigator.clipboard.readText());
    const shown = await code.textContent();
    if (view === "사용 부분") assert(file.includes(shown) && file.length > shown.length);
    else assert.equal(file, shown);
    sources.push(file);
  }
  assert.equal(sources[0], sources[1]);
  await button(panel, "사용 부분").press("Enter");
  await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new DOMException("거부", "NotAllowedError")); });
  try {
    await copy.press("Enter");
    await expect(panel.getByRole("status")).toContainText("복사가 차단됐습니다.");
    await expect(button(panel, "전체 파일")).toHaveAttribute("aria-pressed", "true");
    assert.equal(await code.textContent(), sources[0]);
    await expect(panel.locator("pre")).toHaveAttribute("tabindex", "0");
  } finally {
    await page.evaluate(() => { delete navigator.clipboard.writeText; });
  }
  await button(example, "예제 실행").press("Enter");
  return sources;
}

/** 첫 예시의 코드 보기 — 네 파일 탭을 키보드로 차례로 열고, 파일마다 복사 단추가 보이는 그 파일만 그대로 가져가는지 본다 */
export const LANDING_FILES = [["테이블", "table.tsx"], ["컬럼 정의", "columns.tsx"], ["데이터", "data.ts"], ["렌더링", "App.tsx"]];
export async function copyFiles(page, example) {
  await button(example, "코드 보기").press("Enter");
  const tabs = example.getByRole("tablist", { name: "코드 파일" }).getByRole("tab");
  await expect(tabs).toHaveText(LANDING_FILES.map(([label]) => label));
  await expect(tabs.first()).toHaveAttribute("aria-selected", "true");
  const copied = {};
  for (const [index, [, file]] of LANDING_FILES.entries()) {
    await tabs.nth(Math.max(index - 1, 0)).focus();
    if (index) await page.keyboard.press("ArrowRight");
    await expect(tabs.nth(index)).toHaveAttribute("aria-selected", "true");
    await expect(tabs.nth(index)).toBeFocused();
    const block = example.locator(".ex-app-files [role=tabpanel]:not([hidden]) .code-block");
    await expect(block.locator(".code-label")).toHaveText(file);
    await expect(block.locator(".token.keyword").first()).toBeVisible();
    await page.evaluate(() => navigator.clipboard.writeText(""));
    await button(block, "코드 복사").press("Enter");
    await expect(block.getByRole("status")).toHaveText("코드를 복사했습니다.");
    const text = await page.evaluate(() => navigator.clipboard.readText());
    // 보이는 원문 — 줄 번호는 빼고 줄마다
    const shown = await block.locator("pre").evaluate((pre) => [...pre.querySelectorAll(".token-line")]
      .map((line) => [...line.childNodes].filter((n) => !n.classList?.contains("ex-ln")).map((n) => n.textContent).join("").replace(/\n$/, ""))
      .join("\n"));
    assert.equal(text, shown, file);
    copied[file] = text;
  }
  return copied;
}

async function install(root, archive) {
  const dependencies = { kokotable: "file:" + resolve(archive) };
  for (const name of [
    "react", "react-dom", "@tanstack/react-table", "@tanstack/react-virtual",
    ...demoKits.flatMap(kit => kitPeers[kit]),
    "clsx", "radix-ui", "cmdk", "tailwind-merge", "tailwindcss",
  ]) {
    dependencies[name] = JSON.parse(await readFile(`node_modules/${name}/package.json`, "utf8")).version;
  }
  await writeFile(join(root, "package.json"), JSON.stringify({ private: true, type: "module", dependencies }));
  await promisify(execFile)("npm", ["install", "--no-audit", "--no-fund"], { cwd: root });
  const installed = JSON.parse(await readFile(join(root, "package-lock.json"), "utf8"));
  assert(!Object.keys(installed.packages).some((key) => key.endsWith("node_modules/@hq/library-docs")));
  if (!demoKits.includes("shadcn") || !hasRegistry) return;
  const { stageRegistry } = await import("../../scripts/registry-stage.mjs");
  await stageRegistry(root);
  for (const [src, dst] of [
    ["demo-site/src/shadcn/components/ui", "components/ui"],
    ["demo-site/src/shadcn/lib", "lib"],
  ]) await cp(src, join(root, dst), { recursive: true });
}

// 홈의 App.tsx는 React 앱에 표시한 의존성만 설치한다. 로컬 배포본으로 같은 버전을 검증한다.
async function installLanding(root, command) {
  const [npm, install, pkg, ...peers] = command.split(/\s+/);
  assert.deepEqual([npm, install, pkg], ["npm", "i", `kokotable@${koko.version}`]);
  assert(peers.every(peer => /^@?[\w/-]+(@\d+)?$/.test(peer)));
  await writeFile(join(root, "package.json"), JSON.stringify({ private: true, type: "module" }));
  await promisify(execFile)("npm", ["install", "--no-audit", "--no-fund", "react@19.2", "react-dom@19.2",
    resolve(process.env.KOKO_COPY_PACKAGE), ...peers], { cwd: root });
}

export async function runCopied(browser, files, marker, guides = {}, installCommand) {
  const root = await mkdtemp(join(tmpdir(), "koko-copy-"));
  const errors = [];
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, locale: "ko-KR" });
  page.on("pageerror", (error) => errors.push(error.message));
  let app;
  try {
    if (installCommand) await installLanding(root, installCommand);
    else await install(root, process.env.KOKO_COPY_PACKAGE);
    const names = [];
    for (const [kit, components] of Object.entries(guides)) {
      await mkdir(join(root, kit));
      for (const [name, source] of Object.entries(components)) {
        await writeFile(join(root, kit, name + ".tsx"), source);
      }
      await writeFile(join(root, kit + ".tsx"), `export { CustomOrders as default } from "./${kit}/CustomOrders";`);
      names.push(kit);
    }
    for (const [name, copies] of Object.entries(files)) {
      for (const [index, source] of copies.entries()) {
        const component = name + index;
        names.push(component);
        await writeFile(join(root, component + ".tsx"), source);
      }
    }
    await writeFile(join(root, "index.html"), '<meta charset="UTF-8"><div id="root"></div><script type="module" src="/main.tsx"></script>');
    await writeFile(join(root, "app.css"), '@import "tailwindcss";\n@import "kokotable/theme.css";');
    const mantine = !installCommand && demoKits.includes("mantine");
    const needsTailwind = !installCommand || installCommand.includes("tailwindcss@");
    await writeFile(join(root, "main.tsx"), `
${mantine ? 'import "@mantine/core/styles.layer.css"; import { MantineProvider } from "@mantine/core";' : ""}
${needsTailwind ? 'import "./app.css";' : ""}
import { createRoot } from "react-dom/client";
${names.map((name) => `import ${name.startsWith("Orders") ? "{ OrdersPage as " + name + " }" : name} from "./${name}";`).join("\n")}
const Page = { ${names.join(", ")} }[location.search.slice(1)];
createRoot(document.getElementById("root")).render(${mantine ? "<MantineProvider><Page /></MantineProvider>" : "<Page />"});
`);
    const config = { root, plugins: [tailwindcss()], configFile: false, resolve: { alias: { "@": root } }, esbuild: { jsx: "automatic" }, logLevel: "error" };
    await build(config);
    app = await preview({ ...config, preview: { host: "127.0.0.1", port: 0, open: false } });
    const base = `http://127.0.0.1:${app.httpServer.address().port}/`;
    for (const name of names) {
      await page.goto(base + "?" + name);
      if (name in guides) {
        const input = page.locator('input[data-column="number"]');
        const rows = page.getByRole("cell", { name: /^ORD-/ });
        await expect(rows).toHaveCount(2);
        await input.fill("002");
        await expect(rows).toHaveText(["ORD-002"]);
        const row = page.getByRole("row").filter({ hasText: "ORD-002" });
        await row.getByRole("checkbox").click();
        await expect.poll(() => row.evaluate(el => el.style.backgroundColor)).not.toBe("");
      } else if (/^(music|seoul)(Sample|Mui)?\d+$/.test(name)) {
        await expect(page.locator("tbody tr")).toHaveCount(50, { timeout: 15000 });
        if (name.startsWith("music")) {
          await page.locator("[data-relation-filter] input:visible").first().press("Enter");
          await page.getByRole("button", { name: "조건 묶음 추가" }).click();
          const value = page.getByTestId("relation-filter-editor").getByLabel("조건 값");
          await value.fill("14");
          await value.press("Enter");
          await expect(page.locator("[data-total]")).toHaveAttribute("data-total", name.includes("Sample") ? "12" : "120");
        }
        const filter = page.locator(name.startsWith("seoul") ? '[data-filter-field="dong"] input:visible' : '[data-filter-field="artist"] input:visible').first();
        await filter.fill("결과없음");
        await filter.press("Enter");
        await expect(page.locator('[data-total="0"]')).toBeVisible();
      } else if (name.startsWith("Landing")) {
        await expect(page.getByRole("cell", { name: /^ORD-/ })).toHaveCount(10, { timeout: 15000 });
      } else if (name.startsWith("Orders")) {
        await expect(page.getByRole("cell", { name: /^ORD-/ })).toHaveCount(20, { timeout: 15000 });
      } else {
        await expect(page.getByRole("cell", { name: marker, exact: true })).toBeVisible();
        await expect(page.getByRole("columnheader").filter({ hasText: "결제액" })).toBeVisible();
        await expect(page.getByRole("cell", { name: /^2,?300$/ })).toBeVisible();
      }
      assert.deepEqual(errors, []);
      console.log("복사 파일 실행 통과", page.url());
    }
  } finally {
    await page.close();
    await app?.close();
    await rm(root, { recursive: true, force: true });
  }
}
