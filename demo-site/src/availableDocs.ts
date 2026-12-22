import {
  availableBackends, BACKEND_LABEL, configuredBackends, defaultBackend, defaultRenderer,
  installed, RENDERER_LABEL, SERVER_GUIDE, STATIC_SITE, type Backend, type Renderer,
} from "./siteMode";
import { readRouteHash } from "./links";
import { gettingStarted, installCommand, installDoc, ordersEndpoint, serverQuickstart } from "./gettingStarted";

const kits = Object.keys(RENDERER_LABEL) as Renderer[];
const backends = Object.keys(BACKEND_LABEL) as Backend[];
const label = (kit: Renderer) => kit === "shadcn" ? "shadcn/ui" : RENDERER_LABEL[kit];
const serverGuide = (server: Backend) => server === "python" ? "server/README" : "guides/backend-" + server;
const absentKits = kits.filter(kit => !installed.includes(kit));
const absentServers = backends.filter(server => !configuredBackends.includes(server));

// 표 화면은 키트와 상관없이 kokotable/table 한 벌이라 참조도 한 벌이다. 안내서 링크만 설치된 키트로 돌린다.
const reference = installed.includes("mui") ? "mui" : defaultRenderer;
export const apiSlug = "api-table";
export const apiName = "kokotable/table";
export const apiLabel = label(reference);
const apiAnchor = apiName.replaceAll("/", "");

export function sourceSlug(slug: string) {
  return slug;
}

export function availableSlug(slug: string) {
  if (absentKits.some(kit => slug === "guides/" + kit)) return "guides/" + defaultRenderer;
  if (absentServers.some(server => slug === serverGuide(server)) ||
      (slug.startsWith("server/") && absentServers.includes("python"))) {
    return configuredBackends.length ? serverGuide(defaultBackend) : "backend-contract";
  }
  // 예전 키트별 참조 주소(api-mui-…)는 표 화면 참조로 보낸다
  return slug.replace(/^api-(mui|mantine|shadcn|tailwind)(?=-|$)/, apiSlug);
}

export function readSiteHash() {
  const hash = readRouteHash();
  const target = availableHash(hash);
  if (target !== hash) history.replaceState(history.state, "", target);
  return target;
}

export const kitTopics = ["소개 및 설치", "기본 사용법", "컴포넌트", "스타일과 테마", "커스터마이징", "API Reference", "실습 예제"];
export const topicAnchor = (topic: string) => topic.toLowerCase().replaceAll(" ", "-");

// 키트 전용 하위 절은 다른 키트의 같은 주소에 없을 수 있다.
function commonTopic(hash: string) {
  return kitTopics.find(topic => topicAnchor(topic) === hash) ?? "기본 사용법";
}

function availableHash(hash: string) {
  return hash.replace(/^#\/docs\/([^#]+?)(?:\/)*(#.*)?$/, (_, slug: string, anchor = "") => {
    const target = availableSlug(slug);
    if (target !== slug && (slug.startsWith("server/") || slug.startsWith("guides/backend-"))) anchor = "";
    if (target !== slug && anchor && absentKits.some(kit => slug === "guides/" + kit)) {
      try {
        anchor = "#" + encodeURIComponent(topicAnchor(commonTopic(decodeURIComponent(anchor.slice(1)))));
      } catch {
        anchor = "";
      }
    }
    // 안내서 절 제목은 `kokotable/renderers/<키트>`, API 목록은 참조 이름(`apiName`)을 쓴다.
    if (target.startsWith("guides/")) {
      anchor = anchor.replace(/kokotable(?:renderers)?(mui|mantine|shadcn|tailwind)/, "kokotablerenderers" + reference);
    } else if (target === "api") {
      anchor = anchor.replace(/^#kokotable(mui|mantine|shadcn|tailwind)$/, "#" + apiAnchor);
    }
    return "#/docs/" + target + anchor;
  });
}

const kitLinks = (list: Renderer[], base: string, separator: string) =>
  list.map(kit => `[${label(kit)}](${base}${kit}.md)`).join(separator);

export function availableMarkdown(slug: string, raw: string) {
  if (slug === "getting-started") raw = gettingStarted(raw);
  if (slug === "install") raw = installDoc(raw);
  if (slug === "guides/server-quickstart") raw = serverQuickstart(raw);
  // 서버 모드로 바꿔 보라는 안내 — 데모 서버가 없는 사이트에서는 내 컴퓨터에서 켜는 법을 덧붙인다
  if (STATIC_SITE) {
    const guide = "../".repeat(slug.split("/").length - 1) + SERVER_GUIDE.join(".md#");
    raw = raw.replace(/^(?:\*\*해 볼 것\*\*|\d+\. ).*(?:서버\*{0,2} 모드|데이터 모드).*$/gm,
      line => `${line} 서버 모드는 [내 컴퓨터에서 켜면](${guide}) 볼 수 있습니다.`);
  }
  if (slug === "features" && STATIC_SITE) {
    raw = raw.replace("서버 · Python · MUI", "클라이언트 · " + label(defaultRenderer)).replace(/^\| \*\*백엔드\*\* .*\n/m, "");
  }
  if (slug === "features") {
    raw = raw.replace("Python · MUI", BACKEND_LABEL[defaultBackend] + " · " + label(defaultRenderer))
      .replace("Python · Node · Rust · Java", availableBackends.map(server => BACKEND_LABEL[server]).join(" · ") || "연결 없음")
      .replace("`mui`, `shadcn`, `tailwind`, `mantine`", installed.map(kit => "`" + kit + "`").join(", "));
  }
  if (absentServers.length) {
    for (const server of absentServers) {
      const name = BACKEND_LABEL[server];
      if (slug === "backend-contract") {
        raw = raw.replace(new RegExp("^\\| \\[" + name + "\\].*\\n", "gm"), "");
      }
      raw = raw.replace(`[${name} 백엔드](${server === "python" ? "../server/README" : "backend-" + server}.md) · `, "");
    }
    if (slug === "backend-contract") {
      if (absentServers.includes("python")) {
        raw = raw.replace(/^표의 검색 조건과 화면 설정을 저장하는 .*$/m, "");
      }
      raw = raw.replace(/^네 백엔드는 같은 요청에 .*$/m, "표에서 사용할 서버를 골라 설치하세요.")
        .replace("네 서버 모두 SQLite", "SQLite");
    }
  }
  if (slug === "guides/pivot-server" && defaultBackend !== "python") {
    const endpoint = ordersEndpoint.replace(/\/query$/, "/pivot");
    raw = raw.replace(/<!-- python-route -->[^]*?<!-- \/python-route -->/,
      () => `### 1. 서버에 주소 추가하기\n\n[서버에 연결하기 › 백엔드](server-quickstart.md#백엔드--${defaultBackend})의 ${BACKEND_LABEL[defaultBackend]} 데모는 \`POST ${endpoint}\`로 피벗을 계산합니다.`)
      .replace('"/api/orders/pivot"', () => JSON.stringify(endpoint));
  }
  if (!absentKits.length) return raw;
  for (const [base, separator] of [["guides/", ", "], ["", ", "], ["", " · "]] as const) {
    raw = raw.replaceAll(kitLinks(kits, base, separator), kitLinks(installed, base, separator));
  }
  if (slug.startsWith("api")) {
    raw = raw.replace(/\[[^\]\n]*화면(?: › [^\]\n]+)?\]\(guides\/(mui|shadcn|tailwind|mantine)\.md(?:#([^)]+))?\)/g,
      (link, kit: Renderer, hash?: string) => {
        if (installed.includes(kit)) return link;
        if (!hash) return `[${apiLabel} 화면](guides/${reference}.md)`;
        const topic = commonTopic(hash);
        return `[${apiLabel} 화면 › ${topic}](guides/${reference}.md#${topicAnchor(topic)})`;
      });
    raw = raw.replace(/네 키트에서 같은 이름과 설정을 씁니다\. .*?바꾸면 됩니다\./g,
      `이 사이트에서 사용할 수 있는 키트는 ${kitLinks(installed, "guides/", ", ")}입니다.`)
      .replaceAll("HTML·MUI·shadcn·Tailwind·Mantine", "기본 HTML과 설치된 키트")
      .replaceAll("HTML·MUI·shadcn", "기본 HTML과 설치된 키트")
      .replaceAll("다섯 화면에", "각 화면에")
      .replaceAll("코어와 MUI 기본값", "코어와 화면 기본값")
      .replaceAll("MUI의 칸 정렬", "화면의 칸 정렬")
      .replaceAll("MUI 렌더러", apiLabel + " 렌더러");
  }
  if (reference !== "mui") {
    raw = raw.replaceAll("kokotablerenderersmui", "kokotablerenderers" + reference)
      .replaceAll("muiRenderer", reference + "Renderer")
      .replaceAll(/kokotable\/renderers\/mui\b/g, "kokotable/renderers/" + reference);
  }
  return raw;
}

// 비교 설명에 있는 이름이 설치된 키트의 사용법보다 먼저 검색되지 않게 한다.
const unavailable = [...absentKits, ...absentServers].join("|");
const hiddenNames = unavailable && new RegExp("\\b(?:" + unavailable + ")\\b", "gi");
export const searchTextOf = (text: string) => hiddenNames ? text.replace(hiddenNames, "") : text;
