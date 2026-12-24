// 공통 시험 묶음(tests/conformance/) — Node 서버 실행기. modes 에 "server" 가 든 케이스 전부를 씨앗 DB 위의 표 선언
// (examples/conformance/tables.ts)으로 돌려 tests/conformance/compare.mjs 의 규칙으로 견준다.
// SQLite 는 늘, Postgres 는 KOKO_CONFORMANCE_PG_URL 이 있을 때(tests/conformance/conformance-pg.sh 가 띄워 넘긴다).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  compareCase,
  fromPivotResponse,
  fromTableResponse,
  loadCases,
  withoutFeatures,
  type ActualResult,
  type ConformanceCase,
} from "../../../tests/conformance/compare.mjs";
import { clock } from "../examples/conformance/app.js";
import { openPostgres, openSqlite, type SeededDb } from "../examples/conformance/seed.js";
import { TABLES } from "../examples/conformance/tables.js";
import { TableQueryError, runPivot, runTableRequest } from "../src/index.js";

const PG_URL = process.env.KOKO_CONFORMANCE_PG_URL;
// 이 서버는 목록 안의 목록과 줄인 열을 아직 답하지 못한다 — 그 케이스는 400 이어야 한다
const SERVER_CASES = withoutFeatures(loadCases(), ["lists"]).filter((c) => c.modes.includes("server"));
const ERROR_CASES = SERVER_CASES.filter((c) => c.expect.error && !c.pivot);
const name = (c: ConformanceCase) => `${c.area} / ${c.case}`;

export async function runCase(db: SeededDb["db"], c: ConformanceCase): Promise<ActualResult> {
  const table = TABLES[c.table];
  if (!table) throw new Error(`표 선언이 없다: ${c.table}`);
  try {
    // 응답은 JSON 으로 나간다 — 한 번 직렬화한 모양으로 견준다(HTTP 실행기와 같은 바이트)
    if (c.pivot) return fromPivotResponse(JSON.parse(JSON.stringify(await runPivot(db, table, { request: c.request, spec: c.pivot }, clock))));
    return fromTableResponse(JSON.parse(JSON.stringify(await runTableRequest(db, table, c.request, clock))));
  } catch (error) {
    if (error instanceof TableQueryError) return { error: { status: error.status, detail: error.detail } };
    throw error;
  }
}

it("서버 케이스가 비어 있지 않다", () => {
  expect(SERVER_CASES.length).toBeGreaterThanOrEqual(200);
});

describe("SQLite", () => {
  let seeded: SeededDb;
  beforeAll(async () => {
    seeded = await openSqlite();
  });
  afterAll(async () => seeded?.close());

  it.each(SERVER_CASES.map((c) => [name(c), c] as const))("%s", async (_, c) => {
    expect(compareCase(c, await runCase(seeded.db, c))).toEqual([]);
  });
});

describe("SQLite — 행이 없는 표에서도 같은 400", () => {
  let seeded: SeededDb;
  beforeAll(async () => {
    seeded = await openSqlite(":memory:", { withRows: false });
  });
  afterAll(async () => seeded?.close());

  // 400 은 요청만 보고 낸다 — 앞 필터가 행을 다 걸러도 같은 오류여야 한다
  it.each(ERROR_CASES.map((c) => [name(c), c] as const))("%s", async (_, c) => {
    expect(compareCase(c, await runCase(seeded.db, c))).toEqual([]);
  });
});

it.each([[{}, "a"], [{ transform: "none" }, "a"], [{ transform: "none", alias: "" }, "a"], [{ transform: "month" }, "a_month"]])("피벗 행의 차례가 뒤집히면 틀렸다고 한다 — %o", (axis, key) => {
  const facts = [1, 2].map((value) => ({ dims: { [key]: value }, values: {} }));
  const c = { pivot: { axes: [[{ source: "a", ...axis }], []] }, expect: { pivot: facts, ordered: true } } as unknown as ConformanceCase;
  expect(compareCase(c, { pivot: facts })).toEqual([]);
  expect(compareCase(c, { pivot: [...facts].reverse() })).toHaveLength(1);
});

describe.skipIf(!PG_URL)("Postgres", () => {
  let seeded: SeededDb;
  beforeAll(async () => {
    seeded = await openPostgres(PG_URL!, `conformance_node_${process.pid}`);
  });
  afterAll(async () => seeded?.close());

  it.each(SERVER_CASES.map((c) => [name(c), c] as const))("%s", async (_, c) => {
    expect(compareCase(c, await runCase(seeded.db, c))).toEqual([]);
  });
});
