import { BACKEND_LABEL, STATIC_SITE, type Backend, type DemoSettings } from "./siteMode";

// 서버 폴더의 파일을 글자 그대로 읽는다. 없는 파일은 그 서버에 없는 기능이다(servers/<언어>/examples/connect)
const files = import.meta.glob<string>([
  "../../servers/*/examples/connect/*.{py,ts,rs,java}",
  "../../servers/*/examples/demo_shop/{models,tablequery,aggregations,Models,TableQueryDefinitions}.{py,ts,rs,java}",
  "../../servers/*/examples/{http,p90,Http,P90}.{ts,rs,java}",
  "../../servers/*/examples/edit_app.py",
], { query: "?raw", import: "default" });

const EXTENSION: Record<Backend, string> = { python: "py", node: "ts", rust: "rs", java: "java" };

/** 위 파일들이 가져다 쓰는 파일. 이것까지 옮겨야 복사한 코드가 돈다 */
const HELPERS: Record<Backend, string[]> = {
  python: ["demo_shop/aggregations.py"], node: ["http.ts", "p90.ts"], rust: ["p90.rs"], java: ["Http.java", "P90.java"],
};

/** 저장소 안 주소. 파일 이름은 네 서버가 같고 Java 만 클래스 이름으로 적는다 */
function pathOf(server: Backend, folder: "connect" | "demo_shop", name: string): string {
  const file = server !== "java" ? name
    : name === "tablequery" ? "TableQueryDefinitions"
    : name.replace(/(?:^|_)(\w)/g, (_all, first: string) => first.toUpperCase());
  return `servers/${server}/examples/${folder}/${file}.${EXTENSION[server]}`;
}

const exists = (server: Backend, name: string) => Object.hasOwn(files, `../../${pathOf(server, "connect", name)}`);

export const loadServerFile = (path: string): Promise<string> => files[`../../${path}`]!();

/** 고른 설정에 맞는 서버 코드. 그 서버에 없는 것을 골라 두었으면 있는 것으로 보이고 까닭을 적는다 */
export function serverCode({ backend, codeServer, codeDb: db, codeConnect, codeScope }: DemoSettings) {
  // 공개 사이트에는 백엔드를 고르는 칸이 없다
  const server = STATIC_SITE ? codeServer : backend;
  const connect = exists(server, codeConnect) ? codeConnect : "route";
  const canScope = exists(server, `${connect}_scoped`);
  const scope = canScope ? codeScope : "open";
  return {
    server, db, connect, scope,
    /** 서버 소스를 지우고 쓰는 설치에는 보일 파일이 없다 */
    available: exists(server, "route"),
    noRouter: exists(server, "router") ? undefined
      : `${BACKEND_LABEL[server]} 서버에는 준비된 라우터가 없어 주소를 직접 만듭니다.`,
    noScope: canScope ? undefined
      : `${BACKEND_LABEL[server]} 서버에는 사용자마다 행을 나누는 옵션이 없습니다. 데이터베이스의 뷰나 행 단위 보안(RLS)으로 나눕니다.`,
    tablequery: pathOf(server, "demo_shop", "tablequery"),
    models: pathOf(server, "demo_shop", "models"),
    database: pathOf(server, "connect", db),
    helpers: HELPERS[server].map((file) => `servers/${server}/examples/${file}`),
    /** 저장까지 하는 서버의 예 — Python 에만 있다 */
    saving: [`servers/${server}/examples/edit_app.py`].find((path) => Object.hasOwn(files, `../../${path}`)),
    connection: pathOf(server, "connect", scope === "scoped" ? `${connect}_scoped` : connect),
  };
}
