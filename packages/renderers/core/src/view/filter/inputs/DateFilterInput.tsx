'use client';
import { replaceable } from "../../replaceable";
import type { FilterField } from "kokotable/engine";
import { useDateFilter, usePeriodFilter, type PeriodMode } from "kokotable/renderers/core";
import { SingleSelect } from "../../kit";
import { useFilterInputClass } from "../filterInputClass";
import { OperatorMenu } from "./OperatorMenu";
import { DateField, DateRangeField } from "./DateInput";

// ── 필터 ──

function PeriodModeInput({ field, mode }: { field: FilterField; mode: PeriodMode }) {
  const period = usePeriodFilter(field, mode);
  const slot = useFilterInputClass({ columnId: field.id });
  return (
    <div style={slot.style} className={slot(period.className, "flex items-center gap-1")}>
      <OperatorMenu operator={field.operator} options={field.operatorOptions} onChange={field.onOperatorChange} />
      <SingleSelect
        label={period.yearName} value={String(period.year)} className="koko-field min-w-22"
        onValueChange={value => period.setYear(value === "" ? "" : Number(value))}
        items={[{ value: "", label: period.yearName }, ...period.years.map(item => ({ value: String(item.value), label: item.label }))]}
      />
      {period.showUnit && (
        <SingleSelect
          label={period.unitName} value={String(period.unit)} disabled={period.unitDisabled} className="koko-field min-w-20"
          onValueChange={value => period.setUnit(value === "" ? "" : Number(value))}
          items={[{ value: "", label: period.unitName }, ...period.units.map(item => ({ value: String(item.value), label: item.label }))]}
        />
      )}
    </div>
  );
}

/** 날짜 필터 — 한 날 · 기간 · 기간 이름표(이번 달 …) · 연 · 분기 · 월 고르기로 갈린다 */
export const DateFilterInput = replaceable("DateFilterInput", function DateFilterInput({ field }: { field: FilterField }) {
  const date = useDateFilter(field);
  const slot = useFilterInputClass({ columnId: field.id });
  if (date.periodMode) return <PeriodModeInput field={field} mode={date.periodMode} />;
  const operator = <OperatorMenu operator={field.operator} options={field.operatorOptions} onChange={field.onOperatorChange} />;

  if (date.mode === "valueless") {
    return (
      <div style={slot.style} className={slot(date.className, "flex items-center gap-1")}>
        {operator}
        <span className="text-xs text-muted-foreground">{date.valuelessHint}</span>
      </div>
    );
  }

  if (date.mode === "token") {
    return (
      <div style={slot.style} className={slot(date.className, "flex items-center gap-1")}>
        {operator}
        <SingleSelect
          label={date.ariaLabel} value={String(date.periodToken)} className="koko-field w-full"
          onValueChange={value => date.selectPeriodToken(value)}
          items={[{ value: "", label: date.periodAllLabel }, ...date.periodTokens.map(item => ({ value: String(item.value), label: item.label }))]}
        />
      </div>
    );
  }

  return (
    <div style={slot.style} className={slot(date.className, "flex items-center gap-1")}>
      {operator}
      {date.mode === "single"
        ? <DateField onEnter={field.applyOnEnter ?? field.apply} value={date.single} ariaLabel={date.ariaLabel} onChange={date.setSingle} className="flex-1" />
        : <DateRangeField onEnter={field.applyOnEnter ?? field.apply} from={date.from} to={date.to} onChange={date.setRange} className="flex-1" />}
    </div>
  );
});

export * from "./DateInput";
export * from "./RangeCalendar";
