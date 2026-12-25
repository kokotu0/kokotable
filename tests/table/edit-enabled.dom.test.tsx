// 표 옵션 edit.enabled(row) — 잠긴 행은 칸 편집 · 늘 입력 · 행 편집 어디로도 들어가지 않는다
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { defineColumns, type KokoTableOptions } from "kokotable";
import { TableContent, useKokoTable } from "#kit";

interface Row { idx: number; name: string; status: string }
const rows: Row[] = [
  { idx: 1, name: "사과", status: "대기" },
  { idx: 2, name: "배", status: "완료" },
  { idx: 3, name: "감", status: "대기" },
];
const columns = defineColumns<Row>([
  { type: "number", key: "idx", header: "번호" },
  { type: "text", key: "name", header: "품명", edit: true },
  { type: "text", key: "status", header: "상태" },
]);

function Table({ edit }: { edit: KokoTableOptions<Row>["edit"] }) {
  const table = useKokoTable<Row>({ rows, columns, edit } as KokoTableOptions<Row>);
  return <TableContent table={table} />;
}

const unlocked = (row: Row) => row.status !== "완료";

describe("edit.enabled(row)", () => {
  it("늘 입력(activate: always)이어도 잠긴 행은 보기 칸이다", () => {
    render(<Table edit={{ activate: "always", enabled: unlocked }} />);
    const inputs = screen.getAllByRole("textbox") as HTMLInputElement[];
    expect(inputs.map((i) => i.value)).toEqual(["사과", "감"]);
    expect(screen.getByText("배").tagName).not.toBe("INPUT");
  });

  it("두 번 눌러도 잠긴 행의 칸은 입력이 되지 않고, 열린 행은 된다", () => {
    render(<Table edit={{ enabled: unlocked }} />);
    fireEvent.doubleClick(screen.getByText("배"));
    expect(screen.queryByRole("textbox")).toBeNull();
    fireEvent.doubleClick(screen.getByText("사과"));
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("사과");
  });

  it("행 편집(mode: row)은 잠긴 행에 들어가지 않는다", () => {
    render(<Table edit={{ mode: "row", enabled: unlocked }} />);
    fireEvent.doubleClick(screen.getByText("완료"));
    expect(screen.queryByRole("textbox")).toBeNull();
    fireEvent.doubleClick(screen.getAllByText("대기")[0]!);
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("사과");
  });
});
