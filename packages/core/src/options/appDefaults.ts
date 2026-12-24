/**
 * 앱 기본값 — `<KokoProvider defaults={…} fetch={…}>` 한 곳에서 정하고, 표 훅 · 화면 · 순수 함수가 같은 값을 읽는다.
 *
 * 컨텍스트를 코어에 두는 까닭: 표 훅(`useKokoTable`)은 화면 키트에 기대지 않으므로, 표 훅이 읽을 값은 코어에 있어야 한다.
 * Provider 가 없으면 내장 기본값(`getTableDefaults()`)이다.
 */
import { createContext, useContext, useMemo } from "react";
import { getTableDefaults, type TableDefaults } from "../defaults";
import type { TableRememberOption } from "../definition/types";
import type { BucketLabel } from "../grouping/transforms";
import type { EditActivate } from "../defaults";
import type { TableFeature, ApplyMode } from "./types";

/** `<KokoProvider defaults>` 의 표 쪽 값 — 모양 값(밀도 · 머리글 배치 …)은 화면 키트가 따로 읽는다 */
export interface KokoTableAppDefaults {
  /** 앱 전체의 기능 설정 — 표의 `features` 가 위에 덮인다 */
  features?: Partial<Record<TableFeature, boolean>>;
  /** 개별 열에서 group을 생략했을 때의 묶기 허용 여부. 내장값은 false */
  columnDefaults?: { group?: boolean };
  /** 필터를 입력 즉시 걸지(`"instant"`), '검색' 버튼으로 걸지. 내장 `"button"` */
  apply?: ApplyMode;
  /** 쪽 크기. 내장 30 */
  pageSize?: number;
  /** `apply: "instant"` 에서 입력을 모으는 시간(ms). 내장 300 */
  debounceMs?: number;
  /** 서버 묶기 '더 보기' 한 번에 받는 묶음 수. 없으면 지금 쪽 크기 */
  groupBatchSize?: number;
  /** 행 id — 표의 `rowId` 가 위에 덮인다 */
  rowId?: (row: any, index: number) => string; // eslint-disable-line @typescript-eslint/no-explicit-any
  /** 열 폭 · 순서 기억 — 표의 `remember` 가 위에 덮인다 */
  remember?: TableRememberOption;
  /** 열 폭 조절 방식 — `"guide"` 는 끄는 동안 안내선만 움직인다 */
  columnResizeMode?: "onChange" | "onEnd" | "guide";
  /** 셀 편집을 여는 동작 */
  editActivate?: EditActivate;
  /** 날짜 범위 달력에서 고르면 닫을지 */
  dateCloseOnSelect?: boolean;
  /** 숫자 · 날짜 서식 로캘(BCP 47, 예 `"ko-KR"`) — 문구 언어(`KokoProvider locale`)와 다른 값 */
  locale?: string;
}

/** 코어 컨텍스트에 실리는 값 — 기본값과 JSON 꼴 표 옵션의 주소가 쓰는 `fetch` */
export interface KokoAppContextValue {
  /** 모든 표의 기본값. */
  defaults?: KokoTableAppDefaults;
  /** JSON 꼴 표 옵션의 주소를 부를 때 쓸 `fetch`. */
  fetch?: typeof fetch;
  /** 피벗의 구간 · 빈 값 · 전체를 부르는 이름 — `labels` 를 준 Provider 가 채운다 */
  bucketLabel?: BucketLabel;
}

/** `<KokoProvider>` 가 채운다. 없으면 null */
export const KokoAppContext = createContext<KokoAppContextValue | null>(null);

const EMPTY: KokoAppContextValue = {};

/** 앱 기본값과 `fetch` — Provider 가 없으면 빈 값 */
export function useKokoApp(): KokoAppContextValue {
  return useContext(KokoAppContext) ?? EMPTY;
}

/** 앱 기본값을 안쪽 기본값(`TableDefaults`) 모양으로 푼다 — 내장값 위에 얹는다 */
export function resolveTableDefaults(app: KokoTableAppDefaults | undefined): TableDefaults {
  const base = getTableDefaults();
  if (!app) return base;
  return {
    ...base,
    ...(app.apply ? { searchMode: app.apply === "instant" ? "auto" : "button" } : {}),
    ...(app.debounceMs !== undefined ? { debounceMs: app.debounceMs } : {}),
    ...(app.pageSize !== undefined ? { pageSize: app.pageSize } : {}),
    ...(app.groupBatchSize !== undefined ? { groupBatchSize: app.groupBatchSize } : {}),
    ...(app.features?.columnResize !== undefined ? { enableColumnResizing: app.features.columnResize } : {}),
    ...(app.columnResizeMode ? { columnResizeMode: app.columnResizeMode } : {}),
    ...(app.remember !== undefined ? { remember: app.remember } : {}),
    ...(app.rowId ? { getRowId: app.rowId } : {}),
    ...(app.editActivate ? { editActivate: app.editActivate } : {}),
    ...(app.dateCloseOnSelect !== undefined ? { dateCloseOnSelect: app.dateCloseOnSelect } : {}),
    ...(app.locale ? { locale: app.locale } : {}),
  };
}

/** 훅에서 읽는 풀린 기본값 — Provider 값이 내장값 위에 얹힌 것 */
export function useAppDefaults(): TableDefaults {
  const { defaults } = useKokoApp();
  return useMemo(() => resolveTableDefaults(defaults), [defaults]);
}
