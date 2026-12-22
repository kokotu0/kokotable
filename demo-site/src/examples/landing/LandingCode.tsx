import { useMemo, useState, type ReactNode } from "react";
import { Tabs } from "radix-ui";
import { CodeBlock, useChangedLines } from "../../code/CodeBlock";
import type { ExampleControlValues, ExampleMode } from "../_shared/contract";
import { appFiles } from "./appFiles.mjs";
import { readAppFile } from "./appSources";

/** 첫 예시의 코드 보기 — 표 선언을 먼저, 이어서 컬럼 정의 · 데이터 · 렌더링 파일 */
export const LANDING_FILES = [
  ["table.tsx", "테이블"],
  ["columns.tsx", "컬럼 정의"],
  ["data.ts", "데이터"],
  ["App.tsx", "렌더링"],
] as const;

type FileName = (typeof LANDING_FILES)[number][0];

/**
 * 홈의 '데모 표를 내 앱에 옮기기'와 같은 네 파일(appFiles)에 지금 모드 · 백엔드 · 렌더러와 표 위 컨트롤 값을 싣는다.
 * 파일마다 복사 단추가 그 파일의 원문만 가져간다.
 */
export function LandingCode({ mode, renderer, api, opts, note }: {
  mode: ExampleMode;
  renderer: string;
  api: string;
  opts: ExampleControlValues;
  note: ReactNode;
}) {
  const files = useMemo(() => {
    const picked = { selection: opts.selection, rowNumbers: opts.rowNumbers, grouping: opts.grouping, presets: opts.presets, columnSet: opts.columnSet };
    return new Map(appFiles(readAppFile, mode, renderer, api, picked as Parameters<typeof appFiles>[4]).map(([, name, code]) => [name, code]));
  }, [mode, renderer, api, opts.selection, opts.rowNumbers, opts.grouping, opts.presets, opts.columnSet]);
  const [file, setFile] = useState<FileName>("table.tsx");
  return (
    <Tabs.Root className="ex-app-files" value={file} onValueChange={(value) => setFile(value as FileName)}>
      <Tabs.List aria-label="코드 파일">
        {LANDING_FILES.map(([name, label]) => <Tabs.Trigger key={name} value={name} title={name}>{label}</Tabs.Trigger>)}
      </Tabs.List>
      {LANDING_FILES.map(([name]) => (
        <Tabs.Content key={name} value={name}>
          <FileCode name={name} code={files.get(name) ?? ""} note={note} />
        </Tabs.Content>
      ))}
    </Tabs.Root>
  );
}

/** 컨트롤을 바꾸면 이 파일에서 바뀐 줄을 밝힌다 */
function FileCode({ name, code, note }: { name: string; code: string; note: ReactNode }) {
  const changed = useChangedLines(code);
  return <CodeBlock code={code} language="tsx" label={name} note={note} changed={changed} regionLabel={`${name} 코드`} />;
}
