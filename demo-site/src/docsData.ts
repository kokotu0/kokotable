import { docSlugOf, repoPathOfDocAsset } from "./docPaths";
import { repoFileOf as sourceFileOf } from "./docPaths";
import { apiName, apiSlug, availableMarkdown, availableSlug, searchTextOf, sourceSlug } from "./availableDocs";

import { Marked } from "marked";
import type { DocPage, DocSearchItem } from "@hq/library-docs";
import { exampleMarker } from "./exampleMarker";

export const repoFileOf = (slug: string) => sourceFileOf(sourceSlug(slug));

const files = import.meta.glob<string>("../docs/**/*.md", { query: "?raw", import: "default" });
/**
 * 글 주소 → 그 글을 받는 함수. 글은 열 때 하나씩 받는다 — 모두 합치면 첫 화면이 받는 스크립트의 절반이라,
 * 휴대폰에서 첫 글이 뜨기까지 오래 걸린다. 주소 목록은 글을 받지 않아도 안다.
 */
const loaders = new Map(Object.entries(files).flatMap(([path, load]): Array<[string, () => Promise<string>]> => {
  const slug = docSlugOf(repoPathOfDocAsset(path))!;
  const target = availableSlug(slug);
  return sourceSlug(target) === slug ? [[target, async () => availableMarkdown(slug, await load())]] : [];
}));
/** 받은 글에는 `status` · `value` 를 적는다 — React 의 `use` 가 이것을 보고 기다리지 않고 바로 읽는다 */
type DocText = Promise<string> & { status?: string; value?: string };
const texts = new Map<string, DocText>();
const failed = new Set<string>();

/** 그런 글이 있는가 — 글을 받지 않고 답한다 */
export const hasDoc = (slug: string) => loaders.has(slug);

/** 이미 받은 글인가 — 기다리지 않고 바로 그릴 수 있다 */
export const isLoaded = (slug: string) => texts.get(slug)?.status === "fulfilled";

/** 글 하나. 없는 글이면 `undefined`. 같은 글은 한 번만 받는다 — 받지 못한 글은 `forgetFailedDocs` 뒤에 다시 받는다 */
export function loadDoc(slug: string): Promise<string> | undefined {
  const load = loaders.get(slug);
  if (!load) return undefined;
  const known = texts.get(slug);
  if (known) return known;
  const text: DocText = load();
  text.then(
    (value) => { Object.assign(text, { status: "fulfilled", value }); },
    () => failed.add(slug),
  );
  texts.set(slug, text);
  return text;
}

/** 받지 못한 글을 잊는다. 그리는 도중에 잊으면 React 가 다시 그릴 때마다 같은 요청이 되풀이되므로, 사용자가 움직일 때 부른다 */
export function forgetFailedDocs() {
  for (const slug of failed) texts.delete(slug);
  failed.clear();
}

/** 모든 글 — 문서 찾기를 처음 열 때 받는다 */
export async function loadDocs(): Promise<Record<string, string>> {
  forgetFailedDocs();
  return Object.fromEntries(await Promise.all(
    Array.from(loaders.keys(), async (slug) => [slug, await loadDoc(slug)!] as const),
  ));
}

export interface NavItem {
  slug: string;
  title: string;
  group: string;
}

/**
 * 목차 순서가 곧 읽는 순서다 — '다음'만 눌러도 첫 표에서 편집 · 내보내기까지 간다.
 * 항목은 글 한 편이고, 절은 글 안의 차례로 찾는다. 아직 없는 글은 목차에 나오지 않는다.
 * 패키지 폴더 기준은 'API 참조' 묶음과 `source-map`(코어 폴더 지도)에 둔다.
 */
const catalog: [string, [string, string][]][] = [
  ["처음 읽는 글", [
    ["README", "개발 이유"],
    ["getting-started", "시작하기"],
    ["examples/own-data", "내 데이터로 표 만들기"],
    ["features", "기능 둘러보기"],
    ["install", "설치와 의존성"],
    ["troubleshooting", "문제 해결"],
  ]],
  ["개념", [
    ["concepts", "핵심 개념"],
    ["column-definition", "열 정의"],
    ["guides/data-modes", "클라이언트 · 서버 고르기"],
    ["client-server-parity", "클라이언트 / 서버 의미 일치"],
  ]],
  ["조회 방식", [
    ["guides/client-mode", "클라이언트 모드"],
    ["examples/basic", "기본 예제"],
    ["guides/server-quickstart", "서버에 연결하기"],
    ["guides/server-mode", "서버 모드"],
    ["guides/pagination-virtualization", "페이지 · 가상화"],
    ["examples/virtualized", "가상화 예제"],
  ]],
  ["찾기 · 필터 · 정렬", [
    ["guides/filters", "필터 개요"],
    ["examples/filtering", "필터 예제"],
    ["guides/filters-text", "텍스트 필터"],
    ["guides/filters-number", "숫자 필터"],
    ["guides/filters-date", "날짜 필터"],
    ["guides/filters-list", "선택 · 목록 필터"],
    ["guides/filters-boolean", "참거짓 필터"],
    ["guides/filters-structured", "구조 값 필터"],
    ["guides/filters-cascade", "종속 필터"],
    ["guides/filter-layout", "필터 구역 배치"],
    ["guides/search", "전역 검색"],
    ["guides/sorting", "정렬"],
  ]],
  ["그룹 · 집계", [
    ["guides/grouping-pivot", "그룹 · 집계 · 피벗 고르기"],
    ["guides/grouping", "그룹핑"],
    ["examples/grouping", "그룹핑 예제"],
    ["guides/aggregation", "집계와 합계 줄"],
  ]],
  ["피벗", [
    ["guides/pivot", "피벗"],
    ["guides/pivot-analysis", "피벗 분석"],
    ["guides/pivot-panel", "피벗 설정 패널"],
    ["guides/pivot-visuals", "피벗 색칠 · 차트"],
    ["guides/pivot-server", "서버 피벗"],
    ["guides/pivot-pages", "피벗 페이지 나누기"],
    ["examples/pivot", "피벗 예제"],
  ]],
  ["열 · 셀 · 행", [
    ["cell-definition", "셀 정의"],
    ["guides/column-layout", "열 배치"],
    ["examples/pinning", "고정 · 열 배치 예제"],
    ["guides/computed-columns", "계산 열"],
    ["guides/formula-columns", "식 열"],
    ["guides/rows", "행 다루기"],
  ]],
  ["편집 · 내보내기 · 상태", [
    ["guides/editing", "편집"],
    ["examples/editing", "편집 예제"],
    ["guides/menus", "메뉴 · 행 작업"],
    ["guides/export", "내보내기"],
    ["examples/export", "내보내기 예제"],
    ["guides/presets-url", "프리셋 · URL · 기억"],
    ["guides/addons", "애드온"],
  ]],
  ["화면 · 키트 · 테마", [
    ["guides/screens", "화면 고르기"],
    ["guides/mui", "MUI 화면"],
    ["guides/shadcn", "shadcn/ui 화면"],
    ["guides/tailwind", "Tailwind CSS 화면"],
    ["guides/mantine", "Mantine 화면"],
    ["guides/table-screen", "KokoTable props"],
    ["guides/phone", "휴대폰 화면"],
    ["guides/shapes", "모양 바꾸기"],
    ["theming", "테마"],
    ["examples/styling", "스타일 갤러리"],
    ["customization", "덮어쓰기와 확장"],
    ["guides/headless", "기본 HTML과 직접 조립하기"],
  ]],
  ["예제", [
    ["examples/minimal", "최소 예제"],
    ["examples/advanced", "고급 예제"],
    ["examples/seoul", "서울 아파트 실거래가"],
    ["examples/music", "한국 음악 차트"],
    ["examples/sll", "SLL 일정 · 결과"],
  ]],
  ["서버 이해하기", [
    ["guides/server-concepts", "서버가 하는 일"],
    ["guides/table-query", "TableQuery"],
    ["guides/row-scope", "행 범위"],
    ["guides/records", "한 건 읽기와 저장 — Records"],
    ["guides/backend-modules", "요청이 SQL이 되는 과정"],
  ]],
  ["백엔드", [
    ["backend-contract", "koko 백엔드와 계약"],
    ["server/examples/minimal/README", "가장 작은 백엔드"],
    ["server/README", "Python 백엔드"],
    ["guides/backend-python-api", "Python 백엔드 API"],
    ["guides/backend-node", "Node 백엔드"],
    ["guides/backend-node-api", "Node 백엔드 API"],
    ["guides/backend-rust", "Rust 백엔드"],
    ["guides/backend-rust-api", "Rust 백엔드 API"],
    ["guides/backend-java", "Java 백엔드"],
    ["guides/backend-java-api", "Java 백엔드 API"],
    ["graphql", "GraphQL로 붙이기"],
    ["server/docs/preset-api", "서버에 프리셋 저장하기"],
    ["guides/conformance", "공통 시험 묶음"],
  ]],
  ["API 참조", [
    ["api", "API 목록"],
    ["source-map", "코어 폴더 지도"],
    ["api-kokotable", "kokotable"],
    ["api-engine", "kokotable/engine"],
    ["api-renderers-core", "kokotable/renderers/core"],
    [apiSlug, apiName + " (목록)"],
    [apiSlug + "-components", apiName + " — 컴포넌트"],
    [apiSlug + "-props", apiName + " — props와 타입"],
    [apiSlug + "-helpers", apiName + " — 훅과 도우미"],
    [apiSlug + "-virtual", apiName + "/virtual"],
    ["extension-design", "확장 계약 설계"],
  ]],
];

const menu = catalog.flatMap(([group, entries]) =>
  entries.filter(([slug]) => hasDoc(slug.split("#")[0]!))
    .map(([slug, title]) => ({ slug, title, group })),
);
const bySlug = new Map(menu.map(item => [item.slug, item]));
const uncategorized = [...loaders.keys()]
  .filter(slug => !bySlug.has(slug))
  .sort()
  .map(slug => ({ slug, title: slug.split("/").pop()!, group: "그 밖" }));

export const DOC_MENU: NavItem[] = [...menu, ...uncategorized];
export const DOC_NAV = DOC_MENU.filter(item => !item.slug.includes("#"));

/** 예제 탭은 폴더 순서와 관계없이 기본 표부터 시작한다. */
const exampleTabs: [string, string?][] = [
  ["examples/basic"],
  ["examples/own-data"],
  ["examples/seoul", "서울 아파트"],
  ["examples/music", "음악 차트"],
  ["examples/sll", "SLL"],
  ["examples/minimal"],
  ["examples/advanced"],
  ["examples/styling"],
  ["examples/filtering", "필터"],
  ["examples/editing", "편집"],
  ["examples/grouping", "그룹핑"],
  ["examples/pivot", "피벗"],
  ["examples/pinning"],
  ["examples/virtualized"],
  ["examples/export", "내보내기"],
];
export const EXAMPLE_PAGES = exampleTabs.map(([slug, label]) => ({
  slug, title: label ?? bySlug.get(slug)!.title,
}));

export function navOf(slug: string, anchor?: string): NavItem | undefined {
  return (anchor && bySlug.get(slug + "#" + anchor)) || bySlug.get(slug) || uncategorized.find(d => d.slug === slug);
}

/** marked 가 이스케이프한 글자를 되돌린다 — 앵커는 보이는 글자로 만든다 */
export const unescapeHtml = (text: string) =>
  text.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");

/**
 * 머리말 앵커 — GitHub 과 같은 규칙(github-slugger)이라 저장소에서 쓴 `글.md#앵커` 가 사이트에서도 맞는다.
 * 소문자로, 글자·숫자·`_`·`-`·공백만 남기고, 공백 하나를 `-` 하나로(`6. 로딩 · 에러` → `6-로딩--에러`).
 * 같은 앵커가 또 나오면 `-1`, `-2` 를 붙인다. 받는 값은 머리말을 인라인으로 그린 HTML.
 */
export function createSlugger() {
  const seen = new Map<string, number>();
  return (html: string) => {
    const base = unescapeHtml(html.replace(/<[^>]+>/g, ""))
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, "")
      .replace(/ /g, "-");
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base}-${count}`;
  };
}

/** 머리말 HTML → 보이는 글자 */
export const headingText = (html: string) => unescapeHtml(html.replace(/<[^>]+>/g, ""));

// ── 검색용 절 나누기 ──────────────────────────────────────────

/** 인라인 마크다운을 글자로 — 링크는 보이는 글만, 코드·강조 기호는 뗀다 */
function stripInline(md: string): string {
  return md
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/[`*_~]/g, "")
    .replace(/\|/g, " ")
    .replace(/[ \t]+/g, " ");
}

/**
 * 글 하나를 머리말마다 절로 나눈다. 앵커는 화면(Docs.tsx)과 같은 marked · slugger 로 만들어
 * 검색 결과를 누르면 그 머리말에 닿는다. 코드 블록 안의 글도 본문에 넣는다(API 이름을 찾게).
 */
export function sectionsOf({ id, title, searchText }: DocPage): DocSearchItem[] {
  const marked = new Marked({ gfm: true });
  const slugify = createSlugger();
  const category = /^api(-|$)/.test(id) ? "API" : id.startsWith("examples/") ? "예제" : "안내";
  const sections = new Map<string, DocSearchItem>();
  let current: DocSearchItem = { id, pageId: id, title, category, searchText: "" };
  sections.set(id, current);
  for (const token of marked.lexer(searchText)) {
    if (token.type === "heading") {
      const html = marked.parseInline(token.text) as string;
      const anchor = slugify(html);
      const heading = headingText(html);
      if (token.depth === 1 && current.id === id && !current.searchText.trim()) {
        current.title = heading;
        continue;
      }
      const target = id + "#" + anchor;
      const kit = id === "guides/mui" ? "MUI" : id === "guides/shadcn" ? "shadcn/ui" : id === "guides/tailwind" ? "Tailwind CSS" : id === "guides/mantine" ? "Mantine" : "";
      current = { id: target, pageId: id, category, title: kit ? kit + " · " + heading : heading, searchText: "" };
      sections.set(current.id, current);
    } else if (token.type === "html") {
      const example = exampleMarker(token.raw);
      if (example) {
        const target = id + "#" + example.anchor;
        sections.set(target, {
          id: target, pageId: id, category: "예제", title: current.title,
          searchText: example.name + " " + current.searchText.trim(),
        });
      }
    } else {
      current.searchText += " " + (token.type === "code" ? token.text : stripInline(token.raw));
    }
  }
  // 목차에 있는 절은 해당 항목의 검색 결과로 등록해야 공통 문서 틀이 중복으로 색인하지 않는다.
  for (const item of sections.values()) {
    item.searchText = searchTextOf(item.searchText);
    item.title = searchTextOf(item.title);
    if (bySlug.has(item.id)) item.pageId = item.id;
  }
  return [...sections.values()];
}
