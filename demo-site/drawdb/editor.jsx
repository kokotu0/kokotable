import { createRoot } from "react-dom/client";
import { useState } from "react";
import SimpleCanvas from "./SimpleCanvas.jsx";
import { Cardinality } from "./.upstream/src/data/constants";
import "./editor.css";

function send(action, links) {
  parent.postMessage({ app: "drawdb-local", action, links }, location.origin);
}

function valid({ tables, links }) {
  return Array.isArray(tables) && tables.length > 0 && tables.length <= 100 &&
    tables.every(t => typeof t?.name === "string" && Array.isArray(t.fields) && t.fields.length <= 500 &&
      t.fields.every(f => typeof f?.name === "string" && typeof f.primary === "boolean" &&
        ["number", "text", "date", "boolean", "NUMERIC", "TEXT", "INTEGER", "VARCHAR", "DATETIME", "BOOLEAN"].includes(f.type))) &&
    Array.isArray(links) && links.length <= tables.length &&
    links.every(l => l && typeof l.one === "boolean" &&
      [l.a, l.b, l.i, l.j].every(Number.isInteger) && tables[l.a]?.fields[l.i] && tables[l.b]?.fields[l.j]);
}

function Editor({ schema }) {
  const [selected, select] = useState(null);
  const [history, setHistory] = useState([schema.links]);
  const [zoom, setZoom] = useState(1);
  const [note, setNote] = useState("");
  const links = history.at(-1);
  const tables = schema.tables.map((t, index) => ({
    ...t, x: 20 + index * 330, y: 24, color: index % 2 ? "#387c68" : "#266699",
  }));
  const label = (a, i) => tables[a].name + " · " + tables[a].fields[i].name;
  function update(next) {
    setHistory([...history.slice(-49), next]);
    select(null);
    setNote("");
  }
  function pick(table, field) {
    setNote("");
    if (!selected) return select({ table, field });
    const { table: a, field: i } = selected;
    if (a === table) return select(field === i ? null : { table, field });
    if (links.some(l => l.a === a && l.b === table)) return setNote("같은 두 표의 기존 연결을 먼저 해제하세요.");
    if (links.length >= tables.length - 1) return setNote("기존 연결을 먼저 해제하세요.");
    update([...links, { a, i, b: table, j: field, one: false }]);
  }
  const relationships = links.map(l => ({
    startTableId: l.a, startFieldId: l.i, endTableId: l.b, endFieldId: l.j,
    cardinality: l.one ? Cardinality.ONE_TO_ONE : Cardinality.MANY_TO_ONE,
  }));
  return <main onKeyDown={e => {
    if (e.key === "Escape") { select(null); setNote(""); }
  }}>
    <nav>
      <strong>drawDB</strong>
      <select aria-label="확대 비율" value={zoom} onChange={e => setZoom(Number(e.target.value))}>
        {[0.5, 0.75, 1, 1.25].map(v => <option key={v} value={v}>{v * 100}%</option>)}
      </select>
      <button disabled={history.length < 2} onClick={() => {
        select(null); setNote(""); setHistory(history.slice(0, -1));
      }}>실행 취소</button>
      <button onClick={() => send("cancel")}>취소</button>
      <button className="apply" disabled={!!selected} onClick={() => send("apply", links)}>관계 적용</button>
    </nav>
    <div role="status" className="px-3 py-2 wrap-anywhere max-h-16 overflow-auto">{note || (selected
      ? label(selected.table, selected.field) + " → 다른 표의 고유 키를 선택하세요. (Esc 해제)"
      : "기준 표의 열 → 다른 표의 고유 키 순서로 누르세요.")}</div>
    <div className="overflow-auto flex-1" tabIndex={0} aria-label="표 이동 및 관계 연결">
      <SimpleCanvas diagram={{ tables, relationships }} width={Math.max(640, tables.length * 330)}
        height={Math.max(400, ...tables.map(t => 124 + t.fields.length * 37))}
        zoom={zoom} pick={pick} selected={selected} />
    </div>
    <div style={{ maxHeight: "26vh", overflow: "auto" }}>
      {links.map((l, index) => <div className="relation" key={index}>
        <span>{label(l.a, l.i)} → {label(l.b, l.j)}</span>
        <select aria-label="관계 유형" value={String(l.one)}
          onChange={e => update(links.map(r => r === l ? { ...r, one: e.target.value === "true" } : r))}>
          <option value="false">N : 1</option><option value="true">1 : 1</option>
        </select>
        <button onClick={() => update(links.filter(r => r !== l))}>연결 해제</button>
      </div>)}
    </div>
    <footer>drawDB 수정판 · 보증 없음
      <a href="./LICENSE.txt" download>AGPL-3.0</a>
      <a href="./source.tar.gz" download>원본과 수정 소스</a>
    </footer>
  </main>;
}

function receive(event) {
  const data = event.data;
  if (event.source !== parent || event.origin !== location.origin ||
      data?.app !== "drawdb-local" || data.action !== "init" || !valid(data)) return;
  window.removeEventListener("message", receive);
  send("ready");
  createRoot(document.getElementById("root")).render(<Editor schema={data} />);
}
if (window !== parent) {
  window.addEventListener("message", receive);
}
