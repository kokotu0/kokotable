import { useMemo } from "react";
import { createLocalStoragePresetStore, type KokoTableInstance, type PresetStore, type TablePreset, usePresets } from "kokotable";
import { type SearchHistory } from "kokotable/engine";
import { PresetBar, ShareMenu } from "kokotable/table";
import type { ExampleFeature, ExamplePreset } from "../_shared/contract";

// 문서 예제의 프리셋은 이 브라우저에만 — 표마다 `<namespace>:<표 key>` 에 쌓인다
const presetStore = createLocalStoragePresetStore("kokotable-docs:presets");

/**
 * 표 밖 예제 도구 — 뒤로/앞으로 · 공유. 내보내기는 예제마다 자기 화면에 단추를 둔다(내보내기 안내).
 * 예제의 `meta.features` 와 표 옵션(`urlSync` · `history`)을 보고 띄운다. 기능마다 따로 컴포넌트라 켠 것의 훅만 불린다.
 */
export function FrameTools<T>({ table, features }: {
  table: KokoTableInstance<T>; features: ExampleFeature[];
}) {
  const wants = (f: ExampleFeature) => features.includes(f);
  const share = table.urlSync ? { ...table.urlSync, shareUrl: window.location.href } : undefined;
  const history = table.history;
  const missing = [
    wants("share") && !share ? "공유(표 옵션에 urlSync 가 없음)" : null,
    wants("history") && !history ? "뒤로 · 앞으로(표 옵션에 history 가 없음)" : null,
  ].filter(Boolean);
  if (!share && !history && missing.length === 0) return null;
  return (
    <section className="ex-tools shop-shadcn" aria-label="예제 도구">
      {history && <HistoryTool history={history} />}
      {share && <ShareMenu urlSync={share} variant="button" />}
      {missing.length > 0 && <span className="ex-tools-note">못 띄움: {missing.join(" · ")}</span>}
    </section>
  );
}

const EXAMPLE_ID = "example:";

/** 예제가 미리 넣은 프리셋을 목록 앞에 붙인다 — 저장 · 삭제는 이 브라우저 저장소로만 간다 */
function withExamples(examples: ExamplePreset[]): PresetStore {
  // setDefault 는 넘기지 않는다 — 그래야 미리 만든 프리셋에서 '기본 지정' 이 꺼진다(고칠 수 없는 프리셋)
  const { setDefault: _, ...rest } = presetStore;
  return {
    ...rest,
    list: async (tableKey) => [
      ...examples.map((p, i): TablePreset => ({ ...p, id: `${EXAMPLE_ID}${i}`, tableKey })),
      ...(await presetStore.list(tableKey)),
    ],
  };
}

export function PresetsTool<T>({ table, examples }: { table: KokoTableInstance<T>; examples?: ExamplePreset[] }) {
  const store = useMemo(() => (examples?.length ? withExamples(examples) : presetStore), [examples]);
  const presets = usePresets({ table, store });
  // 공유 범위는 서버 저장소의 일 — 이 브라우저 저장소에서는 '내 것' 만
  return <>
    <span style={{ fontSize: 12, fontWeight: 600, whiteSpace: "nowrap" }}>프리셋</span>
    <PresetBar presets={presets} scopes={["user"]} canModify={(p) => !p.id.startsWith(EXAMPLE_ID)} />
  </>;
}

function HistoryTool({ history }: { history: SearchHistory }) {
  return (
    <span className="ex-history">
      <button type="button" className="ex-btn" aria-label="이전 조건" disabled={!history.canGoBack} onClick={history.back}>↶</button>
      <button type="button" className="ex-btn" aria-label="다음 조건" disabled={!history.canGoForward} onClick={history.forward}>↷</button>
      <span className="ex-tools-note">기록 {history.size}</span>
    </span>
  );
}
