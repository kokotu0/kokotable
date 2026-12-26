import type { Theme } from "@mui/material/styles";

// Tailwind가 검색할 수 있도록 이름을 완성된 클래스로 둔다. 색은 아래 themeTokens 의 변수가 정한다.
export const palette = {
  row: "border-b border-border text-foreground hover:bg-(--koko-hover) data-[state=selected]:bg-(--koko-selected)",
  header: "bg-background",
  footer: "",
  field: "w-full min-w-0 rounded-(--koko-radius) border border-(--input) bg-transparent px-(--koko-field-px) py-(--koko-field-py) text-sm text-foreground hover:bg-(--koko-hover) focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--primary)",
};

export function themeTokens(theme: Theme) {
  const colors = (theme.vars ?? theme).palette;
  const radius = (theme.vars ?? theme).shape.borderRadius;
  return {
    "--koko-radius": typeof radius === "number" ? `${radius}px` : radius,
    "--koko-field-px": theme.spacing(1),
    "--koko-field-py": theme.spacing(0.75),
    "--koko-hover": colors.action.hover,
    "--koko-selected": colors.action.selected,
    "--background": colors.background.paper,
    "--foreground": colors.text.primary,
    "--secondary": colors.action.hover,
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
  return {
    ...themeTokens(theme),
    "--koko-header-px": theme.spacing(1.25),
    "--koko-shadow": (theme.vars ?? theme).shadows[2],
    "--koko-primary": colors.primary.main,
    "--koko-warning": ink(colors.warning.main),
    "--koko-info": ink(colors.info.main),
    "--koko-success": ink(colors.success.main),
    "--koko-error": ink(colors.error.main),
    "--destructive": ink(colors.error.main),
  };
}
