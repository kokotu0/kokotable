import { useEffect, useState } from "react";
import { API, type OrderRow } from "./data";

export function useSource() {
  const [rows, setRows] = useState<OrderRow[]>();
  const [error, setError] = useState<Error>();
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    fetch(API + "/orders/all", { signal })
      .then(response => {
        if (!response.ok) throw new Error(response.statusText);
        return response.json();
      })
      .then(setRows)
      .catch(reason => { if (!signal.aborted) setError(reason); });
    return () => controller.abort();
  }, []);
  if (error) throw error;
  // 클라이언트 모드 — 표에 주문 배열을 넘겨 브라우저에서 걸러냅니다.
  return { rows };
}
