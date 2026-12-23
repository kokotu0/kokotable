import { Component, lazy, Suspense, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { LibraryDocs, type DocPage, type DocSearchItem } from "@hq/library-docs";
import { DOC_MENU, DOC_NAV, hasDoc, loadDoc, loadDocs, loadedDoc, navOf, sectionsOf } from "./docsData";
import { docHref } from "./links";
import { Landing } from "./Landing";
import { Nav } from "./Nav";
import "./site.css";

const DocsPage = lazy(() => import("./Docs"));
// 첫 화면을 '처음 읽는 글'의 맨 위 '개요'로 둔다 — 첫 화면에서도 목록에 현재 위치가 보이고 '다음'이 개발 이유로 간다.
// id 를 ""로 두면 안 된다: 문서 찾기 창이 ""를 '모든 글' 단추로 써서 key 가 겹치고 '개요'를 눌러도 전체가 고른다.
const HOME = "overview";
const pages: DocPage[] = [
  { id: HOME, group: "처음 읽는 글", title: "개요", searchText: "" },
  // 찾을 글(searchText)은 문서 찾기를 처음 열 때 받아 `items` 로 넣는다
  ...DOC_MENU.map(({ slug, group, title }) => ({ id: slug, group, title, searchText: "" })),
];

async function searchItems(): Promise<DocSearchItem[]> {
  const texts = await loadDocs();
  return pages.flatMap(page => page.id === HOME || page.id.includes("#") ? [] : sectionsOf({ ...page, searchText: texts[page.id]! }));
}

/** 글이나 화면 코드를 받지 못했을 때 — 새 판이 올라가 옛 파일이 사라졌거나 연결이 끊겼다. 다른 글로 가면 다시 시도한다 */
class DocBoundary extends Component<{ slug: string; children: ReactNode }, { slug: string; failed: boolean }> {
  state = { slug: this.props.slug, failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  static getDerivedStateFromProps(props: { slug: string }, state: { slug: string }) {
    return props.slug === state.slug ? null : { slug: props.slug, failed: false };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="page-loading" role="alert">
        글을 불러오지 못했습니다. <button type="button" onClick={() => location.reload()}>다시 불러오기</button>
      </div>
    );
  }
}

// 본문 절의 초점과 스크롤은 그대로 두고 목록 안에서만 현재 글을 드러낸다.
function revealPage(list: HTMLElement | null) {
  const current = list?.querySelector<HTMLElement>('.docs-page[aria-current="page"]');
  if (!list || !current || !list.clientHeight) return;
  const bounds = list.getBoundingClientRect();
  const item = current.getBoundingClientRect();
  const top = list.querySelector(".docs-drawer-head")?.getBoundingClientRect().bottom ?? bounds.top;
  if (item.top < top || item.bottom > bounds.bottom) {
    list.scrollTop += item.top - bounds.top - (list.clientHeight - item.height) / 2;
  }
}

function navigate(id: string) {
  const [slug, anchor] = (id === HOME ? "" : id).split("#");
  const hash = slug ? docHref(slug, anchor) : "";
  if (location.hash !== hash) {
    location.hash = hash;
    return;
  }

  // 같은 결과를 다시 고르면 hashchange가 없다.
  const target = anchor ? document.getElementById(anchor) : document.querySelector<HTMLElement>("article h1");
  if (target) {
    target.tabIndex = -1;
    target.focus({ preventScroll: true });
  }
  if (anchor) target?.scrollIntoView({ behavior: "instant" });
  else window.scrollTo({ top: 0, behavior: "instant" });
}

export function SiteDocs({ slug = "", anchor, home }: { slug?: string; anchor?: string; home?: ReactNode }) {
  const activeId = navOf(slug, anchor)?.slug ?? (slug || HOME);
  // LibraryDocs 는 activeId 가 ""일 때만 home 을 그리므로, 첫 화면은 children 으로 직접 그린다
  const homePage = home ?? <Landing />;
  // 화면 코드(DocsPage)를 기다렸다가 글을 받으면 왕복이 한 번 더 든다 — 둘을 같이 받기 시작한다
  if (activeId !== HOME) void loadDoc(slug);
  // 목록 · 이전 · 다음은 바로 새 글을 가리키고, 본문만 새 글을 받을 때까지 앞 글을 남긴다 — 글을 넘길 때마다 '불러오는 중' 이 깜박이지 않게.
  // 이미 받은 글은 기다리지 않는다. 첫 화면(주소 없음)에서 온 것이면 남길 앞 글이 없다
  const target = useMemo(() => ({ slug, anchor }), [slug, anchor]);
  const deferred = useDeferredValue(target);
  const shown = deferred.slug && hasDoc(slug) && loadedDoc(slug) === undefined ? deferred : target;
  const waiting = activeId !== HOME && shown !== target;
  useEffect(() => {
    // '이전 · 다음' 이 바로 열리게 옆 글을 한가할 때 받아 둔다. 큰 API 참조와 데이터 절약 모드는 뺀다
    const at = DOC_NAV.findIndex(item => item.slug === slug);
    if (at < 0 || waiting || (navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
    const timer = setTimeout(() => {
      for (const near of [DOC_NAV[at + 1], DOC_NAV[at - 1]]) if (near && !/^api(-|$)/.test(near.slug)) void loadDoc(near.slug);
    }, 1000);
    return () => clearTimeout(timer);
  }, [slug, waiting]);
  const root = useRef<HTMLDivElement>(null);
  const [toolbar, setToolbar] = useState<HTMLElement | null>(null);
  const [items, setItems] = useState<DocSearchItem[]>();
  const finding = useRef(false);
  // 공통 머리줄에 제품 도구를 넣는 prop이 없어 같은 줄 끝에 포털로 붙인다.
  useLayoutEffect(() => setToolbar(root.current!.querySelector<HTMLElement>(".nav-inner")), []);
  useLayoutEffect(() => {
    // 목록을 다시 펼치거나 서랍에서 옆 목록으로 바뀔 때는 글 주소가 그대로다.
    const container = root.current!;
    let width = -1;
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width === width) return;
      width = entry.contentRect.width;
      revealPage(container.querySelector(".docs-side"));
    });
    observer.observe(container.querySelector(".docs-main")!);
    return () => observer.disconnect();
  }, [activeId]);

  return (
    <div ref={root} aria-busy={waiting || undefined} onKeyDown={(event) => {
      // 공통 단축키는 네이티브 dialog만 건너뛴다. 전체화면과 MUI 창 뒤의 검색은 열지 않는다.
      if ((event.key === "/" || ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k"))
        && document.querySelector('[aria-modal="true"]')) event.stopPropagation();
    }} onFocusCapture={(event) => {
      if (event.target.closest(".docs-drawer-head")) revealPage(event.target.closest(".docs-drawer"));
      // 모든 글을 받아 절로 나누는 비용은 처음 찾기를 열 때만 든다. 받는 동안은 글 제목으로 찾는다.
      if (!items && !finding.current && event.target.closest(".search-panel")) {
        finding.current = true;
        searchItems().then(setItems).catch(() => { finding.current = false; });
      }
    }}>
      <LibraryDocs
        name="KokoTable" version="1.1.1" pages={pages} searchItems={items}
        activeId={activeId} onNavigate={navigate} home={homePage}
      >
        {activeId === HOME ? homePage : (
          <DocBoundary slug={shown.slug}>
            <Suspense fallback={<div className="page-loading">문서를 불러오는 중…</div>}>
              <DocsPage slug={shown.slug} anchor={shown.anchor} />
            </Suspense>
          </DocBoundary>
        )}
      </LibraryDocs>
      {toolbar && createPortal(<Nav />, toolbar)}
    </div>
  );
}
