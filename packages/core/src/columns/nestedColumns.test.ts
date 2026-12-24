/**
 * 다단 머리글(`columns` 안에 묶은 열)의 안쪽 열을 읽는 곳이 모두 열 목록을 펴서 읽는가.
 * 맨 위만 돌면 안쪽 열이 타입 오류 없이 조용히 빠져, 숫자 범위 필터가 글자 비교로 떨어지는 등
 * 0건이나 틀린 결과가 난다.
 */
import { describe, expect, it } from "vitest";
import type { TableColumnDefs } from "../types/column";
import { runClientQuery } from "../client/runClientQuery";
import { deriveAggregation } from "../grouping/aggregate";
import { filterKindMap } from "../filters/codec";
import { numberKind } from "../filters/kinds/number";
import { createLabelResolver } from "./labels";
import { expandSorting } from "../sorting/expandSorting";
import { extractExportData } from "../addons/exportData";
import { describeColumns } from "../addons/describeColumns";

interface Row {
  idx: number;
  customer: string;
  amount: number;
  ordered_at: string;
  status: string;
}

const columns = [
  { id: "customer", accessorKey: "customer", header: "거래처", meta: { dataType: "text" } },
  {
    id: "money", header: "금액 묶음",
    columns: [
      { id: "amount", accessorKey: "amount", header: "금액", meta: { dataType: "number", enableAgg: true, aggregations: ["sum"] } },
      { id: "ordered_at", accessorKey: "ordered_at", header: "주문일", meta: { dataType: "date", sortExpandsTo: ["ordered_at", "idx"] } },
      {
        header: "안쪽 묶음",
        columns: [
          { id: "status", accessorKey: "status", header: "상태", meta: { dataType: "enum", selectOptions: [{ value: "3", label: "완료" }] } },
        ],
      },
    ],
  },
] as unknown as TableColumnDefs<Row>;

const rows: Row[] = [
  { idx: 1, customer: "가나", amount: 9, ordered_at: "2025-01-05", status: "3" },
  { idx: 2, customer: "다라", amount: 100, ordered_at: "2025-02-05", status: "1" },
  { idx: 3, customer: "마바", amount: 1000, ordered_at: "2025-03-05", status: "3" },
];

describe("다단 머리글 안쪽 열", () => {
  it("안쪽 숫자 열의 범위 필터가 수로 비교한다(글자 비교면 '9' > '100')", () => {
    const result = runClientQuery(rows, columns, {
      columnFilters: [{ id: "amount", value: [10, 1000] }],
      columnFilterFns: { amount: "betweenInclusive" },
    });
    expect(result.rows.map((r) => r.idx)).toEqual([2, 3]);
  });

  it("안쪽 날짜 열의 범위 필터가 맞는 행을 낸다", () => {
    const result = runClientQuery(rows, columns, {
      columnFilters: [{ id: "ordered_at", value: ["2025-02-01", "2025-03-31"] }],
      columnFilterFns: { ordered_at: "betweenInclusive" },
    });
    expect(result.rows.map((r) => r.idx)).toEqual([2, 3]);
  });

  it("전역 검색이 안쪽 글자 열을 본다", () => {
    const nested = [{ header: "거래처 묶음", columns: [columns[0]] }, columns[1]] as unknown as TableColumnDefs<Row>;
    expect(runClientQuery(rows, nested, { globalFilter: "다라" }).rows.map((r) => r.idx)).toEqual([2]);
  });

  it("안쪽 숫자 열의 집계 선언이 읽힌다", () => {
    expect(deriveAggregation(columns)).toEqual({ amount: ["sum"] });
  });

  it("안쪽 열의 필터 kind 가 지도에 든다", () => {
    const withKind = [
      { header: "묶음", columns: [{ id: "amount", accessorKey: "amount", header: "금액", filter: { kind: numberKind } }] },
    ] as unknown as TableColumnDefs<Row>;
    expect(filterKindMap(withKind).get("amount")).toBe(numberKind);
  });

  it("두 겹 안쪽 열의 라벨이 해석된다", () => {
    expect(createLabelResolver(columns)("status", 3)).toBe("완료");
  });

  it("안쪽 열의 정렬 펼치기가 걸린다", () => {
    expect(expandSorting([{ id: "ordered_at", desc: true }], columns)).toEqual([
      { id: "ordered_at", desc: true },
      { id: "idx", desc: true },
    ]);
  });

  it("내보내기에 안쪽 열이 모두 들어가고 묶음 머리는 빠진다", () => {
    const extracted = extractExportData({ columns, rows });
    expect(extracted.columnKeys).toEqual(["customer", "amount", "ordered_at", "status"]);
  });

  it("열 요약이 안쪽 열을 담는다", () => {
    expect(describeColumns(columns).map((c) => c.id)).toEqual(["customer", "amount", "ordered_at", "status"]);
  });
});

describe("tableOptions — 다단 머리글 안쪽 열의 id 겹침", () => {
  it("바깥과 안쪽에 같은 id 가 있으면 오류", async () => {
    const { tableOptions } = await import("../definition/types");
    const dup = [
      { id: "amount", accessorKey: "amount", header: "금액" },
      { header: "묶음", columns: [{ id: "amount", accessorKey: "amount", header: "금액 2" }] },
    ] as unknown as TableColumnDefs<Row>;
    expect(() => tableOptions<Row>({ key: "nested-dup", columns: dup })).toThrow(/중복/);
  });
});
