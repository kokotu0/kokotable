// 공통 시험 묶음 밖의 것 — 선언 오류, 서버 스코프(where), soft delete 끄기, 관계 hasAny · hasAll,
// 상대 기간(inPeriod), 피벗의 행 축 쪽 · 정렬, 계약 밖의 키. 같은 씨앗 SQLite 위에서 본다.
import { sql } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openSqlite, type SeededDb } from "../examples/conformance/seed.js";
import { customers, orders } from "../examples/conformance/tables.js";
import { TableQueryError, defineTable, runPivot, runTableRequest } from "../src/index.js";

let seeded: SeededDb;
beforeAll(async () => {
  seeded = await openSqlite();
});
afterAll(async () => seeded?.close());

const ids = (body: { data: Record<string, unknown>[] }) => body.data.map((row) => row.idx);
const page = { pageIndex: 0, pageSize: 100 };

async function detailOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof TableQueryError) return error.detail;
    throw error;
  }
  throw new Error("오류를 기대했다");
}

describe("defineTable", () => {
  it("전역 검색 칸이 연 경로 밖이면 기동 때 던진다", () => {
    expect(() =>
      defineTable({ name: "x", columns: { idx: { type: "integer" }, secret: { type: "text", hidden: true } }, globalSearch: ["secret"] }),
    ).toThrow(/globalSearch 가 연 경로 밖이다/);
  });
  it("관계가 없는 열을 가리키면 던진다", () => {
    expect(() =>
      defineTable({
        name: "y",
        columns: { idx: { type: "integer" } },
        relations: { c: { kind: "manyToOne", table: customers, localKey: "nope", remoteKey: "idx", columns: ["name"] } },
      }),
    ).toThrow(/localKey 'nope'/);
  });
  it("계산 필드 식이 없는 열을 가리키면 던진다", () => {
    expect(() => defineTable({ name: "z", columns: { idx: { type: "integer" } }, computed: { t: { type: "integer", expr: "idx * nope" } } })).toThrow(/없는 열 'nope'/);
  });
});

describe("집계", () => {
  it("관계를 지나는 열 · 관계 이름은 400 — 묶지 않은 요청도 같다", async () => {
    for (const column of ["items.qty", "items", "customer.name", "customer"]) {
      for (const grouping of [["status"], []]) {
        expect(await detailOf(runTableRequest(seeded.db, orders, { grouping, aggregation: { [column]: ["count"] } }))).toBe(`집계할 수 없는 열 — '${column}'`);
      }
    }
  });
});

describe("전역 검색", () => {
  const numbers = { idx: { type: "integer" as const }, amount: { type: "integer" as const } };
  it("찾을 글자 열이 없는 표는 검색어가 있으면 0건", async () => {
    const table = defineTable({ name: "orders", columns: numbers });
    expect(ids(await runTableRequest(seeded.db, table, { globalFilter: "zzz" }))).toEqual([]);
    expect(ids(await runTableRequest(seeded.db, table, { pagination: page }))).toHaveLength(16);
  });
  it("검색 칸을 빈 목록으로 적어도 0건", async () => {
    const table = defineTable({ name: "orders", columns: { ...numbers, name: { type: "text" } }, globalSearch: [] });
    expect(ids(await runTableRequest(seeded.db, table, { globalFilter: "김" }))).toEqual([]);
  });
});

describe("runTableRequest 선택", () => {
  it("where 는 목록과 총 건수에 함께 걸린다", async () => {
    const body = await runTableRequest(seeded.db, orders, { sorting: [{ id: "idx" }], pagination: page }, { where: (col) => sql`${col("customer_idx")} = ${1}` });
    expect(ids(body)).toEqual([1, 4, 10]);
    expect(body.meta.total_count).toBe(3);
  });
  it("where 가 조건을 주지 못하면 모든 행이 아니라 오류다", async () => {
    // 조건을 만드는 함수가 return 을 빠뜨린 자리 — 옵션이 undefined 거나 콜백이 undefined 를 준다
    for (const where of [undefined, null, () => undefined] as never[]) {
      await expect(runTableRequest(seeded.db, orders, {}, { where })).rejects.toThrow(/where 가 조건을 돌려주지 않았습니다/);
      await expect(runPivot(seeded.db, orders, { spec: { axes: [[{ source: "status" }], []], values: [{ agg: "COUNT", source: "idx" }] } }, { where })).rejects.toThrow(/where 가 조건을/);
    }
  });
  it("여덟 단계의 필터에도 where 조건을 유지한다", async () => {
    const stage = { columnFilters: [{ id: "idx", value: 5 }], columnFilterFns: { idx: "greaterThan" } };
    const body = await runTableRequest(
      seeded.db, orders, { filterStages: Array(8).fill(stage) },
      { where: (col) => sql`${col("customer_idx")} = ${1}` },
    );
    expect(ids(body)).toEqual([10]);
    expect(body.meta.total_count).toBe(1);
  });
  it("단계 안의 필터에도 길이 제한을 적용한다", async () => {
    const filterStages = [{ columnFilters: [{ id: "status", value: "abc" }] }];
    expect(await detailOf(runTableRequest(seeded.db, orders, { filterStages }, { limits: { maxTextLength: 2 } }))).toContain("문자열이 너무 길다");
  });
  it("loadDeleted 면 지운 행도 읽는다", async () => {
    const body = await runTableRequest(seeded.db, orders, { pagination: page }, { loadDeleted: true });
    expect(body.meta.total_count).toBe(16);
  });
  it("계약에 없는 키는 400", async () => {
    expect(await detailOf(runTableRequest(seeded.db, orders, { groupHeaderOnly: true }))).toMatch(/^request: 계약\(table-request\.schema\.json\)에 맞지 않는다/);
  });
  it("본문이 없으면 기본 요청이 아니라 400", async () => {
    expect(await detailOf(runTableRequest(seeded.db, orders, undefined))).toBe("요청 본문은 JSON 이어야 한다");
  });
  it("pageIndex 가 안전한 정수를 넘으면 400", async () => {
    expect(await detailOf(runTableRequest(seeded.db, orders, { pagination: { pageIndex: 2 ** 60, pageSize: 0 } }))).toContain("pageIndex/pageSize 가 너무 크다");
  });
  it("가상 열 이름 — 빈 이름 · 제어 문자 · '__koko_' 머리는 400, 긴 이름은 값 그대로", async () => {
    for (const alias of ["", " ", "a\nb", "__koko_v0"]) {
      const request = { virtualColumns: { [alias]: { expr: "{amount} * 2", type: "number" } }, pagination: page };
      expect(await detailOf(runTableRequest(seeded.db, orders, request))).toContain("가상 열 이름이 올바르지 않다");
    }
    const long = "가".repeat(40);
    const body = await runTableRequest(seeded.db, orders, { virtualColumns: { [long]: { expr: "{amount} * 2", type: "number" } }, sorting: [{ id: "idx", desc: false }], pagination: page });
    expect(body.data[0]![long]).toBe(3000);
  });
  it("수식의 숫자가 실수로 읽을 수 없게 크면 400", async () => {
    const run = (digits: number) => runTableRequest(seeded.db, orders, { virtualColumns: { v: { expr: "9".repeat(digits), type: "number" } }, pagination: page });
    expect(await detailOf(run(309))).toContain("숫자가 너무 크다");
    expect((await run(308)).data[0]!.v).toBe(1e308);
  });
  it("숫자 칸에 숫자가 아닌 글자는 400", async () => {
    const detail = await detailOf(runTableRequest(seeded.db, orders, { columnFilters: [{ id: "amount", value: "abc" }], columnFilterFns: { amount: "equals" } }));
    expect(detail).toContain("amount: 숫자 컬럼에 'abc' 를 넣을 수 없다");
  });
});

describe("관계 필터", () => {
  it("hasAny — 조건에 맞는 살아 있는 자식이 하나라도", async () => {
    const value = { groups: [{ conditions: [{ column: "sku", operator: "equals", value: "C" }] }, { conditions: [{ column: "qty", operator: "greaterThan", value: 4 }] }] };
    const body = await runTableRequest(seeded.db, orders, { columnFilters: [{ id: "items", value }], columnFilterFns: { items: "hasAny" }, sorting: [{ id: "idx" }], pagination: page });
    expect(ids(body)).toEqual([4, 8, 9, 13]);
  });
  it("hasAll — 그룹마다 맞는 자식이 다 있어야", async () => {
    const value = { groups: [{ conditions: [{ column: "sku", operator: "equals", value: "A" }] }, { conditions: [{ column: "sku", operator: "equals", value: "B" }] }] };
    const body = await runTableRequest(seeded.db, orders, { columnFilters: [{ id: "items", value }], columnFilterFns: { items: "hasAll" }, pagination: page });
    expect(ids(body)).toEqual([1]);
  });
  it("관계에 적지 않은 자식 열로 조건을 걸면 400", async () => {
    const value = { groups: [{ conditions: [{ column: "deleted", operator: "equals", value: true }] }] };
    const detail = await detailOf(runTableRequest(seeded.db, orders, { columnFilters: [{ id: "items", value }], columnFilterFns: { items: "hasAny" } }));
    expect(detail).toBe("columnFilters: 허용되지 않은 컬럼 경로 — 'items.deleted'");
  });
  it("조건의 값이 null 이면 400 — 빈 칸은 isNull 로 찾는다", async () => {
    for (const operator of ["equals", "notEquals", "greaterThan", "contains", "notContains"]) {
      const value = { groups: [{ conditions: [{ column: "sku", operator, value: null }] }] };
      const detail = await detailOf(runTableRequest(seeded.db, orders, { columnFilters: [{ id: "items", value }], columnFilterFns: { items: "hasAny" } }));
      expect(detail).toContain("items: 비교 값이 비어 있다");
    }
  });
  it("글자 칸의 크기 비교는 400 — 경로는 맞으므로 '해석할 수 없는 컬럼 경로' 라고 하지 않는다", async () => {
    const value = { groups: [{ conditions: [{ column: "sku", operator: "greaterThan", value: true }] }] };
    const detail = await detailOf(runTableRequest(seeded.db, orders, { columnFilters: [{ id: "items", value }], columnFilterFns: { items: "hasAny" } }));
    expect(detail).toBe("items.sku: 크기 비교(greaterThan)는 숫자 · 날짜 열에만 쓸 수 있다");
  });
  it("조건의 연산자가 글자가 아니면 400", async () => {
    for (const operator of [{ toString: 1 }, ["equals"]]) {
      const value = { groups: [{ conditions: [{ column: "sku", operator, value: "A" }] }] };
      const detail = await detailOf(runTableRequest(seeded.db, orders, { columnFilters: [{ id: "items", value }], columnFilterFns: { items: "hasAny" } }));
      expect(detail).toContain("관계 필터 조건의 operator 는 글자여야 합니다");
    }
  });
  it("자식의 시각 · 날짜 · 참거짓은 글자가 아니라 그 값으로 견준다", async () => {
    const db = seeded.db;
    await sql`CREATE TABLE visits (idx INTEGER PRIMARY KEY)`.execute(db);
    await sql`CREATE TABLE visit_logs (idx INTEGER PRIMARY KEY, visit_idx INTEGER, at TEXT, day TEXT, done INTEGER)`.execute(db);
    await sql`INSERT INTO visits VALUES (1), (2), (3), (4)`.execute(db);
    await sql`INSERT INTO visit_logs VALUES (1, 1, '2026-02-01 18:00:00', '2026-02-01', 1), (2, 2, '2026-02-01 12:00:00.000000', '2026-02-01', 1),
      (3, 3, '2026-02-01 12:00:00', '2026-02-02', 0), (4, 4, NULL, NULL, NULL)`.execute(db);
    const logs = defineTable({
      name: "visit_logs",
      columns: { idx: { type: "integer" }, visit_idx: { type: "integer" }, at: { type: "datetime" }, day: { type: "date" }, done: { type: "boolean" } },
    });
    const visits = defineTable({
      name: "visits",
      columns: { idx: { type: "integer" } },
      relations: { logs: { kind: "oneToMany", table: logs, localKey: "idx", remoteKey: "visit_idx", columns: ["at", "day", "done"] } },
    });
    const run = (...conditions: [column: string, operator: string, value: unknown][]) => {
      const value = { groups: [{ conditions: conditions.map(([column, operator, v]) => ({ column, operator, value: v })) }] };
      return runTableRequest(db, visits, { columnFilters: [{ id: "logs", value }], columnFilterFns: { logs: "hasAny" }, sorting: [{ id: "idx" }], pagination: page });
    };
    const found = async (...conditions: Parameters<typeof run>) => ids(await run(...conditions));
    const noon = "2026-02-01T12:00:00";
    expect(await found(["at", "greaterThan", noon], ["done", "equals", "true"])).toEqual([1]);
    expect(await found(["at", "greaterThanOrEqual", noon])).toEqual([1, 2, 3]);
    expect(await found(["at", "lessThan", noon])).toEqual([]);
    expect(await found(["at", "lessThanOrEqual", noon])).toEqual([2, 3]);
    expect(await found(["at", "equals", noon])).toEqual([2, 3]);
    expect(await found(["at", "notEquals", noon])).toEqual([1]);
    expect(await found(["at", "isNull", true])).toEqual([4]);
    expect(await found(["at", "contains", "18:00"])).toEqual([1]);
    expect(await found(["day", "equals", "2026-02-01T00:00:00"])).toEqual([1, 2]);
    expect(await found(["day", "greaterThan", "2026-02-01"])).toEqual([3]);
    // 소수 초의 저장 꼴이 달라도 같은 시각이다
    await sql`INSERT INTO visits VALUES (5), (6)`.execute(db);
    await sql`INSERT INTO visit_logs VALUES (5, 5, '2026-02-01 12:00:00.125', NULL, NULL), (6, 6, '2026-02-01 12:00:00.125000', NULL, NULL)`.execute(db);
    for (const at of ["2026-02-01 12:00:00.125", "2026-02-01T12:00:00.125000"]) {
      expect(await found(["at", "equals", at])).toEqual([5, 6]);
      expect(await found(["at", "notEquals", at])).toEqual([1, 2, 3]);
      expect(await found(["at", "greaterThanOrEqual", at])).toEqual([1, 5, 6]);
      expect(await found(["at", "greaterThan", at])).toEqual([1]);
      expect(await found(["at", "lessThanOrEqual", at])).toEqual([2, 3, 5, 6]);
      expect(await found(["at", "lessThan", at])).toEqual([2, 3]);
    }
    // 시차는 떼고 견주지만 없는 시차는 400
    expect(await found(["at", "equals", "2026-02-01T18:00:00+09:00"])).toEqual([1]);
    expect(await detailOf(run(["at", "equals", "2026-02-01T18:00:00+25:00"]))).toContain("날짜 필터 값을 해석할 수 없습니다: Invalid isoformat string");
    expect(await found(["done", "notEquals", "true"])).toEqual([3]);
    expect(await found(["done", "equals", false])).toEqual([3]);
    expect(await detailOf(run(["at", "equals", "abc"]))).toContain("날짜 필터 값을 해석할 수 없습니다: Invalid isoformat string: 'abc'");
    expect(await detailOf(run(["done", "equals", "abc"]))).toContain("불리언 필터 값이 아니다: 'abc'");
  });
  it("자식의 글자 칸은 숫자로 온 값도 글자로 견준다", async () => {
    await sql`CREATE TABLE boxes (idx INTEGER PRIMARY KEY)`.execute(seeded.db);
    await sql`CREATE TABLE box_codes (idx INTEGER PRIMARY KEY, box_idx INTEGER, code TEXT)`.execute(seeded.db);
    await sql`INSERT INTO boxes VALUES (1), (2)`.execute(seeded.db);
    await sql`INSERT INTO box_codes VALUES (1, 1, '10'), (2, 2, '010')`.execute(seeded.db);
    const codes = defineTable({ name: "box_codes", columns: { idx: { type: "integer" }, box_idx: { type: "integer" }, code: { type: "text" } } });
    const boxes = defineTable({
      name: "boxes",
      columns: { idx: { type: "integer" } },
      relations: { codes: { kind: "oneToMany", table: codes, localKey: "idx", remoteKey: "box_idx", columns: ["code"] } },
    });
    const value = { groups: [{ conditions: [{ column: "code", operator: "equals", value: 10 }] }] };
    const request = { columnFilters: [{ id: "codes", value }], columnFilterFns: { codes: "hasAny" }, pagination: page };
    expect(ids(await runTableRequest(seeded.db, boxes, request))).toEqual([1]);
  });
});

describe("그룹", () => {
  it("자식 열로 펼치면 조건을 버리지 않고 400", async () => {
    // Python 은 자식마다 펼쳐 묶어 공통 사례로 둘 수 없다
    const groupExpansion = { path: [{ key: "items.sku", value: "A" }], offset: 0, limit: 10 };
    const detail = await detailOf(runTableRequest(seeded.db, orders, { grouping: ["status", "region"], groupExpansion, pagination: page }));
    expect(detail).toBe("groupExpansion.path: 1:N 관계의 열로는 묶을 수 없다");
  });
});

describe("상대 기간", () => {
  it("inPeriod 는 기준 시각의 벽시계 값으로 반열림 구간을 푼다", async () => {
    const now = () => new Date(2026, 1, 14, 15, 0, 0);
    const body = await runTableRequest(
      seeded.db,
      orders,
      { columnFilters: [{ id: "created_at", value: "thisMonth" }], columnFilterFns: { created_at: "inPeriod" }, sorting: [{ id: "idx" }], pagination: page },
      { now },
    );
    expect(ids(body)).toEqual([3, 6, 8, 11, 13]);
  });
  it("0시가 없는 서머타임 날도 하루는 0시에 시작한다", async () => {
    const { db, close } = await openSqlite();
    const zone = process.env.TZ;
    process.env.TZ = "America/Sao_Paulo";
    try {
      await sql`UPDATE orders SET created_at = '2017-10-15 00:30:00' WHERE idx = 1`.execute(db);
      const now = () => new Date(2017, 9, 15, 12);
      const body = await runTableRequest(db, orders, { columnFilters: [{ id: "created_at", value: "today" }], columnFilterFns: { created_at: "inPeriod" } }, { now });
      expect(ids(body)).toEqual([1]);
    } finally {
      if (zone === undefined) delete process.env.TZ;
      else process.env.TZ = zone;
      await close();
    }
  });
  it("모르는 토큰은 400", async () => {
    const detail = await detailOf(runTableRequest(seeded.db, orders, { columnFilters: [{ id: "created_at", value: "someday" }], columnFilterFns: { created_at: "inPeriod" } }));
    expect(detail).toMatch(/^날짜 필터 값을 해석할 수 없습니다: 알 수 없는 기간 토큰/);
  });
});

describe("피벗", () => {
  const spec = {
    axes: [[{ source: "region" }], [{ source: "status" }]],
    values: [{ agg: "SUM", source: "amount", aggs: ["SUM"] }],
  };
  it("표시 속성은 이번 쪽의 원본 열과 변환 값으로만 읽고 집계와 키는 보존한다", async () => {
    const body = { spec: {
      ...spec, subtotals: true, group_pagination: { enabled: true, page: 1, page_size: 2 },
      axes: [[{ source: "idx" }], [{ source: "created_at", transform: "month", alias: "period" }]],
    } };
    const plain = await runPivot(seeded.db, orders, body);
    expect(plain.dimensions[0]!.values).toEqual([{ raw: 1, label: "1" }, { raw: 2, label: "2" }]);
    const calls: unknown[] = [];
    const wire = await runPivot(seeded.db, orders, body, {
      async dimensionAttributesLoader(source, transform, keys) {
        calls.push([source, transform, keys]);
        const fields = { code: source, active: false, rank: 0.5, note: null };
        return new Map([[1, fields], [99, fields]]);
      },
    });
    expect(calls).toEqual([["idx", "none", [1, 2]], ["created_at", "month", [1]]]);
    for (const [i, source] of ["idx", "created_at"].entries()) {
      const value = wire.dimensions[i]!.values[0]!;
      expect(value.attributes).toEqual({ code: source, active: false, rank: 0.5, note: null });
      delete value.attributes;
    }
    expect(wire).toStrictEqual(plain);
  });
  it("이름이 겹친 축과 요청의 가상 열은 속성을 조회하지 않는다", async () => {
    const body = {
      request: { virtualColumns: { vc: { expr: "{amount} / 4", type: "number" } } },
      spec: { ...spec, axes: [[{ source: "idx", alias: "status" }, { source: "vc" }], [{ source: "status" }]] },
    };
    const wire = await runPivot(seeded.db, orders, body, { dimensionAttributesLoader() { throw new Error("조회 금지"); } });
    expect(wire).toStrictEqual(await runPivot(seeded.db, orders, body));
  });
  it("표시 속성 값은 JSON 스칼라만 받는다", async () => {
    for (const bad of [{}, [], Infinity, NaN]) {
      await expect(runPivot(seeded.db, orders, { spec }, {
        dimensionAttributesLoader: (_, __, keys) => new Map([[keys[0], { bad: bad as number }]]),
      })).rejects.toThrow(/attributes/);
    }
  });
  it("표의 쪽 크기 상한은 피벗에 걸리지 않고 필터 상한은 유지된다", async () => {
    const body = { request: {}, spec: { ...spec, values: [{ source: "amount", agg: "SUM" }] } };
    const options = { limits: { maxPageSize: 500, maxTextLength: 2 } };
    const result = await runPivot(seeded.db, orders, body, options);
    expect(result.facts).toHaveLength(8);
    expect(result).toEqual(await runPivot(seeded.db, orders, body));
    expect(await detailOf(runPivot(seeded.db, orders, { ...body, request: { globalFilter: "abc" } }, options))).toContain("globalFilter 가 너무 길다");
    expect(await detailOf(runTableRequest(seeded.db, orders, { pagination: { pageSize: 501 } }, options))).toContain("pageSize 가 너무 크다");
  });
  it("피벗 열 개수와 행 그룹 설정을 검사한다", async () => {
    for (const invalid of [{ max_pivot_values: -1 }, { row_grouping: "bad" }, { row_grouping: { group_columns: "region" } }]) {
      expect(await detailOf(runPivot(seeded.db, orders, { spec: { ...spec, ...invalid } }))).toBe("spec: 피벗 스펙이 올바르지 않습니다");
    }
    const grouped = (column: string) => runPivot(seeded.db, orders, {
      spec: { ...spec, max_pivot_values: 0, row_grouping: { enabled: true, group_columns: [column] } },
    });
    expect(await detailOf(grouped("status"))).toBe("spec: group_column 'status' 이 axes[0] 에 없습니다");
    expect((await grouped("region")).facts).toHaveLength(8);
  });
  it("행 축 쪽 — 첫 행 열의 값을 쪽으로 자른다", async () => {
    const result = await runPivot(seeded.db, orders, { request: null, spec: { ...spec, group_pagination: { enabled: true, page: 1, page_size: 2 } } });
    expect(result.total_row_groups).toBe(4);
    expect([...new Set(result.facts.map((fact) => fact.dim_values.region))]).toEqual(["대구", "부산"]);
  });
  it("쪽 위치는 2^53 까지 — 하나만 넘어도 400", async () => {
    // 3002399751580331 × 3 은 2^53 + 1 이다. 실수로 곱하면 2^53 으로 반올림된다
    const at = (page: number) => runPivot(seeded.db, orders, { spec: { ...spec, group_pagination: { enabled: true, page, page_size: 3 } } });
    expect(await detailOf(at(3002399751580332))).toBe("spec.group_pagination: 페이지 위치(page × page_size)가 너무 크다");
    expect((await at(3002399751580331)).facts).toEqual([]);
    expect(await detailOf(runTableRequest(seeded.db, orders, { pagination: { pageIndex: 3002399751580331, pageSize: 3 } }))).toContain("페이지 위치(pageIndex × pageSize)가 너무 크다");
  });
  it("정렬 열의 값은 열 축의 타입으로 읽고, 읽지 못하면 쪽을 나누지 않아도 400", async () => {
    const first = async (axis: object, value: unknown, rows: object[] = [{ source: "region" }]) => {
      const result = await runPivot(seeded.db, orders, { spec: {
        axes: [rows, [{ ...axis, alias: "c" }]], values: spec.values,
        sort: { value: "amount", column: { c: value } }, group_pagination: { enabled: true, page: 1, page_size: 1 },
      } });
      return Object.values(result.facts[0]!.dim_values)[0];
    };
    expect(await first({ source: "paid" }, "true")).toBe("서울");
    expect(await first({ source: "amount", transform: "range_10k" }, "10000")).toBe("서울");
    expect(await first({ source: "created_at", transform: "date" }, "2026-01-20")).toBe("부산");
    // 행 축에 같은 별칭이 있어도 열 축의 값이다
    expect(await first({ source: "region" }, "부산", [{ source: "status", alias: "c" }])).toBe("부산");
    for (const [source, value] of [["created_at", "abc"], ["amount", "abc"], ["paid", "abc"]]) {
      await detailOf(runPivot(seeded.db, orders, { spec: { axes: [spec.axes[0], [{ source }]], values: spec.values, sort: { value: "amount", column: { [source!]: value } } } }));
    }
  });
  it("정렬 — 행 합계 내림차순", async () => {
    const result = await runPivot(seeded.db, orders, { spec: { ...spec, sort: { value: "amount", agg: "SUM", direction: "desc" } } });
    expect([...new Set(result.facts.map((fact) => fact.dim_values.region))]).toEqual(["서울", "부산", "대구", null]);
  });
  it("평균 · 최소 · 최대 · 고유 개수의 정렬은 칸을 더하지 않고 원본에서 다시 센 행의 값을 따른다", async () => {
    const db = seeded.db;
    await sql`CREATE TABLE scores (idx INTEGER PRIMARY KEY, region TEXT, name TEXT, status TEXT, amount INTEGER)`.execute(db);
    // 평균은 A 80 · B 52.5 · C 10 인데 B 의 칸을 더하면 160 이다
    await sql`INSERT INTO scores VALUES (1,'A','a','x',70),(2,'A','a','x',80),(3,'A','a','x',90),(4,'B','p','x',50),(5,'B','p','y',50),(6,'B','q','z',60),(7,'B','r','x',50),(8,'C','c','y',10)`.execute(db);
    const table = defineTable({ name: "scores", columns: { idx: { type: "integer" }, region: { type: "text" }, name: { type: "text" }, status: { type: "text" }, amount: { type: "integer" } } });
    const order = async (agg: string, direction: string, { rows = ["region", "name"], ...more }: { rows?: string[]; column?: object; page?: object } = {}) => {
      const { facts } = await runPivot(db, table, { spec: {
        axes: [rows.map((source) => ({ source })), [{ source: "status" }]], values: [{ source: "amount", agg: "SUM", aggs: ["SUM"] }],
        sort: { value: "amount", agg, direction, column: more.column }, ...(more.page && { group_pagination: { enabled: true, ...more.page } }),
      } });
      return [...new Set(facts.map((fact) => fact.dim_values[rows.at(-1)!]))].join("");
    };
    const paged = async (agg: string, direction: string, column?: object, rows?: string[]) =>
      (await Promise.all([1, 2, 3, 4, 5].map((page) => order(agg, direction, { rows, column, page: { page, page_size: 1 } })))).join("");
    for (const agg of ["AVG", "MIN", "MAX", "COUNT_DISTINCT"]) {
      const tied = agg === "COUNT_DISTINCT"; // p · q · r 이 모두 1 이면 이름 차례다
      for (const [direction, regions, names, chosen] of [["desc", "ABC", tied ? "apqrc" : "aqprc", "aprqc"], ["asc", "CBA", tied ? "cpqra" : "cprqa", "prqac"]] as const) {
        const by = `${agg} ${direction}`;
        expect(await order(agg, direction, { rows: ["region"] }), by).toBe(regions);
        expect(await order(agg, direction), by).toBe(names);
        // 쪽을 나눠도 같은 차례다
        expect(await paged(agg, direction), by).toBe(names);
        // 고른 열에 칸이 없는 행(q · c)은 방향과 관계없이 뒤다
        const column = { status: "x" };
        expect(await order(agg, direction, { column }), by).toBe(chosen);
        expect(await paged(agg, direction, column), by).toBe(chosen);
      }
    }
    // 합과 건수도 쪽을 나눈 오름차순에서 칸이 없는 C 를 0 으로 치지 않는다
    for (const agg of ["SUM", "COUNT"]) for (const [direction, regions] of [["desc", "ABC"], ["asc", "BAC"]] as const) {
      const more = { rows: ["region"], column: { status: "x" } };
      expect(await order(agg, direction, more), `${agg} ${direction}`).toBe(regions);
      expect(await paged(agg, direction, more.column, more.rows), `${agg} ${direction}`).toBe(regions);
    }
    expect(await order("SUM", "desc")).toBe("apqrc");
    expect(await order("COUNT", "desc", { rows: ["region"] })).toBe("BAC");
    // 값이 모두 NULL 인 평균(N)은 실제 0(Z)과 달리 뒤에 선다. 칸에 싣는 값은 둘 다 0 이다
    await sql`INSERT INTO scores VALUES (9,'N','n','x',NULL),(10,'N','n','y',NULL),(11,'Z','z','x',0)`.execute(db);
    for (const [direction, regions, chosen] of [["desc", "ABCZN", "ABZCN"], ["asc", "ZCBAN", "ZBACN"]] as const) {
      const rows = ["region"], column = { status: "x" };
      for (const found of [await order("AVG", direction, { rows }), await paged("AVG", direction, undefined, rows)]) expect(found, direction).toBe(regions);
      for (const found of [await order("AVG", direction, { rows, column }), await paged("AVG", direction, column, rows)]) expect(found, direction).toBe(chosen);
    }
  });
  it("지표가 같은 갈래는 쪽을 나누든 아니든 축 값 차례이고 말단 행의 값으로 섞이지 않는다", async () => {
    await sql`CREATE TABLE tied (idx INTEGER PRIMARY KEY, region TEXT, name TEXT, amount INTEGER)`.execute(seeded.db);
    // 합도 평균도 S 와 T 가 같다. 말단 행의 값(l 20 · k 10)이 갈래의 차례를 바꾸거나 섞지 않는다
    await sql`INSERT INTO tied VALUES (1,'S','g',15),(2,'S','h',15),(3,'T','k',10),(4,'T','l',20)`.execute(seeded.db);
    const table = defineTable({ name: "tied", columns: { idx: { type: "integer" }, region: { type: "text" }, name: { type: "text" }, amount: { type: "integer" } } });
    for (const agg of ["SUM", "AVG"]) for (const [direction, names] of [["desc", "ghlk"], ["asc", "ghkl"]] as const) {
      const run = async (more: object) => (await runPivot(seeded.db, table, { spec: {
        axes: [[{ source: "region" }, { source: "name" }], []], values: [{ source: "amount", agg: "SUM", aggs: ["SUM"] }], sort: { value: "amount", agg, direction }, ...more,
      } })).facts.map((fact) => fact.dim_values.name).join("");
      const page = (page: number) => run({ group_pagination: { enabled: true, page, page_size: 1 } });
      expect(await run({}), `${agg} ${direction}`).toBe(names);
      expect(await page(1) + await page(2), `${agg} ${direction}`).toBe(names);
    }
  });
  it("연-월 · 연-분기 — 행 묶기와 같은 값(연*100+월, 연*10+분기) · 라벨", async () => {
    const result = await runPivot(seeded.db, orders, { spec: {
      axes: [[{ source: "created_at", transform: "year_month" }], [{ source: "created_at", transform: "year_quarter" }]],
      values: [{ agg: "SUM", source: "amount", aggs: ["SUM"] }],
    } });
    const cells = Object.fromEntries(result.facts.map((fact) =>
      [`${fact.dim_values.created_at_year_month}/${fact.dim_values.created_at_year_quarter}`, fact.values["amount@@SUM"]]));
    expect(cells).toEqual({ "202512/20254": 500, "202601/20261": 26300, "202602/20261": 8500, "202603/20261": 4900 });
    expect(result.dimensions.map((dim) => Object.fromEntries(dim.values.map((v) => [v.raw, v.label])))).toEqual([
      { 202512: "2025년 12월", 202601: "2026년 1월", 202602: "2026년 2월", 202603: "2026년 3월" },
      { 20254: "2025년 4분기", 20261: "2026년 1분기" },
    ]);
  });
  it("N:1 축의 조건부 소계는 생략하지만 명시한 소계와 고유 개수의 상한은 지킨다", async () => {
    const axis = (k: string, n: number) => Array.from({ length: n }, (_, i) => ({ source: "customer.region", alias: k + i }));
    const deep = { ...spec, axes: [axis("r", 6), axis("c", 5)], subtotals: true };
    const run = (patch: object) => runPivot(seeded.db, orders, { spec: { ...deep, ...patch } });
    expect(await run({ subtotals_if_many: true })).toEqual(await run({ subtotals: false }));
    expect(await detailOf(run({}))).toContain("41개, 최대 35");
    const avg = (aggs: string[]) => run({ subtotals_if_many: true, axes: [axis("r", 1), []], values: [{ source: "amount", agg: "AVG", aggs }] });
    const totals = (await avg(["AVG"])).facts.filter(fact => fact.rolled_up?.length);
    expect(totals).toHaveLength(1);
    const cells = (await avg(["AVG", "SUM", "COUNT"])).facts;
    expect(cells.length).toBeGreaterThan(1);
    expect(cells.every(fact => !fact.rolled_up?.length)).toBe(true);
    const sum = (key: string) => cells.reduce((total, fact) => total + Number(fact.values[`amount@@${key}`]), 0);
    expect(totals[0]!.values["amount@@AVG"]).toBeCloseTo(sum("SUM") / sum("COUNT"));
    expect(await detailOf(run({ subtotals_if_many: true, values: [{ agg: "COUNT_DISTINCT", source: "amount" }] }))).toContain("41개, 최대 35");
    expect(await detailOf(run({ subtotals_if_many: true, axes: [[{ source: "items.qty" }], []] }))).toContain("items.qty");
  });
  it("같은 원본의 선언 · HAVING · 정렬이 쓰는 집계를 합치고 이름은 첫 선언을 따른다", async () => {
    const value = (agg: string, aggs?: string[], more = {}) => ({ source: "amount", agg, ...(aggs && { aggs }), ...more });
    const run = (values: object[], more = {}) => runPivot(seeded.db, orders, { spec: { axes: [[{ source: "region" }], []], values, ...more } });
    const meta = async (...args: Parameters<typeof run>) => (await run(...args)).values_meta;
    const merged = await run([value("SUM", ["SUM", "AVG"], { alias: "금액" }), value("AVG", ["AVG"], { alias: "평균" })]);
    expect(merged.values_meta).toEqual([{ source: "amount", label: "금액", available_aggs: ["SUM", "AVG", "COUNT"] }]);
    expect(Object.keys(merged.facts[0]!.values)).toEqual(["amount@@SUM", "amount@@AVG", "amount@@COUNT"]);
    expect(await meta([value("SUM", ["SUM"]), value("MAX")])).toEqual(await meta([value("SUM")]));
    const having = [value("MIN", undefined, { operator: "gt", value: 0 }), { source: "idx", agg: "MAX", operator: "gt", value: 0 }];
    expect(await meta([value("SUM", ["SUM"])], { having })).toEqual([{ source: "amount", label: "amount", available_aggs: ["SUM", "MIN"] }]);
    // 정렬이 쓰는 집계가 칸에 없으면 모든 행이 0 으로 같아져 축 값 순서가 됐다
    const sorted = await run([value("SUM", ["SUM"])], { sort: { value: "amount", agg: "MIN", direction: "asc" } });
    expect(sorted.facts.map((fact) => fact.dim_values.region)).toEqual([null, "서울", "부산", "대구"]);
  });
  it("평균만 요청해도 값이 모두 NULL 인 칸과 실제 0 을 건수로 구별한다", async () => {
    const result = await runPivot(seeded.db, orders, {
      request: { columnFilters: [{ id: "idx", value: [7, 11] }], columnFilterFns: { idx: "inArray" } },
      spec: { axes: [[{ source: "idx" }], []], values: [{ source: "amount", agg: "AVG", aggs: ["AVG"] }] },
    });
    expect(result.facts.map((fact) => fact.values)).toEqual([{ "amount@@AVG": 0, "amount@@COUNT": 0 }, { "amount@@AVG": 0, "amount@@COUNT": 1 }]);
  });
  it("조건부 소계는 원본별로 합친 집계에 가중치가 없을 때만 남긴다", async () => {
    const axis = (k: string, n: number) => Array.from({ length: n }, (_, i) => ({ source: "customer.region", alias: k + i }));
    const amount = (agg: string, aggs?: string[]) => ({ source: "amount", agg, ...(aggs && { aggs }) });
    const run = (values: object[], more = {}) => runPivot(seeded.db, orders, { spec: { axes: [axis("r", 6), axis("c", 5)], values, subtotals: true, subtotals_if_many: true, ...more } });
    const having = [{ source: "amount", agg: "AVG", operator: "gt", value: 0 }];
    for (const result of [
      await run([amount("SUM"), amount("AVG", ["AVG"])]), await run([amount("AVG", ["AVG"]), amount("SUM", ["SUM"])]),
      await run([amount("SUM", ["SUM"])], { having }),
    ]) {
      expect(result.facts.length).toBeGreaterThan(0);
      expect(result.facts.every((fact) => !fact.rolled_up)).toBe(true);
    }
    for (const strict of [
      run([amount("AVG", ["AVG"]), amount("MAX", ["MAX"])]), run([amount("MAX", ["MAX"])], { having }),
      run([amount("SUM"), amount("SUM", ["COUNT_DISTINCT"])]),
    ]) expect(await detailOf(strict)).toContain("41개, 최대 35");
  });
  it("subtotals — 꼭짓점마다 원본에서 다시 센 fact 를 rolled_up 과 함께 더 싣는다", async () => {
    const distinct = { axes: spec.axes, values: [{ agg: "COUNT_DISTINCT", source: "status", aggs: ["COUNT_DISTINCT"] }] };
    const plain = await runPivot(seeded.db, orders, { spec: distinct });
    const result = await runPivot(seeded.db, orders, { spec: { ...distinct, subtotals: true } });
    const leaf = result.facts.filter((fact) => !fact.rolled_up);
    const rolled = result.facts.filter((fact) => fact.rolled_up);
    expect(leaf).toEqual(plain.facts);
    expect(result.dimensions).toEqual(plain.dimensions);
    expect(leaf.every((fact) => !("rolled_up" in fact))).toBe(true);
    const regions = [...new Set(leaf.map((fact) => fact.dim_values.region))];
    const statuses = [...new Set(leaf.map((fact) => fact.dim_values.status))];
    // 차례: (1,0) 행 합계 → (0,1) 열 합계 → (0,0) 총계
    expect(rolled.map((fact) => fact.rolled_up)).toEqual([
      ...regions.map(() => ["status"]), ...statuses.map(() => ["region"]), ["region", "status"],
    ]);
    // 상태의 고유 개수 = 그 갈래에 있는 상태 칸 수 — 칸끼리 더한 값(fact 수)이 아니다
    for (const fact of rolled.filter((f) => f.rolled_up!.join() === "status")) {
      expect(fact.values["status@@COUNT_DISTINCT"]).toBe(leaf.filter((f) => f.dim_values.region === fact.dim_values.region).length);
    }
    expect(rolled.at(-1)).toEqual({ dim_values: {}, values: { "status@@COUNT_DISTINCT": statuses.length }, rolled_up: ["region", "status"] });
    expect(await detailOf(runPivot(seeded.db, orders, { spec: { ...distinct, subtotals: "yes" } }))).toBe("spec: 피벗 스펙이 올바르지 않습니다");
  });
  it("관계 자체를 축에 쓰면 400", async () => {
    const detail = await detailOf(runPivot(seeded.db, orders, { spec: { ...spec, axes: [[{ source: "customer" }], [{ source: "status" }]] } }));
    expect(detail).toBe("피벗 스펙이 없는 컬럼을 참조합니다: ['customer']");
  });
  it("N:1 관계의 열은 축이 된다", async () => {
    const result = await runPivot(seeded.db, orders, { spec: { axes: [[{ source: "customer.grade" }], [{ source: "paid" }]], values: [{ agg: "COUNT", source: "idx", aggs: ["COUNT"] }] } });
    const vip = result.facts.filter((fact) => fact.dim_values["customer.grade"] === "VIP");
    expect(vip.reduce((sum, fact) => sum + fact.values["idx@@COUNT"]!, 0)).toBe(3);
  });
});

describe("표별 사용자 집계", () => {
  const custom = { id: "span", applies: (type: string) => type === "integer", compute: (values: readonly unknown[]) => values.length };
  const table = { name: "parity_rows", columns: { idx: { type: "integer" }, name: { type: "text" }, amount: { type: "integer" } } } as const;

  it("중복과 내장 이름은 기동 때 막는다", () => {
    expect(() => defineTable({ ...table, aggregations: [{ ...custom, id: "invalid__id" }] })).toThrow(/올바르지 않다/);
    expect(() => defineTable({ ...table, aggregations: [custom, custom] })).toThrow(/겹친다/);
    expect(() => defineTable({ ...table, aggregations: [{ ...custom, id: "sum" }] })).toThrow(/겹친다/);
  });

  it("표마다 등록이 독립이고 선언된 타입에만 적용한다", async () => {
    const request = { grouping: ["idx"], aggregation: { amount: ["span", "unknown"], name: ["span"] } };
    const registered = defineTable({ ...table, aggregations: [custom] });
    const body = await runTableRequest(seeded.db, registered, request);
    expect(body.groups?.nodes[0]?.aggregates).toEqual({ amount: { span: 1 } });
    const other = await runTableRequest(seeded.db, defineTable(table), request);
    expect(other.groups?.nodes[0]?.aggregates).toEqual({});
  });

  it("사용자 집계로 숨긴 경로를 읽을 수 없다", async () => {
    expect(await detailOf(runTableRequest(seeded.db, orders, { grouping: ["region"], aggregation: { secret: ["p90"] } }))).toContain("secret");
  });
});

describe("큰 표와 다른 도구가 만든 SQLite 파일", () => {
  it("부모가 바인드 상한보다 많아도 자식을 기본 키 순서로 붙인다", async () => {
    const db = seeded.db;
    await sql`CREATE TABLE big_orders (idx INTEGER PRIMARY KEY)`.execute(db);
    await sql`CREATE TABLE big_items (idx INTEGER PRIMARY KEY, order_idx INTEGER, sku TEXT)`.execute(db);
    // 큰 번호의 자식이 먼저 저장돼도 순서는 기본 키다
    await sql`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 33000) INSERT INTO big_orders SELECT i FROM n`.execute(db);
    await sql`INSERT INTO big_items SELECT idx + 100000, idx, 'b' FROM big_orders UNION ALL SELECT idx, idx, 'a' FROM big_orders`.execute(db);
    const items = defineTable({ name: "big_items", columns: { idx: { type: "integer" }, order_idx: { type: "integer" }, sku: { type: "text" } } });
    const table = defineTable({
      name: "big_orders",
      columns: { idx: { type: "integer" } },
      relations: { items: { kind: "oneToMany", table: items, localKey: "idx", remoteKey: "order_idx", columns: ["sku"] } },
    });
    const body = await runTableRequest(db, table, { sorting: [{ id: "idx" }], pagination: { pageIndex: 0, pageSize: 999_999 } });
    expect(body.data).toHaveLength(33000);
    expect(body.data.every((row) => JSON.stringify(row.items) === '[{"sku":"a"},{"sku":"b"}]')).toBe(true);
  });

  // 값마다 앞의 값을 모두 견주면 10만 개에 수십 초가 걸리고 그동안 다른 요청도 멈춘다
  it("피벗 축의 값이 10만 개여도 금방 답한다", { timeout: 10_000 }, async () => {
    const db = seeded.db;
    await sql`CREATE TABLE many_labels (idx INTEGER PRIMARY KEY, code TEXT)`.execute(db);
    await sql`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 100000) INSERT INTO many_labels SELECT i, 'A-' || i FROM n`.execute(db);
    const table = defineTable({ name: "many_labels", columns: { idx: { type: "integer" }, code: { type: "text" } } });
    const { dimensions } = await runPivot(db, table, { spec: { axes: [[{ source: "code" }], []], values: [{ agg: "COUNT", source: "idx" }] } });
    expect(dimensions[0]!.values).toHaveLength(100_000);
  });

  it("소수 초 여섯 자리로 저장한 시각도 같은 시각으로 거른다", async () => {
    const db = seeded.db;
    await sql`CREATE TABLE moments (idx INTEGER PRIMARY KEY, at TEXT)`.execute(db);
    await sql`INSERT INTO moments VALUES (1, '2026-01-31 08:59:59.000000'), (2, '2026-01-31 09:00:00.000000'), (3, '2026-01-31 09:00:00'), (4, '2026-01-31 09:00:00.500000'), (5, NULL)`.execute(db);
    const table = defineTable({ name: "moments", columns: { idx: { type: "integer" }, at: { type: "datetime" } } });
    const at = "2026-01-31T09:00:00";
    const found = async (operator: string, value: unknown) =>
      ids(await runTableRequest(db, table, { columnFilters: [{ id: "at", value }], columnFilterFns: { at: operator }, sorting: [{ id: "idx" }], pagination: page }));
    expect(await found("equals", at)).toEqual([2, 3]);
    expect(await found("notEquals", at)).toEqual([1, 4]);
    expect(await found("lessThan", at)).toEqual([1]);
    expect(await found("lessThanOrEqualTo", at)).toEqual([1, 2, 3]);
    expect(await found("greaterThan", at)).toEqual([4]);
    expect(await found("greaterThanOrEqualTo", at)).toEqual([2, 3, 4]);
    expect(await found("between", ["2026-01-31T08:59:59", "2026-01-31T09:00:00"])).toEqual([]);
    expect(await found("betweenInclusive", [at, at])).toEqual([2, 3]);
    expect(await found("inArray", [at])).toEqual([2, 3]);
    expect(await found("notInArray", [at])).toEqual([1, 4]);
    // 시각 하나가 두 꼴이어도 변수는 하나다 — SQLite 는 32,766개까지 받는다
    const many = Array.from({ length: 2 }, () => ({ id: "at", value: Array(9_000).fill(at) }));
    const stages = many.map((filter) => ({ columnFilters: [filter], columnFilterFns: { at: "inArray" } }));
    expect(ids(await runTableRequest(db, table, { filterStages: stages, sorting: [{ id: "idx" }], pagination: page }))).toEqual([2, 3]);
    const opened = await runTableRequest(db, table, { grouping: ["at"], groupExpansion: { path: [{ key: "at", value: at }], offset: 0, limit: 10 } });
    expect(ids(opened).sort()).toEqual([2, 3]);
  });

  it("값이 10만 개인 열에 소계를 겹친 피벗은 다 받지 않고 거절한다", { timeout: 20_000 }, async () => {
    const db = seeded.db;
    await sql`CREATE TABLE wide_axes (idx INTEGER PRIMARY KEY)`.execute(db);
    await sql`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 100000) INSERT INTO wide_axes SELECT i FROM n`.execute(db);
    const table = defineTable({ name: "wide_axes", columns: { idx: { type: "integer" } } });
    // 다 받으면 360만 줄이다
    const axis = (name: string) => [1, 2, 3, 4, 5].map((i) => ({ source: "idx", alias: `${name}${i}` }));
    const spec = { axes: [axis("r"), axis("c")], values: [{ agg: "COUNT", source: "idx", aggs: ["COUNT"] }], subtotals: true };
    await expect(runPivot(db, table, { spec })).rejects.toMatchObject({ status: 400, message: expect.stringContaining("최대 454545줄") });
  });

  it("같은 값 열을 수천 번 되풀이해도 열마다 첫 것만 한 번 훑어 고른다", async () => {
    let reads = 0;
    const values = ["amount", "idx"].flatMap((source) => Array.from({ length: 1_000 }, (_, i) => {
      const value = { agg: "SUM", aggs: ["SUM"], alias: `${source}${i}` };
      Object.defineProperty(value, "source", { enumerable: true, get: () => (reads++, source) });
      return value;
    }));
    const { values_meta } = await runPivot(seeded.db, orders, { spec: { axes: [[], []], values } });
    expect(values_meta.map((value) => value.label)).toEqual(["amount0", "idx0"]);
    expect(reads).toBeLessThan(20 * values.length);
  });
});
