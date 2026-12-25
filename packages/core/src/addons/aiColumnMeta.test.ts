import { describe, expect, it } from "vitest";
import { defineColumns } from "../columns/defineColumns";
import { cascade } from "../columns/props";
import type { TableColumnDefs } from "../types/column";
import { extractColumnMeta } from "./aiColumnMeta";

interface Row extends Record<string, unknown> {
  name: string;
  qty: number;
  created_at: string;
  status: string;
  details: unknown[];
  cat_l: number;
  cat_m: number;
  active: boolean;
}

function columns(): TableColumnDefs<Row> {
  return defineColumns<Row>([
    { type: "text", key: "name", header: "품명" },
    { type: "number", key: "qty", header: "수량" },
    { type: "date", key: "created_at", header: "생성일" },
    {
      type: "text", key: "status", header: "상태",
      options: [{ label: "대기", value: "WAIT" }, { label: "완료", value: "DONE" }],
    },
    {
      type: "relation", key: "details", header: "상세",
      fields: [
        { key: "quantity", header: "수량", type: "number" },
        { key: "product_name", header: "상품명", type: "text" },
        { key: "shipped_at", header: "출고일", type: "date" as never },
      ],
    },
    { type: "text", key: "category", header: "분류", options: cascade({ levels: ["cat_l", "cat_m"], items: [] }) },
    { type: "boolean", key: "active", header: "활성" },
    // 값 보관 전용 — AI 컨텍스트에 올라가면 안 된다
    { type: "text", key: "ghost", header: "", hidden: "always", filter: false },
    // 합성 display 컬럼 — 값이 없다
    { id: "koko-select", header: "" },
  ]);
}

describe("extractColumnMeta — koko 컬럼에서 AI 계약 직접 추출", () => {
  const meta = extractColumnMeta(columns());
  const byKey = Object.fromEntries(meta.map((m) => [m.key, m]));

  it("never·display 컬럼은 빠지고 cascade 는 레벨 키로 펼쳐진다", () => {
    expect(meta.map((m) => m.key)).toEqual([
      "name", "qty", "created_at", "status", "details",
      "cat_l", "cat_m", "active",
    ]);
  });

  it("relation 은 inner 를 동봉한다 (string → text, date → date)", () => {
    expect(byKey.details).toEqual({
      key: "details", header: "상세", type: "relation",
      inner: [
        { key: "quantity", header: "수량", type: "number" },
        { key: "product_name", header: "상품명", type: "text" },
        { key: "shipped_at", header: "출고일", type: "date" as never },
      ],
    });
  });

  it("cascade 레벨 — 기본 inArray 는 multiSelect, equals 면 select", () => {
    expect(byKey.cat_l).toEqual({ key: "cat_l", header: "분류:cat_l", type: "multiSelect" });
    expect(byKey.cat_m).toEqual({ key: "cat_m", header: "분류:cat_m", type: "multiSelect" });
    // 1.0 의 cascade 는 단계마다 늘 inArray 라 equals 단계는 손으로 쓴 정의로만 생긴다 — 추출 규칙은 그대로 본다
    const [built] = defineColumns<Row>([
      { type: "text", key: "category", header: "분류", options: cascade({ levels: ["cat_l"], items: [] }) },
    ]);
    const single = extractColumnMeta([{
      ...built!,
      meta: { ...built!.meta, cascadeFilterLevels: [{ key: "cat_l", operator: "equals", operatorOptions: ["inArray", "notInArray"] }] },
    }]);
    expect(single).toEqual([{ key: "cat_l", header: "분류:cat_l", type: "select" }]);
  });
});

// 평탄 순회라 그룹 안 컬럼이 AI 검색 컨텍스트에 안 올라갔다
describe("extractColumnMeta — 다단 헤더", () => {
  it("중첩 columns 안의 컬럼도 돌려준다", () => {
    const columns = defineColumns<{ idx: number; code: string; qty: number; price: number }>([
      { type: "text", key: "code", header: "품목코드" },
      {
        header: "수량·단가",
        columns: [
          { type: "number", key: "qty", header: "수량" },
          { type: "number", key: "price", header: "단가" },
        ],
      },
    ]);
    const meta = extractColumnMeta(columns);
    expect(meta.map((m) => m.key).sort()).toEqual(["code", "price", "qty"]);
    // 그룹 노드 자체는 올라가지 않는다 — id 가 없고 필터 대상도 아니다
    expect(meta.some((m) => m.header === "수량·단가")).toBe(false);
  });
});
