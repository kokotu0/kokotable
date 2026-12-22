import { useEffect, useState } from "react";
import type { pivotControls } from "./NativeControls";
import type { HavingOperator } from "kokotable/engine";
import type { PivotColumnSpec, PivotValueSpec } from "kokotable";
import {
  aggLabel, TRANSFORM_LABELS, aggOptions, filterOptions, measureKey, measureLabel,
  transformOptions, type Config, type Dataset, type Field,
} from "./model";

export type PivotPanelProps = {
  dataset: Dataset;
  config: Config;
  onChange: (config: Config) => void;
  onInvalid?: (name: string, error: boolean) => void;
};

function replace<T>(list: T[], index: number, item: T) {
  return list.map((entry, i) => i === index ? item : entry);
}

const operators: Record<HavingOperator, string> = {
  eq: "같음", ne: "다름", gte: "이상", lte: "이하", gt: "초과", lt: "미만",
};

function Threshold({ name, rule, change, onInvalid }: { name: string; rule: Config["having"][number]; change: (value: number) => void; onInvalid: PivotPanelProps["onInvalid"] }) {
  const { value } = rule;
  const [draft, setDraft] = useState<string>();
  const [previous, setPrevious] = useState(rule);
  const valid = (text: string) => /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(text) && Number.isFinite(Number(text));
  if (previous !== rule) {
    setPrevious(rule);
    if (draft != null && (!valid(draft) || Number(draft) !== value)) setDraft(undefined);
  }
  const error = draft != null && !valid(draft);
  useEffect(() => {
    if (!error || !onInvalid) return;
    onInvalid(name, true);
    return () => onInvalid(name, false);
  }, [name, error, onInvalid]);
  return (
    <div style={{ flex: 1, minWidth: 0 }}>
      <input aria-label={name} inputMode="decimal" aria-invalid={error} value={draft ?? value}
        style={{ width: "100%", padding: 7, border: "1px solid " + (error ? "#ca3030" : "var(--input, #aaa)"), borderRadius: 5, color: "inherit", background: "transparent" }}
        onKeyDown={event => {
          if (event.key === "Escape" && draft != null) {
            event.stopPropagation();
            setDraft(undefined);
          }
        }}
        onBlur={() => { if (!error) setDraft(undefined); }}
        onChange={event => {
          const text = event.target.value;
          setDraft(text);
          if (valid(text) && Number(text) !== value) change(Number(text));
        }} />
      {error && <small role="alert">숫자를 입력하세요</small>}
    </div>
  );
}

export function ConfigPanel({ dataset, config, onChange, onInvalid, controls }: PivotPanelProps & { controls: typeof pivotControls }) {
  const { Pick, Section, List, Swap } = controls;
  const { axes, values, filters, having, sort } = config;
  const { fields } = dataset;
  const field = (source: string) => fields.find(f => f.id === source)!;
  const fieldName = (source: string) => field(source).label;
  const patch = (changes: Partial<Config>) => onChange({ ...config, ...changes });
  const unused = fields.filter(f => f.axis !== false && !axes.flat().some(axis => axis.source === f.id));
  const measureNames = new Map(values.map(value => [measureKey(value), measureLabel(dataset, value)]));
  const sortable = values.filter(v => dataset.rows.length || v.agg !== "count_distinct");
  const sortNames = new Map<string, string>([["label", "행 이름"], ...sortable.map(v => [measureKey(v), measureLabel(dataset, v)] as const)]);
  const nextSort = [...sortNames.keys()].find(key => !sort.some(s => s.key === key));
  const freeFilters = fields.filter(f => !filters.some(item => item.source === f.id) && filterOptions(dataset, f.id).length);
  const newFilter = (source: string) => ({ source, value: filterOptions(dataset, source)[0] });
  const available = (f: Field, except?: number) => aggOptions(f).filter(agg =>
    !values.some((value, i) => except !== i && value.source === f.id && value.agg === agg));
  const nextValue = fields.find(f => available(f).length);
  function setValues(next: PivotValueSpec[]) {
    const keys = new Set(next.map(measureKey));
    patch({
      values: next,
      having: having.filter(item => keys.has(measureKey(item))),
      sort: sort.filter(item => item.key === "label" || keys.has(item.key)),
    });
  }
  const grid = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 315px), 1fr))", gap: 16 };
  return <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 12 }}>
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
      <small>손잡이를 끌거나 Alt + ↑↓로 순서를 바꾸세요.</small>
      <Swap swap={() => patch({ axes: [axes[1], axes[0]] })} />
    </div>
    <div style={grid}>
      {axes.map((items, side) => {
        const name = side === 0 ? "행" : "열";
        const update = (next: PivotColumnSpec[]) => patch({ axes: side === 0 ? [next, axes[1]] : [axes[0], next] });
        return (
          <Section key={name} label={name} add={unused.length ? () => update([...items, { source: unused[0].id }]) : undefined}>
            <List name={name} items={items} required id={item => item.source} update={update} render={(item, i, label) => {
              const transforms = transformOptions(field(item.source));
              return <>
                <Pick name={label + " 필드"} value={item.source} options={[item.source, ...unused.map(f => f.id)]}
                  label={fieldName} change={source => update(replace(items, i, { source }))} />
                {transforms.length > 1 && <Pick name={label + " 묶기"} value={item.transform ?? "none"} options={transforms}
                  label={t => TRANSFORM_LABELS[t]} change={transform => update(replace(items, i, { ...item, transform }))} />}
              </>;
            }} />
          </Section>
        );
      })}
      <Section label="값" add={nextValue && (() => setValues([...values, { source: nextValue.id, agg: available(nextValue)[0] }]))}>
        <List name="값" items={values} required id={measureKey} update={setValues} render={(item, i, label) => <>
          <Pick name={label + " 필드"} value={item.source} options={fields.filter(f => available(f, i).length).map(f => f.id)}
            label={fieldName} change={source => setValues(replace(values, i, { source, agg: available(field(source), i)[0] }))} />
          <Pick name={label + " 집계"} value={item.agg} options={available(field(item.source), i)}
            label={aggLabel} change={agg => setValues(replace(values, i, { source: item.source, agg }))} />
        </>} />
      </Section>
    </div>
    <div style={{ ...grid, paddingTop: 8, borderTop: "1px solid var(--border, #aaa5)" }}>
      {!!dataset.rows.length && <Section label="원본 필터" add={freeFilters.length ? () => patch({ filters: [...filters, newFilter(freeFilters[0].id)] }) : undefined}>
        <List sortable={false} name="원본 필터" items={filters} id={item => item.source} update={filters => patch({ filters })} render={(item, i, label) => <>
          <Pick name={label + " 필드"} value={item.source} options={[item.source, ...freeFilters.map(f => f.id)]}
            label={fieldName} change={source => patch({ filters: replace(filters, i, newFilter(source)) })} />
          <Pick name={label + " 항목"} value={item.value} options={filterOptions(dataset, item.source)}
            change={value => patch({ filters: replace(filters, i, { ...item, value }) })} />
        </>} />
      </Section>}
      <Section label="집계 조건" add={() => patch({ having: [...having, { ...values[0], operator: "gte", value: 0 }] })}>
        <List sortable={false} name="집계 조건" items={having} id={item => String(having.indexOf(item))} update={having => patch({ having })}
          render={(item, i, label) => <>
            <Pick name={label + " 값"} value={measureKey(item)} options={[...measureNames.keys()]}
              label={key => measureNames.get(key)!} change={key => patch({ having: replace(having, i, { ...item, ...values.find(v => measureKey(v) === key)! }) })} />
            <Pick name={label + " 비교"} value={item.operator} options={Object.keys(operators) as HavingOperator[]}
              label={op => operators[op]} change={operator => patch({ having: replace(having, i, { ...item, operator }) })} />
            <Threshold onInvalid={onInvalid} name={label + " 기준"} rule={item} change={value => patch({ having: replace(having, i, { ...item, value }) })} />
          </>} />
      </Section>
      <Section label="행 정렬" add={nextSort ? () => patch({ sort: [...sort, { key: nextSort, desc: false }] }) : undefined}>
        <List name="행 정렬" items={sort} id={item => item.key} update={sort => patch({ sort })} render={(item, i, label) => <>
          <Pick name={label + " 기준"} value={item.key} options={[...sortNames.keys()].filter(key => key === item.key || !sort.some(s => s.key === key))}
            label={key => sortNames.get(key)!} change={key => patch({ sort: replace(sort, i, { ...item, key }) })} />
          <Pick name={label + " 방향"} value={item.desc ? "내림차순" : "오름차순"} options={["오름차순", "내림차순"]}
            change={direction => patch({ sort: replace(sort, i, { ...item, desc: direction === "내림차순" }) })} />
        </>} />
      </Section>
    </div>
  </div>;
}
