'use client';
import { useEffect, useEffectEvent, useState } from "react";

/** 피벗을 직접 실행할지(`manual`), 입력이 바뀌면 자동 실행할지(`auto`) 정한다. */
export type PivotExecutionMode = "manual" | "auto";

/** `usePivotExecution`에 전달할 피벗 입력과 변경 감지 키, 초기 실행 방식 및 실행 허용 조건. */
export interface PivotExecutionOptions<T> {
  /** 이 피벗의 처음 실행 방식. 이후에는 사용자가 setMode로 바꾼다. */
  executionMode: PivotExecutionMode;
  /** 입력이 바뀔 때마다 새 객체로 교체한다. */
  input: T;
  /** 자료 버전·검색 조건·집계 명세를 구분한다. 표시할 값이나 합계 표시 여부는 제외한다. */
  key: string;
  /** 입력이 불완전하거나 실행할 수 없을 때는 예약과 수동 실행을 모두 막는다. */
  enabled?: boolean;
  /** 결과를 숨긴 동안에도 직접 실행할 수 있게 자동 실행만 잠시 멈춘다. */
  autoEnabled?: boolean;
}

/** 표에 넘길 결과를 만들기 전에, 실제로 계산하거나 요청할 입력을 고른다. */
export function usePivotExecution<T>({
  executionMode, input, key, enabled = true, autoEnabled = true,
}: PivotExecutionOptions<T>) {
  const [mode, setMode] = useState(executionMode);
  const [snapshot, setSnapshot] = useState(() =>
    enabled && autoEnabled && executionMode === "auto" ? { key, input } : undefined);
  const dirty = snapshot?.key !== key;
  function run() {
    if (enabled && dirty) setSnapshot({ key, input });
  }

  // 표시 설정 때문에 input만 교체되어도 예약 시각은 유지하고, 실행 직전의 입력을 읽는다.
  const runScheduled = useEffectEvent((scheduledKey: string) => {
    if (autoEnabled && mode === "auto" && scheduledKey === key) run();
  });
  useEffect(() => {
    if (mode !== "auto" || !enabled || !autoEnabled || !dirty) return;
    const timer = setTimeout(() => runScheduled(key), 350);
    return () => clearTimeout(timer);
  }, [mode, enabled, autoEnabled, dirty, key]);

  return { mode, setMode, executed: snapshot?.input, dirty, run };
}
