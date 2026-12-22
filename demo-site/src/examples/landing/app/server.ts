import type { TableRequest, TableResponse } from "kokotable";
import { API, type OrderRow } from "./data";

export async function getRows(request: TableRequest, { signal }: { signal: AbortSignal }): Promise<TableResponse<OrderRow>> {
  const response = await fetch(API + "/orders/query", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request), signal,
  });
  if (!response.ok) throw new Error(response.statusText);
  return response.json();
}

export function useSource() {
  // 서버 모드 — 표에 조회 함수를 넘겨 조건에 맞는 한 쪽씩 받습니다.
  return { getRows };
}
