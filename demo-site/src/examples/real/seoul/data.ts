// 자료 — 서울 아파트 매매. 표본은 JSON 두 개(거래 · 단지)를 받아 잇고, 전체 자료는 데모 서버가 계산한다.

/** 단지 한 곳 — 거래에 0..1 곳이 이어진다 */
export interface Estate {
  idx: number;
  district: string;
  dong: string;
  name: string;
  sales: number;
  lowest: number;
  median: number;
  highest: number;
  complex: string;
  households: number | null;
  parking: number | null;
}

/** 거래 한 건 */
export interface SeoulRow {
  idx: number;
  district: string;
  dong: string;
  name: string;
  price: number;
  area: number;
  band: string;
  signed: string;
  floor: number;
  built: number | null;
  households: number | null;
  parking: number | null;
  complex: string | null;
  complexName: string | null;
  link: boolean;
  matchStatus: string;
  /** 이어진 단지 — 관계 필터가 이 목록에서 조건을 찾는다 */
  estate: Estate[];
}

async function read<T>(url: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error("자료 조회 실패 (" + response.status + ")");
  return response.json();
}

/** 데모 서버에 묻기 — 본문(표의 조건 · 피벗 질문)을 POST 하고 JSON 답을 읽는다. 앱에서는 쓰는 HTTP 도구로 바꾼다 */
export async function askSeoul<T>(url: string, body: unknown, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal });
  if (!response.ok) throw Object.assign(new Error("자료 조회 실패 (" + response.status + ")"), { status: response.status });
  return response.json();
}

/** 표본 — 거래 JSON 옆의 complexes.json 을 단지 코드(`complex`)로 잇는다 */
export async function loadSeoulSample(url: string, signal?: AbortSignal): Promise<SeoulRow[]> {
  const [sales, estates] = await Promise.all([
    read<Omit<SeoulRow, "estate">[]>(url, signal),
    read<Estate[]>(new URL("complexes.json", url).href, signal),
  ]);
  const byComplex = new Map(estates.map((estate) => [estate.complex, estate]));
  return sales.map((sale) => {
    const estate = sale.complex ? byComplex.get(sale.complex) : undefined;
    return { ...sale, estate: estate ? [estate] : [] };
  });
}
