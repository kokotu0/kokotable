// 날짜 입력 — 숫자 8자리 자동 포맷 + 달력 팝오버. 브라우저 기본 date input 을 쓰지 않는다
import { describe, expect, it, vi } from "vitest";

/**
 * 이 파일은 달력 전체를 그린다 — 열 때마다 열세 달치 날짜 단추 수백 개다.
 * 로컬에서는 한 건에 0.6~1.7초이고 CI 러너에서는 그 몇 배라, 기본 5초를 넘긴다.
 * 느린 것은 테스트가 아니라 jsdom 에서 큰 나무를 그리는 값이므로 시간만 늘려 준다.
 */
vi.setConfig({ testTimeout: 30_000 });
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { useState } from "react";
import { describeLabelsFromUi } from "../../packages/renderers/core/src/searchSummary";
import { DateField, DateRangeField } from "../../packages/table/filter/inputs/DateInput";
import {
  formatDateDigits, KokoHeadlessProvider, mergeLabels, DEFAULT_LABELS, parseDateString, quickRanges, toDateString,
  useDateFilter, useRangeCalendar,
} from "kokotable/renderers/core";
import { DateFilterInput } from "../../packages/table/filter/inputs/DateFilterInput";
import { matchDate, PERIODS, type FilterField } from "kokotable/engine";

describe("포맷·파싱", () => {
  it("숫자만 남겨 YYYY-MM-DD 로", () => {
    expect(formatDateDigits("20260102")).toBe("2026-01-02");
    expect(formatDateDigits("2026-0")).toBe("2026-0");
    expect(formatDateDigits("2026ab01")).toBe("2026-01");
    expect(formatDateDigits("202601021234")).toBe("2026-01-02");
  });
  it("달력에 없는 날은 null", () => {
    expect(parseDateString("2026-13-40")).toBeNull();
    expect(parseDateString("2026-02-29")).toBeNull();
    expect(toDateString(parseDateString("2024-02-29")!)).toBe("2024-02-29");
  });
  it.each([[23, "2026-12-21", "2026-12-27"], [20, "2026-12-14", "2026-12-20"]])(
    "12월 %i일의 빠른 기간은 같은 이름의 기간 조건(inPeriod)과 같은 날을 담는다", (day, monday, sunday) => {
      const now = new Date(2026, 11, day, 15);
      const q = quickRanges(now);
      expect(q.map((x) => x.id)).toEqual(["today", "yesterday", "thisWeek", "thisMonth", "lastMonth", "last7days", "last30days"]);
      expect(q.find((x) => x.id === "thisWeek")!.range.map(toDateString)).toEqual([monday, sunday]);
      for (const { id, range: [from, to] } of q) {
        expect(matchDate(toDateString(from), id, "inPeriod", now), id).toBe(true);
        expect(matchDate(toDateString(to), id, "inPeriod", now), id).toBe(true);
        expect(matchDate(toDateString(new Date(from.getFullYear(), from.getMonth(), from.getDate() - 1)), id, "inPeriod", now), id).toBe(false);
        expect(matchDate(toDateString(new Date(to.getFullYear(), to.getMonth(), to.getDate() + 1)), id, "inPeriod", now), id).toBe(false);
      }
    });
});

describe("빠른 기간 — 날이 바뀌는 자리", () => {
  it("서머타임이 자정에 시작하는 날에도 '이번 주' 단추와 기간 조건이 같은 날을 담는다", () => {
    const original = process.env.TZ;
    process.env.TZ = "America/Santiago";
    try {
      const sunday = new Date(2026, 8, 6, 12); // 이날 00:00 은 없고 01:00 에 시작한다
      expect(new Date(2026, 8, 6).getHours()).toBe(1);
      const [from, to] = quickRanges(sunday).find((x) => x.id === "thisWeek")!.range.map(toDateString);
      expect([from, to]).toEqual(["2026-08-31", "2026-09-06"]);
      const picked = (day: string) => [matchDate(day, "thisWeek", "inPeriod", sunday), matchDate(day, [from, to], "betweenInclusive")];
      expect(picked("2026-08-31")).toEqual([true, true]);
      expect(picked("2026-09-06")).toEqual([true, true]);
      expect(picked("2026-09-07")).toEqual([false, false]);
    } finally {
      process.env.TZ = original;
    }
  });

  it("달력을 열어 둔 채 일요일 자정을 넘기면 새 주를 고른다", () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 20, 23, 59, 58), toFake: ["Date"] });
    try {
      const onChange = vi.fn();
      const { result, rerender } = renderHook(({ from, to }) => useRangeCalendar({ from, to, onChange }), { initialProps: { from: "", to: "" } });
      const thisWeek = () => result.current.quick.find((q) => q.id === "thisWeek")!;
      vi.setSystemTime(new Date(2026, 11, 21, 0, 0, 5));
      act(() => thisWeek().pick());
      expect(onChange).toHaveBeenLastCalledWith("2026-12-21", "2026-12-27");
      rerender({ from: "2026-12-21", to: "2026-12-27" });
      expect(thisWeek().active).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("DateField", () => {
  it("8자리를 치면 포맷되고 완성됐을 때만 commit 된다", () => {
    const onChange = vi.fn();
    render(<DateField value="" onChange={onChange} ariaLabel="주문일" />);
    const input = screen.getByRole("textbox", { name: "주문일" }) as HTMLInputElement;
    expect(input.getAttribute("type")).not.toBe("date");
    fireEvent.change(input, { target: { value: "202601" } });
    expect(input.value).toBe("2026-01");
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: "20260115" } });
    expect(input.value).toBe("2026-01-15");
    expect(onChange).toHaveBeenLastCalledWith("2026-01-15");
    fireEvent.change(input, { target: { value: "" } });
    expect(onChange).toHaveBeenLastCalledWith("");
  });

  it("2026-13-40 같은 값은 commit 하지 않고 blur 시 원래 값으로 돌아간다", () => {
    const onChange = vi.fn();
    render(<DateField value="2026-01-01" onChange={onChange} ariaLabel="주문일" />);
    const input = screen.getByRole("textbox", { name: "주문일" }) as HTMLInputElement;
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "20261340" } });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.blur(input);
    expect(input.value).toBe("2026-01-01");
  });

  it("달력 아이콘 → 팝오버에서 날짜를 고르면 commit 되고 닫힌다", () => {
    const onChange = vi.fn();
    render(<DateField value="2026-03-10" onChange={onChange} ariaLabel="주문일" />);
    fireEvent.click(screen.getByRole("button", { name: "주문일 달력" }));
    expect(screen.getByText("2026년 3월")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "2026-03-20" }));
    expect(onChange).toHaveBeenCalledWith("2026-03-20");
  });
});

describe("DateRangeField", () => {
  const openCal = (from: string, to: string) => {
    const onChange = vi.fn();
    const { container } = render(<DateRangeField from={from} to={to} onChange={onChange} />);
    fireEvent.click(container.querySelector('button[aria-label*="달력"]')!);
    return onChange;
  };

  it("두 번째 클릭이 끝을 정한다 — 앞 날짜를 나중에 눌러도 정렬된다", () => {
    const onChange = vi.fn();
    function Live() {
      const [[f, t], set] = useState<[string, string]>(["2026-03-01", ""]);
      return <DateRangeField from={f} to={t} onChange={(a, b) => { onChange(a, b); set([a, b]); }} />;
    }
    render(<Live />);
    fireEvent.click(screen.getAllByRole("button", { name: /달력/ })[0]!);
    fireEvent.click(screen.getByRole("button", { name: "2026-03-20" }));
    fireEvent.click(screen.getByRole("button", { name: "2026-03-05" }));
    expect(onChange).toHaveBeenLastCalledWith("2026-03-05", "2026-03-20");
  });

  it("월 칸도 같은 규칙이다 — 두 달을 누르면 그 사이가 범위", () => {
    const onChange = vi.fn();
    function Live() {
      const [[f, t], set] = useState<[string, string]>(["2026-03-01", "2026-03-31"]);
      return <DateRangeField from={f} to={t} onChange={(a, b) => { onChange(a, b); set([a, b]); }} />;
    }
    render(<Live />);
    fireEvent.click(screen.getAllByRole("button", { name: /달력/ })[0]!);
    fireEvent.click(screen.getByRole("button", { name: "월" }));            // 월 보기로
    fireEvent.click(screen.getByRole("button", { name: "2026년 3월" }));
    fireEvent.click(screen.getByRole("button", { name: "2026년 7월" }));
    expect(onChange).toHaveBeenLastCalledWith("2026-03-01", "2026-07-31");
  });

  it("날짜 옆 × 가 열린 범위를 만든다 — 따로 모드를 고르지 않는다", () => {
    const onChange = openCal("2026-03-01", "2026-03-31");
    fireEvent.click(screen.getByRole("button", { name: "종료일 없애기" }));
    expect(onChange).toHaveBeenCalledWith("2026-03-01", "");
    onChange.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "시작일 없애기" }));
    expect(onChange).toHaveBeenCalledWith("", "2026-03-31");
  });

  it("한쪽만 바꾸다 뒤집히면 둘을 맞바꾼다", () => {
    const seen = vi.fn();
    function Live() {
      const [[f, t], set] = useState<[string, string]>(["2026-03-10", "2026-03-20"]);
      return <DateRangeField from={f} to={t} onChange={(a, b) => { seen(a, b); set([a, b]); }} />;
    }
    render(<Live />);
    fireEvent.click(screen.getAllByRole("button", { name: /달력/ })[0]!);
    fireEvent.click(screen.getByRole("button", { name: "시작일 고르기" }));
    fireEvent.click(screen.getByRole("button", { name: "2026-03-25" }));  // 끝보다 뒤
    expect(seen).toHaveBeenLastCalledWith("2026-03-20", "2026-03-25");
  });

  it("비어 있을 때 끝만 줄 수 있다", () => {
    const seen = vi.fn();
    function Live() {
      const [[f, t], set] = useState<[string, string]>(["", ""]);
      return <DateRangeField from={f} to={t} onChange={(a, b) => { seen(a, b); set([a, b]); }} />;
    }
    render(<Live />);
    fireEvent.click(screen.getAllByRole("button", { name: /달력/ })[0]!);
    fireEvent.click(screen.getByRole("button", { name: "종료일 고르기" }));
    fireEvent.click(screen.getByRole("button", { name: `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}-15` }));
    const [a, b] = seen.mock.calls.at(-1)!;
    expect(a).toBe("");                       // 시작은 비운 채로
    expect(b).toMatch(/-15$/);
  });

  it("텍스트 칸에 직접 쳐도 같은 값이 된다", () => {
    const onChange = vi.fn();
    render(<DateRangeField from="" to="2026-01-31" onChange={onChange} />);
    fireEvent.change(screen.getByRole("textbox", { name: "시작일" }), { target: { value: "20260101" } });
    expect(onChange).toHaveBeenCalledWith("2026-01-01", "2026-01-31");
  });
});

describe("DateFilterInput 이 새 입력을 쓴다", () => {
  const field = (operator: string, value: unknown, onChange = vi.fn()): FilterField => ({
    id: "ordered_at", header: "주문일", variant: "date", operator: operator as never, operatorOptions: ["betweenInclusive", "equals"] as never,
    value, onChange, onOperatorChange: vi.fn(), meta: {},
  } as unknown as FilterField);

  it.each(["betweenInclusive", "equals"])("%s에서 완성된 날짜만 Enter로 확정한다", (operator) => {
    const applyOnEnter = vi.fn();
    render(<DateFilterInput field={{ ...field(operator, undefined), applyOnEnter }} />);
    const input = screen.getAllByRole("textbox")[0]!;
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "20260229" } });
    fireEvent.keyDown(input, { key: "Enter" });
    fireEvent.change(input, { target: { value: "20260228" } });
    fireEvent.keyDown(input, { key: "Enter", isComposing: true });
    expect(fireEvent.keyDown(input, { key: "Tab" })).toBe(true);
    expect(applyOnEnter).not.toHaveBeenCalled();
    expect(fireEvent.keyDown(input, { key: "Enter" })).toBe(false);
    expect(applyOnEnter).toHaveBeenCalledOnce();
  });

  it("범위 연산자는 시작·종료 두 칸(달력 아이콘 포함), 기본 date input 없음", () => {
    const onChange = vi.fn();
    render(<DateFilterInput field={field("betweenInclusive", ["2026-01-01", null], onChange)} />);
    expect(document.querySelectorAll('input[type="date"]').length).toBe(0);
    expect(document.querySelectorAll("input[data-koko-date-input]").length).toBe(2);
    fireEvent.change(screen.getByRole("textbox", { name: "종료일" }), { target: { value: "20260131" } });
    expect(onChange).toHaveBeenCalledWith(["2026-01-01", "2026-01-31"]);
  });
});

it("앱이 PERIODS 에 더한 기간은 걸려 있을 때 이름으로 보이고, 고르는 목록에는 걸려 있을 때만 나온다", () => {
  PERIODS.past2weeks = (now) => [now, now];
  try {
    const labels = { ui: { periodNames: { past2weeks: "최근 2주" } } };
    const shown = (value: unknown) => {
      const field = { id: "day", header: "주문일", operator: "inPeriod", value, onChange: () => {} } as unknown as FilterField;
      const { result } = renderHook(() => useDateFilter(field), { wrapper: ({ children }) => <KokoHeadlessProvider labels={labels}>{children}</KokoHeadlessProvider> });
      return [result.current.periodToken, result.current.periodTokens.find((choice) => choice.value === "past2weeks")?.label];
    };
    expect(shown("past2weeks")).toEqual(["past2weeks", "최근 2주"]);
    expect(shown("today")).toEqual(["today", undefined]);
    expect(shown("모름")).toEqual(["", undefined]);
    const { periods } = describeLabelsFromUi(mergeLabels(DEFAULT_LABELS, labels).ui);
    expect([periods?.past2weeks, periods?.thisMonth]).toEqual(["최근 2주", "이번 달"]);
  } finally {
    delete PERIODS.past2weeks;
  }
});
