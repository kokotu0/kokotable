export { mantineRenderer as renderer } from "kokotable/renderers/mantine";
import { MantineProvider, type CSSVariablesResolver } from "@mantine/core";
import "@mantine/core/styles.layer.css";
import type { ReactNode } from "react";
import { useMemo } from "react";
import { useSiteTheme, type ModeColors } from "../theme";

// Mantine 의 바탕 · 글자 · 선을 전역 테마(theme.ts) 값으로 — 강조색은 같은 계열의 Mantine 색 이름으로 고른다
const vars = (c: ModeColors) => ({
  "--mantine-color-body": c.card,
  "--mantine-color-text": c.fg,
  "--mantine-color-dimmed": c.muted,
  "--mantine-color-default": c.card,
  "--mantine-color-default-hover": c.bgAlt,
  "--mantine-color-default-border": c.lineStrong,
});
export function Theme({ dark, children }: { dark: boolean; children: ReactNode }) {
  const site = useSiteTheme();
  const resolver = useMemo<CSSVariablesResolver>(() => () => ({ variables: {}, light: vars(site.light), dark: vars(site.dark) }), [site]);
  const theme = useMemo(() => ({ primaryColor: site.mantine, primaryShade: { light: 7, dark: 4 } as const }), [site]);
  return <MantineProvider theme={theme} cssVariablesResolver={resolver} forceColorScheme={dark ? "dark" : "light"}>{children}</MantineProvider>;
}
export { Button } from "../../../packages/renderers/mantine/src/primitives";
