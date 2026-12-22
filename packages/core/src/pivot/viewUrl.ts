import { sanitizePivotSpec } from "../addons/preset";
import type { PivotDepth, PivotSpec } from "./runClientPivot";

/** 피벗 보기 — 축마다 깊이와 들어간 갈래(위 단계부터 값 · 이름). 링크에 싣는 단위 */
export interface PivotView {
  depth: PivotDepth;
  path: { rows: Array<{ value: unknown; label: string }>; columns: Array<{ value: unknown; label: string }> };
  /** 링크를 만든 축의 지문 — 읽는 쪽이 자기 축과 다르면 버린다 */
  axes?: string;
  /** 편집 가능한 피벗만 공유하는 분석 설정. */
  spec?: PivotSpec;
}

/** 표 `urlSync` 의 파라미터 이름 → 피벗 보기 파라미터 이름(`tp` 면 `pv`) */
export const pivotParamKey = (tableParamKey = "tp") => (tableParamKey === "tp" ? "pv" : `${tableParamKey}_pv`);

const MAX_STEPS = 16;
const MAX_LABEL = 200;

/**
 * 피벗 보기 → URL-safe base64(`pv=` 값). 표 `urlSync` 가 켜진 `usePivot` 이 주소창에 쓰는 것과 같다 —
 * 다른 경로의 공유 링크(알림 · 서버 렌더)를 만들 때 쓴다. 기본값(명세 그대로 · 경로 없음)이면 빈 문자열.
 *
 * @param view - 깊이와 갈래.
 */
export function encodePivotView(view: PivotView): string {
  const raw: Record<string, unknown> = {};
  if (view.depth.rows !== undefined) raw.r = view.depth.rows;
  if (view.depth.columns !== undefined) raw.c = view.depth.columns;
  if (view.path.rows.length) raw.pr = view.path.rows.map((step) => [step.value, step.label]);
  if (view.path.columns.length) raw.pc = view.path.columns.map((step) => [step.value, step.label]);
  if (view.spec) raw.s = view.spec;
  if (!Object.keys(raw).length) return "";
  if (view.axes) raw.a = view.axes;
  const bytes = new TextEncoder().encode(JSON.stringify(raw));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/**
 * `encodePivotView` 의 역. 남이 만든 링크다 — 모양이 틀린 부분은 버리고(깊이는 1 이상 정수, 갈래 값은
 * 글자 · 수 · 참거짓 · null 만, 16단계까지), 못 읽으면 `undefined`. 축 길이에 맞춰 자르는 일은 `pivotSpecAtDepth` 몫.
 *
 * @param text - `pv=` 값.
 */
export function decodePivotView(text: string): PivotView | undefined {
  let raw: unknown;
  try {
    const binary = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
    raw = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(binary, (c) => c.charCodeAt(0))));
  } catch {
    return undefined;
  }
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const r = raw as Record<string, unknown>;
  const depthOf = (v: unknown) => (Number.isInteger(v) && (v as number) >= 1 && (v as number) <= MAX_STEPS ? (v as number) : undefined);
  // 틀린 단계에서 끊는다 — 가운데를 빼면 뒤 단계가 한 단계씩 올라가 다른 갈래가 된다
  const stepsOf = (v: unknown) => {
    const out: Array<{ value: unknown; label: string }> = [];
    if (!Array.isArray(v)) return out;
    for (const step of v.slice(0, MAX_STEPS)) {
      if (!Array.isArray(step) || typeof step[1] !== "string") break;
      const value: unknown = step[0];
      if (!(value === null || ["string", "number", "boolean"].includes(typeof value))) break;
      out.push({ value, label: step[1].slice(0, MAX_LABEL) });
    }
    return out;
  };
  const spec = sanitizePivotSpec(r.s);
  const rows = depthOf(r.r), columns = depthOf(r.c);
  return {
    ...(spec && { spec }),
    depth: { ...(rows !== undefined && { rows }), ...(columns !== undefined && { columns }) },
    path: { rows: stepsOf(r.pr), columns: stepsOf(r.pc) },
    ...(typeof r.a === "string" && { axes: r.a.slice(0, 32) }),
  };
}
