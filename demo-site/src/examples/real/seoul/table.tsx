// 선언 — 서울 아파트 매매 표의 열 · 표 훅 · 기본 피벗. 자료를 어디서 받는지는 data.ts, 그리는 곳은 App.tsx.
import { defineColumns, type PivotSpec, type TableSource } from "kokotable";
import { useKokoTable } from "kokotable/table";
import type { SeoulRow } from "./data";

const DISTRICTS = ["강남구", "강동구", "강북구", "강서구", "관악구", "광진구", "구로구", "금천구", "노원구",
  "도봉구", "동대문구", "동작구", "마포구", "서대문구", "서초구", "성동구", "성북구", "송파구",
  "양천구", "영등포구", "용산구", "은평구", "종로구", "중구", "중랑구"];
const BANDS = ["① 60 이하", "② 60 초과~85", "③ 85 초과~115", "④ 115 초과"];
const MATCH = ["연결", "미연결", "판별 보류"];
/** 실습 도구가 연산자를 모두 고르게 한다 */
const all = { operators: "all" } as const;

export const seoulColumns = defineColumns<SeoulRow>([
  { type: "text",    key: "district",    group: true, header: "자치구",         size: 140, options: DISTRICTS, filter: "multiSelect" },
  { type: "text",    key: "dong",        group: true, header: "법정동",         filter: all },
  { type: "text",    key: "name",        group: true, header: "건물명",         size: 210, filter: all },
  { type: "number",  key: "price",       header: "가격(만원)",     filter: all, agg: "avg" },
  { type: "number",  key: "area",        header: "전용면적(㎡)",   size: 165, filter: all, agg: "avg" },
  { type: "text",    key: "band",        group: true, header: "면적 구간(㎡)",  size: 165, options: BANDS, filter: "multiSelect" },
  { type: "date",    key: "signed",      group: true, header: "계약일",         filter: all },
  { type: "number",  key: "floor",       header: "층",             filter: all, agg: "avg" },
  { type: "number",  key: "built",       header: "건축년도",       filter: all, agg: "avg" },
  { type: "number",  key: "households",  header: "세대수",         filter: all, agg: "avg" },
  { type: "number",  key: "parking",     header: "세대당 주차",    size: 165, filter: all, agg: "avg" },
  { type: "text",    key: "complex",     group: true, header: "단지 코드",      filter: all },
  { type: "text",    key: "complexName", group: true, header: "단지명",         filter: all },
  { type: "boolean", key: "link",        group: true, header: "단지 연결 여부" },
  { type: "text",    key: "matchStatus", group: true, header: "연결 상태",      size: 140, options: MATCH, filter: "multiSelect" },
  // 표에는 없고 필터에만 — 이어진 단지의 이름 · 세대수 · 주차로 거래를 거른다
  { type: "relation", key: "estate", header: "거래 → 단지 (0..1)", hidden: "always", fields: [
    { key: "name",       header: "단지명",      type: "text" },
    { key: "households", header: "세대수",      type: "number" },
    { key: "parking",    header: "세대당 주차", type: "number" },
  ] },
]);

type Item = [label: string, value: unknown, unit?: string];

function Fields({ title, items }: { title: string; items: Item[] }) {
  return <div>
    <strong style={{ fontSize: 15 }}>{title}</strong>
    <dl style={{ margin: "8px 0 0", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 155px), 1fr))", gap: "12px 16px" }}>
      {items.map(([label, value, unit]) => <div key={label}>
        <dt style={{ fontSize: 13, opacity: 0.8 }}>{label}</dt>
        <dd style={{ margin: 0, fontWeight: 600 }}>
          {typeof value === "number" ? value.toLocaleString("ko-KR", { maximumFractionDigits: 4 }) + (unit ?? "")
            : typeof value === "string" && value ? value : "자료 없음"}
        </dd>
      </div>)}
    </dl>
  </div>;
}

/** 행을 펼치면 보이는 거래 상세 */
function SaleDetail({ row }: { row: SeoulRow }) {
  return <section aria-label="거래 상세" data-detail-id={String(row.idx)} style={{
    position: "sticky", left: 16, width: "min(100%, 900px, 100cqw - 88px)", display: "grid",
    gap: 16, padding: 4, textAlign: "left", whiteSpace: "normal", overflowWrap: "anywhere", lineHeight: 1.5,
  }}>
    <div style={{ fontSize: 13 }}>거래 상세 · 행 ID {row.idx}</div>
    <Fields title="매매 계약" items={[
      ["건물명", row.name], ["자치구", row.district], ["법정동", row.dong], ["계약일", row.signed], ["가격", row.price, "만원"],
      ["전용면적", row.area, "㎡"], ["층", row.floor, "층"], ["건축년도", row.built == null ? null : String(row.built)],
    ]} />
    <Fields title="단지 정보" items={[
      ["연결 상태", row.matchStatus],
      ...(row.link ? [["단지명", row.complexName], ["단지 코드", row.complex],
        ["세대수", row.households, "세대"], ["세대당 주차", row.parking, "대"]] as Item[] : []),
    ]} />
  </section>;
}

/** 표 — 자료 자리(`data` · `mode`)만 밖에서 받는다 */
export function useSeoulTable(source: TableSource<SeoulRow>) {
  return useKokoTable({
    features: { group: true },
    ...source,
    key: "seoul",
    columns: seoulColumns,
    searchIn: ["district", "dong", "name", "band", "complex", "complexName", "matchStatus"],
    initial: { pageSize: 50, sort: "-idx" },
    detail: { size: 48, iconSize: 22, render: (row) => <SaleDetail row={row} /> },
  });
}

/** 처음 보이는 필터 — 나머지는 '필터 더 보기' 안에 */
export const seoulPrimaryFilters = ["district", "dong", "link", "matchStatus", "band", "estate"];

/** 예시 조건 — 건축년도 2015년 · 1,000세대 · 세대당 주차 1.3대 이상 */
export const seoulPreset = { label: "신축 대단지", values: { built: 2015, households: 1000, parking: 1.3 } };

/** 기본 피벗 — 자치구 × 면적 구간, 거래 건수 · 평균 가격 · 단지 수 */
export const seoulPivot: PivotSpec = {
  axes: [[{ source: "district" }], [{ source: "band" }]],
  values: [
    { source: "price", agg: "count" },
    { source: "price", agg: "avg" },
    { source: "complex", agg: "count_distinct" },
  ],
};
