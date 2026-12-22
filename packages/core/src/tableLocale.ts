/**
 * 표에 실린 숫자·날짜 로캘 — 공개 이름이 아니다(코어 · 렌더러 안에서만 쓴다).
 * `useDataTable` 이 `<KokoProvider defaults={{ locale }}>` 값을 `table.options.meta` 의 이 자리에 싣는다.
 */
export const TABLE_LOCALE_META = "kokoLocale";

/**
 * 표의 로캘 — 없으면 `undefined`(포맷 함수가 앱 기본 로캘로 떨어진다).
 * @param table - TanStack 표 인스턴스(없어도 된다).
 */
export function tableLocaleOf(table: unknown): string | undefined {
  const meta = (table as { options?: { meta?: Record<string, unknown> } } | undefined)?.options?.meta;
  const locale = meta?.[TABLE_LOCALE_META];
  return typeof locale === "string" ? locale : undefined;
}
