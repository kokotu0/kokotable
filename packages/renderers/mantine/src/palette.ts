// 앱 테마가 바뀌어도 고정 열·선택 행이 같은 색 체계를 따른다.
export const palette = {
  row: "transition-colors hover:bg-(--mantine-color-default-hover) data-[state=selected]:bg-(--mantine-primary-color-light)",
  header: "border-b border-(--mantine-color-default-border) text-(--mantine-color-text)",
  footer: "border-t border-(--mantine-color-default-border) bg-(--mantine-color-default-hover)",
  label: "text-(--mantine-color-text)",
};

const ink = (color: string) => `color-mix(in srgb, light-dark(var(--mantine-color-${color}-9), var(--mantine-color-${color}-3)) 68%, var(--mantine-color-text))`;

// 표 안의 밝기는 Mantine 이 정한다. 앱 CSS 의 color-scheme 이 달라도 Mantine 이 그린 칸 위에서 글이 읽힌다.
// 뒤의 두 변수는 배포용 빌드가 바꿔 적은 light-dark() 의 어느 쪽을 쓸지 고른다(theme.css)
export const tableScheme = [
  "[color-scheme:light] [--koko-differs:var(--koko-page-light)] [--lightningcss-light:initial] [--lightningcss-dark:var(--koko-empty,)]",
  "in-data-[mantine-color-scheme=dark]:[color-scheme:dark] in-data-[mantine-color-scheme=dark]:[--koko-differs:var(--koko-page-dark)] in-data-[mantine-color-scheme=dark]:[--lightningcss-light:var(--koko-empty,)] in-data-[mantine-color-scheme=dark]:[--lightningcss-dark:initial]",
  // 페이지와 밝기가 다를 때만, 페이지에서 정해지는 색을 표의 밝기로 다시 적는다(theme.css). 값은 theme.css 의 기본값과 같다
  "[--koko-kit-card:var(--koko-differs)_var(--background,light-dark(white,#171717))]",
  "[--koko-kit-popover:var(--koko-differs)_var(--background,light-dark(white,#171717))]",
  "[--koko-kit-primary-foreground:var(--koko-differs)_var(--background,light-dark(white,#171717))]",
  "[--koko-kit-card-foreground:var(--koko-differs)_var(--foreground,light-dark(#171717,#fafafa))]",
  "[--koko-kit-popover-foreground:var(--koko-differs)_var(--foreground,light-dark(#171717,#fafafa))]",
  "[--koko-kit-secondary-foreground:var(--koko-differs)_var(--foreground,light-dark(#171717,#fafafa))]",
  "[--koko-kit-accent-foreground:var(--koko-differs)_var(--foreground,light-dark(#171717,#fafafa))]",
  "[--koko-kit-primary:var(--koko-differs)_var(--foreground,light-dark(#171717,#fafafa))]",
  "[--koko-kit-muted:var(--koko-differs)_var(--secondary,light-dark(#f5f5f5,#292929))]",
  "[--koko-kit-accent:var(--koko-differs)_var(--secondary,light-dark(#f5f5f5,#292929))]",
  "[--koko-kit-input:var(--koko-differs)_var(--border,light-dark(#e5e5e5,#393939))]",
  "[--koko-kit-border:var(--koko-differs)_var(--border,light-dark(#e5e5e5,#393939))]",
  "[--koko-kit-ring:var(--koko-differs)_var(--muted-foreground,light-dark(#666,#b4b4b4))]",
  // 바탕만 있고 글자색을 적지 않은 칸과 단추가 페이지의 글자색을 물려받지 않게 한다
  "[--koko-kit-ink:var(--koko-differs)_var(--mantine-color-text)]",
].join(" ");

export const roleColors = {
  "--koko-stripe-default": "color-mix(in srgb, var(--mantine-primary-color-filled) 8%, transparent)",
  "--koko-primary": "var(--mantine-primary-color-filled)",
  "--koko-warning": ink("orange"),
  "--koko-info": ink("blue"),
  "--koko-success": ink("teal"),
  "--koko-error": ink("red"),
};
