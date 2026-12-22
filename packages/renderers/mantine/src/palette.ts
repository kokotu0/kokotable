// 앱 테마가 바뀌어도 고정 열·선택 행이 같은 색 체계를 따른다.
export const palette = {
  row: "transition-colors hover:bg-(--mantine-color-default-hover) data-[state=selected]:bg-(--mantine-primary-color-light)",
  header: "border-b border-(--mantine-color-default-border) text-(--mantine-color-text)",
  footer: "border-t border-(--mantine-color-default-border) bg-(--mantine-color-default-hover)",
  label: "text-(--mantine-color-text)",
};

const ink = (color: string) => `color-mix(in srgb, light-dark(var(--mantine-color-${color}-9), var(--mantine-color-${color}-3)) 68%, var(--mantine-color-text))`;

export const roleColors = {
  "--koko-stripe-default": "color-mix(in srgb, var(--mantine-primary-color-filled) 8%, transparent)",
  "--koko-primary": "var(--mantine-primary-color-filled)",
  "--koko-warning": ink("orange"),
  "--koko-info": ink("blue"),
  "--koko-success": ink("teal"),
  "--koko-error": ink("red"),
};
