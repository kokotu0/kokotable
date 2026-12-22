// Tailwind가 검색할 수 있도록 이름을 완성된 클래스로 둔다.
export const palette = {
  row: "border-b border-[color:var(--border,light-dark(#dbe1ea,#374762))] transition-colors hover:bg-[color-mix(in_oklab,var(--koko-primary)_5%,transparent)] data-[state=selected]:bg-[color-mix(in_oklab,var(--koko-primary)_15%,transparent)]",
  grid: "border-r border-r-[color:var(--border,light-dark(#dbe1ea,#374762))] last:border-r-0",
  heading: "h-8 bg-[var(--koko-heading,light-dark(#e8edf5,#27344a))] text-[color:var(--muted-foreground,light-dark(#374762,#e2e8f0))] text-xs font-semibold",
  action: "bg-[var(--primary,#4f46e5)] text-[color:var(--primary-foreground,white)] hover:bg-[var(--primary,#4338ca)]",
  outline: "border-[color-mix(in_oklab,var(--koko-primary)_45%,transparent)] bg-background text-foreground hover:bg-muted",
  header: "border-b border-border text-foreground",
  footer: "border-t border-border bg-muted/50",
  field: "border-input bg-background text-foreground placeholder:text-muted-foreground focus-visible:border-[color:var(--koko-primary)] focus-visible:ring-2 focus-visible:ring-[color-mix(in_oklab,var(--koko-primary)_25%,transparent)]",
};

export const colors = {
  // 도구 띠 — 앱이 `--toolbar` 를 주지 않으면 주요 색을 바탕에 옅게 섞은 밝은 띠. 팔레트를 바꾸면 함께 바뀐다
  "--koko-toolbar": "var(--toolbar, color-mix(in oklab, var(--koko-primary) 8%, var(--background, light-dark(white, #171717))))",
  "--koko-toolbar-ink": "var(--toolbar-foreground, var(--foreground, light-dark(#0f172a, #f8fafc)))",
  "--koko-heading": "var(--table-heading, light-dark(#e8edf5, #27344a))",
  "--koko-primary": "var(--primary, light-dark(#4338ca, #a5b4fc))",
  "--koko-warning": "var(--warning, light-dark(#9a3412, #fcd34d))",
  "--koko-info": "var(--info, light-dark(#1e40af, #7dd3fc))",
  "--koko-success": "var(--success, light-dark(#166534, #6ee7b7))",
  "--koko-error": "var(--error, var(--destructive, light-dark(#b91c1c, #fca5a5)))",
};
