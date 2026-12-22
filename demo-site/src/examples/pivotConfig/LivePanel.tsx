import { useLayoutEffect, useCallback, useState } from "react";
import { useKit } from "../../kits";
import { ConfigPanel } from "./ConfigPanel";
import { pivotControls } from "./NativeControls";
import { measureKey, measureLabel, selectedMetric, validConfig, type Config, type Dataset } from "./model";
import { useAnalysis } from "./useAnalysis";

type LivePanelProps = {
  dataset: Dataset;
  editor: ReturnType<typeof useAnalysis>;
  mode: "auto" | "manual";
  setMode: (mode: "auto" | "manual") => void;
  onRun: () => void;
  failed: boolean;
  busy: boolean;
  dirty: boolean;
  onBlocked: (blocked: boolean) => void;
  onClose: () => void;
};

export function ResultMetrics({ dataset, config, onChange }: { dataset: Dataset; config: Config; onChange: (metric: string) => void }) {
  const Group = (useKit() as { pivotControls?: typeof pivotControls }).pivotControls?.MetricGroup ?? pivotControls.MetricGroup;
  return <Group options={config.values.map(v => ({ key: measureKey(v), label: measureLabel(dataset, v) }))}
    value={selectedMetric(config)} onChange={onChange} />;
}

export function LivePanel({ dataset, editor, mode, setMode, dirty, failed, busy, onBlocked, onRun, onClose }: LivePanelProps) {
  const kit = useKit() as ReturnType<typeof useKit> & { pivotControls?: typeof pivotControls };
  const { Button } = kit;
  const controls = kit.pivotControls ?? pivotControls;
  const { config, change, revision, undo, canUndo, presets, save, error } = editor;
  const [name, setName] = useState("");
  const [notice, setNotice] = useState("");
  const [invalid, setInvalid] = useState<string[]>([]);
  const onInvalid = useCallback((name: string, error: boolean) => {
    setInvalid(previous => error ? [...previous, name] : previous.filter(key => key !== name));
  }, []);
  const trimmed = name.trim();
  const long = name.length > 40;
  const duplicate = presets.some(item => item.name === trimmed);
  const problem = !validConfig(dataset, config) ? "피벗 설정을 확인하세요." : dataset.validate?.(config);
  const blocked = !!problem || !!invalid.length;
  useLayoutEffect(() => {
    onBlocked(!!invalid.length);
    return () => onBlocked(false);
  }, [invalid.length, onBlocked]);
  const row = { display: "flex", alignItems: "center", flexWrap: "wrap", gap: 8 } as const;
  const input = { border: "1px solid var(--input, #aaa)", borderRadius: 5, padding: 8, width: 160, maxWidth: "100%", minWidth: 0 };
  return <section aria-label="피벗 설정" style={{
    display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 14, padding: 14,
    border: "1px solid var(--border, #aaa)", borderRadius: 8, marginBlock: 8, wordBreak: "keep-all",
  }} onKeyDown={e => {
    if (e.key === "Escape") { e.stopPropagation(); onClose(); }
  }}>
    <div style={row}>
      <strong style={{ flexGrow: 1, fontSize: 17 }}>피벗 설정 · {dataset.label}</strong>
      <Button type="button" size="sm" variant="ghost" disabled={!canUndo} onClick={() => { undo(); setNotice(""); }}>실행 취소</Button>
      <Button type="button" size="sm" variant="outline" onClick={() => { change(dataset.initial, true); setName(""); setNotice(""); }}>피벗 초기화</Button>
    </div>
    <ConfigPanel key={revision} dataset={dataset} config={config} controls={controls} onInvalid={onInvalid}
      onChange={next => { setNotice(""); change(next); }} />
    <div style={row}>
      <label style={row}><input type="checkbox" checked={config.totals !== false}
        onChange={e => { change({ ...config, totals: e.target.checked }); setNotice(""); }} />합계 표시</label>
      <small>표의 검색 조건을 그대로 사용합니다. 프리셋에는 피벗 설정만 저장됩니다.</small>
    </div>
    <div style={row}>
      <input style={input} aria-label="프리셋 이름" placeholder="프리셋 이름" aria-invalid={long}
        value={name} onChange={e => { setName(e.target.value); setNotice(""); }} />
      <Button type="button" size="sm" variant="outline" disabled={!trimmed || long || blocked}
        onClick={() => { save(trimmed); setNotice("프리셋을 저장했습니다."); setName(""); }}>
        {duplicate ? "프리셋 덮어쓰기" : "프리셋 저장"}
      </Button>
      <select style={input} aria-label="프리셋 복원" disabled={!presets.length} value="" onChange={e => {
        const item = presets.find(p => p.name === e.target.value);
        if (item) { change(item.config, true); setName(item.name); setNotice("프리셋을 복원했습니다."); }
      }}>
        <option value="" disabled>{presets.length ? "프리셋 복원" : "저장한 설정 없음"}</option>
        {presets.map(item => <option value={item.name} key={item.name}>{item.name}</option>)}
      </select>
      {(error || long || notice) && <span role="status">{error || (long ? "40자 이내로 입력하세요." : notice)}</span>}
    </div>
    {problem && <div role="alert">{problem}</div>}
    <div style={{ ...row, paddingTop: 12, borderTop: "1px solid var(--border, #aaa5)" }}>
      <label style={row}>실행 방식
        <select aria-label="실행 방식" style={{ ...input, width: 90 }} value={mode}
          onChange={e => setMode(e.target.value === "auto" ? "auto" : "manual")}>
          <option value="manual">수동</option><option value="auto">자동</option>
        </select>
      </label>
      <span role="status" style={{ flexGrow: 1 }}>{busy ? "집계 중…" : dirty ? "실행 전 변경 사항" : failed ? "피벗 조회 실패 · 결과에서 다시 실행하세요." : "설정 반영됨"}</span>
      <Button type="button" variant="outline" onClick={onClose}>설정 닫기</Button>
      <Button type="button" variant="default" disabled={blocked || busy || !dirty} onClick={onRun}>피벗 실행</Button>
    </div>
  </section>;
}
