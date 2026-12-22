import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { codeLabel, grammarOf } from "./languages";
import {
  COPY_DONE, COPY_FAIL, COPY_LABEL, COPY_NAME, STATUS_DONE, STATUS_FAIL,
  selectCode, tokenClass, tokenLines, wantsLineNumbers, writeClipboard,
} from "./render";
import "./code.css";

export { codeLabel } from "./languages";
export { handleCodeCopyClick, renderCodeHtml } from "./render";

/** 바뀐 줄 — 컨트롤을 바꾸면 선언의 어느 줄이 바뀌었는지 밝힌다(useChangedLines) */
export type ChangedLines = { lines: Set<number>; gen: number };

type CopyState = "idle" | "done" | "fail";

/** 복사 단추의 상태 — 성공 · 실패 글자는 잠시 보이고, 실패 안내는 다음 시도까지 남는다 */
function useCopy(text: string, pre?: RefObject<HTMLElement | null>) {
  const [state, setState] = useState<CopyState>("idle");
  const [status, setStatus] = useState<"" | "done" | "fail">("");
  useEffect(() => {
    if (state === "idle") return;
    const timer = setTimeout(() => {
      setState("idle");
      setStatus((s) => (s === "done" ? "" : s));
    }, 2000);
    return () => clearTimeout(timer);
  }, [state]);
  const copy = (event: React.MouseEvent) => {
    // 문서 글의 클릭 처리기(handleCodeCopyClick)가 같은 단추를 두 번 복사하지 않게
    event.preventDefault();
    void writeClipboard(text).then((ok) => {
      setState(ok ? "done" : "fail");
      setStatus(ok ? "done" : "fail");
      if (!ok) selectCode(pre?.current);
    });
  };
  return { state, status, copy };
}

function CopyButtonView({ state, onClick }: { state: CopyState; onClick: (event: React.MouseEvent) => void }) {
  return (
    <button type="button" className="ex-copy" onClick={onClick} aria-label={COPY_NAME}>
      {{ idle: COPY_LABEL, done: COPY_DONE, fail: COPY_FAIL }[state]}
    </button>
  );
}

function CopyStatus({ status }: { status: "" | "done" | "fail" }) {
  return (
    <div className="code-status" role="status" aria-live="polite" data-state={status === "fail" ? "fail" : undefined}>
      {status === "done" ? STATUS_DONE : status === "fail" ? STATUS_FAIL : ""}
    </div>
  );
}

/** 코드 블록 밖에서 쓰는 단독 복사 단추 — 실패하면 직접 골라 복사하라고 알린다 */
export function CopyButton({ text, label = COPY_LABEL }: { text: string; label?: string }) {
  const { state, status, copy } = useCopy(text);
  return (
    <>
      <button type="button" className="ex-copy" onClick={copy} aria-label={COPY_NAME}>
        {{ idle: label, done: COPY_DONE, fail: COPY_FAIL }[state]}
      </button>
      <span className="code-status" role="status" aria-live="polite" data-state={status === "fail" ? "fail" : undefined}>
        {status === "done" ? STATUS_DONE : status === "fail" ? "복사하지 못했습니다. 코드를 직접 선택해 복사하세요." : ""}
      </span>
    </>
  );
}

export interface CodeBlockProps {
  code: string;
  /** 펜스 이름 그대로(`tsx`, `bash`, `jsonc` …). 모르는 이름이나 빈 값은 평문 */
  language?: string;
  /** 머리의 이름 — 기본은 터미널 · 첫 줄의 파일 경로 · 언어 이름. `false` 면 머리 없이(예제 패널처럼 탭이 머리 노릇을 할 때) */
  label?: string | false;
  /** 머리 아래 짧은 안내 */
  note?: ReactNode;
  /** 줄 번호 — 기본은 두 줄 이상일 때 */
  lineNumbers?: boolean;
  /** 넓은 화면에서도 긴 줄을 접는다(주소 같은 한 덩어리 값) */
  wrap?: boolean;
  copy?: boolean;
  /** 코드 영역의 이름 — 기본 `<머리 이름> 코드` */
  regionLabel?: string;
  changed?: ChangedLines;
  className?: string;
}

/** 코드 표시 — 문서 · 첫 화면 · 예제 패널이 같은 모양과 같은 복사 단추를 쓴다 */
export function CodeBlock({ code, language, label, note, lineNumbers, wrap = false, copy = true, regionLabel, changed, className }: CodeBlockProps) {
  const text = code;
  const lines = useMemo(() => tokenLines(text, language), [text, language]);
  const numbered = lineNumbers ?? wantsLineNumbers(lines.length);
  const name = label === false ? undefined : (label ?? codeLabel(text, language));
  const grammar = grammarOf(language) ?? "plain";
  const pre = useRef<HTMLPreElement>(null);
  const { state, status, copy: onCopy } = useCopy(text, pre);
  useLayoutEffect(() => {
    const box = pre.current;
    if (!box || !changed?.lines.size) return;
    // 맨 앞 컨트롤 요약이 아닌 선언을 보여 주되 표를 보고 있는 독자의 페이지는 움직이지 않는다.
    const line = box.querySelector<HTMLElement>(".ex-line-changed:not(:first-child)");
    box.scrollTop = line ? line.offsetTop - box.clientHeight / 3 : 0;
    box.scrollLeft = 0;
  }, [changed]);
  const button = copy && <CopyButtonView state={state} onClick={onCopy} />;
  return (
    <div className={`code-block${numbered ? " numbered" : ""}${className ? ` ${className}` : ""}`} data-language={grammar}>
      {name !== undefined && (
        <div className="code-head">
          <span className="code-label">{name}</span>
          {button}
        </div>
      )}
      {note && <div className="code-note">{note}</div>}
      <div className={`ex-code-wrap${numbered ? " numbered" : ""}`}>
        {name === undefined && button}
        <pre ref={pre} className={`ex-code prism-code language-${grammar}${wrap ? " wrap" : ""}`} tabIndex={0} role="region" aria-label={regionLabel ?? `${name ?? "예제"} 코드`}>
          {lines.map((line, i) => {
            const flash = changed?.lines.has(i);
            return (
              // 밝힌 줄은 key 에 세대를 붙여 애니메이션이 매번 다시 돈다
              <div key={flash ? `${i}:${changed!.gen}` : i} className={`token-line${flash ? " ex-line-changed" : ""}`}>
                {numbered && <span className="ex-ln" aria-hidden="true">{i + 1}</span>}
                {line.map((token, j) => (
                  <span key={j} className={tokenClass(token)} style={token.empty ? { display: "inline-block" } : undefined}>{token.content}</span>
                ))}
              </div>
            );
          })}
        </pre>
      </div>
      {copy && <CopyStatus status={status} />}
    </div>
  );
}

/**
 * 앞에 보인 글과 견주어 새로 생기거나 바뀐 줄 번호 — 줄 단위 최장 공통 부분열(LCS)로 남은 줄을 빼고 나머지를 바뀐 줄로 본다.
 * 처음 그릴 때는 아무 줄도 밝히지 않는다.
 */
export function useChangedLines(text: string) {
  const [state, setState] = useState<{ text: string; lines: Set<number>; gen: number }>({ text, lines: new Set(), gen: 0 });
  if (state.text !== text) {
    setState({ text, lines: diffLines(state.text.split("\n"), text.split("\n")), gen: state.gen + 1 });
  }
  return state;
}

function diffLines(a: string[], b: string[]): Set<number> {
  // 큰 글은 견주지 않는다 — 코드 탭은 수백 줄이라 n·m 표로 충분하다
  if (a.length * b.length > 400_000) return new Set();
  const n = a.length;
  const m = b.length;
  const dp: Uint16Array[] = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i]![j] = a[i] === b[j] ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
    }
  }
  const kept = new Set<number>();
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      kept.add(j);
      i++;
      j++;
    } else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) i++;
    else j++;
  }
  const changed = new Set<number>();
  for (let k = 0; k < m; k++) if (!kept.has(k) && b[k]!.trim() !== "") changed.add(k);
  return changed;
}
