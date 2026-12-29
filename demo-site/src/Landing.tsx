import { singleApp } from "./examples/landing/appFiles.mjs";
import { readAppFile } from "./examples/landing/appSources";
import { Demo } from "./Demo";
import { CodeBlock } from "./code/CodeBlock";
import { useLayoutEffect } from "react";
import { BASE, NPM, REPO, docHref } from "./links";
import { BACKEND_GUIDE, installCommand } from "./gettingStarted";
import { installed, configuredBackends, BACKEND_LABEL, DEMO_APIS, RENDERER_LABEL, STATIC_SITE, useDemoSettings, useSiteMode } from "./siteMode";

const screens = installed.map(key => RENDERER_LABEL[key]).join(", ");
const servers = configuredBackends.map(key => BACKEND_LABEL[key]).join(", ");
const FEATURES = [
  {
    title: "표 하나로 두 가지 방식",
    doc: "guides/data-modes",
    icon: <><rect x="3" y="3" width="12" height="12" rx="2"/><rect x="9" y="9" width="12" height="12" rx="2"/></>,
    body: "표는 한 번만 만들면 돼요. 데이터가 적으면 브라우저에서, 많으면 서버에서 불러오세요. 어느 쪽이든 결과는 똑같아요.",
  },
  {
    title: "더 똑똑해진 필터",
    doc: "guides/filters",
    icon: <><path d="M3 4h18l-7 8v6l-4 2v-8z"/></>,
    body: "글자·숫자·날짜를 원하는 조건으로 걸러 보세요. 간단한 검색부터 고급 조건까지 바로 쓸 수 있어요.",
  },
  {
    title: "그룹으로 묶기",
    doc: "guides/grouping",
    icon: <><path d="M18 4H6l6 8-6 8h12"/></>,
    body: "같은 값끼리 행을 묶고 합계나 평균을 바로 확인하세요. 여러 열로 한 번에 묶을 수도 있어요.",
  },
  {
    title: "피벗 테이블",
    doc: "guides/pivot",
    icon: <><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 3v18"/></>,
    body: "원하는 데이터만 골라 피벗 테이블로 정리하세요. 만든 뒤에도 다시 걸러 볼 수 있고, 데이터가 많아도 빠르게 계산돼요.",
  },
  {
    title: "TanStack 그대로",
    doc: "column-definition",
    icon: <><path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/></>,
    body: "TanStack Table을 써 봤다면 이미 반은 알고 있어요. 익숙한 방식 그대로 열을 정의하면 돼요.",
  },
  {
    title: "골라 쓰는 화면과 서버",
    doc: "guides/screens",
    icon: <><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 10v10"/></>,
    body: `${screens} 화면과 ${servers} 서버가 준비돼 있어요. 쓰던 것을 골라 바로 시작하세요.`,
  },
  {
    title: "그 밖에도 다 있어요",
    doc: "features",
    icon: <><path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8"/></>,
    body: "셀을 눌러 바로 고치는 편집, 열 헤더를 눌러 바꾸는 정렬, 행을 펼쳐 자세히 보는 상세 패널까지. CSV 내보내기와 많은 행도 부드럽게 넘기는 가상화도 준비돼 있어요.",
  },
  {
    title: "자주 보는 조건은 저장하세요",
    doc: "guides/presets-url",
    icon: <><path d="M6 3h12v18l-6-4-6 4z"/></>,
    body: "자주 쓰는 조회 조건에 이름을 붙여 두고 한 번에 불러오세요. 조건은 주소에도 담겨서 링크를 보내면 같은 화면을 열 수 있어요.",
  },
];

export function CopyDemo() {
  const { backend, renderer } = useDemoSettings();
  const mode = useSiteMode();
  const api = DEMO_APIS[backend];
  const install = installCommand(renderer).replace(/^npm i/, "npm i kokotable@1.11.1 @tanstack/react-table@8");
  return (
    <section className="section" id="copy-demo">
      <div className="wrap">
        <h2>데모 표를 내 앱에 옮기기</h2>
        <div className="split">
          <div className="app-install">
            <h3>1. 의존성 설치</h3>
            <p>React 19.2 이상을 쓰는 프로젝트에서 실행하세요.</p>
            <CodeBlock code={install} language="bash" />
            {(renderer === "shadcn" || renderer === "tailwind") && <>
              <p><a href={docHref("guides/" + renderer)}>Tailwind CSS 4 설정</a> 후 기본 CSS에 추가하세요.</p>
              <CodeBlock code={'@import "tailwindcss";\n@import "kokotable/theme.css";'} language="css" />
            </>}
            <h3>2. App.tsx에 붙여넣기</h3>
            <p>파일 전체를 복사해 <code>src/App.tsx</code>에 넣으세요.</p>
            {STATIC_SITE ? <p className="muted">주문 데이터는 이 사이트에 올린 파일(<code>{api}</code>)에서 가져옵니다.</p>
              : api && <p className="muted">주문 데이터는 <a href={docHref(BACKEND_GUIDE[backend])}>{BACKEND_LABEL[backend]} 데모 서버</a>에서 가져옵니다. <code>{api}</code>에 연결할 수 있어야 합니다.</p>}
          </div>
          {api ? <div className="app-code">
            <CodeBlock key={mode + renderer + backend} code={singleApp(readAppFile, mode, renderer, api)} language="tsx" label="App.tsx"
              note={<>{RENDERER_LABEL[renderer]} · {!STATIC_SITE && <>{BACKEND_LABEL[backend]} · </>}{mode === "server" ? "서버 모드" : "클라이언트 모드"}</>} />
          </div> : <p className="muted">{BACKEND_LABEL[backend]} 데모 서버 주소가 없습니다. {configuredBackends.length > 1 ? "데모 설정에서 다른 서버를 고르세요." : "데모 서버를 켜고 주소를 확인하세요."}</p>}
        </div>
      </div>
    </section>
  );
}

export function Landing() {
  useLayoutEffect(() => {
    if (location.hash === "#demo") document.getElementById("demo")?.scrollIntoView({ behavior: "instant" });
    else window.scrollTo({ top: 0, behavior: "instant" });
  }, []);
  const { backend, renderer } = useDemoSettings();
  return (
    <>
      <div className="landing">
        <section className="hero">
          <div className="wrap">
            <h1><em>KokoTable</em>에 오신 걸 환영합니다</h1>
            <nav className="hero-links" aria-label="바로 가기">
              <a className="primary" href={docHref("getting-started")}>시작하기 ›</a>
              <a href={docHref("api")}>API ›</a>
              <a href={docHref("features")}>기능 둘러보기 ›</a>
              <a href={docHref("README")}>문서 ›</a>
            </nav>
            <div className="hero-install">
              <CodeBlock code="npm i kokotable@1.11.1 @tanstack/react-table@8" language="bash" />
              <p className="hero-install-note">
                기본 HTML 표는 이것으로 충분해요. MUI · shadcn · Tailwind · Mantine 화면은 패키지를 더 설치해야 해요 — <a href={docHref("install")}>설치와 의존성 ›</a>
              </p>
            </div>
            <video className="hero-video" src={`${BASE}intro.mp4`} poster={`${BASE}intro.png`} width={1920} height={1080}
              controls muted playsInline preload="none" aria-label="KokoTable 소개 영상, 소리 없음. 검색, 정렬, 그룹, 피벗과 네 가지 UI 키트를 보여 줍니다." />
            <p className="badges">
              <img alt="license" src="https://img.shields.io/badge/license-MIT-64748b" />
            </p>
            <div className="grid features">
              {FEATURES.map((f, i) => (
                <div className="card" key={f.title}>
                  <h3>
                    <svg className="card-icon" viewBox="0 0 24 24" aria-hidden="true">{f.icon}</svg>
                    {i + 1}. {f.title}
                  </h3>
                  <p>{f.body}</p>
                  <a className="card-more" href={docHref(f.doc)}>자세히 ›</a>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="demo" className="section">
          <div className="wrap">
            <div className="demo-head">
              <h2>
                <svg className="card-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 10v10"/></svg>
                예시
              </h2>
              <button type="button" className="demo-settings-open" aria-haspopup="dialog" onClick={() => document.querySelector<HTMLButtonElement>(".nav .demo-settings-open")?.click()}>
                <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden>
                  <path d="M2 6h3m4 0h9M2 14h9m4 0h3" />
                  <circle cx="7" cy="6" r="2" /><circle cx="13" cy="14" r="2" />
                </svg>
                <span className="sr-only">데모 설정 </span>
                <span className="demo-chip-value">
                  {!STATIC_SITE && <>
                    <span>서버 설정: {BACKEND_LABEL[backend]}</span>
                    <span aria-hidden="true"> | </span>
                  </>}
                  <span>프론트엔드 렌더링: {RENDERER_LABEL[renderer]}</span>
                </span>
              </button>
            </div>
          </div>
          <div className="wrap wide">
            <Demo />
          </div>
        </section>

        <CopyDemo />
      </div>
      <footer className="footer">
        <div className="wrap">
          <p>AI 도구용 문서 · <a href={`${BASE}llms.txt`}>목록(llms.txt)</a> · <a href={`${BASE}llms-full.txt`}>전체 본문(llms-full.txt)</a></p>
          <span>MIT License · kokotable</span>
          <span>
            <a href={REPO} target="_blank" rel="noreferrer">GitHub</a> · <a href={NPM} target="_blank" rel="noreferrer">npm</a> ·{" "}
            <a href={`${REPO}/blob/master/CHANGELOG.md`} target="_blank" rel="noreferrer">CHANGELOG</a>
          </span>
        </div>
      </footer>
    </>
  );
}
