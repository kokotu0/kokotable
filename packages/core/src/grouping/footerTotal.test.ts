import { describe, expect, it } from "vitest";
import type { GroupTreeNode } from "./grouping";
import { footerTotal, pageTotal } from "./footerTotal";
import { formatNumberText } from "../columns/cellDecor";
import { defineColumns } from "../columns/defineColumns";
import { groupRows } from "./groupRows";

type Row = { amount: number | null };
const rowsOf = (values: Array<number | null>) => ({
  getRowModel: () => ({ rows: values.map((amount) => ({ getValue: (id: string) => (id === "amount" ? amount : undefined) })) }),
});
const node = (count: number, aggregates: Record<string, number | null>): GroupTreeNode<Row> => ({
  groupKey: "status", groupValue: "x", count, path: [], depth: 0,
  aggregates: { amount: aggregates },
});

describe("pageTotal / footerTotal", () => {
  it("묶지 않은 쪽은 실린 행을 모은다(빈 값 제외)", () => {
    const ctx = { table: rowsOf([10, null, 30]), page: { groups: null } };
    expect(pageTotal(ctx, "amount", "sum")).toBe(40);
    expect(pageTotal(ctx, "amount", "count")).toBe(2);
    expect(pageTotal(ctx, "amount", "avg")).toBe(20);
    expect(footerTotal("amount")(ctx)).toBe((40).toLocaleString());
  });

  it("묶은 쪽은 맨 위 그룹 노드의 집계를 합친다 — 실린 행(펼친 것만)과 상관없다", () => {
    // 서버 모드처럼 펼친 행이 하나뿐이어도 노드 집계로 낸다
    const ctx = {
      table: rowsOf([5]),
      page: { groups: [node(2, { sum: 100, min: 10, max: 90, count: 2 }), node(3, { sum: 60, min: 5, max: 40, count: 3 })] },
    };
    expect(pageTotal(ctx, "amount", "sum")).toBe(160);
    expect(pageTotal(ctx, "amount", "min")).toBe(5);
    expect(pageTotal(ctx, "amount", "max")).toBe(90);
    expect(pageTotal(ctx, "amount", "count")).toBe(5);
    expect(pageTotal(ctx, "amount", "avg")).toBe(32);
  });

  it("avg · count만 있으면 그룹 행 수가 아니라 빈 값을 뺀 개수로 평균을 가중한다", () => {
    const groups = groupRows([
      { status: "완료", amount: 1500 },
      { status: "대기", amount: 3000 },
      { status: "완료", amount: null },
    ], { grouping: ["status"], aggregation: { amount: ["avg", "count"] } });
    expect(pageTotal({ table: rowsOf([]), page: { groups } }, "amount", "avg")).toBe(2250);
  });

  it("number 가 담지 못하는 값도 그룹 · 바닥 합계와 그 글자까지 적힌 자리를 지킨다", () => {
    const rows = [
      { status: "완료", amount: "9007199254740993" }, { status: "완료", amount: "-9007199254740992" },
      { status: "대기", amount: 9007199254740993n }, { status: "취소", amount: "90071992547409.93" }, { status: "취소", amount: 0.02 },
    ];
    const groups = groupRows(rows, { grouping: ["status"], aggregation: { amount: ["sum", "min", "max"] } });
    expect(Object.fromEntries(groups.map((group) => [group.groupValue, group.aggregates!.amount]))).toEqual({
      완료: { sum: 1, min: -9007199254740992, max: "9007199254740993" },
      대기: { sum: "9007199254740993", min: "9007199254740993", max: "9007199254740993" },
      취소: { sum: 90071992547409.95, min: 0.02, max: "90071992547409.93" },
    });
    const column = { columnDef: defineColumns<{ amount: string }>([{ type: "number", key: "amount", header: "금액", cell: { format: { decimals: 2 } } }])[0]! };
    const table = { getRowModel: () => ({ rows: rows.map((row) => ({ getValue: () => row.amount })) }), getColumn: () => column };
    expect(footerTotal("amount")({ table, page: { groups } })).toBe("9,097,271,247,288,403.95");
    expect(footerTotal("amount")({ table })).toBe("9,097,271,247,288,403.95");
    expect(formatNumberText("9007199254740993", {}, "ko-KR")).toBe("9,007,199,254,740,993");
  });

  it("avg만 있으면 그룹 평균을 그룹 행 수로 가중한다", () => {
    const ctx = { table: rowsOf([]), page: { groups: [node(1, { avg: 10 }), node(3, { avg: 30 })] } };
    expect(pageTotal(ctx, "amount", "avg")).toBe(25);
  });

  it("값이 모두 빈 그룹은 다른 그룹의 합계·최소·최대·평균에 영향을 주지 않는다", () => {
    const groups = groupRows([
      { region: "서울", amount: 1500 },
      { region: "부산", amount: 800 },
      { region: "대구", amount: null },
    ], { grouping: ["region"], aggregation: { amount: ["sum", "min", "max", "avg", "count"] } });
    const ctx = { table: rowsOf([]), page: { groups } };
    expect(pageTotal(ctx, "amount", "sum")).toBe(2300);
    expect(pageTotal(ctx, "amount", "min")).toBe(800);
    expect(pageTotal(ctx, "amount", "max")).toBe(1500);
    expect(pageTotal(ctx, "amount", "avg")).toBe(1150);
    expect(pageTotal(ctx, "amount", "count")).toBe(2);
  });

  it("모든 그룹의 합계가 null이면 쪽 합계도 null이다", () => {
    const ctx = { table: rowsOf([]), page: { groups: [node(1, { sum: null })] } };
    expect(pageTotal(ctx, "amount", "sum")).toBeNull();
  });

  it("바닥 글자는 그 열의 통화 · 단위를 따르고, 개수에는 붙이지 않는다", () => {
    const table = {
      ...rowsOf([1000, 2500, 3]),
      getColumn: (id: string) => (id === "amount" ? { columnDef: { meta: { dataType: "number", format: { currency: "KRW" } } } } : undefined),
    };
    expect(footerTotal("amount")({ table })).toBe("₩3,503");
    expect(footerTotal("amount", "count")({ table })).toBe("3");
    expect(footerTotal("amount", "sum", (value) => `${value}원`)({ table })).toBe("3503원");
    // 표기를 정하지 않은 열의 평균은 그룹 줄처럼 2자리까지
    expect(footerTotal("amount", "avg")({ table: rowsOf([1, 1, 2]) })).toBe("1.33");
  });

  it("노드에 그 집계가 없으면 null(빈 칸)", () => {
    const ctx = { table: rowsOf([1]), page: { groups: [node(1, { sum: 10 }), node(1, { max: 3 })] } };
    expect(pageTotal(ctx, "amount", "sum")).toBeNull();
    expect(footerTotal("amount")(ctx)).toBe("");
  });
});
