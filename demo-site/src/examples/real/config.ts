import { panelSource } from "../pivotConfig/source";
import details from "./details.tsx?raw";
import seoulData from "./seoul/data.ts?raw";
import seoulTable from "./seoul/table.tsx?raw";
import seoulPivotFile from "./seoul/pivot.tsx?raw";
import seoulApp from "./seoul/App.tsx?raw";
import { loadSeoulSample } from "./seoul/data";
import { seoulColumns, seoulPivot, seoulPreset, seoulPrimaryFilters } from "./seoul/table";
import tables from "../../../../scripts/real-data/tables.json";
import type { ComponentProps } from "react";
import type { RelationField } from "kokotable";
import type Analysis from "./Analysis";
import type { Renderer } from "../../siteMode";

type Config = ComponentProps<typeof Analysis>["config"];
export type Resource = Exclude<keyof typeof tables, "artist_tracks">;
export const titles: Record<Resource, string> = {
  seoul: "거래 내역", complexes: "단지별 가격", hits: "곡별 기록", spotify: "일간 순위",
  performers: "아티스트별", agencies: "소속사별", weekly_hits: "가온 곡별", gaon: "가온 주간 순위",
};

export const bases: Record<Resource, Pick<Config, "unit" | "related" | "direction"> & { table: string }> = {
  seoul: { table: "sales", unit: "거래 한 건", direction: "거래 → 단지", related: [] },
  complexes: { table: "complexes", unit: "단지 한 곳", direction: "단지 → 거래", related: [] },
  hits: { table: "songs", unit: "곡 한 곡", direction: "곡 → 일간 순위", related: [] },
  weekly_hits: { table: "songs", unit: "곡 한 곡", direction: "곡 → 가온 주간 순위", related: [] },
  performers: { table: "artists", unit: "아티스트 한 명 또는 한 팀", direction: "아티스트 → 참여 곡", related: [] },
  spotify: { table: "daily", unit: "한 곡의 하루 순위", direction: "일간 순위 → 곡·앨범", related: ["title", "album", "artist"] },
  gaon: { table: "weekly", unit: "한 곡의 한 주 순위", direction: "주간 순위 → 곡·앨범", related: ["title", "album", "artist"] },
  agencies: { table: "daily", unit: "소속사를 확인한 한 곡의 하루 순위", direction: "일간 순위 → 곡·소속사", related: ["title", "artist", "agency"] },
};

const choices: Record<string, string[]> = {
  district: ["강남구", "강동구", "강북구", "강서구", "관악구", "광진구", "구로구", "금천구", "노원구",
    "도봉구", "동대문구", "동작구", "마포구", "서대문구", "서초구", "성동구", "성북구", "송파구",
    "양천구", "영등포구", "용산구", "은평구", "종로구", "중구", "중랑구"],
  matchStatus: ["연결", "미연결", "판별 보류"],
  band: ["① 60 이하", "② 60 초과~85", "③ 85 초과~115", "④ 115 초과"],
  yr: ["2023", "2024", "2025"],
};

const primary: Record<Resource, string[]> = {
  seoul: seoulPrimaryFilters.filter((id) => id !== "estate"), complexes: ["name", "sales"],
  hits: ["artist", "weeks"], weekly_hits: ["artist", "weeks"],
  agencies: ["agency", "yr"], performers: ["artist", "songs"],
  spotify: ["artist", "position", "album"], gaon: ["week", "position", "album"],
};

const labels: Record<string, string> = {
  district: "자치구", dong: "법정동", name: "건물명", price: "가격(만원)", area: "전용면적(㎡)",
  band: "면적 구간(㎡)", signed: "계약일", floor: "층", built: "건축년도", households: "세대수",
  parking: "세대당 주차", complex: "단지 코드", link: "단지 연결 여부", matchStatus: "연결 상태", complexName: "단지명", artistId: "아티스트 ID", sales: "거래 건수",
  lowest: "최저(만원)", median: "중앙값(만원)", highest: "최고(만원)", title: "곡명", artist: "아티스트",
  best: "최고 순위", weeks: "진입 주수", days: "관측 일수", first_seen: "첫 관측", last_seen: "마지막 관측",
  album: "앨범", song: "곡 ID", observed: "관측일", position: "순위", week: "주차", songs: "고유 곡 수",
  agency: "소속사", yr: "연도",
};

const chartColumns: RelationField[] = [
  { key: "position", header: "순위", type: "number" },
  { key: "week", header: "주차", type: "text" },
];
const relations: Partial<Record<Resource, Config["relation"]>> = {
  seoul: {
    key: "estate", header: "거래 → 단지 (0..1)", source: "complexes", join: "complex",
    fields: [
      { key: "name", header: "단지명", type: "text" },
      { key: "households", header: labels.households, type: "number" },
      { key: "parking", header: labels.parking, type: "number" },
    ],
  },
  performers: {
    key: "tracks", header: "아티스트 → 참여 곡 (1:N)", source: "artist_tracks", join: "artistId",
    fields: [
      { key: "title", header: labels.title, type: "text" },
      { key: "best", header: labels.best, type: "number" },
      { key: "album", header: labels.album, type: "text" },
    ],
  },
  complexes: {
    key: "transactions", header: "단지 → 거래 (1:N)", source: "seoul", join: "complex",
    fields: [
      { key: "price", header: labels.price, type: "number" },
      { key: "area", header: labels.area, type: "number" },
      { key: "floor", header: labels.floor, type: "number" },
      { key: "built", header: labels.built, type: "number", operators: [
        "equals", "notEquals", "greaterThan", "lessThan", "greaterThanOrEqualTo", "lessThanOrEqualTo", "isNull",
      ] },
    ],
  },
  hits: { key: "entries", header: "곡 → 일간 순위 (1:N)", source: "spotify", join: "song", fields: chartColumns },
  weekly_hits: { key: "entries", header: "곡 → 가온 주간 순위 (1:N)", source: "gaon", join: "song", fields: chartColumns },
};

const songPivot: Config["pivot"] = {
  executionMode: "manual",
  spec: {
    axes: [[{ source: "weeks" }], [{ source: "best" }]],
    values: [{ source: "song", agg: "count" }],
  },
};

const pivots: Record<Resource, Config["pivot"]> = {
  spotify: {
    executionMode: "manual",
    spec: {
      axes: [[{ source: "observed", transform: "month" }], [{ source: "position" }]],
      values: [{ source: "position", agg: "count" }, { source: "position", agg: "avg" }],
    },
  },
  performers: {
    executionMode: "manual",
    spec: {
      axes: [[{ source: "songs" }], [{ source: "best" }]],
      values: [{ source: "artist", agg: "count" }],
    },
  },
  gaon: {
    executionMode: "manual",
    spec: {
      axes: [[{ source: "week" }], [{ source: "title" }]],
      values: [{ source: "position", agg: "avg" }, { source: "position", agg: "count" }],
    },
  },
  hits: songPivot,
  weekly_hits: songPivot,
  complexes: {
    executionMode: "manual",
    spec: {
      axes: [[{ source: "sales" }], [{ source: "district" }]],
      values: [{ source: "complex", agg: "count" }],
    },
  },
  seoul: { executionMode: "manual", spec: seoulPivot },
  agencies: {
    executionMode: "manual",
    spec: {
      axes: [[{ source: "agency" }], [{ source: "yr" }]],
      values: [
        { source: "song", agg: "count_distinct" },
        { source: "position", agg: "avg" },
      ],
    },
  },
};

export function configFor(name: Resource, client: boolean, url: string, searchMode: Config["searchMode"]): Config {
  const fields: Config["fields"] = Object.entries(tables[name]).filter(([k]) => k !== "idx").map(([key, type]) => ({
    key, header: name === "complexes" && key === "name" ? "단지명" : labels[key],
    type: type === "text" || type === "date" || type === "boolean" ? type : "number", choices: choices[key],
  }));
  const relation = relations[name];
  return {
    unit: bases[name].unit, direction: bases[name].direction, related: bases[name].related,
    name, title: titles[name], client, url, searchMode, fields, relation, pivot: pivots[name],
    primary: relation ? [...primary[name], relation.key] : primary[name],
    // 자료 · 선언을 파일로 옮긴 원본 — 실습 화면이 이것으로 표를 만든다
    declared: name === "seoul" ? { columns: seoulColumns, load: loadSeoulSample } : undefined,
    preset: name === "seoul" ? seoulPreset
      : name === "hits" ? { label: "10주 이상", values: { weeks: 10 } } : undefined,
  };
}

export function copyCode(source: string, config: Config, renderer: Renderer) {
  const action = renderer === "mui" ? 'import { Button as KitButton } from "@mui/material";'
    : renderer === "mantine" ? 'import { Button as KitButton } from "@mantine/core";' : "";
  const variant = renderer === "mui" ? 'variant === "outline" ? "outlined" : "contained"'
    : 'variant === "outline" ? "outline" : "filled"';
  const button = action ? `<KitButton size="${renderer === "mui" ? "small" : "xs"}" variant={${variant}} {...props} />`
    : '<button style={{ padding: "6px 12px", fontWeight: variant === "default" ? 600 : 400 }} {...props} />';
  return source
    .replace('import { rowDetail } from "./details";', () => details)
    .replace(/^import .* from "\.\.\/pivotConfig";$/m, () => panelSource(renderer))
    .replace('import { useKit } from "../../kits";', `// 키트 모양은 앱 루트의 <KokoProvider renderer={${renderer}Renderer}> 가 정한다 (kokotable/renderers/${renderer})`)
    .replace('import { useIsFetching, useQuery } from "@tanstack/react-query";', 'import { QueryClient, QueryClientProvider, useIsFetching, useQuery } from "@tanstack/react-query";')
    .replace("  const { Button } = useKit();\n", "")
    .replace('type Row =', `${action}
function Button({ variant, size: _size, ...props }: Pick<import("kokotable/renderers/core").RendererButtonProps,
  "type" | "onClick" | "aria-pressed" | "aria-expanded" | "disabled" | "children" | "variant" | "size">) {
  return ${button};
}

type Row =`)
    .replaceAll('className="practice-bar"', 'style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 8, marginBlock: 8 }}')
    .replace("export default Analysis;", `
const client = new QueryClient();
const config: Config = ${JSON.stringify(config, null, 2)};

export default function App() {
  return <QueryClientProvider client={client}><Analysis config={config} /></QueryClientProvider>;
}`);
}

/** 자료 · 선언 · 피벗 · 화면 파일을 한 파일로 — 로컬 import 를 빼고, 모듈마다 import 이름을 모아 맨 위에 둔다 */
function joinFiles(files: string[]): string {
  const modules = new Map<string, Set<string>>();
  const bodies = files.map((file) => file.split("\n").filter((line) => {
    const found = /^import (type )?\{ (.+) \} from "(.+)";$/.exec(line);
    if (!found) return !line.startsWith("import ");
    const [, allTypes, names, module] = found;
    if (module.startsWith("./")) return false;
    const set = modules.get(module) ?? new Set<string>();
    for (const name of names.split(",").map((n) => n.trim())) set.add(allTypes && !name.startsWith("type ") ? "type " + name : name);
    modules.set(module, set);
    return false;
  }).join("\n").trim());
  const imports = [...modules].map(([module, names]) => {
    // 값으로도 가져온 이름은 type 표시를 뗀다
    const list = [...names].filter((n) => !(n.startsWith("type ") && names.has(n.slice(5))));
    return `import { ${list.join(", ")} } from "${module}";`;
  });
  return [...imports, "", ...bodies].join("\n") + "\n";
}

/** 서울 실습 App.tsx 의 클라이언트 모드 받기 — 서버 모드 복사 코드에서는 getRows 한 줄로 바꾼다 */
const SEOUL_CLIENT_LOAD = `// 전체를 한 번 받아 rows 로 넘긴다 — 받는 동안은 undefined
  const [rows, setRows] = useState<SeoulRow[]>();
  useEffect(() => {
    const controller = new AbortController();
    loadSeoulSample(SEOUL_URL, controller.signal).then(setRows, () => {});
    return () => controller.abort();
  }, []);
  const table = useSeoulTable({ rows });`;

/** 자료를 파일로 옮긴 원본의 복사 코드 — 지금은 서울만 */
export function declaredCode(name: Resource, client: boolean, url: string, renderer: Renderer): string | undefined {
  if (name !== "seoul") return undefined;
  // 표본이면 한 번 받아 브라우저가 계산, 전체 자료면 데모 서버가 계산 — 고른 모드의 한 줄만 싣는다
  const app = client ? seoulApp : seoulApp
    .replace('import { loadSeoulSample, type SeoulRow } from "./data";', 'import { askSeoul, type SeoulRow } from "./data";')
    .replace('import { useEffect, useState } from "react";\n', "")
    .replace(SEOUL_CLIENT_LOAD, 'const table = useSeoulTable({ getRows: (request, { signal }) => askSeoul(SEOUL_URL + "/query", request, signal) });');
  if (!client && app.includes("loadSeoulSample")) throw new Error("서울 실습의 서버 모드 복사 코드를 만들지 못했습니다 — App.tsx 의 받는 줄이 바뀌었는지 보세요");
  const code = joinFiles([seoulData, seoulTable, seoulPivotFile, app])
    .replace('const SEOUL_URL = "https://example.com/real-data/sales/sample/seoul.json";', `const SEOUL_URL = ${JSON.stringify(url)};`);
  return `// 키트 모양은 앱 루트의 <KokoProvider renderer={${renderer}Renderer}> 가 정한다 (kokotable/renderers/${renderer})\n` + code;
}
