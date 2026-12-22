import type { VirtualColumnSpec } from "./types";
import { validateExpression, type VirtualColumnType } from "./expression";
import { DANGEROUS_KEYS, isRecord, keepIf, own } from "../state/restore";
import type { SanitizeSearchStateOptions } from "../state/sanitizeSearchState";

/** 식 열 이름(헤더) 길이 상한 — 링크로 화면을 덮을 만큼 긴 머리를 막는다 */
const MAX_NAME_LENGTH = 100;
/** 식 열 슬롯 이름 — `vc_1` 같은 식별자 */
const SLOT_NAME = /^[A-Za-z_]\w*$/;

function isSlotName(value: string): boolean {
  return SLOT_NAME.test(value) && !DANGEROUS_KEYS.has(value);
}

export function sanitizeVirtualColumns(
  input: unknown,
  index: { fields: ReadonlySet<string>; leafKeys: ReadonlySet<string> } | undefined,
  options: SanitizeSearchStateOptions,
): Record<string, VirtualColumnSpec> | undefined {
  if (!isRecord(input)) return undefined;
  const fields = options.virtualColumnFields ? new Set(options.virtualColumnFields) : index?.fields;
  // 무엇을 참조해도 되는지 모르면 서버에 보낼 식을 고를 수 없다 — 버린다
  if (!fields) return undefined;
  const slots = Object.keys(input);
  const out: Record<string, VirtualColumnSpec> = {};
  let kept = 0;
  for (const slot of slots) {
    if (!isSlotName(slot) || index?.leafKeys.has(slot)) continue;
    const spec = input[slot];
    if (!isRecord(spec)) continue;
    const expr = own(spec, "expr");
    const type = own(spec, "type");
    if (typeof expr !== "string") continue;
    if (type !== undefined && type !== "number" && type !== "string" && type !== "boolean") continue;
    if (!validateExpression(expr, { type: (type ?? "number") as VirtualColumnType, fields }).ok) continue;
    out[slot] = type === undefined ? { expr } : { expr, type };
    kept += 1;
  }
  return keepIf(out, kept, slots.length);
}

export function sanitizeVirtualColumnNames(input: unknown, slots: ReadonlySet<string>): Record<string, string> | undefined {
  if (!isRecord(input)) return undefined;
  const keys = Object.keys(input);
  const out: Record<string, string> = {};
  let kept = 0;
  for (const slot of keys) {
    if (!slots.has(slot)) continue;
    const name = input[slot];
    if (typeof name !== "string" || !name.trim()) continue;
    out[slot] = name.trim().slice(0, MAX_NAME_LENGTH);
    kept += 1;
  }
  return keepIf(out, kept, keys.length);
}

export function knownSlots(specs: Record<string, VirtualColumnSpec> | undefined): string[] {
  if (!isRecord(specs)) return [];
  return Object.keys(specs).filter((slot) => isSlotName(slot) && isRecord(specs[slot]));
}
