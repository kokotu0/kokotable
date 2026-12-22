import type { ComponentProps } from "react";

export function Separator(_props: Omit<ComponentProps<"div">, "children"> & { orientation?: "horizontal" | "vertical"; decorative?: boolean }) {
  return null;
}
