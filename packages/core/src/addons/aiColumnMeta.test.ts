import { describe, expect, it } from "vitest";
import { buildColumns } from "../columns/ColumnBuilder";
import { cascade } from "../columns/props";
import { createColumnHelper } from "../columns/helper";
import type { TableColumnDefs } from "../types/column";
import { extractColumnMeta } from "./aiColumnMeta";

interface Row extends Record<string, unknown> {
  name: string;
  qty: number;
  created_at: string;
  status: string;
  // 선택지 값 타입이 칸 값 타입을 따르므로(OptionValue) 다중 선택 열도 칸은 글자 하나로 둔다
  tags: string;
  channel_type: number;
  details: unknown[];
  cat_l: number;
  cat_m: number;
  active: boolean;
}

function columns(): TableColumnDefs<Row> {
  const h = createColumnHelper<Row>();
  return buildColumns([
    h.text({ key: "name", header: "품명" }),
    h.number({ key: "qty", header: "수량" }),
    h.date({ key: "created_at", header: "생성일" }),
    h.text({
      key: "status", header: "상태",
      options: [{ label: "대기", value: "WAIT" }, { label: "완료", value: "DONE" }],
    }),
    h.text({
      key: "tags", header: "태그",
      options: [{ label: "A", value: "a" }, { label: "B", value: "b" }],
      filter: { variant: "multiSelect" },
    }),
    h.text({
      key: "channel_type", header: "채널유형", filter: { variant: "multiSelect" },
      options: [{ value: 10, label: "온라인" }, { value: 11, label: "오프라인" }],
    }),
    h.relation({
      key: "details", header: "상세",
      innerColumns: [
        { key: "quantity", label: "수량", type: "number" },
        { key: "product_name", label: "상품명", type: "string" },
        { key: "shipped_at", label: "출고일", type: "date" },
      ],
    }),
    h.text({ key: "category", header: "분류", options: cascade({ levels: ["cat_l", "cat_m"], items: [] }) }),
    h.boolean({ key: "active", header: "활성" }),
    // 값 보관 전용 — AI 컨텍스트에 올라가면 안 된다
    h.text({ key: "ghost", header: "", visibility: { column: "never" } }),
    // 합성 display 컬럼 — 값이 없다
    { id: "koko-select", header: "" },
  ]);
}


describe("extractColumnMeta — koko 컬럼에서 AI 계약 직접 추출", () => {
  const meta = extractColumnMeta(columns());
  const byKey = Object.fromEntries(meta.map((m) => [m.key, m]));

  it("never·display 컬럼은 빠지고 cascade 는 레벨 키로 펼쳐진다", () => {
    expect(meta.map((m) => m.key)).toEqual([
      "name", "qty", "created_at", "status", "tags", "channel_type", "details",
      "cat_l", "cat_m", "active",
    ]);
  });

  it("text/number/date", () => {
    expect(byKey.name).toEqual({ key: "name", header: "품명", type: "text", options: undefined });
    expect(byKey.qty).toEqual({ key: "qty", header: "수량", type: "number", options: undefined });
    expect(byKey.created_at).toEqual({ key: "created_at", header: "생성일", type: "date", options: undefined });
  });

  it("enum 단일은 select, 다중은 multiSelect — 옵션에 전체 센티널을 기존과 같게 포함한다", () => {
    expect(byKey.status).toEqual({
      key: "status", header: "상태", type: "select",
      options: [
        { value: "_ALL_SELECTED", label: "전체" },
        { value: "WAIT", label: "대기" },
        { value: "DONE", label: "완료" },
      ],
    });
    expect(byKey.tags?.type).toBe("multiSelect");
    expect(byKey.tags?.options?.map((o) => o.value)).toEqual(["_ALL_SELECTED", "a", "b"]);
  });

  it("stripSentinels 옵션이면 센티널을 뺀다", () => {
    const stripped = extractColumnMeta(columns(), { stripSentinels: true });
    expect(stripped.find((m) => m.key === "status")?.options?.map((o) => o.value)).toEqual(["WAIT", "DONE"]);
  });

  it("숫자 선택지는 multiSelect 에서 문자열로 읽힌다", () => {
    expect(byKey.channel_type?.type).toBe("multiSelect");
    expect(byKey.channel_type?.options).toEqual([
      { value: "_ALL_SELECTED", label: "전체" },
      { value: "10", label: "온라인" },
      { value: "11", label: "오프라인" },
    ]);
  });

  it("relation 은 inner 를 동봉한다 (string → text, date → date)", () => {
    expect(byKey.details).toEqual({
      key: "details", header: "상세", type: "relation",
      inner: [
        { key: "quantity", header: "수량", type: "number" },
        { key: "product_name", header: "상품명", type: "text" },
        { key: "shipped_at", header: "출고일", type: "date" },
      ],
    });
  });

  it("cascade 레벨 — 기본 inArray 는 multiSelect, equals 면 select", () => {
    expect(byKey.cat_l).toEqual({ key: "cat_l", header: "분류:cat_l", type: "multiSelect" });
    expect(byKey.cat_m).toEqual({ key: "cat_m", header: "분류:cat_m", type: "multiSelect" });
    // 1.0 의 cascade 는 단계마다 늘 inArray 라 equals 단계는 손으로 쓴 정의로만 생긴다 — 추출 규칙은 그대로 본다
    const h = createColumnHelper<Row>();
    const [built] = buildColumns([
      h.text({ key: "category", header: "분류", options: cascade({ levels: ["cat_l"], items: [] }) }),
    ]);
    const single = extractColumnMeta([{
      ...built!,
      meta: { ...built!.meta, cascadeFilterLevels: [{ key: "cat_l", operator: "equals", operatorOptions: ["inArray", "notInArray"] }] },
    }]);
    expect(single).toEqual([{ key: "cat_l", header: "분류:cat_l", type: "select" }]);
  });

  it("boolean 컬럼은 boolean", () => {
    expect(byKey.active).toEqual({ key: "active", header: "활성", type: "boolean", options: undefined });
  });

  it("select 인데 true/false 두 옵션이면 boolean 으로 본다 (기존 fromVariant 규칙)", () => {
    const h = createColumnHelper<Row>();
    const cols = buildColumns([
      h.text({
        key: "active", header: "활성",
        options: [{ label: "예", value: true }, { label: "아니오", value: false }],
      }),
    ]);
    expect(extractColumnMeta(cols)[0]?.type).toBe("boolean");
  });

  it("원본 컬럼을 변형하지 않는다", () => {
    const cols = columns();
    const before = JSON.stringify(cols.map((c) => ({ id: c.id, meta: c.meta, filter: c.filter })));
    extractColumnMeta(cols);
    expect(JSON.stringify(cols.map((c) => ({ id: c.id, meta: c.meta, filter: c.filter })))).toBe(before);
    expect(cols.every((c) => !("accessorKey" in c))).toBe(true);
  });
});

// 평탄 순회라 그룹 안 컬럼이 AI 검색 컨텍스트에 안 올라갔다
describe("extractColumnMeta — 다단 헤더", () => {
  const h = createColumnHelper<{ idx: number; code: string; qty: number; price: number }>();

  it("중첩 columns 안의 컬럼도 돌려준다", () => {
    const columns = buildColumns([
      h.text({ key: "code", header: "품목코드" }),
      {
        header: "수량·단가",
        columns: [
          h.number({ key: "qty", header: "수량" }),
          h.number({ key: "price", header: "단가" }),
        ],
      },
    ]);
    const meta = extractColumnMeta(columns);
    expect(meta.map((m) => m.key).sort()).toEqual(["code", "price", "qty"]);
    // 그룹 노드 자체는 올라가지 않는다 — id 가 없고 필터 대상도 아니다
    expect(meta.some((m) => m.header === "수량·단가")).toBe(false);
  });
});
