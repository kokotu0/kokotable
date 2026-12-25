'use client';
import { replaceable } from "../../replaceable";
import { Button, Input, Popover, PopoverContent, PopoverTrigger, useVariants } from "../../ui";
import { cn } from "../../../renderers/core/src/elements/controls";
import { useEffect, useRef, useState } from "react";
import type { FilterField } from "kokotable/engine";
import { useRelationFilter, useTreePicker, type RelationValueInput } from "kokotable/renderers/core";
import { SingleSelect, useSlotClass } from "../../kit";
import { useFilterInputClass } from "../filterInputClass";
import { PlusIcon, SlidersIcon, TrashIcon, XIcon } from "../../icons";
import { OperatorMenu } from "./OperatorMenu";
import { TreePicker } from "./TreeFilterInput";

type RelationState = ReturnType<typeof useRelationFilter>;
type ConditionValue = Parameters<RelationState["changeValue"]>[2];
type ConditionOperator = Parameters<RelationState["changeOperator"]>[3];

function ConditionValueInput({ input, label, onChange, onEnter }: {
  input: RelationValueInput;
  label: string;
  onChange: (value: ConditionValue) => void;
  onEnter: () => void;
}) {
  const [composition, setComposition] = useState<string | null>(null);
  if (input.type === "tree") return <TreeConditionValue input={input} label={label} onChange={onChange} />;
  if (input.type === "none") return <span className="flex-1" />;
  if (input.type === "boolean" || input.type === "select") {
    return (
      <SingleSelect label={label} value={String(input.value)} className="koko-field min-w-0 flex-1" onValueChange={value => onChange(input.parse(value))}
        items={input.options.map(item => ({ value: String(item.value), label: item.label }))}
      />
    );
  }
  return (
    <Input
      aria-label={label} className="h-8 min-w-0 flex-1" type={input.type === "number" ? "number" : "text"}
      placeholder={input.type === "text" ? input.placeholder : undefined} value={composition ?? input.value}
      onCompositionStart={event => setComposition(event.currentTarget.value)}
      onCompositionEnd={event => {
        setComposition(null);
        onChange(input.parse(event.currentTarget.value));
      }}
      onChange={event => {
        if (composition !== null) setComposition(event.currentTarget.value);
        else onChange(input.parse(event.currentTarget.value));
      }}
      onKeyDown={event => {
        if (event.key !== "Enter" || composition !== null || event.nativeEvent.isComposing || event.keyCode === 229) return;
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat) onEnter();
      }}
    />
  );
}

// 불러온 나무 선택지 — 같은 함수는 한 번만 부른다(편집기를 열 때마다 다시 부르지 않게)
const loadedTreeOptions = new WeakMap<object, Promise<Array<{ value: string; label: string; parent?: string }>>>();
function useLoadedTreeOptions(load: RelationValueInput["load"]) {
  const [options, setOptions] = useState<Array<{ value: string; label: string; parent?: string }>>();
  useEffect(() => {
    if (!load) return;
    let alive = true;
    let pending = loadedTreeOptions.get(load);
    if (!pending) {
      pending = load().then((list) => list.map((option) => ({
        value: String(option.value), label: option.label,
        ...(option.parent != null ? { parent: String(option.parent) } : {}),
      })));
      // 실패하면 기억하지 않아 다음에 다시 부른다
      pending.catch(() => loadedTreeOptions.delete(load));
      loadedTreeOptions.set(load, pending);
    }
    pending.then((list) => { if (alive) setOptions(list); }, () => {});
    return () => { alive = false; };
  }, [load]);
  return options;
}

/** 나무 하위 컬럼의 값 칸 — 고른 경로마다 단계별 조건 묶음으로 펴서 실린다(얕은 선택은 그 단계까지만) */
function TreeConditionValue({ input, label, onChange }: {
  input: RelationValueInput;
  label: string;
  onChange: (value: ConditionValue) => void;
}) {
  const loaded = useLoadedTreeOptions(input.load);
  const tree = useTreePicker({ options: loaded ?? input.options, loading: !!input.load && !loaded, value: input.paths ?? [], expand: false, onChange: (next) => onChange(next ?? []) });
  return <div className="flex min-w-0 flex-1"><TreePicker tree={tree} name={label} /></div>;
}

/**
 * 하위 목록(1:N) 필터 — 칸에는 조건 요약 한 줄, 편집은 팝오버에서 같은 자식 행의 조건을 묶는다.
 * 구조 연산자(있음 · 없음)는 조건이 필요 없어 칸이 읽기 전용 요약만 보인다.
 */
export const RelationFilterInput = replaceable("RelationFilterInput", function RelationFilterInput({ field }: { field: FilterField }) {
  const { buttonVariants } = useVariants();
  const rel = useRelationFilter(field);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState({ offset: 0, width: 0 });
  const slot = useFilterInputClass({ columnId: field.id });
  const popoverSlot = useSlotClass("filterPopover", { columnId: field.id });
  const { structural, summary, value, innerColumns } = rel;
  const name = typeof field.header === "string" ? field.header : field.id;

  // 편집 팝오버는 필터 칸 줄 전체(연산자 메뉴 포함)의 왼쪽 끝에서 그 폭만큼 열린다.
  // 기준 요소를 따로 두는 부품은 Radix 에만 있어, 단추에서 줄까지의 거리를 재서 옮긴다
  const openEditor = (from: HTMLElement | null) => {
    const row = rowRef.current!.getBoundingClientRect();
    setPlace({ offset: row.left - triggerRef.current!.getBoundingClientRect().left, width: row.width });
    rel.openEditor(from);
  };
  return (
    <Popover open={rel.isOpen} onOpenChange={(open) => (open ? openEditor(triggerRef.current) : rel.closeEditor())}>
      <div ref={rowRef} style={slot.style} className={slot(rel.className, "flex items-center gap-1")} data-relation-filter={field.id}>
        <OperatorMenu operator={field.operator} options={field.operatorOptions} onChange={field.onOperatorChange} />
        <div className="relative min-w-0 flex-1">
          <Input
            readOnly value={summary} placeholder={rel.placeholder}
            aria-label={structural ? name : rel.editLabel}
            className={cn("h-8 truncate", !structural && "cursor-pointer pr-14")}
            aria-haspopup={structural ? undefined : "dialog"}
            aria-expanded={structural ? undefined : rel.isOpen}
            onKeyDown={event => {
              if (event.key !== "Enter" || event.nativeEvent.isComposing || event.keyCode === 229) return;
              event.preventDefault();
              event.stopPropagation();
              if (event.repeat) return;
              if (structural) (field.applyOnEnter ?? field.apply)?.();
              else openEditor(event.currentTarget);
            }}
            onClick={structural ? undefined : (event) => openEditor(event.currentTarget)}
          />
          {!structural && (
            <div className="absolute top-0.5 right-0.5 flex items-center">
              {rel.hasConditions && (
                <button type="button" aria-label={rel.clearLabel} onClick={rel.clear}
                  className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "size-7 text-muted-foreground")}>
                  <XIcon size={14} />
                </button>
              )}
              <PopoverTrigger
                ref={triggerRef} aria-label={rel.editLabel}
                className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "size-7", rel.hasConditions ? "text-primary" : "text-muted-foreground")}
              >
                <SlidersIcon size={14} />
              </PopoverTrigger>
            </div>
          )}
        </div>
      </div>
      <PopoverContent align="start" alignOffset={place.offset} style={{ width: `max(27.5rem, ${place.width}px)`, ...popoverSlot.style }} className={popoverSlot(rel.popoverClassName, "max-w-[calc(100vw-2rem)] max-h-[var(--radix-popover-content-available-height)] overflow-y-auto p-4")}>
        <div className="flex flex-col gap-3">
          <span className="text-sm font-medium">{field.header}</span>
          <div className="flex flex-col gap-2" data-testid="relation-filter-editor">
            {value.groups.map((group, groupIndex) => (
              <div key={groupIndex} className="flex flex-col gap-1 rounded-md border p-2">
                {group.conditions.map((condition, conditionIndex) => {
                  const column = rel.columnOf(condition.column);
                  return (
                    <div key={conditionIndex} className="grid grid-cols-2 min-[480px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_2rem] items-center gap-1">
                      <SingleSelect
                        label={rel.texts.childColumn} value={String(condition.column)} className="min-w-0"
                        onValueChange={value => rel.changeColumn(groupIndex, conditionIndex, value)}
                        items={innerColumns.map(item => ({ value: String(item.key), label: item.header }))}
                      />
                      <SingleSelect
                        label={rel.texts.operator} value={String(condition.operator)} className="min-w-0"
                        onValueChange={value => rel.changeOperator(groupIndex, conditionIndex, condition, value as ConditionOperator)}
                        items={rel.operatorsFor(column).map(value => ({ value, label: rel.operatorLabel(value) }))}
                      />
                      <ConditionValueInput
                        input={rel.valueInputFor(condition)} label={rel.texts.value}
                        onEnter={() => {
                          (field.applyOnEnter ?? field.apply)?.();
                          rel.closeEditor();
                        }}
                        onChange={(next) => rel.changeValue(groupIndex, conditionIndex, next)}
                      />
                      <Button variant="ghost" size="icon" className="size-8 shrink-0" aria-label={rel.texts.removeCondition}
                        onClick={() => rel.removeCondition(groupIndex, conditionIndex)}>
                        <TrashIcon size={14} />
                      </Button>
                    </div>
                  );
                })}
                <div className="flex items-center justify-between">
                  <Button variant="ghost" size="sm" onClick={() => rel.addCondition(groupIndex)}>
                    <PlusIcon size={14} />{rel.texts.addCondition}
                  </Button>
                  {/* 빈 그룹을 없앨 길이 없으면 '조건 없는 중간 상태' 에 갇힌다 */}
                  <Button variant="ghost" size="icon" className="size-8" aria-label={rel.texts.removeGroup}
                    onClick={() => rel.removeGroup(groupIndex)}>
                    <TrashIcon size={14} />
                  </Button>
                </div>
              </div>
            ))}
            <Button variant="outline" size="sm" className="w-full" onClick={rel.addGroup}>
              <PlusIcon size={14} />{rel.texts.addGroup}
            </Button>
          </div>
          <div className="flex justify-end">
            <Button size="sm" onClick={rel.closeEditor}>{rel.texts.done}</Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
});
