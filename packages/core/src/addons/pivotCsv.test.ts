import { expect, it } from "vitest";
import { runClientPivot } from "../pivot/runClientPivot";
import { pivotToCsv } from "./pivotCsv";

const result = runClientPivot([
  { region: "=이름", city: '가,"동"', year: 1, month: "봄", amount: 2 },
  { region: "=이름", city: "나", year: 1, month: "봄", amount: 6 },
], {
  axes: [[{ source: "region" }, { source: "city" }], [{ source: "year" }, { source: "month" }]],
  values: [{ source: "amount", agg: "sum", showAs: "column" }, { source: "amount", agg: "count" }],
});

it("여러 단계 머리 · 값 보기 · 반복 라벨을 수식과 따옴표에 안전하게 내보낸다", () => {
  expect(pivotToCsv(result, {
    layout: "tabular", rowLabels: ["지역", "시"], valueLabels: { amount_SUM: "=비율", amount_COUNT: "수" },
    subtotalPosition: "off", showRowTotal: false, showColumnTotal: false,
  })).toBe("\uFEFF" + [
    '"지역","시","1","1"',
    '"","","봄","봄"',
    `"","","'=비율","수"`,
    `"'=이름","가,""동""","0.25","1"`,
    `"'=이름","나","0.75","1"`,
  ].join("\r\n"));
});

it("접힌 행과 선택한 값만 표시하고 빈 축 합계를 중복하지 않는다", () => {
  const csv = pivotToCsv(result, { collapsed: new Set(["=이름"]), valueKeys: ["amount_COUNT"] });
  expect(csv.split("\r\n").slice(2)).toEqual([`"'=이름","2","2"`, '"합계","2","2"']);
  const all = runClientPivot([{ n: -2 }], { axes: [[], []], values: [{ source: "n", agg: "sum" }] });
  expect(pivotToCsv(all)).toBe('\uFEFF"","전체"\r\n"전체","-2"');
});
