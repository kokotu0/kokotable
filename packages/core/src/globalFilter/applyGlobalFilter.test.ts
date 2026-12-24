import { describe, expect, it } from "vitest";
import { runClientQuery } from "../client/runClientQuery";
import { columns, ids, req, rows } from "../__tests__/queryRows";
import type { TableColumnDefs } from "../types/column";
import { createColumnHelper } from "../columns/helper";
import { buildColumns } from "../columns/ColumnBuilder";
import { applyGlobalFilter, defaultGlobalFilterFields } from "./applyGlobalFilter";

describe("globalFilter", () => {
  it("선언된 컬럼 전체를 fuzzy 로 훑는다", () => {
    const result = runClientQuery(rows, columns, req({ globalFilter: "다라" }));
    expect(ids(result.rows)).toEqual([2]);
  });

  it("공백을 무시한다", () => {
    const result = runClientQuery(rows, columns, req({ globalFilter: "도 담" }));
    expect(ids(result.rows)).toEqual([1, 4]);
  });

  it("대상 필드를 직접 지정할 수 있다", () => {
    const result = applyGlobalFilter(rows, columns, req({ globalFilter: "가나" }), {
      globalFilterFields: ["customer"],
    });
    expect(result).toHaveLength(0);
  });

  it("1:N 경로(items.product.name)는 원소 하나라도 맞으면 — 서버의 EXISTS 와 같음", () => {
    const orders = [
      { idx: 1, items: [{ product: { name: "사과" } }, { product: { name: "배" } }] },
      { idx: 2, items: [{ product: { name: "포도" } }] },
      { idx: 3, items: [] },
      { idx: 4, items: null },
    ];
    const result = applyGlobalFilter(orders, [], req({ globalFilter: "배" }), {
      globalFilterFields: ["items.product.name"],
    });
    expect(result.map((r) => r.idx)).toEqual([1]);
  });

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

  it("볼 열이 하나도 없으면 0건 — 글자 열이 없는 표 · 빈 목록", () => {
    const numbers: TableColumnDefs<{ idx: number }> = [{ id: "idx", accessorKey: "idx", header: "번호", meta: { dataType: "number" } }];
    expect(defaultGlobalFilterFields(numbers)).toEqual([]);
    expect(applyGlobalFilter([{ idx: 1 }], numbers, req({ globalFilter: "zzz" }))).toEqual([]);
    expect(applyGlobalFilter(rows, columns, req({ globalFilter: "가나" }), { globalFilterFields: [] })).toEqual([]);
  });

  it("빈 검색어는 필터를 적용하지 않는다", () => {
    expect(runClientQuery(rows, columns, req({ globalFilter: "   " })).rows).toHaveLength(4);
  });
});

interface Row {
  idx: number;
  name: string | null;
  status: string | null;
  amount: number | null;
  active: boolean;
  ordered_at: string | Date | null;
  items?: Array<{ item_idx: number; quantity: number }>;
}

const helper = createColumnHelper<Row>();

describe("결함 15 — 전역검색 기본 대상", () => {
  const columns: TableColumnDefs<Row> = buildColumns<Row>([
    helper.text({ key: "name", header: "이름" }),
    helper.text({ key: "status", header: "상태", options: [] }),
    helper.number({ key: "amount", header: "금액" }),
    helper.boolean({ key: "active", header: "활성" }),
    helper.date({ key: "ordered_at", header: "주문일" }),
    helper.relation({ key: "items", header: "품목", innerColumns: [] }),
    helper.linear({ key: "linear", header: "구성", config: {} }),
  ]);

  it("텍스트 계열(text/enum)만 남는다", () => {
    expect(defaultGlobalFilterFields(columns)).toEqual(["name", "status"]);
  });

  it("G02/G06/G07 — 숫자·날짜·boolean 값은 검색되지 않는다", () => {
    const rows: Row[] = [
      { idx: 1, name: "가나", status: "완료", amount: 1000, active: true, ordered_at: "2025-01-31" },
      { idx: 2, name: "다라", status: "진행", amount: 5, active: false, ordered_at: "2024-01-01" },
    ];
    expect(runClientQuery(rows, columns, { globalFilter: "1000" }).rows).toHaveLength(0);
    expect(runClientQuery(rows, columns, { globalFilter: "2025-01-31" }).rows).toHaveLength(0);
    expect(runClientQuery(rows, columns, { globalFilter: "true" }).rows).toHaveLength(0);
    expect(runClientQuery(rows, columns, { globalFilter: "완료" }).rows.map((r) => r.idx)).toEqual([1]);
    expect(runClientQuery(rows, columns, { globalFilter: "가나" }).rows.map((r) => r.idx)).toEqual([1]);
  });

  it("globalFilterFields 로 명시하면 그대로 쓴다", () => {
    const rows: Row[] = [
      { idx: 1, name: "가나", status: "완료", amount: 1000, active: true, ordered_at: null },
    ];
    expect(runClientQuery(rows, columns, { globalFilter: "1000" }, { globalFilterFields: ["amount"] }).rows).toHaveLength(1);
  });
});
