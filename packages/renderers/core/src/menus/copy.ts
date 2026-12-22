/**
 * 클립보드 복사 — 메뉴 항목의 `ctx.copy(text)`.
 * `navigator.clipboard` 가 없으면(비보안 컨텍스트·구형 브라우저) 조용히 실패한다.
 *
 * @param text - 클립보드에 복사할 문자열.
 */
export function copyToClipboard(text: string): void {
  const clipboard = typeof navigator !== "undefined" ? navigator.clipboard : undefined;
  if (clipboard?.writeText) {
    void clipboard.writeText(text).catch(() => {});
    return;
  }
  if (typeof document === "undefined" || typeof document.execCommand !== "function") return;
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  try { document.execCommand("copy"); } catch { /* 무시 */ }
  document.body.removeChild(area);
}
