import { describe, expect, it } from "vitest";
import { req } from "../__tests__/queryRows";
import { applyGlobalFilter } from "./applyGlobalFilter";

describe("globalFilter", () => {
  it("번호로 고른 경로(tags.0)는 그 원소 하나만 본다", () => {
    const tagged = [{ idx: 1, tags: ["가방", "신발"] }, { idx: 2, tags: ["신발"] }];
    const result = applyGlobalFilter(tagged, [], req({ globalFilter: "신발" }), { globalFilterFields: ["tags.0"] });
    expect(result.map((r) => r.idx)).toEqual([2]);
  });

  it("여러 관계의 빈 원소를 건너뛰고 말단 배열을 원소별로 찾는다", () => {
    const data = [
      { items: [null, { products: [null, { tags: [null, "A c", "me"] }] }] },
      { items: [{ products: null }] },
      { items: [] },
    ];
    const find = (globalFilter: string) => applyGlobalFilter(data, [], { globalFilter }, {
      globalFilterFields: ["items.products.tags"],
    });
    expect(find("ac")).toEqual([data[0]]);
    expect(find("ac,me")).toEqual([]);
    expect(find("null")).toEqual([]);
  });

  it("계산 열의 배열은 그대로 문자열로 읽고 앞 열에서 일치하면 계산하지 않는다", () => {
    const visited: number[] = [];
    const data = [{ idx: 1, label: "a,b" }, { idx: 2, label: null }, { idx: 3, label: "다른 값" }];
    const result = applyGlobalFilter(data, [{
      id: "display", header: "표시", accessorFn: (row) => {
        visited.push(row.idx);
        return row.idx === 2 ? ["A", "B"] : null;
      },
    }], { globalFilter: "A, b" }, { globalFilterFields: ["label", "display"] });
    expect(visited).toEqual([2, 3]);
    expect(result).toEqual(data.slice(0, 2));
  });
});
