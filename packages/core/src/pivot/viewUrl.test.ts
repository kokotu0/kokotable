import { describe, expect, it } from "vitest";
import { decodePivotView, encodePivotView } from "./viewUrl";
import { pivotSpecAtDepth, type PivotSpec } from "./runClientPivot";

const b64 = (v: unknown) => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(v)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

describe("피벗 보기 링크 — 남이 만든 값", () => {
  it("돌려 읽으면 같다 — 축 지문도 실린다", () => {
    const view = { depth: { rows: 2 }, path: { rows: [{ value: "서울", label: "서울" }], columns: [] }, axes: "abc" };
    expect(decodePivotView(encodePivotView(view))).toEqual(view);
  });

  it("틀린 단계에서 끊는다 — 가운데를 빼고 뒤를 올리지 않는다", () => {
    expect(decodePivotView(b64({ pr: [["서울", "서울"], [{ x: 1 }, "?"], ["강남", "강남"]] }))!.path.rows)
      .toEqual([{ value: "서울", label: "서울" }]);
  });

  it("깊이는 1 이상 정수만, 모양이 틀리면 undefined", () => {
    expect(decodePivotView(b64({ r: 0, c: 1.5 }))!.depth).toEqual({});
    expect(decodePivotView("@@@")).toBeUndefined();
    expect(decodePivotView(b64([1, 2]))).toBeUndefined();
  });

  it("숫자가 아닌 깊이(NaN)는 축 전부로 본다 — 던지지 않는다", () => {
    const spec: PivotSpec = { axes: [[{ source: "a" }, { source: "b" }], [{ source: "c" }]], values: [{ agg: "sum", source: "x" }], depth: { rows: Number.NaN } };
    expect(pivotSpecAtDepth(spec).axes[0]).toHaveLength(2);
  });
});

it("링크의 통화와 소수 자리 0은 보존하고 형식이 틀린 통화는 제외한다", () => {
  const saved = (currency: string) => decodePivotView(b64({ s: { axes: [[{ source: "item" }], []],
    values: [{ source: "amount", agg: "sum", format: { currency, decimals: 0 } }] } }))?.spec?.values[0]?.format;
  expect(saved("USD")).toEqual({ currency: "USD", decimals: 0 });
  expect(saved("KRW")).toEqual({ currency: "KRW", decimals: 0 });
  expect(saved("invalid")).toEqual({ decimals: 0 });
});

it("링크로 받은 축과 값은 프리셋처럼 검사한다", () => {
  const spec = { axes: [[{ source: "a" }], []], values: [{ source: "x", agg: "sum" }] };
  expect(decodePivotView(b64({ s: { ...spec, path: { rows: ["x"] }, extra: "ignored" } }))?.spec).toEqual(spec);
  expect(decodePivotView(b64({ s: { ...spec, values: [] } }))?.spec).toBeUndefined();
});
