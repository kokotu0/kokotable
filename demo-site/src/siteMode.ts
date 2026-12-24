import { useSyncExternalStore } from "react";
import { GROUP_BATCH_SIZE_OPTIONS } from "kokotable/renderers/core";
import { BASE, docHref } from "./links";
import values from "./values.json";

export type SiteMode = "server" | "client";
export const SITE_MODE_LABEL: Record<SiteMode, string> = { server: "서버 모드", client: "클라이언트 모드" };
export const BACKEND_LABEL = { python: "Python", node: "Node", rust: "Rust", java: "Java" } as const;
export const RENDERER_LABEL = { mui: "MUI", shadcn: "shadcn", tailwind: "Tailwind CSS", mantine: "Mantine" } as const;
export type Backend = keyof typeof BACKEND_LABEL;
export type Renderer = keyof typeof RENDERER_LABEL;
export const THEME_LABEL = { system: "기기 설정", light: "밝게", dark: "어둡게" } as const;
export type DemoTheme = keyof typeof THEME_LABEL;
export const SEARCH_MODE_LABEL = { auto: "자동", button: "검색 버튼" } as const;
export type DemoSearchMode = keyof typeof SEARCH_MODE_LABEL;

export const DEMO_BATCH_SIZES = [10, ...GROUP_BATCH_SIZE_OPTIONS] as const;
export type DemoBatchSize = typeof DEMO_BATCH_SIZES[number] | "page";
/** 그룹 열 배치 — 라이브러리 `groupedColumnMode` 와 같은 값 */
export const GROUPED_MODE_LABEL = { reorder: "앞으로 모으기", remove: "본문에서 빼기" } as const;
export type DemoGroupedMode = keyof typeof GROUPED_MODE_LABEL;

/** 예제의 '서버 코드' 탭에 보일 코드 — 데모 서버의 답은 바꾸지 않는다 */
export const CODE_DB_LABEL = { sqlite: "SQLite", postgres: "PostgreSQL" } as const;
export const CODE_CONNECT_LABEL = { router: "라우터 한 줄", route: "직접 만든 주소" } as const;
export const CODE_SCOPE_LABEL = { open: "없음", scoped: "있음" } as const;

export interface DemoSettings {
  backend: Backend;
  renderer: Renderer;
  density: "compact" | "comfortable" | "spacious" | undefined;
  spacing: "tight" | "normal" | "wide" | undefined;
  striped: boolean | undefined;
  /** 표의 구분선 — 비우면 키트 기본(행 사이 가로선) */
  lines: "grid" | "none" | undefined;
  theme: DemoTheme;
  /** 모든 예제의 필터 적용 시점 — 예제 정의의 `search.mode` 를 틀이 이것으로 덮는다 */
  searchMode: DemoSearchMode;
  batchSize: DemoBatchSize;
  /** 그룹핑할 때 그룹 열을 어디에 둘지 — 모든 예제에 같이 건다 */
  groupedMode: DemoGroupedMode;
  /** 공개 사이트에서 서버 코드를 볼 언어 — 백엔드를 고를 수 있는 곳에서는 고른 백엔드가 이것이다 */
  codeServer: Backend;
  codeDb: keyof typeof CODE_DB_LABEL;
  codeConnect: keyof typeof CODE_CONNECT_LABEL;
  codeScope: keyof typeof CODE_SCOPE_LABEL;
}

const local = typeof window === "undefined" || ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname);
const backends = Object.keys(BACKEND_LABEL) as Backend[];
const sources: Backend[] = import.meta.env.KOKO_SERVERS ?? backends;

/**
 * 데모 서버 없이 올린 사이트(GitHub Pages) — 서버의 조회 응답을 파일로 함께 올리고 클라이언트 모드만 연다.
 * 파일은 `scripts/demo-data.mjs` 가 서버와 같은 주소 꼴로 만들어 예제와 복사한 코드가 그대로 읽는다.
 */
export const STATIC_SITE = import.meta.env.VITE_DEMO_STATIC === "1";
/** 공개 사이트에서 서버 모드를 보는 법 — 데모 서버를 내 컴퓨터에 켠다 */
export const SERVER_GUIDE = ["features", "서버-모드를-내-컴퓨터에서-켜기"] as const;
const staticData = STATIC_SITE && typeof window !== "undefined" ? new URL(`${BASE}demo-data`, window.location.origin).href : "";

// 명시한 원격 주소는 로컬 소스 없이도 쓴다. 빈 문자열은 해당 서버를 끈다.
function endpoint(key: Backend, override: string | undefined, port: number) {
  if (STATIC_SITE) return key === "python" ? staticData : "";
  return override?.trim() ?? (local && sources.includes(key) ? `http://127.0.0.1:${port}` : "");
}

export const DEMO_APIS: Record<Backend, string> = {
  python: endpoint("python", import.meta.env.VITE_DEMO_API, 8765),
  node: endpoint("node", import.meta.env.VITE_DEMO_NODE_API, 8766),
  rust: endpoint("rust", import.meta.env.VITE_DEMO_RUST_API, 8767),
  java: endpoint("java", import.meta.env.VITE_DEMO_JAVA_API, 8768),
};

export const configuredBackends = backends.filter(key => sources.includes(key) || DEMO_APIS[key]);
export const availableBackends = configuredBackends.filter(key => DEMO_APIS[key]);
export const defaultBackend = availableBackends[0] ?? configuredBackends[0] ?? "python";
const resolveBackend = (key: string | null) => availableBackends.find(k => k === key) ?? defaultBackend;

// 값이 비어 있으면 앱에서 밀도와 여백, 줄무늬를 덮지 않고 키트에 맡긴다.
const defaults = {
  density: values.table.density ?? undefined,
  spacing: values.table.spacing ?? undefined,
  striped: values.table.striped ?? undefined,
  lines: undefined,
} as Pick<DemoSettings, "density" | "spacing" | "striped" | "lines">;
export const installed: Renderer[] = import.meta.env.KOKO_KITS ?? Object.keys(RENDERER_LABEL);
export const defaultRenderer = installed.find(k => k === values.renderer) ?? installed[0]!;
const resolveRenderer = (key: string | null) => installed.find(k => k === key) ?? defaultRenderer;
const params = new URLSearchParams(typeof window === "undefined" ? "" : window.location.search);
// 고른 데모 설정은 이 브라우저에 남는다. 주소에 설정이 하나라도 있으면(공유 링크) 그 주소대로만 연다
const STORE_KEY = "koko-demo-settings";
const DEMO_KEYS = ["mode", "backend", "renderer", "demoDensity", "demoSpacing", "demoStriped", "demoLines", "demoTheme", "demoSearch", "demoBatch", "demoGrouped", "codeServer", "codeDb", "codeConnect", "codeScope"];
try {
  if (!DEMO_KEYS.some((key) => params.has(key))) {
    for (const [key, value] of new URLSearchParams(localStorage.getItem(STORE_KEY) ?? "")) params.set(key, value);
  }
} catch { /* 저장소를 못 읽으면 주소 값만 */ }
const backend = params.get("backend");
const renderer = params.get("renderer");
const density = params.get("demoDensity");
const spacing = params.get("demoSpacing");
const striped = params.get("demoStriped");
const lines = params.get("demoLines");
const theme = params.get("demoTheme");
const defaultMode: SiteMode = STATIC_SITE ? "client" : "server";
let current: SiteMode = params.get("mode") === "client" ? "client" : defaultMode;
let settings: DemoSettings = {
  backend: resolveBackend(backend),
  renderer: resolveRenderer(renderer),
  density: density === "kit" ? undefined : density === "compact" || density === "comfortable" || density === "spacious" ? density : defaults.density,
  spacing: spacing === "kit" ? undefined : spacing === "tight" || spacing === "normal" || spacing === "wide" ? spacing : defaults.spacing,
  striped: striped === "1" || striped === "0" ? striped === "1" : defaults.striped,
  lines: lines === "grid" || lines === "none" ? lines : undefined,
  theme: theme === "light" || theme === "dark" ? theme : "system",
  searchMode: params.get("demoSearch") === "button" ? "button" : "auto",
  batchSize: DEMO_BATCH_SIZES.find((n) => String(n) === params.get("demoBatch")) ?? "page",
  groupedMode: params.get("demoGrouped") === "remove" ? "remove" : "reorder",
  codeServer: configuredBackends.find((key) => key === params.get("codeServer")) ?? defaultBackend,
  codeDb: params.get("codeDb") === "postgres" ? "postgres" : "sqlite",
  codeConnect: params.get("codeConnect") === "route" ? "route" : "router",
  codeScope: params.get("codeScope") === "scoped" ? "scoped" : "open",
};

/**
 * 고르지 않은 밀도는 키트 기본 모양에 가장 가까운 단계로 보이고 그대로 건다 — 창에서 체크된 칸이 지금 표 모양이다
 * (실측 셀 위·좌 여백: MUI 11·16px ≈ 넉넉, shadcn 8·12 · Mantine 9·12 ≈ 보통, Tailwind 3·8 ≈ 촘촘)
 */
export const KIT_DENSITY: Record<Renderer, NonNullable<DemoSettings["density"]>> = { mui: "spacious", shadcn: "comfortable", tailwind: "compact", mantine: "comfortable" };
const resolve = (s: DemoSettings): DemoSettings => (s.density ? s : { ...s, density: KIT_DENSITY[s.renderer] });
let resolved = resolve(settings);

export let DEMO_API = DEMO_APIS[settings.backend];
const listeners = new Set<() => void>();

/** 공통 데모 설정의 주소 키 — 기본값과 같으면 빈 문자열이라 주소에서 뺀다 */
function demoParams(): Array<[string, string]> {
  return [
    ["mode", current === defaultMode ? "" : current],
    ["backend", settings.backend === defaultBackend ? "" : settings.backend],
    ["renderer", settings.renderer === defaultRenderer ? "" : settings.renderer],
    ["demoDensity", settings.density ?? (defaults.density ? "kit" : "")],
    ["demoSpacing", settings.spacing ?? (defaults.spacing ? "kit" : "")],
    ["demoStriped", settings.striped === undefined ? "" : settings.striped ? "1" : "0"],
    ["demoLines", settings.lines ?? ""],
    ["demoTheme", settings.theme === "system" ? "" : settings.theme],
    ["demoSearch", settings.searchMode === "auto" ? "" : settings.searchMode],
    ["demoBatch", settings.batchSize === "page" ? "" : String(settings.batchSize)],
    ["demoGrouped", settings.groupedMode === "reorder" ? "" : settings.groupedMode],
    ["codeServer", settings.codeServer === defaultBackend ? "" : settings.codeServer],
    ["codeDb", settings.codeDb === "sqlite" ? "" : settings.codeDb],
    ["codeConnect", settings.codeConnect === "router" ? "" : settings.codeConnect],
    ["codeScope", settings.codeScope === "open" ? "" : settings.codeScope],
  ];
}

function save(): void {
  const kept = demoParams().filter(([, value]) => value);
  try { localStorage.setItem(STORE_KEY, new URLSearchParams(kept).toString()); } catch { /* 저장 못 해도 주소로 남는다 */ }
}
if (typeof window !== "undefined") save();

function writeUrl(): void {
  const url = new URL(window.location.href);
  save();
  for (const [key, value] of demoParams()) {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  if (url.href !== window.location.href) window.history.replaceState(window.history.state, "", url);
}

// 기기 설정이면 속성을 지워 CSS 의 prefers-color-scheme 를 따르게 한다. 첫 그림 전의 값은 index.html 이 미리 정한다.
function applyTheme(): void {
  const root = document.documentElement;
  if (settings.theme === "system") delete root.dataset.theme;
  else root.dataset.theme = settings.theme;
}
if (typeof document !== "undefined") applyTheme();

/**
 * 남에게 보낼 설정 링크 — 지금 문서 위치와 공통 데모 설정만 담는다.
 * 주소창의 다른 쿼리(표의 URL 동기화 · 검색어 · 필터 · 선택 행)는 지금 화면에 있어도 옮기지 않는다.
 */
export function demoShareUrl(): string {
  const url = new URL(window.location.href);
  url.search = "";
  url.hash = "";
  for (const [key, value] of demoParams()) if (value) url.searchParams.set(key, value);
  // 팔레트는 theme.ts 가 주소와 저장소에 따로 둔다 — 기본(a)이 아니면 링크에도 싣는다
  let palette = new URLSearchParams(window.location.search).get("palette");
  try { palette ??= localStorage.getItem("koko-palette"); } catch { /* 저장소를 못 읽으면 주소 값만 */ }
  if (palette && palette !== "a") url.searchParams.set("palette", palette);
  // main.tsx 의 해시 라우팅과 같은 식 — 거기서 문서가 아닌 해시는 여기서도 문서로 만들지 않는다
  const doc = /^#\/docs(?:\/([\w./-]+))?(?:#(.*))?$/.exec(window.location.hash);
  if (doc) {
    let anchor: string | undefined = doc[2];
    try {
      anchor = anchor && decodeURIComponent(anchor);
    } catch {
      anchor = undefined;
    }
    url.hash = docHref(doc[1]?.replace(/\/+$/, "") || "README", anchor);
  } else if (/^#[A-Za-z][\w-]*$/.test(window.location.hash)) {
    url.hash = window.location.hash;
  }
  return url.href;
}

// 이전 글로 돌아갈 때도 지금 선택을 유지하되 표의 URL 동기화 키는 건드리지 않는다.
if (typeof window !== "undefined") {
  if ((backend && backend !== settings.backend) || (renderer && renderer !== settings.renderer)) writeUrl();
  window.addEventListener("popstate", writeUrl);
}

export function modeSearch(mode: SiteMode): string {
  return mode === defaultMode ? "" : `?mode=${mode}`;
}

export function getSiteMode(): SiteMode {
  return current;
}

export function setSiteMode(mode: SiteMode): void {
  if (mode === current || STATIC_SITE) return;
  current = mode;
  writeUrl();
  for (const listener of listeners) listener();
}

export function updateDemoSettings(patch: Partial<DemoSettings>): void {
  settings = { ...settings, ...patch, backend: resolveBackend(patch.backend ?? settings.backend), renderer: resolveRenderer(patch.renderer ?? settings.renderer) };
  resolved = resolve(settings);
  DEMO_API = DEMO_APIS[settings.backend];
  writeUrl();
  applyTheme();
  for (const listener of listeners) listener();
}

/** 표 모양(밀도 · 여백 · 구분선 · 줄무늬)만 되돌린다 — 백엔드 · 렌더러 · 모드 · 테마 · 필터 적용은 그대로 */
export function resetDemoSettings(): void {
  updateDemoSettings(defaults);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSiteMode(): SiteMode {
  return useSyncExternalStore(subscribe, getSiteMode, getSiteMode);
}

const getDemoSettings = () => resolved;

export function useDemoSettings(): DemoSettings {
  return useSyncExternalStore(subscribe, getDemoSettings, getDemoSettings);
}

/** 예제의 초기화는 현재 실행 환경과 테마를 유지한다. */
export function resetExampleSettings(): void {
  updateDemoSettings({ ...defaults, searchMode: "auto", batchSize: "page", groupedMode: "reorder" });
}

export const exampleResetHint = "초기화하면 이 예제와 모든 표의 밀도·여백·줄무늬·필터 적용·그룹 더 보기가 기본값으로 돌아갑니다.";
