import { Suspense, lazy, useEffect, useRef, useState, type ReactNode } from "react";
import {
  installed, configuredBackends, setSiteMode, BACKEND_LABEL, DEMO_APIS, DEMO_BATCH_SIZES, CODE_CONNECT_LABEL, CODE_DB_LABEL, CODE_SCOPE_LABEL, GROUPED_MODE_LABEL, RENDERER_LABEL, SEARCH_MODE_LABEL, THEME_LABEL,
  demoShareUrl, SERVER_GUIDE, STATIC_SITE, resetDemoSettings, updateDemoSettings, useDemoSettings, useSiteMode,
} from "./siteMode";
import { docHref } from "./links";
import { serverCode } from "./serverFiles";
import { choosePalette, PALETTES, useSiteTheme, type PaletteKey } from "./theme";

// 설정 창을 열 때만 미리보기와 예시 주문을 불러온다.
const DemoPreview = lazy(() => import("./DemoPreview"));

const backends = configuredBackends.map((key) => [key, BACKEND_LABEL[key]] as const);
const renderers = installed.map((key) => [key, RENDERER_LABEL[key]] as const);
const searchModes = (["auto", "button"] as const).map((key) => [key, SEARCH_MODE_LABEL[key]] as const);
const batchSizes = DEMO_BATCH_SIZES.map((n) => [n, `${n}행`] as const);
const groupedModes = (["reorder", "remove"] as const).map((key) => [key, GROUPED_MODE_LABEL[key]] as const);
const palettes = (Object.keys(PALETTES) as PaletteKey[]).map((key) => [key, PALETTES[key].name] as const);
const themes = (["system", "light", "dark"] as const).map((key) => [key, THEME_LABEL[key]] as const);
const unavailable = backends.filter(([key]) => !DEMO_APIS[key]).map(([, label]) => label);
const siteModes = (["server", "client"] as const).map((key) => [key, key === "server" ? "서버" : "클라이언트"] as const);
const densities = [["compact", "촘촘"], ["comfortable", "보통"], ["spacious", "넉넉"]] as const;
const spacings = [["tight", "좁게"], ["normal", "보통"], ["wide", "넓게"]] as const;
// 여백을 고르지 않으면 밀도가 정한 좌우 여백(8 · 12 · 16px)이라 그 단계가 체크된다
const SPACING_OF = { compact: "tight", comfortable: "normal", spacious: "wide" } as const;
const codeDbs = (["sqlite", "postgres"] as const).map((key) => [key, CODE_DB_LABEL[key]] as const);
const codeConnects = (["router", "route"] as const).map((key) => [key, CODE_CONNECT_LABEL[key]] as const);
const codeScopes = (["open", "scoped"] as const).map((key) => [key, CODE_SCOPE_LABEL[key]] as const);
const lineOptions = [["kit", "가로"], ["grid", "가로 · 세로"], ["none", "없음"]] as const;

function SettingChoices<T extends string | number>({ name, label, value, options, onChange, disabled, hint }: {
  name: string;
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
  disabled?: (value: T) => boolean;
  hint?: ReactNode;
}) {
  return (
    <fieldset aria-describedby={hint ? `${name}-hint` : undefined}>
      <legend>{label}</legend>
      <div className="demo-choices">
        {options.map(([key, text]) => (
          <label key={key}>
            <input type="radio" name={name} value={key} disabled={disabled?.(key)} checked={value === key} onChange={() => onChange(key)} />
            {text}
          </label>
        ))}
      </div>
      {hint && <p id={`${name}-hint`}>{hint}</p>}
    </fieldset>
  );
}

type Copied = { state: "done"; url: string } | { state: "failed"; attempt: number } | null;

/** 창 아래 — 기본값 복원과 설정 링크 복사. 창을 열 때마다 새로 띄워 지난 복사 결과를 남기지 않는다. */
function SettingsFoot() {
  // 설정을 바꾸면 링크를 다시 만든다 — 복사한 뒤 바꾼 설정이 '복사했습니다' 로 남지 않게
  useDemoSettings();
  useSiteMode();
  const url = demoShareUrl();
  const [copied, setCopied] = useState<Copied>(null);
  const field = useRef<HTMLInputElement>(null);
  const failed = copied?.state === "failed";
  const attempt = failed ? copied.attempt : 0;
  useEffect(() => {
    if (!attempt) return;
    field.current?.focus();
    field.current?.select();
  }, [attempt]);
  const copy = async () => {
    // 같은 결과가 되풀이돼도 화면 낭독기가 다시 읽도록 알림을 한 번 비운다
    setCopied(null);
    try {
      await navigator.clipboard.writeText(url);
      setCopied({ state: "done", url });
    } catch {
      // 권한 거부 · 보안 맥락 아님(http) · 클립보드 API 없음 모두 여기로 온다
      setCopied({ state: "failed", attempt: attempt + 1 });
    }
  };
  const message = copied?.state === "done"
    ? copied.url === url ? "설정 링크를 복사했습니다." : ""
    : failed ? "복사하지 못했습니다. 아래 주소를 선택해 복사하세요." : "";
  return (
    <>
      <div className="demo-settings-foot">
        <button type="button" onClick={() => resetDemoSettings()} aria-describedby="demo-reset-help">기본값 복원</button>
        <button type="button" onClick={copy} aria-describedby="demo-copy-help">설정 링크 복사</button>
      </div>
      <p id="demo-reset-help">표의 밀도 · 여백 · 구분선 · 줄무늬만 초기화합니다.</p>
      <p id="demo-copy-help">링크에는 지금 문서와 공통 설정만 담고 검색어 · 필터 · 선택 행 · 편집 초안은 담지 않습니다.</p>
      <p role="status" className="demo-copy-status">{message}</p>
      {failed && (
        <input
          ref={field} className="demo-copy-url" type="text" readOnly value={url} aria-label="설정 링크"
          onFocus={(e) => e.currentTarget.select()}
        />
      )}
    </>
  );
}

export function DemoSettings() {
  const settings = useDemoSettings();
  const { backend, renderer, density, spacing, striped, lines, theme, searchMode, batchSize, groupedMode } = settings;
  const code = serverCode(settings);
  const palette = useSiteTheme().key;
  const mode = useSiteMode();
  const [open, setOpen] = useState(false);
  const modeHint = STATIC_SITE
    ? "이 사이트의 예제는 브라우저에서 계산합니다. 서버 모드는 데모 서버를 내 컴퓨터에서 켜면 볼 수 있습니다."
    : mode === "client"
    ? "쇼핑몰은 서버에서 전체 행을 받습니다. 서울 아파트와 음악 차트는 표마다 최대 3,000행의 표본을 불러옵니다."
    : "조건을 적용할 때 선택한 서버에 요청합니다.";
  const backendHint = unavailable.length ? `${unavailable.join(" · ")} API 주소가 설정되지 않았습니다.` : undefined;
  const ready = !!DEMO_APIS[backend];
  const chipHint = ready ? modeHint : `${BACKEND_LABEL[backend]} API 주소가 설정되지 않았습니다. 데모 서버 주소를 확인하세요.`;
  const runtime = [mode === "server" ? "서버" : "클라이언트", ...(STATIC_SITE ? [] : [BACKEND_LABEL[backend]])];
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        className="demo-settings-open" type="button" ref={trigger} data-ready={ready}
        aria-haspopup="dialog" aria-controls="demo-settings" aria-expanded={open}
        aria-description={chipHint} title={`데모 설정 · 필터 적용 ${SEARCH_MODE_LABEL[searchMode]} · ${chipHint}`}
        onClick={() => {
          dialog.current?.showModal();
          setOpen(true);
        }}
      >
        <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden>
          <path d="M2 6h3m4 0h9M2 14h9m4 0h3" />
          <circle cx="7" cy="6" r="2" /><circle cx="13" cy="14" r="2" />
        </svg>
        <span className="sr-only">데모 설정 </span>
        <span className="demo-chip-value"><span className="demo-chip-runtime">{runtime.join(" · ")} · </span>{RENDERER_LABEL[renderer]}</span>
        {!ready && <>{" "}<span className="demo-chip-warn">API 미설정</span></>}
      </button>
      <dialog
        id="demo-settings" className="demo-settings" ref={dialog}
        aria-labelledby="demo-settings-title"
        onClose={() => {
          setOpen(false);
          // close 이벤트가 늦게 오면 이미 다음 조작으로 옮긴 초점을 되돌리지 않는다.
          if (document.activeElement === document.body || dialog.current?.contains(document.activeElement)) {
            trigger.current?.focus({ preventScroll: true });
          }
        }}
        closedby="any"
      >
        <div className="demo-settings-panel">
          <div className="demo-settings-head">
            <h2 id="demo-settings-title">데모 설정</h2>
            <button type="button" aria-label="데모 설정 닫기" onClick={() => dialog.current?.close()}>
              <svg width="18" height="18" viewBox="0 0 18 18" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden>
                <path d="m4 4 10 10M4 14 14 4" />
              </svg>
            </button>
          </div>
          <SettingChoices
            name="demo-mode" label="데이터 모드" options={siteModes} value={mode}
            hint={STATIC_SITE ? <>{modeHint} <a href={docHref(...SERVER_GUIDE)} onClick={() => dialog.current?.close()}>켜는 법</a></> : modeHint}
            disabled={(key) => STATIC_SITE && key === "server"}
            onChange={setSiteMode}
          />
          <SettingChoices
            name="demo-theme" label="화면 모드" options={themes} value={theme}
            hint="문서와 표에 함께 적용합니다. 자체 테마를 보여 주는 예제는 예제의 설정을 따릅니다."
            onChange={(theme) => updateDemoSettings({ theme })}
          />
          <SettingChoices
            name="demo-palette" label="팔레트" options={palettes} value={palette}
            hint="강조색 · 바탕 · 선을 문서와 네 화면 키트에 함께 적용합니다."
            onChange={choosePalette}
          />
          {!STATIC_SITE && backends.length > 1 && <SettingChoices
            name="demo-backend" label="백엔드" options={backends} value={backend}
            disabled={(key) => !DEMO_APIS[key]} hint={backendHint}
            onChange={(backend) => updateDemoSettings({ backend })}
          />}
          <SettingChoices
            name="demo-renderer" label="렌더러" options={renderers} value={renderer}
            onChange={(renderer) => updateDemoSettings({ renderer })}
          />
          {code.available && <section className="demo-settings-code" aria-labelledby="demo-code-title">
            <h3 id="demo-code-title">서버 코드</h3>
            <p>예제의 ‘서버 코드’ 탭에 보일 코드를 고릅니다. 표에 나오는 데이터는 바뀌지 않습니다.</p>
            {STATIC_SITE && backends.length > 1 && <SettingChoices
              name="demo-code-server" label="서버 언어" options={backends} value={code.server}
              onChange={(codeServer) => updateDemoSettings({ codeServer })}
            />}
            <SettingChoices
              name="demo-code-db" label="데이터베이스" options={codeDbs} value={code.db}
              onChange={(codeDb) => updateDemoSettings({ codeDb })}
            />
            <SettingChoices
              name="demo-code-connect" label="연결 방법" options={codeConnects} value={code.connect}
              disabled={(key) => key === "router" && !!code.noRouter} hint={code.noRouter}
              onChange={(codeConnect) => updateDemoSettings({ codeConnect })}
            />
            <SettingChoices
              name="demo-code-scope" label="권한 조건" options={codeScopes} value={code.scope}
              disabled={(key) => key === "scoped" && !!code.noScope} hint={code.noScope ?? "있음을 고르면 요청한 사람의 주문만 주는 코드가 보입니다."}
              onChange={(codeScope) => updateDemoSettings({ codeScope })}
            />
          </section>}
          <SettingChoices
            name="demo-search" label="필터 적용" options={searchModes} value={searchMode}
            hint="자동으로 바꾸면 입력 중인 조건도 적용합니다. 검색 버튼을 고르면 검색을 누를 때 적용합니다."
            onChange={(searchMode) => updateDemoSettings({ searchMode })}
          />
          <SettingChoices
            name="demo-grouped" label="그룹 열 배치" options={groupedModes} value={groupedMode}
            hint="그룹으로 묶은 열을 맨 앞으로 모을지, 그룹 줄에만 남기고 본문에서 뺄지 정합니다. 행 번호와 선택 칸은 그룹 열 바로 뒤, 행 데이터 바로 앞에 섭니다."
            onChange={(groupedMode) => updateDemoSettings({ groupedMode })}
          />
          <SettingChoices
            name="demo-batch" label="그룹 더 보기" options={batchSizes}
            // 고르지 않으면 쪽 크기를 따른다 — 그룹 예제는 모두 쪽 크기 10이라 10행이 체크된다
            value={batchSize === "page" ? 10 : batchSize}
            hint="그룹을 펼치거나 더 볼 때 한 번에 보이는 행 수입니다. 서버 모드에서는 그만큼씩 받아 옵니다."
            onChange={(batchSize) => updateDemoSettings({ batchSize })}
          />
          <SettingChoices
            name="demo-density" label="행 밀도" options={densities} value={density ?? "comfortable"}
            onChange={(density) => updateDemoSettings({ density })}
          />
          <SettingChoices
            name="demo-spacing" label="셀 좌우 여백" options={spacings} value={spacing ?? SPACING_OF[density ?? "comfortable"]}
            onChange={(spacing) => updateDemoSettings({ spacing })}
          />
          <SettingChoices
            name="demo-lines" label="구분선" options={lineOptions} value={lines ?? "kit"}
            hint="가로는 행 사이에만, 가로 · 세로는 칸 사이에도 선을 긋습니다. 없음은 본문 행 사이 선을 지웁니다."
            onChange={(lines) => updateDemoSettings({ lines: lines === "kit" ? undefined : lines })}
          />
          <label className="demo-stripes">
            행 줄무늬
            <input type="checkbox" checked={striped ?? renderer === "mantine"} onChange={(e) => updateDemoSettings({ striped: e.currentTarget.checked })} />
          </label>
          <figure className="demo-preview-frame">
            {open && (
              <Suspense fallback={<p role="status">미리보기를 불러오는 중…</p>}>
                <DemoPreview renderer={renderer} density={density} spacing={spacing} striped={striped} lines={lines} />
              </Suspense>
            )}
          </figure>
          {open && <SettingsFoot />}
        </div>
      </dialog>
    </>
  );
}
