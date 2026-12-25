// 셀 정의(demo-site/docs/cell-definition.md): 칸이 보이는 법은 `cell` 묶음 하나, 그리는 차례는 하나(라벨 → 포맷 → 빈 값 → 렌더러 → 칩·링크).
import { afterEach, describe, expect, it } from "vitest";
import { defineColumns } from "./defineColumns";
import { cellText } from "./cellDecor";
import { editOptionsOf } from "./editMeta";
import { extractExportData, formatRowForExport } from "../addons/exportData";
import { matchDate } from "../filters/date";

interface Row {
  id: number;
  name: string;
  phone: string;
  amount: number | null;
  status: string;
  due: string;
}

/** TanStack 이 셀 함수에 넘기는 컨텍스트의 필요한 만큼 */
const callCell = (column: { cell?: unknown }, value: unknown) =>
  (column.cell as (c: unknown) => unknown)({ getValue: () => value, row: { original: {} as Row, index: 0 } });

describe("기본 포맷", () => {
  it("통화는 로캘의 통화 표기, 단위는 숫자 뒤 — 칸과 내보내기가 같은 글자", () => {
    const won = defineColumns<Row>([{ type: "number", key: "amount", header: "금액", cell: { format: { currency: "KRW" } } }])[0]!;
    const qty = defineColumns<Row>([{ type: "number", key: "amount", header: "수량", cell: { format: { unit: "개" } } }])[0]!;
    expect(callCell(won, 1000)).toBe("₩1,000");
    expect(callCell(qty, 1000)).toBe("1,000개");
    expect(callCell(won, null)).toBe("");
    // ISO 꼴이 아닌 통화 코드는 통화 없이 그린다(칸 하나로 표가 깨지지 않게)
    const bad = defineColumns<Row>([{ type: "number", key: "amount", header: "금액", cell: { format: { currency: "원화" } } }])[0]!;
    expect(callCell(bad, 1000)).toBe("1,000");

    const columns = defineColumns<Row>([
      { type: "number", key: "amount", header: "금액", cell: { format: { currency: "KRW" } } },
      { type: "number", key: "id", header: "수량", cell: { format: { unit: "개" } } },
    ]);
    const data = extractExportData({ columns, rows: [{ id: 3, amount: 1000 } as Row] });
    expect(formatRowForExport(data.rows[0]!, data)).toEqual(["₩1,000", "3개"]);
  });
});

describe("칸의 글은 필터가 읽는 값과 같다", () => {
  const original = process.env.TZ;
  afterEach(() => { process.env.TZ = original; });

  it("날짜 칸에 보이는 날로 거르면 그 행이 나온다 — 서쪽 시간대에서도", () => {
    process.env.TZ = "America/New_York";
    expect(new Date(2026, 0, 1).getTimezoneOffset()).toBeGreaterThan(0); // 정말 서쪽 시간대에서 돈다
    const due = defineColumns<Row>([{ type: "date", key: "due", header: "납기" }])[0]!;
    // 날짜만 적힌 글자 · 시각 글자 · 시간대가 붙은 글자 · epoch ms · Date
    for (const value of ["2026-01-01", "2026-01-01T23:59:59", "2026-01-01T12:00:00Z", Date.UTC(2026, 0, 1, 12), new Date(2026, 0, 1)]) {
      expect(cellText(due, value)).toBe("2026-01-01");
      expect(matchDate(value, "2026-01-01", "equals")).toBe(true);
    }
    expect(cellText(defineColumns<Row>([{ type: "date", key: "due", header: "납기", withTime: true }])[0]!, "2026-01-01")).toBe("2026-01-01 00:00");
    // 그 지역이 건너뛴 날과 네 자리를 채운 해도 적힌 그대로다
    process.env.TZ = "Pacific/Apia";
    for (const value of ["2011-12-30", "0001-01-01"]) expect(cellText(due, value)).toBe(value);
    // 달력에 없는 날은 다른 날로 바꾸지 않고 적힌 그대로
    expect(cellText(due, "0000-00-00")).toBe("0000-00-00");
  });

  it("숫자 칸의 빈 글자는 0 이 아니라 빈 칸이다 — 통화를 적은 열과 그 내보내기도", () => {
    const [plain, won] = defineColumns<Row>([
      { type: "number", key: "amount", header: "금액" },
      { type: "number", key: "amount", header: "금액", cell: { format: { currency: "KRW" } } },
    ]);
    for (const value of ["", " "]) {
      expect(cellText(plain, value)).toBe("");
      expect(cellText(won, value)).toBe("");
    }
    const data = extractExportData({ columns: [won!], rows: [{ amount: "" } as unknown as Row] });
    expect(formatRowForExport(data.rows[0]!, data)).toEqual([""]);
    expect([cellText(plain, 0), cellText(plain, "0"), cellText(won, 0)]).toEqual(["0", "0", "₩0"]);
  });
});

describe("그리기만 하는 열 — display", () => {
  it("값을 읽지 않고, 필터·정렬·묶기·집계가 꺼지고, 내보내기에서 빠진다", () => {
    const contact = defineColumns<Row>([{ type: "display", id: "contact", header: "연락처", cell: ({ row }) => `${row.name} ${row.phone}` }])[0]!;
    expect((contact as { accessorFn?: unknown }).accessorFn).toBeUndefined();
    expect(contact.enableSorting).toBe(false);
    expect(contact.enableGrouping).toBe(false);
    expect(contact.filter?.hidden).toBe(true);
    expect(contact.meta?.enableAgg).toBe(false);
    const row = { id: 1, name: "김", phone: "010" } as Row;
    expect((contact.cell as (c: unknown) => unknown)({ getValue: () => undefined, row: { original: row, index: 0 } })).toBe("김 010");

    const columns = defineColumns<Row>([{ type: "text", key: "name", header: "이름" }, { type: "display", id: "contact", header: "연락처", cell: () => "x" }]);
    expect(extractExportData({ columns, rows: [row] }).columnKeys).toEqual(["name"]);
  });
});

describe("편집 — 고르기 목록", () => {
  it("쓰지 않는 선택지(inactive)는 칸 · 필터에 남고, 편집 목록에는 그 칸의 지금 값일 때만 보인다", () => {
    const codes = [{ label: "대기", value: "wait" }, { label: "옛 상태", value: "old", inactive: true }, { label: "완료", value: "done" }];
    const column = defineColumns<Row>([{ type: "text", key: "status", header: "상태", options: codes, edit: true }])[0]!;
    const row = { id: 1, status: "old" } as Row;
    expect(cellText(column, "old")).toBe("옛 상태");
    expect(editOptionsOf(column, row, undefined, "wait").map((o) => o.value)).toEqual(["wait", "done"]);
    expect(editOptionsOf(column, row, undefined, "old").map((o) => o.value)).toEqual(["wait", "old", "done"]);
  });
});
