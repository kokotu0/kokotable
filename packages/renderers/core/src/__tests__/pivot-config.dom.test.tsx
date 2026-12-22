// 피벗 설정 — usePivotConfig 의 바꾸기 함수와 규칙, PivotConfigPanel 의 자동 · 수동 반영, 밖의 명세 따라가기,
// 데이터 필터 구역, 접고 펴기, 집계 조건 기준값, 영문 문구
import { useState } from "react";
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { runClientPivot } from "kokotable/engine";
import { defineColumns, type KokoTableInstance, type PivotSpec } from "kokotable";
import {
  pivotAggOptions, pivotFieldsFromColumns, pivotSpecKey, pivotTransformOptions, usePivotConfig, EN_LABELS, DEFAULT_LABELS,
  type PivotField, type UsePivotConfigOptions,
} from "kokotable/renderers/core";
import { KokoProvider, PivotConfigPanel, PivotView, useKokoTable, usePivot, type PivotConfigPanelProps } from "kokotable/table";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const FIELDS: PivotField[] = [
  { id: "channel", label: "채널", type: "text" },
  { id: "region", label: "지역", type: "text" },
  { id: "ordered_at", label: "주문일", type: "date" },
  { id: "amount", label: "금액", type: "number" },
  { id: "quantity", label: "수량", type: "number" },
];

const BASE: PivotSpec = {
  axes: [[{ source: "channel" }], [{ source: "ordered_at", transform: "year_month" }]],
  values: [{ source: "amount", agg: "sum" }],
};

/** 명세를 상태로 들고 usePivotConfig 를 부른다 — onChange 로 받은 명세를 모두 남긴다 */
function setup(initial: PivotSpec, options: Partial<UsePivotConfigOptions> = {}) {
  const changes: PivotSpec[] = [];
  const hook = renderHook(() => {
    const [spec, setSpec] = useState(initial);
    return usePivotConfig({
      fields: FIELDS, ...options, spec,
      onChange: (next) => { changes.push(next); setSpec(next); },
    });
  });
  const run = (fn: (config: typeof hook.result.current) => void) => act(() => fn(hook.result.current));
  return { ...hook, changes, run };
}

it("보기 방식은 값마다 따로 저장하며 순서를 바꿔도 따라간다", () => {
  const { result, run } = setup(BASE);
  run((c) => c.setShowAs(0, "row"));
  expect(result.current.pristine).toBe(false);
  run((c) => c.addValue());
  run((c) => c.moveValue(0, 1));
  expect(result.current.values.map((v) => v.spec.showAs)).toEqual([undefined, "row"]);
  run((c) => c.reset());
  expect(result.current.pristine).toBe(true);
});

it("계산 값은 원본 집계의 변경과 삭제를 따르고 집계 조건을 따로 둔다", () => {
  const { result, run } = setup(BASE);
  run((c) => c.addValue());
  run((c) => c.addRatio());
  run((c) => c.setRatio(2, { scope: "column" }));
  run((c) => c.addHaving());
  run((c) => c.setHaving(0, { valueKey: "ratio_1" }));
  run((c) => c.setValueAgg(0, "avg"));
  expect(result.current.values[2]?.spec.ratio).toEqual({ numerator: "amount_AVG", denominator: "quantity_SUM", scope: "column" });
  expect(result.current.having[0]?.valueKey).toBe("ratio_1");
  run((c) => c.removeValue(1));
  expect(result.current.values).toHaveLength(1);
  expect(result.current.having).toHaveLength(0);
});

it("값 서식을 바꾸고 열 서식으로 되돌린다", () => {
  const { result, run } = setup(BASE);
  const format = { unit: "원", decimals: 0, percent: false };
  run((c) => c.setFormat(0, format));
  expect(result.current.pristine).toBe(false);
  expect(result.current.values[0]?.spec.format).toEqual(format);
  run((c) => c.setFormat(0, undefined));
  expect(result.current.spec).toEqual(BASE);
  expect(result.current.pristine).toBe(true);
});

it("정렬과 상위 조건은 값 키를 따라가며 축이 바뀌면 열 지정만 푼다", () => {
  const { result, run } = setup(BASE);
  run((c) => c.setRowSort({ valueKey: "amount_SUM", direction: "desc", leafKey: "a" }));
  run((c) => c.setTopN({ valueKey: "amount_SUM", count: 3, bottom: true, leafKey: "a" }));
  expect(result.current.pristine).toBe(false);
  run((c) => c.setValueAgg(0, "avg"));
  run((c) => c.swap());
  expect(result.current.spec.rowSort).toEqual({ valueKey: "amount_AVG", direction: "desc" });
  expect(result.current.spec.topN).toEqual({ valueKey: "amount_AVG", count: 3, bottom: true });
  run((c) => c.addValue());
  run((c) => c.removeValue(0));
  expect(result.current.spec.rowSort).toBeUndefined();
  expect(result.current.spec.topN).toBeUndefined();
});

it("축 사이로 옮긴 필드의 조건을 보존하고 값이 사라지면 상위 조건만 뺀다", () => {
  const { result, run } = setup(BASE);
  const filter = { operator: "startsWith" as const, text: "온", topN: { count: 2, valueKey: "amount_SUM" } };
  run((c) => c.setAxisFilter("rows", 0, filter));
  expect(result.current.pristine).toBe(false);
  run((c) => c.moveField("rows", 0, "columns"));
  expect(result.current.rows).toHaveLength(0);
  expect(result.current.columns[1]?.spec.filter).toEqual(filter);
  run((c) => c.addValue());
  run((c) => c.moveField("values", 0, "rows"));
  expect(result.current.rows[0]?.spec.source).toBe("amount");
  expect(result.current.columns[1]?.spec.filter).toEqual({ operator: "startsWith", text: "온" });
  run((c) => c.moveField("values", 0, "rows"));
  expect(result.current.values).toHaveLength(1);
  run((c) => c.moveField("columns", 1, "values"));
  expect(result.current.values[1]?.spec).toEqual({ source: "channel", agg: "count" });
});

describe("usePivotConfig — 축", () => {
  it("마지막 행과 열도 빼고 다시 더할 수 있다", () => {
    const { result, changes, run } = setup(BASE);
    expect(result.current.columns).toHaveLength(1);
    expect(result.current.canRemove("rows")).toBe(true);
    expect(result.current.canRemove("columns")).toBe(true);
    run((c) => c.remove("rows", 0));
    run((c) => c.remove("columns", 0));
    expect(result.current.spec.axes).toEqual([[], []]);
    expect(result.current.canRemove("rows")).toBe(false);
    run((c) => c.remove("rows", 0));
    expect(changes).toHaveLength(2);
    run((c) => c.add("rows"));
    expect(result.current.spec.axes[0]).toEqual([{ source: "channel" }]);
  });

  it("추가는 아직 안 쓴 필드부터 — 날짜는 연-월로 놓는다", () => {
    const { result, run } = setup({ axes: [[{ source: "channel" }], [{ source: "region" }]], values: [{ source: "amount", agg: "sum" }] });
    run((c) => c.add("columns"));
    expect(result.current.spec.axes[1]).toEqual([{ source: "region" }, { source: "ordered_at", transform: "year_month" }]);
    expect(result.current.columns[1]!.label).toBe("주문일(연-월)");
    // 다음으로 안 쓴 필드는 숫자 — 변환 없이
    run((c) => c.add("rows"));
    expect(result.current.spec.axes[0]).toEqual([{ source: "channel" }, { source: "amount" }]);
    expect(result.current.rows[1]!.label).toBe("금액");
  });

  it("추가는 글 · 선택지 · 날짜 필드를 숫자 필드보다 먼저 고른다 — 번호 같은 숫자 열이 앞에 있어도", () => {
    const fields: PivotField[] = [{ id: "idx", label: "번호", type: "number" }, ...FIELDS];
    const { result, run } = setup({ axes: [[{ source: "channel" }], [{ source: "ordered_at", transform: "year_month" }]], values: [{ source: "amount", agg: "sum" }] }, { fields });
    run((c) => c.add("rows"));
    expect(result.current.spec.axes[0]).toEqual([{ source: "channel" }, { source: "region" }]);
  });

  it("같은 필드를 다른 변환으로 두 번 둘 수 있고, 같은 (필드, 변환)은 두 축을 통틀어 한 번이다", () => {
    const fields = FIELDS.filter((f) => f.id === "channel" || f.id === "ordered_at");
    const { result, changes, run } = setup(BASE, { fields });
    expect(result.current.canAdd("columns")).toBe(true);
    run((c) => c.add("columns"));
    // 연-월은 이미 있어 그다음 선호(연도)
    expect(result.current.spec.axes[1]).toEqual([
      { source: "ordered_at", transform: "year_month" }, { source: "ordered_at", transform: "year" },
    ]);
    // 이미 쓴 변환은 고를 수 없게 표시하고, 골라도 바뀌지 않는다
    const second = result.current.columns[1]!;
    expect(second.transformOptions.find((o) => o.value === "year_month")?.disabled).toBe(true);
    expect(second.transformOptions.find((o) => o.value === "month")?.disabled).toBe(false);
    const before = changes.length;
    run((c) => c.setTransform("columns", 1, "year_month"));
    expect(changes).toHaveLength(before);
    // 변환 없는 필드(채널)가 행에 있으면 다른 축의 같은 필드는 막힌다
    expect(second.fieldOptions.find((o) => o.value === "channel")?.disabled).toBe(true);
    run((c) => c.setField("columns", 1, "channel"));
    expect(changes).toHaveLength(before);
    run((c) => c.setTransform("columns", 1, "month"));
    expect(result.current.spec.axes[1]![1]).toEqual({ source: "ordered_at", transform: "month" });
    run((c) => c.setTransform("columns", 1, "none"));
    expect(result.current.spec.axes[1]![1]).toEqual({ source: "ordered_at" });
  });

  it("넣을 거리가 없으면 canAdd 가 거짓이고 추가는 아무것도 하지 않는다", () => {
    const fields = FIELDS.filter((f) => f.id === "channel" || f.id === "region" || f.id === "amount");
    const { result, changes, run } = setup({ axes: [[{ source: "channel" }], [{ source: "region" }]], values: [{ source: "amount", agg: "sum" }] }, {
      fields: fields.map((f) => (f.id === "amount" ? { ...f, axis: false } : f)),
    });
    expect(result.current.canAdd("rows")).toBe(false);
    run((c) => c.add("rows"));
    expect(changes).toHaveLength(0);
  });

  it("필드를 바꾸면 그 필드의 기본 변환으로 — 날짜는 연-월, 다른 것은 변환 없이", () => {
    const { result, run } = setup({ axes: [[{ source: "channel" }], [{ source: "region" }]], values: [{ source: "amount", agg: "sum" }] });
    run((c) => c.setField("rows", 0, "ordered_at"));
    expect(result.current.spec.axes[0]).toEqual([{ source: "ordered_at", transform: "year_month" }]);
    run((c) => c.setField("rows", 0, "quantity"));
    expect(result.current.spec.axes[0]).toEqual([{ source: "quantity" }]);
    // 모르는 필드 · 같은 필드는 무시
    run((c) => c.setField("rows", 0, "없음"));
    run((c) => c.setField("rows", 0, "quantity"));
    expect(result.current.spec.axes[0]).toEqual([{ source: "quantity" }]);
  });

  it("옮기기는 순서를 바꾸고, 범위 밖이면 아무것도 하지 않는다", () => {
    const { result, changes, run } = setup({ ...BASE, axes: [[{ source: "channel" }, { source: "region" }], BASE.axes[1]] });
    run((c) => c.move("rows", 0, 1));
    expect(result.current.spec.axes[0]).toEqual([{ source: "region" }, { source: "channel" }]);
    run((c) => c.move("rows", 1, 2));
    run((c) => c.move("rows", -1, 0));
    run((c) => c.move("rows", 1, 1));
    expect(changes).toHaveLength(1);
  });

  it("축을 바꾸면 들어간 갈래(path)와 깊이(depth)를 지운다", () => {
    const deep: PivotSpec = {
      ...BASE, axes: [[{ source: "channel" }, { source: "region" }], BASE.axes[1]],
      depth: { rows: 1 }, path: { rows: ["쿠팡"] },
    };
    const ops: Array<(c: ReturnType<typeof usePivotConfig>) => void> = [
      (c) => c.add("columns"),
      (c) => c.remove("rows", 1),
      (c) => c.move("rows", 0, 1),
      (c) => c.setField("rows", 1, "quantity"),
      (c) => c.setTransform("columns", 0, "year"),
    ];
    for (const op of ops) {
      const { result, run, unmount } = setup(deep);
      run(op);
      expect(result.current.spec).not.toHaveProperty("depth");
      expect(result.current.spec).not.toHaveProperty("path");
      expect(pivotSpecKey(result.current.spec)).not.toBe(pivotSpecKey(deep));
      unmount();
    }
  });

  it("맞바꾸기는 행 · 열과 함께 깊이 · 갈래도 맞바꾼다", () => {
    const deep: PivotSpec = { ...BASE, depth: { rows: 1, columns: 2 }, path: { rows: ["쿠팡"] } };
    const { result, run } = setup(deep);
    run((c) => c.swap());
    expect(result.current.spec.axes).toEqual([BASE.axes[1], BASE.axes[0]]);
    expect(result.current.spec.depth).toEqual({ rows: 2, columns: 1 });
    expect(result.current.spec.path).toEqual({ columns: ["쿠팡"] });
    // 깊이 · 갈래가 없으면 만들지 않는다
    const plain = setup(BASE);
    plain.run((c) => c.swap());
    expect(plain.result.current.spec).toEqual({ axes: [BASE.axes[1], BASE.axes[0]], values: BASE.values });
  });

  it("같은 (필드, 변환)은 별칭이 달라도 한 번이다", () => {
    const { result, run, changes } = setup({
      axes: [[{ source: "channel" }], [{ source: "ordered_at", transform: "year", alias: "yr" }, { source: "ordered_at", transform: "month" }]],
      values: [{ source: "amount", agg: "sum" }],
    });
    expect(result.current.columns[1]!.transformOptions.find((o) => o.value === "year")!.disabled).toBe(true);
    run((c) => c.setTransform("columns", 1, "year"));
    expect(changes).toHaveLength(0);
  });

  it("필드 목록에 없는 원본도 선택지 맨 앞에 그대로 보인다", () => {
    const { result } = setup({ ...BASE, axes: [[{ source: "joined.name" }], BASE.axes[1]], values: [{ source: "joined.total", agg: "sum" }] });
    expect(result.current.rows[0]!.fieldOptions[0]).toEqual({ value: "joined.name", label: "joined.name" });
    expect(result.current.rows[0]!.label).toBe("joined.name");
    expect(result.current.values[0]!.fieldOptions[0]).toEqual({ value: "joined.total", label: "joined.total" });
    expect(result.current.fieldLabel("amount")).toBe("금액");
    expect(result.current.field("amount")?.type).toBe("number");
  });
});

describe("usePivotConfig — 값 · 집계 조건", () => {
  it("값은 하나는 남고, 추가는 숫자 필드의 합계부터 (필드, 집계)가 겹치지 않게 고른다", () => {
    const { result, changes, run } = setup(BASE);
    expect(result.current.canRemoveValue).toBe(false);
    run((c) => c.removeValue(0));
    expect(changes).toHaveLength(0);
    run((c) => c.addValue());
    expect(result.current.spec.values).toEqual([{ source: "amount", agg: "sum" }, { source: "quantity", agg: "sum" }]);
    run((c) => c.addValue());
    expect(result.current.spec.values[2]).toEqual({ source: "amount", agg: "count" });
    expect(result.current.canRemoveValue).toBe(true);
    // 이미 쓴 집계는 선택지에 없다
    expect(result.current.values[0]!.aggOptions.map((o) => o.value)).not.toContain("count");
    expect(result.current.values[0]!.label).toBe(`금액 ${result.current.values[0]!.aggOptions[0]!.label}`);
    expect(result.current.values[0]!.key).toBe("amount_SUM");
  });

  it("집계 바꾸기 — 같은 (필드, 집계)가 있으면 막고, 대 · 소문자는 같은 집계로 본다", () => {
    const { result, changes, run } = setup({ ...BASE, values: [{ source: "amount", agg: "sum" }, { source: "amount", agg: "COUNT" }] });
    run((c) => c.setValueAgg(0, "count"));
    run((c) => c.setValueAgg(0, "SUM"));
    expect(changes).toHaveLength(0);
    run((c) => c.setValueAgg(0, "avg"));
    expect(result.current.spec.values[0]).toEqual({ source: "amount", agg: "avg" });
  });

  it("값의 필드를 바꾸면 집계를 지키고, 그 필드에 없는 집계면 첫 집계로 — 날짜는 최솟값 · 최댓값이 없다", () => {
    const { result, run } = setup(BASE);
    run((c) => c.setValueField(0, "quantity"));
    expect(result.current.spec.values[0]).toEqual({ source: "quantity", agg: "sum" });
    run((c) => c.setValueField(0, "ordered_at"));
    expect(result.current.spec.values[0]).toEqual({ source: "ordered_at", agg: "count" });
    expect(result.current.values[0]!.aggOptions.map((o) => o.value)).toEqual(["count", "count_distinct"]);
  });

  it("값을 빼면 그 값의 집계 조건도 빠진다", () => {
    const { result, run } = setup({
      ...BASE,
      values: [{ source: "amount", agg: "sum" }, { source: "quantity", agg: "sum" }],
      having: [
        { source: "amount", agg: "SUM", operator: "gte", value: 100 },
        { source: "quantity", agg: "SUM", operator: "lt", value: 5 },
      ],
    });
    run((c) => c.removeValue(0));
    expect(result.current.spec.values).toEqual([{ source: "quantity", agg: "sum" }]);
    expect(result.current.spec.having).toEqual([{ source: "quantity", agg: "SUM", operator: "lt", value: 5 }]);
  });

  it("값이 아닌 (필드, 집계)를 보던 집계 조건은 값을 고쳐도 남고, 선택지 맨 앞에 그 (필드, 집계)가 보인다", () => {
    const { result, run } = setup({ ...BASE, having: [{ source: "quantity", agg: "COUNT", operator: "gte", value: 5 }] });
    expect(result.current.having[0]!.valueKey).toBe("quantity_COUNT");
    expect(result.current.having[0]!.valueOptions[0]).toEqual({ value: "quantity_COUNT", label: `수량 ${DEFAULT_LABELS.aggregations.count}` });
    run((c) => c.addValue());
    run((c) => c.moveValue(0, 1));
    run((c) => c.removeValue(1));
    expect(result.current.spec.having).toEqual([{ source: "quantity", agg: "COUNT", operator: "gte", value: 5 }]);
  });

  it("값의 필드를 바꾸면 그 값을 보던 집계 조건도 따라간다", () => {
    const { result, run } = setup({ ...BASE, having: [{ source: "amount", agg: "SUM", operator: "gte", value: 100 }] });
    run((c) => c.setValueField(0, "quantity"));
    expect(result.current.spec.values[0]).toEqual({ source: "quantity", agg: "sum" });
    expect(result.current.spec.having).toEqual([{ source: "quantity", agg: "sum", operator: "gte", value: 100 }]);
  });

  it("값의 집계를 바꾸면 그 값을 보던 집계 조건도 따라간다", () => {
    const { result, run } = setup({ ...BASE, having: [{ source: "amount", agg: "SUM", operator: "gte", value: 100 }] });
    run((c) => c.setValueAgg(0, "avg"));
    expect(result.current.spec.having).toEqual([{ source: "amount", agg: "avg", operator: "gte", value: 100 }]);
    expect(result.current.having[0]!.valueKey).toBe("amount_AVG");
  });

  it("집계 조건 — 첫 값 · 이상 · 0 으로 더하고, 값 · 비교 · 기준값을 바꾸고, 수가 아닌 기준값은 무시한다", () => {
    const { result, run } = setup({ ...BASE, values: [{ source: "amount", agg: "sum" }, { source: "quantity", agg: "avg" }] });
    run((c) => c.addHaving());
    expect(result.current.spec.having).toEqual([{ source: "amount", agg: "sum", operator: "gte", value: 0 }]);
    expect(result.current.having[0]!.valueOptions.map((o) => o.value)).toEqual(["amount_SUM", "quantity_AVG"]);
    expect(result.current.having[0]!.operatorOptions.map((o) => o.value)).toEqual(["gte", "gt", "lte", "lt", "eq", "ne"]);
    run((c) => c.setHaving(0, { valueKey: "quantity_AVG", operator: "lt", value: 3 }));
    expect(result.current.spec.having).toEqual([{ source: "quantity", agg: "avg", operator: "lt", value: 3 }]);
    run((c) => c.setHaving(0, { value: Number.NaN }));
    expect(result.current.spec.having![0]!.value).toBe(3);
    run((c) => c.removeHaving(0));
    expect(result.current.spec.having).toEqual([]);
  });

  it("값 옮기기는 순서만 바꾼다", () => {
    const { result, run } = setup({ ...BASE, values: [{ source: "amount", agg: "sum" }, { source: "quantity", agg: "sum" }] });
    run((c) => c.moveValue(1, 0));
    expect(result.current.spec.values.map((v) => v.source)).toEqual(["quantity", "amount"]);
  });
});

describe("usePivotConfig — 초기화 · 필드 만들기", () => {
  it("처음 명세면 pristine, 바꾸면 아니고, reset 은 처음 명세(또는 initialSpec)로 돌린다", () => {
    const { result, run } = setup(BASE);
    expect(result.current.pristine).toBe(true);
    run((c) => c.add("rows"));
    expect(result.current.pristine).toBe(false);
    run((c) => c.reset());
    expect(result.current.spec).toEqual(BASE);
    expect(result.current.pristine).toBe(true);

    const target: PivotSpec = { ...BASE, values: [{ source: "quantity", agg: "sum" }] };
    const other = setup(BASE, { initialSpec: target });
    expect(other.result.current.pristine).toBe(false);
    other.run((c) => c.reset());
    expect(other.result.current.spec).toEqual(target);
    expect(other.result.current.pristine).toBe(true);
  });

  it("pivotSpecKey 는 집계의 대 · 소문자와 변환 없음(none)을 같게 보고, 깊이가 다르면 다르게 본다", () => {
    expect(pivotSpecKey({ axes: [[{ source: "a", transform: "none" }], []], values: [{ source: "x", agg: "SUM" }] }))
      .toBe(pivotSpecKey({ axes: [[{ source: "a" }], []], values: [{ source: "x", agg: "sum" }] }));
    expect(pivotSpecKey({ ...BASE, depth: { rows: 1 } })).not.toBe(pivotSpecKey(BASE));
  });

  it("열 정의에서 값을 읽는 열만 필드로 만들고 종류 · 이름을 옮긴다", () => {
    const columns = defineColumns<{ channel: string; amount: number; ordered_at: string; paid: boolean }>([
      { type: "text", key: "channel", header: "채널" },
      { type: "number", key: "amount", header: "금액" },
      { type: "date", key: "ordered_at", header: "주문일" },
      { type: "boolean", key: "paid", header: "결제" },
      { type: "display", id: "actions", header: "작업", cell: () => null },
    ]);
    expect(pivotFieldsFromColumns(columns)).toEqual([
      { id: "channel", label: "채널", type: "text" },
      { id: "amount", label: "금액", type: "number" },
      { id: "ordered_at", label: "주문일", type: "date" },
      { id: "paid", label: "결제", type: "boolean" },
    ]);
  });

  it("표를 주면 표의 열에서 필드를 만든다", () => {
    const columns = defineColumns<{ channel: string; amount: number }>([
      { type: "text", key: "channel", header: "채널" },
      { type: "number", key: "amount", header: "금액" },
    ]);
    const { result } = renderHook(() => {
      const table = useKokoTable({ rows: [{ channel: "쿠팡", amount: 1 }], columns });
      return usePivotConfig({ table, spec: { axes: [[{ source: "channel" }], [{ source: "channel" }]], values: [{ source: "amount", agg: "sum" }] }, onChange: () => {} });
    });
    expect(result.current.fields.map((f) => f.id)).toEqual(["channel", "amount"]);
    expect(result.current.values[0]!.label).toMatch(/^금액 /);
  });

  it("집계 · 변환 선택지 — 날짜는 최솟값 · 최댓값을 빼고, 변환은 none 이 맨 앞, 필드가 주면 그것", () => {
    expect(pivotAggOptions({ id: "d", label: "d", type: "date" })).toEqual(["count", "count_distinct"]);
    expect(pivotAggOptions({ id: "d", label: "d", type: "datetime" })).toEqual(["count", "count_distinct"]);
    expect(pivotAggOptions({ id: "n", label: "n", type: "number" })).toContain("max");
    expect(pivotAggOptions({ id: "n", label: "n", type: "number", aggs: ["avg"] })).toEqual(["avg"]);
    expect(pivotTransformOptions({ id: "t", label: "t", type: "text" })).toEqual(["none"]);
    expect(pivotTransformOptions({ id: "d", label: "d", type: "date" })[0]).toBe("none");
    expect(pivotTransformOptions({ id: "d", label: "d", type: "date", transforms: ["none", "year"] })).toEqual(["none", "year"]);
  });
});

// ── 패널 ──

/** 앱처럼 명세를 상태로 들고 패널에 준다 */
function Harness(props: Partial<PivotConfigPanelProps> & { first?: PivotSpec; onApply?: (spec: PivotSpec) => void }) {
  const { first = BASE, onApply, ...rest } = props;
  const [spec, setSpec] = useState(first);
  return (
    <PivotConfigPanel fields={FIELDS} {...rest} spec={spec}
      onSpecChange={(next) => { onApply?.(next); setSpec(next); }} />
  );
}

const button = (name: string | RegExp) => screen.getByRole("button", { name }) as HTMLButtonElement;
/** 구역의 + 단추에서 항목을 골라 더한다 */
const add = (section: string, item: string) => {
  fireEvent.keyDown(button(`${section} 추가`), { key: "Enter" });
  fireEvent.click(screen.getByRole("menuitem", { name: item }));
};
const advance = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
const rowItems = () => within(screen.getByRole("group", { name: "행" })).queryAllByRole("listitem");
const valueItems = () => within(screen.getByRole("group", { name: "값" })).queryAllByRole("listitem");

describe("PivotConfigPanel — 반영", () => {
  it("자동: 마지막 변경 뒤 delay 만큼 조용하면 한 번만 반영한다", () => {
    vi.useFakeTimers();
    const onApply = vi.fn();
    render(<Harness onApply={onApply} />);
    expect(screen.getByRole("region", { name: "피벗 설정" })).toBeTruthy();
    add("행", "지역");
    expect(rowItems()).toHaveLength(2);
    advance(200);
    add("값", "수량");
    advance(349);
    expect(onApply).not.toHaveBeenCalled();
    advance(1);
    expect(onApply).toHaveBeenCalledTimes(1);
    expect(onApply.mock.calls[0]![0].axes[0]).toEqual([{ source: "channel" }, { source: "region" }]);
    expect(onApply.mock.calls[0]![0].values).toHaveLength(2);
    // 반영된 뒤엔 더 부르지 않는다
    advance(1000);
    expect(onApply).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "실행" })).toBeNull();
  });

  it("자동: delay 를 바꿀 수 있다", () => {
    vi.useFakeTimers();
    const onApply = vi.fn();
    render(<Harness onApply={onApply} delay={50} />);
    fireEvent.click(screen.getByRole("button", { name: "행·열 바꾸기" }));
    advance(49);
    expect(onApply).not.toHaveBeenCalled();
    advance(1);
    expect(onApply.mock.calls[0]![0].axes).toEqual([BASE.axes[1], BASE.axes[0]]);
  });

  it("수동: 「실행」 전에는 반영하지 않고, 바뀐 것이 없으면 단추가 꺼진다", () => {
    vi.useFakeTimers();
    const onApply = vi.fn();
    const { container } = render(<Harness onApply={onApply} mode="manual" />);
    const run = container.querySelector<HTMLButtonElement>("[data-koko-pivot-run]")!;
    expect(run.textContent).toContain("실행");
    expect(run.disabled).toBe(true);
    expect(screen.queryByText("실행하지 않은 변경이 있습니다")).toBeNull();
    add("행", "지역");
    advance(2000);
    expect(onApply).not.toHaveBeenCalled();
    expect(run.disabled).toBe(false);
    expect(screen.getByText("실행하지 않은 변경이 있습니다")).toBeTruthy();
    fireEvent.click(run);
    expect(onApply).toHaveBeenCalledTimes(1);
    expect(onApply.mock.calls[0]![0].axes[0]).toHaveLength(2);
    expect(run.disabled).toBe(true);
    expect(screen.queryByText("실행하지 않은 변경이 있습니다")).toBeNull();
  });

  it("수동: 세는 중(pivot.status)이면 「실행 중」 으로 꺼진다", () => {
    const pivot = { status: "refreshing" } as unknown as NonNullable<PivotConfigPanelProps["pivot"]>;
    const { container } = render(<Harness mode="manual" pivot={pivot} />);
    add("행", "지역");
    const run = container.querySelector<HTMLButtonElement>("[data-koko-pivot-run]")!;
    expect(run.textContent).toContain("실행 중");
    expect(run.disabled).toBe(true);
  });

  it("초기화는 처음 명세로 돌리고, 처음 명세면 꺼진다", () => {
    render(<Harness mode="manual" />);
    const reset = screen.getByRole("button", { name: "초기화" }) as HTMLButtonElement;
    expect(reset.disabled).toBe(true);
    add("행", "지역");
    expect(reset.disabled).toBe(false);
    fireEvent.click(reset);
    expect(rowItems()).toHaveLength(1);
    expect(reset.disabled).toBe(true);
  });
});

describe("PivotConfigPanel — 목록 조작", () => {
  const TWO: PivotSpec = { ...BASE, values: [{ source: "amount", agg: "sum" }, { source: "quantity", agg: "sum" }] };
  const sources = (onApply: ReturnType<typeof vi.fn>) => onApply.mock.lastCall![0].values.map((v: { source: string }) => v.source);

  it("줄을 누르면 설정이 펼쳐지고 한 번에 하나만 열린다", () => {
    render(<Harness first={TWO} />);
    expect(screen.queryByRole("combobox", { name: "금액 합계 집계" })).toBeNull();
    fireEvent.click(button("금액 합계"));
    expect(button("금액 합계").getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("combobox", { name: "금액 합계 집계" })).toBeTruthy();
    fireEvent.click(button("주문일 연-월"));
    expect(screen.getByRole("combobox", { name: "주문일(연-월) 묶는 단위" })).toBeTruthy();
    expect(screen.queryByRole("combobox", { name: "금액 합계 집계" })).toBeNull();
    fireEvent.click(button("주문일 연-월"));
    expect(within(screen.getByRole("group", { name: "열" })).queryByRole("combobox")).toBeNull();
  });

  it("더하기 메뉴에는 아직 놓을 수 있는 필드만 있고, 고른 필드를 그 구역에 놓는다", () => {
    const onApply = vi.fn();
    render(<Harness mode="manual" onApply={onApply} />);
    fireEvent.keyDown(button("열 추가"), { key: "Enter" });
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["지역", "주문일", "금액", "수량"]);
    fireEvent.click(screen.getByRole("menuitem", { name: "수량" }));
    fireEvent.click(button("실행"));
    expect(onApply.mock.lastCall![0].axes[1].map((v: { source: string }) => v.source)).toEqual(["ordered_at", "quantity"]);
    add("값", "계산 값");
    expect(valueItems()).toHaveLength(2);
  });

  it("더하거나 빼도 초점이 그 구역에 남는다", async () => {
    render(<Harness mode="manual" />);
    button("정렬 추가").focus();
    add("정렬", "금액 합계");
    // 기준을 하나만 두는 패널은 더하기 단추가 사라진다 — 새 줄로 간다
    await waitFor(() => expect(document.activeElement).toBe(button("금액 합계 내림차순")));
    button("정렬 1 빼기").focus();
    fireEvent.click(button("정렬 1 빼기"));
    await waitFor(() => expect(document.activeElement).toBe(button("정렬 추가")));
    button("채널 빼기").focus();
    fireEvent.click(button("채널 빼기"));
    await waitFor(() => expect(document.activeElement).toBe(button("행 추가")));
  });

  it("펼친 줄의 순서 단추와 Alt + ↑↓ 로 옮기고, 초점과 펼침이 옮긴 줄을 따라간다", async () => {
    const onApply = vi.fn();
    render(<Harness mode="manual" onApply={onApply} first={TWO} />);
    fireEvent.click(button("금액 합계"));
    // 첫 항목은 위로 못 간다
    expect(button("금액 합계 위로").disabled).toBe(true);
    button("금액 합계 아래로").focus();
    fireEvent.click(button("금액 합계 아래로"));
    expect(button("금액 합계").getAttribute("aria-expanded")).toBe("true");
    expect(button("금액 합계 아래로").disabled).toBe(true);
    await waitFor(() => expect(document.activeElement).toBe(button("금액 합계")));
    fireEvent.click(button("실행"));
    expect(sources(onApply)).toEqual(["quantity", "amount"]);
    // 선택 상자 위의 Alt + ↑↓ 는 상자의 것 — 줄을 옮기지 않는다
    fireEvent.keyDown(within(valueItems()[1]!).getAllByRole("combobox")[0]!, { key: "ArrowUp", altKey: true });
    expect((screen.getByRole("button", { name: "실행", hidden: true }) as HTMLButtonElement).disabled).toBe(true);
    const menu = screen.queryByRole("listbox");
    if (menu) fireEvent.keyDown(menu, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
    // 키보드 — 둘째 항목에서 Alt + ↑, Alt 없는 화살표는 옮기지 않는다
    fireEvent.keyDown(button("금액 합계"), { key: "ArrowUp" });
    expect(button("실행").disabled).toBe(true);
    fireEvent.keyDown(button("금액 합계"), { key: "ArrowUp", altKey: true });
    fireEvent.click(button("실행"));
    expect(sources(onApply)).toEqual(["amount", "quantity"]);
  });

  it("축은 비워도 값 하나는 남는다", () => {
    render(<Harness mode="manual" first={TWO} />);
    fireEvent.click(button("채널 빼기"));
    fireEvent.click(button("주문일(연-월) 빼기"));
    expect(screen.getAllByText("전체로 셉니다")).toHaveLength(2);
    fireEvent.click(button("수량 합계 빼기"));
    expect(valueItems()).toHaveLength(1);
    expect(button("금액 합계 빼기").disabled).toBe(true);
  });

  it("끌어서 다른 구역에 놓고, 마지막 값처럼 옮길 수 없는 것은 놓이지 않는다", () => {
    const onApply = vi.fn();
    render(<Harness mode="manual" onApply={onApply} first={{ ...BASE, axes: [[{ source: "channel" }, { source: "region" }], BASE.axes[1]] }} />);
    const area = (name: string) => screen.getByRole("group", { name });
    const drag = (from: HTMLElement, to: HTMLElement) => {
      const dataTransfer = { setData: () => {}, getData: () => "", effectAllowed: "", dropEffect: "" };
      fireEvent.dragStart(from.querySelector("[draggable=true]")!, { dataTransfer });
      const allowed = !fireEvent.dragOver(to, { dataTransfer });
      fireEvent.drop(to, { dataTransfer });
      return allowed;
    };
    expect(drag(valueItems()[0]!, area("행"))).toBe(false);
    expect(drag(rowItems()[0]!, rowItems()[1]!)).toBe(true);
    expect(rowItems().map((item) => item.textContent)).toEqual(["지역", "채널"]);
    expect(drag(rowItems()[0]!, area("열"))).toBe(true);
    fireEvent.click(button("실행"));
    expect(onApply.mock.lastCall![0].axes).toEqual([[{ source: "channel" }], [...BASE.axes[1], { source: "region" }]]);
  });

  it("행·열 바꾸기 단추는 축을 맞바꾼다", () => {
    const onApply = vi.fn();
    render(<Harness mode="manual" onApply={onApply} />);
    fireEvent.click(screen.getByRole("button", { name: "행·열 바꾸기" }));
    fireEvent.click(screen.getByRole("button", { name: "실행" }));
    expect(onApply.mock.lastCall![0].axes).toEqual([BASE.axes[1], BASE.axes[0]]);
  });

  it("집계 조건 — 접힌 줄에 조건을 요약하고, 수가 아니면 알리고 수가 될 때까지 반영하지 않는다", () => {
    vi.useFakeTimers();
    const onApply = vi.fn();
    render(<Harness onApply={onApply} first={{ ...BASE, having: [{ source: "amount", agg: "sum", operator: "gte", value: 0 }] }} />);
    fireEvent.click(button("금액 합계 ≥ 0"));
    const input = screen.getByLabelText("집계 조건 1 기준값") as HTMLInputElement;
    expect(input.value).toBe("0");
    fireEvent.change(input, { target: { value: "-" } });
    expect(screen.getByRole("alert").textContent).toBe("숫자를 입력하세요");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    advance(1000);
    expect(onApply).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: "abc" } });
    advance(1000);
    expect(onApply).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: "1500" } });
    expect(screen.queryByRole("alert")).toBeNull();
    advance(350);
    expect(onApply).toHaveBeenCalledTimes(1);
    expect(onApply.mock.calls[0]![0].having).toEqual([{ source: "amount", agg: "sum", operator: "gte", value: 1500 }]);
    expect(button("금액 합계 ≥ 1,500")).toBeTruthy();
    // 값이 하나면 메뉴 없이 바로 더하고, 기준값 칸이 열린다
    fireEvent.click(button("집계 조건 1 빼기"));
    expect(screen.queryByLabelText("집계 조건 1 기준값")).toBeNull();
    fireEvent.click(button("집계 조건 추가"));
    expect((screen.getByLabelText("집계 조건 1 기준값") as HTMLInputElement).value).toBe("0");
    expect(document.activeElement).toBe(screen.getByLabelText("집계 조건 1 기준값"));
  });

  it("값 서식 — 단위 · 소수 자리 · % 를 바꾸고 모두 비우면 열 서식으로 돌아간다", () => {
    const onApply = vi.fn();
    render(<Harness mode="manual" onApply={onApply} />);
    fireEvent.click(button("금액 합계"));
    const format = () => { fireEvent.click(button("실행")); return onApply.mock.lastCall![0].values[0].format; };
    fireEvent.change(screen.getByLabelText("금액 합계 단위"), { target: { value: "원" } });
    fireEvent.change(screen.getByLabelText("금액 합계 소수 자리"), { target: { value: "2" } });
    fireEvent.click(screen.getByLabelText("금액 합계 %"));
    expect(format()).toEqual({ unit: "원", decimals: 2, percent: true });
    fireEvent.change(screen.getByLabelText("금액 합계 소수 자리"), { target: { value: "21" } });
    expect(screen.getByLabelText("금액 합계 소수 자리").getAttribute("aria-invalid")).toBe("true");
    fireEvent.change(screen.getByLabelText("금액 합계 소수 자리"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("금액 합계 단위"), { target: { value: "" } });
    fireEvent.click(screen.getByLabelText("금액 합계 %"));
    expect(format()).toBeUndefined();
  });

  it("having={false} 면 집계 조건 구역이 없다", () => {
    render(<Harness having={false} />);
    expect(screen.queryByRole("group", { name: "집계 조건" })).toBeNull();
    expect(screen.getByRole("group", { name: "값" })).toBeTruthy();
  });
});

describe("PivotConfigPanel — 밖의 명세 따라가기", () => {
  it("정렬은 이름이면 오름차순, 값이면 내림차순으로 시작하고 방향을 바꾸거나 뺀다", async () => {
    const onApply = vi.fn();
    render(<Harness mode="manual" onApply={onApply} />);
    const sort = () => { fireEvent.click(button("실행")); return onApply.mock.lastCall![0].rowSort; };
    const choose = async (name: string, option: string) => {
      fireEvent.keyDown(screen.getByRole("combobox", { name }), { key: "ArrowDown" });
      fireEvent.keyDown(await screen.findByRole("option", { name: option }), { key: "Enter" });
    };
    add("정렬", "행 이름");
    expect(sort()).toEqual({ direction: "asc" });
    // 여러 기준은 criteria 를 켠 패널에서만
    expect(screen.queryByRole("button", { name: "정렬 추가" })).toBeNull();
    fireEvent.click(button("행 이름 오름차순"));
    await choose("정렬 1 방향", "내림차순");
    expect(sort()).toEqual({ direction: "desc" });
    await choose("정렬 1 기준", "금액 합계");
    expect(sort()).toEqual({ valueKey: "amount_SUM", direction: "desc" });
    fireEvent.click(button("정렬 1 빼기"));
    expect(sort()).toBeUndefined();
    expect(button("정렬 추가")).toBeTruthy();
  });

  it("결과 머리에서 보기와 정렬을 바꿔도 아직 실행하지 않은 행 추가가 남는다", () => {
    const onSpecChange = vi.fn();
    const panel = (spec: PivotSpec) => <PivotConfigPanel fields={FIELDS} spec={spec} onSpecChange={onSpecChange} mode="manual" />;
    const { rerender } = render(panel(BASE));
    add("행", "지역");
    const shown: PivotSpec = { ...BASE, values: [{ ...BASE.values[0]!, showAs: "row" }] };
    rerender(panel(shown));
    const rowSort = { valueKey: "amount_SUM", direction: "desc" } as const;
    rerender(panel({ ...shown, rowSort }));
    expect(rowItems()).toHaveLength(2);
    expect(onSpecChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "실행" }));
    expect(onSpecChange.mock.lastCall![0]).toMatchObject({ values: shown.values, rowSort });
    expect(onSpecChange.mock.lastCall![0].axes[0]).toHaveLength(2);
  });

  it("밖에서 명세가 바뀌면(프리셋) 고치던 것을 버리고 그것으로 갈아 끼운다 — 내용이 같은 새 객체면 그대로", () => {
    const onSpecChange = vi.fn();
    const preset: PivotSpec = {
      axes: [[{ source: "region" }, { source: "channel" }, { source: "quantity" }], [{ source: "ordered_at", transform: "year" }]],
      values: [{ source: "amount", agg: "avg" }],
    };
    const { rerender, container } = render(<PivotConfigPanel fields={FIELDS} spec={BASE} onSpecChange={onSpecChange} mode="manual" />);
    add("행", "지역");
    expect(rowItems()).toHaveLength(2);
    // 같은 내용의 새 객체 — 고치던 것은 남는다
    rerender(<PivotConfigPanel fields={FIELDS} spec={{ ...BASE, axes: [[...BASE.axes[0]], [...BASE.axes[1]]] }} onSpecChange={onSpecChange} mode="manual" />);
    expect(rowItems()).toHaveLength(2);
    // 다른 명세 — 갈아 끼운다
    rerender(<PivotConfigPanel fields={FIELDS} spec={preset} onSpecChange={onSpecChange} mode="manual" />);
    expect(rowItems()).toHaveLength(3);
    expect(container.querySelector<HTMLButtonElement>("[data-koko-pivot-run]")!.disabled).toBe(true);
    expect(onSpecChange).not.toHaveBeenCalled();
  });

  it("자동 모드에서 밖의 명세로 바뀐 것은 다시 내보내지 않는다", () => {
    vi.useFakeTimers();
    const onSpecChange = vi.fn();
    const { rerender } = render(<PivotConfigPanel fields={FIELDS} spec={BASE} onSpecChange={onSpecChange} />);
    rerender(<PivotConfigPanel fields={FIELDS} spec={{ ...BASE, values: [{ source: "quantity", agg: "sum" }] }} onSpecChange={onSpecChange} />);
    advance(1000);
    expect(onSpecChange).not.toHaveBeenCalled();
  });
});

describe("PivotConfigPanel — 접기", () => {
  it("접으면 띠 하나(펼치기 단추)만, 펼치면 다시 몸통 — onCollapsedChange 를 부른다", () => {
    const onCollapsedChange = vi.fn();
    const { container } = render(<Harness onCollapsedChange={onCollapsedChange} />);
    fireEvent.click(screen.getByRole("button", { name: "패널 접기" }));
    expect(onCollapsedChange).toHaveBeenLastCalledWith(true);
    expect(container.querySelector("[data-koko-pivot-panel]")!.getAttribute("data-koko-pivot-panel")).toBe("collapsed");
    expect(screen.queryByRole("group", { name: "행" })).toBeNull();
    const expand = screen.getByRole("button", { name: "피벗 설정 펼치기" });
    expect(expand.getAttribute("aria-expanded")).toBe("false");
    // 접힌 띠의 요약 — 행 × 열 · 값
    expect(expand.textContent).toContain("채널 × 주문일(연-월)");
    fireEvent.click(expand);
    expect(onCollapsedChange).toHaveBeenLastCalledWith(false);
    expect(screen.getByRole("group", { name: "행" })).toBeTruthy();
  });

  it("collapsed 를 주면 제어 — 단추는 알리기만 한다. collapsible={false} 면 접기 단추가 없다", () => {
    const onCollapsedChange = vi.fn();
    const { rerender } = render(<Harness collapsed onCollapsedChange={onCollapsedChange} />);
    fireEvent.click(screen.getByRole("button", { name: "피벗 설정 펼치기" }));
    expect(onCollapsedChange).toHaveBeenCalledWith(false);
    expect(screen.getByRole("button", { name: "피벗 설정 펼치기" })).toBeTruthy();
    rerender(<Harness collapsible={false} />);
    expect(screen.queryByRole("button", { name: "패널 접기" })).toBeNull();
  });

  it("defaultCollapsed 면 접힌 채 시작하고, 제목을 바꿀 수 있다", () => {
    render(<Harness defaultCollapsed title="분석 설정" collapsedDirection="vertical" />);
    expect(screen.getByRole("region", { name: "분석 설정" }).getAttribute("data-koko-pivot-panel")).toBe("collapsed");
  });
});

// ── 데이터 필터 ──

interface Sale { channel: string; region: string; amount: number; ordered_at: string }
const SALES: Sale[] = [
  { channel: "쿠팡", region: "서울", amount: 100, ordered_at: "2026-01-05" },
  { channel: "네이버", region: "부산", amount: 200, ordered_at: "2026-02-05" },
  { channel: "쿠팡", region: "부산", amount: 300, ordered_at: "2026-02-15" },
];
const saleColumns = defineColumns<Sale>([
  { type: "text", key: "channel", header: "채널" },
  { type: "text", key: "region", header: "지역", filter: false },
  { type: "number", key: "amount", header: "금액", filter: false },
  { type: "date", key: "ordered_at", header: "주문일", filter: false },
]);

function TableHarness({ onTable, ...props }: Partial<PivotConfigPanelProps<Sale>> & { onTable: (t: KokoTableInstance<Sale>) => void }) {
  const table = useKokoTable({ rows: SALES, columns: saleColumns });
  onTable(table);
  const [spec, setSpec] = useState<PivotSpec>(BASE);
  return <PivotConfigPanel table={table} {...props} spec={spec} onSpecChange={setSpec} />;
}

describe("PivotConfigPanel — 데이터 필터", () => {
  it("「데이터 필터」 단추로 표의 필터 입력을 펴고 접는다", () => {
    let table!: KokoTableInstance<Sale>;
    const { container } = render(<TableHarness onTable={(t) => { table = t; }} />);
    expect(table).toBeTruthy();
    const toggle = screen.getByRole("button", { name: /데이터 필터/ });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    const area = () => container.querySelector("[data-koko-pivot-filters]")!;
    expect(within(area() as HTMLElement).queryByRole("textbox")).toBeNull();
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(within(area() as HTMLElement).getByRole("textbox")).toBeTruthy();
    // 자동 모드 · 단추 검색이면 「필터 적용」 이 있고, 바꾼 것이 없으면 꺼져 있다
    expect((screen.getByRole("button", { name: "필터 적용" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(toggle);
    expect(within(area() as HTMLElement).queryByRole("textbox")).toBeNull();
  });

  it("표에 필터 열이 없거나 filters={false} 면 구역이 없다", () => {
    const { container, rerender } = render(<TableHarness onTable={() => {}} filters={false} />);
    expect(container.querySelector("[data-koko-pivot-filters]")).toBeNull();
    rerender(<PivotConfigPanel fields={FIELDS} spec={BASE} onSpecChange={() => {}} />);
    expect(container.querySelector("[data-koko-pivot-filters]")).toBeNull();
  });

  it("자동: 「필터 적용」 이 고친 필터를 표에 적용한다", () => {
    let table!: KokoTableInstance<Sale>;
    render(<TableHarness onTable={(t) => { table = t; }} defaultFiltersOpen />);
    const input = within(document.querySelector("[data-koko-pivot-filters]") as HTMLElement).getByRole("textbox");
    fireEvent.change(input, { target: { value: "쿠팡" } });
    const apply = screen.getByRole("button", { name: "필터 적용" }) as HTMLButtonElement;
    expect(apply.disabled).toBe(false);
    expect(table.rows).toHaveLength(3);
    fireEvent.click(apply);
    expect(table.rows.map((r) => r.channel)).toEqual(["쿠팡", "쿠팡"]);
    expect(screen.getByRole("button", { name: /데이터 필터/ }).textContent).toContain("1개 적용");
  });

  it("수동: 명세가 그대로여도 고친 필터가 있으면 「실행」 이 켜지고, 누르면 필터를 적용한다", () => {
    let table!: KokoTableInstance<Sale>;
    const { container } = render(<TableHarness onTable={(t) => { table = t; }} mode="manual" defaultFiltersOpen />);
    const run = container.querySelector<HTMLButtonElement>("[data-koko-pivot-run]")!;
    expect(run.disabled).toBe(true);
    // 수동 모드에는 따로 「필터 적용」 이 없다 — 「실행」 이 함께 적용한다
    expect(screen.queryByRole("button", { name: "필터 적용" })).toBeNull();
    const input = within(container.querySelector("[data-koko-pivot-filters]") as HTMLElement).getByRole("textbox");
    fireEvent.change(input, { target: { value: "네이버" } });
    expect(run.disabled).toBe(false);
    expect(table.rows).toHaveLength(3);
    fireEvent.click(run);
    expect(table.rows.map((r) => r.channel)).toEqual(["네이버"]);
    expect(run.disabled).toBe(true);
  });
});

describe("PivotConfigPanel — 집계 조건 줄", () => {
  it("쓰던 기준값 글은 그 줄이 빠지면 남은 줄로 옮겨 가지 않는다", () => {
    render(<Harness mode="manual" first={{ ...BASE, having: [
      { source: "amount", agg: "sum", operator: "gte", value: 0 },
      { source: "amount", agg: "sum", operator: "lte", value: 0 },
    ] }} />);
    fireEvent.click(within(screen.getByRole("group", { name: "집계 조건" })).getAllByRole("listitem")[0]!.querySelector("button")!);
    fireEvent.change(screen.getByRole("textbox", { name: "집계 조건 1 기준값" }), { target: { value: "" } });
    expect(screen.getByRole("alert").textContent).toBe("숫자를 입력하세요");
    fireEvent.click(screen.getByRole("button", { name: "집계 조건 1 빼기" }));
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.click(within(screen.getByRole("group", { name: "집계 조건" })).getAllByRole("listitem")[0]!.querySelector("button")!);
    expect((screen.getByRole("textbox", { name: "집계 조건 1 기준값" }) as HTMLInputElement).value).toBe("0");
  });
});

describe("PivotConfigPanel — 필터가 결과를 거른다", () => {
  it("패널의 데이터 필터로 거르고 「실행」 하면 피벗 결과가 거른 행만 센다", async () => {
    const spec: PivotSpec = { axes: [[{ source: "channel" }], [{ source: "ordered_at", transform: "year_month" }]], values: [{ source: "amount", agg: "sum" }] };
    function Workspace() {
      const table = useKokoTable({ rows: SALES, columns: saleColumns });
      const [current, setCurrent] = useState(spec);
      const pivot = usePivot(table, current);
      return <>
        <PivotConfigPanel table={table} spec={current} onSpecChange={setCurrent} pivot={pivot} mode="manual" defaultFiltersOpen />
        <PivotView pivot={pivot} spec={current} table={table} />
      </>;
    }
    const { container } = render(<Workspace />);
    const grand = () => container.querySelector("[data-pivot-total]")?.lastElementChild?.textContent;
    await waitFor(() => expect(grand()).toBe("600"));
    const input = within(container.querySelector("[data-koko-pivot-filters]") as HTMLElement).getByRole("textbox");
    fireEvent.change(input, { target: { value: "쿠팡" } });
    // 실행 전에는 그대로
    expect(grand()).toBe("600");
    fireEvent.click(container.querySelector<HTMLButtonElement>("[data-koko-pivot-run]")!);
    await waitFor(() => expect(grand()).toBe("400"));
  });
});

describe("PivotConfigPanel — 영문 문구", () => {
  it("<KokoProvider labels={EN_LABELS}> 면 패널 문구가 영어다", () => {
    render(<KokoProvider labels={EN_LABELS}><Harness mode="manual" /></KokoProvider>);
    expect(screen.getByRole("region", { name: "Pivot settings" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "Rows" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Add to rows" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Swap rows and columns" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Remove 채널" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Reset" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Run" })).toBeTruthy();
  });
});

it("결과 열 조건을 추가한 뒤 집계 키를 바꾸고 축을 맞바꾸면 원래 열을 참조하는 항목만 빠진다", () => {
  const column = { region: 1 };
  const { result, run } = setup({
    ...BASE, axes: [BASE.axes[0], [{ source: "region" }]], columnOrder: [column],
    prioritySort: [{ valueKey: "amount_SUM", direction: "asc" }, { valueKey: "amount_SUM", direction: "desc", column }],
    valueFilters: [{ valueKey: "amount_SUM", column, operator: "top_pct", value: 10 }],
  });
  run(c => c.setValueAgg(0, "avg"));
  expect(result.current.spec.valueFilters?.[0].valueKey).toBe("amount_AVG");
  run(c => c.swap());
  expect(result.current.spec.prioritySort).toEqual([{ valueKey: "amount_AVG", direction: "asc" }]);
  expect(result.current.spec.valueFilters).toBeUndefined();
  expect(result.current.spec.columnOrder).toBeUndefined();
});

it("수동 초안의 열 조건은 중복 라벨 대신 원래 값을 쓰고 머리에서 바꾼 정렬만 반영한다", async () => {
  const onSpecChange = vi.fn();
  const spec: PivotSpec = {
    axes: [BASE.axes[0], [{ source: "region" }]],
    values: [...BASE.values, { source: "quantity", agg: "sum" }],
  };
  const result = runClientPivot([1, 2].map(region => ({ region, channel: "A", amount: 10, quantity: 3 })), spec);
  result.leafKeys.forEach(key => { result.leafLabels[key] = ["같은 이름"]; });
  const panel = (next: PivotSpec) => <PivotConfigPanel criteria fields={FIELDS} spec={next} result={result} onSpecChange={onSpecChange} mode="manual" />;
  const { rerender } = render(panel(spec));
  const choose = async (name: string, option: string) => {
    fireEvent.keyDown(screen.getByRole("combobox", { name }), { key: "ArrowDown" });
    fireEvent.keyDown(await screen.findByRole("option", { name: option }), { key: "Enter" });
  };
  const limit = (value: string) => fireEvent.change(screen.getByLabelText("집계 조건 1 기준값"), { target: { value } });
  add("집계 조건", "금액 합계");
  await choose("집계 조건 1 값", "수량 합계");
  await choose("집계 조건 1 열", "같은 이름 · [2]");
  await choose("집계 조건 1 비교", "하위 %");
  limit("101");
  expect(screen.getByLabelText("집계 조건 1 기준값").getAttribute("aria-invalid")).toBe("true");
  limit("25");
  rerender(panel({ ...spec, prioritySort: [{ valueKey: "quantity_SUM", direction: "asc" }] }));
  add("정렬", "금액 합계");
  fireEvent.click(button("금액 합계 내림차순"));
  fireEvent.click(button("정렬 2 위로"));
  expect(onSpecChange).not.toHaveBeenCalled();
  fireEvent.click(button("실행"));
  expect(onSpecChange.mock.lastCall![0]).toMatchObject({
    valueFilters: [{ valueKey: "quantity_SUM", column: { region: 2 }, operator: "bottom_pct", value: 25 }],
    prioritySort: [{ valueKey: "amount_SUM", direction: "desc" }, { valueKey: "quantity_SUM", direction: "asc" }],
  });
  // 특정 열 정렬 하나만 남겨도 그 열을 가리킨다
  await choose("정렬 1 열", "같은 이름 · [1]");
  fireEvent.click(button("정렬 2 빼기"));
  fireEvent.click(button("실행"));
  const only = onSpecChange.mock.lastCall![0];
  expect(only.prioritySort ?? [only.rowSort]).toMatchObject([{ valueKey: "amount_SUM", column: { region: 1 }, direction: "desc" }]);
  if (only.rowSort) expect(only.rowSort.leafKey).toBeDefined();
});

it("기간 비교는 연월 · 연도 축에서만 고른다", async () => {
  const onApply = vi.fn();
  render(<Harness criteria mode="manual" onApply={onApply} />);
  fireEvent.keyDown(screen.getByRole("combobox", { name: "기간 비교" }), { key: "ArrowDown" });
  fireEvent.keyDown(await screen.findByRole("option", { name: "전월 대비 %" }), { key: "Enter" });
  fireEvent.click(button("실행"));
  expect(onApply.mock.lastCall![0].compare).toEqual({ period: "month", mode: "pct" });
  fireEvent.click(button("주문일(연-월) 빼기"));
  expect(screen.queryByRole("combobox", { name: "기간 비교" })).toBeNull();
});
