// 화면 — 자료(data.ts) · 선언(table.tsx)으로 표를 만들고, 피벗(pivot.tsx)을 표 아래 따로 둔다.
import { useEffect, useState } from "react";
import { KokoTable } from "kokotable/table";
import { type KokoTableInstance } from "kokotable";
import { loadSeoulSample, type SeoulRow } from "./data";
import { useSeoulTable } from "./table";
import { SeoulPivot } from "./pivot";

const SEOUL_URL = "https://example.com/real-data/sales/sample/seoul.json";

/** 결과 건수 — 조회 상태는 두 모드 모두 `table.status` 하나다 */
function Total({ table }: { table: KokoTableInstance<SeoulRow> }) {
  if (table.status === "loading") return <strong role="status" data-total="">조회 중…</strong>;
  if (table.status === "error") return <strong role="status" data-total="">조회 실패</strong>;
  return <strong role="status" data-total={table.total}>결과 {table.total.toLocaleString("ko-KR")}행</strong>;
}

export default function App() {
  // 전체를 한 번 받아 rows 로 넘긴다 — 받는 동안은 undefined
  const [rows, setRows] = useState<SeoulRow[]>();
  useEffect(() => {
    const controller = new AbortController();
    loadSeoulSample(SEOUL_URL, controller.signal).then(setRows, () => {});
    return () => controller.abort();
  }, []);
  const table = useSeoulTable({ rows });
  return <>
    <KokoTable table={table} title="거래 내역" toolbarLeft={<Total table={table} />}
      contentProps={{ stickyHeader: true, maxHeight: "58vh" }} />
    <SeoulPivot table={table} url={SEOUL_URL} />
  </>;
}
