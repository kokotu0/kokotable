'use client';
import { useState } from "react";
import type { PivotColumnRef, PivotResult, PivotSpec } from "kokotable";
import { useTableLabels, type MenuPosition } from "kokotable/renderers/core";
import { pointAnchorStyle } from "../kit";
import { Button, Popover, PopoverContent, PopoverTrigger } from "../ui";
import { PivotCriteria } from "./PivotCriteria";

/** 열 메뉴에서 연 그 열의 집계 조건 창. 적용을 누르기 전에는 명세를 바꾸지 않는다. */
export function PivotConditions({ spec, result, target, started, position, name, onApply, onClose }: {
  spec: PivotSpec; result: PivotResult; target: { leafKey: string | null; valueKey: string; column?: PivotColumnRef };
  /** 이 열에 이미 조건이 있나. */
  started: boolean;
  position: MenuPosition; name: string; onApply: (next: PivotSpec) => void; onClose: () => void;
}) {
  const ui = useTableLabels().ui;
  // 조건이 없는 열에서 열면 바로 채울 한 줄로 시작한다
  const [draft, setDraft] = useState<PivotSpec>(() => started ? spec
    : { ...spec, valueFilters: [...spec.valueFilters ?? [], { valueKey: target.valueKey, ...(target.column && { column: target.column }), operator: "gte", value: 0 }] });
  return (
    <Popover open onOpenChange={open => { if (!open) onClose(); }}>
      <PopoverTrigger tabIndex={-1} aria-hidden="true" style={pointAnchorStyle(position.left, position.top)} />
      <PopoverContent align="start" style={{ zIndex: 1301 }} aria-label={`${name} ${ui.pivotHaving}`} className="max-h-[70vh] w-[min(92vw,22rem)] overflow-auto p-3">
        <form className="flex flex-col gap-3" onSubmit={event => {
          event.preventDefault();
          if (event.currentTarget.querySelector('[aria-invalid="true"]')) return;
          onApply(draft);
          onClose();
        }}>
          <strong className="truncate text-sm">{name}</strong>
          <PivotCriteria spec={draft} onSpecChange={setDraft} result={result} header={target} />
          <div className="flex justify-end gap-2">
            <Button type="button" size="sm" variant="ghost" onClick={onClose}>{ui.cancel}</Button>
            <Button type="submit" size="sm">{ui.pivotApply}</Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
}
