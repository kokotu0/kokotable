import { useMemo } from "react";
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { usePivotExecution, type PivotExecutionMode } from "kokotable/renderers/core";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function setup(executionMode: PivotExecutionMode, initialEnabled = true) {
  vi.useFakeTimers();
  const execute = vi.fn((input: { key: string; label: string }) => input.key);
  const hook = renderHook(({ key, label, enabled }) => {
    const execution = usePivotExecution({ executionMode, input: { key, label }, key, enabled });
    const { executed } = execution;
    const result = useMemo(() => executed && execute(executed), [executed]);
    return { ...execution, result };
  }, { initialProps: { key: "a", label: "가격", enabled: initialEnabled } });
  return {
    ...hook, execute,
    edit: (key: string, enabled = true, label = "가격") => hook.rerender({ key, label, enabled }),
  };
}

const advance = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

it("수동 피벗은 실행 전까지 계산하지 않고, 같은 입력의 표시만 바꾸면 다시 계산하지 않는다", () => {
  const { result, edit, execute } = setup("manual");
  edit("b");
  advance(1000);
  expect(execute).not.toHaveBeenCalled();
  expect(result.current.dirty).toBe(true);
  act(result.current.run);
  expect(result.current.result).toBe("b");
  edit("b", true, "면적");
  act(result.current.run);
  expect(result.current.dirty).toBe(false);
  edit("c");
  expect(result.current.result).toBe("b");
  expect(execute).toHaveBeenCalledTimes(1);
  edit("b");
  expect(result.current.dirty).toBe(false);
});

it("자동 피벗은 첫 입력과 변경이 끝난 뒤의 마지막 입력만 계산한다", () => {
  const { result, edit, execute } = setup("auto");
  expect(result.current.result).toBe("a");
  edit("b");
  advance(300);
  edit("c");
  advance(349);
  expect(execute).toHaveBeenCalledTimes(1);
  edit("c", true, "면적");
  advance(1);
  expect(execute).toHaveBeenCalledTimes(2);
  expect(result.current.executed).toEqual({ key: "c", label: "면적" });
  edit("d");
  act(() => result.current.setMode("manual"));
  advance(1000);
  expect(result.current.result).toBe("c");
  act(() => result.current.setMode("auto"));
  advance(350);
  expect(result.current.result).toBe("d");
  expect(execute).toHaveBeenCalledTimes(3);
});

it("잘못된 입력과 닫힌 화면은 예약을 취소하고 수동 실행도 막는다", () => {
  const { result, edit, execute, unmount } = setup("auto", false);
  act(result.current.run);
  expect(execute).not.toHaveBeenCalled();
  edit("b");
  advance(200);
  edit("b", false);
  advance(500);
  expect(execute).not.toHaveBeenCalled();
  edit("b");
  advance(350);
  expect(result.current.result).toBe("b");
  edit("c");
  unmount();
  expect(vi.getTimerCount()).toBe(0);
  expect(execute).toHaveBeenCalledTimes(1);
});

it("자동 실행만 멈추면 사용자가 직접 실행할 수 있다", () => {
  vi.useFakeTimers();
  const { result, rerender } = renderHook(({ key, autoEnabled }) =>
    usePivotExecution({ executionMode: "auto", input: key, key, autoEnabled }),
    { initialProps: { key: "a", autoEnabled: false } });
  advance(500);
  expect(result.current.executed).toBeUndefined();
  act(result.current.run);
  expect(result.current.executed).toBe("a");
  rerender({ key: "b", autoEnabled: true });
  advance(300);
  rerender({ key: "b", autoEnabled: false });
  advance(500);
  expect(result.current.executed).toBe("a");
  rerender({ key: "b", autoEnabled: true });
  advance(350);
  expect(result.current.executed).toBe("b");
});
