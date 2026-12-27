'use client';
import { replaceable } from "../../replaceable";
import { Input, Badge } from "../../ui";
import type { KeyboardEvent } from "react";
import type { FilterField } from "kokotable/engine";
import { numberFilterMode, useNumberFilter, useNumberListFilter } from "kokotable/renderers/core";
import { useFilterInputClass } from "../filterInputClass";
import { XIcon } from "../../icons";
import { OperatorMenu } from "./OperatorMenu";

/** 숫자 필터 — 연산자에 따라 한 값 · 범위 · 목록(여러 값) 입력으로 갈린다 */
export const NumberFilterInput = replaceable("NumberFilterInput", function NumberFilterInput({ field }: { field: FilterField }) {
  return numberFilterMode(field.operator) === "list" ? <NumberListInput field={field} /> : <NumberScalarInput field={field} />;
});

function NumberScalarInput({ field }: { field: FilterField }) {
  const num = useNumberFilter(field);
  const slot = useFilterInputClass({ columnId: field.id, value: field.value, disabled: field.disabled });
  const name = typeof field.header === "string" ? field.header : field.id;
  const operator = <OperatorMenu operator={field.operator} options={field.disabled ? [field.operator] : field.operatorOptions} onChange={field.onOperatorChange} />;
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter" || event.nativeEvent.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) num.onEnter();
  };

  if (num.mode === "valueless") {
    return (
      <div style={slot.style} className={slot(num.className, "flex items-center gap-1")}>
        {operator}
        <span className="text-xs text-muted-foreground">{num.valuelessHint}</span>
      </div>
    );
  }

  if (!num.isRange) {
    return (
      <div style={slot.style} className={slot(num.className, "flex items-center gap-1")}>
        {operator}
        <div className="min-w-0 flex-1">
          <Input
            className="h-8" disabled={field.disabled} inputMode="numeric" aria-label={name}
            value={num.single} placeholder={num.placeholder}
            onChange={(event) => num.changeSingle(event.target.value)} onBlur={num.commitSingle} onKeyDown={onKeyDown}
          />
        </div>
      </div>
    );
  }

  return (
    <div style={slot.style} className={slot(num.className, "flex items-center gap-1")}>
      {operator}
      <Input
        className="h-8 min-w-0 flex-1" disabled={field.disabled} inputMode="numeric" aria-label={`${name} ${num.minPlaceholder}`}
        value={num.lo} placeholder={num.minPlaceholder}
        onChange={(event) => num.changeLo(event.target.value)} onBlur={num.commitRange} onKeyDown={onKeyDown}
      />
      <span className="text-muted-foreground">~</span>
      <Input
        className="h-8 min-w-0 flex-1" disabled={field.disabled} inputMode="numeric" aria-label={`${name} ${num.maxPlaceholder}`}
        value={num.hi} placeholder={num.maxPlaceholder}
        onChange={(event) => num.changeHi(event.target.value)} onBlur={num.commitRange} onKeyDown={onKeyDown}
      />
    </div>
  );
}

function NumberListInput({ field }: { field: FilterField }) {
  const list = useNumberListFilter(field);
  const slot = useFilterInputClass({ columnId: field.id, value: field.value, disabled: field.disabled });
  return (
    <div style={slot.style} className={slot(list.className, "flex items-center gap-1")}>
      <OperatorMenu operator={field.operator} options={field.disabled ? [field.operator] : field.operatorOptions} onChange={field.onOperatorChange} />
      <div className="flex min-h-8 min-w-0 flex-1 flex-wrap items-center gap-1 rounded-md border border-input px-1.5 py-1 dark:bg-input/30">
        {list.selected.map((value) => (
          <Badge key={value} variant="secondary" className="gap-1 pr-1">
            {value}
            <button
              type="button" disabled={field.disabled} aria-label={`${value} ×`} className="rounded-sm opacity-60 hover:opacity-100"
              onClick={() => list.remove(value)}
            >
              <XIcon size={12} />
            </button>
          </Badge>
        ))}
        <input
          // 테두리와 높이는 바깥 상자가 그린다 — 입력칸 모양(variant · size)이 여기에도 걸려 상자가 두 겹이 된다
          className="h-6! border-0! min-w-16 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          disabled={field.disabled} inputMode="numeric" value={list.text} placeholder={list.selected.length ? undefined : list.placeholder}
          aria-label={typeof field.header === "string" ? field.header : field.id}
          onChange={(event) => list.changeText(event.target.value, true)}
          onBlur={list.onBlur}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || event.keyCode === 229) return;
            if (event.key === "Enter") {
              event.preventDefault();
              event.stopPropagation();
              if (!event.repeat) list.onEnter();
            } else if (event.key === "Backspace" && list.text === "" && list.selected.length) {
              list.remove(list.selected[list.selected.length - 1]!);
            }
          }}
        />
      </div>
    </div>
  );
}
