import type { ComponentProps } from "react";

export function Button({ children, onClick }: Pick<ComponentProps<"button">, "children" | "onClick"> & { size: "small" }) {
  return <button className="ex-btn" type="button" onClick={onClick}>{children}</button>;
}
