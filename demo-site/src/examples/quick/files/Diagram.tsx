import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Link, Sheet } from "./types";

type Props = {
  base: string;
  sheets: Sheet[];
  links: Link[];
  onApply: (links: Link[]) => void;
  onCancel: () => void;
};

function decode(sheets: Sheet[], value: unknown): Link[] | undefined {
  if (!Array.isArray(value) || value.length > sheets.length) return;
  const links: Link[] = [];
  for (const pair of value) {
    if (!pair || typeof pair.one !== "boolean" || ![pair.a, pair.i, pair.b, pair.j].every(Number.isInteger)) return;
    const child = sheets[pair.a];
    const parent = sheets[pair.b];
    const foreign = child?.fields[pair.i];
    const primary = parent?.fields[pair.j];
    if (!foreign || !primary || child === parent) return;
    links.push({ child: child.id, foreign: foreign.key, parent: parent.id, primary: primary.key, one: pair.one });
  }
  return links;
}

export default function Diagram({ base, sheets, links, onApply, onCancel }: Props) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [error, setError] = useState(false);
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    if (connected) return;
    const timeout = window.setTimeout(() => setError(true), 10000);
    return () => clearTimeout(timeout);
  }, [connected]);
  useLayoutEffect(() => {
    const receive = (event: MessageEvent) => {
      const frame = ref.current?.contentWindow;
      const msg = event.data;
      if (!frame || event.source !== frame || event.origin !== location.origin || msg?.app !== "drawdb-local") return;
      if (msg.action === "ready") { setConnected(true); setError(false); }
      if (msg.action === "cancel") onCancel();
      if (msg.action === "apply") {
        const next = decode(sheets, msg.links);
        if (next) onApply(next);
        else setError(true);
      }
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [sheets, onApply, onCancel]);

  function init() {
    const tables = sheets.map(sheet => ({
      name: sheet.name, base: sheet.id === base,
      fields: sheet.fields.map(f => ({ name: f.header, type: f.type, primary: links.some(l => l.parent === sheet.id && l.primary === f.key) })),
    }));
    const pairs = links.map(link => {
      const a = sheets.findIndex(s => s.id === link.child);
      const b = sheets.findIndex(s => s.id === link.parent);
      return { a, b, i: sheets[a]?.fields.findIndex(f => f.key === link.foreign),
        j: sheets[b]?.fields.findIndex(f => f.key === link.primary), one: link.one };
    });
    ref.current?.contentWindow?.postMessage({ app: "drawdb-local", action: "init", tables, links: pairs }, location.origin);
  }

  return <>
    <iframe ref={ref} src={import.meta.env.BASE_URL + "drawdb/index.html"}
      onLoad={init} onError={() => setError(true)} title="drawDB 관계 편집기"
      referrerPolicy="no-referrer" style={{ display: "block", width: "100%", height: `clamp(640px, 85dvh, ${Math.max(640, ...sheets.map(s => 320 + s.fields.length * 37))}px)`, border: "1px solid #b6c5d4", borderRadius: 8 }} />
    {error && <div role="alert">관계도를 읽지 못했습니다. <button onClick={onCancel}>닫기</button></div>}
  </>;
}
