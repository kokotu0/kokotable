import { useMemo, useRef, useState } from "react";
import { Example } from "@hq/library-docs";
import { useExampleCode } from "../../code/useExampleCode";
import { BASE } from "../../links";
import { DEMO_APIS, useDemoSettings, useSiteMode, setSiteMode } from "../../siteMode";
import { useKit } from "../../kits";
import Schema from "./Schema";
import Analysis, { type Conditions, type Tool } from "./Analysis";
import source from "./Analysis.tsx?raw";
import { configFor, copyCode, declaredCode, titles, type Resource } from "./config";
import "./practice.css";

const files = {
  sales: { sales: "거래", regions: "법정동", complexes: "단지" },
  music: { daily: "일간", weekly: "주간", songs: "곡", credits: "참여", artists: "아티스트", albums: "앨범" },
};
const options: Record<string, Resource[]> = {
  sales: ["seoul", "complexes"],
  music: ["hits", "spotify", "performers", "agencies", "weekly_hits", "gaon"],
};

export default function Practice({ sales }: { sales: boolean }) {
  const { Button } = useKit();
  const topic = sales ? "sales" : "music";
  const [name, select] = useState<Resource>(options[topic][0]);
  const states = useRef<Record<string, Conditions>>({});
  const [action, setAction] = useState<{ tool: Tool; done: () => void }>();
  const [revision, reset] = useState(0);
  const { backend, renderer, searchMode, spacing, striped, lines } = useDemoSettings();
  const client = useSiteMode() === "client";
  const root = BASE + "real-data/" + topic + "/";
  const api = DEMO_APIS[backend];
  const url = client ? new URL(root + "sample/" + name + ".json", location.href).href : api + "/" + name;
  const config = useMemo(() => configFor(name, client, url, searchMode), [name, client, url, searchMode]);
  const code = useMemo(() => declaredCode(name, client, url, renderer) ?? copyCode(source, config, renderer), [name, client, url, config, renderer]);
  const ref = useRef<HTMLElement>(null);
  useExampleCode(ref, code);
  const weekly = name === "gaon" || name === "weekly_hits";
  function open(tool: Tool) {
    ref.current?.querySelector<HTMLButtonElement>(".ld-example-tabs button")?.click();
    setAction({ tool, done: () => setAction(undefined) });
  }
  const tools = <div className="practice-bar practice-tools">
    <Button variant="outline" onClick={() => open("relation")}>관계 필터</Button>
    <Button variant="default" onClick={() => open("pivot")}>피벗 설정</Button>
    <span>관계 필터 · {config.direction}</span>
  </div>;
  const scope = sales
    ? client ? "2025년 서울 · 표본 3,000 / 75,129건 · 단지 연결 1,586건" : "2025년 서울 · 전체 75,129건 · 단지 연결 39,652건"
    : weekly ? "가온 주간 · 2020년 BTS 앨범 15곡 · 전체 515건"
    : "Spotify 한국 일간 · 2023.10.18~2025.06.11 · " + (client ? "표본 3,000 / 29,113건 · 95곡" : "전체 29,113건 · 631곡");
  const web = <div className="ex-live shop-shadcn">
    {tools}
    <div className="practice-scope">{scope}
       · {sales ? name === "seoul" ? "가격 단위는 만원입니다. 관계 필터로 단지 조건에 맞는 거래를 찾습니다." : "연결된 거래만 단지별로 집계합니다. 가격 단위는 만원입니다."
        : weekly ? "가온 원본의 주차별 순위입니다."
        : name === "agencies" ? "2020년 소속사 확인 · 단독 그룹 53곡의 1,402건만 비교합니다."
        : "21일 누락 · 한 주에 한 번이라도 50위 안에 든 주를 셉니다."}
    </div>
    {!client && !api ? <button className="ex-btn" onClick={() => setSiteMode("client")}>서버 주소가 없습니다. 클라이언트 표본 열기</button>
      : <Analysis key={name + revision} config={config} memory={states} action={action} />}
  </div>;
  return <section ref={ref} className="ex practice koko-demo" data-renderer={renderer} data-spacing={spacing} data-striped={striped} data-lines={lines}>
    <div className="practice-bar practice-base" role="group" aria-label="분석 기준">
      <strong>분석 기준</strong>{options[topic].map(key =>
      <Button key={key} size="sm" variant={name === key ? "default" : "ghost"} aria-pressed={name === key} onClick={() => { setAction(undefined); select(key); }}>{titles[key]}</Button>)}
    </div>
    <div className="practice-entry">
      {tools}
      <button type="button" className="exf-jump practice-jump" onClick={() => {
      const input = ref.current?.querySelector<HTMLInputElement>("[data-filter-field] input:not([type=hidden])");
      const target = input ?? ref.current?.querySelector<HTMLElement>(".ld-example-tabs button");
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "center" });
    }}>필터·표로 이동 ↓</button>
    </div>
    <Schema key={topic} sales={sales} name={name} />
    <Example title={sales ? "서울 아파트 매매" : "한국 음악 차트"} fileName="App.tsx"
      web={web} source={code} usage={code.slice(Math.max(0, code.indexOf(config.declared ? "export default function App" : "const config: Config")))} onReset={() => { states.current = {}; setAction(undefined); select(options[topic][0]); reset(v => v + 1); }} />
    <details>
      <summary>CSV · SQL · 출처 내려받기</summary>
      {["", "sample/"].map(folder => <div className="practice-bar" key={folder}>
        <strong>{folder ? "표본 CSV" : "전체 CSV"}</strong>
        {Object.entries(files[topic]).map(([key, label]) =>
          <a key={key} href={root + folder + key + ".csv"} download>{label}</a>)}
      </div>)}
      <div className="practice-bar">
        <a href={root + (sales ? "query.sql" : "queries.sql")} download>SQLite 실습</a>
        <a href={root + "README.md"} download>출처 · 이용 조건 · 연결 기준</a>
      </div>
    </details>
  </section>;
}
