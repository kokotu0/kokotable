// 공개 공유 · 임베드 페이지(#/share) — 앱이 쓰는 그대로: 표 정의에 urlSync 를 켜면 조건(tp)과 피벗 보기(pv)가 주소에 실리고,
// ?embed=1 이면 표 옵션 embed 로 보기만 하는 모양이 된다. 노션 /embed · 슬랙에 이 주소를 붙인다
import { useState } from "react";
import { defineColumns, type GetRows, type PivotSpec, type TableRequest, type TableResponse } from "kokotable";
import { KokoTable, PivotTable, useKokoTable } from "kokotable/table";
import { DEMO_API, type OrderRow } from "./examples/_shared/contract";
import { STATIC_SITE, useDemoSettings } from "./siteMode";
import { useOrderPivot, orderSearchFields } from "./examples/_shared/orderPivot";
import { fetchMeasured, retryWake, useAllRows } from "./examples/_frame/api";
import "./examples/_frame/appearance.css";

const CHANNELS = ["온라인", "매장", "전화"];
const GRADES = ["VIP", "GOLD", "NORMAL"];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 210 },
  { type: "text", key: "channel", header: "채널", options: CHANNELS },
  { type: "text", key: "customer.grade", header: "고객 등급", options: GRADES, filter: "multiSelect" },
  { type: "number", key: "amount", header: "금액" },
  { type: "date", key: "ordered_at", header: "주문일" },
]);

// 연도로 접어 시작 — 연도 머리를 누르면 그 해의 분기로 들어간다
const spec: PivotSpec = {
  axes: [[{ source: "channel" }, { source: "customer.grade" }], [{ source: "ordered_at", transform: "year" }, { source: "ordered_at", transform: "quarter" }]],
  values: [{ agg: "sum", source: "amount" }],
  depth: { rows: 1, columns: 1 },
};

const readOrders: GetRows<OrderRow> = async (request: TableRequest, { signal }) =>
  retryWake(async () => (await fetchMeasured<TableResponse<OrderRow>>(`${DEMO_API}/orders/query`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
    signal,
  })).body, signal);

const embedded = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("embed");

export default function SharePage() {
  // 표 모양은 문서 사이트의 데모 설정(키트 · 간격 · 줄무늬)을 따른다
  const { renderer, spacing, striped, lines } = useDemoSettings();
  const all = useAllRows("orders", STATIC_SITE).value;
  if (all.state === "error") throw all.error;
  const table = useKokoTable({
    ...(STATIC_SITE ? { rows: all.state === "ok" ? all.value.body as OrderRow[] : undefined } : { getRows: readOrders }),
    columns,
    searchIn: orderSearchFields,
    urlSync: true,
    embed: embedded,
    initial: { pageSize: embedded ? 5 : 10 },
  });
  const pivot = useOrderPivot(table, spec);
  return (
    <main className={`share-page koko-demo shop-shadcn${embedded ? " share-embed" : ""}`}
      data-renderer={renderer} data-spacing={spacing} data-striped={striped} data-lines={lines}>
      {!embedded && (
        <header className="share-head">
          <h1>주문 교차표 공유</h1>
          <p>조건을 걸고 교차표를 접거나 들어간 뒤 링크를 복사하세요. 받은 사람도 같은 화면을 봅니다. 노션에는 <code>/embed</code> 로, 슬랙에는 그냥 붙입니다.</p>
          <ShareButtons />
        </header>
      )}
      <KokoTable table={table} />
      <PivotTable pivot={pivot} heatmap totalBars maxHeight={embedded ? 260 : 420} corner="채널 \ 주문일" />
    </main>
  );
}

/** 지금 주소(조건 · 피벗 보기가 실린) 그대로, 임베드 주소는 embed=1 을 더해서 */
function ShareButtons() {
  const [done, setDone] = useState<string | null>(null);
  const copy = async (what: "link" | "embed") => {
    const url = new URL(window.location.href);
    if (what === "embed") url.searchParams.set("embed", "1");
    try {
      await navigator.clipboard.writeText(url.toString());
      setDone(what === "link" ? "링크를 복사했습니다" : "임베드 주소를 복사했습니다 — 노션에서 /embed 뒤에 붙이세요");
    } catch {
      setDone("복사하지 못했습니다 — 주소창의 주소를 쓰세요");
    }
  };
  return (
    <div className="share-actions">
      <button type="button" onClick={() => void copy("link")}>링크 복사</button>
      <button type="button" onClick={() => void copy("embed")}>노션 임베드 주소 복사</button>
      <span role="status">{done}</span>
    </div>
  );
}
