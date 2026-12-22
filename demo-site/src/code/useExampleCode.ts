import { useLayoutEffect, type RefObject } from "react";
import { useChangedLines } from "./CodeBlock";
import { tokenClass, tokenLines } from "./render";

/**
 * 공통 예제는 코드에 문자열만 받는다. 보기 전환 때 새로 생긴 코드에만 본문과 같은
 * Prism 색을 입힌다. 직접 선택해 복사할 때도 줄 번호 없이 원문 그대로여야 한다.
 */
export function useExampleCode(ref: RefObject<HTMLElement | null>, source: string) {
  const changed = useChangedLines(source);
  useLayoutEffect(() => {
    const example = ref.current?.querySelector(".ld-example");
    if (!example) return;
    const highlight = () => {
      const code = example.querySelector<HTMLElement>(".ld-example-code pre code");
      if (!code || code.childElementCount) return;
      const text = code.textContent ?? "";
      const start = source.indexOf(text);
      if (!text || start < 0) return;
      const offset = source.slice(0, start).split("\n").length - 1;
      const fragment = document.createDocumentFragment();
      const lines = tokenLines(text, "tsx");
      lines.forEach((line, i) => {
        if (i) fragment.append("\n");
        if (i === lines.length - 1 && text.endsWith("\n")) return;
        const row = document.createElement("span");
        row.className = changed.lines.has(offset + i) ? "token-line ex-line-changed" : "token-line";
        row.dataset.line = String(i + 1);
        for (const token of line) {
          if (token.empty) continue;
          const span = document.createElement("span");
          span.className = tokenClass(token);
          span.textContent = token.content;
          row.append(span);
        }
        fragment.append(row);
      });
      if (fragment.textContent !== text) return;
      code.replaceChildren(fragment);
      const first = code.querySelector(".ex-line-changed:not(:first-child)");
      const pre = code.parentElement!;
      if (first) pre.scrollTop += first.getBoundingClientRect().top - pre.getBoundingClientRect().top - pre.clientHeight / 3;
    };
    const observer = new MutationObserver(highlight);
    // 표의 잦은 갱신은 관찰하지 않는다. 코드 창이 열려 있는 동안에만 그 안쪽을 본다.
    const watchCode = () => {
      observer.disconnect();
      const box = example.querySelector(".ld-example-code");
      if (box) {
        highlight();
        observer.observe(box, { childList: true, subtree: true, characterData: true });
      }
    };
    const panel = new MutationObserver(watchCode);
    panel.observe(example, { childList: true });
    watchCode();
    return () => { observer.disconnect(); panel.disconnect(); };
  }, [ref, source, changed]);
}
