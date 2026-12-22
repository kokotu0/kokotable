import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { rendererGuides, ownData } from "../e2e/site-reading.e2e.mjs";
import { demoKits } from "../../scripts/renderers.mjs";
import { servers } from "../../demo-site/availability.mjs";

const { chromium } = createRequire(import.meta.url)("playwright");
const base = process.argv[2];
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ locale: "ko-KR", viewport: { width: 1920, height: 1080 } });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: base });
  await page.route("**/*", route => [base, process.env.VITE_DEMO_RUST_API].some(
    origin => route.request().url().startsWith(origin + "/")
  ) ? route.continue() : route.abort());
  await page.goto(base + "/?mode=client");
  const description = await page.locator('meta[name="description"]').getAttribute("content");
  const names = { mui: "MUI", shadcn: "shadcn", mantine: "Mantine", tailwind: "Tailwind", python: "Python", node: "Node", rust: "Rust", java: "Java" };
  for (const [key, label] of Object.entries(names)) {
    assert.equal(description.includes(label), [...demoKits, ...servers].includes(key), description);
  }
  await rendererGuides(page, base + "/");
  if (["full", "only-mantine"].includes(process.argv[3])) await ownData(page, base + "/");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
