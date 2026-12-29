import type { KokoTableInstance, PivotSpec, UsePivotOptions } from "kokotable";
import { usePivot, type PivotServerFn } from "kokotable";
import type { ServerPivotLongResponse } from "kokotable/engine";
import { DEMO_API, type OrderRow } from "./contract";
import { fetchMeasured, retryWake } from "../_frame/api";

export const orderSearchFields = ["order_no", "memo", "customer.name", "items.product.name", "status", "channel"];

function labelOf(source: string, value: unknown) {
  if (source === "paid" && value != null) return value ? "입금" : "미입금";
}

// 서버 모드의 피벗 — 표와 같은 조건과 명세를 POST 로 묻는다
// 데모 서버가 깨는 중이면 다시 보낸다
const askServer: PivotServerFn = async (body, { signal }) => retryWake(async () => (await fetchMeasured<ServerPivotLongResponse>(`${DEMO_API}/orders/pivot`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
  signal,
})).body, signal);

/** 표와 같은 조건(쪽 · 정렬은 빼고)의 교차표 — 현재 쪽 밖의 주문도 센다. `<PivotTable pivot={pivot} />` 로 그린다 */
export function useOrderPivot(table: KokoTableInstance<OrderRow>, spec: PivotSpec, onSpecChange?: (spec: PivotSpec) => void,
  onExchange?: (exchange: { request: Parameters<PivotServerFn>[0]; response: ServerPivotLongResponse }) => void,
  fields?: UsePivotOptions["fields"],
) {
  // 클라이언트 모드는 조건에 맞는 주문 전부를 브라우저가 세고, 서버 모드는 /orders/pivot 에 묻는다
  return usePivot(table, spec, {
    labelOf, onSpecChange, fields,
    getPivot: async (request, ctx) => {
      const response = await askServer(request, ctx);
      if (!ctx.signal.aborted) onExchange?.({ request, response });
      return response;
    },
  });
}
