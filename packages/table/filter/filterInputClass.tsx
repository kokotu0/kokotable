'use client';
import { useMemo } from "react";
import { useTableDefaults, type RendererState } from "kokotable/renderers/core";
import { useSlotClass, useTableSlots } from "../kit";

/** 필터 입력 자리의 class — `useSlotClass` 의 기본 class 뒤에 입력칸의 모양(`variant`)과 크기(`size`)를 얹는다. 키트와 앱의 class 가 그 뒤에 온다. */
export function useFilterInputClass(state?: RendererState) {
  const defaults = useTableDefaults().filterInput;
  const overrides = useTableSlots()?.filterInput;
  const variant = overrides?.variant ?? defaults?.variant ?? "outlined";
  const size = overrides?.size ?? defaults?.size ?? "small";
  const slot = useSlotClass("filterInput", state);
  return useMemo(() => Object.assign(
    (hookClassName: string | undefined, ...base: Array<string | false | null | undefined>) =>
      slot(hookClassName, ...base,
        // 모양은 글자 칸(input)과 입력칸처럼 보이는 선택 단추(.koko-field)에 함께 건다 — 한 필터 줄에 밑줄 칸과 상자 칸이 섞이지 않게.
        // MUI 선택 상자는 테두리를 안쪽 fieldset 이 그리므로 그것도 같이 깎는다. MUI 자신의 스타일은 층 밖이라 `!` 로만 이긴다
        variant === "outlined" && "koko-outlined [&_:is(input,.koko-field)]:border [&_:is(input,.koko-field)]:rounded-md",
        variant === "filled" && "koko-filled [&_:is(input,.koko-field)]:bg-muted",
        variant === "standard" && "koko-standard [&_:is(input,.koko-field)]:border-x-0 [&_:is(input,.koko-field)]:border-t-0 [&_:is(input,.koko-field)]:rounded-none [&_.koko-field>fieldset]:rounded-none! [&_.koko-field>fieldset]:border-x-0! [&_.koko-field>fieldset]:border-t-0!",
        size === "medium" && "koko-medium [&_input]:h-10",
        size === "small" && "koko-small [&_input]:h-8"),
    { style: slot.style },
  ), [slot, variant, size]);
}
