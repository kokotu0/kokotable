/**
 * 클라이언트 계산 비용은 npm run bench, GC 전후 힙까지 보려면
 * node --expose-gc --import tsx packages/core/bench/clientPipeline.bench.ts 로 잰다.
 */
import { createHash } from "node:crypto";
import { aggregations, defineAggregation } from "../src/grouping/aggregate";
import { deriveOperators } from "../src/columnFilters/deriveOperators";
import { resolveCascadeOptions } from "../src/columnFilters/cascade";
import { runClientQuery } from "../src/client/runClientQuery";
import { groupRows, flattenGroups, allGroupPaths } from "../src/grouping/groupRows";
import { runClientPivot, transposePivot, type PivotSpec } from "../src/pivot/runClientPivot";
import type { TableColumnDefs } from "../src/types/column";
import type { TableRequest } from "../src/contract";

interface Row {
  idx: number;
  customer: string;
  channel: string;
  region: string;
  status: string;
  amount: number | null;
  quantity: number;
  ordered_at: string;
  memo: string | null;
  active: boolean;
}

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CHANNELS = ["쿠팡", "네이버", "자사몰", "오프라인"];
const REGIONS = ["서울", "부산", "대구", "광주", "대전"];
const STATUSES = ["대기", "진행", "완료", "취소"];

function makeRows(count: number): Row[] {
  const random = mulberry32(1);
  const pick = <T,>(list: T[]): T => list[Math.floor(random() * list.length)]!;
  return Array.from({ length: count }, (_, i) => ({
    idx: i + 1,
    customer: `거래처 ${Math.floor(random() * 500)}`,
    channel: pick(CHANNELS),
    region: pick(REGIONS),
    status: pick(STATUSES),
    amount: random() < 0.1 ? null : Math.round(random() * 5_000_000),
    quantity: Math.floor(random() * 30),
    ordered_at: `2025-0${1 + Math.floor(random() * 6)}-${String(1 + Math.floor(random() * 28)).padStart(2, "0")}T09:00:00`,
    memo: random() < 0.3 ? null : "메모",
    active: random() > 0.3,
  }));
}

const columns: TableColumnDefs<Row> = [
  { id: "idx", header: "번호", meta: { dataType: "number" } },
  { id: "customer", header: "거래처", meta: { dataType: "text" } },
  { id: "channel", header: "채널", meta: { dataType: "enum" }, filter: { variant: "select" } },
  { id: "region", header: "지역", meta: { dataType: "enum" }, filter: { variant: "multiSelect" } },
  { id: "status", header: "상태", meta: { dataType: "enum" }, filter: { variant: "select" } },
  { id: "amount", header: "금액", meta: { dataType: "number" } },
  { id: "quantity", header: "수량", meta: { dataType: "number" } },
  { id: "ordered_at", header: "주문일", meta: { dataType: "date" } },
  { id: "memo", header: "메모", meta: { dataType: "text" } },
  { id: "active", header: "사용", meta: { dataType: "boolean" } },
];

const operators = deriveOperators(columns);

const rounds = Number(process.env.PERF_ROUNDS ?? 9);
if (!Number.isSafeInteger(rounds) || rounds < 1) throw new Error("PERF_ROUNDS는 양의 정수여야 합니다");
const heap = () => process.memoryUsage().heapUsed;
const ms = (n: number) => Number(n.toFixed(4));
let reads = 0;
let p90Inputs = 0;
const custom = aggregations.with({ add: [defineAggregation({
  id: "p90", label: "90분위", shortLabel: "P90", server: true,
  applies: (type) => type === "number",
  compute(values) {
    p90Inputs += values.length;
    const sorted = values.filter((v): v is number => typeof v === "number").sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length * 0.9)] ?? null;
  },
})] });

function bench(size: number, name: string, fn: () => unknown, batch = 1) {
  reads = p90Inputs = 0;
  const start = performance.now();
  fn();
  const first = ms(performance.now() - start);
  const work = { reads: reads || undefined, p90Inputs: p90Inputs || undefined };
  // 두 번째 준비 실행의 결과 전체를 시간 밖에서 대조한다.
  const hash = createHash("sha256").update(JSON.stringify(fn())).digest("hex").slice(0, 16);
  const times: number[] = [];
  global.gc?.();
  const before = heap();
  let firstKiB = 0;
  for (let i = 0; i < rounds; i++) {
    const t = performance.now();
    for (let j = 0; j < batch; j++) fn();
    times.push((performance.now() - t) / batch);
    if (i === 0) firstKiB = Math.round((heap() - before) / 1024);
  }
  global.gc?.();
  const retainedKiB = global.gc ? Math.round((heap() - before) / 1024) : undefined;
  times.sort((a, b) => a - b);
  const median = (times[Math.floor((rounds - 1) / 2)]! + times[Math.floor(rounds / 2)]!) / 2;
  console.log("CORE", JSON.stringify({
    size, name, rounds, batch, first, median: ms(median), min: ms(times[0]!), max: ms(times[rounds - 1]!),
    p95: rounds >= 20 ? ms(times[Math.ceil(rounds * 0.95) - 1]!) : undefined,
    firstKiB, retainedKiB, ...work, hash,
  }));
}

for (const size of [1_000, 10_000, 30_000]) {
  const rows = makeRows(size);

  const request: TableRequest = {
    columnFilters: [
      { id: "customer", value: "거래처 1" },
      { id: "amount", value: [100_000, 4_000_000] },
      { id: "region", value: ["서울", "부산"] },
      { id: "ordered_at", value: ["2025-01-01", "2025-03-31"] },
    ],
    columnFilterFns: operators,
    sorting: [{ id: "amount", desc: true }],
    pagination: { pageIndex: 0, pageSize: 30 },
  };

  const page = { pageIndex: 0, pageSize: 30 };
  bench(size, "filter4Sort", () => runClientQuery(rows, columns, request));
  bench(size, "page", () => runClientQuery(rows, columns, { pagination: page }));
  bench(size, "global", () => runClientQuery(rows, columns, { globalFilter: "거래처 1" }));
  bench(size, "sort", () => runClientQuery(rows, columns, {
    sorting: [{ id: "amount", desc: true }], pagination: page,
  }));

  const related = rows.map((row) => ({
    ...row,
    buyer: { name: row.customer },
    items: [{ product: { name: row.channel } }, { product: { name: row.region } }],
  }));
  const extra: TableColumnDefs<Row> = [
    ...columns,
    { id: "buyer.name", header: "구매자", meta: { dataType: "text" } },
    { id: "items", header: "품목", filter: { variant: "relation" } },
    {
      id: "total", header: "합계", meta: { dataType: "number" },
      accessorFn: (row) => {
        reads++;
        return row.amount === null ? null : row.amount * row.quantity;
      },
    },
  ];
  bench(size, "filterRelation", () => runClientQuery(related, extra, {
    columnFilters: [{ id: "items", value: { groups: [
      { conditions: [{ column: "product.name", operator: "equals", value: "서울" }] },
    ] } }],
    columnFilterFns: { items: "hasAny" }, pagination: page,
  }));
  bench(size, "globalRelation", () => runClientQuery(related, extra, {
    globalFilter: "서울", pagination: page,
  }, { globalFilterFields: ["items.product.name"] }));
  bench(size, "filterComputed", () => runClientQuery(rows, extra, {
    columnFilters: [{ id: "total", value: 10_000_000 }],
    columnFilterFns: { total: "greaterThanOrEqualTo" }, pagination: page,
  }));
  for (const [name, id] of [["sortRelation", "buyer.name"], ["sortComputed", "total"]] as const) {
    bench(size, name, () => runClientQuery(related, extra, { sorting: [{ id, desc: true }], pagination: page }));
  }

  const grouping = ["channel", "region"];
  const group = () => groupRows(rows, {
    grouping, columns, aggregation: { amount: ["sum", "avg"], quantity: ["sum"] },
  });
  bench(size, "group", group);
  bench(size, "groupCustom", () => groupRows(rows, {
    grouping, columns, aggregation: { amount: ["p90", "sum"] }, aggregations: custom,
  }));
  const tree = group();
  const expanded = new Set(allGroupPaths(tree));
  bench(size, "expand", () => flattenGroups(tree, { expanded }));

  const pivot: PivotSpec = {
    axes: [
      [{ source: "channel" }, { source: "region" }],
      [{ source: "ordered_at", transform: "quarter" }, { source: "ordered_at", transform: "month" }],
    ],
    values: [{ agg: "SUM", source: "amount" }],
  };
  const transposed = transposePivot(pivot);
  const multi: PivotSpec = {
    ...pivot,
    values: [...pivot.values, { agg: "AVG", source: "amount" }, { agg: "COUNT", source: "quantity" }],
  };
  bench(size, "pivot1x1", () => runClientPivot(rows, {
    axes: [[{ source: "channel" }], [{ source: "ordered_at", transform: "month" }]],
    values: pivot.values,
  }));
  bench(size, "pivot2x2", () => runClientPivot(rows, pivot));
  bench(size, "pivotSwap", () => runClientPivot(rows, transposed));
  bench(size, "pivotValues", () => runClientPivot(rows, multi));

  // 열 수와 요청만 영향을 주는 연산은 한 번에 여러 회 실행해 나눠 본다.
  if (size === 1_000) {
    bench(size, "operators", () => deriveOperators(columns), 200);
    bench(size, "cascade", () => resolveCascadeOptions(columns, request.columnFilters ?? []), 200);
    bench(size, "draftKey", () => JSON.stringify({
      columnFilters: request.columnFilters, globalFilter: "", columnFilterFns: operators,
    }), 500);
  }
}
