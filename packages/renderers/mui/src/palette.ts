import type { CSSObject, Theme } from "@mui/material/styles";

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

const differs = (colors: Record<string, string>) =>
  Object.fromEntries(Object.entries(colors).map(([name, color]) => [`--koko-kit-${name}`, `var(--koko-differs) ${color}`]));

// 배포용 빌드가 바꿔 적은 light-dark() 에서 한쪽을 고른다(theme.css). 빈 값은 Emotion 이 버리므로 빈 대체값으로 넘긴다
const LIGHT = { "--koko-differs": "var(--koko-page-light)", "--lightningcss-light": "initial", "--lightningcss-dark": "var(--koko-empty,)" };
const DARK = { "--lightningcss-light": "var(--koko-empty,)", "--lightningcss-dark": "initial" };

/** 표 안의 밝기는 MUI 테마가 정한다 — 앱 CSS 의 color-scheme 이 달라도 테마의 바탕 위에서 글이 읽힌다 */
export function tableScheme(theme: Theme): CSSObject {
  return { colorScheme: "light", ...LIGHT, ...theme.applyStyles("dark", { colorScheme: "dark", "--koko-differs": "var(--koko-page-dark)", ...DARK }) };
}

/**
 * 어두운 MUI 테마를 표의 light-dark() 색에 알린다. MUI 의 밝기는 CSS 에 없어서, 배포용 빌드가 바꿔 적은 변수(theme.css)가 밝은 쪽에 머문다.
 * 앱이 층 밖의 CSS 에 적은 color-scheme 은 이것을 이긴다.
 */
export function pageScheme(theme: Theme) {
  const dark = theme.applyStyles("dark", DARK);
  // class 로 바꾸는 테마의 선택자(`*:where(.dark) &`)는 조상을 보므로 <html> 자신을 보게 바꾼다
  // 규칙이 비면 Emotion 이 스타일 태그를 없애서, 테마를 바꿀 때 자리를 잃고 insertBefore 오류로 페이지가 빈다 — 늘 한 줄을 남긴다
  return { ":where(:root)": { "--koko-page": "1", ...Object.fromEntries(Object.entries(dark).map(([key, value]) => [key.replace(/^\*(:where\(.*\)) &$/, "&$1"), value])) } };
}

// 밝은 주황이나 노랑도 작은 글자로 읽을 수 있게 테마의 본문색을 섞는다.
export function roleColors(theme: Theme) {
  const colors = (theme.vars ?? theme).palette;
  const ink = (color: string) => `color-mix(in srgb, ${color} 60%, ${colors.text.primary})`;
  const radius = (theme.vars ?? theme).shape.borderRadius;
  return {
    ...themeTokens(theme),
    // 페이지와 밝기가 다를 때만 테마의 색을 준다(theme.css)
    ...differs({
      card: colors.background.paper, "card-foreground": colors.text.primary, "secondary-foreground": colors.text.primary,
      popover: colors.background.paper, "popover-foreground": colors.text.primary, accent: colors.action.hover, "accent-foreground": colors.text.primary, ring: colors.text.secondary, border: colors.divider,
    }),
    // 메뉴와 창은 늘 테마의 색이다. 바탕이 paper 라, 기본 테마에서 그와 같은 색인 background.default 로는 올린 줄이 보이지 않는다
    ".koko-portal > &": {
      "--koko-kit-popover": colors.background.paper, "--koko-kit-popover-foreground": colors.text.primary,
      "--koko-kit-accent": colors.action.hover, "--koko-kit-accent-foreground": colors.text.primary, "--muted": colors.action.hover,
    },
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
