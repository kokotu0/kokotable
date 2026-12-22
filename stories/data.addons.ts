/** 애드온과 데이터 변환 스토리에서 쓰는 프리셋과 값 포맷터. */
import type { SearchState } from "kokotable/engine";

/** localStorage 프리셋 키 — `프리셋_저장_불러오기` 와 `프리셋_상태_왕복` 이 함께 쓴다 */
export const PRESET_STORAGE_KEY = "koko-story-presets";

// ─────────────────────────────────────────────────────────────
// 순수 헬퍼
// ─────────────────────────────────────────────────────────────

/** 브라우저 Blob 다운로드 — 소비 앱의 `downloadFile` 대응 */
export function downloadText(filename: string, text: string, mime = "text/csv;charset=utf-8"): void {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  // 다음 틱에 해제 — 클릭 직후 revoke 하면 일부 브라우저가 다운로드를 취소한다
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** 필터 값을 사람이 읽는 문자열로 (기존 `FilterStatusContent.formatFilterValue` 축약) */
export function formatFilterValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "(없음)";
  if (value === true) return "예";
  if (value === false) return "아니오";
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? "(없음)" : value.toISOString().slice(0, 10);
  if (Array.isArray(value)) {
    if (value.length === 0) return "(없음)";
    if (value.length === 2 && value.every((v) => v === null || v === undefined || typeof v === "number")) {
      return `${value[0] ?? "-∞"} ~ ${value[1] ?? "∞"}`;
    }
    if (value.length > 5) return `${value.slice(0, 5).map(formatFilterValue).join(", ")} 외 ${value.length - 5}개`;
    return value.map(formatFilterValue).join(", ");
  }
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

/**
 * 두 JSON 직렬화 가능 객체의 최상위 키별 차이.
 * 프리셋 왕복(extract → apply → extract) 이 무손실인지 보이는 데 쓴다.
 */
export function shallowJsonDiff(
  a: Record<string, unknown>,
  b: Record<string, unknown>,
): Array<{ key: string; before: string; after: string }> {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  const diff: Array<{ key: string; before: string; after: string }> = [];
  for (const key of keys) {
    const before = JSON.stringify(a[key]);
    const after = JSON.stringify(b[key]);
    if (before !== after) diff.push({ key, before: before ?? "undefined", after: after ?? "undefined" });
  }
  return diff;
}

/** `search.params` 에서 값이 있는(적용 중인) 컬럼 필터 수 */
export function activeFilterCount(params: SearchState): number {
  return params.columnFilters.filter((f) => {
    const v = f.value;
    if (v === undefined || v === null || v === "") return false;
    if (Array.isArray(v)) return v.some((x) => x !== null && x !== undefined && x !== "");
    return true;
  }).length + (params.globalFilter ? 1 : 0);
}
