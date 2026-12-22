import { useState, type ReactNode } from "react";
import { reorderList } from "kokotable/renderers/core";

const controlStyle = { border: "1px solid var(--input, #aaa)", borderRadius: 5, padding: "6px 9px", minHeight: 36 };

function Pick<T extends string>({ name, value, options, label, change }: {
  name: string; value: T; options: T[]; label?: (value: T) => string; change: (value: T) => void;
}) {
  return <select aria-label={name} style={{ ...controlStyle, minWidth: 0, flex: 1 }}
    value={value} onChange={e => change(e.target.value as T)}>
    {options.map(option => <option key={option} value={option}>{label ? label(option) : option}</option>)}
  </select>;
}

function Section({ label, add, children }: { label: string; add?: () => void; children: ReactNode }) {
  return <div role="group" aria-label={label} style={{ display: "grid", alignContent: "start", gap: 6, minWidth: 0 }}>
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
      <strong>{label}</strong>
      <button type="button" style={controlStyle} aria-label={label + " 추가"} onClick={add} disabled={!add}>+ 추가</button>
    </div>
    {children}
  </div>;
}

function List<T>({ name, items, id, render, update, required, sortable = true }: {
  name: string; items: T[]; id: (item: T) => string; render: (item: T, index: number, label: string) => ReactNode;
  update: (next: T[]) => void; required?: boolean; sortable?: boolean;
}) {
  const [from, setFrom] = useState<number>();
  const [menu, setMenu] = useState<number>();
  function move(from: number, to: number) {
    setMenu(undefined);
    if (from === to || to < 0 || to >= items.length) return;
    const keys = items.map(id);
    update(reorderList(keys, from, to).map(key => items[keys.indexOf(key)]));
  }
  return <>{items.map((item, index) => {
    const label = name + " " + (index + 1);
    return <div key={id(item)} style={{ display: "flex", flexWrap: "wrap", gap: 4, minWidth: 0 }}
      onDragOver={e => { if (from != null) e.preventDefault(); }}
      onDrop={e => {
        if (from == null) return;
        e.preventDefault();
        move(from, index);
        setFrom(undefined);
      }}>
      {sortable && items.length > 1 &&
        <button type="button" draggable aria-label={label + " 이동"} style={{ ...controlStyle, cursor: "grab" }}
          onDragStart={e => {
            e.dataTransfer.setData("text/koko-pivot-index", String(index));
            setFrom(index);
          }}
          onDragEnd={() => setFrom(undefined)}
          onKeyDown={e => {
            if (!e.altKey || !["ArrowUp", "ArrowDown"].includes(e.key)) return;
            e.preventDefault();
            move(index, index + (e.key === "ArrowUp" ? -1 : 1));
          }}
          aria-expanded={menu === index} onClick={() => setMenu(menu === index ? undefined : index)}>↕</button>}
      {render(item, index, label)}
      <button type="button" style={controlStyle} disabled={required && items.length === 1} aria-label={label + " 제거"}
        onClick={() => { setMenu(undefined); update(items.filter((_, i) => i !== index)); }}>×</button>
      {menu === index && <div style={{ flexBasis: "100%" }}>
        <button type="button" style={controlStyle} disabled={!index} onClick={() => move(index, index - 1)}>위로 이동</button>
        <button type="button" style={controlStyle} disabled={index === items.length - 1} onClick={() => move(index, index + 1)}>아래로 이동</button>
      </div>}
    </div>;
  })}</>;
}

function Swap({ swap }: { swap: () => void }) {
  return <button type="button" style={controlStyle} onClick={swap}>행·열 교환</button>;
}

export function MetricGroup({ options, value, onChange }: {
  options: { key: string; label: string }[]; value: string; onChange: (key: string) => void;
}) {
  return <div role="group" aria-label="피벗 값" style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
    {options.map(({ key, label }) => <button type="button" key={key} aria-pressed={value === key}
      style={{ ...controlStyle, fontWeight: 600, ...(key === value ? {
        color: "var(--background, Canvas)", background: "var(--foreground, CanvasText)",
      } : {}) }} onClick={() => { if (key !== value) onChange(key); }}>{label}</button>)}
  </div>;
}

export const pivotControls = { Pick, Section, List, Swap, MetricGroup };
