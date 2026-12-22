import { useLayoutEffect, useRef, useState } from "react";
import "./schema.css";

type Diagram = {
  tables: { name: string; label: string; fields: { name: string; label: string; type: string; primary: boolean; missing: boolean; foreign: boolean }[] }[];
  links: { a: number; b: number; i: number; j: number; one: boolean }[];
};

export default function ReadOnlyDiagram({ diagram, base }: { diagram: Diagram; base: string }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [status, setStatus] = useState("loading");
  const [attempt, retry] = useState(0);
  const [height, resize] = useState(720);
  const baseIndex = diagram.tables.findIndex(table => table.name === base);
  useLayoutEffect(() => {
    if (status === "ready") ref.current?.contentWindow?.postMessage({
      app: "drawdb-local", action: "base", baseIndex,
    }, location.origin);
  }, [baseIndex, status]);
  useLayoutEffect(() => {
    const timeout = window.setTimeout(() => setStatus("error"), 10000);
    function receive(event: MessageEvent) {
      if (event.source !== ref.current?.contentWindow || event.origin !== location.origin ||
          event.data?.app !== "drawdb-local") return;
      const { action, height } = event.data;
      if (action === "height" && Number.isFinite(height) && height > 0) {
        resize(Math.min(1200, Math.ceil(height)));
      } else if (action === "ready") {
        window.clearTimeout(timeout);
        setStatus("ready");
      }
    }
    const panel = ref.current?.closest("details");
    function reset() {
      if (panel?.open) ref.current?.contentWindow?.postMessage({ app: "drawdb-local", action: "reset" }, location.origin);
    }
    panel?.addEventListener("toggle", reset);
    window.addEventListener("message", receive);
    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener("message", receive);
      panel?.removeEventListener("toggle", reset);
    };
  }, [attempt]);
  if (status === "error") {
    return <div role="alert">스키마를 불러오지 못했습니다. <button type="button" onClick={() => {
      setStatus("loading"); retry(i => i + 1);
    }}>다시 시도</button></div>;
  }
  return <>
    {status === "loading" && <div role="status">표와 관계를 불러오는 중…</div>}
    <iframe key={attempt} ref={ref} src={import.meta.env.BASE_URL + "drawdb/viewer.html"}
      title="drawDB 원본 스키마" referrerPolicy="no-referrer" style={{ height: status === "loading" ? 0 : height + 2 }}
      onError={() => setStatus("error")}
      onLoad={() => ref.current?.contentWindow?.postMessage({ app: "drawdb-local", action: "init", baseIndex, ...diagram }, location.origin)} />
  </>;
}
