/**
 * 통합 열(`cascade({ levels })`)의 그룹 방식 — 요청 grouping 을 단계 필드로 펴고(단계별 · 하나로),
 * 단계 필드 그룹 값을 통합 열 선택지 라벨로 보인다. 저장된 상태는 통합 열에만 받는다.
 */
import { describe, expect, it } from "vitest";
import { defineColumns } from "../columns/defineColumns";
import { cascade, type GroupProp } from "../columns/props";
import { createLabelResolver } from "../columns/labels";
import { sanitizeSearchState } from "../state/sanitizeSearchState";
import { cascadeGroupLabels, cascadeGroupLevels, cascadeLeafAmbiguous, expandCascadeGrouping } from "./cascade";
import { applyGroupingTransform, groupingTransformName, isGroupingTransform } from "./transforms";
import { applyTransform } from "../pivot/transforms";
import { groupCascadeOf, groupTransformOf, groupTransformOptionsOf } from "../columns/read";

type Row = { region: string; city: string; status: string; amount: number };
const columns = defineColumns<Row>([
  {
    type: "text", key: "region", header: "지역", group: true,
    options: cascade({
      levels: ["region", "city"],
      items: [
        { value: "경북", label: "경상북도" },
        { value: "서울", label: "서울특별시" },
        { value: "안동시", label: "안동시", parent: "경북" },
        { value: "송파구", label: "송파구", parent: "서울" },
      ],
    }),
  },
  { type: "text", key: "status", header: "상태", group: true },
]);
const levels = cascadeGroupLevels(columns);

describe("expandCascadeGrouping", () => {
  it("단계별은 통합 열을 단계 필드 모두로, 하나로는 가장 깊은 필드 하나로 편다", () => {
    expect(levels.get("region")).toEqual(["region", "city"]);
    expect(expandCascadeGrouping(["status", "region"], levels)).toEqual(["status", "region", "city"]);
    expect(expandCascadeGrouping(["region", "status"], levels, { region: "leaf" })).toEqual(["city", "status"]);
  });

  it("통합 열이 없으면 같은 참조를 돌려준다", () => {
    const grouping = ["status"];
    expect(expandCascadeGrouping(grouping, levels)).toBe(grouping);
  });
});

describe("cascadeGroupLabels", () => {
  const base = createLabelResolver(columns);

  it("단계별은 단계마다 선택지 라벨", () => {
    const labelOf = cascadeGroupLabels(base, columns, ["region"]);
    expect(labelOf("region", "경북")).toBe("경상북도");
    expect(labelOf("city", "안동시")).toBe("안동시");
  });

  it("하나로는 조상 라벨을 이어 한 경로로", () => {
    const labelOf = cascadeGroupLabels(base, columns, ["region"], { region: "leaf" });
    expect(labelOf("city", "안동시")).toBe("경상북도 / 안동시");
    expect(labelOf("city", "송파구")).toBe("서울특별시 / 송파구");
  });
});

describe("groupingCascade 저장 상태", () => {
  it("통합 열의 알려진 방식만 남긴다", () => {
    const safe = sanitizeSearchState(
      { groupingCascade: { region: "leaf", status: "leaf", city: "levels", bogus: "x" } } as never, columns,
    );
    expect(safe.groupingCascade).toEqual({ region: "leaf" });
    expect(sanitizeSearchState({ groupingCascade: { region: "flat" } } as never, columns).groupingCascade).toBeUndefined();
  });
});

describe("열 기본 묶는 방식 · 직접 정한 단위", () => {
  it("group: { cascade, transforms } 는 메타로 남는다", () => {
    const column = defineColumns<Row>([{
      type: "number", key: "amount", header: "금액", group: { transforms: ["range:5000", "range_10k"], transform: "range:5000" },
    }])[0]!;
    expect(groupTransformOptionsOf(column)).toEqual(["range:5000", "range_10k"]);
    const region = defineColumns<Row>([{
      type: "text", key: "region", header: "지역", group: { cascade: "leaf" },
      options: cascade({ levels: ["region", "city"], items: [{ value: "경북", label: "경상북도" }] }),
    }])[0]!;
    expect(groupCascadeOf(region)).toBe("leaf");
  });
});

describe("숫자 열의 단위는 적은 것만 고른다", () => {
  const amountOf = (group: GroupProp) => defineColumns<Row>([{ type: "number", key: "amount", header: "금액", group }])[0]!;

  it("적지 않으면 선택지가 없고, 기본 단위만 적으면 그것뿐이다", () => {
    expect(groupTransformOptionsOf(amountOf(true))).toEqual([]);
    expect(groupTransformOptionsOf(amountOf({ transform: "range:5000" }))).toEqual(["range:5000"]);
  });

  it("전에 저장한 단위는 선택지에 없어도 살리고, 목록을 적은 열은 그 목록만 받는다", () => {
    const saved = { grouping: ["amount"], groupingTransforms: { amount: "range_10k" } };
    expect(sanitizeSearchState(saved, [amountOf(true)])).toEqual(saved);
    expect(sanitizeSearchState(saved, [amountOf({ transforms: ["range_1m"] })]).groupingTransforms).toBeUndefined();
  });
});

describe("날짜 단위 — 묶기 year_month 와 피벗 month 는 다른 뜻", () => {
  it("year_month 는 해를 담은 달력 구간이고, 피벗의 주기 값 month 는 묶기 단위로 받지 않는다", () => {
    expect(applyGroupingTransform("2025-01-15", "year_month")).not.toBe(applyGroupingTransform("2026-01-15", "year_month"));
    expect(applyTransform("2025-01-15", "month").value).toBe(applyTransform("2026-01-15", "month").value);
    expect(isGroupingTransform("month")).toBe(false);
    expect(isGroupingTransform("quarter")).toBe(false);
  });
});

describe("range:<N>", () => {
  it("range:N 은 N 단위 구간의 아래 끝", () => {
    expect(applyGroupingTransform(4200, "range:2000")).toBe(4000);
    expect(isGroupingTransform("range:0")).toBe(false);
    expect(groupingTransformName("range:50000")).toBe("5만");
  });

  it("없어진 단위로 저장한 열만 묶기에서 빼고 원래 값으로 대체하지 않는다", () => {
    const removed = "quantile:4";
    expect(isGroupingTransform(removed)).toBe(false);
    expect(() => applyGroupingTransform(100, removed as never)).toThrow("지원하지 않는 그룹 단위");
    const amount = defineColumns<Row>([{ type: "number", key: "amount", header: "금액", group: { transform: "range_10k" } }])[0]!;
    const old = { grouping: ["amount", "status"], groupingTransforms: { amount: removed } };
    expect(sanitizeSearchState(old, [...columns, amount])).toEqual({ grouping: ["status"] });
    expect(sanitizeSearchState({ ...old, grouping: ["amount"] })).toEqual({ grouping: [] });
    expect(sanitizeSearchState({
      grouping: ["amount", "day", "price"],
      groupingTransforms: { amount: removed, day: "year_month", price: "range:5000" },
    })).toEqual({ grouping: ["day", "price"], groupingTransforms: { day: "year_month", price: "range:5000" } });
  });
});

describe("시 · 분 · 초 · 그대로 없음", () => {
  it("시각 글자 앞부분을 공백으로 이어 쓴다", () => {
    expect(applyGroupingTransform("2026-02-01T00:00:01", "hour")).toBe("2026-02-01 00");
    expect(applyGroupingTransform("2026-02-01T00:00:01.123", "minute")).toBe("2026-02-01 00:00");
    expect(applyGroupingTransform("2026-02-01 00:00:01", "second")).toBe("2026-02-01 00:00:01");
  });

  it("날짜 열은 정하지 않아도 기본 단위가 date — 원래 값으로 묶지 않는다", () => {
    const date = defineColumns<Row>([{ type: "date", key: "city", header: "날짜", group: true }])[0]!;
    expect(groupTransformOf(date)).toBe("date");
    expect(groupTransformOf(defineColumns<Row>([{ type: "number", key: "amount", header: "수량", group: true }])[0]!)).toBeUndefined();
  });
});

describe("리뷰 반영 — 기본 단위 끄기 · 목록 · 시간대 · 숫자 아닌 값 · 하나로 금지", () => {
  it("group: { transform: null } 이면 날짜 열도 원래 값으로 묶는다", () => {
    const raw = defineColumns<Row>([{ type: "date", key: "city", header: "날짜", group: { transform: null } }])[0]!;
    expect(groupTransformOf(raw)).toBeUndefined();
  });

  it("기본 단위가 고를 목록에 없으면 앞에 붙는다", () => {
    const date = defineColumns<Row>([{ type: "date", key: "city", header: "날짜", group: { transforms: ["year_month", "year"] } }])[0]!;
    expect(groupTransformOptionsOf(date)).toEqual(["date", "year_month", "year"]);
    const amount = defineColumns<Row>([{ type: "number", key: "amount", header: "금액", group: { transform: "range:5000" } }])[0]!;
    expect(groupTransformOptionsOf(amount)[0]).toBe("range:5000");
  });

  it("Date · 밀리초 · 시간대 붙은 글자는 로컬 시각으로 읽는다(TZ=Asia/Seoul)", () => {
    expect(applyGroupingTransform("2026-06-30T15:30:00.000Z", "date")).toBe("2026-07-01");
    expect(applyGroupingTransform(new Date(2026, 0, 2, 3).getTime(), "hour")).toBe("2026-01-02 03");
    expect(applyGroupingTransform("2026-06-30T15:30:00", "date")).toBe("2026-06-30");
  });

  it("공백 · 불리언 · 날짜는 수가 아니라 구간에서 빈 그룹", () => {
    expect(applyGroupingTransform(" ", "range:10")).toBeNull();
    expect(applyGroupingTransform(true, "range:10")).toBeNull();
  });

  it("다른 부모 아래 같은 이름이 있으면 하나로를 쓰지 않는다", () => {
    expect(cascadeLeafAmbiguous(columns[0]!)).toBe(false);
    const dup = defineColumns<Row>([{
      type: "text", key: "region", header: "지역", group: true,
      options: cascade({
        levels: ["region", "city"],
        items: [
          { value: "서울", label: "서울" }, { value: "부산", label: "부산" },
          { value: "중구", label: "중구", parent: "서울" }, { value: "중구", label: "중구", parent: "부산" },
        ],
      }),
    }])[0]!;
    expect(cascadeLeafAmbiguous(dup)).toBe(true);
  });
});
