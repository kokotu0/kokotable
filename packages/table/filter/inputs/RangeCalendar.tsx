'use client';
import { replaceable } from "../../replaceable";
import { cn } from "../../../renderers/core/src/elements/controls";
import { useMemo, type ReactElement } from "react";
import { useRangeCalendar, type RangeCalendarBlock, type RangePeriodCell } from "kokotable/renderers/core";
import { ChevronLeftIcon, ChevronRightIcon, XIcon } from "../../icons";

// ── 기간 달력 ──

/** 날짜 범위와 시작·종료일 선택 처리기. */
export interface RangeCalendarProps {
  from: string;
  to: string;
  onChange: (from: string, to: string) => void;
  onDone?: () => void;
  closeOnSelect?: boolean;
  className?: string;
}

const ghost = "inline-flex h-6.5 items-center gap-0.5 rounded-md px-1.5 text-xs whitespace-nowrap hover:bg-accent disabled:cursor-default";

/**
 * 기간 달력 — 일 · 월 · 연 보기가 이어 붙어 흐르고, 위 띠는 고른 두 끝, 아래 줄은 지름길이다.
 * 스크롤 위치 · 보기 단위 · 끝 고르기 순서는 훅이 정한다.
 */
export const RangeCalendar = replaceable("RangeCalendar", function RangeCalendar({ from, to, onChange, onDone, closeOnSelect, className }: RangeCalendarProps) {
  const cal = useRangeCalendar({ from, to, onChange, onDone, closeOnSelect });
  const { view } = cal;
  const blocks = useMemo(
    () => cal.blocks.map((block) => ({ key: block.key, label: block.label, body: renderBlockBody(block) })),
    [cal.blocks],
  );
  const chip = (c: typeof cal.startChip) => (
    <span className={cn("inline-flex shrink-0 items-center rounded-md", c.highlighted && "bg-accent")}>
      <button
        type="button" aria-label={c.ariaLabel} onClick={c.onClick}
        className={cn(
          ghost, "tabular-nums",
          c.state === "editing" && "bg-primary font-bold text-primary-foreground hover:bg-primary/90",
          c.state === "firm" && "font-bold",
          c.state === "soft" && "text-muted-foreground",
        )}
      >
        {c.text}
      </button>
      {c.canDrop && (
        <button type="button" aria-label={c.dropAriaLabel} onClick={c.drop} className={cn(ghost, "size-5 justify-center p-0 text-muted-foreground")}>
          <XIcon size={12} />
        </button>
      )}
    </span>
  );
  return (
    <div className={cn("w-[19.5rem]", className)}>
      <div className="flex items-center gap-1 overflow-hidden border-b px-3.5 py-2.5 text-sm whitespace-nowrap">
        {chip(cal.startChip)}
        <span className="text-xs text-muted-foreground">~</span>
        {chip(cal.endChip)}
      </div>
      <div className="flex items-center gap-1 px-3.5 pt-2 pb-1">
        {cal.navUp.map((nav) => (
          <button key={nav.unit} type="button" aria-label={nav.label} onClick={nav.go} className={cn(ghost, "font-bold")}>
            <ChevronLeftIcon size={12} />{nav.label}
          </button>
        ))}
        <span className="grow" />
        {cal.navDown.map((nav) => (
          <button key={nav.unit} type="button" aria-label={nav.label} onClick={nav.go} className={cn(ghost, "font-bold")}>
            {nav.label}<ChevronRightIcon size={12} />
          </button>
        ))}
      </div>
      {view === "days" && (
        <div className="mx-auto mb-0.5 grid w-[15.75rem] grid-cols-7">
          {cal.weekdays.map((w, i) => (
            <span key={i} className={cn("text-center text-[11px] leading-5 text-muted-foreground", i === 0 && "text-destructive", i === 6 && "text-primary")}>
              {w}
            </span>
          ))}
        </div>
      )}
      <div
        ref={cal.scrollerRef} data-koko-range-scroller={view} onScroll={cal.onScroll}
        className="relative h-[300px] overflow-x-hidden overflow-y-auto overscroll-contain px-3.5 pb-1.5"
      >
        {blocks.map((b) => (
          <div key={b.key} data-block={b.key} className={view === "days" ? "mb-1" : "mb-2"}>
            {view !== "days" && (
              <span className="sticky top-0 z-10 block h-[22px] bg-popover text-[11px] leading-[22px] font-bold text-muted-foreground">
                {b.label}
              </span>
            )}
            {b.body}
          </div>
        ))}
      </div>
      <div
        ref={cal.quickBarRef} onScroll={cal.onQuickScroll}
        className="flex gap-1.5 overflow-x-auto overflow-y-hidden border-t px-3.5 py-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        // 칩이 더 있다는 것은 막대 대신 오른쪽 끝을 흐려 알린다 — 칩 줄에 가로 막대가 끼면 줄이 두꺼워진다
        style={cal.quickMore ? { maskImage: "linear-gradient(to right, #000 calc(100% - 28px), transparent)" } : undefined}
      >
        {cal.quick.map((q) => (
          <button
            key={q.id} type="button" onClick={q.pick}
            className={cn(
              "h-6.5 shrink-0 rounded-full border px-2.5 text-xs whitespace-nowrap",
              q.active ? "border-primary bg-primary text-primary-foreground" : "hover:bg-accent",
            )}
          >
            {q.label}
          </button>
        ))}
      </div>
    </div>
  );
});

function renderBlockBody(block: RangeCalendarBlock): ReactElement {
  if (block.kind === "days") {
    const cells: ReactElement[] = [];
    const labelClass = "flex items-center text-[11px] font-bold text-muted-foreground";
    if (block.lead >= 2) {
      cells.push(<span key="lb" className={cn(labelClass, "h-9")} style={{ gridColumn: `1 / span ${block.lead}` }}>{block.label}</span>);
    } else {
      cells.push(<span key="lb" className={cn(labelClass, "col-span-full h-6")}>{block.label}</span>);
      for (let i = 0; i < block.lead; i += 1) cells.push(<span key={`bl${i}`} className="h-9" />);
    }
    for (const cell of block.cells) {
      cells.push(
        <span
          key={cell.iso}
          className={cn(
            "relative flex h-9 items-center justify-center border-primary/30",
            cell.banded && "bg-primary/10",
            cell.outlined && "border-y",
            cell.capL && "rounded-l-full border-l border-l-primary/50",
            cell.capR && "rounded-r-full border-r border-r-primary/50",
          )}
        >
          <button
            type="button" aria-label={cell.iso} onClick={cell.pick}
            className={cn(
              "size-8 rounded-full text-[12.5px] leading-none hover:bg-accent",
              cell.edge && "bg-primary font-bold text-primary-foreground hover:bg-primary/90",
              cell.isToday && "font-bold", cell.isToday && !cell.edge && "ring-[1.5px] ring-foreground ring-inset",
            )}
          >
            {cell.day}
          </button>
        </span>,
      );
    }
    return <div className="grid w-[15.75rem] grid-cols-7">{cells}</div>;
  }
  return (
    <div className={block.kind === "months" ? "grid grid-cols-3 gap-1.5" : "grid grid-cols-5 gap-1"}>
      {block.cells.map((cell) => <PeriodCell key={cell.key} cell={cell} />)}
    </div>
  );
}

function PeriodCell({ cell }: { cell: RangePeriodCell }) {
  return (
    <button
      type="button" aria-label={cell.ariaLabel} onClick={cell.pick} style={{ height: cell.height }}
      className={cn(
        "text-[12.5px] hover:bg-accent", cell.covered ? "rounded" : "rounded-lg",
        cell.on ? "bg-primary font-bold text-primary-foreground hover:bg-primary/90" : cell.touches && "bg-primary/10",
        cell.hasToday && !cell.covered && "font-bold", cell.hasToday && !cell.on && "ring-[1.5px] ring-foreground ring-inset",
      )}
    >
      {cell.label}
    </button>
  );
}
