'use client';
import { replaceable } from "../replaceable";
import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, useVariants } from "../ui";
import { cn } from "../../renderers/core/src/elements/controls";
import { useEffect } from "react";
import { useShareDropdown, type UseShareDropdownOptions } from "kokotable/renderers/core";
import { CopyIcon, ShareIcon } from "../icons";

/** `ShareMenu` 의 props — URL 동기화(`table.urlSync`)와 더할 작업, 단추 모양. */
export interface ShareMenuProps extends UseShareDropdownOptions {
  /**
   * 아이콘만 둘지 글자도 붙일지.
   * @default "icon"
   */
  variant?: "icon" | "button";
  /** 단추에 더할 class. */
  className?: string;
}

const TOAST_MS = 2500;

/** 지금 검색 조건이 담긴 주소를 복사한다 — 클립보드가 막히면 주소를 창에 띄워 직접 복사하게 한다. */
export const ShareMenu = replaceable("ShareMenu", function ShareMenu({ variant = "icon", className, ...options }: ShareMenuProps) {
  const { buttonVariants } = useVariants();
  const share = useShareDropdown(options);
  const { toast, closeToast } = share;
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(closeToast, TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast, closeToast]);

  return (
    <>
      <DropdownMenu open={share.open} onOpenChange={(open) => (open ? share.openMenu(document.body) : share.close())}>
        <DropdownMenuTrigger
          aria-label={share.tooltip}
          title={share.tooltip}
          className={buttonVariants({
            variant: "outline",
            size: variant === "button" ? "sm" : "icon",
            className: cn(variant === "button" ? "gap-1.5" : "size-8", className),
          })}
        >
          <ShareIcon />
          {variant === "button" && share.tooltip}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => { void share.copy(); }}>
            <CopyIcon />
            {share.copyLabel}
          </DropdownMenuItem>
          {share.actions.map((action) => (
            <DropdownMenuItem key={action.key} disabled={action.disabled} onClick={() => { void share.run(action); }}>
              {action.icon}
              {action.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {toast && (
        <div role="status" className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-md bg-foreground px-4 py-2 text-sm text-background shadow-lg">
          {toast}
        </div>
      )}
      <Dialog open={share.fallbackUrl !== null} onOpenChange={(open) => { if (!open) share.closeFallback(); }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{share.messages.copyFailedTitle}</DialogTitle>
            <DialogDescription>{share.messages.copyFailedHint}</DialogDescription>
          </DialogHeader>
          <textarea
            readOnly
            rows={3}
            aria-label={share.labels.shareUrl}
            value={share.fallbackUrl ?? ""}
            onFocus={(event) => event.target.select()}
            className="w-full resize-none rounded-md border bg-transparent px-3 py-2 font-mono text-xs"
          />
          <DialogFooter>
            <Button variant="ghost" onClick={share.closeFallback}>{share.labels.close}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
});
