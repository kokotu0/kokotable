export const API = "http://127.0.0.1:8765";

export interface OrderRow {
  idx: number;
  order_no: string;
  status: "대기" | "진행" | "완료" | "취소";
  channel: "온라인" | "매장" | "전화";
  ordered_at: string;
  amount: number;
  quantity: number;
  memo: string | null;
  paid: boolean;
  customer: { idx: number; name: string; grade: "VIP" | "GOLD" | "NORMAL"; region: string; city: string };
  items: { idx: number; product_idx: number; product: { idx: number; name: string; category: string }; quantity: number; unit_price: number }[];
}

// 지역과 상품 필터에 쓸 선택지
type Lists = {
  "/lookups/products": OrderRow["items"][number]["product"][];
  "/lookups/customers": OrderRow["customer"][];
};

export async function lookup<P extends keyof Lists>(path: P): Promise<Lists[P]> {
  const response = await fetch(API + path);
  if (!response.ok) throw new Error(response.statusText);
  return response.json();
}
