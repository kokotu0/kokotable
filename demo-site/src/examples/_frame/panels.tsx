import ReadOnlyDiagram from "../real/ReadOnlyDiagram";
import shop from "../../../../scripts/real-data/shop.json";
import "./shop.css";
import type { TableResponse } from "kokotable";
import type { DemoResource } from "../_shared/contract";
import { BACKEND_LABEL, DEMO_APIS, useDemoSettings } from "../../siteMode";
import { formatBytes, formatMs, formatReceived, useDemoSchema, type Shared } from "./api";
import { RESOURCE_PARTS, pythonBlock } from "./modelParts";
import { cachedResult, useLive, useRecords, type Recorder, type RequestRecord } from "./recorder";
import { decodeUrlSearchState } from "kokotable/engine";
import { CodeBlock, type ChangedLines } from "../../code/CodeBlock";

// 코드 표시와 복사는 사이트 공통 부품(code/CodeBlock)이다 — 예전 이름으로도 받을 수 있게 다시 내보낸다
export { CopyButton, useChangedLines } from "../../code/CodeBlock";

/**
 * 예제 패널의 소스 강조 — 예제 코드(tsx) · 모델(python) · SQL 이 문서 코드와 같은 모양으로 보인다.
 * 탭이 머리 노릇을 하므로 이름표 없이 오른쪽 위 단추로 통째로 복사한다.
 */
export function Code({ code, language, wrap = false, copy = true, lineNumbers = false, changed }: {
  code: string;
  language: string;
  wrap?: boolean;
  copy?: boolean;
  /** 줄 번호를 왼쪽에 — 코드 탭(MRT 의 Source Code 처럼) */
  lineNumbers?: boolean;
  /** 컨트롤을 바꿀 때 선언의 어느 줄이 바뀌었는지 보이게 한다 */
  changed?: ChangedLines;
}) {
  return <CodeBlock code={code} language={language} label={false} wrap={wrap} copy={copy} lineNumbers={lineNumbers} changed={changed} regionLabel="예제 코드" />;
}

function Json({ value }: { value: unknown }) {
  return <Code code={JSON.stringify(value, null, 2) ?? "undefined"} language="json" />;
}

// SQL 패널이 보는 원본은 그대로 두고, 응답 화면과 복사할 코드에서만 디버그 정보를 뺀다.
function responseBody(response: TableResponse<unknown>) {
  if (!response.meta) return response;
  const { debug: _, ...meta } = response.meta;
  return { ...response, meta };
}

function DebugNote() {
  return <Note>데모 서버만 넣는 디버그 정보 — 실제 서버(라이브러리)의 응답에는 없습니다</Note>;
}

function Note({ children }: { children: React.ReactNode }) {
  return <p className="ex-note">{children}</p>;
}

// ── 패널마다 ──────────────────────────────────────────────

function SearchStatePanel({ recorder }: { recorder: Recorder }) {
  const live = useLive(recorder);
  if (!live) return <Note>표가 뜨면 검색 상태가 여기 보입니다.</Note>;
  const dirty = JSON.stringify(live.draft) !== JSON.stringify(live.params);
  return (
    <>
      <Note>
        <code>bundle.search.params</code> 에는 표에 적용된 조건이 보입니다. 필터는 자동 조회가 끝나거나 검색을 누르면 반영됩니다.
        {dirty && <> 아직 검색하지 않은 입력(<code>draft</code>)이 아래에 따로 있습니다.</>}
      </Note>
      <Json value={live.params} />
      {dirty && (
        <>
          <Note><code>bundle.search.draft</code> — 아직 적용하지 않은 입력</Note>
          <Json value={live.draft} />
        </>
      )}
    </>
  );
}

/** 탭(요청 · SQL · 응답)이 함께 보는 고른 요청 — `null` 이면 탭마다 마지막 것 */
export interface Picked {
  seq: number | null;
  onPick: (seq: number) => void;
}

/** 보낸 요청 목록 — 요청 · SQL · 응답 탭이 같은 고른 요청을 나눠 쓴다 */
type Inspection = RequestRecord | ReturnType<typeof cachedResult>;
function RequestPicker({ records, shown, picked }: { records: RequestRecord[]; shown: Inspection; picked: Picked }) {
  if (!records.length) return null;
  return (
    <ol className="ex-reqs" aria-label="보낸 요청">
      {records.map((r) => (
        <li key={r.seq}>
          <button type="button" className={r === shown ? "on" : ""} aria-pressed={r === shown} onClick={() => picked.onPick(r.seq)}>
            #{r.seq} <span className={`ex-state ${r.state}`}>{STATE_LABEL[r.state]}</span>
            <span className="muted" title={summarize(r.request)}>{summarize(r.request)}</span>
            {r.bytes !== undefined && <span className="ex-num">{formatBytes(r.bytes)} · {formatMs(r.ms ?? 0)}</span>}
          </button>
        </li>
      ))}
    </ol>
  );
}

/** 고른 요청, 안 골랐으면 `fallback` */
const pickedRecord = (records: RequestRecord[], picked: Picked, fallback: Inspection) =>
  records.find((r) => r.seq === picked.seq) ?? fallback;

type RequestProps = { recorder: Recorder; mode: "client" | "server"; picked: Picked };

export function RequestPanel(props: RequestProps) {
  return (
    <div className="ex-model">
      <h4>현재 화면 상태</h4>
      <SearchStatePanel recorder={props.recorder} />
      <h4>요청 JSON</h4>
      <RequestBody {...props} />
    </div>
  );
}

function RequestBody({ recorder, mode, picked }: RequestProps) {
  const records = useRecords(recorder);
  const live = useLive(recorder);
  if (mode === "client") {
    return (
      <>
        <Note>클라이언트 모드는 조건이 바뀌어도 요청을 보내지 않고 브라우저가 계산합니다. 같은 조건을 서버 모드로 보낸다면 이 <code>TableRequest</code> 가 나갑니다.</Note>
        {live && <Json value={live.request} />}
      </>
    );
  }
  const shown = pickedRecord(records, picked, cachedResult(records, live) ?? records[0]);
  if (!shown) return <Note>아직 보낸 요청이 없습니다.</Note>;
  return (
    <>
      <RequestPicker records={records} shown={shown} picked={picked} />
      <Note>{shown.seq === null ? "현재 표의 캐시 키" : `#${shown.seq}`} — POST <code>{recorder.endpoint}</code> 본문입니다. 요청을 다시 누르면 현재 표로 돌아옵니다.</Note>
      {shown.seq !== null && shown.seq === picked.seq && <Note>선택한 요청의 조건은 위의 현재 화면 상태와 다를 수 있습니다.</Note>}
      <Json value={shown.request} />
      {shown.seq !== null && shown.error && <p className="ex-error-text">{shown.error}</p>}
    </>
  );
}

const STATE_LABEL = { pending: "보내는 중", ok: "200", error: "실패", aborted: "취소" } as const;

function summarize(req: { columnFilters?: unknown[]; sorting?: Array<{ id: string; desc: boolean }>; grouping?: string[]; globalFilter?: unknown; pagination?: { pageIndex: number; pageSize: number }; groupExpansion?: unknown }): string {
  const parts: string[] = [];
  if (req.columnFilters?.length) parts.push(`필터 ${req.columnFilters.length}`);
  if (req.globalFilter) parts.push(`검색 "${String(req.globalFilter)}"`);
  if (req.sorting?.length) parts.push(`정렬 ${req.sorting.map((s) => `${s.id}${s.desc ? "↓" : "↑"}`).join(",")}`);
  if (req.grouping?.length) parts.push(`그룹 ${req.grouping.join(">")}`);
  if (req.pagination) parts.push(`${req.pagination.pageIndex + 1}페이지, ${req.pagination.pageSize}행씩`);
  return parts.join(" · ");
}

/** 고른 요청이 아직 받는 중이거나 실패했을 때 */
function NotDone({ record }: { record: RequestRecord }) {
  if (record.state === "pending") return <Note>#{record.seq} 요청은 아직 받는 중입니다.</Note>;
  if (record.state === "aborted") return <Note>#{record.seq} 요청은 취소됐습니다(조건이 바뀌어 더 새 요청이 나감).</Note>;
  return <p className="ex-error-text">#{record.seq} 요청이 실패했습니다: {record.error}</p>;
}

export function SqlPanel({ recorder, mode, picked }: { recorder: Recorder; mode: "client" | "server"; picked: Picked }) {
  const records = useRecords(recorder);
  const live = useLive(recorder);
  if (mode === "client") return <Note>클라이언트 모드는 SQL 을 쓰지 않습니다 — 처음에 받은 행을 브라우저가 거릅니다.</Note>;
  const shown = pickedRecord(records, picked, cachedResult(records, live) ?? records[0]);
  if (!shown) return <Note>응답이 오면 백엔드가 실행한 SQL 이 여기 보입니다.</Note>;
  return (
    <>
      <RequestPicker records={records} shown={shown} picked={picked} />
      <DebugNote />
      {shown.state !== "ok" && <NotDone record={shown} />}
      {shown.state === "ok" && !shown.sql && <Note>이 응답에는 <code>meta.debug.sql</code>이 없습니다.</Note>}
      {shown.state === "ok" && shown.sql && (
        <>
          <Note>{shown.seq === null ? "캐시된 응답" : `#${shown.seq}`} · 백엔드가 실행한 SQL — <code>meta.debug.sql</code></Note>
          <Code code={shown.sql} language="sql" />
        </>
      )}
    </>
  );
}

const SHOWN_ROWS = 5;

export function ResponsePanel({ recorder, mode, resource, clientState, picked }: {
  recorder: Recorder;
  mode: "client" | "server";
  picked: Picked;
  clientState: Shared<unknown[]>;
  resource: DemoResource;
}) {
  const records = useRecords(recorder);
  const live = useLive(recorder);
  const { backend } = useDemoSettings();
  if (mode === "client") {
    if (live?.response) return (
      <>
        <Note>브라우저에서 계산한 현재 페이지의 행과 전체 건수를 서버 응답 형식으로 표시합니다.</Note>
        <Json value={responseBody(live.response)} />
      </>
    );
    if (clientState.state === "error") return <p className="ex-error-text">{clientState.error.message}</p>;
    if (clientState.state === "idle") return <Note>아직 전체 행을 요청하지 않았습니다.</Note>;
    if (clientState.state === "loading") return <Note>행을 받는 중입니다.</Note>;
    const { value } = clientState;
    return (
      <>
        <Note>
          같은 백엔드에서 공유한 GET <code>{DEMO_APIS[backend]}/{resource}/all</code> — {value.body.length.toLocaleString()}행 · {formatReceived(value)} · {formatMs(value.ms)}.
          그 뒤의 조작은 받은 배열을 다시 계산할 뿐 응답이 없습니다. 앞 {SHOWN_ROWS}행:
        </Note>
        <Json value={value.body.slice(0, SHOWN_ROWS)} />
      </>
    );
  }
  const shown = pickedRecord(records, picked, cachedResult(records, live) ?? records[0]);
  if (!shown) return <Note>응답이 오면 여기 보입니다.</Note>;
  if (shown.seq !== null && (shown.state !== "ok" || !shown.response)) {
    return (
      <>
        <RequestPicker records={records} shown={shown} picked={picked} />
        <NotDone record={shown} />
      </>
    );
  }
  const { data, ...rest } = responseBody(shown.response!);
  return (
    <>
      <RequestPicker records={records} shown={shown} picked={picked} />
      <Note>
        {shown.seq === null ? "캐시된 응답 — 추가 요청 없음." : <>#{shown.seq} 응답 — {formatReceived({ bytes: shown.bytes ?? 0, decodedBytes: shown.decodedBytes })}({shown.bytesSource}) · {formatMs(shown.ms ?? 0)}.</>}
        {data.length > SHOWN_ROWS && <> <code>data</code> {data.length}행 중 앞 {SHOWN_ROWS}행만 보입니다.</>}
      </Note>
      <DebugNote />
      <Json value={{ data: data.slice(0, SHOWN_ROWS), ...rest }} />
    </>
  );
}

export function UrlPanel({ recorder }: { recorder: Recorder }) {
  const url = useLive(recorder)?.url;
  if (!url) return <Note>이 예제의 정의에는 <code>urlSync</code> 가 없습니다.</Note>;
  let raw: string | null = null;
  try {
    raw = url.shareUrl ? new URL(url.shareUrl).searchParams.get(url.paramKey) : null;
  } catch {
    raw = null;
  }
  return (
    <>
      <Note>
        <code>urlSync</code> 가 적용된 조건을 주소창의 <code>?{url.paramKey}=</code> 에 씁니다(<code>replaceState</code>). 이 주소를 새 탭에 열면 같은 조건으로 열립니다.
      </Note>
      <Code code={url.shareUrl || "(아직 없음)"} language="json" wrap />
      <Note><code>{url.paramKey}</code> 값{raw ? ` — ${raw.length}자` : ""}</Note>
      <Code code={raw ?? "(조건이 기본값이라 비어 있음)"} language="json" wrap />
      {raw && (
        <>
          <Note>풀어 읽은 검색 상태 — <code>decodeUrlSearchState</code></Note>
          <Json value={decodeUrlSearchState(raw) ?? null} />
        </>
      )}
    </>
  );
}

// ── 데이터 모델 ──────────────────────────────────────────────

const shopNames: Record<string, string> = {
  customers: "고객", orders: "주문", order_items: "주문 품목", products: "상품",
};
const shopFields: Record<string, string> = {
  name: "고객명", grade: "등급", region: "지역", city: "도시", created_at: "가입 일시",
  order_no: "주문 번호 · 고유값(기본 키 아님)",
  customer_idx: "고객 ID", status: "주문 상태", channel: "주문 경로", ordered_at: "주문 일시",
  amount: "총금액", quantity: "수량", memo: "메모", paid: "입금 여부", order_idx: "주문 ID",
  product_idx: "상품 ID", unit_price: "주문 단가", category: "분류", price: "상품 가격",
};
const shopDiagram = {
  links: shop.links,
  tables: shop.tables.map(table => ({
    ...table, label: shopNames[table.name],
    fields: table.fields.map(field => ({
      ...field,
      label: field.name === "idx" ? shopNames[table.name] + " ID"
        : table.name === "products" && field.name === "name" ? "상품명"
        : table.name === "orders" && field.name === "quantity" ? "총수량" : shopFields[field.name],
    })),
  })),
};

export function ModelPanel({ resource }: { resource: DemoResource }) {
  const { backend } = useDemoSettings();
  const { value, retry } = useDemoSchema(true);
  return <>
    <div className="practice-schema shop-schema">
      <ReadOnlyDiagram diagram={shopDiagram} base={resource} />
      {value.state === "ok" && <div className="shop-counts">{Object.entries(value.value.body.counts ?? {}).map(([name, count]) =>
        <span key={name}>{shopNames[name] ?? name} {count.toLocaleString()}행</span>)}</div>}
      {resource === "orders" && <Note>주문 예제에서 ‘관계 필터’를 열어 같은 품목의 상품명과 수량으로 주문을 찾습니다.</Note>}
    </div>
    <ModelSource resource={resource} backend={backend} value={value} retry={retry} />
  </>;
}

function ModelSource({ resource, backend, value, retry }: ReturnType<typeof useDemoSchema> & {
  resource: DemoResource;
  backend: ReturnType<typeof useDemoSettings>["backend"];
}) {
  if (value.state === "idle" && !DEMO_APIS[backend]) return <Note>모델 소스와 표본은 데모 서버에 연결하면 볼 수 있습니다.</Note>;
  if (value.state === "idle" || value.state === "loading") return <Note>데모 백엔드에서 모델 선언을 받는 중…</Note>;
  if (value.state === "error") {
    return (
      <div className="ex-alert">
        모델 선언(<code>GET /schema</code>)을 받지 못했습니다: {value.error.message}
        <button type="button" className="ex-btn" onClick={retry}>다시 시도</button>
      </div>
    );
  }
  const schema = value.value.body;
  const samples = schema.samples?.[resource] ?? [];
  if (backend !== "python") {
    const language = backend === "java" ? "java" : backend === "rust" ? "rust" : "tsx";
    return (
      <div className="ex-model">
        <Note>{BACKEND_LABEL[backend]} · GET <code>{DEMO_APIS[backend]}/schema</code></Note>
        <h4>{resource} 앞 {samples.length}행 (DB)</h4>
        <SampleTable rows={samples} />
        <h4>쿼리 선언</h4>
        <Code code={schema.tableQuerySource} language={language} />
        {schema.modelsSource !== schema.tableQuerySource && (
          <details className="ex-fold">
            <summary>모델과 관계</summary>
            <Code code={schema.modelsSource} language={language} />
          </details>
        )}
      </div>
    );
  }
  const parts = RESOURCE_PARTS[resource];
  const rows = parts.rows.map((n) => pythonBlock(schema.modelsSource, n)).filter(Boolean).join("\n\n\n");
  const query = pythonBlock(schema.tableQuerySource, parts.query);
  const table = pythonBlock(schema.modelsSource, parts.table);
  return (
    <div className="ex-model">
      <Note>
        이 예제의 표는 데모 백엔드의 <code>{resource}</code> 입니다. 클라이언트가 거르고 정렬할 수 있는 경로는 아래 응답 모양(<code>{parts.rows[0]}</code>)의 칸뿐이고,
        서버는 이 TableQuery 선언 하나로 요청을 SQL 로 바꿉니다.
      </Note>
      <h4>응답 모양 — {parts.rows.join(" · ")}</h4>
      {rows ? <Code code={rows} language="python" /> : <Note>모델 소스에서 {parts.rows[0]} 을 찾지 못했습니다(아래 전체 소스).</Note>}
      <h4>TableQuery 선언 — {parts.query}</h4>
      {query ? <Code code={query} language="python" /> : <Note>TableQuery 소스에서 {parts.query} 를 찾지 못했습니다(아래 전체 소스).</Note>}
      <h4>{resource} 앞 {samples.length}행 (DB)</h4>
      <SampleTable rows={samples} />
      {table && (
        <>
          <h4>테이블 모델과 관계 — {parts.table}</h4>
          <Code code={table} language="python" />
        </>
      )}
      <details className="ex-fold">
        <summary>전체 모델 소스 (models.py)</summary>
        <Code code={schema.modelsSource} language="python" />
      </details>
      <details className="ex-fold">
        <summary>전체 TableQuery 소스 (tablequery.py)</summary>
        <Code code={schema.tableQuerySource} language="python" />
      </details>
    </div>
  );
}

function SampleTable({ rows }: { rows: unknown[] }) {
  if (rows.length === 0) return <p className="ex-note">표본이 없습니다.</p>;
  const keys = [...new Set(rows.flatMap((r) => Object.keys(r as object)))];
  const cell = (v: unknown) => {
    const text = v !== null && typeof v === "object" ? JSON.stringify(v) : String(v ?? "");
    return text.length > 80 ? `${text.slice(0, 80)}…` : text;
  };
  return (
    <div className="ex-sample">
      <table>
        <thead>
          <tr>{keys.map((k) => <th key={k}>{k}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>{keys.map((k) => <td key={k}>{cell((r as Record<string, unknown>)[k])}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
