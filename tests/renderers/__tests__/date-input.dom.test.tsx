// 날짜 입력 — 숫자 8자리 자동 포맷 + 달력 팝오버. 브라우저 기본 date input 을 쓰지 않는다
import { describe, expect, it, vi } from "vitest";

/**
 * 이 파일은 달력 전체를 그린다 — 열 때마다 열세 달치 날짜 단추 수백 개다.
 * 로컬에서는 한 건에 0.6~1.7초이고 CI 러너에서는 그 몇 배라, 기본 5초를 넘긴다.
 * 느린 것은 테스트가 아니라 jsdom 에서 큰 나무를 그리는 값이므로 시간만 늘려 준다.
 */
vi.setConfig({ testTimeout: 30_000 });
import { act, fireEvent, render, renderHook, screen, within } from "@testing-library/react";
import { useState } from "react";
import { DateField, DateRangeField } from "../../../packages/renderers/core/src/view/filter/inputs/DateInput";
import { formatDateDigits, parseDateString, quickRanges, toDateString, useRangeCalendar } from "kokotable/renderers/core";
import { DateFilterInput } from "../../../packages/renderers/core/src/view/filter/inputs/DateFilterInput";
import { configureTableDefaults, getTableDefaults } from "../../../packages/core/src/defaults";
import { matchDate, resolvePeriod, type FilterField } from "kokotable/engine";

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
  it("빠른 기간은 구체 날짜 쌍이다", () => {
    const q = quickRanges(new Date(2026, 8, 7)); // 2026-09-07 (월)
    const of = (id: string) => q.find((x) => x.id === id)!.range.map(toDateString);
    expect(of("today")).toEqual(["2026-09-07", "2026-09-07"]);
    expect(of("thisMonth")).toEqual(["2026-09-01", "2026-09-30"]);
    expect(of("lastMonth")).toEqual(["2026-08-01", "2026-08-31"]);
    expect(of("last7days")).toEqual(["2026-09-01", "2026-09-07"]);
  });
  it("빠른 기간과 기간 필터의 같은 이름은 같은 범위다 — '이번 주' 는 둘 다 월요일부터", () => {
    // 일요일: 주를 일요일부터 세면 다음 주로 넘어간다
    const now = new Date(2026, 8, 13);
    for (const { id, range } of quickRanges(now)) {
      const [start, end] = resolvePeriod(id, now)!;
      expect([id, ...range.map(toDateString)]).toEqual([id, toDateString(start), toDateString(new Date(end.getTime() - 1))]);
    }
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

  it("머리를 누르면 월 → 연으로 올라가고, 고르면 연 → 월 → 일로 내려온다", () => {
    const onChange = vi.fn();
    render(<DateField value="2026-03-10" onChange={onChange} ariaLabel="주문일" />);
    fireEvent.click(screen.getByRole("button", { name: "주문일 달력" }));
    fireEvent.click(screen.getByRole("button", { name: /2026년 3월 — 눌러서 달 고르기/ }));
    // 칠하는 칸은 고른 값(3월)이다 — 보고 있는 해를 넘기면 칠한 칸이 없다
    expect(screen.getByRole("button", { name: "2026년 3월" }).dataset.selected).toBe("true");
    // 월 단계: 화살표는 한 해씩
    fireEvent.click(screen.getByRole("button", { name: "다음 해" }));
    expect(screen.getByText("2027년")).toBeTruthy();
    expect(screen.getByRole("button", { name: "2027년 3월" }).dataset.selected).toBeUndefined();
    fireEvent.click(screen.getByRole("button", { name: /2027년 — 눌러서 연도 고르기/ }));
    expect(screen.getByText("2016 ~ 2027")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "2024년" }));
    fireEvent.click(screen.getByRole("button", { name: "2024년 7월" }));
    fireEvent.click(screen.getByRole("button", { name: "2024-07-15" }));
    expect(onChange).toHaveBeenCalledWith("2024-07-15");
  });
});

describe("DateRangeField — 세 단위가 같은 규칙", () => {
  const openCal = (from = "2026-03-01", to = "") => {
    const onChange = vi.fn();
    const { container } = render(<DateRangeField from={from} to={to} onChange={onChange} />);
    fireEvent.click(container.querySelector('button[aria-label*="달력"]')!);
    return onChange;
  };
  const nav = () => screen.getAllByRole("button", { name: /^(연도|월|일)$/ }).map((b) => b.getAttribute("aria-label"));

  it("첫 클릭은 시작만 잡는다 — 끝은 비워 둔다", () => {
    const onChange = openCal();
    fireEvent.click(screen.getByRole("button", { name: "2026-03-10" }));
    expect(onChange).toHaveBeenCalledWith("2026-03-10", "");
  });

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

  it("길잡이는 왼쪽이 올라가고 오른쪽이 내려간다 — 수가 짝이 맞는다", () => {
    openCal();
    expect(nav()).toEqual(["연도", "월"]);                 // 일 보기: 위로 둘
    fireEvent.click(screen.getByRole("button", { name: "월" }));
    expect(nav()).toEqual(["연도", "일"]);                 // 월 보기: 위 하나 · 아래 하나
    fireEvent.click(screen.getByRole("button", { name: "연도" }));
    expect(nav()).toEqual(["월", "일"]);                   // 연 보기: 아래 둘
  });

  it("날짜 옆 × 가 열린 범위를 만든다 — 따로 모드를 고르지 않는다", () => {
    const onChange = openCal("2026-03-01", "2026-03-31");
    fireEvent.click(screen.getByRole("button", { name: "종료일 없애기" }));
    expect(onChange).toHaveBeenCalledWith("2026-03-01", "");
    onChange.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "시작일 없애기" }));
    expect(onChange).toHaveBeenCalledWith("", "2026-03-31");
  });

  it("빈 쪽은 '처음부터 / 끝까지' 로 적힌다", () => {
    openCal("", "2026-03-31");
    expect(screen.getByText("처음부터")).toBeTruthy();
    openCal("2026-03-01", "");
    expect(screen.getAllByText("끝까지").length).toBeGreaterThan(0);
  });

  /**
   * 요약 띠에는 "지우기" 를 두지 않는다 — 날짜마다 붙은 × 가 그쪽을 비운다.
   * 넷에 지우기까지 넣으면 280px 안에서 넘쳐 **종료일과 그 × 가 잘렸다**(저장소 사용자가 잡았다).
   */
  it("요약 띠가 넘치지 않는다 — 조작은 날짜마다의 × 뿐이다", () => {
    const { container } = render(<DateRangeField from="2025-01-01" to="2025-11-30" onChange={vi.fn()} />);
    fireEvent.click(screen.getAllByRole("button", { name: /달력/ })[0]!);
    expect(screen.queryByRole("button", { name: "지우기" })).toBeNull();
    expect(screen.getByRole("button", { name: "시작일 없애기" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "종료일 없애기" })).toBeTruthy();
    // 두 날짜가 온전히 들어 있다 — 잘리지 않는다
    expect(screen.getByRole("button", { name: "시작일 고르기" }).textContent).toBe("2025-01-01");
    expect(screen.getByRole("button", { name: "종료일 고르기" }).textContent).toBe("2025-11-30");
    void container;
  });

  it("빠른 기간 칩이 범위를 한 번에 채운다", () => {
    const onChange = openCal("", "");
    fireEvent.click(screen.getByText("오늘"));
    const today = toDateString(new Date());
    expect(onChange).toHaveBeenCalledWith(today, today);
  });

  it("다 고르면 닫힌다 — closeOnSelect 로 끌 수 있다", () => {
    const stay = vi.fn();
    function Live({ close }: { close?: boolean }) {
      const [[f, t], set] = useState<[string, string]>(["2026-03-01", ""]);
      return <DateRangeField from={f} to={t} closeOnSelect={close} onChange={(a, b) => { stay(a, b); set([a, b]); }} />;
    }
    const open = () => fireEvent.click(screen.getAllByRole("button", { name: /달력/ })[0]!);
    const shown = () => !!screen.queryByRole("button", { name: "시작일 고르기" });

    const a = render(<Live />);
    open();
    fireEvent.click(screen.getByRole("button", { name: "2026-03-10" }));
    fireEvent.click(screen.getByRole("button", { name: "2026-03-20" }));
    expect(shown()).toBe(true);                   // 기본은 **안 닫는다** — 바로 고쳐 잡을 수 있어야 한다
    a.unmount();

    render(<Live close />);
    open();
    fireEvent.click(screen.getByRole("button", { name: "2026-03-10" }));
    fireEvent.click(screen.getByRole("button", { name: "2026-03-20" }));
    expect(shown()).toBe(false);                  // 켜면 다 고른 순간 닫는다
  });

  /**
   * 요약의 날짜를 누르면 그 자리로 가면서 **그쪽만 바꿀 차례**가 된다.
   * 다음 한 번의 클릭이 그 끝만 옮기고 반대쪽은 그대로 둔다.
   */
  it("한쪽만 다시 잡는다 — 시작을 누르고 고르면 시작만 바뀐다", () => {
    const seen = vi.fn();
    function Live() {
      const [[f, t], set] = useState<[string, string]>(["2026-03-10", "2026-03-20"]);
      return <DateRangeField from={f} to={t} onChange={(a, b) => { seen(a, b); set([a, b]); }} />;
    }
    render(<Live />);
    fireEvent.click(screen.getAllByRole("button", { name: /달력/ })[0]!);
    fireEvent.click(screen.getByRole("button", { name: "시작일 고르기" }));
    fireEvent.click(screen.getByRole("button", { name: "2026-03-05" }));
    expect(seen).toHaveBeenLastCalledWith("2026-03-05", "2026-03-20");   // 끝은 그대로
  });

  it("끝쪽도 마찬가지다 — 끝을 누르고 고르면 끝만 바뀐다", () => {
    const seen = vi.fn();
    function Live() {
      const [[f, t], set] = useState<[string, string]>(["2026-03-10", "2026-03-20"]);
      return <DateRangeField from={f} to={t} onChange={(a, b) => { seen(a, b); set([a, b]); }} />;
    }
    render(<Live />);
    fireEvent.click(screen.getAllByRole("button", { name: /달력/ })[0]!);
    fireEvent.click(screen.getByRole("button", { name: "종료일 고르기" }));
    fireEvent.click(screen.getByRole("button", { name: "2026-03-28" }));
    expect(seen).toHaveBeenLastCalledWith("2026-03-10", "2026-03-28");   // 시작은 그대로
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

  it("앱 기본값으로도 켤 수 있다 — 표마다 안 달아도 된다", () => {
    const before = getTableDefaults();
    try {
      configureTableDefaults({ dateCloseOnSelect: true });
      function Live() {
        const [[f, t], set] = useState<[string, string]>(["2026-03-01", ""]);
        return <DateRangeField from={f} to={t} onChange={(a, b) => set([a, b])} />;
      }
      render(<Live />);
      fireEvent.click(screen.getAllByRole("button", { name: /달력/ })[0]!);
      fireEvent.click(screen.getByRole("button", { name: "2026-03-10" }));
      fireEvent.click(screen.getByRole("button", { name: "2026-03-20" }));
      expect(screen.queryByRole("button", { name: "시작일 고르기" })).toBeNull();
    } finally {
      configureTableDefaults({ dateCloseOnSelect: before.dateCloseOnSelect });
    }
  });

  /**
   * 다 비어 있을 때도 **어느 쪽을 줄지** 고를 수 있어야 한다 (저장소 사용자 요청).
   * 요약의 빈 칸을 누르면 그쪽을 고를 차례가 되고, 한 번 누르면 그쪽만 채워진다.
   */
  it("비어 있을 때 시작만 줄 수 있다", () => {
    const seen = vi.fn();
    function Live() {
      const [[f, t], set] = useState<[string, string]>(["", ""]);
      return <DateRangeField from={f} to={t} onChange={(a, b) => { seen(a, b); set([a, b]); }} />;
    }
    render(<Live />);
    fireEvent.click(screen.getAllByRole("button", { name: /달력/ })[0]!);
    fireEvent.click(screen.getByRole("button", { name: "시작일 고르기" }));
    fireEvent.click(screen.getByRole("button", { name: `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}-15` }));
    const [a, b] = seen.mock.calls.at(-1)!;
    expect(a).toMatch(/-15$/);
    expect(b).toBe("");                       // 끝은 비운 채로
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

  it("고를 차례인 쪽은 '시작일 / 종료일' 로 적힌다 — 열린 범위(처음부터·끝까지)와 다르다", () => {
    render(<DateRangeField from="" to="" onChange={vi.fn()} />);
    fireEvent.click(screen.getAllByRole("button", { name: /달력/ })[0]!);
    expect(screen.getByRole("button", { name: "시작일 고르기" }).textContent).toBe("처음부터");
    fireEvent.click(screen.getByRole("button", { name: "시작일 고르기" }));
    expect(screen.getByRole("button", { name: "시작일 고르기" }).textContent).toBe("시작일");
  });

  /** 눌러서 들어간 상태는 같은 자리를 눌러 나올 수 있어야 한다 — 값을 안 건드리고 빠지는 길. */
  it("고르는 중에 그 칸을 다시 누르면 그만둔다", () => {
    const onChange = vi.fn();
    render(<DateRangeField from="" to="" onChange={onChange} />);
    fireEvent.click(screen.getAllByRole("button", { name: /달력/ })[0]!);
    const endChip = () => screen.getByRole("button", { name: "종료일 고르기" });
    expect(endChip().textContent).toBe("끝까지");

    fireEvent.click(endChip());
    expect(endChip().textContent).toBe("종료일");       // 고를 차례다
    fireEvent.click(endChip());
    expect(endChip().textContent).toBe("끝까지");       // 그만뒀다 — 열린 범위로 돌아온다
    expect(onChange).not.toHaveBeenCalled();           // 값은 안 건드린다

    const startChip = () => screen.getByRole("button", { name: "시작일 고르기" });
    fireEvent.click(startChip());
    expect(startChip().textContent).toBe("시작일");
    fireEvent.click(startChip());
    expect(startChip().textContent).toBe("처음부터");
    expect(onChange).not.toHaveBeenCalled();
  });

  /** 그만둔 뒤 날짜를 찍으면 한쪽만 고르기가 아니라 보통의 두 번 클릭으로 돌아가야 한다. */
  it("그만둔 뒤의 클릭은 다시 보통의 두 번 클릭이다", () => {
    const onChange = vi.fn();
    render(<DateRangeField from="" to="" onChange={onChange} />);
    fireEvent.click(screen.getAllByRole("button", { name: /달력/ })[0]!);
    fireEvent.click(screen.getByRole("button", { name: "종료일 고르기" }));
    fireEvent.click(screen.getByRole("button", { name: "종료일 고르기" }));   // 그만둠

    const today = new Date();
    const ym = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
    fireEvent.click(screen.getByRole("button", { name: `${ym}-10` }));
    expect(onChange).toHaveBeenLastCalledWith(`${ym}-10`, "");               // 시작만
    fireEvent.click(screen.getByRole("button", { name: `${ym}-20` }));
    expect(onChange).toHaveBeenLastCalledWith(`${ym}-10`, `${ym}-20`);
  });

  /**
   * 한 번만 찍은 것은 "시작일만 정해진 열린 범위" 라는 **쓸 수 있는 값**이다.
   * 그래서 끝 칸은 계속 "끝까지" 이고(재촉하지 않는다) 계속 눌린다 —
   * 두 번째 날을 찍든 그 칸을 누르든 종료일을 고를 차례로 간다.
   */
  it("첫 날을 찍어도 끝 칸은 '끝까지' 그대로이고 그대로 눌린다", () => {
    const seen: Array<[string, string]> = [];
    function Live() {
      const [[f, t], set] = useState<[string, string]>(["", ""]);
      return <DateRangeField from={f} to={t} onChange={(a, b) => { seen.push([a, b]); set([a, b]); }} />;
    }
    render(<Live />);
    fireEvent.click(screen.getAllByRole("button", { name: /달력/ })[0]!);
    const endChip = () => screen.getByRole("button", { name: "종료일 고르기" }) as HTMLButtonElement;

    const today = new Date();
    const ym = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
    fireEvent.click(screen.getByRole("button", { name: `${ym}-10` }));
    expect(seen.at(-1)).toEqual([`${ym}-10`, ""]);          // 시작만 — 끝은 비워 둔다
    expect(endChip().textContent).toBe("끝까지");           // 재촉하지 않는다
    expect(endChip().disabled).toBe(false);                 // 그리고 눌린다

    fireEvent.click(endChip());
    expect(endChip().textContent).toBe("종료일");            // 그냥 고를 차례가 된다
    fireEvent.click(screen.getByRole("button", { name: `${ym}-20` }));
    expect(seen.at(-1)).toEqual([`${ym}-10`, `${ym}-20`]);  // 시작은 그대로 두고 끝만
  });

  it("텍스트 칸에 직접 쳐도 같은 값이 된다", () => {
    const onChange = vi.fn();
    render(<DateRangeField from="" to="2026-01-31" onChange={onChange} />);
    fireEvent.change(screen.getByRole("textbox", { name: "시작일" }), { target: { value: "20260101" } });
    expect(onChange).toHaveBeenCalledWith("2026-01-01", "2026-01-31");
  });

  it("세 보기 모두 블록으로 이어 붙는다 — 한 군데만 고정 격자가 아니다", () => {
    const { container } = render(<DateRangeField from="2026-03-01" to="" onChange={vi.fn()} />);
    fireEvent.click(screen.getAllByRole("button", { name: /달력/ })[0]!);
    const blocks = () => container.ownerDocument.querySelectorAll("[data-block]").length;
    expect(blocks()).toBeGreaterThan(1);
    fireEvent.click(screen.getByRole("button", { name: "월" }));
    expect(blocks()).toBeGreaterThan(1);
    fireEvent.click(screen.getByRole("button", { name: "연도" }));
    expect(blocks()).toBeGreaterThan(1);
  });
});

describe("DateFilterInput 이 새 입력을 쓴다", () => {
  it("'비어 있음' 은 날짜 칸 대신 안내만 둔다", () => {
    render(<DateFilterInput field={field("isEmpty", undefined)} />);
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByText("비어 있는 값만")).toBeTruthy();
  });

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

  it("범위 두 칸은 날짜 하나가 다 보이는 폭(10ch)보다 좁아지지 않는다 — 끝 글자가 달력 아이콘에 붙어 잘리지 않게", () => {
    render(<DateFilterInput field={field("betweenInclusive", ["2026-11-01", "2026-11-30"])} />);
    const inputs = Array.from(document.querySelectorAll<HTMLInputElement>("input[data-koko-date-input]"));
    expect(inputs).toHaveLength(2);
    for (const input of inputs) {
      expect(input.style.minWidth).toContain("12ch");
      expect(input.style.minWidth).toContain("1.5rem");
      expect(input.closest(".flex-wrap")).toBeTruthy();
    }
  });

  it("한 칸 날짜(표 칸 편집기도 쓰는 DateField)는 폭을 묶지 않는다 — 좁은 칸에서 줄어들 수 있게", () => {
    render(<DateField value="2026-11-30" onChange={vi.fn()} ariaLabel="주문일" />);
    expect(document.querySelector<HTMLInputElement>("input[data-koko-date-input]")!.style.minWidth).toBe("");
  });

  it("단일 연산자는 한 칸", () => {
    const onChange = vi.fn();
    render(<DateFilterInput field={field("equals", "", onChange)} />);
    const inputs = document.querySelectorAll("input[data-koko-date-input]");
    expect(inputs.length).toBe(1);
    fireEvent.change(within(document.body).getByRole("textbox", { name: "주문일" }), { target: { value: "20260215" } });
    expect(onChange).toHaveBeenCalledWith("2026-02-15");
  });
});
