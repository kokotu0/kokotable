import { describe, expect, it } from "vitest";
import { act, renderHook } from "@testing-library/react";
import type { TableColumnDefs } from "../types/column";
import { useTableSearch } from "../state/useTableSearch";
import { startOptionsLoad } from "../columns/options";
import { load } from "../columns/props";
import { pruneCascadeValues, resolveCascadeOptions } from "./cascade";

interface Row {
  대분류: number | null;
  중분류: number | null;
  channel_type: number | null;
  channel: number | null;
}

/** 중분류 항목 — `parent` 가 대분류 값이다. 계층 체인은 고르기 목록에 쓰이는 덧붙은 칸이다 */
const MINOR_ITEMS = [
  { value: 11, label: "과일", parent: 1, ancestorChain: "식품 > 과일" },
  { value: 12, label: "채소", parent: 1 },
  { value: 21, label: "냉장고", parent: 2 },
];

/** 분류 계층: 대분류(1,2) → 중분류 */
const dependentColumns: TableColumnDefs<Row> = [
  {
    id: "대분류", header: "대분류",
    meta: {
      selectOptions: [
        { label: "전체", value: "_ALL_SELECTED" },
        { label: "식품", value: "1" },
        { label: "가전", value: "2" },
      ],
    },
    filter: { variant: "multiSelect" },
  },
  {
    id: "중분류", header: "중분류",
    meta: {
      selectOptions: [{ label: "전체", value: "_ALL_SELECTED" }],
      dependentFilter: { dependsOn: "대분류", items: MINOR_ITEMS },
    },
    filter: { variant: "multiSelect" },
  },
];

describe("resolveCascadeOptions — 분류 계층", () => {
  it("상위가 안 골라졌으면 하위는 비어 있다", () => {
    for (const filters of [[], [{ id: "대분류", value: [] }]]) {
      const options = resolveCascadeOptions(dependentColumns, filters);
      // "전체" 센티널만 남는다
      expect(options.get("중분류")).toEqual([{ label: "전체", value: "_ALL_SELECTED" }]);
    }
  });

  it("상위 선택으로 하위가 좁혀진다", () => {
    const options = resolveCascadeOptions(dependentColumns, [{ id: "대분류", value: ["1"] }]);
    expect(options.get("중분류")!.map((o) => o.value)).toEqual(["_ALL_SELECTED", "11", "12"]);
  });

  it("계층 체인이 있으면 라벨로 쓴다 — 같은 이름이 여럿일 때 구분된다", () => {
    const options = resolveCascadeOptions(dependentColumns, [{ id: "대분류", value: ["1"] }]);
    expect(options.get("중분류")!.map((o) => o.label)).toEqual(["전체", "식품 > 과일", "채소"]);
  });

  it("상위를 여럿 고르면 합집합", () => {
    const options = resolveCascadeOptions(dependentColumns, [{ id: "대분류", value: ["1", "2"] }]);
    expect(options.get("중분류")!.map((o) => o.value)).toEqual(["_ALL_SELECTED", "11", "12", "21"]);
  });

  it("전체 센티널만 골라도 상위 미선택으로 본다", () => {
    const options = resolveCascadeOptions(dependentColumns, [
      { id: "대분류", value: ["_ALL_SELECTED"] },
    ]);
    expect(options.get("중분류")).toEqual([{ label: "전체", value: "_ALL_SELECTED" }]);
  });
});

describe("다시 받는 중인 하위 목록", () => {
  it("옛 목록에 없는 값도 다른 조건을 고칠 때 지우지 않고, 새 목록이 온 뒤에는 그 목록으로 가린다", async () => {
    const answers = [
      async () => [{ value: 11, label: "과일", parent: 1 }],
      async () => [{ value: 11, label: "과일", parent: 1 }, { value: 12, label: "채소", parent: 1 }],
      () => Promise.reject(new Error("끊김")),
    ];
    const items = load(() => answers.shift()!());
    const columns = [
      dependentColumns[0]!, { ...dependentColumns[1]!, meta: { dependentFilter: { dependsOn: "대분류", items } } }, { id: "channel", header: "채널" },
    ] as TableColumnDefs<Row>;
    const reload = () => act(() => startOptionsLoad(items));
    const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve)); });
    reload();
    await settle();
    const { result } = renderHook(() => useTableSearch<Row>({
      columns, initial: { columnFilters: [{ id: "대분류", value: ["1"] }, { id: "중분류", value: ["12", "99"] }] },
    }));
    const minor = () => result.current.draft.columnFilters.find((filter) => filter.id === "중분류")?.value;
    reload();
    act(() => result.current.setFilter("channel", "7"));
    expect(minor()).toEqual(["12", "99"]);
    await settle();
    act(() => result.current.setFilter("channel", "8"));
    expect(minor()).toEqual(["12"]);
    // 다시 받기가 실패해 옛 목록만 있으면 지우지 않는다
    reload();
    await settle();
    act(() => result.current.setFilter("중분류", ["12", "13"]));
    expect(minor()).toEqual(["12", "13"]);
  });
});

describe("resolveCascadeOptions — 상위 값은 글자로 비교한다", () => {
  const channelColumns: TableColumnDefs<Row> = [
    { id: "channel_type", header: "채널 타입" },
    {
      id: "channel", header: "채널",
      meta: {
        dependentFilter: {
          dependsOn: "channel_type",
          items: [
            { value: "A1", label: "채널A-1", parent: "A" },
            { value: "71", label: "채널7-1", parent: 7 },
          ],
        },
      },
    },
  ];

  it("상위 값이 숫자가 아니어도 좁혀진다", () => {
    const options = resolveCascadeOptions(channelColumns, [{ id: "channel_type", value: ["A"] }]);
    expect(options.get("channel")).toEqual([{ label: "채널A-1", value: "A1" }]);
  });

  it("필터 값과 항목의 parent 가 타입이 달라도 글자가 같으면 같다", () => {
    const options = resolveCascadeOptions(channelColumns, [{ id: "channel_type", value: [7] }]);
    expect(options.get("channel")).toEqual([{ label: "채널7-1", value: "71" }]);
  });

  it("상위가 없으면 빈 목록이다", () => {
    expect(resolveCascadeOptions(channelColumns, []).get("channel")).toEqual([]);
  });
});

describe("pruneCascadeValues", () => {
  it("더 이상 고를 수 없는 하위 값을 걷어낸다 — 전부 무효면 필터 자체가 빠진다", () => {
    const filters = [
      { id: "대분류", value: ["2"] },
      { id: "중분류", value: ["11"] }, // 식품 하위인데 상위가 가전으로 바뀜
    ];
    const pruned = pruneCascadeValues(filters, resolveCascadeOptions(dependentColumns, filters));
    expect(pruned.map((f) => f.id)).toEqual(["대분류"]);
  });

  it("일부만 무효면 **그 값만** 걷어내고 조건은 남긴다", () => {
    const filters = [
      { id: "대분류", value: ["2"] },
      { id: "중분류", value: ["11", "21"] }, // 11 은 식품 하위(무효), 21 은 가전 하위(유효)
    ];
    const pruned = pruneCascadeValues(filters, resolveCascadeOptions(dependentColumns, filters));
    // 조건을 통째로 버리면 결과가 조용히 넓어진다 — 살아남은 값만 남겨야 화면과 조건이 일치한다
    expect(pruned).toEqual([{ id: "대분류", value: ["2"] }, { id: "중분류", value: ["21"] }]);
  });

  it("전부 유효하면 배열 참조까지 그대로 둔다", () => {
    const filters = [{ id: "대분류", value: ["2"] }, { id: "중분류", value: ["21"] }];
    expect(pruneCascadeValues(filters, resolveCascadeOptions(dependentColumns, filters))).toBe(filters);
  });

  it("유효하면 그대로 둔다", () => {
    const filters = [
      { id: "대분류", value: ["1"] },
      { id: "중분류", value: ["11"] },
    ];
    const pruned = pruneCascadeValues(filters, resolveCascadeOptions(dependentColumns, filters));
    expect(pruned).toHaveLength(2);
  });

  it("선택지가 비면 건너뛴다 — 선택지 로딩 중에 조건이 날아가면 안 된다", () => {
    const filters = [{ id: "중분류", value: ["11"] }];
    const options = new Map([["중분류", []]]);
    expect(pruneCascadeValues(filters, options)).toEqual(filters);
  });
});

describe("useTableSearch 와 연동", () => {
  it("하위 필터의 선택지가 상위 선택에 따라 줄어든다", () => {
    const { result } = renderHook(() => useTableSearch<Row>({ columns: dependentColumns }));

    let 중분류 = result.current.getFilterFields().find((f) => f.id === "중분류")!;
    expect(중분류.meta?.selectOptions?.map((o) => o.value)).toEqual(["_ALL_SELECTED"]);

    act(() => result.current.setFilter("대분류", ["1"]));
    중분류 = result.current.getFilterFields().find((f) => f.id === "중분류")!;
    expect(중분류.meta?.selectOptions?.map((o) => o.value)).toEqual(["_ALL_SELECTED", "11", "12"]);
  });

  it("상위를 바꾸면 무효해진 하위 값이 그 자리에서 지워진다", () => {
    const { result } = renderHook(() => useTableSearch<Row>({ columns: dependentColumns }));
    act(() => result.current.setFilter("대분류", ["1"]));
    act(() => result.current.setFilter("중분류", ["11"]));
    expect(result.current.draft.columnFilters).toHaveLength(2);

    act(() => result.current.setFilter("대분류", ["2"]));
    // effect 를 기다리지 않고 즉시 정리된다 — 그 사이 잘못된 조건으로 조회가 나가면 안 된다
    expect(result.current.draft.columnFilters.map((f) => f.id)).toEqual(["대분류"]);
  });

  it("여전히 유효한 하위 값은 유지된다", () => {
    const { result } = renderHook(() => useTableSearch<Row>({ columns: dependentColumns }));
    act(() => result.current.setFilter("대분류", ["1"]));
    act(() => result.current.setFilter("중분류", ["11"]));
    act(() => result.current.setFilter("대분류", ["1", "2"]));
    expect(result.current.draft.columnFilters.map((f) => f.id).sort()).toEqual(["대분류", "중분류"]);
  });
});
