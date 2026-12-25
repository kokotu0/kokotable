'use client';
import { replaceable } from "../replaceable";
import { cn } from "../../renderers/core/src/elements/controls";
import { useTableLabels, type ResizeHandleBinding } from "kokotable/renderers/core";

/** 너비를 조절할 열과 손잡이의 크기 및 위치. */
export interface ResizeHandleProps extends ResizeHandleBinding {
  position: "left" | "right";
  label?: string;
  hitSize?: number;
}

/** 포인터 또는 키보드로 열 너비를 조절하는 손잡이. */
export const ResizeHandle = replaceable("ResizeHandle", function ResizeHandle({ position, label, hitSize = 12, ...binding }: ResizeHandleProps) {
  const ui = useTableLabels().ui;
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label ?? ui.panelResize}
      aria-valuenow={binding.width}
      aria-valuemin={binding.width === undefined ? undefined : binding.min}
      aria-valuemax={binding.width === undefined ? undefined : binding.max}
      tabIndex={binding.onKeyDown ? 0 : undefined}
      style={{ width: hitSize, [position]: -hitSize / 2 }}
      onPointerDown={binding.onPointerDown}
      onMouseDown={binding.onPointerDown ? undefined : binding.onMouseDown}
      onKeyDown={binding.onKeyDown}
      className={cn(
        "absolute top-0 bottom-0 z-10 hidden cursor-col-resize touch-none md:block",
        "after:absolute after:inset-y-2 after:left-1/2 after:w-0.5 after:-translate-x-1/2 after:rounded-full after:bg-transparent",
        "hover:after:bg-primary/60 focus-visible:outline-none focus-visible:after:bg-primary",
        binding.isDragging && "after:bg-primary",
      )}
    />
  );
});
