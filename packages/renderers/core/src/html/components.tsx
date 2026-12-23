'use client';
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useEditInput, useDateEditInput } from "../body/useEditInput";
import { useRenderer, type RendererAppearance, type RendererColumnMenuProps, type RendererComponents, type Renderer } from "../renderer";
import type { CellEditorProps } from "../body/useCell";
import type { RendererPrimitives } from "../../index";

function ColumnMenu({ entries, label, anchorElement, anchorPosition, close, style, className }: RendererColumnMenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  const dismiss = useRef(close);
  dismiss.current = close;
  useEffect(() => {
    const menu = ref.current!;
    menu.querySelector<HTMLElement>("button:enabled")?.focus();
    const outside = (event: PointerEvent) => {
      if (!menu.contains(event.target as Node) && !anchorElement?.contains(event.target as Node)) dismiss.current();
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [anchorElement]);
  const rect = anchorElement?.getBoundingClientRect();
  const renderer = useRenderer();
  return createPortal(
    <div ref={ref} role="menu" aria-label={label} className={className}
      style={{ position: "fixed", zIndex: 1500, left: Math.max(0, Math.min(window.innerWidth - 216, anchorPosition?.left ?? rect?.left ?? 0)),
        top: Math.max(0, Math.min(window.innerHeight / 2, anchorPosition?.top ?? rect?.bottom ?? 0)), display: "grid",
        background: "Canvas", color: "CanvasText", maxHeight: "48vh", overflow: "auto", padding: 6, boxShadow: "0 2px 14px #0003", ...style }}
      onKeyDown={event => {
        event.stopPropagation();
        if (event.key === "Escape" || event.key === "Tab") {
          close();
          anchorElement?.focus();
          return;
        }
        const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button:enabled"));
        const index = items.indexOf(document.activeElement as HTMLButtonElement);
        const next = { Home: 0, End: items.length - 1, ArrowDown: index + 1, ArrowUp: index - 1 }[event.key];
        if (next !== undefined) {
          event.preventDefault();
          items[(next + items.length) % items.length]?.focus();
        }
      }}>
      {entries.map(item => item.divider ? <hr key={item.key} /> :
        <button key={item.key} type="button" role="menuitem" disabled={item.disabled}
          {...renderer.slot("menuItem", { disabled: item.disabled })}
          onClick={() => { item.onSelect(); anchorElement?.focus(); }}>{item.icon}{item.label}</button>)}
    </div>, document.body,
  );
}

type EditProps<T> = CellEditorProps<T> & RendererAppearance;
function DateEditor<T>(props: EditProps<T>) {
  const withTime = props.spec.kind === "datetime";
  const input = useDateEditInput({ ...props, withTime, cancelUnchanged: props.cancelOnClickAway });
  return <div ref={input.boxRef} onClick={e => e.stopPropagation()} onBlur={e => {
    if (!e.currentTarget.contains(e.relatedTarget)) input.commit();
  }} onKeyDown={e => { if (!e.nativeEvent.isComposing) input.onKeyDown(e); }}>
    <input aria-label="날짜 편집" type="date" className={props.className} style={props.style}
      value={input.date} aria-invalid={input.invalidDate || undefined} onChange={e => input.onDateChange(e.target.value)} />
    {withTime && <input aria-label="시간 편집" type="time" value={input.time} aria-invalid={input.invalidTime || undefined} onChange={e => input.setTime(e.target.value)} />}
  </div>;
}

function EditInput<T>(props: EditProps<T>) {
  const input = useEditInput(props);
  const shared = { className: props.className, style: props.style, autoFocus: props.autoFocus, "aria-label": "값 편집" };
  if (input.kind === "date" || input.kind === "datetime") return <DateEditor {...props} />;
  if (input.kind === "boolean") return <input {...shared} type="checkbox" checked={input.checked}
    onChange={event => input.toggle(event.target.checked)} onKeyDown={input.onCancelKey} />;
  if (input.kind === "select") return <select {...shared} value={input.local} onChange={event => input.select(event.target.value)}
    onKeyDown={input.onCancelKey} onBlur={props.cancelOnClickAway && !props.persistent ? props.onCancel : undefined}>
    {input.options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
  </select>;
  return <input {...shared} type={input.inputType} value={input.local} aria-invalid={input.invalid || undefined} onChange={e => input.setLocal(e.target.value)}
    onBlur={input.commit} onKeyDown={e => { if (!e.nativeEvent.isComposing) input.onKeyDown(e); }} />;
}

/** UI 패키지 없이 쓰는 표의 자리 부품 — 행 · 칸 · 단추 · 입력기 · 열 메뉴를 HTML 요소로 그린다. */
export const htmlComponents: RendererComponents = {
  Table: props => <table {...props} />,
  Row: props => <tr {...props} />,
  HeaderCell: props => <th {...props} />,
  Cell: ({ state: _state, ...props }) => <td {...props} />,
  Button: props => <button type="button" {...props} />,
  TextInput: ({ columnId: _id, onValueChange, onChange, ...props }) =>
    <input {...props} onChange={e => { onChange?.(e); if (!e.defaultPrevented) onValueChange(e.target.value); }} />,
  ColumnMenu, EditInput,
};

/**
 * 기본 HTML 렌더러 — 렌더러 선언의 예시다. 기본 부품 12개를 클래스 없는 맨 HTML 요소로 적었다(모양은 꾸미지 않았다).
 * 나머지 자리(팝오버 · 메뉴 · 필터 입력기 …)는 이 12개로 그린 공통 구현을 쓴다.
 * 자기 렌더러는 같은 모양으로 적거나 `defineRenderer(htmlRenderer, { parts: { Button: MyButton } })` 처럼 필요한 것만 바꾼다.
 */
export const htmlRenderer = {
  parts: {
    Button: ({ variant: _variant, size: _size, ...props }) => <button type="button" {...props} />,
    Badge: ({ variant: _variant, ...props }) => <span {...props} />,
    Input: props => <input {...props} />,
    Label: props => <label {...props} />,
    Skeleton: props => <div aria-busy {...props} />,
    Separator: () => <hr />,
    TableHeader: props => <thead {...props} />,
    TableBody: props => <tbody {...props} />,
    TableFooter: props => <tfoot {...props} />,
    TableRow: props => <tr {...props} />,
    TableHead: props => <th {...props} />,
    TableCell: props => <td {...props} />,
  } satisfies RendererPrimitives,
} satisfies Renderer;
