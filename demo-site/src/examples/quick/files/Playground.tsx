import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Example } from "@hq/library-docs";
import Diagram from "./Diagram";
import { Analysis } from "./Analysis";
import { readFiles } from "./parse";
import { fitsPreview } from "./parseTypes";
import { prepare } from "./join";
import type { Field, Kind, Link, Sheet } from "./types";
import "./files.css";

type Setup = { sheets: Sheet[]; base: string; links: Link[]; hidden: string[] };
const empty: Setup = { sheets: [], base: "", links: [], hidden: [] };
const kinds = { text: "문자", number: "숫자", date: "날짜", boolean: "참·거짓" };
const message = (error: unknown) => error instanceof Error ? error.message : "파일 형식을 확인하세요.";

function sample() {
  return [
    new File([`고객번호,상태,채널,금액,주문일
001,완료,온라인,1500,2026-01-10
002,완료,매장,3200,2026-01-11
001,대기,온라인,2000,2026-01-11
003,취소,전화,1200,2026-01-12
002,완료,매장,800,2026-01-13`], "주문.csv"),
    new File(["고객번호,등급\n001,VIP\n002,GOLD\n003,일반"], "고객.csv"),
  ];
}

function Columns({ setup, change }: { setup: Setup; change: (next: Setup) => void }) {
  const { sheets, links, hidden, base } = setup;
  function update(sheet: Sheet, field: Field, patch: Partial<Field>) {
    change({ ...setup, sheets: sheets.map(s => s === sheet ? {
      ...s, fields: s.fields.map(f => f === field ? { ...f, ...patch } : f),
    } : s) });
  }
  return <details className="fp-columns">
    <summary>열 설정 · 자료형과 표시 방식</summary>
    <small>자료형이나 표시 열을 바꾸면 검색과 피벗이 초기화됩니다. 각 열의 첫 세 값을 함께 보여줍니다.</small>
    {sheets.map(sheet => {
      const available = sheet.id === base || links.some(l =>
        (l.child === base && l.parent === sheet.id) || (l.one && l.parent === base && l.child === sheet.id));
      return <div key={sheet.id} role="group" aria-label={sheet.name}>
        <strong>{sheet.name} {available ? "" : "· 기준 표에 연결하면 표시할 수 있습니다"}</strong>
        {sheet.fields.map(f => {
          const id = sheet.id + ":" + f.key;
          const visible = !hidden.includes(id);
          return <div className="fp-line" key={id}>
            <label><input type="checkbox" disabled={!available} checked={visible && available}
              onChange={() => change({ ...setup, hidden: visible ? [...hidden, id] : hidden.filter(k => k !== id) })} /> {f.header}</label>
            <select aria-label={f.header + " 자료형"} value={f.type}
              onChange={e => update(sheet, f, { type: e.target.value as Kind, format: undefined })}>
              {Object.entries(kinds).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
            <select aria-label={f.header + " 표시"} value={f.format ?? ""}
              disabled={f.type !== "text" && f.type !== "number"}
              onChange={e => update(sheet, f, { format: (e.target.value || undefined) as Field["format"] })}>
              <option value="">{f.type === "date" ? "날짜" : "기본"}</option>
              {f.type === "text" && <option value="badge">상태 배지</option>}
              {f.type === "number" && <option value="currency">원화</option>}
            </select>
            <small>{sheet.rows.slice(0, 3).map(r => String(r[f.key] ?? "(빈 값)").slice(0, 35)).join(" · ")}</small>
          </div>;
        })}
      </div>;
    })}
  </details>;
}

export default function Playground({ source, onCode, onReset }: {
  source: string; onCode: (code: string) => void; onReset: () => void;
}) {
  const [setup, setSetup] = useState(empty);
  const [initial, setInitial] = useState(empty);
  const [revision, setRevision] = useState(0);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  useEffect(() => () => request.current?.abort(), []);
  const { sheets, base, links } = setup;
  const result = useMemo(() => {
    if (!sheets.length) return;
    try { return prepare(sheets, base, links, setup.hidden); }
    catch (e) { return message(e); }
  }, [setup]);
  const publish = useCallback((code: string) => {
    if (result && typeof result !== "string") onCode(code + result.helper);
  }, [result, onCode]);

  function change(next: Setup) {
    setSetup(next);
    setError("");
    setRevision(v => v + 1);
    onCode("");
  }
  function clear() {
    request.current?.abort();
    setBusy(false);
    change(empty);
    setInitial(empty);
  }
  async function open(files: File[], demo = false) {
    if (!files.length) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError("");
    try {
      const incoming = await readFiles(files, controller.signal);
      if (controller.signal.aborted) return;
      const all = [...sheets, ...incoming];
      if (new Set(all.map(s => s.name)).size !== all.length)
        throw new Error("같은 이름의 표가 있습니다. 파일 이름을 바꾸거나 비우고 다시 여세요.");
      if (all.length > 12 || all.reduce((n, s) => n + s.fields.length * s.rows.length, 0) > 300000)
        throw new Error("표 12개, 미리보기 30만 칸까지 열 수 있습니다.");
      if (!fitsPreview(all)) throw new Error("미리보기의 텍스트가 너무 깁니다. 행이나 열을 줄여 주세요.");
      const first = base || all[0].id;
      const next = demo ? [{ child: first, foreign: "f0", parent: all[1].id, primary: "f0", one: false }] : links;
      setInitial({ sheets: [...initial.sheets, ...incoming], base: initial.base || first, links: demo ? next : initial.links, hidden: [] });
      change({ ...setup, sheets: all, base: first, links: next });
    } catch (e) {
      if (!controller.signal.aborted) setError(message(e));
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  function close(next?: Link[]) {
    if (next) change({ ...setup, links: next });
    setEditing(false);
    requestAnimationFrame(() => opener.current?.focus());
  }
  const web = <>
    <div className="fp">
      <fieldset disabled={busy || editing}>
        <div className="fp-actions">
          <button className="ex-btn" onClick={() => picker.current?.click()}>{sheets.length ? "파일 더 열기" : "파일 선택"}</button>
          <input hidden ref={picker} aria-label="파일 선택" type="file" multiple accept=".csv,.json,.xls,.xlsx" onChange={e => {
            void open(Array.from(e.target.files ?? []));
            e.target.value = "";
          }} />
          {!sheets.length ? <button className="ex-btn" onClick={() => open(sample(), true)}>주문·고객 예시</button>
            : <button className="ex-btn" onClick={() => change(initial)}>설정 복원</button>}
        </div>
        {!sheets.length && <small>CSV · JSON · XLS · XLSX　한 번에 8개, 합계 8 MiB까지 선택하세요.</small>}
        {!!sheets.length && <>
          <div className="fp-actions">
            <label>기준 표 <select value={base} onChange={e => change({ ...setup, base: e.target.value })}>
              {sheets.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select></label>
            {sheets.map(s => <span key={s.id}>{s.name}　{s.fields.length}열 · {s.rows.length === s.total
              ? "전체 " + s.total + "행" : "전체 " + s.total + "행 중 앞 " + s.rows.length + "행"}</span>)}
          </div>
          {sheets.some(s => s.rows.length < s.total) && <strong>표본만 사용합니다. 키 검사·연결·집계는 각 표의 앞 3,000행까지 적용됩니다.</strong>}
          <Columns setup={setup} change={change} />
          <div className="fp-actions">
            <button className="ex-btn" ref={opener} disabled={sheets.length < 2} onClick={() => setEditing(true)}>drawDB에서 관계 설정</button>
            {sheets.length < 2 && <small>파일을 더 열면 표를 연결할 수 있습니다.</small>}
            {!editing && <button className="ex-btn" onClick={clear}>비우기</button>}
          </div>
        </>}
      </fieldset>
      {busy && <div role="status">읽는 중… <button className="ex-btn" onClick={() => {
        request.current?.abort();
        setBusy(false);
      }}>읽기 취소</button></div>}
      {error && <div role="alert">{error}</div>}
      {editing && <><button className="ex-btn" onClick={() => close()}>관계 편집 닫기</button>
        <Diagram base={base} sheets={sheets} links={links} onApply={close} onCancel={() => close()} /></>}
      {typeof result === "string" ? <div role="alert">{result}</div>
        : result?.notes.map((note, i) => <div key={i} role="status">{note}</div>)}
    </div>
    {result && typeof result !== "string" &&
      <Analysis key={revision} fields={result.fields} rows={result.rows} onCode={publish} />}
  </>;
  return <>
    <div className="exf-help">파일은 이 브라우저에서만 읽습니다. JSON 입력으로 전환하거나 새로고침하면 비워집니다.
      {" "}코드에는 표·열 이름과 설정이 들어갑니다. 원본 행과 검색어는 제외합니다.</div>
    <Example title="파일로 표 만들기" fileName="MyTable.tsx" web={web} source={source || "// 파일을 열고 열과 관계를 확인하세요."}
      onReset={onReset} />
  </>;
}
