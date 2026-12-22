import { it, expect } from "vitest";
import { prepare } from "../demo-site/src/examples/quick/files/join";
import { parseBatch } from "../demo-site/src/examples/quick/files/parseInput";

async function example(ids: string) {
  const sheets = await parseBatch([
    new File(["고객번호,금액\n001,100\n001,500\n002,20\n,10"], "주문.csv"),
    new File(["번호,등급\n" + ids], "고객.csv"),
  ]);
  const [child, parent] = sheets.map(sheet => sheet.id);
  const link = { child, parent, primary: "f0", foreign: "f0", one: false };
  return { sheets, child, parent, link };
}

it("기준 행을 유지하고 빈 키와 미연결을 구별한다", async () => {
  const { sheets, child, parent, link } = await example("001,VIP\n003,일반");
  const { rows, notes, helper } = prepare(sheets, child, [link], [parent + ":f0"]);
  expect(rows.map(row => row.c2)).toEqual(["VIP", "VIP", null, null]);
  expect(notes[0]).toContain("연결 2건 · 빈 키 1건 · 미연결 1건");
  expect(helper).not.toContain("VIP");
  expect(prepare(sheets, parent, [link], []).rows).toHaveLength(2);
  expect(() => prepare(sheets, child, [{ ...link, one: true }], [])).toThrow(/중복 1/);
  sheets[0].rows.splice(1, 1);
  expect(prepare(sheets, parent, [{ ...link, one: true }], []).rows.map(row => row.c3)).toEqual([100, null]);
});

it.each(["001,VIP\n001,일반", "001,VIP\n,일반"])("중복 또는 빈 기본 키로 합계를 바꾸지 않는다", async ids => {
  const { sheets, child, link } = await example(ids);
  expect(() => prepare(sheets, child, [link], [])).toThrow(/기본 키/);
});
