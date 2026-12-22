// 대역끼리 함께 쓰는 타입. radix 판과 base 판이 **둘 다** 받는 props 만 둔다 — asChild(radix) · render(base),
// onSelect(radix 메뉴 항목) · closeOnClick(base) 처럼 한쪽에만 있는 것은 일부러 뺐다
import type { ComponentProps, ReactNode } from "react";

export type Div = ComponentProps<"div">;
export type OpenProps = { open?: boolean; defaultOpen?: boolean; onOpenChange?: (open: boolean) => void; children?: ReactNode };
export type Placement = {
  align?: "start" | "center" | "end";
  side?: "top" | "right" | "bottom" | "left";
  sideOffset?: number;
  alignOffset?: number;
};
/** 트리거는 두 판 모두 스스로 `<button>` 을 그린다 — 안에 Button 을 또 넣지 않는다 */
export type TriggerProps = Omit<ComponentProps<"button">, "type"> & { asChild?: never; render?: never };
