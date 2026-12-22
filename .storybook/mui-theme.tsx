import type { PropsWithChildren } from "react";
import { CssBaseline, ThemeProvider } from "@mui/material";
// 문서 사이트와 같은 테마 — Storybook 과 사이트의 표가 같은 색 · 글꼴 · 간격으로 보이게
import { muiTheme } from "../demo-site/src/themes";
import { useSiteTheme } from "../demo-site/src/theme";

export function StoryTheme({ children }: PropsWithChildren) {
  const site = useSiteTheme();
  return <ThemeProvider theme={muiTheme(site, "light")}><CssBaseline />{children}</ThemeProvider>;
}
