import { Suspense, lazy, use, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ApiExample } from "@hq/library-docs";
import { Marked } from "marked";
import { apiSlug, availableSlug } from "./availableDocs";
import { BASE, REPO, STORYBOOK, docHref } from "./links";
import { ExampleBoundary } from "./ExampleBoundary";
import { createSlugger, hasDoc, headingText, loadDoc, navOf, repoFileOf, unescapeHtml } from "./docsData";
import { storyInTitle, storyMatch } from "./storyLinks";
import { docImageSrc } from "./docImages";
import { DOCS_DIR, docSlugOf } from "./docPaths";
import { exampleMarker } from "./exampleMarker";
import { handleCodeCopyClick, renderCodeHtml } from "./code/CodeBlock";

export { DOC_NAV } from "./docsData";

// 예제 틀(MUI · 표 · 실습용 react-query)은 예제가 든 글에서만 받는다
const ExampleMount = lazy(() => import("./examples/_frame/ExampleBlock"));

/** 스킴(`javascript:`·`data:`·`vbscript:` …)으로 시작하는가 */
const URL_SCHEME = /^[a-z][a-z\d+.-]*:/i;

/**
 * `from` 폴더에서 본 상대 경로를 저장소 루트 기준 경로로. 루트 위로 나가면 `undefined`.
 * 끝의 `/` 는 버린다(폴더 링크도 같은 경로로 본다).
 */
function resolveRepoPath(fromDir: string, rel: string): string | undefined {
  const parts = fromDir ? fromDir.split("/") : [];
  for (const seg of rel.split("/")) {
    if (seg === "" || seg === ".") continue;
    if (seg === "..") {
      if (parts.length === 0) return undefined;
      parts.pop();
    } else parts.push(seg);
  }
  return parts.join("/");
}

/**
 * 문서 링크 → 사이트 주소. `from` 은 링크가 든 글의 slug(`guides/filters` 등) — 상대 경로를 그 글의 폴더에서 푼다.
 * `http(s):`·`mailto:`·`#…`(이 글 안의 앵커)·저장소 상대 경로만 받는다.
 * 그 밖의 스킴(`javascript:`·`data:` …)과 `//host` 는 `undefined` — 링크 없이 글자만 그린다.
 * 브라우저 URL 파서처럼 탭·줄바꿈·앞뒤 공백을 지운 값으로 판정한다 (`java\tscript:` 우회).
 * 사이트에 실린 글이면 사이트 안 주소, 저장소 루트면 랜딩, `storybook/` 이면 사이트의 Storybook, 나머지는 GitHub 원본.
 */
export function rewriteHref(href: string, from = "README"): string | undefined {
  const clean = href.replace(/[\t\n\r]/g, "").trim();
  if (/^(https?:|mailto:)/i.test(clean)) return clean;
  if (URL_SCHEME.test(clean) || /^[/\\]{2}/.test(clean) || clean.startsWith("\\")) return undefined;
  const hashAt = clean.indexOf("#");
  const path = hashAt === -1 ? clean : clean.slice(0, hashAt);
  const anchor = hashAt === -1 ? undefined : decodeAnchor(clean.slice(hashAt + 1)) || undefined;
  // 해시 라우팅이라 맨 `#앵커` 는 이 글 주소에 붙여야 랜딩으로 튀지 않는다
  if (path === "") return docHref(from, anchor);
  // `/…` 는 저장소 루트 기준(GitHub 과 같다)
  const fromDir = path.startsWith("/") ? "" : repoFileOf(from).split("/").slice(0, -1).join("/");
  const repoPath = resolveRepoPath(fromDir, path);
  if (repoPath === undefined) return undefined;
  const slug = docSlugOf(repoPath);
  if (slug && hasDoc(availableSlug(slug))) {
    const target = availableSlug(slug);
    if (target !== slug && !slug.startsWith("api-")) return undefined;
    return docHref(target, anchor);
  }
  if (repoPath === "") return `${BASE}${anchor ? `#${anchor}` : ""}`;
  if (repoPath === DOCS_DIR) return docHref("README");
  if (repoPath === "storybook" || repoPath.startsWith("storybook/")) return STORYBOOK;
  return `${REPO}/blob/master/${repoPath}${anchor ? `#${anchor}` : ""}`;
}

function decodeAnchor(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/** 속성값 이스케이프 — 링크 주소에 든 `"` 가 속성을 끝내고 다른 속성(`onmouseover=…`)을 열지 못하게 */
const escapeAttr = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// 생성되는 참조 글은 그대로 두고 실제 사용처를 해당 절의 끝에 연결한다.
const apiExamples = new Map([
  ["api-kokotable#definecolumns", { name: "defineColumns", example: "quick/own-data", description: "입력한 열 설명으로 문자 열과 숫자 열을 선언합니다." }],
  ["api-kokotable#usekokotable", { name: "useKokoTable", example: "quick/own-data", description: "입력한 행을 브라우저 안에서 정렬하고 검색합니다." }],
  ["api-kokotable#conditions", { name: "conditions", example: "quick/pivot", description: "표에 건 조건으로 같은 범위의 주문을 교차표로 집계합니다." }],
  ["api-kokotable#defineaggregation", { name: "defineAggregation", example: "aggregation/custom", description: "주문 금액의 90번째 백분위수(p90)를 구합니다." }],
  [apiSlug + "-helpers#usekokotable", { name: "useKokoTable", example: "quick/basic", description: "서버 모드에서 필터를 바꾸고 요청과 응답을 확인합니다." }],
  [apiSlug + "-components#kokotable", { name: "KokoTable", example: "quick/basic", description: "데모 설정에서 선택한 키트로 주문 표를 조작합니다.", type: "컴포넌트" }],
]);

export function render(raw: string, from: string) {
  let pendingExample = "";
  const headings: Array<{ depth: number; text: string; id: string }> = [];
  const slugify = createSlugger();
  // 스토리 지도 한 칸에 `제목 › 이름` 뒤로 이름만 이어 적은 칸(`Group Expansion 최상위우선`)을 그 제목에서 찾으려고 앞 제목을 기억한다
  let storyTitle: string | undefined;
  const marked = new Marked({
    gfm: true,
    renderer: {
      heading({ tokens, depth }) {
        const html = this.parser.parseInline(tokens);
        const id = slugify(html);
        if (depth === 2 || depth === 3) headings.push({ depth, text: headingText(html), id });
        // `#` 는 이 머리말의 주소 — 누르면 주소창에 남아 복사 · 공유할 수 있다(onAnchorClick)
        const href = docHref(from, id);
        const before = pendingExample;
        const key = from + "#" + id;
        const api = apiExamples.get(key);
        pendingExample = api ? `<div class="ex-mount" data-api="${key}" data-example="${api.example}"></div>` : "";
        return `${before}<h${depth} id="${escapeAttr(id)}"><a class="anchor" href="${escapeAttr(href)}" data-target="${escapeAttr(id)}" aria-label="이 절의 주소">#</a>${html}</h${depth}>`;
      },
      link({ href, tokens }) {
        const text = this.parser.parseInline(tokens);
        const target = rewriteHref(href, from);
        if (target === undefined) return text;
        // 이 글 안의 `#앵커` — 주소가 이미 그 앵커면 hashchange 가 없어 안 내려가므로 머리말 앵커처럼 클릭에서 스크롤한다
        const sameDoc = /^\s*#/.test(href) ? decodeAnchor(href.trim().slice(1)) : undefined;
        if (sameDoc) return `<a href="${escapeAttr(target)}" data-target="${escapeAttr(sameDoc)}">${text}</a>`;
        const external = /^https?:/i.test(target) && !target.startsWith(window.location.origin);
        return `<a href="${escapeAttr(target)}"${external ? ' target="_blank" rel="noreferrer"' : ""}>${text}</a>`;
      },
      image({ href, title, text }) {
        // 글의 폴더 기준 그림을 빌드된 주소로 바꾸고 실리지 않은 그림은 설명 글만 보인다.
        const src = docImageSrc(href, repoFileOf(from));
        if (!src) return escapeAttr(text);
        return `<img class="doc-img" src="${escapeAttr(src)}" alt="${escapeAttr(text)}"${title ? ` title="${escapeAttr(title)}"` : ""} loading="lazy">`;
      },
      codespan({ text }) {
        // 스토리 지도의 한 칸(`서버 모드 › 목록조회`)은 그 Storybook 스토리로 가는 링크로
        const plain = unescapeHtml(text);
        const match = storyMatch(plain);
        if (match) storyTitle = match.title;
        const story = match?.href ?? (storyTitle ? storyInTitle(storyTitle, plain) : undefined);
        if (!story) return false;
        return `<a class="story-link" href="${escapeAttr(story)}" target="_blank" rel="noreferrer" title="Storybook 에서 열기"><code>${escapeAttr(plain)}</code><span aria-hidden>↗</span></a>`;
      },
      code({ text, lang }) {
        // mermaid 는 글을 그린 뒤 그림으로 바꾼다(useMermaid) — 그리지 못하면 이 코드 그대로 남는다
        if (lang?.trim() === "mermaid") return `<pre class="doc-mermaid-src" data-mermaid><code>${escapeAttr(text)}</code></pre>\n`;
        // 예제 패널과 같은 코드 블록을 글을 그릴 때 문자열로 함께 만든다 — 복사는 글의 클릭 하나가 받는다(onArticleClick)
        return renderCodeHtml(text, lang);
      },
      html({ text }) {
        const example = exampleMarker(text);
        // 그 밖의 HTML 은 지금처럼 그대로 싣는다
        if (!example) return text;
        return `<div class="ex-mount" id="${example.anchor}" data-example="${example.name}" role="group" aria-label="예제"></div>\n`;
      },
      table(token) {
        // 넓은 표가 화면을 밀지 않도록 가로 스크롤 상자로 감싼다
        const head = token.header.map((c) => `<th>${this.parser.parseInline(c.tokens)}</th>`).join("");
        const body = token.rows
          .map((row) => `<tr>${row.map((c) => `<td>${this.parser.parseInline(c.tokens)}</td>`).join("")}</tr>`)
          .join("");
        return `<div class="table-wrap"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
      },
    },
  });
  const html = marked.parse(raw) + pendingExample;
  return { html, headings };
}

const DOC_LINK = 'a[href^="#/docs/"]:not([data-target])';

export default function DocsPage({ slug, anchor }: { slug: string; anchor?: string }) {
  // 글을 받는 동안은 바깥 Suspense 가 앞 글이나 안내를 보인다. 이미 받은 글이라도 `use` 를 건너뛰지 않는다 —
  // 처음 그리다 멈춘 자리를 React 가 이어 그릴 때 `use` 가 빠지면 훅의 차례가 어긋나 오류(#520)가 난다
  const text = loadDoc(slug);
  const raw = text && use(text);
  const { html } = useMemo(
    () => render(raw ?? `# 문서를 찾을 수 없습니다\n\n\`${slug}\` 문서가 없습니다. [개발 이유](README.md)로 돌아가세요.`, raw === undefined ? "README" : slug),
    [raw, slug],
  );
  const articleRef = useRef<HTMLDivElement>(null);
  // React 19 는 dangerouslySetInnerHTML 객체가 바뀌면 innerHTML 을 다시 쓴다 — 그러면 끼워 둔 예제가 지워지므로 글이 같으면 같은 객체를 준다
  const inner = useMemo(() => ({ __html: html }), [html]);
  const mounts = useExampleMounts(articleRef, html);
  useMermaid(articleRef, html);
  const jump = useAnchorScroll(articleRef, anchor, html);

  const onAnchorClick = (e: React.MouseEvent) => {
    const a = (e.target as HTMLElement).closest("a[href]");
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (a.matches(DOC_LINK) && a.getAttribute("href") !== window.location.hash) {
      // 같은 글을 여는 링크가 여러 개여도 뒤로 가면 눌렀던 링크로 돌아간다.
      const index = Array.from(e.currentTarget.querySelectorAll(DOC_LINK)).indexOf(a);
      const docOrigin = { index, href: a.getAttribute("href"), top: a.getBoundingClientRect().top };
      history.replaceState({ ...history.state, docOrigin }, "");
      return;
    }
    if (!a.hasAttribute("data-target")) return;
    if (a.getAttribute("href") === window.location.hash) {
      e.preventDefault();
      jump(document.getElementById(a.getAttribute("data-target")!));
    }
  };

  const onArticleClick = (e: React.MouseEvent) => {
    if (!handleCodeCopyClick(e.nativeEvent)) onAnchorClick(e);
  };

  const current = navOf(slug, anchor);

  return (
    <>
      {current && (
        <div className="docs-crumb package-location">
          {current.group} › <b>{current.title}</b>
        </div>
      )}
      <div ref={articleRef} className="doc-body" onClick={onArticleClick} dangerouslySetInnerHTML={inner} />
      {raw !== undefined && (
        <footer className="docs-source">
          <a href={`${REPO}/blob/master/${repoFileOf(slug)}`} target="_blank" rel="noreferrer">GitHub 에서 보기 ↗</a>
        </footer>
      )}
      {/* 포털은 글(article) 밖에서 렌더한다 — React 이벤트가 글의 앵커 클릭 처리로 올라가지 않게 */}
      {mounts.map((m) => {
        const api = apiExamples.get(m.el.dataset.api ?? "");
        const live = (
          <Suspense fallback={<div className="ex ex-placeholder">예제를 불러오는 중…</div>}>
            <ExampleMount name={m.name} />
          </Suspense>
        );
        return createPortal(
          <ExampleBoundary name={m.name}>
            <button type="button" className="docs-skip-example" onClick={() => {
              let next = m.el.nextElementSibling;
              while (next && !next.getClientRects().length) next = next.nextElementSibling;
              jump(next ?? articleRef.current?.nextElementSibling);
            }}>예제 건너뛰기</button>
            {api ? (
              <ApiExample name={api.name} type={api.type ?? "함수"} defaultValue="해당 없음" description={api.description}>
                {live}
              </ApiExample>
            ) : <WhenNear el={m.el} name={m.name}>{live}</WhenNear>}
          </ExampleBoundary>,
          m.el,
          m.key,
        );
      })}
    </>
  );
}

// 다른 글로 넘어가기 시작했을 때 초점이 있던 곳. 주소를 읽는 쪽(main.tsx)은 같은 사건에서 받은 글을 바로 그리므로 그보다 먼저(capture) 적는다
let leftFrom: Element | null = null;
for (const type of ["popstate", "hashchange"]) window.addEventListener(type, () => { leftFrom = document.activeElement; }, true);
/**
 * 글을 받는 동안 사용자가 다른 곳으로 초점을 옮겼는가 — 그랬으면 늦게 온 글이 초점을 빼앗지 않는다.
 * 앞 글 안에 있던 초점은 그 글과 함께 사라져 `body` 로 간다. 옮긴 것이 아니다.
 */
const movedOn = () => {
  const now = document.activeElement;
  return !!leftFrom && !!now && now !== leftFrom && now !== document.body;
};

/** 초점은 한 번만 옮기고, 늦게 그려지는 예제 · 그림이 글을 늘리면 다음 조작 전까지 위치만 맞춘다. */
function useAnchorScroll(
  articleRef: React.RefObject<HTMLElement | null>,
  anchor: string | undefined,
  html: string,
) {
  const cancel = useRef<() => void>(undefined);
  const jump = useCallback((target: Element | null | undefined, originalTop?: number) => {
    cancel.current?.();
    const article = articleRef.current;
    if (!article || !(target instanceof HTMLElement)) return;
    // 이전 주소를 위한 빈 <a id>는 tabIndex가 0이어도 href가 없어 초점을 받지 못한다.
    if (target.tabIndex < 0 || target.matches("a:not([href])")) target.tabIndex = -1;
    target.focus({ preventScroll: true });
    let alignedAt: number;
    let targetY: number;
    let documentHeight: number;
    const align = () => {
      if (originalTop !== undefined && originalTop >= 0 && originalTop + target.offsetHeight <= window.innerHeight) {
        window.scrollBy({ top: target.getBoundingClientRect().top - originalTop, behavior: "instant" });
      } else {
        target.scrollIntoView({ behavior: "instant" });
      }
      alignedAt = window.scrollY;
      targetY = target.getBoundingClientRect().top + alignedAt;
      documentHeight = document.documentElement.scrollHeight;
    };
    align();
    const ro = new ResizeObserver(align);
    ro.observe(article);
    ro.observe(target);
    const events = ["wheel", "touchstart", "keydown", "pointerdown"] as const;
    const onScroll = () => {
      if (window.scrollY === alignedAt) return;
      // 위쪽 내용이 늘거나 아래쪽 대기 화면이 줄면 브라우저가 ResizeObserver보다 먼저 스크롤을 보정하기도 한다.
      if (document.documentElement.scrollHeight !== documentHeight ||
          target.getBoundingClientRect().top + window.scrollY !== targetY) align();
      else stop();
    };
    const stop = () => {
      ro.disconnect();
      window.removeEventListener("scroll", onScroll);
      for (const ev of events) window.removeEventListener(ev, stop, true);
      cancel.current = undefined;
    };
    for (const ev of events) window.addEventListener(ev, stop, { passive: true, capture: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    cancel.current = stop;
  }, [articleRef]);

  useLayoutEffect(() => {
    const { docOrigin: origin, ...rest } = history.state ?? {};
    if (origin) history.replaceState(Object.keys(rest).length ? rest : null, "");
    const link = origin && articleRef.current?.querySelectorAll(DOC_LINK)[origin.index];
    if (link && link.getAttribute("href") === origin.href) jump(link, origin.top);
    else if (anchor) jump(document.getElementById(anchor));
    else {
      const title = articleRef.current?.querySelector("h1");
      if (title && !movedOn()) {
        title.tabIndex = -1;
        title.focus({ preventScroll: true });
      }
      window.scrollTo({ top: 0, behavior: "instant" });
    }
    return () => cancel.current?.();
  }, [anchor, html, jump, articleRef]);
  return jump;
}

/**
 * 예제 자리가 화면 가까이 오면 그제야 띄운다 — 예제가 스무 개 넘는 글(기능 둘러보기)에서
 * 쪽을 열자마자 예제마다 데모 서버에 요청을 보내지 않게. 한 번 띄운 예제는 화면 밖으로 나가도 그대로 둔다.
 */
function WhenNear({ el, name, children }: { el: HTMLElement; name: string; children: React.ReactNode }) {
  const [near, setNear] = useState(() => typeof IntersectionObserver === "undefined");
  useEffect(() => {
    if (near) return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        setNear(true);
        io.disconnect();
      }
    }, { rootMargin: "600px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [el, near]);
  return near ? <>{children}</> : <div className="ex ex-placeholder ex-waiting">예제 <code>{name}</code> — 화면에 다가오면 띄웁니다</div>;
}

/** 그린 글에서 예제 자리(`[data-example]`)를 찾는다 — 글이 바뀌면 자리도 새로 잡는다 */
function useExampleMounts(articleRef: React.RefObject<HTMLElement | null>, html: string) {
  const [mounts, setMounts] = useState<Array<{ el: HTMLElement; name: string; key: string }>>([]);
  const generation = useRef(0);
  useLayoutEffect(() => {
    const gen = ++generation.current;
    const els = Array.from(articleRef.current?.querySelectorAll<HTMLElement>(".ex-mount[data-example]") ?? []);
    setMounts(els.map((el, i) => ({ el, name: el.dataset.example!, key: `${gen}:${i}` })));
  }, [articleRef, html]);
  return mounts;
}

/**
 * 글 속 ```mermaid 블록을 그림으로 — mermaid 는 크다(수 MB) 그림이 있는 글에서만 받는다.
 * 그리지 못한 블록은 코드 그대로 둔다.
 */
function useMermaid(articleRef: React.RefObject<HTMLElement | null>, html: string) {
  useEffect(() => {
    const blocks = Array.from(articleRef.current?.querySelectorAll<HTMLElement>("pre[data-mermaid]") ?? []);
    if (blocks.length === 0) return;
    let cancelled = false;
    void (async () => {
      const mermaid = (await import("mermaid")).default;
      mermaid.initialize({ startOnLoad: false, theme: "neutral", securityLevel: "strict", htmlLabels: false, flowchart: { useMaxWidth: false } });
      for (const [i, pre] of blocks.entries()) {
        if (cancelled) return;
        const id = `doc-mermaid-${Date.now()}-${i}`;
        try {
          const { svg } = await mermaid.render(id, pre.textContent ?? "");
          if (cancelled || !pre.isConnected) return;
          const figure = document.createElement("div");
          figure.className = "doc-mermaid";
          figure.innerHTML = svg;
          pre.replaceWith(figure);
        } catch {
          // 문법이 틀린 그림은 코드로 남긴다 — mermaid 가 body 에 남긴 오류 그림은 치운다
          document.getElementById(`d${id}`)?.remove();
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [articleRef, html]);
}
