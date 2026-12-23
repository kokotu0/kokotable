import { lazy, Suspense, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { LibraryDocs, type DocPage, type DocSearchItem } from "@hq/library-docs";
import { DOC_MENU, docOf, navOf, sectionsOf } from "./docsData";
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
  ...DOC_MENU.map(({ slug, group, title }) => ({ id: slug, group, title, searchText: docOf(slug) ?? "" })),
];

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
  const root = useRef<HTMLDivElement>(null);
  const [toolbar, setToolbar] = useState<HTMLElement | null>(null);
  const [items, setItems] = useState<DocSearchItem[]>();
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
    <div ref={root} onKeyDown={(event) => {
      // 공통 단축키는 네이티브 dialog만 건너뛴다. 전체화면과 MUI 창 뒤의 검색은 열지 않는다.
      if ((event.key === "/" || ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k"))
        && document.querySelector('[aria-modal="true"]')) event.stopPropagation();
    }} onFocusCapture={(event) => {
      if (event.target.closest(".docs-drawer-head")) revealPage(event.target.closest(".docs-drawer"));
      // API 원문까지 절로 나누는 비용은 처음 찾기를 열 때만 든다.
      if (!items && event.target.closest(".search-panel")) {
        setItems(pages.flatMap(page => page.id === HOME || page.id.includes("#") ? [] : sectionsOf(page)));
      }
    }}>
      <LibraryDocs
        name="KokoTable" version="1.1.1" pages={pages} searchItems={items}
        activeId={activeId} onNavigate={navigate} home={homePage}
      >
        {activeId === HOME ? homePage : (
          <Suspense fallback={<div className="page-loading">문서를 불러오는 중…</div>}>
            <DocsPage slug={slug} anchor={anchor} />
          </Suspense>
        )}
      </LibraryDocs>
      {toolbar && createPortal(<Nav />, toolbar)}
    </div>
  );
}
