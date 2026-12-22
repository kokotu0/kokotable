// 조건 칸 이름 옆 글자 — 연산자를 고를 수 있을 때만 지금 연산자를 적는다
import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "#kit";

interface Row { idx: number; name: string; status: string }
const columns = defineColumns<Row>([
  { type: "text", key: "name", header: "품명" },
  { type: "text", key: "status", header: "상태", options: ["대기", "완료"], filter: { variant: "multiSelect", operators: ["inArray"] } },
]);
const rows: Row[] = [{ idx: 1, name: "사과", status: "대기" }];

function Screen() {
  const table = useKokoTable<Row>({ rows, columns });
  return <KokoTable table={table} />;
}

describe("조건 칸 이름 옆 글자", () => {
  it("연산자를 고를 수 있는 글자 칸은 지금 연산자를, 연산자가 하나뿐인 칸은 이름만", () => {
    const { container } = render(<Screen />);
    const caption = (id: string) => container.querySelector(`[data-filter-field="${id}"] [data-koko-filter-caption]`);
    expect(container.querySelector('[data-filter-field="status"]')).not.toBeNull();
    expect(caption("name")?.textContent).toBe("포함(공백무시)");
    expect(caption("status")).toBeNull();
  });
});
