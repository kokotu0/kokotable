import { createTheme, type Theme } from "@mui/material";
import type { SiteTheme } from "./theme";

// MUI 는 CSS 변수 대신 값을 받는다 — 전역 테마(theme.ts)의 모드별 색 한 벌을 그대로 옮긴다. 팔레트마다 한 번만 만든다.
const typography = { fontSize: 13, fontFamily: '"Pretendard Variable", Pretendard, system-ui, sans-serif' };
const made = new Map<string, Theme>();
export function muiTheme(site: SiteTheme, mode: "light" | "dark"): Theme {
  const id = `${site.key}:${mode}`;
  let theme = made.get(id);
  if (!theme) {
    const c = site[mode];
    theme = createTheme({
      typography,
      palette: {
        mode,
        primary: { main: c.accent, contrastText: c.onAccent },
        background: { default: c.bg, paper: c.card },
        text: { primary: c.fg, secondary: c.muted },
        divider: c.line,
        ...(mode === "dark" ? { error: { main: "#ff9b94" } } : null),
      },
    });
    made.set(id, theme);
  }
  return theme;
}
