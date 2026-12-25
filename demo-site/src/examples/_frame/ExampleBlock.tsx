import { useMediaQuery } from "../../kits";
import { docHref } from "../../links";
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Tabs } from "radix-ui";
import { writeClipboard } from "../../code/render";
import { useExampleCode } from "../../code/useExampleCode";
import { flushSync } from "react-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { pivotParamKey, type SearchState } from "kokotable/engine";
import { KokoHeadlessProvider } from "kokotable/renderers/core";
import type { DemoResource, ExampleMode, ExampleControlValues, ExampleProps } from "../_shared/contract";
import { BACKEND_LABEL, configuredBackends, DEMO_APIS, RENDERER_LABEL, SITE_MODE_LABEL as MODE_LABEL, SERVER_GUIDE, STATIC_SITE, exampleResetHint, resetExampleSettings, setSiteMode, useDemoSettings, useSiteMode } from "../../siteMode";
import { ControlBar, effectiveControls, initialControls, remountKeyOf } from "./controls";
import { formatBytes, formatMs, formatReceived, isWakeError, useAllRows } from "./api";
import { toAppCode } from "./appCode";
import "./appearance.css";
import "./frame.css";
import { Code, ModelPanel, RequestPanel, ResponsePanel, SqlPanel, UrlPanel } from "./panels";
import { serverCode } from "../../serverFiles";
import { ServerCodePanel } from "./serverCode";
import { cachedResult, createRecorder, useLive, useRecords, type LiveState, type Recorder, type RequestRecord } from "./recorder";
import { ExampleFrame, carryOf, type ExampleFrameValue } from "./table";
import { EXAMPLE_NAMES, hasExample, loadExample, loadExampleSource, type ExampleModule } from "./registry";
import { LandingCode } from "../landing/LandingCode";

/** 실습(`real/Analysis`)의 표본 · 피벗 조회만 쓴다 — 표는 react-query 없이 받고, 깨우는 재시도는 예제의 조회 함수가 한다(`retryWake`) */
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } });

const Practice = lazy(() => import("../real/Practice"));
const OwnData = lazy(() => import("../quick/own-data.example").then(({ OwnData }) => ({ default: OwnData })));

/** 이만큼 넘게 걸리면 서버가 자다 깨는 중이라고 알린다 */
const SLOW_MS = 1500;

/** 안내서 글의 `<!-- example: <guide>/<name> -->` 자리에 끼워지는 것 */
export default function ExampleMount({ name }: { name: string }) {
  const { density } = useDemoSettings();
  // 내 데이터는 브라우저에서만 다룬다. 데모 서버가 없는 곳에서도 열 수 있어야 한다.
  const example = name === "quick/own-data"
    ? <Suspense fallback={<p role="status">예제를 불러오는 중…</p>}><OwnData /></Suspense>
    : name === "real/seoul" || name === "real/music"
    ? <Suspense fallback={<p role="status">실습을 불러오는 중…</p>}><Practice key={name} sales={name === "real/seoul"} /></Suspense>
    : <ShopExample key={name} name={name} />;
  return (
    <QueryClientProvider client={queryClient}>
      <KokoHeadlessProvider defaults={density ? { density } : undefined}>
        {example}
      </KokoHeadlessProvider>
    </QueryClientProvider>
  );
}

function ShopExample({ name }: { name: string }) {
  const [loaded, setLoaded] = useState<{ mod: ExampleModule; source: string } | "loading" | "missing" | Error>("loading");
  useEffect(() => {
    let cancelled = false;
    setLoaded("loading");
    Promise.all([loadExample(name), loadExampleSource(name)])
      .then(([mod, source]) => !cancelled && setLoaded({ mod, source }))
      // 파일은 있는데 못 받았거나(배포 뒤 옛 묶음 이름) 모듈이 던졌으면 '없음' 이 아니라 그 오류를 보인다
      .catch((error: Error) => !cancelled && setLoaded(hasExample(name) ? error : "missing"));
    return () => {
      cancelled = true;
    };
  }, [name]);

  if (loaded === "loading") return <div className="ex ex-placeholder">예제 <code>{name}</code> 을 불러오는 중…</div>;
  if (loaded instanceof Error) {
    return (
      <div className="ex ex-missing" role="alert">
        <strong>예제를 불러오지 못했습니다</strong> — <code>{name}</code>
        <p>{loaded.message}</p>
      </div>
    );
  }
  if (loaded === "missing") {
    return (
      <div className="ex ex-missing" role="alert">
        <strong>예제를 찾을 수 없음</strong> — <code>{name}</code>
        <p>
          <code>demo-site/src/examples/{name}.example.tsx</code> 가 없습니다. 있는 예제:{" "}
          {EXAMPLE_NAMES.length ? EXAMPLE_NAMES.map((n) => <code key={n}>{n}</code>).reduce<React.ReactNode[]>((acc, el, i) => (i ? [...acc, " · ", el] : [el]), []) : "없음"}
        </p>
      </div>
    );
  }
  return <ExampleBlock name={name} mod={loaded.mod} source={loaded.source} />;
}

/** 표에서 고치는 예제 — 서버 코드 탭이 저장하는 코드도 보인다 */
const EDITS = /\bon(?:Commit|Save|Create|Delete)\b/;

type Tab = "code" | "request" | "sql" | "response" | "model" | "server" | "url";
const TABS: Array<[Tab, string]> = [
  ["request", "요청"],
  ["sql", "SQL"],
  ["response", "응답"],
  ["model", "데이터 모델"],
  ["server", "서버 코드"],
  ["url", "URL"],
  ["code", "예제 파일 원본"],
];

function examplePosition(frame: HTMLElement) {
  // 전체화면에서 스크롤 범위가 줄어들면 브라우저가 표와 코드의 끝 위치를 당겨 버린다.
  const panes = frame.querySelectorAll<HTMLElement>(".MuiTableContainer-root, .ex-live div:has(> table), .ex-panel, .ex-code, .ld-example-code pre");
  const offsets = Array.from(panes).filter((el) => el.scrollLeft || el.scrollTop)
    .map((el) => ({ el, left: el.scrollLeft, top: el.scrollTop }));
  return { height: frame.getBoundingClientRect().height, left: window.scrollX, top: window.scrollY, offsets };
}

export function useExampleFullscreen(ref: React.RefObject<HTMLElement | null>) {
  const [screen, setScreen] = useState<ReturnType<typeof examplePosition> | null>(null);
  const previousScreen = useRef<typeof screen>(null);
  const button = useRef<HTMLButtonElement>(null);
  const toggle = () => {
    // 글에서 차지하던 높이를 남겨 아래 예제가 갑자기 화면에 들어와 요청을 보내지 않게 한다.
    setScreen(screen ? null : examplePosition(ref.current!));
  };

  useLayoutEffect(() => {
    const previous = previousScreen.current;
    previousScreen.current = screen;
    if (!screen) {
      // 정리 중에는 React가 포커스를 다시 옮길 수 있어, 같은 예제가 닫힌 상태로 그려진 뒤에만 돌려준다.
      if (previous && button.current?.isConnected) {
        button.current.focus({ preventScroll: true });
        for (const { el, left, top } of previous.offsets) el.scrollTo({ left, top, behavior: "instant" });
        window.scrollTo({ left: previous.left, top: previous.top, behavior: "instant" });
      }
      return;
    }
    const frame = ref.current!;
    const trigger = button.current!;
    // 문서 안의 형제만 잠근다. 뒤에 body로 열리는 메뉴 포털은 자체 포커스와 Escape 처리를 쓴다.
    const locked: HTMLElement[] = [];
    for (let node: HTMLElement | null = frame; node?.parentElement && node.parentElement !== document.body; node = node.parentElement) {
      for (const sibling of Array.from(node.parentElement.children)) {
        if (sibling !== node && sibling instanceof HTMLElement && !sibling.inert) {
          sibling.inert = true;
          locked.push(sibling);
        }
      }
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" && event.key !== "Tab") return;
      if (event.defaultPrevented || event.isComposing || frame.closest('[aria-hidden="true"]')) return;
      if (event.target instanceof Element && event.target !== document.body && !frame.contains(event.target)) return;
      if (event.key === "Escape") {
        if (!event.repeat) {
          event.preventDefault();
          setScreen(null);
        }
        return;
      }
      const stops = Array.from(frame.querySelectorAll<HTMLElement>("button, a[href], input, select, textarea, summary, [tabindex]"));
      const tabbable = (el: HTMLElement) => el.tabIndex >= 0 && !el.matches(":disabled") && !el.closest("[inert]") && el.getClientRects().length > 0;
      const first = stops.find(tabbable);
      const last = stops.reverse().find(tabbable);
      if (first && last && (event.target === document.body || event.target === (event.shiftKey ? first : last))) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    };
    document.addEventListener("keydown", onKey);
    trigger.focus({ preventScroll: true });
    return () => {
      document.removeEventListener("keydown", onKey);
      for (const el of locked) el.inert = false;
    };
  }, [ref, screen]);
  return { screen, button, toggle };
}

/** 모드를 바꾸거나 컨트롤로 다시 띄울 때 앞 표에서 들고 가는 것 — 사람이 걸어 둔 조건 */
interface Carry {
  state: Partial<SearchState>;
  /** 처음 띄운 표의 시작 조건 — 다시 띄운 주문 데모 · 피벗의 '초기화'가 들고 온 조건이 아니라 이리로 간다 */
  resetTo?: SearchState;
  /** 고쳐 두고 아직 걸지 않은 조건 — 모드 · 서버를 바꿔도 입력칸에 남는다(컨트롤로 다시 띄울 때는 버린다) */
  draft?: SearchState;
  pending?: boolean;
}

function transfer(live: LiveState | null, previous: Carry | undefined, control: boolean): Carry | undefined {
  const state = live?.params ?? previous?.state;
  if (!state) return;
  const resetTo = live?.resetTo ?? previous?.resetTo;
  if (control) return { state: keepConditions(state), resetTo };
  return live ? { state, resetTo, draft: live.draft, pending: live.pending } : previous;
}

function ExampleBlock({ name, mod, source }: { name: string; mod: ExampleModule; source: string }) {
  const { meta } = mod;
  const { modes } = meta;
  const hasBoth = modes.includes("client") && modes.includes("server");
  const compare = Boolean(meta.compare) && hasBoth && !STATIC_SITE;
  const siteMode = useSiteMode();
  // 서버 없이 올린 사이트에서도 서버 모드 전용 예제를 눌러 볼 수 있게 브라우저가 대신 답한다(recorder)
  const simulated = STATIC_SITE && !modes.includes("client") && !meta.backendOnly;
  const mode = meta.local ? "client" : simulated ? "server" : siteMode;
  const settings = useDemoSettings();
  const { backend, renderer, density, spacing, striped, lines, searchMode, batchSize } = settings;
  const api = DEMO_APIS[backend];
  const supported = modes.includes(mode) && (meta.local || !!api);
  const [panelSide, setPanelSide] = useState<ExampleMode>("server");
  const [view, setView] = useState<Tab | "live" | "app">("live");
  const [revision, setRevision] = useState(0);
  const liveRegion = useRef<HTMLDivElement>(null);
  const clientRegion = useRef<HTMLDivElement>(null);
  const ownControls = mod.controls;
  const [local, setOpts] = useState<ExampleControlValues>(() => initialControls(ownControls));
  const opts = useMemo(
    () => effectiveControls(ownControls, { ...local, searchMode }, { searchMode, mode }),
    [local, ownControls, mode, searchMode],
  );
  const controls = ownControls;
  // `remount` 컨트롤이 바뀌면 표를 새로 띄운다(정의의 initial 은 처음에만 읽히므로)
  const remountKey = remountKeyOf(ownControls, opts);
  // 요청 · SQL · 응답 탭이 함께 보는 고른 요청 — 모드마다
  const [picked, setPicked] = useState<Record<ExampleMode, number | null>>({ client: null, server: null });
  const recorders = useMemo(
    () => ({ client: createRecorder(meta.resource, api), server: createRecorder(meta.resource, api) }),
    [meta.resource, api, revision],
  );
  const [carry, setCarry] = useState<Partial<Record<ExampleMode, Carry>>>({});
  const [shown, setShown] = useState({ mode, remountKey, opts, recorders, supported, revision });
  const [clientStarted, setClientStarted] = useState(false);
  const narrow = useMediaQuery("(max-width: 1000px)");
  const ref = useRef<HTMLElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const { screen, button, toggle } = useExampleFullscreen(ref);
  const [duplicateTry, setDuplicateTry] = useState(false);
  useLayoutEffect(() => {
    // 글이 바로 아래에 '해 볼 것'을 적었으면 같은 안내를 두 번 보이지 않는다
    const next = ref.current?.closest(".ex-mount")?.nextElementSibling;
    setDuplicateTry(Boolean(next?.textContent?.trim().startsWith("해 볼 것")));
  }, [meta.try]);
  // 클라이언트 모드로 여는 예제는 화면에 다가올 때 전체 행을 받는다(아래쪽 예제가 쪽을 열자마자 받지 않게)
  const seen = useSeen(ref);
  const startsClient = !meta.local && !compare && mode === "client";
  const live = !startsClient || seen;

  const side = compare ? panelSide : mode;
  const app = useMemo(() => supported ? toAppCode(source, side, meta.resource, meta.features, { values: opts, controls }, { api, renderer, density, spacing, striped, lines, searchMode, batchSize }) : null,
    [supported, source, side, meta, opts, controls, api, renderer, density, spacing, striped, lines, searchMode, batchSize]);
  useExampleCode(ref, app ?? "");
  const pageName = app?.match(/^export function (\w+Page)\(/m)?.[1];
  // 사용 부분 — 열 선언 아래 표 컴포넌트부터
  const definition = app?.search(/^function \w+Table\(/m);
  const usage = app && definition !== undefined && definition > 0 ? app.slice(definition) : undefined;
  const clientActive = compare ? clientStarted : mode === "client";
  const all = useAllRows(meta.resource, !meta.local && supported && clientActive && live);
  // URL 탭은 정의에 urlSync 가 있는 예제에만
  const hasUrl = Boolean(useLive(recorders[side])?.url);
  const tabs = TABS.filter(([t]) => (t !== "url" || hasUrl) && (t !== "server" || serverCode(settings).available) && !(meta.local && (t === "model" || t === "server" || t === "sql")));
  const tab = view === "app" ? (app ? view : "live") : tabs.some(([t]) => t === view) ? view : "live";
  const pick = (m: ExampleMode) => ({ seq: picked[m], onPick: (seq: number) => setPicked((p) => ({ ...p, [m]: p[m] === seq ? null : seq })) });
  // 렌더 중에 앞 표의 조건을 집는다 — 새 표가 처음부터 그 조건으로 뜨게(효과에서 하면 빈 조건으로 한 번 뜬다)
  if ((!compare && shown.mode !== mode) || shown.remountKey !== remountKey || shown.recorders !== recorders || supported !== shown.supported) {
    const control = shown.remountKey !== remountKey;
    const reset = shown.revision !== revision || ownControls?.some((c) => c.resetConditions && shown.opts[c.key] !== opts[c.key]);
    const next: typeof carry = {};
    for (const target of compare ? modes : [mode]) {
      const from = compare ? target : shown.mode;
      const last = shown.supported ? shown.recorders[from].live : null;
      if (!reset) next[target] = transfer(last, carry[from], control);
    }
    if (shown.recorders !== recorders) setPicked({ client: null, server: null });
    setCarry(next);
    setShown({ mode, remountKey, opts, recorders, supported, revision });
  }

  const changeView = (change: () => void) => {
    flushSync(change);
    const next = liveRegion.current ?? ref.current?.querySelector<HTMLButtonElement>(".exf-details button");
    next?.focus({ preventScroll: true });
  };
  const content = !supported ? (
    <div className="exf-details" role="status">
      <strong>{meta.title}</strong>
      {!api && <p>{BACKEND_LABEL[backend]} 데모 서버 주소가 설정되지 않았습니다. {configuredBackends.length > 1 ? "데모 설정에서 연결할 서버를 고르세요." : "데모 서버를 켜고 주소를 확인하세요."}</p>}
      {!modes.includes(mode) && (
        <p>
          {meta.title} 예제는 {modes[0] === "server" ? "서버의 요청·응답을 사용하므로" : "전체 행을 브라우저에서 처리하므로"} {MODE_LABEL[modes[0]!]}에서만 실행됩니다.{" "}
          {STATIC_SITE
            ? <>데모 서버를 내 컴퓨터에서 켜면 볼 수 있습니다. <a href={docHref(...SERVER_GUIDE)}>켜는 법</a></>
            : <button type="button" className="ex-btn" onClick={() => changeView(() => setSiteMode(modes[0]!))}>{MODE_LABEL[modes[0]!]}로 전환</button>}
        </p>
      )}

    </div>
  ) : (
    <>
      {/* 모드 · 백엔드 · 키트는 페이지 맨 위에 늘 보이므로 여기서 되풀이하지 않는다 */}
      {(compare || (meta.try && !duplicateTry)) && <div className="exf-details">
        {meta.try && !duplicateTry && <p className="ex-try">{meta.try}</p>}
        {compare && <span className="exf-carry">
          {narrow
            ? "아래 ‘클라이언트 표’와 ‘서버 표’는 이 예제에서 볼 표만 바꿉니다. 상단 모드와 두 표의 조회 조건은 그대로입니다."
            : "두 표를 나란히 비교합니다. 위에서 어느 표의 코드와 요청을 볼지 고르세요. 상단 모드는 바뀌지 않습니다."}
        </span>}
      </div>}

      <div ref={liveRegion} tabIndex={-1} role="region" aria-label={`${meta.title} 실행 결과`}
        className="ex-live koko-demo shop-shadcn" data-spacing={spacing} data-striped={striped} data-lines={lines} data-renderer={opts.htmlTable ? "html" : renderer}>
        {!live && (
          <div className="exf-wait">화면에 다가오면 띄웁니다 — 이 예제는 클라이언트 모드라 처음에 <code>GET /{meta.resource}/all</code> 로 행을 전부 받습니다.</div>
        )}
        {compare && (
          <>
            <CompareSummary resource={meta.resource} recorders={recorders} clientStarted={clientStarted} />
            {narrow && (
              <div className="seg exf-narrow-pick" role="tablist" aria-label="이 예제에서 볼 표">
                {modes.map((m) => (
                  <button key={m} type="button" role="tab" aria-selected={panelSide === m} className={panelSide === m ? "on" : ""} onClick={() => setPanelSide(m)}>
                    {m === "client" ? "클라이언트 표" : "서버 표"}
                  </button>
                ))}
              </div>
            )}
            <div className={`exf-compare${narrow ? " narrow" : ""}`}>
              {modes.map((m) => (
                <div key={m} className={narrow && m !== panelSide ? "exf-hidden" : undefined}
                  ref={m === "client" ? clientRegion : undefined} role="group" aria-label={`${MODE_LABEL[m]} 결과`} tabIndex={-1}>
                  {m === "client" && !clientStarted
                    ? <StartClient resource={meta.resource} onStart={() => {
                        setClientStarted(true);
                        clientRegion.current?.focus({ preventScroll: true });
                      }} />
                    : <LiveSide key={`${revision}:${backend}:${remountKey}`} mod={mod} mode={m} recorder={recorders[m]} opts={opts} compare carry={carry[m]} />}
                </div>
              ))}
            </div>
          </>
        )}
        {meta.local && (
          <LiveTable key={`${revision}:${remountKey}`} mod={mod} mode="client" recorder={recorders.client} opts={opts} rows={NO_ROWS} loading={false} compare={false} />
        )}
        {!meta.local && live && !compare && (
          <LiveSide key={`${revision}:${backend}:${mode}:${remountKey}`} mod={mod} mode={mode} recorder={recorders[mode]} opts={opts} carry={carry[mode]} />
        )}
      </div>

    </>
  );

  return (
    <section ref={ref} className={`ex${compare ? " ex-wide" : ""}`} data-example={name} data-renderer={renderer} data-mode={compare ? "compare" : mode} style={{ height: screen?.height }}>
      <div className="exf-view" role={screen ? "dialog" : undefined} aria-modal={screen ? true : undefined} aria-label={screen ? meta.title : undefined}>
        {supported && <div className="ex-head">
          <div className="exf-actions">
            {name === "landing/orders" && <button type="button" className="exf-jump" onClick={() => {
              liveRegion.current?.focus({ preventScroll: true });
              liveRegion.current?.scrollIntoView({ block: "start", behavior: "instant" });
            }}>표로 건너뛰기</button>}
            <button type="button" className="ex-btn exf-fullscreen" ref={button} aria-haspopup={screen ? undefined : "dialog"} onClick={toggle}>
              <span aria-hidden="true">{screen ? "↙" : "↗"}</span>
              {screen ? "전체화면 종료" : "전체화면"}
            </button>
            {app && <button type="button" className="ex-btn exf-reset-all" title={exampleResetHint} onClick={() => {
              // 다시 띄운 표가 초기값보다 먼저 읽는 URL 조건도 이 표의 것만 지운다.
              const key = recorders[side].live?.url?.paramKey;
              if (key) {
                const url = new URL(window.location.href);
                url.searchParams.delete(key);
                url.searchParams.delete(pivotParamKey(key));
                window.history.replaceState(window.history.state, "", url);
              }
              setOpts(initialControls(ownControls));
              setRevision((value) => value + 1);
              resetExampleSettings();
            }}>초기화</button>}
          </div>
        </div>}
        <div className="exf-body" ref={body} tabIndex={screen ? 0 : undefined}>
          {supported && controls?.length ? <ControlBar controls={controls} values={local} onChange={setOpts} env={{ searchMode, mode: side }} /> : null}
          {!supported ? content : (
            <Tabs.Root className="ex-inspector" activationMode="manual" value={tab} onValueChange={value => setView(value as Tab)}>
              <div className="ld-example-tabs" role="group" aria-label="예제 보기">
                <button type="button" aria-pressed={tab === "live"} onClick={() => setView("live")}>예제 실행</button>
                {app && <button type="button" aria-pressed={tab === "app"} onClick={() => setView("app")}>코드 보기</button>}
                <Tabs.List aria-label="예제 들여다보기">
                  {tabs.map(([t, label]) => <Tabs.Trigger key={t} value={t}>{label}</Tabs.Trigger>)}
                </Tabs.List>
                {compare && tab !== "model" && tab !== "server" && (!narrow || tab !== "live") && (
                  <span className="ex-side-pick">
                    {modes.map((m) => (
                      <button key={m} type="button" aria-pressed={panelSide === m} className={panelSide === m ? "on" : ""} onClick={() => setPanelSide(m)}>
                        {m === "client" ? "클라이언트 표 상세" : "서버 표 상세"}
                      </button>
                    ))}
                  </span>
                )}
              </div>
              <section className="ld-example" aria-label={meta.title}>
                {/* 실행 화면이 계속 높이를 정한다. 탭을 바꿔도 표의 선택과 가로 스크롤은 그대로 둔다. */}
                <div className="ld-example-live" inert={tab !== "live"}>{content}</div>
                {tab === "app" && app && (name === "landing/orders" && api
                  ? <LandingCode mode={side} renderer={renderer} api={api} opts={opts}
                      note={<>{RENDERER_LABEL[renderer]} · {BACKEND_LABEL[backend]} · {MODE_LABEL[side]}</>} />
                  : <AppPanel fileName={`${pageName ?? "TablePage"}.tsx`} source={app} usage={usage} />)}
                {tabs.map(([t]) => t === tab && (
                  <Tabs.Content key={t} value={t} className="ex-panel">
                    {t === "code" && <>
                      <p className="ex-note">이 파일은 문서 예제의 원본입니다. 앱용 파일은 ‘코드 보기’에서 복사하세요.</p>
                      <Code code={source} language="tsx" lineNumbers />
                    </>}
                    {t === "request" && <RequestPanel recorder={recorders[side]} mode={side} picked={pick(side)} />}
                    {t === "sql" && <SqlPanel recorder={recorders[side]} mode={side} picked={pick(side)} />}
                    {t === "response" && <ResponsePanel recorder={recorders[side]} mode={side} resource={meta.resource} clientState={all.value} picked={pick(side)} />}
                    {t === "model" && <ModelPanel resource={meta.resource} />}
                    {t === "server" && <ServerCodePanel resource={meta.resource} edits={EDITS.test(source)} />}
                    {t === "url" && <UrlPanel recorder={recorders[side]} />}
                  </Tabs.Content>
                ))}
              </section>
            </Tabs.Root>
          )}
        </div>
      </div>
    </section>
  );
}

/** 사용 예만 보고 있어도 복사 단추는 실행에 필요한 파일 전체를 가져간다. */
function AppPanel({ fileName, source, usage }: { fileName: string; source: string; usage?: string }) {
  const [whole, setWhole] = useState(false);
  const [feedback, setFeedback] = useState("");
  const copy = async () => {
    const ok = await writeClipboard(source);
    if (!ok) setWhole(true);
    setFeedback(ok ? "복사했습니다." : "복사가 차단됐습니다. 아래 내용을 직접 복사하세요.");
  };
  return (
    <div className="ld-example-code">
      <div className="ld-example-codebar">
        <strong>{fileName}</strong>
        {usage && <div role="group" aria-label="표시할 코드">
          <button type="button" aria-pressed={!whole} onClick={() => setWhole(false)}>사용 부분</button>
          <button type="button" aria-pressed={whole} onClick={() => setWhole(true)}>전체 파일</button>
        </div>}
        <button type="button" onClick={copy} onBlur={() => setFeedback("")}>파일 전체 복사</button>
      </div>
      <div role="status">{feedback}</div>
      <pre tabIndex={0} key={String(whole)} onKeyDown={event => {
        // 표가 화면보다 길어 코드 끝까지 내렸어도 마지막 줄이 창 밖에 있을 수 있다.
        if (event.key === "End" || event.key === "Home") {
          event.currentTarget.scrollIntoView({ block: event.key === "End" ? "end" : "start", behavior: "instant" });
        }
      }}><code>{usage && !whole ? usage : source}</code></pre>
    </div>
  );
}

function StartClient({ resource, onStart }: { resource: DemoResource; onStart: () => void }) {
  const { state } = useAllRows(resource, false).value;
  return (
    <div className="ex-side">
      <p className="ex-stats"><span className="ex-mode client">클라이언트 표</span>열기 전</p>
      <div className="exf-start">
        <p>
          같은 백엔드의 주문 예제는 <code>GET /{resource}/all</code> 응답을 함께 씁니다.
          상단이 클라이언트 모드라면 스크롤만 해도 다른 예제가 먼저 요청할 수 있습니다.
        </p>
        <button type="button" className="ex-btn" onClick={onStart}>
          {state === "ok" ? "공유한 행으로 표 열기" : state === "loading" ? "받는 중인 행으로 표 열기" : "전체 행을 받아 띄우기"}
        </button>
      </div>
    </div>
  );
}

/** 견주기 요약 — 두 모드가 받은 양 · 시간 · 요청 수를 한 줄씩. 좁은 화면에서 한쪽만 보여도 비교가 남는다 */
function CompareSummary({ resource, recorders, clientStarted }: {
  resource: DemoResource;
  recorders: Record<ExampleMode, Recorder>;
  clientStarted: boolean;
}) {
  const server = useRecords(recorders.server);
  const all = useAllRows(resource, false).value;
  const ok = server.filter((r) => r.state === "ok");
  const serverBytes = ok.reduce((sum, r) => sum + (r.bytes ?? 0), 0);
  const last = server[0];
  const clientStatus = all.state === "error" ? all.error.message
    : clientStarted ? "전체 행을 받는 중…"
    : all.state === "ok" ? "다른 예제가 받은 행을 쓸 수 있습니다. 이 표의 추가 요청 0회"
    : all.state === "loading" ? "다른 예제가 전체 행을 받는 중입니다."
    : "아직 요청하지 않음 · 클라이언트 표에서 시작하세요.";
  return (
    <table className="exf-summary">
      <thead>
        <tr><th /><th>받은 양</th><th>시간</th><th>요청</th></tr>
      </thead>
      <tbody>
        <tr>
          <th><span className="ex-mode client">클라이언트</span></th>
          {clientStarted && all.state === "ok" ? (
            <>
              <td>공유 응답 {formatReceived(all.value)}</td>
              <td>공유 응답 시간 {formatMs(all.value.ms)}</td>
              <td>필터·정렬 시 추가 요청 없음</td>
            </>
          ) : (
            <td colSpan={3}>{clientStatus}</td>
          )}
        </tr>
        <tr>
          <th><span className="ex-mode server">서버</span></th>
          {last?.state === "ok" ? (
            <>
              <td>{formatBytes(serverBytes)} — 지금까지 {ok.length}번 합</td>
              <td>마지막 {formatMs(last.ms ?? 0)}</td>
              <td>{server[0]?.seq ?? 0}번 — 조건을 바꿀 때마다</td>
            </>
          ) : (
            <td colSpan={3}>{last?.error ?? "요청을 보내는 중…"}</td>
          )}
        </tr>
      </tbody>
    </table>
  );
}

/** 한 번 화면 가까이 온 적이 있는가 */
function useSeen(ref: React.RefObject<HTMLElement | null>): boolean {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (seen) return;
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setSeen(true);
      return;
    }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        setSeen(true);
        io.disconnect();
      }
    }, { rootMargin: "300px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [ref, seen]);
  return seen;
}

const NO_ROWS: never[] = [];

/** 모드 하나의 표 — 숫자 줄 · 깨우는 중/실패 알림 · 표 */
function LiveSide({ mod, mode, recorder, opts, compare = false, carry }: { mod: ExampleModule; mode: ExampleMode; recorder: Recorder; opts: ExampleControlValues; compare?: boolean; carry?: Carry }) {
  const { meta } = mod;
  const all = useAllRows(meta.resource, mode === "client");
  const slow = useSlow(all.value.state === "loading" ? all.value.startedAt : undefined);

  let body: React.ReactNode;
  if (mode === "client" && all.value.state === "error") {
    body = <WakeFailed message={all.value.error.message} onRetry={all.retry} />;
  } else {
    const loading = mode === "client" && all.value.state !== "ok";
    const rows = mode === "client" && all.value.state === "ok" ? all.value.value.body : NO_ROWS;
    body = (
      <>
        {mode === "client" && all.value.state === "loading" && (slow || all.value.attempt > 1) && <Waking />}
        <LiveTable
          mod={mod}
          mode={mode}
          recorder={recorder}
          opts={opts}
          rows={rows}
          loading={loading}
          title={compare ? MODE_LABEL[mode] : undefined}
          compare={compare}
          carry={carry}
        />
      </>
    );
  }
  return (
    <div className="ex-side">
      <Stats mode={mode} recorder={recorder} resource={meta.resource} pivot={meta.pivot} />
      {body}
    </div>
  );
}

function LiveTable({ mod, mode, recorder, opts, rows, loading, title, compare, carry }: {
  mod: ExampleModule;
  mode: ExampleMode;
  recorder: Recorder;
  opts: ExampleControlValues;
  rows: unknown[];
  loading: boolean;
  title?: string;
  compare: boolean;
  carry?: Carry;
}) {
  const Example = mod.default;
  const { searchMode, batchSize, groupedMode } = useDemoSettings();
  const mobile = useMediaQuery("(max-width: 760px)");
  // 서버 모드는 기록하며 묻는 함수, 클라이언트 모드는 같은 백엔드에서 받아 둔 행(받는 동안은 undefined)
  const source = useMemo(
    () => (mode === "server" ? { getRows: recorder.getRows } : { rows: loading ? undefined : rows }),
    [mode, recorder, rows, loading],
  );
  const frame = useMemo((): ExampleFrameValue => ({
    recorder,
    local: Boolean(mod.meta.local),
    keySuffix: compare ? mode : undefined,
    carry: carryOf(carry?.state),
    resetTo: carry?.resetTo,
    draft: carry?.draft,
    pending: carry?.pending,
    keepStart: Boolean(mod.meta.pivot),
    screen: {
      title,
      layoutProps: { collapsible: mobile },
    },
    features: mod.meta.features,
    // 그룹핑 안내서에서 묶기를 끄면 묶기 프리셋도 감춘다.
    presets: mod.meta.features?.includes("presets") && opts.grouping !== false && opts.presets !== false ? mod.presets ?? [] : undefined,
  }), [recorder, mod, compare, mode, carry, title, mobile, opts.grouping, opts.presets]);
  // 데모 설정 — 필터 적용 · 그룹 열 배치 · 그룹 더 보기는 앱 기본값으로 깐다(예제가 적으면 예제 것이 이긴다)
  const defaults = useMemo(() => ({
    apply: searchMode === "auto" ? "instant" as const : "button" as const,
    groupedColumnMode: groupedMode,
    ...(batchSize !== "page" ? { groupBatchSize: batchSize } : {}),
    ...mod.defaults?.(opts),
  }), [searchMode, groupedMode, batchSize, mod, opts]);

  const live = useLive(recorder);
  const records = useRecords(recorder);
  const pending = records.find((r) => r.state === "pending");
  const slow = useSlow(pending?.startedAt);
  const failed = live?.error;
  // 마지막 요청이 깨는 중의 실패이고 표가 아직 받는 중이면 조회 함수(`retryWake`)가 다시 보내려고 기다리는 중이다
  // 표의 요청이 나가 있을 때만 — 내보내기 · 묶음 펼치기 같은 다른 요청의 실패로 알림이 남지 않게
  const retrying = Boolean(live?.fetching) && records[0]?.state === "error" && Boolean(records[0].wake);
  const wake = failed && isWakeError(failed);

  return (
    <>
      {wake && <WakeFailed message={failed.message} onRetry={() => live?.refetch?.()} />}
      {!failed && ((pending && slow) || retrying) && <Waking />}
      <div className="shop-table">
        <KokoHeadlessProvider defaults={defaults}>
          <ExampleFrame.Provider value={frame}>
            <Example source={source as ExampleProps<unknown>["source"]} opts={opts} />
          </ExampleFrame.Provider>
        </KokoHeadlessProvider>
      </div>
    </>
  );
}

/** 컨트롤로 표를 새로 띄울 때 들고 가는 것 — 사람이 걸어 둔 조건만 */
export function keepConditions(params: Partial<SearchState>): Partial<SearchState> {
  return {
    columnFilters: params.columnFilters,
    columnFilterFns: params.columnFilterFns,
    globalFilter: params.globalFilter,
    sorting: params.sorting,
    ...(params.virtualColumns && { virtualColumns: params.virtualColumns, virtualColumnNames: params.virtualColumnNames }),
  };
}

/** `since` 부터 SLOW_MS 가 지났는가 */
function useSlow(since: number | undefined): boolean {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    if (since === undefined) return;
    const left = SLOW_MS - (performance.now() - since);
    if (left <= 0) {
      setSlow(true);
      return;
    }
    const timer = setTimeout(() => setSlow(true), left);
    return () => clearTimeout(timer);
  }, [since]);
  return slow;
}

function Waking() {
  return (
    <div className="ex-waking" role="status">
      <span className="ex-spinner" aria-hidden /> 데모 서버의 응답을 기다리고 있습니다.
    </div>
  );
}

function WakeFailed({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { backend } = useDemoSettings();
  return (
    <div className="ex-alert" role="alert">
      <strong>{BACKEND_LABEL[backend]} 데모 요청이 실패했습니다.</strong>
      <span className="ex-detail">{message} ({DEMO_APIS[backend]})</span>
      <button type="button" className="ex-btn" onClick={onRetry}>다시 시도</button>
    </div>
  );
}

/** 숫자 줄 — 서버 모드는 요청마다 받은 크기 · 시간, 클라이언트 모드는 처음 한 번 받은 전체 행의 크기 · 시간 */
function Stats({ mode, recorder, resource, pivot }: { mode: ExampleMode; recorder: Recorder; resource: DemoResource; pivot?: boolean }) {
  const records = useRecords(recorder);
  const cached = cachedResult(records, useLive(recorder));
  const all = useAllRows(resource, mode === "client");
  if (mode === "client") {
    const v = all.value;
    return (
      <p className="ex-stats" role="status">
        {v.state === "ok" && (
          <>
            <code>GET /{resource}/all</code> <b>{formatReceived(v.value)}</b> · <b>{formatMs(v.value.ms)}</b> ·{" "}
            {v.value.body.length.toLocaleString()}행<span className="ex-stats-more"> — 그 뒤 조작은 요청 없이 브라우저가 계산</span>
          </>
        )}
        {v.state === "error" && "전체 행을 받지 못했습니다"}
        {(v.state === "idle" || v.state === "loading") && <>전체 행을 받는 중… <code>GET /{resource}/all</code></>}
      </p>
    );
  }
  const done = records[0];
  const scope = pivot && <span className="ex-mode server">주문 목록만 · 교차표는 별도 조회</span>;
  if (cached) return <p className="ex-stats">{scope}캐시에서 표시 · {describeResponse(cached)} — 추가 요청 없음</p>;
  if (STATIC_SITE && done?.state === "ok") {
    return <p className="ex-stats">{scope}<span>요청 #{done.seq} · 서버가 없는 사이트라 브라우저가 대신 답했습니다 · {describeResponse(done)}</span></p>;
  }
  if (done?.state !== "ok") {
    return <p className="ex-stats">{done?.error ?? (done?.state === "aborted" ? "요청이 취소됐습니다" : "요청을 보내는 중…")}</p>;
  }
  // 표 자체의 요청(그룹 펼침이 아닌 것) — 펼친 뒤에도 표 전체의 숫자는 이것으로 말한다
  const main = records.find((r) => r.state === "ok" && !(r.request.groupExpansion?.path.length));
  return (
    <p className="ex-stats">
      {scope}
      {main && main !== done && <>표 #{main.seq} · {describeResponse(main)} · 그 뒤 </>}
      요청 #{done.seq} <b>{formatReceived({ bytes: done.bytes ?? 0, decodedBytes: done.decodedBytes })}</b> · <b>{formatMs(done.ms ?? 0)}</b>
      {done.response && <> · {describeResponse(done)}</>}
    </p>
  );
}

/**
 * 응답 하나가 무엇을 받았나 — 묶었으면 그룹 노드 페이지(`groups.nodes`, `data` 는 빔)와 그룹 안 행을 가른다.
 * 그룹 노드 조회의 `meta.total_count` 는 행 수가 아니라 그 레벨의 그룹 수다.
 */
function describeResponse(record: Pick<RequestRecord, "request" | "response">): React.ReactNode {
  const { request, response } = record;
  if (!response) return null;
  const total = response.meta?.total_count;
  const grouping = request.grouping ?? [];
  const path = request.groupExpansion?.path ?? [];
  const nodes = response.groups?.nodes;
  const where = path.map((p) => String(p.value)).join(" › ");
  const of = (n: number, unit: string) => <>{typeof total === "number" && `${total.toLocaleString()}${unit} 중 `}<b>{n.toLocaleString()}{unit}</b></>;
  if (grouping.length > 0 && nodes) {
    const level = grouping[path.length] ?? grouping[0];
    return path.length === 0
      ? <>최상위 그룹(<code>{level}</code>) {of(nodes.length, "개")}</>
      : <>‘{where}’ 펼침 → 하위 그룹(<code>{level}</code>) {of(nodes.length, "개")}</>;
  }
  if (grouping.length > 0 && path.length > 0) return <>‘{where}’ 펼침 → 그 그룹의 행 {of(response.data.length, "행")}</>;
  return <>조건에 맞는 {of(response.data.length, "행")}</>;
}
