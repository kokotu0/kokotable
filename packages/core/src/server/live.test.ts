// @vitest-environment node
/**
 * 실서버 왕복 — `KOKO_LIVE_URL`(예: http://localhost:8765, koko-table-server `examples/demo_app.py`)
 * 이 있을 때만 돈다. `tests/contract/requests/*.json`(koko 가 실제로 만드는 요청 19종)을
 * `POST {url}/orders/query` 로 보내 응답 봉투와 의미를 단언한다. 없으면 skip.
 */
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../../..");
const REQ_DIR = path.join(ROOT, "tests/contract/requests");
const BASE = process.env.KOKO_LIVE_URL;

interface Envelope {
  success?: boolean;
  data: Array<Record<string, unknown>>;
  meta?: { total_count?: number | null } | null;
  groups?: { nodes?: Array<{ group_key: string; group_value: unknown; count: number; aggregates?: Record<string, Record<string, unknown>> }> | null } | null;
}

async function post(request: unknown): Promise<{ status: number; body: Envelope }> {
  const res = await fetch(`${BASE}/orders/query`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(request),
  });
  const text = await res.text();
  let body: Envelope;
  try { body = JSON.parse(text) as Envelope; } catch { body = { data: [] }; }
  return { status: res.status, body };
}

function loadFixtures(): Record<string, Record<string, unknown>> {
  const out: Record<string, Record<string, unknown>> = {};
  for (const file of readdirSync(REQ_DIR).filter((f) => f.endsWith(".json")).sort()) {
    const payload = JSON.parse(readFileSync(path.join(REQ_DIR, file), "utf8"));
    out[payload.case ?? file.replace(/\.json$/, "")] = payload.request;
  }
  return out;
}

describe.skipIf(!BASE)("실서버 왕복 (KOKO_LIVE_URL)", () => {
  const fixtures = loadFixtures();

  it("요청 19종 전부 200 이고 응답 봉투(data/meta.total_count/groups) 모양이 맞다", async () => {
    const failures: string[] = [];
    for (const [name, request] of Object.entries(fixtures)) {
      const { status, body } = await post(request);
      if (status !== 200) { failures.push(`${name}: HTTP ${status} ${JSON.stringify(body).slice(0, 200)}`); continue; }
      if (!Array.isArray(body.data)) failures.push(`${name}: data 가 배열이 아님`);
      if (typeof body.meta?.total_count !== "number") failures.push(`${name}: meta.total_count 없음`);
    }
    expect(failures).toEqual([]);
  });

  const ALL = { pagination: { pageIndex: 0, pageSize: 999999 } };

  it("의미: 필터·페이지·정렬이 서버에서 적용된다", async () => {
    const all = await post(ALL);
    const total = all.body.meta!.total_count!;
    expect(total).toBeGreaterThan(0);
    expect(all.body.data).toHaveLength(total);

    // enum 단일 선택도 배열로 실린다 (fixture 03 의 모양)
    const done = await post({ columnFilters: [{ id: "status", value: ["완료"] }], columnFilterFns: { status: "inArray" }, ...ALL });
    expect(done.body.data.length).toBeGreaterThan(0);
    expect(done.body.data.every((r) => r.status === "완료")).toBe(true);
    expect(done.body.meta!.total_count!).toBeLessThan(total);

    const zero = await post({ pagination: { pageIndex: 0, pageSize: 0 } });   // LIMIT 0 — 0건, total 은 그대로
    expect(zero.body.data).toHaveLength(0);
    expect(zero.body.meta!.total_count).toBe(total);

    const hasChild = await post({ columnFilters: [{ id: "items", value: true }], columnFilterFns: { items: "hasChild" }, ...ALL });
    const hasNotChild = await post({ columnFilters: [{ id: "items", value: true }], columnFilterFns: { items: "hasNotChild" }, ...ALL });
    expect(hasChild.body.meta!.total_count! + hasNotChild.body.meta!.total_count!).toBe(total);
    expect(hasChild.body.meta!.total_count!).toBeGreaterThan(0);

    const hasAny = await post({ columnFilters: [{ id: "items", value: { groups: [{ conditions: [{ column: "quantity", operator: "greaterThan", value: 8 }] }] } }], columnFilterFns: { items: "hasAny" }, ...ALL });
    expect(hasAny.body.meta!.total_count!).toBeLessThan(hasChild.body.meta!.total_count!);

    const fuzzy = await post({ columnFilters: [{ id: "name", value: "도담" }], columnFilterFns: { name: "fuzzy" }, ...ALL });
    expect(fuzzy.body.data.length).toBeGreaterThan(0);              // "도 담 상사" 를 공백 무시로 찾는다
    expect(fuzzy.body.data.every((r) => String(r.name).replace(/\s+/g, "").includes("도담"))).toBe(true);

    const range = await post({ columnFilters: [{ id: "amount", value: [10000, null] }], columnFilterFns: { amount: "betweenInclusive" }, ...ALL });
    expect(range.body.data.every((r) => (r.amount as number) >= 10000)).toBe(true);

    const sorted = await post({ sorting: [{ id: "planned_process_date", desc: false }, { id: "idx", desc: true }], ...ALL });
    const dates = sorted.body.data.map((r) => String(r.planned_process_date));
    expect([...dates].sort()).toEqual(dates);

    const page2 = await post({ pagination: { pageIndex: 1, pageSize: 5 }, sorting: [{ id: "idx", desc: false }] });
    const byIdx = all.body.data.slice().sort((a, b) => (a.idx as number) - (b.idx as number));
    expect(page2.body.data.map((r) => r.idx)).toEqual(byIdx.slice(5, 10).map((r) => r.idx));

    const global = await post({ globalFilter: "ACME", ...ALL });
    expect(global.body.data.length).toBeGreaterThan(0);
    expect(global.body.data.every((r) => String(r.name).toLowerCase().includes("acme"))).toBe(true);
  });

  it("의미: 그룹핑 최상위 노드 → groupExpansion 확장 → 말단 행이 백엔드 규칙대로 온다", async () => {
    const base = { grouping: ["status", "region"], aggregation: { amount: ["sum"] }, pagination: { pageIndex: 0, pageSize: 30 } };
    const roots = await post({ ...base, groupExpansion: { path: [], offset: 0, limit: 30 } });   // koko toWireRequest 가 만드는 모양
    const nodes = roots.body.groups?.nodes ?? [];
    expect(nodes.length).toBeGreaterThan(0);
    expect(nodes.every((n) => n.group_key === "status")).toBe(true);
    const all = await post(ALL);
    expect(nodes.reduce((s, n) => s + n.count, 0)).toBe(all.body.meta!.total_count);
    expect(nodes.every((n) => typeof n.aggregates?.amount?.sum === "number")).toBe(true);

    const first = nodes[0]!;
    const depth1 = await post({ ...base, groupExpansion: { path: [{ key: "status", value: first.group_value }], offset: 0, limit: 50 } });
    const children = depth1.body.groups?.nodes ?? [];
    expect(children.length).toBeGreaterThan(0);
    expect(children.every((n) => n.group_key === "region")).toBe(true);
    expect(children.reduce((s, n) => s + n.count, 0)).toBe(first.count);

    const child = children[0]!;
    const leaves = await post({ ...base, groupExpansion: { path: [{ key: "status", value: first.group_value }, { key: "region", value: child.group_value }], offset: 0, limit: 50 } });
    expect(leaves.body.data.length).toBe(Math.min(child.count, 50));
    expect(leaves.body.data.every((r) => r.status === first.group_value && (r.region ?? null) === (child.group_value ?? null))).toBe(true);

    // 더 보기: limit 보다 많으면 offset 으로 이어 받는다
    const small = await post({ ...base, groupExpansion: { path: [{ key: "status", value: first.group_value }, { key: "region", value: child.group_value }], offset: 0, limit: 2 } });
    expect(small.body.data.length).toBe(Math.min(child.count, 2));
    expect(small.body.meta!.total_count).toBe(child.count);
  });

  it("의미: 가상 열 값이 응답 행에 실린다", async () => {
    const res = await post({ virtualColumns: { vc_1: { expr: "{amount} * 2", type: "number" }, vc_label: { expr: "[{idx}]{name}", type: "string" } }, pagination: { pageIndex: 0, pageSize: 5 } });
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(5);
    const row = res.body.data[0]!;
    expect(row.vc_1).toBe((row.amount as number) * 2);
    expect(row.vc_label).toBe(`[${row.idx}]${row.name}`);
  });
});
