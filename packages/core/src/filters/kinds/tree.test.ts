/**
 * 나무 선택 — 열 필터(`cascade({ levels, tree: true })`)는 경로를 단계 필드별 inArray 로 나누고,
 * 관계 필터의 나무 하위 컬럼은 경로마다 단계별 equals 조건 묶음으로 편다. 클라이언트 판정도 같은 값으로 한다.
 */
import { describe, expect, it } from "vitest";
import { cascadeTreeKind, joinCascadePath, splitCascadePaths } from "./cascade";
import { expandRelationTrees, relationTreeKind, relationTreeLevels } from "./relation";
import { toRequestFilters } from "../../columnFilters/request";

const LEVELS = ["customer.region", "customer.city"];
const path = (...segments: string[]) => joinCascadePath(segments);

describe("cascadeTreeKind", () => {
  it("경로를 단계 필드마다 겹치지 않는 값 목록으로 나눈다", () => {
    expect(splitCascadePaths([path("경기", "포천시"), path("경기", "수원시"), path("서울")], LEVELS)).toEqual([
      { id: "customer.region", value: ["경기", "서울"] },
      { id: "customer.city", value: ["포천시", "수원시"] },
    ]);
    expect(splitCascadePaths([path("서울")], LEVELS)).toEqual([{ id: "customer.region", value: ["서울"] }]);
  });

  it("요청에는 한 열 조건 대신 단계 필드 조건이 실린다", () => {
    const kind = cascadeTreeKind(LEVELS);
    const filters = toRequestFilters(
      [{ id: "customer.region", value: [path("경기", "포천시")] }],
      { "customer.region": "inArray" },
      new Map([["customer.region", kind]]),
    );
    expect(filters).toEqual([
      { id: "customer.region", value: ["경기"] },
      { id: "customer.city", value: ["포천시"] },
    ]);
  });

  it("클라이언트 판정은 모든 단계가 맞아야 한다", () => {
    const client = cascadeTreeKind(LEVELS).operators.inArray!.client!;
    const row = { customer: { region: "경기", city: "포천시" } };
    const ctx = { row, columnId: "customer.region" } as Parameters<typeof client>[2];
    expect(client("경기", [path("경기", "포천시")], ctx)).toBe(true);
    expect(client("경기", [path("경기")], ctx)).toBe(true);
    expect(client("경기", [path("경기", "수원시")], ctx)).toBe(false);
  });
});

describe("관계 필터 나무 하위 컬럼", () => {
  const trees = relationTreeLevels([
    { key: "product", type: "tree", levels: ["product.category", "product.name"] },
    { key: "quantity", type: "number" },
  ]);

  it("경로마다 단계별 equals 묶음으로 펴고, 같은 묶음의 다른 조건은 각 묶음에 남긴다", () => {
    expect(expandRelationTrees({
      groups: [{ conditions: [
        { column: "product", operator: "equals", value: [path("식품"), path("전자", "무선 충전기")] },
        { column: "quantity", operator: "greaterThan", value: 1 },
      ] }],
    }, trees)).toEqual({
      groups: [
        { conditions: [
          { column: "quantity", operator: "greaterThan", value: 1 },
          { column: "product.category", operator: "equals", value: "식품" },
        ] },
        { conditions: [
          { column: "quantity", operator: "greaterThan", value: 1 },
          { column: "product.category", operator: "equals", value: "전자" },
          { column: "product.name", operator: "equals", value: "무선 충전기" },
        ] },
      ],
    });
  });

  it("나무 조건이 없으면 같은 참조를 돌려준다", () => {
    const value = { groups: [{ conditions: [{ column: "quantity", operator: "greaterThan" as const, value: 1 }] }] };
    expect(expandRelationTrees(value, trees)).toBe(value);
  });

  it("클라이언트 판정과 요청 값이 같은 펴진 값으로 정해진다", () => {
    const kind = relationTreeKind(trees);
    const value = { groups: [{ conditions: [{ column: "product", operator: "equals" as const, value: [path("전자", "무선 충전기")] }] }] };
    const row = { items: [{ product: { category: "전자", name: "무선 충전기" } }] };
    const other = { items: [{ product: { category: "전자", name: "키보드" } }] };
    const client = kind.operators.hasAny!.client!;
    const ctx = (r: unknown) => ({ row: r, columnId: "items" }) as Parameters<typeof client>[2];
    expect(client(undefined, value, ctx(row))).toBe(true);
    expect(client(undefined, value, ctx(other))).toBe(false);
    expect(kind.operators.hasAny!.serialize!(value)).toEqual(expandRelationTrees(value, trees));
  });
});
