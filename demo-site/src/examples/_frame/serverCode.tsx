import { useEffect, useState } from "react";
import { CodeBlock } from "../../code/CodeBlock";
import { loadServerFile, serverCode } from "../../serverFiles";
import { BACKEND_LABEL, CODE_CONNECT_LABEL, CODE_DB_LABEL, CODE_SCOPE_LABEL, useDemoSettings } from "../../siteMode";
import type { DemoResource } from "../_shared/contract";

function ServerFile({ path }: { path: string }) {
  const [text, setText] = useState<string | Error>();
  useEffect(() => {
    let cancelled = false;
    loadServerFile(path).then((code) => !cancelled && setText(code), (error: Error) => !cancelled && setText(error));
    return () => {
      cancelled = true;
    };
  }, [path]);
  if (text === undefined) return <p className="ex-note">{path} 을 불러오는 중…</p>;
  if (text instanceof Error) return <p className="ex-error-text">{path} 을 불러오지 못했습니다: {text.message}</p>;
  return <CodeBlock code={text} language={path.split(".").at(-1)} label={path} />;
}

/** 서버 코드 탭. 데모 설정에서 고른 것에 맞는 파일을 통째로 보인다. `edits` 는 표에서 고치는 예제다 */
export function ServerCodePanel({ resource, edits }: { resource: DemoResource; edits?: boolean }) {
  const settings = useDemoSettings();
  const code = serverCode(settings);
  return (
    <div className="ex-model">
      <p className="ex-note">
        <strong>{[BACKEND_LABEL[code.server], CODE_DB_LABEL[code.db], CODE_CONNECT_LABEL[code.connect], `권한 조건 ${CODE_SCOPE_LABEL[code.scope]}`].join(" · ")}</strong>
        {" "}— 화면 위 데모 설정의 ‘서버 코드’에서 바꿉니다.
        {settings.codeConnect !== code.connect && ` ${code.noRouter}`}
        {settings.codeScope !== code.scope && ` ${code.noScope}`}
      </p>
      <p className="ex-note">
        모두 저장소에서 실제로 도는 파일입니다. 표 선언과 모델은 데모 서버가 쓰는 것이고, 연결과 데이터베이스는 시험이 SQLite와 PostgreSQL에서 띄워 봅니다.
        설정을 바꾸면 보이는 코드만 바뀌고, 예제의 데이터는 늘 같은 SQLite 파일에서 옵니다.
      </p>
      <p className="ex-note">
        내 앱으로 옮길 때는 접어 둔 파일까지 이름표의 경로대로 두고, ‘데이터베이스’ 파일이 연 것을 ‘연결’ 파일의 <code>connect</code>에 넘깁니다.
        {code.server === "node" && <> 앱에서는 <code>src/index.js</code> 대신 <code>kokotable-server</code>에서 가져옵니다.</>}
      </p>
      {/* 설정을 바꾸면 달라지는 것부터 */}
      <h4>연결</h4>
      {resource !== "orders" && <p className="ex-note">주문 표를 여는 예입니다. 이 예제의 <code>{resource}</code>도 같은 방법으로 엽니다.</p>}
      <ServerFile key={code.connection} path={code.connection} />
      <h4>데이터베이스</h4>
      <ServerFile key={code.database} path={code.database} />
      <h4>표 선언</h4>
      <ServerFile key={code.tablequery} path={code.tablequery} />
      {edits && (code.saving ? (
        <details className="ex-fold">
          <summary>저장</summary>
          <p className="ex-note">
            데모 서버는 읽기만 하므로 이 예제의 저장은 브라우저가 흉내 냅니다. 아래는 주문과 그 줄을 실제로 저장하는, 따로 뜨는 서버입니다.
          </p>
          <ServerFile path={code.saving} />
        </details>
      ) : (
        <p className="ex-note">저장하는 기능(<code>Records</code>)은 아직 Python 서버에만 있습니다. {BACKEND_LABEL[code.server]}에서는 저장하는 주소를 직접 만듭니다.</p>
      ))}
      <details className="ex-fold">
        <summary>모델</summary>
        <ServerFile key={code.models} path={code.models} />
      </details>
      <details className="ex-fold">
        <summary>함께 옮길 파일</summary>
        {code.helpers.map((path) => <ServerFile key={path} path={path} />)}
      </details>
    </div>
  );
}
