// @vitest-environment jsdom
/**
 * 오프라인 계약 검증 — koko-table 이 실제로 만드는 요청들을 JSON 으로 덤프하고,
 * `@koko-table/core` 에 실린 백엔드 계약 스키마 `contract/table-request.schema.json`
 * (백엔드 pydantic `TableRequest` 에 extra=forbid 를 씌워 생성, `scripts/contract/export-schema.py`)
 * 으로 검증한다. 모르는 최상위 키(구 `groupHeaderOnly` 등)는 실패다.
 *
 * 덤프 위치는 `CONTRACT_OUT_DIR`, 기본 `tests/contract/requests/` (live-check.sh 가 읽는다).
 */
import { describe, expect, it } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import Ajv2020 from "ajv/dist/2020";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildColumns } from "../columns/ColumnBuilder";
import { createColumnHelper } from "../columns/helper";
import { tableOptions } from "../definition/types";
import type { TableColumnDefs, TableRequest, TableResponse } from "@koko-table/core";
import { useTableSearch } from "kokotable/engine";
import { useServerTableData } from "./useServerTableData";
import { useServerGrouping } from "./useServerGrouping";
import { useServerTable } from "./useServerTable";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../../..");
const SCHEMA = path.join(ROOT, "contract/table-request.schema.json");
const OUT_DIR = process.env.CONTRACT_OUT_DIR ?? path.join(ROOT, "tests/contract/requests");
const NEG_DIR = path.join(OUT_DIR, "negative");

interface Row {
  idx: number; name: string; status: string; amount: number; region: string;
  planned_process_date?: string; created_at?: string; items?: unknown[];
}

const helper = createColumnHelper<Row>();
const columns: TableColumnDefs<Row> = buildColumns<Row>([
  helper.number({ key: "idx", header: "번호" }),
  helper.text({ key: "name", header: "이름" }),
  helper.text({ key: "status", header: "상태", options: [{ label: "완료", value: "완료" }, { label: "대기", value: "대기" }] }),
  helper.number({ key: "amount", header: "금액" }).setAgg({ aggregations: ["sum"] }),
  helper.text({ key: "region", header: "지역" }),
  helper.date({ key: "created_at", header: "생성일" }),
  helper.relation({ key: "items", header: "품목", innerColumns: [{ key: "name", label: "품목명" }] }),
  helper.date({ key: "planned", header: "예정일", sort: { expandsTo: ["planned_process_date"] } }),
]);

type Validator = (json: unknown) => { ok: true } | { ok: false; error: string };

/** 스키마 검증기 — ajv draft 2020, 모르는 키·타입 불일치를 경로와 함께 보고 */
function loadValidator(): Validator {
  const schema = JSON.parse(readFileSync(SCHEMA, "utf8"));
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  const validate = ajv.compile(schema);
  return (json) => {
    if (validate(json)) return { ok: true };
    const error = (validate.errors ?? [])
      .map((e) => `${e.instancePath || "/"}${e.keyword === "additionalProperties" ? `/${String((e.params as { additionalProperty?: string }).additionalProperty)}` : ""}: ${e.message}`)
      .join("; ");
    return { ok: false, error };
  };
}

/** 백엔드가 이 요청을 어떤 모드로 보는지 — group.py 의 규칙 그대로 */
function backendMode(request: TableRequest): string {
  const grouping = request.grouping ?? [];
  if (grouping.length === 0) return `list pageIndex=${request.pagination?.pageIndex ?? 0} pageSize=${request.pagination?.pageSize ?? 10}`;
  const exp = request.groupExpansion ?? { path: [], offset: (request.pagination?.pageIndex ?? 0) * (request.pagination?.pageSize ?? 10), limit: request.pagination?.pageSize ?? 10 };
  const depth = exp.path.length;
  return depth < grouping.length ? `groups depth=${depth}/${grouping.length} offset=${exp.offset} limit=${exp.limit}` : `rows depth=${depth}/${grouping.length}`;
}

interface Captured { name: string; request: TableRequest }

/** 훅으로 실제 wire 요청을 모은다 — `useTableSearch` + `useServerTableData` + `useServerGrouping` */
async function captureRequests(): Promise<Captured[]> {
  const captured: Captured[] = [];
  const log: TableRequest[] = [];
  const queryFn = async (request: TableRequest): Promise<TableResponse<Row>> => {
    log.push(request);
    const depth = request.groupExpansion?.path.length ?? 0;
    const grouping = request.grouping ?? [];
    if (grouping.length > 0 && depth < grouping.length) {
      return {
        data: [], meta: { total_count: 1 },
        groups: { nodes: [{ group_key: grouping[depth]!, group_value: "완료", count: 1, aggregates: {} }] },
      };
    }
    return { data: [], meta: { total_count: 0 }, groups: null };
  };

  const { result } = renderHook(
    () => {
      const search = useTableSearch<Row>({ columns });
      const data = useServerTableData<Row>({ request: search.request, queryFn, queryKey: ["contract"] });
      const grouping = search.params.grouping ?? [];
      const group = useServerGrouping<Row>({
        request: search.request, queryFn, grouping, columns, headers: data.groups, batchSize: 20,
      });
      return { search, data, group };
    },
  );
  await waitFor(() => expect(log.length).toBe(1));
  captured.push({ name: "01-initial", request: log[0]! });

  /** 동작 후 새 요청이 나갈 때까지 기다려 마지막 요청을 기록한다 */
  const step = async (name: string, run: () => void) => {
    const before = log.length;
    act(run);
    await waitFor(() => expect(log.length).toBeGreaterThan(before));
    captured.push({ name, request: log[log.length - 1]! });
  };

  await step("02-text-number-filter", () => {
    result.current.search.setFilter("name", "김");
    result.current.search.setFilter("amount", [1000, null]);
    result.current.search.apply();
  });
  await step("03-enum-array", () => {
    result.current.search.setFilter("status", "완료");
    result.current.search.apply();
  });
  await step("04-relation-hasChild-true", () => {
    result.current.search.setOperator("items", "hasChild");
    result.current.search.setFilter("items", true);
    result.current.search.apply();
  });
  await step("05-global-filter", () => {
    result.current.search.setGlobalFilter("검색어");
    result.current.search.apply();
  });
  await step("06-sorting-expanded", () => {
    result.current.search.setSorting([{ id: "planned", desc: false }, { id: "idx", desc: true }]);
  });
  await step("07-grouping-roots", () => {
    result.current.search.setGrouping(["status", "region"]);
  });

  // 최상위 노드를 펼치면 경로가 있는 groupExpansion 이 나간다
  await waitFor(() => expect(result.current.group.tree.length).toBe(1));
  await step("08-groupExpansion-depth1", () => {
    result.current.group.expand.toggle(result.current.group.tree[0]!.path);
  });
  await waitFor(() => expect(result.current.group.tree[0]!.children?.length).toBe(1));
  await step("09-groupExpansion-leaf-rows", () => {
    result.current.group.expand.toggle(result.current.group.tree[0]!.children![0]!.path);
  });

  await step("10-aggregation-explicit", () => {
    // 중간값은 서버가 계산하지 않아 요청에서 빠진다(덤프는 sum·avg 만)
    result.current.search.patchParams({ aggregation: { amount: ["sum", "avg", "median"], status: ["count_distinct"] } });
  });
  await step("11-grouping-page2", () => {
    result.current.search.setPagination({ pageIndex: 1, pageSize: 25 });
  });
  await step("12-virtual-columns", () => {
    result.current.search.patchParams({
      grouping: [], aggregation: undefined,
      virtualColumns: { vc_1: { expr: "{amount} * 2", type: "number" }, vc_label: { expr: "[{idx}]{name}", type: "string" } },
    });
  });
  await step("13-pageSize-0", () => {
    result.current.search.setPagination({ pageIndex: 0, pageSize: 0 });
  });
  await step("14-date-filter", () => {
    result.current.search.setFilter("created_at", ["2026-01-01", "2026-01-31"]);
    result.current.search.apply();
  });

  // 피벗 요청의 소스 부분 — `PivotBuilder` 가 받는 `filter` 는 TableRequest(SourceRequest 부분)다
  const source = result.current.search.request;
  captured.push({
    name: "15-pivot-source-filter",
    request: { columnFilters: source.columnFilters, columnFilterFns: source.columnFilterFns, virtualColumns: source.virtualColumns },
  });

  await step("18-number-filter", () => {
    result.current.search.setOperator("amount", "greaterThanOrEqualTo");
    result.current.search.setFilter("amount", 10);
    result.current.search.apply();
  });

  await step("19-filter-stages", () => {
    result.current.search.patchDraft({
      filterStages: [
        { columnFilters: [{ id: "status", value: ["완료"] }], columnFilterFns: { status: "inArray" } },
        { columnFilters: [{ id: "amount", value: 2900 }], columnFilterFns: { amount: "lessThanOrEqualTo" } },
      ],
    });
    result.current.search.apply();
  });
  return captured;
}

/** 정의 훅(`useServerTable`) 경로 — 최상위 그룹 조회와 묶은 표의 fetchAllRows(나눠 받는 첫 요청) */
async function captureDefinitionRequests(): Promise<Captured[]> {
  const log: TableRequest[] = [];
  const definition = tableOptions<Row>({
    key: "contract-def",
    columns,
    server: {
      queryFn: async (request) => {
        log.push(request);
        return { data: [], meta: { total_count: 0 }, groups: (request.grouping?.length ?? 0) > 0 ? { nodes: [] } : null };
      },
    },
    initial: { pagination: { pageIndex: 1, pageSize: 50 } },
    grouping: { enabled: true, initial: ["status"], batchSize: 10 },
    getRowId: (row) => String(row.idx),
  });
  const { result } = renderHook(() => useServerTable(definition));
  await waitFor(() => expect(log.length).toBe(1));
  const roots = log[0]!;
  await result.current.fetchAllRows();
  const all = log[log.length - 1]!;
  return [
    { name: "16-definition-grouping-roots", request: roots },
    { name: "17-definition-fetchAllRows", request: all },
  ];
}

function dump(dir: string, entries: Captured[]) {
  mkdirSync(dir, { recursive: true });
  for (const entry of entries) {
    // JSON.stringify 가 undefined 키를 떨어뜨린다 — 실제 전송(JSON body)과 같은 모양
    writeFileSync(path.join(dir, `${entry.name}.json`), JSON.stringify({ case: entry.name, request: entry.request }, null, 2) + "\n");
  }
}

describe("백엔드 TableRequest 계약 (JSON Schema 검증)", () => {
  const validate = loadValidator();

  it.each(["topPercent", "bottomPercent"])("폐기한 %s를 일반 조건과 단계 모두에서 거절한다", (operator) => {
    const filter = { columnFilters: [{ id: "amount", value: 10 }], columnFilterFns: { amount: operator } };
    expect(validate(filter).ok).toBe(false);
    expect(validate({ filterStages: [filter] }).ok).toBe(false);
  });

  it("전역 연산자 키의 대소문자와 생략 시 기본값을 보존하고 앱의 열 이름은 받지 않는다", () => {
    const request: TableRequest = { globalFilter: "주문", globalfilterFns: "startsWith" };
    expect(validate(request).ok).toBe(true);
    expect(validate({ globalFilter: "주문" }).ok).toBe(true);
    expect(JSON.parse(readFileSync(SCHEMA, "utf8")).properties.globalfilterFns.default).toBe("contains");
    expect(validate({ globalFilterFns: "contains" }).ok).toBe(false);
    expect(validate({ virtualColumnNames: { score: "점수" } }).ok).toBe(false);
  });

  it("koko 가 만드는 요청 전부가 TableRequest 로 검증되고 모르는 키는 없다", async () => {
    const entries = [...(await captureRequests()), ...(await captureDefinitionRequests())];
    dump(OUT_DIR, entries);

    const byName = Object.fromEntries(entries.map((e) => [e.name, e.request]));
    expect(byName["01-initial"]!.groupExpansion).toBeUndefined();
    expect(byName["03-enum-array"]!.columnFilters).toContainEqual({ id: "status", value: ["완료"] });
    expect(byName["04-relation-hasChild-true"]!.columnFilters).toContainEqual({ id: "items", value: true });
    expect(byName["04-relation-hasChild-true"]!.columnFilterFns?.items).toBe("hasChild");
    expect(byName["10-aggregation-explicit"]!.aggregation).toEqual({ amount: ["sum", "avg"], status: ["count_distinct"] });
    expect(byName["06-sorting-expanded"]!.sorting).toEqual([{ id: "planned_process_date", desc: false }, { id: "idx", desc: true }]);
    expect(byName["07-grouping-roots"]!.groupExpansion).toEqual({ path: [], offset: 0, limit: 30 });
    expect(byName["07-grouping-roots"]!.aggregation).toEqual({ amount: ["sum"] });
    expect(byName["08-groupExpansion-depth1"]!.groupExpansion).toEqual({ path: [{ key: "status", value: "완료" }], offset: 0, limit: 20 });
    expect(byName["09-groupExpansion-leaf-rows"]!.groupExpansion?.path).toHaveLength(2);
    expect(byName["11-grouping-page2"]!.groupExpansion).toEqual({ path: [], offset: 25, limit: 25 });
    expect(byName["12-virtual-columns"]!.groupExpansion).toBeUndefined();
    expect(byName["13-pageSize-0"]!.pagination).toEqual({ pageIndex: 0, pageSize: 0 });
    expect(byName["16-definition-grouping-roots"]!.groupExpansion).toEqual({ path: [], offset: 50, limit: 50 });
    expect(byName["17-definition-fetchAllRows"]!.pagination).toEqual({ pageIndex: 0, pageSize: 50000 });
    expect(byName["18-number-filter"]!.columnFilters).toContainEqual({ id: "amount", value: 10 });
    expect(byName["18-number-filter"]!.columnFilterFns?.amount).toBe("greaterThanOrEqualTo");

    expect(byName["18-number-filter"]).not.toHaveProperty("filterStages");
    expect(byName["19-filter-stages"]!.filterStages?.map((stage) => stage.columnFilters[0]?.id)).toEqual(["status", "amount"]);

    const failures: string[] = [];
    for (const entry of entries) {
      const result = validate(JSON.parse(JSON.stringify(entry.request)));
      if (!result.ok) failures.push(`${entry.name}: ${result.error}`);
    }
    expect(failures).toEqual([]);
    // 백엔드가 보는 모드도 맞아야 한다
    expect(backendMode(byName["07-grouping-roots"]!)).toBe("groups depth=0/2 offset=0 limit=30");
    expect(backendMode(byName["09-groupExpansion-leaf-rows"]!)).toBe("rows depth=2/2");
    expect(backendMode(byName["13-pageSize-0"]!)).toBe("list pageIndex=0 pageSize=0");
  });

  it("음성 대조: 구 groupHeaderOnly 와 모르는 키·잘못된 groupExpansion 은 검증에서 걸린다", () => {
    const negatives: Captured[] = [
      { name: "legacy-groupHeaderOnly", request: { grouping: ["status"], ...({ groupHeaderOnly: true } as object) } },
      { name: "unknown-top-level-key", request: { pagination: { pageIndex: 0, pageSize: 10 }, ...({ foo: 1 } as object) } },
      { name: "bad-groupExpansion-key", request: { grouping: ["status"], groupExpansion: { path: [], offset: 0, limit: 10, ...({ cursor: "x" } as object) } } },
      { name: "bad-path-item", request: { grouping: ["status"], groupExpansion: { path: [{ key: "status", value: 1, ...({ label: "x" } as object) }], offset: 0, limit: 10 } } },
    ];
    dump(NEG_DIR, negatives);
    const results = negatives.map((n) => [n.name, validate(JSON.parse(JSON.stringify(n.request)))] as const);
    for (const [name, result] of results) expect(result.ok, name).toBe(false);
    const errorOf = (name: string) => { const r = results.find(([n]) => n === name)![1]; return r.ok ? "" : r.error; };
    expect(errorOf("legacy-groupHeaderOnly")).toContain("groupHeaderOnly");
    expect(errorOf("unknown-top-level-key")).toContain("foo");
    expect(errorOf("bad-groupExpansion-key")).toContain("cursor");
    expect(errorOf("bad-path-item")).toContain("label");
  });
});
