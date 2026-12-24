// 끈 기능의 상태는 URL · 기억에서 버린다 — 처음 값(정의 initial)이 있으면 그것으로 남긴다.
import { describe, expect, it } from "vitest";
import { tableOptions } from "../../../packages/core/src/definition/types";
import { disabledStateKeys } from "../../../packages/core/src/definition/useDefinition";
import { sanitizeSearchState } from "kokotable/engine";
import { mergeAppContext } from "../../../packages/renderers/core/src/provider";
import { createSearchStore } from "../../../packages/renderers/core/src/searchStore";
import { toWireRequest } from "../../../packages/core/src/server/wire";
import { makeColumns, rows, type Row } from "./fixture";

describe("disabledStateKeys — 끈 기능이 가진 검색 상태 키", () => {
  it("group · filters · search · sort · page 를 끄면 그 키들을 낸다", () => {
    const definition = tableOptions<Row>({
      key: "off", columns: makeColumns(), data: rows,
      features: { group: false, filters: false, globalFilter: false, page: false },
      tableOptions: { enableSorting: false },
    });
    expect(disabledStateKeys(definition).sort()).toEqual([
      "columnFilterFns", "columnFilters", "filterStages", "globalFilter",
      "grouping", "groupingCascade", "groupingTransforms", "pagination", "sorting",
    ].sort());
  });

  it("다 켜져 있으면 비어 있다", () => {
    expect(disabledStateKeys(tableOptions<Row>({ key: "on", columns: makeColumns(), data: rows }))).toEqual([]);
  });
});

describe("sanitizeSearchState drop — URL 에서 온 끈 기능 값", () => {
  it("버리되, 믿는 처음 값이 있으면 그것으로 바꾼다", () => {
    const safe = sanitizeSearchState(
      { globalFilter: "몰래", grouping: ["customer"], sorting: [{ id: "amount", desc: true }] },
      makeColumns(),
      { drop: ["globalFilter", "grouping"], trusted: { grouping: ["channel"] } },
    );
    expect(safe.globalFilter).toBeUndefined();
    expect(safe.grouping).toEqual(["channel"]);
    expect(safe.sorting).toEqual([{ id: "amount", desc: true }]);
  });

  it("pageSize 옵션이 값이 없을 때의 쪽 크기가 된다", () => {
    const safe = sanitizeSearchState({ pagination: { pageIndex: 2 } }, makeColumns(), { pageSize: 15 });
    expect(safe.pagination).toEqual({ pageIndex: 2, pageSize: 15 });
  });
});

describe("mergeAppContext — Provider 를 겹치면", () => {
  it("아무것도 안 주면 부모를 그대로, 주면 기본값 · features 를 키마다 덮고 fetch 는 물려받는다", () => {
    const fetchImpl = (() => {}) as unknown as typeof fetch;
    const parent = mergeAppContext(null, { pageSize: 20, features: { columnMenu: false } }, fetchImpl)!;
    expect(mergeAppContext(parent, undefined, undefined)).toBe(parent);
    // 화면 모양 기본값(density 등)은 코어 문맥에 싣지 않는다
    const child = mergeAppContext(parent, { density: "compact", debounceMs: 10, features: { columnDrag: false } }, undefined)!;
    expect(child.fetch).toBe(fetchImpl);
    expect(child.defaults).toEqual({ pageSize: 20, debounceMs: 10, features: { columnMenu: false, columnDrag: false } });
  });
});

describe("앱 기본 쪽 크기 — 표가 붙기 전 · 요청에 쪽이 없을 때", () => {
  it("createSearchStore({ pageSize }) 의 첫 스냅숏이 그 쪽 크기다", () => {
    expect(createSearchStore({ pageSize: 15 }).getSnapshot().params.pagination.pageSize).toBe(15);
  });

  it("toWireRequest({ pageSize }) 가 쪽 없는 묶기 요청의 최상위 그룹 수가 된다", () => {
    const wire = toWireRequest({ grouping: ["channel"] } as never, { pageSize: 15 });
    expect(wire.groupExpansion).toEqual({ path: [], offset: 0, limit: 15 });
  });
});
