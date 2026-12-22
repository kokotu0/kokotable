import { describe, expect, it } from "vitest";
import { createColumnHelper } from "../columns/helper";
import { buildColumns } from "../columns/ColumnBuilder";
import { describeColumns } from "./describeColumns";

interface Row { idx: number; name: string; amount: number; status: string | null; items: unknown[] }

const h = createColumnHelper<Row>();
const columns = buildColumns<Row>([
  h.text({ key: "name", header: "이름" }),
  h.number({ key: "amount", header: "금액" }),
  h.text({ key: "status", header: "상태", options: [{ label: "완료", value: "완료" }] }),
  h.relation({ key: "items", header: "품목", innerColumns: [{ key: "name", label: "품명", type: "text" }] }),
  h.number({ key: "idx", header: "IDX" }).setVisibility({ column: "never" }),
]);

describe("describeColumns — 열 요약", () => {
  const described = describeColumns(columns);
  const byId = Object.fromEntries(described.map((d) => [d.id, d]));

  it("선언 컬럼 전부를 id·variant·operators·defaultOperator 와 함께 낸다", () => {
    expect(described.map((d) => d.id)).toEqual(["name", "amount", "status", "items", "idx"]);
    expect(byId.name).toMatchObject({ header: "이름", variant: "text", defaultOperator: "fuzzy" });
    expect(byId.amount).toMatchObject({ dataType: "number", defaultOperator: "betweenInclusive" });
    expect(byId.amount.operators).toContain("betweenInclusive");
  });

  it("enum 은 selectOptions(센티널 포함) 를, 관계는 relationColumns 를 싣는다", () => {
    expect(byId.status.variant).toBe("select");
    expect(byId.status.selectOptions?.map((o) => o.value)).toEqual(["_ALL_SELECTED", "완료"]);
    expect(byId.items).toMatchObject({ variant: "relation", defaultOperator: "hasAny" });
    expect(byId.items.relationColumns).toEqual([{ key: "name", label: "품명", type: "text" }]);
  });

  it("never 컬럼은 포함되되 visibility 로 표시된다", () => {
    expect(byId.idx).toMatchObject({ visibility: "never", filterHidden: true });
    expect(byId.name).toMatchObject({ visibility: "visible", filterHidden: false });
  });
});
