import { createElement } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { assert, expect, it, vi } from "vitest";
import { apiSlug, readSiteHash, searchTextOf } from "../../demo-site/src/availableDocs";
import { render as renderDoc } from "../../demo-site/src/Docs";
import { hasDoc, loadDocs } from "../../demo-site/src/docsData";
import ExampleMount from "../../demo-site/src/examples/_frame/ExampleBlock";
import { docHref } from "../../demo-site/src/links";
import { demoKits } from "../../scripts/renderers.mjs";

// Mantine 화면과 Rust 서버만 설치한 사이트 — 서버 주소는 기본 포트가 아닌 것을 쓴다. 나머지 기본값은 siteMode 가 스스로 정한다
const API = "http://127.0.0.1:9876";
vi.hoisted(() => {
  for (const server of ["", "NODE_", "JAVA_"]) vi.stubEnv(`VITE_DEMO_${server}API`, "");
  vi.stubEnv("VITE_DEMO_RUST_API", "http://127.0.0.1:9876");
});
vi.mock("../../demo-site/src/values.json", async (original) => ({
  default: { ...(await original<{ default: object }>()).default, renderer: "mantine" },
}));
// 스토리 목록은 사이트를 빌드할 때 생긴다
vi.mock("../../demo-site/src/storyLinks", () => ({ storyMatch: () => undefined, storyInTitle: () => undefined }));
vi.mock("../../demo-site/src/siteMode", async (original) => ({
  ...await original<typeof import("../../demo-site/src/siteMode")>(),
  installed: ["mantine"], configuredBackends: ["rust"],
}));

const DOCS = await loadDocs();

it("없는 키트와 서버의 옛 주소는 설치한 것의 글로 간다", () => {
  const previous = { state: history.state, url: location.href };
  try {
    for (const [from, to] of [
      ["api-mui-components#kokotable", "api-table-components#kokotable"],
      ["guides/shadcn#23-old", "guides/mantine#" + encodeURIComponent("기본-사용법")],
      ["guides/mui#" + encodeURIComponent("스타일과-테마"), "guides/mantine#" + encodeURIComponent("스타일과-테마")],
      ["server/README#old", "guides/backend-rust"],
      ["guides/backend-node", "guides/backend-rust"],
    ]) {
      history.replaceState(null, "", "#/docs/" + from);
      expect(readSiteHash()).toBe("#/docs/" + to);
      expect(location.hash).toBe("#/docs/" + to);
      assert(hasDoc(to!.split("#")[0]!), to);
    }
  } finally {
    history.replaceState(previous.state, "", previous.url);
  }
});

it("그린 글의 링크는 있는 글로 가고, 예전 주소의 절도 그대로 있다", () => {
  const html = Object.fromEntries(Object.entries(DOCS).map(([slug, text]) => [slug, renderDoc(text, slug).html]));
  const broken = Object.entries(html).flatMap(([slug, page]) => Array.from(page.matchAll(/ href="([^"]+)"/g), ([, href]) => href!)
    .filter((href) => href.startsWith("#/docs/") ? !hasDoc(href.slice("#/docs/".length).split("#")[0]!) : /\/blob\/master\/demo-site\/docs\/.*\.md/.test(href))
    .map((href) => `${slug}: ${href}`));
  expect(broken).toEqual([]);
  for (const [slug, id] of [
    [`${apiSlug}-components`, "kokotable"], ["guides/mantine", "기본-사용법"], ["guides/mantine", "스타일과-테마"],
    ["guides/pagination-virtualization", "가상화--virtualkokotable"], ["guides/server-quickstart", "백엔드--rust"],
  ]) expect(html[slug!], slug).toContain(` id="${id}"`);
  expect(html["guides/pivot-server"]).toContain(`<a href="${docHref("guides/server-quickstart", "백엔드--rust")}">서버에 연결하기 › 백엔드</a>`);
  expect(Object.keys(DOCS).filter((slug) => /^guides\/(mui|shadcn|tailwind|backend-(node|java|python))$|^server\//.test(slug))).toEqual([]);
  expect(DOCS.api).toContain(`(${apiSlug}-components.md`);
  expect(DOCS.api).not.toContain("api-mui");
});

it("설치 글과 서버 글은 설치한 것의 패키지와 주소만 적는다", () => {
  expect(DOCS["getting-started"]).toContain("npm i @mantine/core@9 @mantine/hooks@9");
  expect(DOCS["getting-started"]).toContain("@tanstack/react-table");
  expect(DOCS.install).toContain("@mantine/core");
  for (const slug of ["getting-started", "install"]) expect(DOCS[slug], slug).not.toMatch(/@mui\/material|class-variance-authority|muiRenderer/);
  expect(DOCS["guides/server-quickstart"]).toContain(`"${API}/orders/query"`);
  expect(DOCS["guides/server-quickstart"]).toContain("## 백엔드 — Rust");
  expect(DOCS["guides/pivot-server"]).toContain(`"${API}/orders/pivot"`);
  expect(DOCS["guides/pivot-server"]).toContain("(server-quickstart.md#백엔드--rust)");
  expect(searchTextOf("MUI · Mantine · Python · Rust")).toBe(" · Mantine ·  · Rust");
});

// 저장소에 Mantine 키트를 두지 않은 구성(optional-renderers/matrix.mjs)에서는 그릴 수 없다
it.skipIf(!demoKits.includes("mantine")).each([["basic", "/orders/query"], ["pivot", "/orders/pivot"]])("%s 예제에서 복사한 코드는 설치한 키트와 서버를 쓴다", async (name, endpoint) => {
  const writeText = vi.fn(async (_text: string) => {});
  vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
  vi.stubGlobal("navigator", Object.assign(Object.create(navigator), { clipboard: { writeText } }));
  try {
    render(createElement(ExampleMount, { name: "quick/" + name }));
    fireEvent.click(await screen.findByRole("button", { name: "코드 보기" }, { timeout: 20_000 }));
    fireEvent.click(await screen.findByRole("button", { name: "파일 전체 복사" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledOnce());
  } finally {
    vi.unstubAllGlobals();
  }
  const code = writeText.mock.calls[0]![0];
  expect(code).toContain('from "kokotable/renderers/mantine"');
  expect(code).toContain(`"${API}"`);
  expect(code).toContain(endpoint);
  if (name === "pivot") expect(code).toContain("usePivot(");
  expect(code).not.toMatch(/renderers\/(mui|shadcn|tailwind)|\/orders\/all|\.\.\/_shared\//);
}, 30_000);
