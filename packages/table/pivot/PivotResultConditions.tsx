'use client';
import { useContext, useMemo, useState } from "react";
import { pivotColumnRefs, type PivotColumnRef, type PivotResult, type PivotSpec, type PivotState, type PivotValueFilter, type PivotValueFormat } from "kokotable";
import { expandPivotSpec, formatLocaleNumber, KokoAppContext, pivotSpecAtDepth, resolvePivotLeaf } from "kokotable/engine";
import { pivotSpecKey, usePivotConfig, useTableLabels, type PivotField } from "kokotable/renderers/core";
import { cn } from "../../renderers/core/src/elements/controls";
import { FilterIcon, XIcon } from "../icons";
import { SingleSelect } from "../kit";
import { Button, Input } from "../ui";
import { control, Field, IconButton } from "./panelParts";

/** 결과 조건 편집에 사용하는 명세, 결과 열, 필드와 변경 콜백. */
export interface PivotResultConditionsProps {
  spec: PivotSpec;
  onSpecChange: (next: PivotSpec) => void;
  result?: PivotResult;
  fields?: readonly PivotField[];
  valueLabels?: Record<string, string>;
  className?: string;
}

// 현재 갈래와 깊이로 편집하되, 조건을 바꿔도 프리셋의 시작 위치에 덮어쓰지 않는다.
export function positionedConditions(spec: PivotSpec, onSpecChange: (next: PivotSpec) => void, pivot?: PivotState) {
  if (!pivot) return { spec, onSpecChange };
  // 서버는 빈 경로를 생략한다. 응답 전후 같은 편집 대상을 같은 키로 비교한다.
  const requested = pivot.requestedPosition;
  const values = (axis: "rows" | "columns") => requested
    ? requested.path?.[axis] ?? [] : pivot.path[axis].map(step => step.value);
  return {
    spec: { ...spec, depth: requested?.depth ?? pivot.depth, path: { rows: values("rows"), columns: values("columns") } },
    onSpecChange(next: PivotSpec) {
      const { path: _path, depth: _depth, ...changes } = next;
      onSpecChange({ ...changes, ...(spec.path && { path: spec.path }), ...(spec.depth && { depth: spec.depth }) });
    },
  };
}

type Operator = PivotValueFilter["operator"] | "top" | "bottom" | "contains" | "startsWith";
type Target = { id: string; axis: 0 | 1; index: number; name: string; scope: string; first: boolean; last: boolean; hidden?: boolean };
type Condition = {
  target: Target; operator: Operator; input: string; valueKey: string;
  column?: PivotColumnRef; leafKey?: string;
  // 행이 한 단계뿐이어도 기존 조건은 처음 읽은 자리에서 고친다.
  origin?: "having" | "valueFilters" | "topN" | "name" | "rank";
  index?: number;
};
const isName = (op: Operator) => op === "contains" || op === "startsWith";
const isRank = (op: Operator) => op === "top" || op === "bottom";
const isPercent = (op: Operator) => op === "top_pct" || op === "bottom_pct";
const columnId = (ref: PivotColumnRef) => JSON.stringify(Object.keys(ref).sort().map(key => [key, ref[key]]));
const rawValue = (format?: PivotValueFormat) => format?.percent || (format?.scale ?? 1) !== 1;
const numericInput = (text: string) => /^[+-]?(?:(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text.trim())
  ? Number(text.replaceAll(",", "")) : NaN;

function resultColumns(result: PivotResult | undefined, spec: PivotSpec) {
  if (!result) return [];
  const refs = pivotColumnRefs(result, spec);
  const labels = new Set<string>();
  const repeated = new Set<string>();
  const items = result.leafKeys.filter(key => key !== "").map(key => {
    const label = result.leafLabels[key]?.join(" › ") || key;
    if (labels.has(label)) repeated.add(label);
    labels.add(label);
    const column = refs.get(key);
    return { key, column, id: column && columnId(column), label };
  });
  return items.map(item => repeated.has(item.label) ? { ...item, label: `${item.label} (${item.key})` } : item);
}

function replaceAt<T>(list: T[] = [], index: number | undefined, item?: T) {
  const next = list.slice();
  next.splice(index ?? next.length, index === undefined ? 0 : 1, ...item === undefined ? [] : [item]);
  return next;
}

/** 이름 · 개수 · 수치 조건을 한 자리에서 고친다. 적용하기 전에는 표 명세를 건드리지 않는다. */
export function PivotResultConditions({ spec, onSpecChange, result, fields, valueLabels, className }: PivotResultConditionsProps) {
  const ui = useTableLabels().ui;
  const text = ui.pivotConditions;
  const locale = useContext(KokoAppContext)?.defaults?.locale;
  const expanded = expandPivotSpec(spec);
  const config = usePivotConfig({ spec: expanded, onChange: onSpecChange, fields });
  const [draft, setDraft] = useState<(Condition & { base: string })>();
  const columns = useMemo(() => resultColumns(result, spec), [result, spec]);
  const values = config.values.map(v => ({ value: v.key, label: valueLabels?.[v.key] ?? v.label }));
  const operators = {
    top: ui.pivotTop, bottom: ui.pivotBottom, ...ui.pivotHavingOperators,
    top_pct: `${ui.pivotTop} %`, bottom_pct: `${ui.pivotBottom} %`, contains: ui.pivotContains, startsWith: ui.pivotStartsWith,
  };
  const view = pivotSpecAtDepth(expanded);
  const targets: Target[] = [];
  const rows: Target[] = [];
  const conditions: Condition[] = [];
  for (const axis of [0, 1] as const) {
    const key = axis === 0 ? "rows" : "columns";
    const levels = config[key];
    const start = view.path?.[key]?.length ?? 0;
    levels.forEach(({ label: name, spec: { filter } }, index) => {
      const parent = levels[index - 1];
      // 갈래 안에서 한 단계만 보여도 첫 행 조건은 원래 첫 단계에, 집계 조건은 실제 말단에만 추가한다.
      const target = { id: `${axis}:${index}`, axis, index, name, scope: parent ? text.scope(parent.label, name) : name,
        first: axis === 0 && index === 0, last: axis === 0 && index === levels.length - 1,
        hidden: index < start || index >= view.axes[axis].length };
      if (axis === 0) rows.push(target);
      if (!target.hidden) targets.push(target);
      if (filter?.text) conditions.push({ target, origin: "name", operator: filter.operator ?? "contains", input: filter.text, valueKey: "" });
      const rank = filter?.topN;
      if (rank) conditions.push({ target, origin: "rank", operator: rank.bottom ? "bottom" : "top", input: String(rank.count), valueKey: rank.valueKey });
    });
  }
  const all: Target = { id: "all", axis: 0, index: -1, name: ui.pivotAll, scope: ui.pivotAll, first: true, last: true };
  // 엔진은 기존 조건을 보이는 첫 단계·마지막 단계에서 평가한다. 원래 대상과 다르면 둘 다 밝히고 삭제만 허용한다.
  const scoped = (target: Target = all, current?: Target) => target.hidden && current
    ? { ...target, scope: `${target.scope} (${ui.pivotResult}: ${current.scope})` } : target;
  const visibleFirst = rows[view.path?.rows?.length ?? 0];
  const first = scoped(rows[0], visibleFirst);
  const last = scoped(rows[rows.length - 1], rows[view.axes[0].length - 1]);
  const top = spec.topN;
  if (top) conditions.push({ target: first, origin: "topN", operator: top.bottom ? "bottom" : "top", input: String(top.count), valueKey: top.valueKey, leafKey: top.leafKey, column: top.column });
  spec.valueFilters?.forEach(({ operator, value, valueKey, column }, index) => {
    conditions.push({ target: first, origin: "valueFilters", index, operator, input: String(value), valueKey, column });
  });
  config.having.forEach(({ spec: h, valueKey }, index) => {
    conditions.push({ target: last, origin: "having", index, operator: h.operator, input: String(h.value), valueKey: h.valueKey ?? valueKey });
  });
  const columnOf = (c: Condition) => {
    if (c.leafKey !== undefined && result) {
      const key = resolvePivotLeaf(result, spec, c);
      return columns.find(item => item.key === key);
    }
    if (!c.column) return;
    const id = columnId(c.column);
    return columns.find(item => item.id === id);
  };
  const missingColumn = (c: Condition) => `${ui.pivotColumnMissing}: ${c.leafKey ?? JSON.stringify(c.column)}`;
  const hasColumn = (c: Condition) => !!c.column || c.leafKey !== undefined;
  const metricLabel = (c: Condition) => values.find(v => v.value === c.valueKey)?.label
    ?? (c.origin === "having" && spec.having?.[c.index!]?.valueKey === undefined ? config.having[c.index!]?.valueOptions[0]?.label : undefined)
    ?? c.valueKey;
  function summary(c: Condition) {
    const { target, operator, input } = c;
    const axis = target.axis === 0 ? ui.pivotRowDepth : ui.pivotColumnDepth;
    const prefix = `${axis} · ${target.scope}`;
    if (isName(operator)) return `${text.name(prefix)} ${text.compare(`“${input}”`, operators[operator])}`;
    const column = hasColumn(c) ? `${columnOf(c)?.label ?? missingColumn(c)} · ` : "";
    const subject = `${prefix} · ${column}${metricLabel(c)}`;
    if (isRank(operator)) return `${subject} ${text.rank(operators[operator], input)}`;
    if (isPercent(operator)) return `${subject} ${operator === "top_pct" ? ui.pivotTop : ui.pivotBottom} ${input}%`;
    const format = config.values.find(v => v.key === c.valueKey)?.spec.format ?? result?.formats?.[c.valueKey];
    const number = formatLocaleNumber(numericInput(input), { maximumSignificantDigits: 17 }, locale);
    const threshold = rawValue(format) ? `${text.raw} ${number}` : `${number}${format?.unit ?? ""}`;
    return `${subject} ${text.compare(threshold, operators[operator])}`;
  }

  function commit(c: Condition, remove = false) {
    const { target, origin, index, valueKey, operator, column } = c;
    const value = numericInput(c.input);
    const next = { ...spec };
    if (origin === "topN") {
      if (remove) delete next.topN;
      else {
        const selected = columnOf(c);
        next.topN = { valueKey, count: value, bottom: operator === "bottom",
          ...(selected && (selected.column ? { leafKey: selected.key, column: selected.column } : { leafKey: c.leafKey, column: c.column })) };
      }
    } else if (isName(operator) || isRank(operator)) {
      const { axis, index: level } = target;
      const step = expanded.axes[axis][level]!;
      const filter = { ...step.filter };
      if (isName(operator)) {
        if (remove) { delete filter.text; delete filter.operator; }
        else { filter.text = c.input.trim(); filter.operator = operator; }
      } else if (remove) delete filter.topN;
      else filter.topN = { count: value, valueKey, bottom: operator === "bottom" };
      const updated = { ...step };
      if (filter.text || filter.topN) updated.filter = filter;
      else delete updated.filter;
      // 자동으로 생긴 날짜 단계에 직접 조건을 걸 때만 그 단계를 명세에 넣는다.
      const original = spec.axes[axis].indexOf(step);
      next.axes = [...spec.axes];
      next.axes[axis] = original < 0 ? replaceAt(expanded.axes[axis], level, updated) : replaceAt(spec.axes[axis], original, updated);
    } else if (origin === "valueFilters" || (!origin && target.first) || isPercent(operator)) {
      next.valueFilters = replaceAt(spec.valueFilters, index, remove ? undefined : { operator, valueKey, value, ...(column && { column }) });
      if (!next.valueFilters.length) delete next.valueFilters;
    } else {
      const previous = index === undefined ? undefined : spec.having?.[index];
      const metric = config.values.find(v => v.key === valueKey);
      // 원본 집계를 쓰던 조건은 연산자나 숫자만 고쳐도 계산 시점이 바뀌지 않아야 한다.
      const keep = previous && (previous.valueKey ?? config.having[index!]!.valueKey) === valueKey;
      const basis = keep ? previous : metric && { source: metric.spec.source, agg: metric.spec.agg, valueKey };
      if (!remove && !basis) return;
      next.having = replaceAt(spec.having, index, !remove && basis ? { ...basis, operator, value } : undefined);
      if (!next.having.length) delete next.having;
    }
    setDraft(undefined);
    onSpecChange(next);
  }

  const rankTaken = (t: Target) => !!expanded.axes[t.axis][t.index]?.filter?.topN || (t.id === visibleFirst?.id && !!top);
  const nameTaken = (t: Target) => !!expanded.axes[t.axis][t.index]?.filter?.text;
  const defaults = (target: Target) => {
    const valueKey = values[0]?.value;
    if (valueKey !== undefined && !rankTaken(target)) return { target, operator: "top", input: "2", valueKey } as const;
    if (valueKey !== undefined && (target.first || target.last)) return { target, operator: "gte", input: "", valueKey } as const;
    if (!nameTaken(target)) return { target, operator: "contains", input: "", valueKey: "" } as const;
  };
  const initial = targets.map(defaults).find(item => item !== undefined);
  function begin(c: Condition) { setDraft({ ...c, base: pivotSpecKey(spec) }); }

  function editor(c: Condition & { base: string }) {
    const { operator, input, target, origin } = c;
    const name = isName(operator), rank = isRank(operator);
    const metric = config.values.find(v => v.key === c.valueKey);
    const byColumn = origin === "topN" || (target.first && !name && !rank && origin !== "having");
    const choices = columns.filter(item => item.column);
    const selected = columnOf(c);
    const stale = c.base !== pivotSpecKey(spec);
    const number = numericInput(input);
    const raw = !name && !rank && !isPercent(operator) && rawValue(metric?.spec.format ?? result?.formats?.[c.valueKey]);
    const error = stale ? text.stale
      : !name && !metric && !(origin === "having" && spec.having?.[c.index!]?.valueKey === undefined) ? text.selectValue
      : hasColumn(c) && (!selected || spec.compare) ? text.selectColumn
      : !input.trim() ? (name ? text.search : ui.pivotNumberRequired)
      : name ? undefined
      : !Number.isFinite(number) ? ui.pivotNumberRequired
      : rank && (!Number.isSafeInteger(number) || number < 1) ? text.count
      : isPercent(operator) && (number <= 0 || number > 100) ? ui.pivotPercentRange : undefined;
    const update = (patch: Partial<Condition>) => setDraft({ ...c, ...patch });
    const ops = (Object.keys(operators) as Operator[]).filter(op => {
      if (name || isName(op)) return name && isName(op);
      if (origin && isRank(op) !== rank) return false;
      if (isRank(op)) return !!origin || !rankTaken(target);
      if (isPercent(op)) return target.first && origin !== "having";
      return target.first || target.last;
    });
    return (
      <div role="group" aria-label={ui.compactFilterEdit} className="flex min-w-0 max-w-sm flex-col gap-2" onKeyDown={event => {
        if (event.nativeEvent.isComposing || event.defaultPrevented || !event.currentTarget.contains(event.target as Node)) return;
        if (event.key === "Escape") { event.stopPropagation(); setDraft(undefined); }
        if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
          event.preventDefault(); event.stopPropagation();
          if (!error) commit(c);
        }
      }}>
        <Field label={ui.linearTarget}>
          <SingleSelect label={text.target} className={control} value={target.id} disabled={!!origin || stale}
            items={(origin || stale ? [target] : targets).map(t => ({ value: t.id,
              label: `${t.axis === 0 ? ui.pivotRowDepth : ui.pivotColumnDepth} · ${t.scope}`, disabled: !origin && !defaults(t) }))}
            onValueChange={id => {
              const chosen = targets.find(t => t.id === id);
              const next = chosen && defaults(chosen);
              if (next) begin(next);
            }} />
        </Field>
        <Field label={ui.pivotLimitValue}>
          <SingleSelect label={text.by} className={control} value={name ? "name" : `value:${c.valueKey}`} disabled={!!origin && name}
            items={[
              ...(!name && !metric ? [{ value: `value:${c.valueKey}`, label: metricLabel(c) }] : []),
              ...values.map(v => ({ value: `value:${v.value}`, label: v.label, disabled: !!origin ? name : !target.first && !target.last && rankTaken(target) })),
              { value: "name", label: text.name(target.name), disabled: origin ? !name : nameTaken(target) },
            ]}
            onValueChange={key => {
              if (key === "name") update({ operator: "contains", input: "", column: undefined, valueKey: "" });
              else update({ ...(name && defaults(target)), valueKey: key.slice(6) });
            }} />
        </Field>
        <Field label={text.condition}>
          <div className="flex min-w-0 flex-wrap gap-1.5">
            <SingleSelect className={cn(control, "flex-1 basis-22")} label={text.operator} value={operator}
              items={ops.map(value => ({ value, label: operators[value] }))}
              onValueChange={key => {
                const op = key as Operator;
                update({ operator: op, input: isRank(op) !== rank ? isRank(op) ? "2" : "" : input,
                  ...(isRank(op) && origin !== "topN" && { column: undefined }) });
              }} />
            <Input aria-label={text.input} autoFocus value={input} placeholder={name ? ui.textPlaceholder : rank ? ui.pivotLimitCount : raw ? text.raw : ui.numberPlaceholder}
              className="h-8 min-w-0 flex-1 basis-20" inputMode={name ? "text" : rank ? "numeric" : "decimal"}
              aria-invalid={!!error && !!input} onFocus={e => e.currentTarget.select()}
              onChange={e => update({ input: e.target.value })} />
          </div>
        </Field>
        {byColumn && (hasColumn(c) || (!spec.compare && choices.length > 0)) && (
          <Field label={text.column}>
            <SingleSelect label={text.column} className={control} value={selected ? `key:${selected.key}` : hasColumn(c) ? "missing" : "total"}
              items={[{ value: "total", label: ui.pivotRowTotal },
                ...(selected && !selected.column ? [{ value: `key:${selected.key}`, label: selected.label, disabled: true }] : []),
                ...(hasColumn(c) && !selected ? [{ value: "missing", label: missingColumn(c), disabled: true }] : []),
                ...choices.map(item => ({ value: `key:${item.key}`, label: item.label, disabled: !!spec.compare }))]}
              onValueChange={key => {
                const item = choices.find(option => `key:${option.key}` === key);
                update(origin === "topN" ? { leafKey: item?.key, column: item?.column } : { column: item?.column });
              }} />
          </Field>
        )}
        {error ? (input || stale) && <small role="alert" className="text-xs text-destructive">{error}</small>
          : <span className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{summary(c)}</span>}
        {raw && <small className="text-xs text-muted-foreground">{text.rawHint}</small>}
        {!name && (spec.compare || metric?.spec.showAs && metric.spec.showAs !== "value") &&
          <small className="text-xs text-muted-foreground">{text.beforeCalculation(metricLabel(c))}</small>}
        <div className="flex justify-end gap-2">
          <Button type="button" size="sm" variant="ghost" onClick={() => setDraft(undefined)}>{ui.cancel}</Button>
          <Button type="button" size="sm" disabled={!!error} onClick={() => commit(c)}>{ui.pivotApply}</Button>
        </div>
      </div>
    );
  }

  if (!targets.length && !conditions.length && !draft) return null;
  return (
    <div className={cn("flex min-w-0 flex-col gap-2 text-sm", className)} data-koko-pivot-result-conditions="">
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        {conditions.map(c => {
          const label = summary(c);
          return (
            <div key={`${c.target.id}:${c.origin}:${c.index ?? ""}`} className="flex min-w-0 max-w-full items-center rounded-md bg-muted">
              <button type="button" className="min-w-0 rounded-md px-2 py-1 text-left text-sm [overflow-wrap:anywhere] enabled:cursor-pointer enabled:hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                disabled={!!draft || c.target.hidden} onClick={() => begin(c)}>{label}</button>
              <IconButton label={ui.pivotRemove(label)} disabled={!!draft} className="hover:text-destructive" onClick={() => commit(c, true)}><XIcon size={14} /></IconButton>
            </div>
          );
        })}
        {!draft && initial && <Button type="button" size="sm" variant="ghost" onClick={() => begin(initial)}>
          <span className="inline-flex items-center gap-1.5"><FilterIcon size={15} />{ui.compactFilterPlaceholder}</span>
        </Button>}
      </div>
      {draft && editor(draft)}
    </div>
  );
}
