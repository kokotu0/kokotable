'use client';
import { replaceable } from "../../replaceable";
import { Input, Popover, PopoverContent, PopoverTrigger, useVariants } from "../../ui";
import { cn } from "../../../renderers/core/src/elements/controls";
import { useRef, type CSSProperties } from "react";
import {
  monthGridDays,
  useDateField,
  useDateText,
  useMonthCalendar,
  usePopoverAnchor,
  useTableLabels,
  weekdayLabels,
} from "kokotable/renderers/core";
import { useSlotClass } from "../../kit";
import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon } from "../../icons";
import { RangeCalendar } from "./RangeCalendar";

function useCalendarTrigger() {
  const { buttonVariants } = useVariants();
  return cn(buttonVariants({ variant: "ghost", size: "icon" }), "size-7 shrink-0 text-muted-foreground");
}

// ── 달 하나 ──

interface MonthCalendarProps {
  month: Date;
  onMonthChange: (next: Date) => void;
  start: Date | null;
  end: Date | null;
  onPick: (date: Date) => void;
}

/** 달 하나 — 제목을 누르면 연 · 월 보기로 바뀐다(먼 날짜로 빨리 가려고) */
export const MonthCalendar = replaceable("MonthCalendar", function MonthCalendar({ month, onMonthChange, start, end, onPick }: MonthCalendarProps) {
  const calendarTrigger = useCalendarTrigger();
  const labels = useTableLabels();
  const cal = useMonthCalendar({ month, onMonthChange, picked: start });
  const days = monthGridDays({ month, start, end });
  const cellClass = (selected: boolean, isToday: boolean) => cn(
    "h-9 rounded-md text-sm hover:bg-accent hover:text-accent-foreground",
    selected && "bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground",
    isToday && !selected && "ring-1 ring-primary ring-inset",
  );
  return (
    <div className="w-[17.5rem] select-none">
      <div className="mb-1 flex items-center justify-between">
        <button type="button" aria-label={cal.prevLabel} onClick={() => cal.shift(-1)} className={calendarTrigger}>
          <ChevronLeftIcon />
        </button>
        <button
          type="button" aria-label={cal.titleAriaLabel} onClick={cal.cycleView}
          className="rounded-md px-2 py-0.5 text-sm font-medium hover:bg-accent"
        >
          {cal.title}
        </button>
        <button type="button" aria-label={cal.nextLabel} onClick={() => cal.shift(1)} className={calendarTrigger}>
          <ChevronRightIcon />
        </button>
      </div>
      {cal.view === "year" && (
        <div className="grid grid-cols-3 gap-1 py-1">
          {cal.years.map((cell) => (
            <button key={cell.key} type="button" aria-label={cell.ariaLabel} data-selected={cell.selected || undefined}
              onClick={cell.pick} className={cellClass(cell.selected, cell.isToday)}>
              {cell.key}
            </button>
          ))}
        </div>
      )}
      {cal.view === "month" && (
        <div className="grid grid-cols-3 gap-1 py-1">
          {cal.months.map((cell) => (
            <button key={cell.key} type="button" aria-label={cell.ariaLabel} data-selected={cell.selected || undefined}
              onClick={cell.pick} className={cellClass(cell.selected, cell.isToday)}>
              {cell.label}
            </button>
          ))}
        </div>
      )}
      {cal.view === "day" && (
        <div className="grid grid-cols-7">
          {weekdayLabels(labels.ui).map((w, i) => (
            <span key={i} className={cn("text-center text-xs leading-6 text-muted-foreground", i === 0 && "text-destructive", i === 6 && "text-primary")}>
              {w}
            </span>
          ))}
          {days.map((cell) => {
            if (cell.blank) return <span key={cell.key} className="h-9" />;
            return (
              <span
                key={cell.key}
                className={cn(
                  "flex h-9 items-center justify-center py-0.5",
                  (cell.between || (cell.edge && cell.spanning)) && "bg-accent",
                  cell.isStart && "rounded-l-full", cell.isEnd && "rounded-r-full",
                )}
              >
                <button
                  type="button" aria-label={cell.iso} data-selected={cell.edge || undefined} onClick={() => onPick(cell.date)}
                  className={cn(
                    "size-8 rounded-full text-sm hover:bg-accent",
                    cell.edge && "bg-primary text-primary-foreground hover:bg-primary/90",
                    cell.outside && !cell.edge && "text-muted-foreground/50",
                    cell.isToday && !cell.edge && "ring-1 ring-primary ring-inset",
                  )}
                >
                  {cell.day}
                </button>
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
});

// ── 글자 입력 ──

interface DateTextProps {
  value: string;
  onCommit: (next: string) => void;
  /** 날짜가 완성됐거나 칸이 비어 있을 때 Enter로 조회한다. */
  onEnter?: () => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  autoFocus?: boolean;
  style?: CSSProperties;
}

/** 날짜 글자 칸 — 숫자만 쳐도 `YYYY-MM-DD` 로 맞추고, 틀린 날짜는 확정하지 않는다 */
export const DateText = replaceable("DateText", function DateText({ value, onCommit, onEnter, placeholder = "YYYY-MM-DD", ariaLabel, className, autoFocus, style }: DateTextProps) {
  const date = useDateText({ value, onCommit });
  return (
    <Input
      className={cn("h-8 min-w-0 tabular-nums", className)} style={style}
      value={date.text} placeholder={placeholder} autoFocus={autoFocus}
      inputMode="numeric" maxLength={10} aria-label={ariaLabel} aria-invalid={date.error || undefined}
      data-koko-date-input=""
      onChange={(event) => date.onChange(event.target.value)}
      onFocus={date.onFocus}
      onBlur={date.onBlur}
      onKeyDown={(event) => {
        if (!onEnter || event.key !== "Enter" || event.nativeEvent.isComposing || event.keyCode === 229) return;
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat && !date.invalid) onEnter();
      }}
    />
  );
});

/** 날짜 하나 — 글자 칸 + 달력 단추 */
export const DateField = replaceable("DateField", function DateField({ value, onChange, onEnter, ariaLabel, className }: {
  value: string;
  onChange: (next: string) => void;
  ariaLabel?: string;
  className?: string;
  /** 날짜가 완성됐거나 칸이 비어 있을 때 Enter로 조회한다. */
  onEnter?: () => void;
}) {
  const calendarTrigger = useCalendarTrigger();
  const labels = useTableLabels();
  const popoverSlot = useSlotClass("filterPopover");
  const cal = useDateField({ value, onChange });
  const triggerRef = useRef<HTMLButtonElement>(null);
  return (
    <div className={cn("relative flex min-w-0 items-center", className)}>
      <DateText onEnter={onEnter} value={value} onCommit={onChange} ariaLabel={ariaLabel} className="pr-8" />
      <Popover open={cal.isOpen} onOpenChange={(open) => (open && triggerRef.current ? cal.openCalendar(triggerRef.current) : cal.close())}>
        <PopoverTrigger
          ref={triggerRef} aria-label={labels.ui.dateCalendarButton(ariaLabel)}
          className={cn(calendarTrigger, "absolute right-0.5")}
        >
          <CalendarIcon size={14} />
        </PopoverTrigger>
        <PopoverContent align="start" style={popoverSlot.style} className={popoverSlot("koko-filter-popover", "w-auto p-3")}>
          <MonthCalendar month={cal.month} onMonthChange={cal.setMonth} start={cal.selected} end={cal.selected} onPick={cal.pick} />
        </PopoverContent>
      </Popover>
    </div>
  );
});

// 숫자 열 자리와 양옆 여백·테두리를 확보하고, 감싸는 요소가 있는 입력도 같은 폭에서 줄바꿈한다.
const rangeStyle = { minWidth: "calc(12ch + 1.5rem)" };

/** 시작 ~ 끝 두 칸 + 기간 달력 단추 하나 — 칸마다 단추를 두면 좁은 열에서 글자가 잘린다 */
export const DateRangeField = replaceable("DateRangeField", function DateRangeField({ from, to, onChange, onEnter, closeOnSelect, className }: {
  from: string;
  to: string;
  onChange: (from: string, to: string) => void;
  closeOnSelect?: boolean;
  className?: string;
  /** 날짜가 완성됐거나 칸이 비어 있을 때 Enter로 조회한다. */
  onEnter?: () => void;
}) {
  const calendarTrigger = useCalendarTrigger();
  const labels = useTableLabels();
  const popoverSlot = useSlotClass("filterPopover");
  const popover = usePopoverAnchor();
  const triggerRef = useRef<HTMLButtonElement>(null);
  return (
    <div className={cn("flex min-w-0 flex-wrap items-center gap-1", className)}>
      <div className="flex-1 text-sm" style={rangeStyle}>
        <DateText onEnter={onEnter} value={from} onCommit={(v) => onChange(v, to)} ariaLabel={labels.ui.dateFrom} className="px-2" style={rangeStyle} />
      </div>
      <span className="text-muted-foreground">~</span>
      <div className="flex-1 text-sm" style={rangeStyle}>
        <DateText onEnter={onEnter} value={to} onCommit={(v) => onChange(from, v)} ariaLabel={labels.ui.dateTo} className="px-2" style={rangeStyle} />
      </div>
      <Popover open={popover.isOpen} onOpenChange={(open) => (open ? popover.open(triggerRef.current) : popover.close())}>
        <PopoverTrigger
          ref={triggerRef} aria-label={labels.ui.dateRangeCalendar}
          className={calendarTrigger}
        >
          <CalendarIcon size={14} />
        </PopoverTrigger>
        <PopoverContent align="end" style={popoverSlot.style} className={popoverSlot("koko-filter-popover", "w-auto overflow-hidden p-0")}>
          <RangeCalendar from={from} to={to} onChange={onChange} closeOnSelect={closeOnSelect} onDone={popover.close} />
        </PopoverContent>
      </Popover>
    </div>
  );
});
