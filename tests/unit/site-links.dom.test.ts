import { expect, it } from "vitest";
import { DOC_MENU, DOC_NAV, navOf, EXAMPLE_PAGES, loadDocs, repoFileOf, sectionsOf } from "../../demo-site/src/docsData";
import { readRouteHash } from "../../demo-site/src/links";
import { docSlugOf } from "../../demo-site/src/docPaths";

const DOCS = await loadDocs();
const docOf = (slug: string): string | undefined => DOCS[slug];

it("목차는 읽는 순서의 열 묶음이고 항목 하나가 글 한 편이다", () => {
  const groups: [string, ...string[]][] = [
    ["처음 읽는 글", "README", "getting-started", "examples/own-data", "features", "install", "troubleshooting"],
    ["개념", "concepts", "column-definition", "guides/data-modes", "client-server-parity"],
    ["조회 방식", "guides/client-mode", "examples/basic", "guides/server-quickstart", "guides/server-mode",
      "guides/pagination-virtualization", "examples/virtualized"],
    ["찾기 · 필터 · 정렬", "guides/filters", "examples/filtering", "guides/filters-text", "guides/filters-number", "guides/filters-date",
      "guides/filters-list", "guides/filters-boolean", "guides/filters-structured", "guides/filters-cascade", "guides/filter-layout",
      "guides/search", "guides/sorting"],
    ["그룹 · 집계", "guides/grouping-pivot", "guides/grouping", "examples/grouping", "guides/aggregation"],
    ["피벗", "guides/pivot", "guides/pivot-analysis", "guides/pivot-panel", "guides/pivot-visuals", "guides/pivot-server", "guides/pivot-pages", "examples/pivot"],
    ["열 · 셀 · 행", "cell-definition", "guides/column-layout", "examples/pinning",
      "guides/computed-columns", "guides/formula-columns", "guides/rows"],
    ["편집 · 내보내기 · 상태", "guides/editing", "examples/editing", "guides/menus", "guides/export", "examples/export", "guides/presets-url", "guides/addons"],
    ["화면 · 키트 · 테마", "guides/screens", "guides/mui", "guides/shadcn", "guides/tailwind", "guides/mantine",
      "guides/table-screen", "guides/phone", "guides/shapes", "theming", "examples/styling", "customization", "guides/headless"],
    ["예제", "examples/minimal", "examples/advanced", "examples/seoul", "examples/music", "examples/sll"],
    ["백엔드", "backend-contract", "guides/backend-modules", "server/examples/minimal/README", "server/README", "guides/backend-python-api",
      "guides/backend-node", "guides/backend-node-api", "guides/backend-rust", "guides/backend-rust-api",
      "guides/backend-java", "guides/backend-java-api", "graphql", "server/docs/preset-api", "guides/conformance"],
    ["API 참조", "api", "source-map", "api-kokotable", "api-engine", "api-renderers-core",
      "api-table", "api-table-components", "api-table-props", "api-table-helpers", "api-table-virtual", "extension-design"],
  ];
  expect(DOC_MENU.map(({ group, slug }) => [group, slug])).toEqual(
    groups.flatMap(([group, ...slugs]) => slugs.map(slug => [group, slug])),
  );
  expect(DOC_MENU).toEqual(DOC_NAV);
  expect(DOC_MENU.filter(item => item.slug.includes("#"))).toEqual([]);
  expect(new Set(DOC_MENU.map(page => page.title)).size).toBe(DOC_MENU.length);
  // 목차 제목은 글 제목(H1)과 같다. API 참조와 키트 글은 진입점 · 키트 이름을 줄여 쓴다.
  for (const { slug, title, group } of DOC_MENU) {
    if (group === "API 참조" && slug !== "api" && slug !== "source-map" && slug !== "extension-design") continue;
    const h1 = docOf(slug)!.match(/^# (.+)$/m)![1].replace(/\s*\(`[^`]+`\)$/, "").replace(/\s*\((computed columns|conformance)\)$/, "");
    expect(title, slug).toBe(h1.replace(/ — .*$/, "").replace(/ \(`koko-table-server[^)]*\)$/, ""));
  }
  expect(DOC_NAV[0]).toMatchObject({ slug: "README", group: "처음 읽는 글", title: "개발 이유" });
  expect(navOf("api-engine")?.group).toBe("API 참조");
  expect(navOf("features", "기타")).toEqual(navOf("features"));
  expect(navOf("guides/grouping-pivot")?.group).toBe("그룹 · 집계");
  const steps = Array.from(docOf("getting-started")!.matchAll(/^\d+\. \*\*\[[^\]]+\]\(([^)]+)\)\*\*/gm), ([, href]) => href);
  expect(steps).toEqual(["guides/data-modes.md", "guides/filters.md", "guides/grouping-pivot.md", "column-definition.md", "guides/editing.md"]);
});

it("목록에 원문을 한 번씩 싣는다", () => {
  const slugs = DOC_NAV.map(page => page.slug);
  expect(slugs).toHaveLength(94);
  expect(slugs.sort()).toEqual(Object.keys(DOCS).sort());
  for (const slug of Object.keys(DOCS)) {
    expect(repoFileOf(slug)).toBe(`demo-site/docs/${slug}.md`);
    expect(docSlugOf(repoFileOf(slug))).toBe(slug);
  }
});

it("폴더가 다른 예제도 같은 순서의 탭과 예제 검색 분류를 쓴다", () => {
  const tabs = EXAMPLE_PAGES.map(page => page.slug);
  expect(tabs).toEqual([
    "examples/basic", "examples/own-data", "examples/seoul", "examples/music", "examples/sll",
    "examples/minimal", "examples/advanced", "examples/styling",
    "examples/filtering", "examples/editing", "examples/grouping", "examples/pivot", "examples/pinning",
    "examples/virtualized", "examples/export",
  ]);
  const sections = DOC_NAV.flatMap(({ slug, group, title }) => {
    const items = sectionsOf({ id: slug, group, title, searchText: docOf(slug)! });
    const category = tabs.includes(slug) ? "예제" : /^api(-|$)/.test(slug) ? "API" : "안내";
    expect(items[0], slug).toMatchObject({ id: slug, category });
    return items;
  });
  expect(new Set(sections.map(item => item.id)).size).toBe(sections.length);
  expect(sections.find(item => item.id === "api-kokotable#usekokotable")).toMatchObject({ category: "API" });
  expect(sections.find(item => item.id === "guides/grouping#example-grouping-switches")).toMatchObject({ category: "예제" });
});

it("메뉴의 단수 주소를 같은 방문 기록에서 정식 주소로 바꾸고 모드와 절을 보존한다", () => {
  const previous = { state: history.state, url: location.href };
  try {
    history.replaceState({ index: 1 }, "", "/?mode=client#/docs/guides/menu#example-menus-row-actions");
    const length = history.length;
    expect(readRouteHash()).toBe("#/docs/guides/menus#example-menus-row-actions");
    expect(location.search + location.hash).toBe("?mode=client#/docs/guides/menus#example-menus-row-actions");
    expect(history.state).toEqual({ index: 1 });
    expect(history.length).toBe(length);
    for (const slug of ["menus", "menu-items", "menu/other"]) {
      const hash = `#/docs/guides/${slug}`;
      history.replaceState(null, "", hash);
      expect(readRouteHash()).toBe(hash);
    }
    // 두 모드 견주기는 '클라이언트 · 서버 고르기'에 합쳤다 — 예제 앵커는 그대로 간다
    history.replaceState(null, "", "#/docs/examples/compare#example-compare-orders-30k");
    expect(readRouteHash()).toBe("#/docs/guides/data-modes#example-compare-orders-30k");
    // 식 열 글의 옛 주소(virtual-columns)는 새 주소로, 예제 앵커도 새 예제 이름으로 간다
    history.replaceState(null, "", "#/docs/guides/virtual-columns");
    expect(readRouteHash()).toBe("#/docs/guides/formula-columns");
    history.replaceState(null, "", "#/docs/guides/virtual-columns#example-virtual-columns-basic");
    expect(readRouteHash()).toBe("#/docs/guides/formula-columns#example-formula-columns-basic");
    history.replaceState(null, "", `#/docs/guides/virtual-columns#${encodeURIComponent("요청과-응답")}`);
    expect(readRouteHash()).toBe(`#/docs/guides/formula-columns#${encodeURIComponent("요청과-응답")}`);
  } finally {
    history.replaceState(previous.state, "", previous.url);
  }
});

it("네 화면에서 같은 순서와 코드로 주문 표를 만든다", () => {
  const blocks = ["mui", "shadcn", "tailwind", "mantine"].map(kit => {
    const slug = "guides/" + kit;
    const source = docOf(slug)!;
    const titles = [...source.matchAll(/^## (.+)$/gm)].map(match => match[1]);
    expect(titles).toEqual(["소개 및 설치", "기본 사용법", "컴포넌트", "스타일과 테마", "커스터마이징", "API Reference", "실습 예제"]);
    expect(source).toContain("<!-- example: quick/basic -->");
    const code = [...source.matchAll(/^```tsx check\n([\s\S]*?)^```/gm)].map(match => match[1]);
    expect(code).toHaveLength(3);
    // 키트마다 다른 것은 렌더러 이름뿐이다
    return code.map(block => block.replace(/^import \{ (KokoTableScreen|KokoTable) as OrdersView .*$/m, "")
      .replace(/\b(mui|shadcn|tailwind|mantine)Renderer\b/g, "kitRenderer")
      .replace(/kokotable\/renderers\/(mui|shadcn|tailwind|mantine)\b/g, "kokotable/renderers/kit"));
  });
  for (const block of blocks.slice(1)) expect(block).toEqual(blocks[0]);
});

it("굵은 글씨 표시가 글에 별표로 남지 않는다", () => {
  // 닫는 ** 의 앞이 문장부호이고 뒤가 글자(한국어 조사)면 마크다운이 굵게 닫지 않는다
  const left = Object.keys(DOCS).flatMap((slug) => {
    const text = docOf(slug)!.replace(/^\s*```[\s\S]*?^\s*```/gm, "").replace(/`[^`\n]*`/g, "`x");
    return Array.from(text.matchAll(/\*\*([^*\n]+)\*\*(.)/g))
      .filter(([, inside, after]) => /[\p{P}\p{S}]$/u.test(inside!) && /[\p{L}\p{N}]/u.test(after!))
      .map(([all]) => `${slug}: ${all}`);
  });
  expect(left).toEqual([]);
});
