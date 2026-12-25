// @vitest-environment jsdom
/**
 * 열 정의가 밖으로 내보내거나 남기는 것이 그대로인지 — 서버 요청(`TableRequest`, query 층이 보내는 모양),
 * 공유 링크 `tp=` 값과 그 값을 다시 읽은 상태, 저장된 프리셋 상태와 그 복원, 표 기억이 키로 쓰는 열 id.
 *
 * 기대값 `__fixtures__/compat/<묶음>.json` 은 공개 API 를 바꾸기 **전** 코드로 떠 두었다. 열 정의(`__fixtures__/columns.ts`)를
 * 새 모양으로 고쳐 써도 이 값이 같아야 한다 — 서버·이미 나간 링크·저장된 프리셋·표 기억이 거기에 기댄다.
 *
 * 기대값은 vitest 파일 스냅숏이라 `vitest -u` 가 다시 뜬다. 이 파일을 `-u` 로 돌리는 것은 그 값이 바뀌어도 된다고
 * 정했을 때만이다(다른 시험의 스냅숏을 고치려고 전체에 `-u` 를 주면 이것도 덮인다 — 그 diff 를 꼭 본다).
 * 날짜는 vitest 설정의 `TZ=Asia/Seoul` 로 고정된다.
 */
import { describe, expect, it } from "vitest";
import { act, renderHook } from "@testing-library/react";
import type { RowData } from "@tanstack/react-table";
import type { TableColumnDefs } from "../index";
import { decodeUrlSearchState, encodeUrlSearchState, extractPresetState, presetToSearchInitial } from "../engine";
import { tableOptions, type TableBundle } from "../definition/types";
import { useClientTable } from "../definition/useDefinition";
import { toWireRequest } from "./wire";
import { advancedColumns, groupColumns, partsColumns, salesColumns } from "./__fixtures__/columns";

type Search = TableBundle<RowData>["search"];
/** 한 번의 사용자 조작 — 각 조작은 따로 `act` 안에서 돈다(앞 조작의 상태가 반영된 뒤 다음 조작) */
type Step = (search: Search) => void;

interface Scenario { name: string; steps: Step[] }
interface ColumnSet { name: string; columns: () => TableColumnDefs<any>; scenarios: Scenario[] }

const applyFilters = (entries: Array<[string, unknown]>): Step[] => [
  (s) => { for (const [id, value] of entries) s.setFilter(id, value); },
  (s) => s.apply(),
];

const SETS: ColumnSet[] = [
  {
    name: "sales",
    columns: salesColumns,
    scenarios: [
      { name: "initial", steps: [] },
      { name: "text-number", steps: applyFilters([["customer", "상사"], ["amount", [1000, null]], ["quantity", [null, 10]]]) },
      { name: "enum-single-multi", steps: applyFilters([["status", "완료"], ["region", ["서울", "부산"]]]) },
      { name: "idx-boolean", steps: applyFilters([["idx", [1, 2, 3]], ["active", true]]) },
      { name: "date-range-string", steps: applyFilters([["ordered_at", ["2025-01-01", "2025-01-31"]]]) },
      { name: "date-range-date", steps: applyFilters([["ordered_at", [new Date(2025, 0, 1), new Date(2025, 0, 31, 23, 59)]]]) },
      { name: "hidden-memo-filter", steps: applyFilters([["memo", "특이"]]) },
      {
        name: "operator-change",
        steps: [
          (s) => s.setOperator("customer", "equals"),
          (s) => s.setFilter("customer", "ACME Corp"),
          (s) => s.setOperator("amount", "isEmpty"),
          (s) => s.apply(),
        ],
      },
      { name: "global", steps: [(s) => s.setGlobalFilter("도 담"), (s) => s.apply()] },
      { name: "sorting", steps: [(s) => s.setSorting([{ id: "amount", desc: true }, { id: "customer", desc: false }])] },
      { name: "grouping", steps: [(s) => s.setGrouping(["channel", "status"])] },
      { name: "pagination", steps: [(s) => s.setPagination({ pageIndex: 2, pageSize: 50 })] },
    ],
  },
  {
    name: "advanced",
    columns: advancedColumns,
    scenarios: [
      { name: "initial", steps: [] },
      { name: "relation-hasChild", steps: [(s) => s.setOperator("items", "hasChild"), (s) => s.apply()] },
      {
        name: "relation-hasAny",
        steps: [
          (s) => s.setOperator("items", "hasAny"),
          (s) => s.setFilter("items", {
            groups: [
              { conditions: [{ column: "name", operator: "contains", value: "볼트" }, { column: "quantity", operator: "greaterThanOrEqual", value: 2 }] },
              { conditions: [{ column: "unit", operator: "equals", value: "BOX" }] },
            ],
          }),
          (s) => s.apply(),
        ],
      },
      {
        name: "linear-contains",
        steps: applyFilters([["items_linear", {
          relation: "items", mode: "contains", match_all: true, target_fk: "sku_idx", quantity_field: "quantity",
          terms: [{ target_idx: 1, target_name: "볼트", quantity: 3, quantity_op: "gte" }, { target_idx: 2 }],
        }]]),
      },
    ],
  },
  {
    name: "grouping",
    columns: groupColumns,
    scenarios: [
      { name: "initial", steps: [] },
      { name: "grouping-derived-agg", steps: [(s) => s.setGrouping(["region", "status_code"])] },
      {
        name: "grouping-explicit-agg",
        steps: [
          (s) => s.setGrouping(["channel"]),
          (s) => s.patchParams({ aggregation: { amount: ["sum"], quantity: ["max"] } }),
          (s) => s.setPagination({ pageIndex: 1, pageSize: 20 }),
        ],
      },
      { name: "enum-code-value", steps: applyFilters([["status_code", "S3"]]) },
    ],
  },
  {
    name: "parts",
    columns: partsColumns,
    scenarios: [
      { name: "initial", steps: [] },
      { name: "specific-number", steps: applyFilters([["order_no", [101, 102]], ["idx", [7]]]) },
      { name: "link-reference", steps: applyFilters([["name", "볼트"], ["vendor_name", "도 담"]]) },
      { name: "cascade", steps: applyFilters([["category_major", ["10"]]]) },
      { name: "cascade-sort", steps: [(s) => s.setSorting([{ id: "category_major", desc: false }])] },
      { name: "composite-grouping", steps: [(s) => s.setGrouping(["vendor_name"])] },
      { name: "number-decimals-filter", steps: applyFilters([["cost", [100, 200]]]) },
    ],
  },
];

/** JSON 본문으로 나가는 모양 — `undefined` 키가 빠지고 Date 는 ISO 문자열이 된다 */
const json = <V,>(value: V): unknown => JSON.parse(JSON.stringify(value));

interface Capture {
  /** query 층이 서버에 보내는 본문 (`toWireRequest(search.request)`) */
  request: unknown;
  /** `useUrlSync` 가 주소창에 쓰는 값 */
  tp: string;
  /** 그 `tp=` 를 지금 열 정의로 다시 읽은 상태 — 이미 나간 링크가 새 정의에서도 읽히는지 */
  tpDecoded: unknown;
  /** 프리셋 저장 상태 (`extractPresetState`) */
  preset: unknown;
  /** 그 프리셋을 지금 열 정의로 되살린 검색 초기값 */
  presetRestored: unknown;
}

interface SetCapture {
  /** 표 기억(열 순서·폭·표시)과 프리셋의 컬럼 UI 부분이 키로 쓰는 잎 열 id, 표 순서대로 */
  leafColumnIds: string[];
  /** 처음 표시 상태 — 숨김(`hidden`·`never`) 열 */
  initialVisibility: unknown;
  scenarios: Record<string, Capture>;
}

function captureSet(set: ColumnSet): SetCapture {
  const scenarios: Record<string, Capture> = {};
  let leafColumnIds: string[] = [];
  let initialVisibility: unknown;

  for (const scenario of set.scenarios) {
    const columns = set.columns();
    const definition = tableOptions<any>({ key: `compat-${set.name}`, columns, data: [] });
    const { result, unmount } = renderHook(() => useClientTable(definition));
    if (scenario.name === "initial") {
      leafColumnIds = result.current.tanstack.getAllLeafColumns().map((c) => c.id);
      initialVisibility = json(result.current.tanstack.getState().columnVisibility);
    }
    for (const step of scenario.steps) act(() => step(result.current.search));

    const { search, tanstack: table } = result.current;
    const tp = encodeUrlSearchState(search.params);
    const preset = extractPresetState(table, { density: "compact" });
    scenarios[scenario.name] = {
      request: json(toWireRequest(search.request)),
      tp,
      tpDecoded: json(decodeUrlSearchState(tp, columns)),
      preset: json(preset),
      presetRestored: json(presetToSearchInitial(preset, columns)),
    };
    unmount();
  }
  return { leafColumnIds, initialVisibility, scenarios };
}

describe("열 정의 호환 — 밖으로 나가거나 남는 값이 그대로", () => {
  for (const set of SETS) {
    it(set.name, async () => {
      await expect(JSON.stringify(captureSet(set), null, 2) + "\n")
        .toMatchFileSnapshot(`./__fixtures__/compat/${set.name}.json`);
    });
  }
});
