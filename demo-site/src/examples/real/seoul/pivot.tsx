// 피벗 — 표와 같은 조건(쪽 · 정렬 · 묶기는 빼고)으로 전체 행을 자치구 × 면적 구간으로 센다. 표와 따로 둔다.
import type { KokoTableInstance } from "kokotable";
import { PivotTable } from "kokotable/table";
import { usePivot } from "kokotable";
import { askSeoul, type SeoulRow } from "./data";
import { seoulPivot } from "./table";

export function SeoulPivot({ table, url }: { table: KokoTableInstance<SeoulRow>; url: string }) {
  // 클라이언트 모드는 조건에 맞는 행 전부를 브라우저가 세고, 서버 모드는 `<url>/pivot` 에 묻는다
  const pivot = usePivot(table, seoulPivot, { getPivot: (body, { signal }) => askSeoul(url + "/pivot", body, signal) });
  return <section aria-label="피벗 결과">
    <h3>자치구 × 면적 구간</h3>
    <PivotTable pivot={pivot} maxHeight={420} corner="자치구 × 면적 구간" />
  </section>;
}
