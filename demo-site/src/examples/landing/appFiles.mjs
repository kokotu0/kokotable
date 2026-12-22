// 홈 코드 탭 · 첫 예시의 코드 보기 · 문서 컴파일 검사가 같은 네 파일을 읽는다.
// `opts` 를 주면 표 위 컨트롤에서 고른 값을 파일에 싣는다(행 선택 · 행 번호 · 그룹핑 · 컬럼 · 프리셋).
export function appFiles(read, mode, renderer, api, opts) {
  const data = read("data.ts").replace('"http://127.0.0.1:8765"', () => JSON.stringify(api));
  const source = read(mode + ".ts").replace('import { API, type OrderRow } from "./data";', "");
  let table = read("table.tsx");
  let app = read("App.tsx")
    .replace('from "./server"', 'from "./data"')
    .replace("kokotable/renderers/mui", "kokotable/renderers/" + renderer)
    .replaceAll("muiRenderer", renderer + "Renderer");
  if (opts) {
    const grouping = opts.grouping !== false;
    table = swap(table, "opts: Options = { rowNumbers: true, selection: true, grouping: true }",
      `opts: Options = { rowNumbers: ${opts.rowNumbers !== false}, selection: ${opts.selection !== false}, grouping: ${grouping}, columnSet: ${JSON.stringify(opts.columnSet ?? "basic")} }`);
    // 예제처럼 그룹핑을 끄면 프리셋 막대도 감춘다
    if (opts.presets === false || !grouping) {
      app = swap(app, 'import { createLocalStoragePresetStore, usePresets } from "kokotable";\n', "");
      app = swap(app, "KokoTable, PresetBar }", "KokoTable }");
      app = swap(app, 'const store = createLocalStoragePresetStore("my-app:presets");\n', "");
      app = swap(app, "  const presets = usePresets({ table, store });\n", "");
      app = swap(app, '\n    toolbarLeft={<>프리셋<PresetBar presets={presets} scopes={["user"]} /></>}', "");
    }
    if (!grouping) app = swap(app, " showEmptyGroupingBar", "");
  }
  return [
    ["데이터", "data.ts", source.trim() + "\n\n" + data],
    ["컬럼", "columns.tsx", read("columns.tsx")],
    ["표", "table.tsx", table],
    ["화면", "App.tsx", app],
  ];
}

/** 앱 파일이 바뀌어 고칠 자리를 못 찾으면 조용히 틀린 코드를 보이지 않고 멈춘다 */
function swap(text, from, to) {
  if (!text.includes(from)) throw new Error(`앱 파일에서 다음 자리를 찾지 못했습니다: ${from.trim()}`);
  return text.replace(from, () => to);
}

// 위 예제와 같은 선언을 순서대로 모아 상대 경로 없이 실행할 파일을 만든다.
export function singleApp(read, mode, renderer, api) {
  const imports = new Set();
  if (renderer === "mui" || renderer === "mantine") imports.add('import "kokotable/styles.css";');
  if (renderer === "mantine") imports.add('import "@mantine/core/styles.layer.css";');
  const parts = appFiles(read, mode, renderer, api).map(([title, , code]) => {
    const body = code.replace(/^import .*;$/gm, line => {
      if (!line.includes('from "./')) imports.add(line);
      return "";
    }).trim();
    return "// " + title + "\n" + body;
  });
  return [[...imports].join("\n"), ...parts].join("\n\n");
}
