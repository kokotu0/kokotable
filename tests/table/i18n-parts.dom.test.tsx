// EN_LABELS 아래의 피벗 이름 · 순서 · 서버 이름과 수식 오류 문구
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { useKokoTable, usePivot, type PivotSpec } from "kokotable";
import { runClientPivot, serverPivotResultFromLong } from "kokotable/engine";
import { KokoProvider, PivotChart, PivotTable } from "#kit";
import { EN_LABELS } from "kokotable/renderers/core";

const KOREAN = /[가-힣]/;

function koreanLeft(): string[] {
  const found = new Set<string>();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.nodeValue ?? "";
    if (KOREAN.test(text)) found.add(text.trim());
  }
  for (const el of Array.from(document.body.querySelectorAll("*"))) {
    for (const attr of ["placeholder", "aria-label", "title"]) {
      const value = el.getAttribute(attr);
      if (value && KOREAN.test(value)) found.add(`${attr}="${value}"`);
    }
  }
  return [...found];
}

const withEn = (node: ReactNode) => render(<KokoProvider labels={EN_LABELS}>{node}</KokoProvider>);

describe("EN_LABELS — 피벗 이름 · 수식 오류", () => {
  const orders = [
    { id: 1, day: "2026-05-03", amount: 150_000 },
    { id: 2, day: "2026-11-08", amount: 20_000 },
    { id: 3, day: null, amount: 150_000 },
  ];
  const orderColumns = [
    { type: "date", key: "day", header: "Day", group: true },
    { type: "number", key: "amount", header: "Amount", group: true },
  ] as const;

  it("usePivot — 이름 조건은 보이는 영어 이름으로 걸리고, 이름순은 시간 순서다. 차트의 빈 달도 영어다", () => {
    const spec: PivotSpec = {
      axes: [[{ source: "day", transform: "year_month", hierarchy: false }], []],
      values: [{ agg: "sum", source: "amount" }], rowSort: { direction: "asc" },
    };
    const seen: string[][] = [];
    function Analysis({ text }: { text?: string }) {
      const table = useKokoTable({ key: "i18n-pivot", columns: orderColumns, rows: orders } as never);
      const [axis] = spec.axes[0];
      const pivot = usePivot(table, { ...spec, axes: [[{ ...axis!, ...(text && { filter: { text } }) }], []] });
      seen.push(pivot.result?.rows.map((row) => row.label) ?? []);
      return <><PivotTable pivot={pivot} /><PivotChart pivot={pivot} /></>;
    }
    const view = render(<KokoProvider locale="en" defaults={{ locale: "en-US" }}><Analysis /></KokoProvider>);
    // 이름순 — 영어 알파벳이 아니라 한국어 화면과 같은 순서
    expect(seen.at(-1)).toEqual(["(empty)", "May 2026", "Nov 2026"]);
    expect(koreanLeft()).toEqual([]);
    view.unmount();
    for (const text of ["May", "5월"]) {
      withEn(<Analysis text={text} />).unmount();
      expect(seen.at(-1)).toEqual(["May 2026"]);
    }
  });

  it("서버가 정한 이름은 해 아래의 달 단계에서도 남는다 — 행과 열 모두", () => {
    const steps: PivotSpec["axes"][0] = [{ source: "day", transform: "year" }, { source: "day", transform: "year_month" }];
    const response = {
      dimensions: [
        { source: "day_year", label: "Day", values: [{ raw: 2026, label: "2026년" }] },
        { source: "day_year_month", label: "Day", values: [{ raw: 202605, label: "성수기" }, { raw: 202606, label: "2026년 6월" }] },
      ],
      values_meta: [],
      facts: [202605, 202606].map((month) => ({ dim_values: { day_year: 2026, day_year_month: month }, values: { "amount@@SUM": 1 } })),
    };
    const { bucketLabel } = EN_LABELS.ui!;
    const of = (axes: PivotSpec["axes"]) => serverPivotResultFromLong(response, { axes, values: [{ agg: "SUM", source: "amount" }] }, { bucketLabel });
    expect(of([steps, []]).rows[0]!.children!.map((row) => row.label)).toEqual(["성수기", "Jun"]);
    expect(Object.values(of([[], steps]).leafLabels)).toEqual([["2026", "성수기"], ["2026", "Jun"]]);
  });

  it("영어 이름을 엔진에 바로 넘겨도 빈 값은 0 구간과 다른 이름이고, 빈 축은 전체다", () => {
    const spec: PivotSpec = { axes: [[], [{ source: "amount", transform: "range_100k" }]], values: [{ agg: "COUNT", source: "id" }] };
    const result = runClientPivot([{ id: 1, amount: 0 }, { id: 2, amount: null }], spec, EN_LABELS.ui!);
    expect(result.leafLabels).toEqual({ 0: ["0–100,000"], null: ["(empty)"] });
    expect(result.rows[0]!.label).toBe("All");
  });

  it("EN 수식 오류 문구는 코드마다 있고 한국어가 없다", () => {
    const format = EN_LABELS.ui!.virtualColumnExpressionError!;
    const codes = [
      "empty", "unknownChar", "unknownIdentifier", "unknownFunction", "literalOutsideFunction", "invalidPrecision",
      "invalidExtractField", "unknownOperator", "parenExtraClose", "parenExtraOpen", "parenMismatch", "functionArgs",
      "commaMisplaced", "missingOperand", "notSingleResult", "templateNoField", "unknownTemplateField", "dateResult",
    ] as const;
    for (const code of codes) {
      const text = format(code, { char: "&", pos: 2, name: "x", allowed: "a, b", value: "v", op: "+", fn: "EXTRACT", expected: 2 });
      expect(text, code).toBeTruthy();
      expect(KOREAN.test(text), code).toBe(false);
    }
  });
});
