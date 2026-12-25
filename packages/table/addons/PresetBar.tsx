'use client';
import { replaceable } from "../replaceable";
import { Button, Input, Label, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger, useVariants } from "../ui";
import { cn } from "../../renderers/core/src/elements/controls";
import type { ReactNode } from "react";
import type { TablePreset } from "kokotable";
import type { PresetScope, Presets } from "kokotable/engine";
import {
  usePresetBar, usePresetNameForm, useSavePresetForm, type PresetBarMessages, type PresetMenuItemModel,
} from "kokotable/renderers/core";
import { NativeCheckbox, Spinner, useSlotClass } from "../kit";
import { BookmarkIcon, CheckIcon, EllipsisVerticalIcon, PencilIcon, PlusIcon, TrashIcon } from "../icons";

/** `PresetBar` 의 props — `usePresets` 결과와 저장 · 관리 허용, 범위, 문구. */
export interface PresetBarProps {
  /** `usePresets` 의 결과. */
  presets: Presets;
  /**
   * 지금 조건을 저장하는 단추를 둘지.
   * @default true
   */
  allowSave?: boolean;
  /**
   * 칩마다 덮어쓰기 · 이름 바꾸기 · 기본 · 지우기 메뉴를 둘지.
   * @default true
   */
  allowManage?: boolean;
  /**
   * 저장할 때 고를 수 있는 범위.
   * @default ["user", "shared"]
   */
  scopes?: PresetScope[];
  /** 그 프리셋을 고치거나 지울 수 있는지. 없으면 모두 고칠 수 있다. */
  canModify?: (preset: TablePreset) => boolean;
  /** 저장 단추 모양 @default "icon" */
  saveVariant?: "icon" | "button";
  /** 기본 프리셋 칩의 ★ 표시. 앱이 시작 조건을 따로 정해 ★ 가 뜻이 없을 때 끈다 @default true */
  showDefaultMark?: boolean;
  /** 막대의 문구를 일부만 바꾼다. */
  messages?: Partial<PresetBarMessages>;
  /** 막대 끝에 놓을 단추. */
  actions?: ReactNode;
  /** 막대에 더할 class. */
  className?: string;
}

const ITEM_ICON: Record<PresetMenuItemModel["key"], ReactNode> = {
  apply: <CheckIcon />,
  overwrite: <BookmarkIcon />,
  rename: <PencilIcon />,
  default: null,
  remove: <TrashIcon />,
};

/** 저장한 검색 조건(프리셋) 칩 막대 — 눌러 적용, 점 세 개로 덮어쓰기 · 이름 바꾸기 · 기본 · 지우기. */
export const PresetBar = replaceable("PresetBar", function PresetBar({
  presets, allowSave = true, allowManage = true, scopes = ["user", "shared"], canModify, saveVariant = "icon",
  showDefaultMark = true, messages: given, actions, className,
}: PresetBarProps) {
  const { badgeVariants, buttonVariants } = useVariants();
  const bar = usePresetBar({ presets, canModify, messages: given });
  const { messages } = bar;
  const slot = useSlotClass("presetBar");

  return (
    <div className={slot("koko-preset-bar", "flex min-w-0 flex-wrap items-center gap-1", className)}>
      {bar.loading && <span aria-label={bar.loadingLabel}><Spinner /></span>}
      {bar.showError && <span className="text-xs text-destructive">{messages.loadFailed}</span>}
      {bar.showEmpty && <span className="text-sm text-muted-foreground/70">{messages.empty}</span>}
      {bar.chips.map(({ preset, active, badge, badgeLabel, manageLabel, onApply }) => (
        <span
          key={preset.id}
          className={cn(
            badgeVariants({ variant: active ? "default" : "outline" }),
            "h-7 max-w-60 gap-0.5 p-0 text-sm",
            active ? "font-bold" : "font-medium",
          )}
        >
          <button type="button" disabled={bar.busy} aria-pressed={active} onClick={onApply} title={preset.description} className="flex min-w-0 items-center gap-1 py-1 pl-2.5 pr-1">
            {badge && (badge !== "default" || showDefaultMark) && <span aria-label={badgeLabel} className="text-xs">{badge === "default" ? "★" : "⧉"}</span>}
            <span className="truncate">{preset.name}</span>
          </button>
          {allowManage && (
            <DropdownMenu
              open={bar.menu?.preset.id === preset.id}
              onOpenChange={(open) => (open ? bar.openMenu(preset, null) : bar.closeMenu())}
            >
              <DropdownMenuTrigger aria-label={manageLabel} className="mr-1 rounded-full p-0.5 hover:bg-foreground/10">
                <EllipsisVerticalIcon size={14} />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                {bar.menuItems.map((item) => (
                  <MenuEntry key={item.key} item={item} />
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </span>
      ))}
      {allowSave && (saveVariant === "button" ? (
        <Button size="sm" variant="ghost" disabled={bar.saveDisabled} onClick={bar.openSave} className="gap-1">
          <BookmarkIcon />
          {messages.save}
        </Button>
      ) : (
        <button
          type="button" aria-label={messages.save} title={messages.save} disabled={bar.saveDisabled} onClick={bar.openSave}
          className={buttonVariants({ variant: "ghost", size: "icon", className: "size-7" })}
        >
          <PlusIcon />
        </button>
      ))}
      {actions}

      <SavePresetDialog open={bar.saveOpen} scopes={scopes} messages={messages} onClose={bar.closeSave} onSave={bar.save} />
      <Dialog open={bar.renameTarget !== null} onOpenChange={(open) => { if (!open) bar.closeRename(); }}>
        {bar.renameTarget && (
          <DialogContent className="sm:max-w-sm">
            <NameForm
              key={bar.renameTarget.id} initial={bar.renameTarget.name} messages={messages}
              onClose={bar.closeRename} onSubmit={bar.rename}
            />
          </DialogContent>
        )}
      </Dialog>
      <Dialog open={bar.removeTarget !== null} onOpenChange={(open) => { if (!open) bar.closeRemove(); }}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{messages.removeTitle}</DialogTitle>
            <DialogDescription>{bar.removeConfirmText}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={bar.closeRemove}>{messages.cancel}</Button>
            <Button variant="destructive" onClick={bar.confirmRemove}>{messages.remove}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
});

function MenuEntry({ item }: { item: PresetMenuItemModel }) {
  return (
    <>
      {item.key === "remove" && <DropdownMenuSeparator />}
      <DropdownMenuItem
        disabled={item.disabled}
        variant={item.danger ? "destructive" : "default"}
        onClick={item.onSelect}
        data-menu-key={item.key}
      >
        {item.key === "default" ? <span className="w-4 text-center">{item.checked ? "★" : "☆"}</span> : ITEM_ICON[item.key]}
        {item.label}
      </DropdownMenuItem>
    </>
  );
}

function SavePresetDialog({ open, scopes, messages, onClose, onSave }: {
  open: boolean;
  scopes: PresetScope[];
  messages: PresetBarMessages;
  onClose: () => void;
  onSave: (name: string, options: { scope: PresetScope; isDefault: boolean }) => Promise<unknown>;
}) {
  const form = useSavePresetForm({ scopes, onSave, onClose });
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) form.close(); }}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{messages.saveTitle}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="koko-preset-name">{messages.name}</Label>
            <Input
              id="koko-preset-name" autoFocus required maxLength={50} aria-label={messages.name}
              value={form.name} onChange={(event) => form.setName(event.target.value)} onKeyDown={form.onNameKeyDown}
            />
          </div>
          {form.showScope && (
            <fieldset className="flex flex-col gap-1.5">
              <legend className="mb-1.5 text-sm font-medium">{messages.scope}</legend>
              <div className="flex gap-4">
                {scopes.map((scope) => (
                  <label key={scope} className="flex items-center gap-1.5 text-sm">
                    <input
                      type="radio" name="koko-preset-scope" value={scope} checked={form.scope === scope}
                      onChange={() => form.setScope(scope)} className="accent-primary"
                    />
                    {scope === "shared" ? messages.scopeShared : messages.scopeUser}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <label className="flex items-center gap-2 text-sm">
            <NativeCheckbox checked={form.isDefault} onChange={(event) => form.setIsDefault(event.target.checked)} />
            {messages.makeDefault}
          </label>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={form.close} disabled={form.saving}>{messages.cancel}</Button>
          <Button onClick={() => void form.submit()} disabled={form.saving || !form.name.trim()}>{messages.confirm}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function NameForm({ initial, messages, onClose, onSubmit }: {
  initial: string;
  messages: PresetBarMessages;
  onClose: () => void;
  onSubmit: (name: string) => Promise<unknown>;
}) {
  const form = usePresetNameForm({ initial, onSubmit, onClose });
  return (
    <>
      <DialogHeader>
        <DialogTitle>{messages.renameTitle}</DialogTitle>
      </DialogHeader>
      <Input
        autoFocus maxLength={50} aria-label={messages.name} value={form.name}
        onChange={(event) => form.setName(event.target.value)} onKeyDown={form.onNameKeyDown}
      />
      <DialogFooter>
        <Button variant="ghost" onClick={onClose} disabled={form.saving}>{messages.cancel}</Button>
        <Button onClick={() => void form.submit()} disabled={form.saving || !form.name.trim()}>{messages.confirm}</Button>
      </DialogFooter>
    </>
  );
}
