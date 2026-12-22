import contractSource from "../_shared/contract.ts?raw";

/**
 * 예제가 쓰는 행 타입(`OrderRow` 등)의 TypeScript 선언 글 — '앱에 넣을 코드' 에 함께 싣는다.
 * 데이터 모델 탭은 파이썬 응답 모델이라, 이것이 없으면 독자가 타입 파일을 손으로 다시 써야 한다.
 * 약속 파일(`_shared/contract.ts`)의 선언을 그대로 떼어 오므로 응답 모양이 바뀌어도 따라간다.
 */
export function rowTypeDeclarations(names: string[]): string {
  const blocks = topLevelTypes(contractSource.replace(/\r\n/g, "\n"));
  const wanted = new Set<string>();
  const visit = (name: string) => {
    const block = blocks.get(name);
    if (!block || wanted.has(name)) return;
    wanted.add(name);
    // 선언이 부르는 다른 약속 타입(Pick<CustomerRow, …> 등)도 함께
    for (const other of blocks.keys()) if (other !== name && new RegExp(`\\b${other}\\b`).test(block)) visit(other);
  };
  names.forEach(visit);
  // 약속 파일의 순서대로(쓰는 타입보다 쓰이는 타입이 앞)
  return [...blocks.entries()].filter(([name]) => wanted.has(name)).map(([, text]) => text.replace(/^export /m, "")).join("\n\n");
}

/** 맨 위 `export type` · `export interface` 선언 → 이름별 글(바로 위 JSDoc 포함) */
function topLevelTypes(source: string): Map<string, string> {
  const lines = source.split("\n");
  const out = new Map<string, string>();
  for (let i = 0; i < lines.length; i++) {
    const m = /^export (type|interface) (\w+)/.exec(lines[i]!);
    if (!m) continue;
    let start = i;
    if (lines[i - 1]?.trimEnd().endsWith("*/")) {
      start = i - 1;
      while (start > 0 && !lines[start]!.trimStart().startsWith("/**")) start--;
    }
    let end = i;
    if (m[1] === "interface") while (end < lines.length && lines[end] !== "}") end++;
    else while (end < lines.length && !lines[end]!.trimEnd().endsWith(";")) end++;
    out.set(m[2]!, lines.slice(start, end + 1).join("\n"));
    i = end;
  }
  return out;
}
