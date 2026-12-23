/**
 * 저장 위치와 관계없이 같은 네 메서드로 `usePresets`와 `PresetBar`를 연결한다.
 * 저장값을 표 상태로 변환하는 예는 demo-site/docs/guides/presets-url.md를 참고한다.
 */
import type { PresetState } from "./preset";

/** `"user"` = 나만 · `"shared"` = 같은 표를 쓰는 모두 */
export type PresetScope = "user" | "shared";

/** 저장소에 들어가는 프리셋 한 건이다 — 이름·표 식별자·공유 범위·기본 여부와 표 상태(`PresetState`)를 담는다. */
export interface TablePreset {
  /** 저장된 프리셋의 ID. */
  id: string;
  /** 표 식별자 — 같은 컬럼 세트를 쓰는 화면끼리 공유한다 (`usePresets` 의 `tableKey` 와 같은 값) */
  tableKey: string;
  /** 프리셋 표시 이름. */
  name: string;
  /** 짧은 설명 — 칩에 손을 올리면 툴팁으로 보인다. */
  description?: string;
  /** 저장한 검색·열 배치 상태. */
  state: PresetState;
  /** 개인 또는 공용 프리셋 구분. */
  scope?: PresetScope;
  /** 표를 열 때 자동 적용되는 프리셋. 표 하나에 하나만 */
  isDefault?: boolean;
  /** 프리셋 생성 시각 문자열. */
  createdAt?: string;
  /** 마지막 수정 시각 문자열. */
  updatedAt?: string;
  /** 만든 사람 식별자 — 공유 프리셋의 수정 권한 판정은 소비 앱 몫 */
  owner?: string;
}

/** `save` 입력 — `id` 가 있으면 갱신, 없으면 생성 */
export type PresetInput = Omit<TablePreset, "id"> & { id?: string };

/**
 * 프리셋을 어디에 저장할지 정하는 비동기 저장소 인터페이스다 — localStorage 든 서버 API 든 이 메서드만 있으면
 * `usePresets`·mui `PresetBar` 가 붙는다. 내장 구현은 `createMemoryPresetStore`·`createLocalStoragePresetStore`.
 */
export interface PresetStore {
  /** 표 키에 속한 프리셋 목록을 불러온다. */
  list(tableKey: string): Promise<TablePreset[]>;
  /** `id` 없으면 생성, 있으면 덮어쓰기. 저장된 결과(서버가 채운 id·시각 포함)를 돌려준다 */
  save(preset: PresetInput): Promise<TablePreset>;
  /** ID로 프리셋을 삭제한다. */
  remove(id: string): Promise<void>;
  /**
   * 기본 프리셋 지정(`null` 이면 해제). 미구현이면 `usePresets` 가 `save` 로 `isDefault` 를
   * 바꿔 가며 흉내 낸다 — 서버가 "표당 하나" 를 보장하는 API 가 있으면 여기에 연결한다.
   */
  setDefault?(tableKey: string, id: string | null): Promise<void>;
}

const now = () => new Date().toISOString();

/** 새 프리셋 id 를 만든다 — `crypto.randomUUID` 가 있으면 그것, 없으면 시각과 난수로 만든 문자열이다. */
export function newPresetId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** 같은 표에서 기본 프리셋은 하나 — `id` 만 남기고 나머지의 `isDefault` 를 내린다 */
function applyDefault(list: TablePreset[], tableKey: string, id: string | null): TablePreset[] {
  return list.map((p) =>
    p.tableKey !== tableKey ? p : { ...p, isDefault: id !== null && p.id === id },
  );
}

/** 목록에 하나를 넣거나 바꾼다 (id 기준). 새 항목이면 시각도 채운다 */
function upsert(list: TablePreset[], input: PresetInput): { list: TablePreset[]; saved: TablePreset } {
  const existing = input.id ? list.find((p) => p.id === input.id) : undefined;
  const saved: TablePreset = {
    ...existing,
    ...input,
    id: input.id ?? newPresetId(),
    createdAt: existing?.createdAt ?? input.createdAt ?? now(),
    updatedAt: now(),
  };
  let next = existing ? list.map((p) => (p.id === saved.id ? saved : p)) : [...list, saved];
  if (saved.isDefault) next = applyDefault(next, saved.tableKey, saved.id);
  return { list: next, saved };
}

/** `createMemoryPresetStore` 의 옵션이다 — 처음 넣어 둘 프리셋과 호출마다 늦출 시간을 정한다. */
export interface MemoryPresetStoreOptions {
  /** 초기 데이터 */
  seed?: TablePreset[];
  /** 모든 호출을 이만큼 늦춘다 — 서버 왕복을 흉내 낼 때 (스토리·테스트) */
  delayMs?: number;
}

/**
 * 메모리 저장소 — 테스트·스토리·"서버가 아직 없는" 화면용.
 * 돌려주는 객체는 매번 복사본이라 호출부가 바꿔도 내부 상태가 오염되지 않는다.
 */
export function createMemoryPresetStore(options: MemoryPresetStoreOptions = {}): PresetStore & {
  /** 현재 내용 (테스트용) */
  dump(): TablePreset[];
} {
  let list: TablePreset[] = (options.seed ?? []).map((p) => ({ ...p }));
  const wait = <R,>(value: R): Promise<R> =>
    options.delayMs ? new Promise((resolve) => setTimeout(() => resolve(value), options.delayMs)) : Promise.resolve(value);
  const clone = (items: TablePreset[]) => items.map((p) => ({ ...p, state: { ...p.state } }));

  return {
    list: (tableKey) => wait(clone(list.filter((p) => p.tableKey === tableKey))),
    save: (input) => {
      const result = upsert(list, { ...input, state: { ...input.state } });
      list = result.list;
      return wait({ ...result.saved });
    },
    remove: (id) => {
      list = list.filter((p) => p.id !== id);
      return wait(undefined);
    },
    setDefault: (tableKey, id) => {
      list = applyDefault(list, tableKey, id);
      return wait(undefined);
    },
    dump: () => clone(list),
  };
}

/** `createLocalStoragePresetStore` 의 옵션이다 — 저장 키 접두어와 쓸 저장소(기본 `localStorage`)를 정한다. */
export interface LocalStoragePresetStoreOptions {
  /** 저장 키 접두어. 기본 `"koko-table:presets"` — 표마다 `${namespace}:${tableKey}` 에 저장 */
  namespace?: string;
  /** 기본 `globalThis.localStorage`. SSR 등에서 없으면 메모리로 동작한다 */
  storage?: Pick<Storage, "getItem" | "setItem" | "removeItem">;
}

/**
 * localStorage 저장소 — 서버 없이 브라우저에만 남긴다.
 * 접근 실패(사파리 프라이빗 모드·권한)는 삼키고 빈 목록으로 동작한다.
 *
 * @param namespaceOrOptions - 저장 키 접두사 또는 저장소 옵션.
 */
export function createLocalStoragePresetStore(
  namespaceOrOptions: string | LocalStoragePresetStoreOptions = {},
): PresetStore {
  const options = typeof namespaceOrOptions === "string" ? { namespace: namespaceOrOptions } : namespaceOrOptions;
  const namespace = options.namespace ?? "koko-table:presets";
  const storage = options.storage ?? (globalThis as { localStorage?: Storage }).localStorage;
  // storage 가 없거나 깨졌을 때의 폴백
  const memory = new Map<string, TablePreset[]>();

  const keyOf = (tableKey: string) => `${namespace}:${tableKey}`;

  const read = (tableKey: string): TablePreset[] => {
    if (!storage) return memory.get(tableKey) ?? [];
    try {
      const raw = storage.getItem(keyOf(tableKey));
      const parsed = raw ? (JSON.parse(raw) as unknown) : [];
      // 손상·조작된 항목(null·문자열 등)이 save/remove 의 `p.id` 에서 throw 하지 않게 객체만 남긴다
      return Array.isArray(parsed)
        ? (parsed.filter((p) => p !== null && typeof p === "object" && !Array.isArray(p)) as TablePreset[])
        : [];
    } catch {
      return memory.get(tableKey) ?? [];
    }
  };

  const write = (tableKey: string, list: TablePreset[]) => {
    memory.set(tableKey, list);
    if (!storage) return;
    try {
      if (list.length === 0) storage.removeItem(keyOf(tableKey));
      else storage.setItem(keyOf(tableKey), JSON.stringify(list));
    } catch {
      // 저장이 막혀도 화면은 동작해야 한다 — 메모리 폴백이 이번 세션을 버틴다
    }
  };

  // remove 는 tableKey 를 받지 않는다 — id 로 어느 표인지 찾아야 하므로 id → tableKey 색인을 둔다
  const indexKey = `${namespace}:__index`;
  const readIndex = (): Record<string, string> => {
    if (!storage) return {};
    try {
      const raw = storage.getItem(indexKey);
      const parsed = raw ? (JSON.parse(raw) as unknown) : {};
      // `null`·배열 등 손상된 색인이면 빈 색인으로 — `readIndex()[id]` 가 throw 하지 않게
      return parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, string>)
        : {};
    } catch {
      return {};
    }
  };
  const writeIndex = (index: Record<string, string>) => {
    if (!storage) return;
    try {
      storage.setItem(indexKey, JSON.stringify(index));
    } catch {
      // 위와 같다
    }
  };
  const memoryIndex = new Map<string, string>();

  return {
    list: async (tableKey) => read(tableKey).map((p) => ({ ...p })),
    save: async (input) => {
      const result = upsert(read(input.tableKey), input);
      write(input.tableKey, result.list);
      memoryIndex.set(result.saved.id, input.tableKey);
      writeIndex({ ...readIndex(), [result.saved.id]: input.tableKey });
      return { ...result.saved };
    },
    remove: async (id) => {
      const tableKey = memoryIndex.get(id) ?? readIndex()[id];
      if (!tableKey) return;
      write(tableKey, read(tableKey).filter((p) => p.id !== id));
      memoryIndex.delete(id);
      const index = readIndex();
      delete index[id];
      writeIndex(index);
    },
    setDefault: async (tableKey, id) => {
      write(tableKey, applyDefault(read(tableKey), tableKey, id));
    },
  };
}

/**
 * 기본 프리셋 하나를 미리 읽는다 — 마운트 시점에 `useTableSearch({ initial })` 의 초기값으로
 * 쓰려면 훅보다 먼저(라우트 loader·상위 컴포넌트) 불러 `presetToSearchInitial(preset.state)` 를
 * 넘긴다. 이미 마운트된 표에는 `usePresets({ autoApplyDefault: true })` 가 같은 일을 한다.
 *
 * @param tableKey - 기본 프리셋을 찾을 표 키.
 */
export async function loadDefaultPreset(store: PresetStore, tableKey: string): Promise<TablePreset | null> {
  const list: unknown = await store.list(tableKey);
  if (!Array.isArray(list)) return null;
  // 저장소가 돌려준 값은 모양을 믿지 않는다 — 상태는 `presetToSearchInitial` 이 다시 거른다
  return (list as TablePreset[]).find((p) => !!p && typeof p === "object" && !!p.isDefault) ?? null;
}
