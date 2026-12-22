import { useMemo } from "react";
import schema from "../../../../scripts/real-data/schema.json";
import tables from "../../../../scripts/real-data/tables.json";
import { bases, titles, type Resource } from "./config";
import ReadOnlyDiagram from "./ReadOnlyDiagram";

const tableNames: Record<string, string> = {
  regions: "법정동", sales: "거래", complexes: "단지",
  daily: "일간 순위", weekly: "주간 순위", songs: "곡", albums: "앨범", credits: "참여", artists: "아티스트",
};

const fields: Record<string, string> = {
  regionId: "법정동 코드", district: "자치구", dong: "법정동", saleId: "거래 ID", lot: "지번",
  name: "건물명", date: "관측일", price: "가격(만원)", area: "전용면적(㎡)", floor: "층", year: "건축 연도",
  complexId: "단지 코드", match: "연결 상태", households: "세대수", parking: "총 주차 대수", approvalYear: "사용승인 연도",
  songId: "곡 ID", title: "곡명", week: "주차", rank: "순위", albumId: "앨범 ID", album: "앨범명",
  releaseDate: "발매일", artistId: "아티스트 ID", artist: "아티스트", agency: "소속사", position: "표기 순서",
};

function fieldLabel(table: string, key: string) {
  if (table === "sales" && key === "date") return "계약일";
  if (table === "complexes" && key === "name") return "단지명";
  return fields[key];
}

const derivation: Record<Resource, string> = {
  seoul: "거래마다 법정동 한 곳이 연결됩니다. 단지는 최대 한 곳이며, 연결되지 않은 거래도 표시합니다.",
  complexes: "한 단지에 연결된 여러 거래를 모아 건수와 가격을 구합니다. 연결된 거래가 있는 단지만 표시합니다.",
  hits: "곡마다 Spotify 일간 50위 안에 든 날과 주를 셉니다. 같은 주에 여러 번 들어도 한 주로 셉니다.",
  weekly_hits: "곡마다 가온 주간 순위에 오른 주의 수와 최고 순위를 구합니다.",
  spotify: "곡과 관측일마다 Spotify 일간 순위 한 건에 앨범과 참여자 목록을 붙입니다.",
  gaon: "곡과 주차마다 가온 주간 순위 한 건에 앨범과 참여자 목록을 붙입니다.",
  performers: "아티스트마다 Spotify 일간 50위 안에 든 곡 수와 최고 순위를 구합니다. 협업곡은 참여자마다 한 번씩 셉니다.",
  agencies: "참여자가 한 명 또는 한 그룹이고 소속사를 확인할 수 있는 곡의 일간 순위만 남깁니다.",
};

const outputLabels: Record<string, string> = {
  idx: "행 번호", signed: "계약일", band: "면적 구간(㎡)", built: "건축 연도", parking: "세대당 주차 대수",
  complex: "단지 코드", complexName: "단지명", matchStatus: "연결 판별 상태",
  link: "단지 연결 여부", sales: "거래 건수", lowest: "최저가(만원)",
  median: "중앙값(만원)", highest: "최고가(만원)", song: "곡 ID", observed: "관측일", position: "순위",
  best: "최고 순위", weeks: "진입 주수", days: "진입 일수", first_seen: "첫 관측일", last_seen: "마지막 관측일",
  songs: "고유 곡 수", yr: "관측 연도",
};

function diagram(sales: boolean) {
  const source = sales ? schema.sales : schema.music;
  const tables = source.map(t => ({
    name: t.name, label: tableNames[t.name],
    fields: Object.entries(t.fields).map(([name, type]) => ({
      name, label: fieldLabel(t.name, name), type, primary: t.primary.includes(name), missing: t.missing.some(k => k === name),
      foreign: Object.hasOwn(t.references, name),
    })),
  }));
  const links = source.flatMap((t, a) => Object.entries(t.references).map(([key, parent]) => {
    const b = tables.findIndex(table => table.name === parent);
    return { a, b, i: tables[a].fields.findIndex(f => f.name === key),
      j: tables[b].fields.findIndex(f => f.name === key), one: false };
  }));
  return { tables, links };
}

export default function Schema({ sales, name }: { sales: boolean; name: Resource }) {
  const source = useMemo(() => diagram(sales), [sales]);
  const output = Object.entries(tables[name]);
  const { table, unit } = bases[name];
  return <details className="practice-schema" open>
    <summary>기준 표 · {tableNames[table]} <span>한 행은 {unit}</span> <span>drawDB · 원본 표 {source.tables.length}개</span></summary>
    <div className="schema-basis">{derivation[name]}</div>
    <div className="schema-info">
      <span><b>열쇠</b> 기본 키{!sales && " (여럿이면 복합 키)"}</span>
      <span><b>n ─ 1</b> 외래 키 관계</span>
      <span><b>?</b> 빈 값 있음</span>
      <span><b>주황 띠</b> 기준 표</span>
      <span>원본 자료에서 확인한 키이며 SQL 제약은 없습니다.</span>
    </div>
    <ReadOnlyDiagram diagram={source} base={table} />
    <details className="schema-output" data-resource={name}>
      <summary>{titles[name]} 결과 열 <span>{name} · {output.length}개</span></summary>
      <dl>
        {output.map(([key, type]) => <div key={key}>
          <dt>{outputLabels[key] ?? fieldLabel(name, key)} {key === "idx" && <b>PK</b>}</dt>
          <dd><code>{key}</code> <span>{type.toUpperCase()}</span></dd>
        </div>)}
      </dl>
    </details>
  </details>;
}
