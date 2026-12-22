// shadcn 앱의 `@/lib/utils` 대역 — 부품 코드가 부르는 모양(cn)만 맞춘다
type ClassValue = string | number | boolean | null | undefined | ClassValue[] | Record<string, boolean | null | undefined>;

export function cn(...inputs: ClassValue[]): string {
  const out: string[] = [];
  const walk = (value: ClassValue) => {
    if (!value) return;
    if (Array.isArray(value)) value.forEach(walk);
    else if (typeof value === "object") for (const [k, on] of Object.entries(value)) { if (on) out.push(k); }
    else out.push(String(value));
  };
  inputs.forEach(walk);
  return out.join(" ");
}
