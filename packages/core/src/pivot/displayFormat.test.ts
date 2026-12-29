import { describe, expect, it, vi } from "vitest";
import type { PivotDisplay, PivotDisplayOption, PivotSpec, PivotValueFormat } from "kokotable";
import { displayPivot, runClientPivot, serverPivotResultFromLong } from "kokotable/engine";
import type { ColumnTransform } from "./transforms";

const sales = [{ product: 1, category: "A", at: "2026-05-03", amount: 12_500 }];
const values: PivotSpec["values"] = [{ source: "amount", agg: "sum" }];
const product: PivotDisplayOption = { id: "both", label: "코드와 이름", template: "[{code}] {name}" };
const category: PivotDisplay = {
  options: [{ id: "path", label: "분류 경로", template: "{path} / {code} {name}" }], default: "path",
};
const spec: PivotSpec = {
  axes: [[{ source: "product", display: { id: "both" } }], [{ source: "category" }]], values,
};
const custom = (template: string) => ({ id: "custom", template });
const dateFields = [{ id: "at", display: { options: [], customizable: true } }];

describe("피벗 축 표시", () => {
  it("같은 이름이어도 묶음과 순서를 지키고 원본 셀과 합계를 공유한다", () => {
    const raw = runClientPivot([...sales, { ...sales[0]!, product: 2, amount: 8 }], spec);
    const attributes = vi.fn((value: unknown) => ({ code: `P${value}`, name: "사과" }));
    const fields = [
      { id: "product", display: { options: [product], attributes, customizable: true } },
      { id: "category", display: { ...category, attributes: () => ({ code: "F", name: "과일", path: "식품" }) } },
    ];
    const shown = displayPivot(raw, spec, fields);
    expect(shown.rows.map(row => row.label)).toEqual(["[P1] 사과", "[P2] 사과"]);
    expect(attributes).toHaveBeenCalledTimes(2);
    expect(shown.columns[0]?.label).toBe("식품 / F 과일");
    expect(shown.leafLabels.A).toEqual(["식품 / F 과일"]);
    expect(raw.rows.map(row => row.label)).toEqual(["1", "2"]);
    expect(raw.leafLabels.A).toEqual(["A"]);
    expect(shown.leafKeys).toBe(raw.leafKeys);
    expect(shown.grandTotal).toBe(raw.grandTotal);
    expect(shown.colTotals).toBe(raw.colTotals);
    shown.rows.forEach((row, i) => {
      expect(row.key).toBe(raw.rows[i]!.key);
      expect(row.value).toBe(raw.rows[i]!.value);
      expect(row.cells).toBe(raw.rows[i]!.cells);
      expect(row.total).toBe(raw.rows[i]!.total);
    });
    const duplicate = displayPivot(raw, { ...spec, axes: [[{ source: "product", display: custom("{name}") }], []] }, fields);
    expect(duplicate.rows.map(row => row.label)).toEqual(["사과", "사과"]);
    expect(duplicate.columns).toBe(raw.columns);
    expect(duplicate.leafLabels).toBe(raw.leafLabels);
  });

  it("서버의 행·열 속성을 우선하고 원본 값과 라벨은 별도로 치환한다", () => {
    const raw = serverPivotResultFromLong({
      dimensions: [
        { source: "product", label: "상품", values: [{ raw: 1, label: "기본 상품", attributes: { code: 0, name: "사과" } }] },
        { source: "category", label: "분류", values: [{ raw: "A", label: "기본 분류", attributes: { code: "F", name: "과일", path: "식품" } }] },
      ],
      values_meta: [], facts: [{ dim_values: { product: 1, category: "A" }, values: { "amount@@SUM": 12_500 } }],
    }, spec);
    const attributes = vi.fn(() => undefined);
    const fields = [{ id: "product", display: { options: [product], attributes, customizable: true } }, { id: "category", display: category }];
    const shown = displayPivot(raw, spec, fields);
    expect(shown.rows[0]?.label).toBe("[0] 사과");
    expect(shown.columns[0]?.label).toBe("식품 / F 과일");
    expect(attributes).not.toHaveBeenCalled();
    const next: PivotSpec = { axes: [[{ source: "product", display: custom("{label} {value}: {name}") }], spec.axes[1]], values };
    expect(displayPivot(raw, next, fields).rows[0]?.label).toBe("기본 상품 1: 사과");
  });

  it("표시 선택이 없거나 필요한 속성이 없으면 원래 결과를 그대로 쓴다", () => {
    const raw = runClientPivot(sales, spec);
    const attributes = vi.fn(() => Object.assign(Object.create({ code: "상속" }), { name: "{code}", path: null, active: false }));
    const fields = [{ id: "product", display: { options: [product], attributes, customizable: true } }];
    expect(displayPivot(raw, { axes: [[{ source: "product" }], spec.axes[1]], values }, fields)).toBe(raw);
    expect(attributes).not.toHaveBeenCalled();
    expect(displayPivot(raw, spec, fields)).toBe(raw);
    const format = (template: string) => displayPivot(raw, { axes: [[{ source: "product", display: custom(template) }], spec.axes[1]], values }, fields);
    for (const token of ["path", "unknown", "constructor", "__proto__", "name.toUpperCase()", "YYYY"]) {
      expect(format(`{name} {${token}}`)).toBe(raw);
    }
    expect(format("{name}/{active}").rows[0]?.label).toBe("{code}/false");
  });

  it("외부에서 받은 명세에도 직접 입력 허용 여부와 변환 제한을 적용한다", () => {
    const dates: PivotSpec = { axes: [[{ source: "at", transform: "year_month" }], []], values };
    const raw = runClientPivot(sales, dates);
    const display: PivotDisplay = { default: "short", options: [
      { id: "short", label: "짧게", template: "월: {value}", transforms: ["year_month"] },
    ] };
    const fields = [{ id: "at", display }];
    const shown = displayPivot(raw, dates, fields);
    expect(shown.rows[0]?.label).toBe("2026년");
    expect(shown.rows[0]?.children?.[0]?.label).toBe("월: 202605");
    const direct: PivotSpec = { axes: [[{ ...dates.axes[0][0]!, display: custom("직접: {value}") }], []], values };
    expect(displayPivot(raw, direct, fields)).toBe(raw);
    expect(displayPivot(raw, direct, [])).toBe(raw);
    expect(displayPivot(raw, direct, [{ id: "at", display: { ...display, customizable: false } }])).toBe(raw);
  });

  it("자동 연도와 연-월을 구별하고 갈래 안에서도 실제 열 경로만 갱신한다", () => {
    const dates: PivotSpec = {
      axes: [[{ source: "at", transform: "year", display: custom("FY{YY}") }], [
        { source: "at", transform: "year_month", display: custom("{YY}.{MM}") }, { source: "category" },
      ]], values,
    };
    const full = displayPivot(runClientPivot(sales, dates), dates, dateFields);
    expect(full.rows[0]?.label).toBe("FY26");
    expect(full.leafLabels[full.leafKeys[0]!]).toEqual(["2026년", "26.05", "A"]);
    const drilled = { ...dates, path: { columns: [2026] } };
    const raw = runClientPivot(sales, drilled);
    const shown = displayPivot(raw, drilled, dateFields);
    expect(shown.leafLabels[shown.leafKeys[0]!]).toEqual(["26.05", "A"]);
    expect(shown.columnPath).toBe(raw.columnPath);
    expect(shown.columns[0]?.children).toBe(raw.columns[0]?.children);
    expect(displayPivot(raw, { ...dates, depth: { columns: 1 } }, dateFields).leafLabels).toEqual(shown.leafLabels);
  });

  it.each<[ColumnTransform, string, string]>([
    ["date", "{YYYY}-{MM}-{DD} ({YY}/{M}/{D}, Q{Q})", "2026-05-03 (26/5/3, Q2)"],
    ["year_quarter", "{YYYY} Q{Q}", "2026 Q2"], ["quarter", "{Q}분기", "2분기"],
    ["month", "{MM}월", "05월"], ["month", "{YYYY}-{MM}", "5월"],
  ])("%s 변환에 남은 달력 단위만 쓴다: %s", (transform, template, expected) => {
    const dates: PivotSpec = { axes: [[{ source: "at", transform, hierarchy: false, display: custom(template) }], []], values };
    const raw = runClientPivot(sales, dates);
    expect(displayPivot(raw, dates, dateFields).rows[0]?.label).toBe(expected);
  });
});

describe("피벗 값 표시 단위", () => {
  function results(format: PivotValueFormat, showAs?: "rank" | "grand") {
    const scaled: PivotSpec = { axes: [[{ source: "product" }], []], values: [{ ...values[0]!, format, showAs }] };
    return [runClientPivot(sales, scaled), serverPivotResultFromLong({
      dimensions: [{ source: "product", label: "상품", values: [] }], values_meta: [],
      facts: [{ dim_values: { product: 1 }, values: { "amount@@SUM": 12_500 } }],
    }, scaled)];
  }
  it("두 모드에서 셀과 합계를 바꾸지 않고 소수 자리와 단위를 적용한다", () => {
    for (const result of results({ scale: 1000, decimals: 2, unit: "천원" })) {
      expect(result.rows[0]?.cells[""]?.amount_SUM).toBe(12_500);
      expect(result.grandTotal.amount_SUM).toBe(12_500);
      expect(result.formatValue?.("amount_SUM", result.grandTotal.amount_SUM, "ko-KR")).toBe("12.50천원");
    }
    expect(results({ scale: 1000 })[0]?.formatValue?.("amount_SUM", -12_500, "ko-KR")).toBe("-12.5");
  });
  it("표시 단위와 백분율은 집계 조건의 원본 기준값을 바꾸지 않는다", () => {
    for (const format of [{ scale: 10_000, unit: "만원" }, { percent: true }]) {
      const filtered: PivotSpec = {
        axes: [[{ source: "product" }], []], values: [{ ...values[0]!, format }],
        valueFilters: [{ valueKey: "amount_SUM", operator: "gte", value: 10_000 }],
      };
      const rows = [...sales, { ...sales[0]!, product: 2, amount: 9000 }];
      const server = serverPivotResultFromLong({
        dimensions: [{ source: "product", label: "상품", values: [] }], values_meta: [],
        facts: rows.map(row => ({ dim_values: { product: row.product }, values: { "amount@@SUM": row.amount } })),
      }, filtered);
      for (const result of [runClientPivot(rows, filtered), server]) expect(result.rows.map(row => row.value)).toEqual([1]);
    }
  });
  it("백분율과 순위는 나누지 않고 0 · 음수 · 무한대 · NaN은 무시한다", () => {
    for (const result of results({ scale: 1000, percent: true })) expect(result.formatValue?.("amount_SUM", .25, "ko-KR")).toBe("25%");
    for (const result of results({ scale: 1000 }, "grand")) expect(result.formatValue?.("amount_SUM", 1, "ko-KR")).toBe("100%");
    for (const result of results({ scale: 1000, decimals: 0 }, "rank")) expect(result.formatValue?.("amount_SUM", 1)).toBe("1");
    for (const scale of [0, -1, Infinity, NaN]) {
      for (const result of results({ scale, unit: "원" })) expect(result.formatValue?.("amount_SUM", 12, "ko-KR")).toBe("12원");
    }
  });
});
