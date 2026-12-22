import { beforeEach, describe, expect, it } from "vitest";
import { act, renderHook } from "@testing-library/react";
import type { TableColumnDefs } from "../types/column";
import { useTableSearch } from "./useTableSearch";
import {
  useUrlSync, readUrlSearchState, encodeUrlSearchState, decodeUrlSearchState,
} from "./useUrlSync";
import { useSearchHistory } from "./useSearchHistory";

interface Row {
  customer: string;
}

const columns: TableColumnDefs<Row> = [{ id: "customer", header: "거래처" }];

describe("useUrlSync — 조건 3", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/list");
  });

  it("적용된 조건이 URL 에 실린다", () => {
    const { result } = renderHook(() => {
      const search = useTableSearch<Row>({ columns });
      useUrlSync(search);
      return search;
    });

    act(() => {
      result.current.setFilter("customer", "도담");
      result.current.apply();
    });

    const restored = readUrlSearchState();
    expect(restored?.columnFilters).toEqual([{ id: "customer", value: "도담" }]);
  });

  it("URL 에서 읽은 값을 초기 조건으로 넘길 수 있다 (렌더 중 호출 없음)", () => {
    const { result: writer } = renderHook(() => {
      const search = useTableSearch<Row>({ columns });
      useUrlSync(search);
      return search;
    });
    act(() => {
      writer.current.setFilter("customer", "무진");
      writer.current.apply();
    });

    const { result: reader } = renderHook(() =>
      useTableSearch<Row>({ columns, initial: readUrlSearchState() }),
    );
    expect(reader.current.params.columnFilters).toEqual([{ id: "customer", value: "무진" }]);
  });

  it("enabled: false 면 URL 을 건드리지 않는다", () => {
    const { result } = renderHook(() => {
      const search = useTableSearch<Row>({ columns });
      useUrlSync(search, { enabled: false });
      return search;
    });
    act(() => {
      result.current.setFilter("customer", "도담");
      result.current.apply();
    });
    expect(readUrlSearchState()).toBeUndefined();
  });

  it("한글 값도 왕복한다 (btoa 는 non-Latin1 에서 터진다)", () => {
    const { result } = renderHook(() => {
      const search = useTableSearch<Row>({ columns });
      useUrlSync(search);
      return search;
    });
    act(() => {
      result.current.setFilter("customer", "도담상사 ∨ 무진");
      result.current.apply();
    });
    expect(readUrlSearchState()?.columnFilters).toEqual([
      { id: "customer", value: "도담상사 ∨ 무진" },
    ]);
  });
});

describe("useSearchHistory", () => {
  const setup = () =>
    renderHook(() => {
      const search = useTableSearch<Row>({ columns });
      const history = useSearchHistory(search);
      return { search, history };
    });

  it("적용할 때마다 쌓인다", () => {
    const { result } = setup();
    expect(result.current.history.size).toBe(1);
    act(() => {
      result.current.search.setFilter("customer", "A");
      result.current.search.apply();
    });
    expect(result.current.history.size).toBe(2);
    expect(result.current.history.canGoBack).toBe(true);
    expect(result.current.history.canGoForward).toBe(false);
  });

  it("뒤로 가면 이전 조건이 복원된다", () => {
    const { result } = setup();
    act(() => {
      result.current.search.setFilter("customer", "A");
      result.current.search.apply();
    });
    act(() => result.current.history.back());
    expect(result.current.search.params.columnFilters).toEqual([]);
    expect(result.current.history.canGoForward).toBe(true);
  });

  it("앞으로 가면 다시 복원된다", () => {
    const { result } = setup();
    act(() => {
      result.current.search.setFilter("customer", "A");
      result.current.search.apply();
    });
    act(() => result.current.history.back());
    act(() => result.current.history.forward());
    expect(result.current.search.params.columnFilters).toEqual([{ id: "customer", value: "A" }]);
  });

  it("뒤로 간 뒤 새 조건을 적용하면 앞쪽이 잘린다", () => {
    const { result } = setup();
    act(() => {
      result.current.search.setFilter("customer", "A");
      result.current.search.apply();
    });
    act(() => {
      result.current.search.setFilter("customer", "B");
      result.current.search.apply();
    });
    act(() => result.current.history.back());
    act(() => {
      result.current.search.setFilter("customer", "C");
      result.current.search.apply();
    });
    expect(result.current.history.canGoForward).toBe(false);
    expect(result.current.history.size).toBe(3);
  });

  it("히스토리 이동 자체는 기록되지 않는다", () => {
    const { result } = setup();
    act(() => {
      result.current.search.setFilter("customer", "A");
      result.current.search.apply();
    });
    const sizeBefore = result.current.history.size;
    act(() => result.current.history.back());
    expect(result.current.history.size).toBe(sizeBefore);
  });
});

describe("encodeUrlSearchState / decodeUrlSearchState", () => {
  it("useUrlSync 가 URL 에 쓰는 값과 같은 문자열을 만든다 (한글 포함)", () => {
    window.history.replaceState(null, "", "/list");
    const { result } = renderHook(() => {
      const search = useTableSearch<Row>({ columns });
      useUrlSync(search);
      return search;
    });
    act(() => {
      result.current.setFilter("customer", "도담 상사");
      result.current.apply();
    });
    const written = new URL(window.location.href).searchParams.get("tp");
    // useUrlSync 는 필터 값을 kind codec 에 거쳐 싣는다 — 같은 문자열은 columns 를 줘야 나온다
    expect(written).toBe(encodeUrlSearchState(result.current.params, columns));
    expect(decodeUrlSearchState(written!)).toEqual(result.current.params);
  });

  it("URL-safe 문자만 쓴다 (+ / = 없음)", () => {
    const encoded = encodeUrlSearchState({ columnFilters: [{ id: "customer", value: "a?b&c=d>>>" }] });
    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeUrlSearchState(encoded)?.columnFilters).toEqual([{ id: "customer", value: "a?b&c=d>>>" }]);
  });

  it("koko 인코딩이 아니면 undefined (구 포맷 폴백은 readUrlSearchState 몫)", () => {
    expect(decodeUrlSearchState("not-base64!!")).toBeUndefined();
  });
});
