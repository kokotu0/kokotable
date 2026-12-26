import type { Theme } from "@mui/material/styles";

export function palette(theme: Theme) {
  const colors = (theme.vars ?? theme).palette;
  return {
    ...themeTokens(theme),
    color: colors.text.primary,
    borderColor: colors.divider,
    "&:hover": { backgroundColor: colors.action.hover },
    '&[data-state="selected"]': { backgroundColor: colors.action.selected },
  };
}

function themeTokens(theme: Theme) {
  const colors = (theme.vars ?? theme).palette;
  return {
    "--background": colors.background.paper,
    "--foreground": colors.text.primary,
    "--muted": colors.background.default,
    "--muted-foreground": colors.text.secondary,
    "--primary": colors.primary.main,
    "--primary-foreground": colors.primary.contrastText,
    "--border": colors.divider,
    "--input": colors.divider,
    "--koko-panel-default": colors.background.default,
    "--koko-panel-paper": colors.background.paper,
  };
}

// 밝은 주황이나 노랑도 작은 글자로 읽을 수 있게 테마의 본문색을 섞는다.
export function roleColors(theme: Theme) {
  const colors = (theme.vars ?? theme).palette;
  const ink = (color: string) => `color-mix(in srgb, ${color} 60%, ${colors.text.primary})`;
  const radius = (theme.vars ?? theme).shape.borderRadius;
  return {
    ...themeTokens(theme),
    "--koko-header-px": theme.spacing(1.25),
    "--koko-shadow": (theme.vars ?? theme).shadows[2],
    "--koko-radius": typeof radius === "number" ? `${radius}px` : radius,
    "--koko-primary": colors.primary.main,
    "--koko-warning": ink(colors.warning.main),
    "--koko-info": ink(colors.info.main),
    "--koko-success": ink(colors.success.main),
    "--koko-error": ink(colors.error.main),
  };
}
