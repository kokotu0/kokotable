'use client';
// 정렬 · 집계 조건 · 기간 비교 — 설정 패널과 열 메뉴의 조건 창이 같은 편집기를 쓴다.
import { useRef, useState } from "react";
import { pivotColumnRefs, sanitizePivotAnalysis, type PivotColumnRef, type PivotResult, type PivotSpec } from "kokotable";
import { axisKeyOf, expandPivotSpec, resolvePivotLeaf, valueKeyOf } from "kokotable/engine";
import { reorderList, useTableLabels, type UsePivotConfigReturn } from "kokotable/renderers/core";
import { SingleSelect } from "../kit";
import { PlusIcon, XIcon } from "../icons";
import { Button } from "../ui";
import { AddMenu, control, Field, IconButton, NumberInput, Row, Section, type Option } from "./panelParts";
import { pivotSortPatch } from "./pivotSort";

type Sort = NonNullable<PivotSpec["prioritySort"]>[number] & { leafKey?: string };
type Filter = NonNullable<PivotSpec["valueFilters"]>[number];
type Compare = NonNullable<PivotSpec["compare"]>;
type Target = Pick<Sort, "column" | "valueKey" | "axis">;
type Emit = (next: PivotSpec) => void;

/** 패널은 초안, 결과 머리는 실행한 명세를 넘긴다. 머리에서 추가하면 그 열과 값으로 시작한다. */
export interface PivotCriteriaProps {
  /** 고칠 피벗 명세. */
  spec: PivotSpec;
  /** 바꾼 명세를 받는다. */
  onSpecChange: (next: PivotSpec) => void;
  /** 고를 열을 읽을 결과 */
  result?: PivotResult;
  /** 이 열과 값의 집계 조건만 고친다 */
  header?: { leafKey: string | null; valueKey: string };
  /** 값 키 → 화면에 보일 이름. */
  valueLabels?: Record<string, string>;
  /** 집계 조건을 표시할지.
   * @default true
   */
  having?: boolean;
}

const id = (column: PivotColumnRef | undefined) => column && JSON.stringify(Object.keys(column).sort().map(k => [k, column[k]]));
const same = (a: Target, b: Target) => a.axis === b.axis && a.valueKey === b.valueKey && id(a.column) === id(b.column);
const percent = (operator: Filter["operator"]) => operator === "top_pct" || operator === "bottom_pct";
const SYMBOLS: Partial<Record<Filter["operator"], string>> = { gte: "≥", gt: ">", lte: "≤", lt: "<", eq: "=", ne: "≠" };

interface ResultColumn { column: PivotColumnRef; key: string; label: string }

/** 결과의 열을 고를 거리로 — 이름이 겹치면 원래 값을 덧붙인다 */
function resultColumns(result: PivotResult | undefined, spec: PivotSpec): ResultColumn[] {
  const refs = result && pivotColumnRefs(result, spec);
  const columns = (result?.leafKeys ?? []).flatMap(key => {
    const column = refs?.get(key);
    return column && Object.keys(column).length ? [{ column, key, label: result?.leafLabels[key]?.join(" › ") || key }] : [];
  });
  return columns.map(item => columns.some(other => other !== item && other.label === item.label)
    ? { ...item, label: `${item.label} · ${JSON.stringify(Object.values(item.column))}` } : item);
}

/** 값 하나를 볼 열 고르기 — 고르지 않으면 행 합계 */
function ColumnSelect({ name, columns, column, disabled, savedLabel, onChange }: {
  name: string; columns: ResultColumn[]; savedLabel?: string; column?: PivotColumnRef; disabled?: boolean; onChange: (column: PivotColumnRef | undefined) => void;
}) {
  const ui = useTableLabels().ui;
  const at = columns.findIndex(item => id(item.column) === id(column));
  return (
    <Field label={ui.pivotByColumn}>
      <SingleSelect label={`${name} ${ui.pivotByColumn}`} className={control} disabled={disabled} value={column ? at < 0 ? "missing" : String(at) : "total"}
        items={[
          ...(column && at < 0 ? [{ value: "missing", label: savedLabel ?? ui.pivotColumnMissing, disabled: true }] : []),
          { value: "total", label: ui.pivotRowTotal }, ...columns.map((item, i) => ({ value: String(i), label: item.label })),
        ]}
        onValueChange={next => onChange(next === "total" ? undefined : columns[Number(next)]?.column)} />
    </Field>
  );
}

const columnText = (columns: ResultColumn[], column: PivotColumnRef | undefined, missing: string) =>
  column && (columns.find(item => id(item.column) === id(column))?.label ?? missing);

// ── 정렬 ──

export function SortSection({ spec, onSpecChange, result, valueLabels, multi, fieldLabel = key => key }: {
  spec: PivotSpec; onSpecChange: Emit; result?: PivotResult; valueLabels?: Record<string, string>; fieldLabel?: (id: string) => string;
  /** 정렬 기준을 여러 개 두고 특정 열을 고른다 */
  multi?: boolean;
}) {
  const ui = useTableLabels().ui;
  const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<number>();
  const columns = resultColumns(result, spec);
  const single = spec.rowSort as Sort | undefined;
  const leaf = single && result && resolvePivotLeaf(result, spec, single);
  const current = leaf != null && columns.find(item => item.key === leaf);
  const savedLabel = leaf != null && !current ? result?.leafLabels[leaf]?.join(" › ") || leaf : undefined;
  const entry = single && current ? { ...single, leafKey: current.key, column: current.column } : single;
  const entries: Sort[] = spec.prioritySort?.length ? spec.prioritySort : entry ? [entry] : [];
  const axes = expandPivotSpec(spec).axes[0].map(item => ({
    axis: axisKeyOf(item), label: [fieldLabel(item.source), item.transform && item.transform !== "none" && ui.pivotTransformNames[item.transform]].filter(Boolean).join(" "),
  }));
  const targets: Array<Option & { target: Target }> = [
    ...spec.values.map(valueKeyOf).map(valueKey => ({ value: `value:${valueKey}`, label: valueLabels?.[valueKey] ?? valueKey, target: { valueKey } })),
    { value: "name", label: ui.pivotSortLabel, target: {} },
    ...(multi && axes.length > 1 ? axes.map(({ axis, label }) => ({ value: `axis:${axis}`, label, target: { axis } })) : []),
  ];
  const optionOf = (sort: Target) => sort.axis ? `axis:${sort.axis}` : sort.valueKey === undefined ? "name" : `value:${sort.valueKey}`;
  const taken = (target: Target, except = -1) => entries.some((item, i) => i !== except && same(item, target));
  const write = (next: Sort[]) => onSpecChange(sanitizePivotAnalysis({ ...spec, ...pivotSortPatch(next) }));
  const update = (index: number, patch: Sort) => write(entries.map((item, i) => i === index ? patch : item));
  const direction = (target: Target): Sort["direction"] => target.valueKey === undefined ? "asc" : "desc";
  const free = targets.filter(item => !taken(item.target));
  return (
    <Section ref={root} label={ui.pivotRowSort} actions={(!entries.length || (multi && leaf !== null && !savedLabel && !entries.some(item => item.leafKey !== undefined && !item.column))) &&
      <AddMenu focusAfter={() => Array.from(root.current?.querySelectorAll<HTMLElement>("[data-koko-pivot-toggle-item]") ?? []).at(-1)}
        label={ui.pivotAddTo(ui.pivotRowSort)} options={free} onAdd={value => {
        const { target } = targets.find(item => item.value === value)!;
        write([...entries, { ...target, direction: direction(target) }]);
      }} />}>
      {entries.length > 0 && entries.map((sort, index) => {
        const label = targets.find(item => item.value === optionOf(sort))?.label ?? sort.axis ?? sort.valueKey ?? "";
        const column = savedLabel ?? (sort.leafKey !== undefined && (!sort.column || leaf === null) ? ui.pivotColumnMissing : columnText(columns, sort.column, ui.pivotColumnMissing));
        const name = `${ui.pivotRowSort} ${index + 1}`;
        return (
          <Row key={index} index={index} total={entries.length} name={name} label={label}
            detail={[column, ui.pivotDirections[sort.direction]].filter(Boolean).join(" · ")}
            open={open === index} onToggle={() => setOpen(open === index ? undefined : index)}
            onRemove={() => { setOpen(undefined); write(entries.filter((_, i) => i !== index)); }}
            onMove={multi ? (from, to) => {
              if (!entries[to]) return;
              write(reorderList(entries, from, to));
              if (open !== undefined) setOpen(to);
            } : undefined}>
            <Field label={ui.pivotLimitValue}>
              <SingleSelect label={`${name} ${ui.pivotLimitValue}`} className={control} value={optionOf(sort)}
                items={targets.map(item => ({ value: item.value, label: item.label, disabled: taken(item.target, index) }))}
                onValueChange={value => {
                  const { target } = targets.find(item => item.value === value)!;
                  update(index, { ...target, direction: direction(target) });
                }} />
            </Field>
            {(multi && sort.valueKey !== undefined && columns.length > 0 || sort.column || savedLabel) &&
              <ColumnSelect name={name} columns={columns} savedLabel={savedLabel} column={leaf === null || savedLabel ? {} : sort.column ?? (sort.leafKey !== undefined ? {} : undefined)} disabled={!!spec.compare}
                onChange={next => { if (!taken({ valueKey: sort.valueKey, column: next }, index)) update(index, { valueKey: sort.valueKey, ...(next && { column: next, leafKey: columns.find(item => item.column === next)?.key }), direction: sort.direction }); }} />}
            <Field label={ui.pivotSortDirection}>
              <SingleSelect label={`${name} ${ui.pivotSortDirection}`} className={control} value={sort.direction}
                items={Object.entries(ui.pivotDirections).map(([value, label]) => ({ value, label }))}
                onValueChange={next => update(index, { ...sort, direction: next === "asc" ? "asc" : "desc" })} />
            </Field>
          </Row>
        );
      })}
    </Section>
  );
}

// ── 집계 조건 ──

function useOperators(withPercent: boolean): Option[] {
  const ui = useTableLabels().ui;
  return [...Object.entries(ui.pivotHavingOperators).map(([value, label]) => ({ value, label })),
    ...(withPercent ? [{ value: "top_pct", label: `${ui.pivotTop} %` }, { value: "bottom_pct", label: `${ui.pivotBottom} %` }] : [])];
}

function ConditionLimit({ name, operator, value, operators, update, autoFocus }: {
  name: string; operator: Filter["operator"]; value: number; operators: Option[]; autoFocus?: boolean;
  update: (patch: { operator?: Filter["operator"]; value?: number }) => void;
}) {
  const ui = useTableLabels().ui;
  return (
    <div className="grid min-w-0 grid-cols-2 items-start gap-1.5">
      <SingleSelect label={`${name} ${ui.pivotOperator}`} className={control} value={operator} items={operators}
        onValueChange={next => update({
          operator: next as Filter["operator"], ...(percent(next as Filter["operator"]) && !percent(operator) && { value: 10 }),
        })} />
      <NumberInput key={String(percent(operator))} label={`${name} ${ui.pivotThreshold}`} value={value} autoFocus={autoFocus}
        valid={percent(operator) ? n => n > 0 && n <= 100 : undefined} error={percent(operator) ? ui.pivotPercentRange : undefined}
        onChange={next => next !== undefined && update({ value: next })} />
    </div>
  );
}

export function ConditionSection({ spec, onSpecChange, result, valueLabels, config, columnFilters }: {
  spec: PivotSpec; onSpecChange: Emit; result?: PivotResult; valueLabels?: Record<string, string>;
  /** 행 합계만 보는 조건(`spec.having`)을 고칠 설정 훅 */
  config?: UsePivotConfigReturn;
  /** 특정 열과 상위 · 하위 % 조건(`spec.valueFilters`)으로 더한다 */
  columnFilters?: boolean;
}) {
  const ui = useTableLabels().ui;
  const [open, setOpen] = useState<number>();
  const [fresh, setFresh] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const columns = resultColumns(result, spec);
  const operators = useOperators(false);
  const allOperators = useOperators(true);
  const values = spec.values.map(valueKeyOf).map(value => ({ value, label: valueLabels?.[value] ?? value }));
  const filters = spec.valueFilters ?? [];
  const emit = (valueFilters: Filter[]) => onSpecChange(sanitizePivotAnalysis({ ...spec, valueFilters }));
  const having = config?.having ?? [];
  const total = having.length + filters.length;
  const row = (index: number, item: { label: string; column?: string; operator: Filter["operator"]; value: number }, remove: () => void) => {
    const limit = percent(item.operator) ? `${item.operator === "top_pct" ? ui.pivotTop : ui.pivotBottom} ${item.value}%` : `${SYMBOLS[item.operator]} ${item.value.toLocaleString()}`;
    return {
      index, total, name: `${ui.pivotHaving} ${index + 1}`, label: item.label, detail: [item.column, limit].filter(Boolean).join(" · "),
      open: open === index, onToggle: () => { setFresh(false); setOpen(open === index ? undefined : index); },
      onRemove: () => { setOpen(undefined); remove(); },
    };
  };
  return (
    <Section ref={root} label={ui.pivotHaving} actions={
      <AddMenu direct focusAfter={() => root.current?.querySelector<HTMLElement>("input[inputmode]")} label={ui.pivotAddTo(ui.pivotHaving)} options={values} onAdd={valueKey => {
        if (columnFilters || !config) emit([...filters, { valueKey, operator: "gte", value: 0 }]);
        else config.addHaving(valueKey);
        setFresh(true);
        setOpen(columnFilters || !config ? total : having.length);
      }} />}>
      {total > 0 && <>
        {having.map((item, index) => {
          const props = row(index, { label: item.valueOptions.find(option => option.value === item.valueKey)?.label ?? item.valueKey, operator: item.spec.operator, value: item.spec.value }, () => config!.removeHaving(index));
          return (
            <Row key={`having:${index}`} {...props}>
              <Field label={ui.pivotValues}>
                <SingleSelect label={`${props.name} ${ui.pivotValues}`} className={control} value={item.valueKey} items={item.valueOptions}
                  onValueChange={valueKey => config!.setHaving(index, { valueKey })} />
              </Field>
              <Field label={ui.pivotOperator}>
                <ConditionLimit name={props.name} operator={item.spec.operator} value={item.spec.value} operators={operators} autoFocus={fresh}
                  update={patch => config!.setHaving(index, patch as Parameters<UsePivotConfigReturn["setHaving"]>[1])} />
              </Field>
            </Row>
          );
        })}
        {filters.map((filter, i) => {
          const update = (patch: Partial<Filter>) => emit(filters.map((item, j) => i === j ? { ...item, ...patch } : item));
          const props = row(having.length + i, {
            ...filter, label: values.find(item => item.value === filter.valueKey)?.label ?? filter.valueKey, column: columnText(columns, filter.column, ui.pivotColumnMissing),
          }, () => emit(filters.filter((_, j) => i !== j)));
          return (
            <Row key={`filter:${i}`} {...props}>
              <Field label={ui.pivotValues}>
                <SingleSelect label={`${props.name} ${ui.pivotValues}`} className={control} value={filter.valueKey} items={values}
                  onValueChange={valueKey => update({ valueKey })} />
              </Field>
              {(columns.length > 0 || filter.column) && <ColumnSelect name={props.name} columns={columns} column={filter.column} disabled={!!spec.compare} onChange={column => update({ column })} />}
              <Field label={ui.pivotOperator}>
                <ConditionLimit name={props.name} operator={filter.operator} value={filter.value} operators={allOperators} autoFocus={fresh} update={update} />
              </Field>
            </Row>
          );
        })}
      </>}
    </Section>
  );
}

// ── 기간 비교 ──

/** 전월 · 전년 비교 — 축에 연월이나 연도가 없어 견줄 수 없으면 나오지 않는다 */
export function CompareField({ spec, onSpecChange }: { spec: PivotSpec; onSpecChange: Emit }) {
  const ui = useTableLabels().ui;
  const modes = Object.entries(ui.pivotCompareModes).map(([value, label]) => {
    const [period, mode] = value.split("_") as [Compare["period"], Compare["mode"]];
    return { value, label, compare: { period, mode } };
  }).filter(({ compare }) => sanitizePivotAnalysis({ ...spec, compare }).compare);
  if (!modes.length) return null;
  return (
    <Field strong label={ui.pivotCompare}>
      <SingleSelect label={ui.pivotCompare} className={control} value={spec.compare ? `${spec.compare.period}_${spec.compare.mode}` : "off"}
        items={[{ value: "off", label: ui.pivotCompareOff }, ...modes.map(({ value, label }) => ({ value, label }))]}
        onValueChange={next => onSpecChange(sanitizePivotAnalysis({ ...spec, compare: modes.find(item => item.value === next)?.compare }))} />
    </Field>
  );
}

/** 집계 조건 · 정렬 · 기간 비교 편집기. `header` 를 주면 그 열의 집계 조건만 고친다. */
export function PivotCriteria({ spec, onSpecChange, result, header, valueLabels, having = true }: PivotCriteriaProps) {
  return header
    ? <HeaderConditions spec={spec} onSpecChange={onSpecChange} result={result} header={header} />
    : (
      <div className="flex min-w-0 flex-col gap-3 text-sm" data-koko-pivot-criteria="">
        <SortSection multi spec={spec} onSpecChange={onSpecChange} result={result} valueLabels={valueLabels} />
        {having && <ConditionSection columnFilters spec={spec} onSpecChange={onSpecChange} result={result} valueLabels={valueLabels} />}
        <CompareField spec={spec} onSpecChange={onSpecChange} />
      </div>
    );
}

function HeaderConditions({ spec, onSpecChange, result, header }: Pick<PivotCriteriaProps, "spec" | "onSpecChange" | "result"> & { header: NonNullable<PivotCriteriaProps["header"]> }) {
  const ui = useTableLabels().ui;
  const operators = useOperators(true);
  const filters = spec.valueFilters ?? [];
  const column = resultColumns(result, spec).find(item => item.key === header.leafKey)?.column;
  const target: Target = { valueKey: header.valueKey, column };
  const stale = !spec.values.some(item => valueKeyOf(item) === header.valueKey) || (header.leafKey !== null && (!column || !!spec.compare));
  const emit = (valueFilters: Filter[]) => onSpecChange(sanitizePivotAnalysis({ ...spec, valueFilters }));
  const scoped = filters.filter(item => same(item, target));
  return (
    <div className="flex min-w-0 flex-col gap-1.5 text-sm" data-koko-pivot-criteria="">
      {filters.map((filter, i) => {
        const at = scoped.indexOf(filter);
        if (at < 0) return null;
        const name = `${ui.pivotHaving} ${at + 1}`;
        return (
          <div key={`${filters.length}:${i}`} className="flex items-start gap-1">
            <div className="min-w-0 flex-1">
              <ConditionLimit name={name} operator={filter.operator} value={filter.value} operators={operators} autoFocus={at === scoped.length - 1}
                update={patch => emit(filters.map((item, j) => i === j ? { ...item, ...patch } : item))} />
            </div>
            <IconButton className="mt-0.5 hover:text-destructive" label={ui.pivotRemove(name)} onClick={() => emit(filters.filter((_, j) => i !== j))}><XIcon size={14} /></IconButton>
          </div>
        );
      })}
      <Button type="button" variant="ghost" size="sm" className="self-start" disabled={stale}
        onClick={() => emit([...filters, { valueKey: header.valueKey, ...(column && { column }), operator: "gte", value: 0 }])}>
        <span className="inline-flex items-center gap-1.5"><PlusIcon size={14} />{ui.pivotAddTo(ui.pivotHaving)}</span>
      </Button>
    </div>
  );
}
