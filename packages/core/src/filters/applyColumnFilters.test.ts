import { describe, expect, it, vi } from "vitest";
import { runClientQuery } from "../client/runClientQuery";
import { columns, ids, req, rows } from "../__tests__/queryRows";
import { defineColumns } from "../columns/defineColumns";
import type { FilterOperator } from "./operators";
import { ALL_FILTER_VALUE } from "./list";

describe("컬럼 필터", () => {
  it("선택지를 단 숫자 열도 크기로 견준다 (서버와 동일)", () => {
    const picked = defineColumns<(typeof rows)[number]>([{ type: "number", key: "amount", header: "금액", options: [1000, 5000] as never }]);
    const above = (cols: typeof columns) => ids(runClientQuery(rows, cols, req({
      columnFilters: [{ id: "amount", value: 1000 }], columnFilterFns: { amount: "greaterThan" },
    })).rows);
    expect(above(picked as never)).toEqual(above(columns));
    expect(above(columns).length).toBeGreaterThan(0);
  });

  it("종류를 적지 않은 열의 크기 비교는 맞는 행이 없고 까닭을 알린다", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const result = runClientQuery(rows, [], req({ columnFilters: [{ id: "amount", value: 1000 }], columnFilterFns: { amount: "greaterThan" } }));
    expect(ids(result.rows)).toEqual([]);
    expect(warn).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('"amount" 열에 크기 비교(greaterThan)'));
    warn.mockRestore();
  });

  it('"전체" 센티널은 필터를 건너뛴다', () => {
    const result = runClientQuery(rows, columns, req({
      columnFilters: [{ id: "status", value: [ALL_FILTER_VALUE] }],
      columnFilterFns: { status: "inArray" },
    }));
    expect(result.rows).toHaveLength(4);
  });

  it("숫자 열의 목록은 글자로 온 소수도 수로 견준다", () => {
    // 서버는 소수를 글자로 보낸다. 글자 열의 "0.10" 과 "0.1" 은 여전히 다르다
    const prices = [{ idx: 1, price: "0.10", code: "0.10" }, { idx: 2, price: "0.25", code: "0.1" }];
    const priced = defineColumns<(typeof prices)[number]>([{ type: "number", key: "price", header: "단가" }, { type: "text", key: "code", header: "코드" }]);
    const kept = (id: string, operator: FilterOperator, value: unknown) =>
      runClientQuery(prices, priced, req({ columnFilters: [{ id, value }], columnFilterFns: { [id]: operator } })).rows.map((row) => row.idx);
    expect([kept("price", "inArray", [0.1]), kept("price", "notInArray", [0.1]), kept("code", "inArray", ["0.1"])]).toEqual([[1], [2], [2]]);
  });
});
