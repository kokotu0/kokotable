import { describe, expect, it } from "vitest";
import { utils, write } from "@e965/xlsx";
import { zipSync } from "fflate";
import { parseBatch } from "../demo-site/src/examples/quick/files/parseInput";
import { convert, readFiles } from "../demo-site/src/examples/quick/files/parse";

const csv = (s: string) => new File([s], "주문.csv");

describe("내 파일 읽기", () => {
  it("따옴표 안의 쉼표·줄바꿈, 한글 인코딩, 누락된 값과 자료형을 보존한다", async () => {
    const [orders, members, legacy] = await parseBatch([
      csv('id,금액,상태,날짜,비고\r\n001,50,완료,2026-12-12,"A,\r\nB"\r\n002,,진행,2026-12-13,=1+1'),
      new File(['[{"customerId":123,"paid":true,"__proto__":"a"},{"paid":null,"new":2}]'], "customers.json"),
      new File([Uint8Array.of(0xc7, 0xd1, 0xb1, 0xdb, 10, 49)], "한글.csv"),
    ]);
    expect(orders.fields.map(f => f.type)).toEqual(["text", "number", "text", "date", "text"]);
    expect(orders.fields[1].format).toBe("currency");
    expect(orders.fields[2].format).toBe("badge");
    expect(convert(orders).rows).toEqual([
      { f0: "001", f1: 50, f2: "완료", f3: "2026-12-12", f4: "A,\r\nB" },
      { f0: "002", f1: null, f2: "진행", f3: "2026-12-13", f4: "=1+1" },
    ]);
    expect(convert(members).rows).toEqual([{ f0: "123", f1: true, f2: "a", f3: null }, { f0: null, f1: null, f2: null, f3: 2 }]);
    expect(legacy.fields[0].header).toBe("한글");
    expect(orders.rows[0].f1).toBe("50");
    orders.fields[2].type = "number";
    expect(() => convert(orders)).toThrow(/상태/);
  });

  it.each(["xls", "xlsx"] as const)("여러 시트와 날짜·표시용 0을 읽고 수식을 계산하지 않는다 (%s)", async bookType => {
    const book = utils.book_new();
    const data = utils.aoa_to_sheet([["번호", "날짜", "합계"], [1, new Date(2026, 11, 15), 10]], { cellDates: true });
    data.A2.z = "0000";
    data.C2.f = "1+2";
    utils.book_append_sheet(book, data, "주문");
    utils.book_append_sheet(book, utils.aoa_to_sheet([["번호"], ["0001"]]), "고객");
    const file = new File([write(book, { type: "array", bookType })], "연습." + bookType);
    const sheets = await parseBatch([file]);
    expect(sheets).toHaveLength(2);
    expect(convert(sheets[0]).rows[0]).toEqual({ f0: "0001", f1: "2026-12-15", f2: 10 });
  });

  it("총 행 수와 표본 크기를 구별한다", async () => {
    const [sheet] = await parseBatch([csv("날짜\n" + "2025-02-29\n".repeat(3010))]);
    expect(sheet.total).toBe(3010);
    expect(sheet.rows).toHaveLength(3000);
    expect(sheet.fields[0].type).toBe("text");
  });

  it("잘못된 파일과 제한 초과를 거절한다", async () => {
    await expect(readFiles(Array(9).fill(csv("x")))).rejects.toThrow(/8/);
    const many = zipSync(Object.fromEntries(Array.from({ length: 513 }, (_, i) => [i, new Uint8Array()])));
    for (const file of [
      csv(""), csv("x,x\n1,2"), csv('x,y\n1,"'), csv("x\n1,2"), csv("x\n" + "y".repeat(8193)),
      new File(["[{}]"], "empty.json"), new File(['[{"foo":{}}]'], "nested.json"),
      new File(["[{secret"], "bad.json"), new File([many.slice().buffer], "many.xlsx"),
    ]) await expect(parseBatch([file])).rejects.toThrow(/^(?!.*secret)/);
  });
});
