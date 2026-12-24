// 셀 정의(demo-site/docs/cell-definition.md): 칸이 보이는 법은 `cell` 묶음 하나, 그리는 차례는 하나(라벨 → 포맷 → 빈 값 → 렌더러 → 칩·링크).
import { afterEach, describe, expect, it, vi } from "vitest";
import { defineColumns } from "./defineColumns";
import { cellDecorOf, cellPlaceholderOf, cellText, numberFormatOf } from "./cellDecor";
import { editKindOf, editOf, editOptionsOf } from "./editMeta";
import { linkOf } from "./presets/link";
import { extractExportData, formatRowForExport } from "../addons/exportData";
import { matchDate } from "../filters/date";

interface Row {
  id: number;
  name: string;
  phone: string;
  amount: number | null;
  status: string;
  tags: string[];
  paid: boolean;
  due: string;
}

const STATUS = [{ label: "대기", value: "wait" }, { label: "완료", value: "done" }];

/** TanStack 이 셀 함수에 넘기는 컨텍스트의 필요한 만큼 */
function ctx(value: unknown, extra: Record<string, unknown> = {}) {
  return { getValue: () => value, row: { original: {} as Row, index: 0 }, ...extra };
}
const callCell = (column: { cell?: unknown }, value: unknown, extra?: Record<string, unknown>) =>
  (column.cell as (c: unknown) => unknown)(ctx(value, extra));

describe("기본 포맷 — 라벨 → 포맷", () => {
  it("선택지가 있으면 데이터 종류와 상관없이 라벨, 배열 값은 라벨을 쉼표로 잇는다", () => {
    const text = defineColumns<Row>([{ type: "text", key: "status", header: "상태", options: STATUS }])[0]!;
    expect(callCell(text, "done")).toBe("완료");
    expect(callCell(text, "other")).toBe("other");
    const multi = defineColumns<Row>([{ type: "text", key: "tags", header: "태그", options: STATUS }])[0]!;
    expect(callCell(multi, ["wait", "done"])).toBe("대기, 완료");
    const grade = defineColumns<Row>([{ type: "number", key: "amount", header: "등급", options: [{ label: "A", value: 1 }] }])[0]!;
    expect(callCell(grade, 1)).toBe("A");
  });

  it("참거짓 열은 '참'·'거짓', 컨텍스트에 실린 문구 꾸러미가 있으면 그 글", () => {
    const paid = defineColumns<Row>([{ type: "boolean", key: "paid", header: "입금" }])[0]!;
    expect(callCell(paid, true)).toBe("참");
    expect(callCell(paid, false)).toBe("거짓");
    expect(callCell(paid, true, { kokoOptionLabels: { booleanTrue: "Yes", booleanFalse: "No" } })).toBe("Yes");
  });

  it("숫자 열의 소수 자릿수는 기본 포맷이 읽는다 — props 의 cell.format 도 같은 곳으로 간다", () => {
    const viaCell = defineColumns<Row>([{ type: "number", key: "amount", header: "금액", cell: { format: { decimals: 2 } } }])[0]!;
    expect(callCell(viaCell, 1234.5)).toBe("1,234.50");
    const viaProps = defineColumns<Row>([{ type: "number", key: "amount", header: "금액", cell: { format: { decimals: 1, currency: "KRW", unit: "개" } } }])[0]!;
    expect(numberFormatOf(viaProps)).toEqual({ decimals: 1, currency: "KRW", unit: "개" });
    expect(callCell(viaProps, 3)).toBe("₩3.0개");
  });

  it("통화는 로캘의 통화 표기, 단위는 숫자 뒤 — 칸과 내보내기가 같은 글자", () => {
    const won = defineColumns<Row>([{ type: "number", key: "amount", header: "금액", cell: { format: { currency: "KRW" } } }])[0]!;
    const qty = defineColumns<Row>([{ type: "number", key: "amount", header: "수량", cell: { format: { unit: "개" } } }])[0]!;
    const plain = defineColumns<Row>([{ type: "number", key: "amount", header: "금액" }])[0]!;
    expect(callCell(won, 1000)).toBe("₩1,000");
    expect(callCell(qty, 1000)).toBe("1,000개");
    expect(callCell(won, null)).toBe("");
    // ISO 꼴이 아닌 통화 코드는 통화 없이 그린다(칸 하나로 표가 깨지지 않게)
    const bad = defineColumns<Row>([{ type: "number", key: "amount", header: "금액", cell: { format: { currency: "원화" } } }])[0]!;
    expect(callCell(bad, 1000)).toBe("1,000");

    // 표기가 없는 숫자 열은 내보내기에서 날값(아래 '내보내기 · 행 복사' 의 "1234")
    const columns = defineColumns<Row>([
      { type: "number", key: "amount", header: "금액", cell: { format: { currency: "KRW" } } },
      { type: "number", key: "id", header: "수량", cell: { format: { unit: "개" } } },
    ]);
    const data = extractExportData({ columns, rows: [{ id: 3, amount: 1000 } as Row] });
    expect(formatRowForExport(data.rows[0]!, data)).toEqual(["₩1,000", "3개"]);
  });

  it("앱 렌더러의 renderedValue 는 라벨과 포맷을 거친 글자다", () => {
    const render = vi.fn(({ renderedValue }: { renderedValue: unknown }) => `[${String(renderedValue)}]`);
    const status = defineColumns<Row>([{ type: "text", key: "status", header: "상태", options: STATUS, cell: render }])[0]!;
    expect(callCell(status, "wait")).toBe("[대기]");
    const amount = defineColumns<Row>([{ type: "number", key: "amount", header: "금액", cell: { render: ({ renderedValue }) => `${String(renderedValue)}!`, format: { decimals: 0 } } }])[0]!;
    expect(callCell(amount, 1234.4)).toBe("1,234!");
  });

  it("cell 에 함께 적은 칸은 하나도 빠지지 않는다", () => {
    const column = defineColumns<Row>([{ type: "number", key: "amount", header: "금액", cell: { format: { decimals: 0, currency: "KRW" }, chip: true, placeholder: "-", ellipsis: true, tooltip: true } }])[0]!;
    expect(cellDecorOf(column)).toEqual({
      chip: true, placeholder: "-", ellipsis: true, tooltip: true, format: { decimals: 0, currency: "KRW" },
    });
    expect(cellText(column, null)).toBe("");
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

describe("링크와 빈 값", () => {
  it("cell: { link } → linkOf, 빈 값 기본 글자는 '-' (준 것이 이긴다)", () => {
    const to = () => "/x";
    const column = defineColumns<Row>([{ type: "text", key: "name", header: "이름", cell: { link: { to, external: true } } }])[0]!;
    expect(linkOf(column)).toEqual({ to, external: true });
    expect(cellDecorOf(column).placeholder).toBeUndefined();
    expect(cellPlaceholderOf(column)).toBe("-");
    const given = defineColumns<Row>([{ type: "text", key: "name", header: "이름", cell: { link: { to }, placeholder: "없음" } }])[0]!;
    expect(cellPlaceholderOf(given)).toBe("없음");
    expect(cellPlaceholderOf(defineColumns<Row>([{ type: "text", key: "name", header: "이름" }])[0]!)).toBeUndefined();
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

describe("편집 — 끄기, 입력 종류, 고르기 목록", () => {
  it("enabled: false 는 끄기만 한다 — onCommit 은 남고 입력 종류는 없다", () => {
    const onCommit = vi.fn();
    const column = defineColumns<Row>([{ type: "number", key: "amount", header: "금액", edit: { onCommit, enabled: false } }])[0]!;
    expect(editOf(column)).toEqual({ enabled: false, onCommit });
    expect(editKindOf(column)).toBeUndefined();
    expect(editKindOf(defineColumns<Row>([{ type: "number", key: "amount", header: "금액", edit: true }])[0]!)).toBe("number");
  });

  it("입력 종류는 데이터 종류와 선택지에서 — 준 kind 가 이긴다", () => {
    expect(editKindOf(defineColumns<Row>([{ type: "boolean", key: "paid", header: "입금", edit: true }])[0]!)).toBe("boolean");
    expect(editKindOf(defineColumns<Row>([{ type: "date", key: "due", header: "납기", edit: true }])[0]!)).toBe("date");
    expect(editKindOf(defineColumns<Row>([{ type: "date", key: "due", header: "납기", withTime: true, edit: true }])[0]!)).toBe("datetime");
    expect(editKindOf(defineColumns<Row>([{ type: "text", key: "status", header: "상태", options: STATUS, edit: true }])[0]!)).toBe("select");
    expect(editKindOf(defineColumns<Row>([{ type: "text", key: "name", header: "이름", edit: true }])[0]!)).toBe("text");
    expect(editKindOf(defineColumns<Row>([{ type: "text", key: "name", header: "이름", edit: { kind: "number" } }])[0]!)).toBe("number");
  });

  it("고르기 목록은 열의 선택지('전체' 빼고), 함수는 행마다 좁힌다, 배열은 옛 길로 그대로", () => {
    const row = { id: 1, status: "wait" } as Row;
    const plain = defineColumns<Row>([{ type: "text", key: "status", header: "상태", options: STATUS, edit: true }])[0]!;
    expect(editOptionsOf(plain, row)).toEqual(STATUS);
    const narrowed = defineColumns<Row>([{ type: "text", key: "status", header: "상태", options: STATUS, edit: { options: (r: Row, options) => options.filter((o) => o.value !== r.status) } }])[0]!;
    expect(editOptionsOf(narrowed, row)).toEqual([STATUS[1]]);
    const legacy = defineColumns<Row>([{ type: "text", key: "status", header: "상태", edit: { kind: "select", options: [{ label: "x", value: "x" }] } }])[0]!;
    expect(editOptionsOf(legacy, row)).toEqual([{ label: "x", value: "x" }]);
    const bool = defineColumns<Row>([{ type: "boolean", key: "paid", header: "입금", edit: true }])[0]!;
    expect(editOptionsOf(bool, row, { booleanTrue: "Yes" }).map((o) => o.label)).toEqual(["Yes", "거짓"]);
  });

  it("쓰지 않는 선택지(inactive)는 칸 · 필터에 남고, 편집 목록에는 그 칸의 지금 값일 때만 보인다", () => {
    const codes = [{ label: "대기", value: "wait" }, { label: "옛 상태", value: "old", inactive: true }, { label: "완료", value: "done" }];
    const column = defineColumns<Row>([{ type: "text", key: "status", header: "상태", options: codes, edit: true }])[0]!;
    const row = { id: 1, status: "old" } as Row;
    expect(cellText(column, "old")).toBe("옛 상태");
    expect(editOptionsOf(column, row, undefined, "wait").map((o) => o.value)).toEqual(["wait", "done"]);
    expect(editOptionsOf(column, row, undefined, "old").map((o) => o.value)).toEqual(["wait", "old", "done"]);
  });
});

describe("내보내기가 라벨을 쓴다", () => {
  it("선택지 열은 라벨, 참거짓은 '참'·'거짓', 숫자는 날값 그대로", () => {
    const columns = defineColumns<Row>([
      { type: "text", key: "status", header: "상태", options: STATUS },
      { type: "boolean", key: "paid", header: "입금" },
      { type: "number", key: "amount", header: "금액", cell: { format: { decimals: 2 } } },
      { type: "text", key: "tags", header: "태그", options: STATUS },
    ]);
    const row = { status: "done", paid: true, amount: 1234, tags: ["wait", "done"] } as Row;
    const data = extractExportData({ columns, rows: [row] });
    expect(formatRowForExport(row, data)).toEqual(["완료", "참", "1234", "대기, 완료"]);
  });
});
