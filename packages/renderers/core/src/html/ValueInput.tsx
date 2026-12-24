'use client';
import type { KeyboardEvent, ReactNode } from "react";
import type { FilterField } from "../../../../core/src/columnFilters/filter";
import {
  filterFieldName, numberFilterMode, resolveFilterInputKind, useDateFilter, useMultiSelectFilter,
  useNumberFilter, useNumberListFilter, usePeriodFilter, useSelectFilter, type PeriodMode,
  useRelationFilter, useLinearFilter, useLinearTargetPicker, type UseLinearFilterReturn,
  type UseRelationFilterReturn,
} from "../filters";
import { useTableLabels } from "../provider";
import { useRenderer } from "../renderer";
import { slotClass } from "../slots";

type Props = { field: FilterField };

function useInputProps(field: FilterField) {
  const { className, style } = useRenderer().slot("filterInput", {
    columnId: field.id, value: field.value, disabled: field.disabled,
  });
  return {
    className: slotClass("filterInput", undefined, className),
    style,
    "aria-label": filterFieldName(field),
    disabled: field.disabled,
  };
}

function enter(commit?: () => void) {
  return (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
    event.preventDefault();
    commit?.();
  };
}

function NumberList({ field }: Props) {
  const props = useInputProps(field);
  const list = useNumberListFilter(field);
  const { ui } = useTableLabels();
  return (
    <>
      {list.selected.map((value) => (
        <button key={value} type="button" disabled={field.disabled} aria-label={`${value} ${ui.clearAll}`}
          onClick={() => list.remove(value)}>{value} ×</button>
      ))}
      <input {...props} value={list.text} placeholder={list.placeholder}
        onChange={(e) => list.changeText(e.currentTarget.value)} onBlur={list.onBlur} onKeyDown={enter(list.onEnter)}
        onPaste={(e) => {
          const text = e.clipboardData.getData("text");
          if (/[\r\n]/.test(text)) {
            e.preventDefault();
            list.addFromText(list.text + text);
          }
        }} />
    </>
  );
}

function Numeric({ field }: Props) {
  const input = useNumberFilter(field);
  const props = { ...useInputProps(field), onKeyDown: enter(input.onEnter), inputMode: "decimal" as const };
  if (input.mode === "valueless") return <span>{input.valuelessHint}</span>;
  if (!input.isRange) return (
    <>
      <input {...props} value={input.single} placeholder={input.placeholder}
        onChange={(e) => input.changeSingle(e.currentTarget.value)} onBlur={input.commitSingle} />
    </>
  );
  return (
    <>
      <input {...props} aria-label={`${props["aria-label"]} ${input.minPlaceholder}`}
        placeholder={input.minPlaceholder} value={input.lo}
        onChange={(e) => input.changeLo(e.currentTarget.value)} onBlur={input.commitRange} />
      <input {...props} aria-label={`${props["aria-label"]} ${input.maxPlaceholder}`}
        placeholder={input.maxPlaceholder} value={input.hi}
        onChange={(e) => input.changeHi(e.currentTarget.value)} onBlur={input.commitRange} />
    </>
  );
}

function Period({ field, mode }: Props & { mode: PeriodMode }) {
  const props = useInputProps(field);
  const period = usePeriodFilter(field, mode);
  return (
    <>
      <select {...props} aria-label={`${props["aria-label"]} ${period.yearName}`} value={period.year}
        onChange={(e) => period.setYear(e.currentTarget.value === "" ? "" : Number(e.currentTarget.value))}>
        <option value="">{period.yearName}</option>
        {period.years.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
      </select>
      {period.showUnit && (
        <select {...props} aria-label={`${props["aria-label"]} ${period.unitName}`} value={period.unit}
          disabled={field.disabled || period.unitDisabled} onChange={(e) => period.setUnit(Number(e.currentTarget.value))}>
          <option value="" disabled>{period.unitName}</option>
          {period.units.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
        </select>
      )}
    </>
  );
}

function Dates({ field }: Props) {
  const props = useInputProps(field);
  const date = useDateFilter(field);
  const { ui } = useTableLabels();
  if (date.mode === "valueless") return <span>{date.valuelessHint}</span>;
  if (date.periodMode) return <Period field={field} mode={date.periodMode} />;
  if (date.mode === "token") return (
    <select {...props} value={date.periodToken} onChange={(e) => date.selectPeriodToken(e.currentTarget.value)}>
      <option value="">{date.periodAllLabel}</option>
      {date.periodTokens.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
    </select>
  );
  const input = { ...props, type: "date", onKeyDown: enter(field.applyOnEnter ?? field.apply) };
  if (date.mode === "single") return (
    <input {...input} value={date.single} onChange={(e) => date.setSingle(e.currentTarget.value)} />
  );
  return (
    <>
      <input {...input} aria-label={`${date.ariaLabel} ${ui.dateFrom}`} value={date.from}
        onChange={(e) => date.setRange(e.currentTarget.value, date.to)} />
      <input {...input} aria-label={`${date.ariaLabel} ${ui.dateTo}`} value={date.to}
        onChange={(e) => date.setRange(date.from, e.currentTarget.value)} />
    </>
  );
}

function SingleChoice({ field }: Props) {
  const props = useInputProps(field);
  const { selected, options, value, loading, placeholder, selectValue } = useSelectFilter(field);
  return (
    <select {...props} aria-busy={loading} value={value} onChange={(e) => selectValue(e.currentTarget.value)}>
      <option value="">{placeholder}</option>
      {selected && !options.includes(selected) && <option value={value}>{selected.label}</option>}
      {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
  );
}

function MultipleChoice({ field }: Props) {
  const props = useInputProps(field);
  const multi = useMultiSelectFilter(field);
  const { ui } = useTableLabels();
  const known = new Set(multi.options.map((option) => option.value));
  return (
    <>
      <select {...props} multiple aria-busy={multi.loading} value={multi.selected}
        onChange={(e) => multi.setValues(Array.from(e.currentTarget.selectedOptions, (option) => option.value))}>
        {multi.loadingText && <option disabled>{multi.loadingText}</option>}
        {multi.selected.filter((value) => !known.has(value)).map((value) => <option key={value} value={value}>{value}</option>)}
        {multi.options.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
      </select>
      <button type="button" disabled={field.disabled || !multi.selected.length} onClick={multi.clear}>{ui.clearAll}</button>
    </>
  );
}

export function ValueInput({ field }: Props) {
  const kind = resolveFilterInputKind(field);
  switch (kind) {
    case "number": return numberFilterMode(field.operator) === "list" ? <NumberList field={field} /> : <Numeric field={field} />;
    case "relation": return <Relation field={field} />;
    case "linear": return <Linear field={field} />;
    case "date": return <Dates field={field} />;
    case "boolean":
    case "select": return <SingleChoice field={field} />;
    case "multiSelect": return <MultipleChoice field={field} />;
    // 글자 입력은 표의 TextFilter가, 별도 입력은 앱의 render가 맡는다.
    case "text":
    case undefined: return null;
  }
  kind satisfies never;
  throw new Error(`지원하지 않는 필터 입력 종류: ${kind}`);
}

function Conditions({ field, editor, children }: Props & {
  editor: UseRelationFilterReturn | UseLinearFilterReturn;
  children: ReactNode;
}) {
  const props = useInputProps(field);
  const popover = useRenderer().slot("filterPopover", {
    columnId: field.id, value: field.value, disabled: field.disabled, expanded: editor.isOpen,
  });
  const close = () => {
    editor.closeEditor();
    editor.anchor?.focus();
  };
  return (
    <div onKeyDown={(e) => {
      if (editor.isOpen && e.key === "Escape") {
        e.stopPropagation();
        close();
      }
    }}>
      <button type="button" {...props} aria-label={editor.editLabel} aria-expanded={editor.isOpen}
        onClick={(e) => editor.isOpen ? close() : editor.openEditor(e.currentTarget)}>
        {editor.summary || editor.placeholder}
      </button>
      {field.value != null && <button type="button" disabled={field.disabled} onClick={editor.clear}>{editor.clearLabel}</button>}
      {editor.isOpen && (
        <fieldset disabled={field.disabled} aria-label={editor.editLabel}
          className={[editor.popoverClassName, popover.className].filter(Boolean).join(" ")} style={popover.style}>
          {children}
          <button type="button" onClick={close}>{editor.texts.done}</button>
        </fieldset>
      )}
    </div>
  );
}

function Relation({ field }: Props) {
  const filter = useRelationFilter(field);
  const { texts } = filter;
  if (filter.structural) return <span>{filter.summary}</span>;
  return (
    <Conditions field={field} editor={filter}>
      {filter.value.groups.map((group, i) => (
        <div key={i}>
          {group.conditions.map((condition, j) => {
            const input = filter.valueInputFor(condition);
            const operators = filter.operatorsFor(filter.columnOf(condition.column));
            const change = (raw: string) => filter.changeValue(i, j, input.parse(raw));
            return (
              <div key={j}>
                <select aria-label={texts.childColumn} value={condition.column}
                  onChange={(e) => filter.changeColumn(i, j, e.currentTarget.value)}>
                  {filter.innerColumns.map(({ key, header }) => <option key={key} value={key}>{header}</option>)}
                </select>
                <select aria-label={texts.operator} value={condition.operator}
                  onChange={(e) => filter.changeOperator(i, j, condition, operators[e.currentTarget.selectedIndex]!)}>
                  {operators.map((op) => <option key={op} value={op}>{filter.operatorLabel(op)}</option>)}
                </select>
                {input.type === "select" || input.type === "boolean" ? (
                  <select aria-label={texts.value} value={input.value} onChange={(e) => change(e.currentTarget.value)}>
                    {input.options.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                  </select>
                ) : input.type !== "none" && (
                  <input aria-label={texts.value} type={input.type} placeholder={input.placeholder}
                    value={input.value} onChange={(e) => change(e.currentTarget.value)} />
                )}
                <button type="button" onClick={() => filter.removeCondition(i, j)}>{texts.removeCondition}</button>
              </div>
            );
          })}
          <button type="button" onClick={() => filter.addCondition(i)}>{texts.addCondition}</button>
          <button type="button" onClick={() => filter.removeGroup(i)}>{texts.removeGroup}</button>
        </div>
      ))}
      <button type="button" disabled={!filter.innerColumns.length} onClick={filter.addGroup}>{texts.addGroup}</button>
    </Conditions>
  );
}

function Target({ filter, index }: { filter: UseLinearFilterReturn; index: number }) {
  const term = filter.value.terms[index]!;
  const picker = useLinearTargetPicker({ term, editor: filter.editor });
  if (picker.mode === "idx") return (
    <input type="number" min={1} aria-label={filter.targetLabel} value={picker.idxText} placeholder={picker.idxPlaceholder}
      onChange={(e) => filter.patchTerm(index, { target_idx: Number(e.currentTarget.value) })} />
  );
  const { selected, options, labelOf } = picker;
  return (
    <>
      {picker.mode === "search" && (
        <input type="search" aria-label={filter.targetLabel} value={picker.keyword}
          onFocus={() => picker.setOpen(true)} onChange={(e) => picker.setKeyword(e.currentTarget.value)} />
      )}
      <select aria-label={filter.targetLabel} value={term.target_idx || ""} aria-busy={picker.loading}
        onChange={(e) => {
          const target = options.find((option) => option.idx === Number(e.currentTarget.value));
          if (target) filter.pickTarget(index, target);
        }}>
        <option value="" disabled>{options.length ? filter.targetLabel : picker.noOptionsText}</option>
        {selected && !options.some((option) => option.idx === selected.idx) && (
          <option value={selected.idx}>{labelOf(selected)}</option>
        )}
        {options.map((option) => <option key={option.idx} value={option.idx}>{labelOf(option)}</option>)}
      </select>
    </>
  );
}

function Linear({ field }: Props) {
  const filter = useLinearFilter(field);
  const { texts } = filter;
  return (
    <Conditions field={field} editor={filter}>
      <label>
        <input type="checkbox" aria-label={filter.matchAllAriaLabel} checked={filter.value.match_all}
          onChange={(e) => filter.setMatchAll(e.currentTarget.checked)} />
        {filter.matchLabel}
      </label>
      {filter.value.terms.map((term, i) => (
        <div key={i}>
          <Target filter={filter} index={i} />
          {filter.enableQuantity && (
            <>
              <select aria-label={texts.quantityOp} disabled={filter.ignoresQuantity} value={term.quantity_op ?? "gte"}
                onChange={(e) => filter.patchTerm(i, { quantity_op: filter.quantityOps[e.currentTarget.selectedIndex]!.value })}>
                {filter.quantityOps.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
              </select>
              <input type="number" aria-label={texts.quantity} disabled={filter.ignoresQuantity} value={term.quantity ?? ""}
                onChange={(e) => filter.patchTerm(i, { quantity: e.currentTarget.value === "" ? undefined : e.currentTarget.valueAsNumber })} />
            </>
          )}
          <button type="button" onClick={() => filter.removeTerm(i)}>{texts.removeTerm}</button>
        </div>
      ))}
      {filter.ignoresQuantityHint && <small>{filter.ignoresQuantityHint}</small>}
      <button type="button" onClick={filter.addTerm}>{texts.addTerm}</button>
    </Conditions>
  );
}
