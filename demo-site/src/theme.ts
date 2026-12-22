import { useSyncExternalStore } from "react";

// 문서 사이트의 전역 테마 — 색은 여기서만 정한다. 사이트(site.css) · shadcn · Tailwind(shop.css) · MUI(themes.ts) ·
// Mantine(kits/mantine.tsx)이 모두 이 값을 받아 쓰므로, 밝게 · 어둡게와 강조색이 화면마다 어긋나지 않는다.
// 강조색은 팔레트 넷 중 하나 — 데모 설정의 '팔레트'나 주소의 `?palette=c` 로 바꾸고(그 자리에서 바뀜), 다음 방문에도 남는다.

/** 바탕 · 글자 · 선 — 강조색과 상관없이 같다 */
const base = {
  light: { bg: "#ffffff", bgAlt: "#f6f8fb", card: "#ffffff", fg: "#0f172a", muted: "#526174", line: "#e2e8f0", lineStrong: "#cbd5e1", codeBg: "#0b1220", codeFg: "#e2e8f0" },
  dark: { bg: "#0b0f17", bgAlt: "#111827", card: "#121a28", fg: "#e5e7eb", muted: "#a5b3c6", line: "#1f2937", lineStrong: "#334155", codeBg: "#060a12", codeFg: "#e2e8f0" },
};

// coolors.co 의 Theme 팔레트에서 표 화면에 맞는 넷을 골랐다(괄호 안이 원래 다섯 색).
// accent 는 흰 바탕 · 어두운 바탕에서 글자로 써도 4.5:1 이 되게 원래 색을 조금 고친 값, ink 는 밝은 모드의 본문색.
// 바탕 · 선은 base 에 강조색을 몇 % 섞어 팔레트마다 결이 달라지게 한다.
export const PALETTES = {
  // 바다 (03045e 0077b6 00b4d8 90e0ef caf0f8)
  a: { name: "바다", light: "#0077b6", dark: "#48cae4", ink: "#03045e", mantine: "blue" },
  // 세이지 (cad2c5 84a98c 52796f 354f52 2f3e46)
  b: { name: "세이지", light: "#52796f", dark: "#84a98c", ink: "#2f3e46", mantine: "teal" },
  // 해변 (264653 2a9d8f e9c46a f4a261 e76f51)
  c: { name: "해변", light: "#1f7a70", dark: "#2a9d8f", ink: "#264653", mantine: "cyan" },
  // 저녁 (22223b 4a4e69 9a8c98 c9ada7 f2e9e4)
  d: { name: "저녁", light: "#4a4e69", dark: "#c9ada7", ink: "#22223b", mantine: "grape" },
} as const;
export type PaletteKey = keyof typeof PALETTES;

const isKey = (value: string | null): value is PaletteKey => value !== null && value in PALETTES;

function pick(): PaletteKey {
  if (typeof window === "undefined") return "a";
  const asked = new URLSearchParams(location.search).get("palette");
  try {
    if (isKey(asked)) localStorage.setItem("koko-palette", asked);
    const saved = localStorage.getItem("koko-palette");
    return isKey(saved) ? saved : "a";
  } catch {
    return isKey(asked) ? asked : "a";
  }
}

/** sRGB 로 hex 둘을 섞는다 — MUI 가 color-mix() 문자열을 계산하지 못해 값으로 만들어 둔다 */
function mix(color: string, into: string, amount: number): string {
  const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const [a, b] = [rgb(color), rgb(into)];
  return "#" + a.map((v, i) => Math.round(v * amount + b[i]! * (1 - amount)).toString(16).padStart(2, "0")).join("");
}

export type ModeColors = typeof base.light & { accent: string; onAccent: string };
export type SiteTheme = { key: PaletteKey; mantine: string; light: ModeColors; dark: ModeColors };

/** 팔레트 하나로 모드별 색 한 벌 — MUI · Mantine 처럼 CSS 변수 대신 값을 받는 곳이 쓴다 */
function build(key: PaletteKey): SiteTheme {
  const accent = PALETTES[key];
  return {
    key, mantine: accent.mantine,
    light: {
      ...base.light, fg: accent.ink, accent: accent.light, onAccent: "#ffffff",
      bgAlt: mix(accent.light, base.light.bgAlt, 0.05), line: mix(accent.light, base.light.line, 0.12),
      lineStrong: mix(accent.light, base.light.lineStrong, 0.15), muted: mix(accent.ink, base.light.muted, 0.25),
    },
    dark: {
      ...base.dark, accent: accent.dark, onAccent: "#0b0f17",
      bg: mix(accent.dark, base.dark.bg, 0.03), bgAlt: mix(accent.dark, base.dark.bgAlt, 0.05), card: mix(accent.dark, base.dark.card, 0.05),
      line: mix(accent.dark, base.dark.line, 0.12), lineStrong: mix(accent.dark, base.dark.lineStrong, 0.15),
    },
  };
}

// CSS 는 이 변수만 읽는다. 밝기는 문서의 color-scheme(site.css 의 data-theme · 기기 설정)을 light-dark() 로 따른다.
const cssNames = {
  bg: "--bg", bgAlt: "--bg-alt", card: "--card", fg: "--fg", muted: "--muted", line: "--line", lineStrong: "--line-strong",
  codeBg: "--code-bg", codeFg: "--code-fg", accent: "--accent", onAccent: "--on-accent",
  // shadcn 은 `--muted` 를 바탕색 이름으로 쓴다 — 표 안에서도 흐린 글자색을 찾을 수 있게 다른 이름으로 한 번 더 둔다
  muted2: "--text-muted",
} as const;
function apply(theme: SiteTheme) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  for (const [key, name] of Object.entries(cssNames)) {
    const field = (key === "muted2" ? "muted" : key) as keyof ModeColors;
    root.style.setProperty(name, `light-dark(${theme.light[field]}, ${theme.dark[field]})`);
  }
  root.dataset.palette = theme.key;
}

// 고른 팔레트는 이 저장소 하나 — CSS 변수는 바로 바꾸고, MUI · Mantine 은 usePalette() 로 다시 그린다
let current = build(pick());
apply(current);
const listeners = new Set<() => void>();

export const getSiteTheme = () => current;
export function useSiteTheme(): SiteTheme {
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => listeners.delete(listener); }, getSiteTheme, getSiteTheme);
}

/** 데모 설정에서 고를 때 — 페이지를 새로 불러오지 않고 그 자리에서 바꾼다. 주소와 저장소에도 남긴다 */
export function choosePalette(key: PaletteKey) {
  if (key === current.key) return;
  try { localStorage.setItem("koko-palette", key); } catch { /* 저장 못 해도 주소로 남는다 */ }
  const url = new URL(location.href);
  url.searchParams.set("palette", key);
  history.replaceState(history.state, "", url);
  current = build(key);
  apply(current);
  for (const listener of listeners) listener();
}
