import { useEffect, useState } from "react";
import { editConfig, validConfig, type Config, type Dataset } from "./model";

type Preset = { name: string; config: Config };

export function useAnalysis(dataset: Dataset, empty: boolean, draft?: Config) {
  const prefix = "koko.pivot.v1." + dataset.id;
  const [error, setError] = useState("");
  function read(key: string) {
    try {
      return JSON.parse(localStorage.getItem(prefix + key) ?? "null");
    } catch {
      return null;
    }
  }
  function write(key: string, value: unknown) {
    try {
      localStorage.setItem(prefix + key, JSON.stringify(value));
      setError("");
    } catch {
      setError("브라우저에 저장할 수 없어 이 화면에서만 변경됩니다.");
    }
  }
  function loadPresets(): Preset[] {
    const data: unknown = read(".presets");
    return Array.isArray(data) ? data.filter(p =>
      typeof p?.name === "string" && p.name.trim() && validConfig(dataset, p.config)) : [];
  }
  const [presets, setPresets] = useState(loadPresets);
  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === prefix + ".presets" || event.key === null) setPresets(loadPresets());
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [dataset, prefix]);
  const [config, setConfig] = useState<Config>(() => {
    if (draft) return draft;
    const active: unknown = read(".active");
    if (empty) return {
      ...dataset.initial,
      having: [{ ...dataset.initial.values[0], operator: "gt", value: 999999999 }],
    };
    return validConfig(dataset, active) ? active : dataset.initial;
  });
  const [history, setHistory] = useState<Config[]>([]);
  const [revision, setRevision] = useState(0);
  function apply(next: Config) {
    setConfig(next);
    if (!empty && !draft) write(".active", next);
  }
  function change(next: Config, restore = false) {
    setHistory(previous => [...previous.slice(-29), config]);
    if (restore) setRevision(n => n + 1);
    apply(restore ? next : editConfig(config, next));
  }
  function undo() {
    if (!history.length) return;
    apply(history[history.length - 1]);
    setHistory(history.slice(0, -1));
    setRevision(n => n + 1);
  }
  function save(name: string) {
    const current = error ? presets : loadPresets();
    const next = [...current.filter(p => p.name !== name), { name, config }];
    setPresets(next);
    write(".presets", next);
  }
  return { config, change, revision, presets, save, undo, canUndo: !!history.length, error };
}
