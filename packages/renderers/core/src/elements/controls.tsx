'use client';
import { useEffect, useRef, useState, type ComponentProps, type RefObject } from "react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { Command as List } from "cmdk";
import { Dialog as Modal, DropdownMenu as Menu, Popover as Popup } from "radix-ui";
import { useTableLabels } from "../provider";
import { RendererBoundary, type RendererButtonProps as ButtonProps, type RendererBadgeProps as BadgeProps } from "../renderer";

export function cn(...classes: ClassValue[]) {
  return twMerge(clsx(classes));
}

export type { ButtonProps, BadgeProps };

type ButtonStyle = Pick<ButtonProps, "size" | "variant" | "className">;
type BadgeStyle = Pick<BadgeProps, "variant" | "className">;

export function buttonVariants({ size, variant = "default", className }: ButtonStyle = {}) {
  return cn(
    "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-ring [&_svg]:shrink-0",
    size === "icon" ? "size-9" : size === "sm" ? "h-8 px-3" : "h-9 px-4",
    {
      default: "bg-primary text-primary-foreground hover:bg-primary/85",
      outline: "border border-input bg-background hover:bg-accent hover:text-accent-foreground",
      ghost: "hover:bg-accent hover:text-accent-foreground",
      destructive: "bg-destructive text-white hover:bg-destructive/85",
    }[variant],
    className,
  );
}

export function badgeVariants({ variant = "default", className }: BadgeStyle = {}) {
  return cn(
    "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap",
    {
      default: "bg-primary text-primary-foreground",
      secondary: "bg-secondary text-secondary-foreground",
      outline: "border border-border text-foreground",
    }[variant],
    className,
  );
}

export const Popover = Popup.Root;
export const PopoverTrigger = Popup.Trigger;
// 팝오버를 트리거가 아닌 다른 요소(필터 칸 전체 등)에 붙일 때 쓴다
const panel = "z-[120] overflow-auto rounded-lg border border-border bg-popover text-sm text-popover-foreground shadow-lg outline-none";

export function PopoverContent({ className, ...props }: ComponentProps<typeof Popup.Content>) {
  return (
    <Popup.Portal>
      <div className="koko-portal" data-koko-portal="">
        <RendererBoundary portal>
          <Popup.Content
            onEscapeKeyDown={event => {
              // 포털의 선택 목록을 먼저 닫고 편집 중인 바깥 팝오버는 유지한다.
              if (event.target instanceof Element && event.target.closest('[role="listbox"], [aria-haspopup="listbox"][aria-expanded="true"]')) {
                event.preventDefault();
              }
            }}
            data-slot="popover-content" sideOffset={4} collisionPadding={8}
            className={cn(panel, "flex max-h-(--radix-popover-content-available-height) max-w-(--radix-popover-content-available-width) flex-col gap-2 p-3", className)}
            {...props}
          />
        </RendererBoundary>
      </div>
    </Popup.Portal>
  );
}

export const DropdownMenu = Menu.Root;
export const DropdownMenuTrigger = Menu.Trigger;
export const DropdownMenuGroup = Menu.Group;

export function DropdownMenuContent({ className, ...props }: ComponentProps<typeof Menu.Content>) {
  // 좌표 메뉴의 가상 트리거가 아니라 실제로 누른 열 단추에 초점을 돌린다.
  const opener = useRef<HTMLButtonElement | null>(null);
  return (
    <Menu.Portal>
      <div className="koko-portal" data-koko-portal="">
        <RendererBoundary portal>
          <Menu.Content
            data-slot="dropdown-menu-content" align="start" sideOffset={4} collisionPadding={8}
            className={cn(panel, "max-h-(--radix-dropdown-menu-content-available-height) min-w-32 p-1", className)}
            onFocusCapture={({ relatedTarget }) => {
              if (relatedTarget instanceof HTMLButtonElement && relatedTarget.matches(".koko-column-menu-button")) {
                opener.current = relatedTarget;
              }
            }}
            onCloseAutoFocus={(event) => {
              if (opener.current?.isConnected) {
                event.preventDefault();
                opener.current.focus({ preventScroll: true });
              }
              opener.current = null;
            }}
            {...props}
          />
        </RendererBoundary>
      </div>
    </Menu.Portal>
  );
}

const choice = "flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none select-none data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-50";
export function DropdownMenuItem({ className, variant, ...props }: ComponentProps<typeof Menu.Item> & {
  variant?: "default" | "destructive";
}) {
  return <Menu.Item data-slot="dropdown-menu-item" data-variant={variant}
    className={cn(choice, "data-highlighted:bg-accent data-disabled:pointer-events-none data-disabled:opacity-50", variant === "destructive" && "text-destructive", className)}
    {...props} />;
}

export function DropdownMenuShortcut({ className, ...props }: ComponentProps<"span">) {
  return <span className={cn("ml-auto text-xs text-muted-foreground", className)} {...props} />;
}

export function DropdownMenuLabel({ className, ...props }: ComponentProps<typeof Menu.Label>) {
  return <Menu.Label className={cn("px-2 py-1 text-xs font-medium text-muted-foreground", className)} {...props} />;
}

export function DropdownMenuSeparator({ className, ...props }: ComponentProps<typeof Menu.Separator>) {
  return <Menu.Separator className={cn("my-1 h-px bg-border", className)} {...props} />;
}

/** 지금 초점이 있는 단추 — 닫히는 메뉴의 항목이면 그 메뉴를 연 단추 */
function focusOrigin(): HTMLElement | null {
  const active = document.activeElement as HTMLElement | null;
  const trigger = active?.closest('[role="menu"]')?.getAttribute("aria-labelledby");
  return trigger ? document.getElementById(trigger) : active;
}

/** 창이 처음 그려질 때, 안쪽 입력의 autoFocus 가 초점을 옮기기 전에 연 자리를 적어 둔다 */
function RememberOpener({ opener }: { opener: RefObject<HTMLElement | null> }) {
  useState(() => { opener.current = focusOrigin(); });
  useKitListFocus();
  return null;
}

/** 창 위에 뜬 화면 키트의 목록인가 — MUI 는 목록을 body 에 그리고 초점도 그리로 옮긴다 */
const inKitList = (target: EventTarget | null) =>
  target instanceof Element && !!target.closest('[role="listbox"], [role="menu"]') && !target.closest(".koko-portal");

/** Radix 창은 창 밖으로 나간 초점을 document 에서 되찾는다 — 키트 목록으로 간 초점은 두어야 키보드로 고를 수 있다 */
function useKitListFocus() {
  useEffect(() => {
    const keep = (event: FocusEvent) => {
      if (inKitList(event.type === "focusin" ? event.target : event.relatedTarget)) event.stopPropagation();
    };
    document.body.addEventListener("focusin", keep);
    document.body.addEventListener("focusout", keep);
    return () => {
      document.body.removeEventListener("focusin", keep);
      document.body.removeEventListener("focusout", keep);
    };
  }, []);
}

export const Dialog = Modal.Root;
export const DialogDescription = Modal.Description;

export function DialogContent({ className, children, ...props }: ComponentProps<typeof Modal.Content>) {
  const { close } = useTableLabels().ui;
  // Radix 는 트리거 없이 연 창(단추의 onClick · 메뉴 항목)을 닫을 때 초점을 버린다 — 열기 직전의 자리로 돌려준다
  const opener = useRef<HTMLElement | null>(null);
  return (
    <Modal.Portal>
      <div className="koko-portal" data-koko-portal="">
        <RendererBoundary portal>
          <Modal.Overlay className="fixed inset-0 z-[110] bg-black/45" />
          <Modal.Content data-slot="dialog-content"
            className={cn(panel, "fixed top-1/2 left-1/2 z-[111] flex max-h-[90dvh] w-[calc(100vw-2rem)] max-w-md -translate-1/2 flex-col gap-5 p-5", className)}
            onCloseAutoFocus={(event) => {
              if (!opener.current?.isConnected) return;
              event.preventDefault();
              opener.current.focus({ preventScroll: true });
            }}
            {...props}
          >
            <RememberOpener opener={opener} />
            {children}
            <Modal.Close aria-label={close} className={buttonVariants({ variant: "ghost", size: "icon", className: "absolute top-2 right-2 text-xl" })}>
              ×
            </Modal.Close>
          </Modal.Content>
        </RendererBoundary>
      </div>
    </Modal.Portal>
  );
}

export function DialogTitle({ className, ...props }: ComponentProps<typeof Modal.Title>) {
  return <Modal.Title className={cn("text-lg font-semibold", className)} {...props} />;
}

export function DialogHeader({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("flex flex-col gap-2 pr-8", className)} {...props} />;
}

export function DialogFooter({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("flex flex-wrap justify-end gap-2", className)} {...props} />;
}

export const Command = List;
export const CommandGroup = List.Group;

export function CommandInput({ className, ...props }: ComponentProps<typeof List.Input>) {
  return <List.Input className={cn("h-10 w-full border-b border-border px-3 outline-none", className)} {...props} />;
}

export function CommandEmpty({ className, ...props }: ComponentProps<typeof List.Empty>) {
  return <List.Empty className={cn("p-3 text-center text-muted-foreground", className)} {...props} />;
}

export function CommandList({ className, ...props }: ComponentProps<typeof List.List>) {
  return <List.List className={cn("max-h-64 overflow-y-auto p-1", className)} {...props} />;
}

export function CommandItem({ className, ...props }: ComponentProps<typeof List.Item>) {
  return <List.Item className={cn(choice, "data-[selected=true]:bg-accent", className)} {...props} />;
}

export function CommandSeparator({ className, ...props }: ComponentProps<typeof List.Separator>) {
  return <List.Separator className={cn("my-1 h-px bg-border", className)} {...props} />;
}
