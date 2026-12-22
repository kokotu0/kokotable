import model from "./model.ts?raw";
import analysis from "./useAnalysis.ts?raw";
import editor from "./ConfigPanel.tsx?raw";
import live from "./LivePanel.tsx?raw";
import native from "./NativeControls.tsx?raw";

// 단독 설치에서는 MUI 입력기 소스도 제거할 수 있다.
const [mui] = Object.values(import.meta.glob<string>("../../../optional/pivot/Controls*.tsx", {
  query: "?raw", import: "default", eager: true,
}));

// 한 파일로 복사하는 예제에는 선택한 렌더러의 입력 부품과 표에 없는 의존성만 넣는다.
export function panelSource(renderer: string) {
  const controls = renderer === "mui" && mui ? mui.replaceAll(/\bButton\b/g, "MuiButton")
    .replace("import { MuiButton,", "import { Button as MuiButton,") : native;
  return [
    'import { useCallback, useEffect, type ReactNode } from "react";',
    model.replace("PivotSpec, ", "").replace("runClientPivot, ", ""),
    controls.replace('import { useState, type ReactNode } from "react";', ""),
    analysis.slice(analysis.indexOf("type Preset =")),
    editor.slice(editor.indexOf("import type { HavingOperator"), editor.indexOf('import {\n  aggLabel')).replace(', PivotValueSpec', ''),
    editor.slice(editor.indexOf("export type PivotPanelProps =")),
    live.slice(live.indexOf("type LivePanelProps ="))
      .replace(/  const Group = .*;/, "  const Group = pivotControls.MetricGroup;")
      .replace(/  const kit = useKit\(\)[\s\S]*?  const controls = .*;/, "  const controls = pivotControls;"),
  ].join("\n").replaceAll(/\bConfig\b/g, "PivotConfig");
}
