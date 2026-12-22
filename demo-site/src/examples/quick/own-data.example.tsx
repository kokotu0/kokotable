import { lazy, Suspense, useMemo, useRef, useState } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import { Example } from "@hq/library-docs";
import { useExampleCode } from "../../code/useExampleCode";
import appearance from "../_frame/appearance.css?raw";
import { exampleResetHint, resetExampleSettings, useDemoSettings } from "../../siteMode";
import { lines, ownCode, readInput, sample, type InputData } from "./ownData";

const Playground = lazy(() => import("./files/Playground"));

type Row = InputData["rows"][number];

function Result({ data }: { data: InputData }) {
  const { searchMode, density } = useDemoSettings();
  const columns = useMemo(() => defineColumns<Row>(data.fields.map(({ key, header, type }) => ({ type, key, header }))), [data]);
  const table = useKokoTable({ rows: data.rows, columns, apply: searchMode === "auto" ? "instant" : "button" });
  return <div className="ex-live shop-shadcn"><KokoTable table={table} density={density} /></div>;
}

export function OwnData() {
  const { searchMode, renderer, striped, spacing, density, lines: tableLines } = useDemoSettings();
  const ref = useRef<HTMLElement>(null);
  const [columns, setColumns] = useState(() => lines(sample.fields));
  const [rows, setRows] = useState(() => lines(sample.rows));
  const [result, setResult] = useState({ data: sample, revision: 0 });
  const [error, setError] = useState<{ field: string; message: string }>();
  const [files, setFiles] = useState(false);
  const [fileCode, setFileCode] = useState("");
  const [session, setSession] = useState(0);
  const manualCode = useMemo(() => ownCode(result.data, renderer, searchMode, { density, striped, spacing, lines: tableLines, appearance }),
    [result.data, renderer, searchMode, density, striped, spacing, tableLines]);
  const source = files ? fileCode : manualCode;
  useExampleCode(ref, source);

  function apply(data: InputData) {
    setResult((previous) => ({ data, revision: previous.revision + 1 }));
    setError(undefined);
  }
  function restore() {
    setColumns(lines(sample.fields));
    setRows(lines(sample.rows));
    apply(sample);
  }
  const web = (
    <>
      <form style={{ display: "grid", gap: 16, padding: 16 }} autoComplete="off" onSubmit={(event) => {
        event.preventDefault();
        const next = readInput(columns, rows);
        if ("message" in next) setError(next);
        else apply(next);
      }}>
        <span>서버 모드에서도 이 표는 브라우저에서만 계산합니다. 입력한 열과 행은 서버나 설정 링크에 보내지 않으며 새로고침하면 사라집니다.</span>
        <div style={{display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,260px),1fr))"}}>
          <label>열 JSON<textarea style={{display: "block", width: "100%"}} value={columns} onChange={(e) => setColumns(e.target.value)} aria-invalid={error?.field === "열"} rows={6} spellCheck={false} /></label>
          <label>행 JSON<textarea style={{display: "block", width: "100%"}} value={rows} onChange={(e) => setRows(e.target.value)} aria-invalid={error?.field === "행"} rows={6} spellCheck={false} /></label>
        </div>
        {error && <p role="alert">{error.message} 표와 코드는 그대로입니다.</p>}
        <div>
          <button className="ex-btn" type="submit">표에 적용</button>
          <button className="ex-btn" type="button" onClick={restore}>예시 복원</button>
        </div>
        <span role="status">적용한 열 {result.data.fields.length}개 · {result.data.rows.length ? `행 ${result.data.rows.length}개` : "행이 없습니다."}</span>
      </form>
      <Result key={result.revision} data={result.data} />
    </>
  );
  return (
    <section ref={ref} className="ex own-data koko-demo" data-example="quick/own-data" data-renderer={renderer} data-striped={striped} data-spacing={spacing} data-lines={tableLines}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, padding: 12 }}>
        <button className="ex-btn" aria-pressed={files} onClick={() => setFiles(true)}>파일 열기</button>
        <button className="ex-btn" aria-pressed={!files} onClick={() => { setFiles(false); setFileCode(""); }}>JSON 직접 입력</button>
      </div>
      {files ? <Suspense fallback={<p role="status">파일 실습 준비 중…</p>}>
        <Playground key={session} source={fileCode} onCode={setFileCode} onReset={() => {
          setSession(session + 1);
          setFileCode("");
          resetExampleSettings();
        }} />
      </Suspense> : <>
      <div className="exf-help">복사하면 마지막으로 적용한 열과 행도 파일에 포함됩니다. {exampleResetHint}</div>
      <Example title="내 데이터로 표 만들기" fileName="MyTable.tsx" web={web}
        source={source} usage={source.slice(source.indexOf("const columns ="))}
        onReset={() => { restore(); resetExampleSettings(); }} />
      </>}
    </section>
  );
}
