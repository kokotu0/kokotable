import "./theme";
import { lazy, StrictMode, Suspense, useEffect, useState, useTransition } from "react";
import { createRoot } from "react-dom/client";
import { KitTheme } from "./kits";
import { SiteDocs } from "./SiteDocs";
import { readSiteHash } from "./availableDocs";
import { forgetFailedDocs } from "./docsData";

const initialHash = readSiteHash();
// 공유 · 임베드 페이지 — 문서 사이트를 싣지 않는다(노션 iframe 안에서 가볍게)
const SharePage = lazy(() => import("./SharePage"));

/**
 * 해시 라우팅 — Pages 는 정적 호스팅이라 서버 라우팅이 없다. `#/docs/<slug>[#<앵커>]` 는 문서, `#/share` 는 공유 · 임베드 페이지, 나머지는 랜딩.
 * slug 는 `guides/filters` 처럼 `/` 를 품는다.
 */
function useRoute() {
  const [hash, setHash] = useState(initialHash);
  // 새 글을 받는 동안 앞 글을 그대로 둔다 — 글을 넘길 때마다 '불러오는 중' 이 깜박이지 않게
  const [pending, startTransition] = useTransition();
  useEffect(() => {
    const on = () => {
      const next = readSiteHash();
      forgetFailedDocs();
      startTransition(() => setHash(next));
    };
    window.addEventListener("hashchange", on);
    // 모드 변경으로 쿼리 문자열까지 달라진 방문 기록은 hashchange 없이 돌아오기도 한다.
    window.addEventListener("popstate", on);
    return () => {
      window.removeEventListener("hashchange", on);
      window.removeEventListener("popstate", on);
    };
  }, []);
  if (/^#\/share\/?$/.test(hash)) return { page: "share" as const, pending };
  const match = /^#\/docs(?:\/([\w./-]+))?(?:#(.*))?$/.exec(hash);
  return match
    ? { page: "docs" as const, slug: match[1]?.replace(/\/+$/, "") || "README", anchor: decodeAnchor(match[2]), pending }
    : { page: "landing" as const, pending };
}

function decodeAnchor(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function App() {
  const route = useRoute();
  // 자체 ThemeProvider 로 감싼 예제는 그 테마가 이 값보다 안쪽에서 이긴다
  return (
    <KitTheme>
      {route.page === "share"
        ? <Suspense fallback={null}><SharePage /></Suspense>
        : <SiteDocs slug={route.slug} anchor={route.anchor} pending={route.pending} />}
    </KitTheme>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
