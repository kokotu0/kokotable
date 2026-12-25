import { createElement } from "react";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const NAMES: Record<string, (name: string) => string> = {
  python: (name) => `${name}.py`,
  node: (name) => `${name}.ts`,
  rust: (name) => `${name}.rs`,
  java: (name) => `${name === "tablequery" ? "TableQueryDefinitions" : name.replace(/(?:^|_)\w/g, (part) => part.at(-1)!.toUpperCase())}.java`,
};
// 쓰지 않는 서버의 폴더를 지운 구성에서도 남은 것은 본다
const servers = Object.keys(NAMES).filter((name) => existsSync(`servers/${name}/src`));
const fileOf = (server: string, folder: string, name: string) => `servers/${server}/examples/${folder}/${NAMES[server]!(name)}`;

/** 그 파일이 가져다 쓰는 저장소 안 파일. 라이브러리 자신(src/index)은 뺀다 */
const LOCAL_IMPORTS: Record<string, (code: string, folder: string) => string[]> = {
  python: (code, folder) => [...code.matchAll(/^from \.(\.*)([\w.]+) import/gm)]
    .map(([, up, name]) => path.join(folder, "../".repeat(up!.length), `${name!.replaceAll(".", "/")}.py`)),
  node: (code, folder) => [...code.matchAll(/from "(\.[^"]+)\.js"/g)].map(([, name]) => path.join(folder, `${name}.ts`)).filter((file) => !file.endsWith("src/index.ts")),
  rust: (code, folder) => [
    ...[...code.matchAll(/#\[path = "([^"]+)"\]/g)].map(([, name]) => path.join(folder, name!)),
    ...[...code.matchAll(/^use super::(\w+)/gm)].map(([, name]) => fileOf("rust", "demo_shop", name!)),
  ],
  java: (code) => [...code.matchAll(/^import (?:static )?(examples\.(?:[a-z_]+\.)*[A-Z]\w*)/gm)].map(([, name]) => `servers/java/${name!.replaceAll(".", "/")}.java`),
};

// siteMode 는 불러올 때 주소를 읽는다 — 시험마다 주소를 정하고 새로 불러온다
async function load(url: string) {
  history.replaceState(null, "", url);
  vi.resetModules();
  const [site, { ServerCodePanel }, { DemoSettings }] = await Promise.all([
    import("../../demo-site/src/siteMode"),
    import("../../demo-site/src/examples/_frame/serverCode"),
    import("../../demo-site/src/DemoSettings"),
  ]);
  return { site, ServerCodePanel, DemoSettings };
}

/** 화면에 보이는 코드 — 파일 이름 → 줄 번호를 뺀 글 */
function shownFiles(root: HTMLElement): Record<string, string> {
  return Object.fromEntries([...root.querySelectorAll(".code-block")].map((block) => {
    const lines = [...block.querySelectorAll(".token-line")].map((line) => {
      const copy = line.cloneNode(true) as HTMLElement;
      copy.querySelector(".ex-ln")?.remove();
      return copy.textContent!.replace("\n", ""); // 빈 줄은 줄바꿈 글자로 그린다
    });
    return [block.querySelector(".code-label")!.textContent!, `${lines.join("\n").trimEnd()}\n`];
  }));
}

afterEach(() => {
  history.replaceState(null, "", "/");
  vi.unstubAllEnvs();
  try { globalThis.localStorage?.clear?.(); } catch { /* 저장소가 없는 실행 환경 */ }
});

describe.each(servers)("%s 서버 코드", (server) => {
  const choices = ["sqlite", "postgres"].flatMap((db) => ["router", "route"].flatMap((connect) =>
    ["open", "scoped"].map((scope) => [db, connect, scope] as const)));

  it.each(choices)("%s · %s · %s 는 실제 파일을 그대로 보이거나, 고를 수 없는 까닭을 적는다", async (db, connect, scope) => {
    const { ServerCodePanel, DemoSettings } = await load(`/?backend=${server}&codeDb=${db}&codeConnect=${connect}&codeScope=${scope}`);
    const { container } = render(createElement(ServerCodePanel, { resource: "orders" }));
    const { container: settings } = render(createElement(DemoSettings));
    const radio = (name: string, value: string) => settings.querySelector<HTMLInputElement>(`input[name="demo-code-${name}"][value="${value}"]`)!;

    const hasRouter = existsSync(fileOf(server, "connect", "router"));
    const way = connect === "router" && !hasRouter ? "route" : connect;
    const hasScope = existsSync(fileOf(server, "connect", `${way}_scoped`));
    const connection = scope === "scoped" && hasScope ? `${way}_scoped` : way;
    const expected = [
      fileOf(server, "connect", connection), fileOf(server, "connect", db),
      fileOf(server, "demo_shop", "tablequery"), fileOf(server, "demo_shop", "models"),
    ];
    await waitFor(() => expect(container.textContent).not.toContain("불러오는 중"));
    const shown = shownFiles(container);
    expect(Object.keys(shown).slice(0, 4)).toEqual(expected);
    for (const [file, code] of Object.entries(shown)) {
      expect(code, file).toBe(readFileSync(file, "utf8"));
      // 보이는 것만 복사해도 돌아야 한다. 가져다 쓰는 파일이 빠지면 앱이 뜨지 않는다
      for (const used of LOCAL_IMPORTS[server]!(code, path.dirname(file))) expect(Object.keys(shown), `${file} → ${used}`).toContain(used);
    }

    for (const [name, value, there, reason] of [
      ["connect", "router", hasRouter, "준비된 라우터가 없어"], ["scope", "scoped", hasScope, "행을 나누는 옵션이 없습니다"],
    ] as const) {
      expect(radio(name, value).disabled, name).toBe(!there);
      const hint = radio(name, value).closest("fieldset")!.textContent!;
      expect(hint.includes(reason), name).toBe(!there);
      // 없는 것을 골라 둔 링크로 열면 탭에도 까닭이 있다
      const picked = (name === "connect" ? connect : scope) === value;
      expect(container.textContent!.includes(reason), name).toBe(picked && !there);
    }
    expect(radio("connect", way).checked).toBe(true);
    expect(radio("scope", connection.endsWith("_scoped") ? "scoped" : "open").checked).toBe(true);
  });
});

it("설정을 바꾸면 보이는 파일이 바뀌고, 고른 것이 공유 링크에 실려 되돌아온다", async () => {
  const { site, ServerCodePanel, DemoSettings } = await load("/");
  const { container } = render(createElement(ServerCodePanel, { resource: "customers" }));
  const { container: settings } = render(createElement(DemoSettings));
  await waitFor(() => expect(Object.keys(shownFiles(container))[0]).toBe("servers/python/examples/connect/router.py"));
  for (const [name, value] of [["db", "postgres"], ["connect", "route"], ["scope", "scoped"]]) {
    fireEvent.click(settings.querySelector(`input[name="demo-code-${name}"][value="${value}"]`)!);
  }
  await waitFor(() => expect(Object.keys(shownFiles(container)).slice(0, 2)).toEqual([
    "servers/python/examples/connect/route_scoped.py", "servers/python/examples/connect/postgres.py",
  ]));
  const link = new URL(site.demoShareUrl());
  expect(link.search).toBe("?codeDb=postgres&codeConnect=route&codeScope=scoped");
  const reopened = await load(link.href);
  expect(new URL(reopened.site.demoShareUrl()).search).toBe(link.search);
});

it.each(servers)("%s — 표에서 고치는 예제는 저장하는 파일을 보이거나, 아직 없다고 적는다", async (server) => {
  const { ServerCodePanel } = await load(`/?backend=${server}`);
  const { container } = render(createElement(ServerCodePanel, { resource: "orders", edits: true }));
  await waitFor(() => expect(container.textContent).not.toContain("불러오는 중"));
  const file = `servers/${server}/examples/edit_app.py`;
  expect(shownFiles(container)[file]).toBe(existsSync(file) ? readFileSync(file, "utf8") : undefined);
  expect(container.textContent!.includes("아직 Python 서버에만 있습니다")).toBe(!existsSync(file));
  const { container: reading } = render(createElement(ServerCodePanel, { resource: "orders" }));
  await waitFor(() => expect(reading.textContent).not.toContain("불러오는 중"));
  expect(Object.keys(shownFiles(reading))).not.toContain(file);
  expect(reading.textContent).not.toContain("저장하는 기능");
});

it("백엔드를 고를 수 없는 공개 사이트에서는 서버 언어를 따로 고른다", async () => {
  vi.stubEnv("VITE_DEMO_STATIC", "1");
  const { site, ServerCodePanel, DemoSettings } = await load("/");
  const { container } = render(createElement(ServerCodePanel, { resource: "orders" }));
  const { container: settings } = render(createElement(DemoSettings));
  fireEvent.click(settings.querySelector('input[name="demo-code-server"][value="java"]')!);
  await waitFor(() => expect(Object.keys(shownFiles(container))[0]).toBe("servers/java/examples/connect/Route.java"));
  expect(new URL(site.demoShareUrl()).search).toBe("?codeServer=java");
});
