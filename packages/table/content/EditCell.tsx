'use client';
import { replaceable } from "../replaceable";
import { Input } from "../ui";
import { cn } from "../../renderers/core/src/elements/controls";
import type { RendererAppearance } from "kokotable/renderers/core";
// 칸 편집기 — 글자 · 숫자 · 고르기(목록 · 칩 · 단추) · 참거짓 · 날짜(시각). 확정 · 취소 규칙은 kokotable/renderers/core.
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import type { RowData } from "@tanstack/react-table";
import { useDateEditInput, useEditInput, useTableLabels, type CellEditorProps } from "kokotable/renderers/core";
import { SingleSelect } from "../kit";

/** 편집할 셀, 시작 값과 확정·취소 처리기. */
export type EditCellProps<T extends RowData> = CellEditorProps<T>;

function DateEdit({ value, withTime, onCommit, onCancel, autoFocus, persistent, cancelUnchanged, draft, inputProps, className, style }: RendererAppearance & {
  value: unknown; withTime: boolean; onCommit: (value: unknown) => void; onCancel?: () => void;
  autoFocus: boolean; persistent: boolean;
  /** 칸 편집이면 바뀌지 않은 채 나갈 때 취소 — 줄 편집은 칸 사이 초점 이동에 줄이 닫히지 않게 끈다 */
  cancelUnchanged: boolean;
  draft?: CellEditorProps<unknown>["draft"];
  /** 열의 `edit.inputProps` — 편집 창은 여기에 이름표와 잇는 id 를 싣는다 */
  inputProps?: Record<string, unknown>;
}) {
  const labels = useTableLabels();
  const { boxRef, date, time, setTime, commit, invalidDate, invalidTime, onDateChange, onKeyDown } = useDateEditInput({
    value, withTime, onCommit, onCancel, autoFocus, persistent, cancelUnchanged, draft,
  });
  return (
    <div
      ref={boxRef}
      // 좁은 셀에서는 시각을 아랫줄로 내린다 — 한 줄에 두면 날짜가 눌려 보이지 않는다
      style={style} className={cn("flex flex-wrap items-center gap-1", className)}
      onKeyDown={onKeyDown}
      // 행 누름(선택 · 상세 펼침)으로 번지지 않게 — 글자 입력과 같다
      onClick={(event) => event.stopPropagation()}
      onBlur={(event) => {
        // 날짜 · 시각 두 입력 사이를 오가는 초점은 칸 안의 일이다
        const next = event.relatedTarget instanceof Element ? event.relatedTarget : null;
        if (next && event.currentTarget.contains(next)) return;
        commit();
      }}
    >
      <Input
        type="date"
        aria-label={labels.ui.editDateInput}
        value={date}
        aria-invalid={invalidDate || undefined}
        onChange={(event) => onDateChange(event.target.value)}
        className={cn("h-7 min-w-0 grow basis-32 px-1.5", invalidDate && "border-destructive!")}
        {...inputProps}
      />
      {withTime && (
        <Input
          type="time"
          aria-label={labels.ui.editTimeInput}
          value={time}
          aria-invalid={invalidTime || undefined}
          onChange={(event) => setTime(event.target.value)}
          className={cn("h-7 min-w-0 grow basis-24 px-1.5", invalidTime && "border-destructive!")}
        />
      )}
    </div>
  );
}

/** 칩 · 단추 고르기의 틀 — Escape 취소, 바깥 누름 취소(칸 편집), 열릴 때 고른 항목에 초점 */
function ChoiceFrame({ label, autoFocus, cancelOnClickAway, onCancel, children }: {
  label: string; autoFocus: boolean; cancelOnClickAway: boolean; onCancel?: () => void; children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // 줄 편집에서는 글자 칸의 autoFocus 를 뺏지 않는다
    if (!autoFocus || !cancelOnClickAway) return;
    const root = box.current;
    const target = root?.querySelector<HTMLElement>("[aria-pressed='true']") ?? root?.querySelector<HTMLElement>("button");
    target?.focus();
  }, [autoFocus, cancelOnClickAway]);
  useEffect(() => {
    if (!cancelOnClickAway || !onCancel) return;
    const onDown = (event: PointerEvent) => {
      if (box.current && event.target instanceof Node && !box.current.contains(event.target)) onCancel();
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
  }, [cancelOnClickAway, onCancel]);
  return (
    <div
      ref={box}
      role="group" aria-label={label}
      className="flex flex-wrap gap-1"
      onKeyDown={(event: KeyboardEvent<HTMLDivElement>) => {
        // 머리 정렬 같은 위의 단축키로 번지지 않게
        event.stopPropagation();
        if (event.key === "Escape") { event.preventDefault(); onCancel?.(); }
      }}
    >
      {children}
    </div>
  );
}

/** 창 안으로 돌아온 칸은 보이는 자리 밖일 수 있다 — `autoFocus` 는 거기까지 화면을 끌고 간다 */
const focusInPlace = (input: HTMLInputElement | null) => input?.focus({ preventScroll: true });

/** 열의 편집 규칙에 따라 값을 입력하고 확정하거나 취소한다. */
export const EditCell = replaceable("EditCell", function EditCell<T extends RowData>({
  spec, value, row, onCommit, onCancel, autoFocus = true, persistent = false, cancelOnClickAway = false, draft,
  className, style,
}: EditCellProps<T> & RendererAppearance) {
  const labels = useTableLabels();
  const input = useEditInput({ spec, value, row, onCommit, onCancel, persistent, cancelOnClickAway, draft });
  const { local, setLocal, select } = input;
  /** 치던 글이 남은 채 다시 그려진 칸인가 */
  const [resumed] = useState(() => autoFocus && !!draft?.read());
  const extra = (spec.inputProps ?? {}) as Record<string, unknown>;

  if (spec.kind === "boolean") {
    return (
      <button
        type="button"
        role="switch" style={style}
        aria-checked={input.checked}
        aria-label={labels.ui.editToggle}
        onClick={(event) => { event.stopPropagation(); input.toggle(!input.checked); }}
        onKeyDown={input.onCancelKey}
        className={cn(
          "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border border-transparent transition-colors",
          "focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
          input.checked ? "bg-primary" : "bg-input", className,
        )}
        {...extra}
      >
        <span className={cn("block size-4 rounded-full bg-background shadow transition-transform", input.checked ? "translate-x-4" : "translate-x-0")} />
      </button>
    );
  }

  if (spec.kind === "date" || spec.kind === "datetime") {
    return (
      <DateEdit className={className} style={style}
        value={value} withTime={spec.kind === "datetime"} onCommit={onCommit} onCancel={onCancel}
        autoFocus={autoFocus} persistent={persistent} cancelUnchanged={cancelOnClickAway} draft={draft} inputProps={extra}
      />
    );
  }

  if (spec.kind === "select") {
    const options = input.options;
    if (spec.variant === "chip" || spec.variant === "button") {
      const chip = spec.variant === "chip";
      return (
        <ChoiceFrame label={String(extra["aria-label"] ?? labels.ui.editSelect)} autoFocus={autoFocus} cancelOnClickAway={cancelOnClickAway} onCancel={onCancel}>
          {options.map((option) => {
            const on = local === option.value;
            return (
              <button
                key={option.value} style={style}
                type="button"
                aria-pressed={on}
                onClick={(event) => { event.stopPropagation(); select(option.value); }}
                className={cn(
                  "inline-flex h-6 items-center border px-2 text-xs transition-colors",
                  chip ? "rounded-full" : "rounded-md",
                  on ? "border-primary bg-primary text-primary-foreground" : "border-input bg-background hover:bg-accent", className,
                )}
              >
                {option.label}
              </button>
            );
          })}
        </ChoiceFrame>
      );
    }
    return (
      <span className="block min-w-0" onClick={event => event.stopPropagation()} onKeyDown={input.onCancelKey}>
        <SingleSelect label={labels.ui.editSelect} value={local} items={options} onValueChange={select}
          triggerProps={{ autoFocus, ...extra }} style={style} className={cn("h-7 w-full", className)} />
      </span>
    );
  }

  return (
    <Input
      autoFocus={autoFocus && !resumed}
      ref={resumed ? focusInPlace : undefined}
      type={input.inputType}
      aria-label={labels.ui.editInput}
      value={local}
      aria-invalid={input.invalid || undefined}
      onChange={(event) => setLocal(event.target.value)}
      onBlur={input.commit}
      onKeyDown={input.onKeyDown}
      onClick={(event) => event.stopPropagation()}
      style={style} className={cn("h-7 px-1.5", input.invalid && "border-destructive!", className)}
      {...extra}
    />
  );
});
