import { useId } from "react";
import type { ExampleControl, ExampleControlEnv, ExampleControlValues } from "../_shared/contract";
import "./controls.css";

/** 선언의 기본값으로 연다 */
export function initialControls(controls: ExampleControl[] | undefined): ExampleControlValues {
  return Object.fromEntries((controls ?? []).map((c) => [c.key, c.default]));
}

/** 공통 설정과 조합할 수 없는 선택은 이 표와 코드에서만 잠시 바꾼다. */
export function effectiveControls(controls: ExampleControl[] | undefined, values: ExampleControlValues, env: ExampleControlEnv) {
  const active = { ...values };
  for (const option of controls ?? []) {
    if (option.disabledValue !== undefined && option.disabled?.(values, env)) active[option.key] = option.disabledValue;
  }
  return active;
}

/** `remount` 컨트롤들의 지금 값 — 이것이 바뀌면 틀이 표를 새로 띄운다 */
export function remountKeyOf(controls: ExampleControl[] | undefined, values: ExampleControlValues): string {
  return (controls ?? []).filter((c) => c.remount).map((c) => `${c.key}=${String(values[c.key])}`).join("&");
}

/** 지금 값을 사람이 읽는 글로 — TypeScript 탭 머리의 한 줄 */
export function describeControl(c: ExampleControl, v: ExampleControlValues[string] | undefined): string {
  if (c.kind === "switch") return v ? "켬" : "끔";
  if (c.kind === "number") return `${String(v)}${c.unit ?? ""}`;
  return c.choices.find((ch) => ch.value === v)?.label ?? String(v);
}

const DEFAULT_ENV: ExampleControlEnv = { searchMode: "auto", mode: "server" };

/**
 * 표 위 컨트롤 줄 — 예제가 `controls` 로 선언한 것을 그린다(덱의 argTypes 컨트롤처럼).
 * 값이 바뀌면 표가 그 자리에서 바뀌고, TypeScript 탭의 선언도 그 값으로 다시 쓰인다.
 * `when` 이 거짓인 컨트롤은 숨기고, `disabled` 가 까닭을 돌려주면 막은 채 그 까닭을 옆에 적는다.
 */
export function ControlBar({ controls, values, onChange, env = DEFAULT_ENV }: {
  controls: ExampleControl[];
  values: ExampleControlValues;
  onChange: (next: ExampleControlValues) => void;
  /** 데모 설정 — `when` · `disabled` 가 읽는다 */
  env?: ExampleControlEnv;
}) {
  const base = useId();
  const active = effectiveControls(controls, values, env);
  const set = (key: string, value: boolean | string | number) => onChange({ ...values, [key]: value });
  const shown = controls.filter((c) => c.when?.(values, env) ?? true);
  if (!shown.length) return null;
  return (
    <div className="exf-opts" role="group" aria-label="예제 컨트롤">
      {shown.map((c) => {
        const reason = c.disabled?.(values, env) || "";
        const off = Boolean(reason);
        const reasonId = off ? `${base}-${c.key}-reason` : undefined;
        const props = { id: base + c.key, disabled: off, "aria-label": c.label, "aria-describedby": reasonId };
        const value = active[c.key];
        return (
          <span key={c.key} className="exf-opt-wrap" data-disabled={off || undefined}>
            <span className="exf-opt" data-option={c.key} title={c.hint}>
              <label className="exf-opt-name" htmlFor={c.kind === "radio" ? undefined : base + c.key}>{c.label}</label>
              {c.kind === "switch" ? (
                <input type="checkbox" role="switch" checked={!!value} onChange={e => set(c.key, e.target.checked)} {...props} />
              ) : c.kind === "radio" ? (
                <span className="seg" role="group" aria-label={c.label}>
                  {c.choices.map(ch => <button type="button" key={ch.value} disabled={off} aria-pressed={value === ch.value}
                    onClick={() => set(c.key, ch.value)}>{ch.label}</button>)}
                </span>
              ) : c.kind === "select" ? (
                <select value={String(value)} {...props} onChange={e => set(c.key, c.choices[e.target.selectedIndex]!.value)}>
                  {c.choices.map(ch => <option key={ch.value} value={ch.value}>{ch.label}</option>)}
                </select>
              ) : (
                <>
                  <input type="range" min={c.min} max={c.max} step={c.step ?? 1} value={Number(value)} {...props}
                    onChange={e => set(c.key, e.target.valueAsNumber)} />
                  <span className="exf-opt-value">{String(value)}{c.unit}</span>
                </>
              )}
            </span>
            {off && <span className="exf-opt-reason" id={reasonId}>{reason}</span>}
          </span>
        );
      })}
      <button type="button" className="ex-btn exf-reset"
        disabled={controls.every((c) => values[c.key] === c.default)}
        onClick={() => onChange({ ...values, ...initialControls(controls) })}>예제 설정 초기화</button>
    </div>
  );
}
