'use client';
import { useRef, useState } from "react";
import type { PresetScope, TablePreset } from "../../../../core/src/addons/presetStore";
import type { Presets } from "../../../../core/src/addons/usePresets";
import { useTableLabels } from "../provider";
import type { KokoUiLabels } from "../labels";

/** `PresetBar` 의 문구 묶음 — 저장·관리 다이얼로그와 칩 메뉴의 문구다. 주지 않은 칸은 Provider `labels.ui` 에서 온다. */
export interface PresetBarMessages {
  /** 프리셋 UI의 「저장된 프리셋 없음」 문구. */
  empty: string;
  /** 프리셋 UI의 「프리셋 저장」 문구. */
  save: string;
  /** 프리셋 UI의 「현재 상태 저장」 문구. */
  saveTitle: string;
  /** 프리셋 UI의 「이름」 문구. */
  name: string;
  /** 프리셋 UI의 「범위」 문구. */
  scope: string;
  /** 프리셋 UI의 「나만」 문구. */
  scopeUser: string;
  /** 프리셋 UI의 「공유」 문구. */
  scopeShared: string;
  /** 프리셋 UI의 「기본 프리셋으로 지정」 문구. */
  makeDefault: string;
  /** 프리셋 UI의 「기본 지정 해제」 문구. */
  clearDefault: string;
  /** 프리셋 UI의 「적용」 문구. */
  apply: string;
  /** 프리셋 UI의 「현재 상태를 덮어쓰기」 문구. */
  overwrite: string;
  /** 프리셋 UI의 「이름 변경」 문구. */
  rename: string;
  /** 프리셋 UI의 「프리셋 이름 변경」 문구. */
  renameTitle: string;
  /** 프리셋 UI의 「삭제」 문구. */
  remove: string;
  /** 프리셋 UI의 「프리셋 삭제」 문구. */
  removeTitle: string;
  /** 프리셋 이름을 넣어 삭제 확인 문구를 만든다. */
  removeConfirm: (name: string) => string;
  /** 프리셋 UI의 「취소」 문구. */
  cancel: string;
  /** 프리셋 UI의 「확인」 문구. */
  confirm: string;
  /** 프리셋 UI의 「기본」 문구. */
  defaultBadge: string;
  /** 프리셋 UI의 「공유」 문구. */
  sharedBadge: string;
  /** 프리셋 이름을 넣어 관리 버튼 이름을 만든다. */
  manage: (name: string) => string;
  /** 프리셋 UI의 「프리셋을 불러오지 못했습니다」 문구. */
  loadFailed: string;
}

/**
 * Provider 문구에서 프리셋 바 문구를 만든다 — 앱이 `messages` 로 주지 않은 칸을 채운다.
 * @param ui - Provider `labels.ui`.
 */
export function presetMessages(ui: KokoUiLabels): PresetBarMessages {
  return {
    empty: ui.presetEmpty,
    save: ui.presetSave,
    saveTitle: ui.presetSaveTitle,
    name: ui.presetName,
    scope: ui.presetScope,
    scopeUser: ui.presetScopeUser,
    scopeShared: ui.presetScopeShared,
    makeDefault: ui.presetMakeDefault,
    clearDefault: ui.presetClearDefault,
    apply: ui.presetApply,
    overwrite: ui.presetOverwrite,
    rename: ui.presetRename,
    renameTitle: ui.presetRenameTitle,
    remove: ui.presetRemove,
    removeTitle: ui.presetRemoveTitle,
    removeConfirm: ui.presetRemoveConfirm,
    cancel: ui.cancel,
    confirm: ui.confirm,
    defaultBadge: ui.presetDefaultBadge,
    sharedBadge: ui.presetSharedBadge,
    manage: ui.presetManage,
    loadFailed: ui.presetLoadFailed,
  };
}

/** `usePresetBar` 의 입력 — `PresetBar` 의 props 중 그리는 모양과 무관한 것. */
export interface UsePresetBarOptions {
  /** `usePresets(...)` 결과. */
  presets: Presets;
  /** 수정 · 삭제할 수 있는 프리셋인가 — 없으면 모두 허용. */
  canModify?: (preset: TablePreset) => boolean;
  /** 문구 재정의 — 준 칸만 바뀐다. */
  messages?: Partial<PresetBarMessages>;
}

/** 프리셋 칩 하나. */
export interface PresetChipModel {
  /** 프리셋. */
  preset: TablePreset;
  /** 지금 검색 상태와 같은 프리셋인가. */
  active: boolean;
  /** 칩 아이콘 — 기본 프리셋 · 공유 프리셋 · 없음. */
  badge: "default" | "shared" | null;
  /** 아이콘 접근명 — "기본" · "공유". */
  badgeLabel?: string;
  /** 관리 메뉴 단추의 접근명. */
  manageLabel: string;
  /** 칩을 누르면 적용한다. */
  onApply: () => void;
}

/** 칩 관리 메뉴의 항목 하나. */
export interface PresetMenuItemModel {
  /** 항목 키 — 적용 · 덮어쓰기 · 이름 변경 · 기본 지정 · 삭제. */
  key: "apply" | "overwrite" | "rename" | "default" | "remove";
  /** 문구. */
  label: string;
  /** 누를 수 없나. */
  disabled: boolean;
  /** 위험한 항목(삭제)인가. */
  danger: boolean;
  /** 기본 지정 항목이 지금 기본인가 — 아이콘(별 채움)을 고를 때. */
  checked?: boolean;
  /** 누르면 — 메뉴를 닫고 작업한다. */
  onSelect: () => void;
}

/** `usePresetBar` 가 돌려주는 것 — 칩 · 메뉴 · 세 다이얼로그(저장 · 이름 변경 · 삭제)의 상태. */
export interface UsePresetBarReturn {
  /** 문구 (Provider + `messages`). */
  messages: PresetBarMessages;
  /** 칩 목록. */
  chips: PresetChipModel[];
  /** 목록을 읽는 중. */
  loading: boolean;
  /** 읽기 실패 문구를 보이나. */
  showError: boolean;
  /** "저장된 프리셋 없음" 을 보이나. */
  showEmpty: boolean;
  /** 저장 · 칩이 꺼졌나 (저장소 작업 중). */
  busy: boolean;
  /** 저장 단추가 꺼졌나. */
  saveDisabled: boolean;
  /** 불러오는 중 표시의 접근명. */
  loadingLabel: string;
  /** 이 프리셋을 고칠 수 있나. */
  modifiable: (preset: TablePreset) => boolean;
  /** 관리 메뉴 — 열린 프리셋과 기준 요소. 닫혔으면 null. */
  menu: { anchor: HTMLElement | null; preset: TablePreset } | null;
  /** 관리 메뉴의 항목 (열렸을 때만, 아니면 빈 배열). */
  menuItems: PresetMenuItemModel[];
  /** 관리 메뉴를 연다. */
  openMenu: (preset: TablePreset, anchor?: HTMLElement | null) => void;
  /** 관리 메뉴를 닫는다. */
  closeMenu: () => void;
  /** 저장 다이얼로그가 열렸나. */
  saveOpen: boolean;
  /** 저장 다이얼로그를 연다. */
  openSave: () => void;
  /** 저장 다이얼로그를 닫는다. */
  closeSave: () => void;
  /** 저장 — `presets.save` 그대로. */
  save: (name: string, options: { scope: PresetScope; isDefault: boolean }) => Promise<unknown>;
  /** 이름을 바꿀 프리셋 (이름 변경 다이얼로그). */
  renameTarget: TablePreset | null;
  /** 이름 변경 다이얼로그를 닫는다. */
  closeRename: () => void;
  /** 이름을 바꾼다. */
  rename: (name: string) => Promise<unknown>;
  /** 지울 프리셋 (삭제 확인). */
  removeTarget: TablePreset | null;
  /** 삭제 확인을 닫는다. */
  closeRemove: () => void;
  /** 삭제를 확정한다 — 닫고 지운다(오류는 `presets.error`). */
  confirmRemove: () => void;
  /** 삭제 확인 문구. */
  removeConfirmText: string;
}

/**
 * 프리셋 바의 상태 — `usePresets` 위에 칩 · 관리 메뉴 · 저장/이름 변경/삭제 다이얼로그의 열림과 동작을 얹는다.
 * @param options - `usePresets` 결과 · 수정 가능 판단 · 문구.
 */
export function usePresetBar({ presets, canModify, messages: given }: UsePresetBarOptions): UsePresetBarReturn {
  const ui = useTableLabels().ui;
  const messages = { ...presetMessages(ui), ...given };
  const [saveOpen, setSaveOpen] = useState(false);
  const [menu, setMenu] = useState<{ anchor: HTMLElement | null; preset: TablePreset } | null>(null);
  const [renameTarget, setRenameTarget] = useState<TablePreset | null>(null);
  const [removeTarget, setRemoveTarget] = useState<TablePreset | null>(null);

  const closeMenu = () => setMenu(null);
  const modifiable = (preset: TablePreset) => (canModify ? canModify(preset) : true);

  const runMenu = (work: () => unknown) => {
    closeMenu();
    void Promise.resolve(work()).catch(() => {
      // 오류는 presets.error / onError 로 간다 — 여기서 다시 던지면 unhandled rejection 이 된다
    });
  };

  const menuItems: PresetMenuItemModel[] = menu ? [
    { key: "apply", label: messages.apply, disabled: false, danger: false, onSelect: () => runMenu(() => presets.apply(menu.preset.id)) },
    {
      key: "overwrite", label: messages.overwrite, disabled: !modifiable(menu.preset), danger: false,
      onSelect: () => runMenu(() => presets.overwrite(menu.preset.id)),
    },
    {
      key: "rename", label: messages.rename, disabled: !modifiable(menu.preset), danger: false,
      onSelect: () => { const target = menu.preset; closeMenu(); setRenameTarget(target); },
    },
    {
      key: "default",
      label: menu.preset.isDefault ? messages.clearDefault : messages.makeDefault,
      // 기본 지정을 따로 받지 않는 저장소는 프리셋 자체의 기본 표시를 고쳐 저장한다 — 남의 프리셋이 모두에게 바뀌지 않게
      disabled: !presets.separateDefault && !modifiable(menu.preset),
      danger: false,
      checked: !!menu.preset.isDefault,
      onSelect: () => runMenu(() => presets.setDefault(menu.preset.isDefault ? null : menu.preset.id)),
    },
    {
      key: "remove", label: messages.remove, disabled: !modifiable(menu.preset), danger: true,
      onSelect: () => { const target = menu.preset; closeMenu(); setRemoveTarget(target); },
    },
  ] : [];

  return {
    messages,
    chips: presets.presets.map((preset) => {
      const badge = preset.isDefault ? "default" : preset.scope === "shared" ? "shared" : null;
      return {
        preset,
        active: preset.id === presets.activeId,
        badge,
        badgeLabel: badge === "default" ? messages.defaultBadge : badge === "shared" ? messages.sharedBadge : undefined,
        manageLabel: messages.manage(preset.name),
        onApply: () => presets.apply(preset.id),
      };
    }),
    loading: presets.loading,
    showError: presets.error != null && !presets.loading,
    showEmpty: !presets.loading && presets.error == null && presets.presets.length === 0,
    busy: presets.busy,
    saveDisabled: presets.busy || presets.loading,
    loadingLabel: ui.presetLoading,
    modifiable,
    menu,
    menuItems,
    openMenu: (preset, anchor = null) => setMenu({ anchor, preset }),
    closeMenu,
    saveOpen,
    openSave: () => setSaveOpen(true),
    closeSave: () => setSaveOpen(false),
    save: (name, options) => presets.save(name, options),
    renameTarget,
    closeRename: () => setRenameTarget(null),
    rename: (name) => (renameTarget ? presets.update(renameTarget.id, { name }) : Promise.resolve()),
    removeTarget,
    closeRemove: () => setRemoveTarget(null),
    confirmRemove: () => {
      const target = removeTarget;
      setRemoveTarget(null);
      if (target) void presets.remove(target.id).catch(() => {});
    },
    removeConfirmText: removeTarget ? messages.removeConfirm(removeTarget.name) : "",
  };
}

/** `useSavePresetForm` 의 입력. */
export interface UseSavePresetFormOptions {
  /** 고를 수 있는 범위 — 첫 것이 처음 값. */
  scopes: PresetScope[];
  /** 저장 — 실패하면 던진다(폼은 열어 둔다). */
  onSave: (name: string, options: { scope: PresetScope; isDefault: boolean }) => Promise<unknown>;
  /** 닫기. */
  onClose: () => void;
}

/** `useSavePresetForm` 이 돌려주는 것. */
export interface UseSavePresetFormReturn {
  /** 이름. */
  name: string;
  /** 이름을 바꾼다. */
  setName: (name: string) => void;
  /** 범위. */
  scope: PresetScope;
  /** 범위를 바꾼다. */
  setScope: (scope: PresetScope) => void;
  /** 기본으로 지정할지. */
  isDefault: boolean;
  /** 기본 지정을 바꾼다. */
  setIsDefault: (value: boolean) => void;
  /** 저장 중인가. */
  saving: boolean;
  /** 저장할 수 있나 — 이름이 있고 저장 중이 아니다. */
  canSubmit: boolean;
  /** 범위 고르기를 보이나 — 범위가 둘 이상. */
  showScope: boolean;
  /** 저장 — 성공하면 비우고 닫는다. */
  submit: () => Promise<void>;
  /** 닫기 — 저장 중이면 무시, 아니면 비우고 닫는다. */
  close: () => void;
  /** 이름 칸 키 처리 — Enter 면 저장. 한글 조합을 끝내는 Enter(`nativeEvent.isComposing` · `keyCode` 229)는 거른다 */
  onNameKeyDown: (event: { key: string; preventDefault: () => void; nativeEvent?: { isComposing?: boolean }; keyCode?: number }) => void;
}

/** 조합을 끝내는 Enter 는 저장이 아니다 — 안 거르면 조합 확정 Enter 와 다음 Enter 로 두 번 저장한다 */
function submitOnEnter(event: Parameters<UseSavePresetFormReturn["onNameKeyDown"]>[0], submit: () => Promise<void>): void {
  if (event.key !== "Enter" || event.nativeEvent?.isComposing || event.keyCode === 229) return;
  event.preventDefault();
  void submit();
}

/**
 * 프리셋 저장 다이얼로그의 폼 — 이름 · 범위 · 기본 지정과 저장.
 * @param options - 범위 · 저장 · 닫기.
 */
export function useSavePresetForm({ scopes, onSave, onClose }: UseSavePresetFormOptions): UseSavePresetFormReturn {
  const [name, setName] = useState("");
  const [scope, setScope] = useState<PresetScope>(scopes[0] ?? "user");
  const [isDefault, setIsDefault] = useState(false);
  const [saving, setSaving] = useState(false);

  const reset = () => {
    setName("");
    setScope(scopes[0] ?? "user");
    setIsDefault(false);
  };

  const close = () => {
    if (saving) return;
    reset();
    onClose();
  };

  // `saving` 은 다음 렌더에야 보인다 — 같은 틱의 두 번째 Enter·클릭은 이 ref 로 막는다
  const inFlight = useRef(false);
  const submit = async () => {
    const trimmed = name.trim();
    if (!trimmed || inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    try {
      await onSave(trimmed, { scope, isDefault });
      reset();
      onClose();
    } catch {
      // 오류 표시는 presets.error 가 맡는다 — 다이얼로그는 열어 둔다
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  };

  return {
    name, setName, scope, setScope, isDefault, setIsDefault, saving,
    canSubmit: !saving && !!name.trim(),
    showScope: scopes.length > 1,
    submit,
    close,
    onNameKeyDown: (event) => submitOnEnter(event, submit),
  };
}

/** `usePresetNameForm` 의 입력. */
export interface UsePresetNameFormOptions {
  /** 처음 이름. */
  initial: string;
  /** 저장 — 실패하면 던진다. */
  onSubmit: (name: string) => Promise<unknown>;
  /** 닫기. */
  onClose: () => void;
}

/** `usePresetNameForm` 이 돌려주는 것. */
export interface UsePresetNameFormReturn {
  /** 이름. */
  name: string;
  /** 이름을 바꾼다. */
  setName: (name: string) => void;
  /** 저장 중인가. */
  saving: boolean;
  /** 저장할 수 있나. */
  canSubmit: boolean;
  /** 저장 — 성공하면 닫는다. */
  submit: () => Promise<void>;
  /** 이름 칸 키 처리 — Enter 면 저장. 한글 조합을 끝내는 Enter(`nativeEvent.isComposing` · `keyCode` 229)는 거른다 */
  onNameKeyDown: (event: { key: string; preventDefault: () => void; nativeEvent?: { isComposing?: boolean }; keyCode?: number }) => void;
}

/**
 * 프리셋 이름 변경 폼 — 열릴 때마다 처음 이름으로 시작하려면 렌더러가 `key` 로 갈아 끼운다.
 * @param options - 처음 이름 · 저장 · 닫기.
 */
export function usePresetNameForm({ initial, onSubmit, onClose }: UsePresetNameFormOptions): UsePresetNameFormReturn {
  const [name, setName] = useState(initial);
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);
  const submit = async () => {
    const trimmed = name.trim();
    if (!trimmed || inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    try {
      await onSubmit(trimmed);
      onClose();
    } catch {
      // presets.error
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  };
  return {
    name, setName, saving,
    canSubmit: !saving && !!name.trim(),
    submit,
    onNameKeyDown: (event) => submitOnEnter(event, submit),
  };
}
