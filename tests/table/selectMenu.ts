import { expect } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";

export function selectedLabel(trigger: HTMLElement) {
  return trigger instanceof HTMLInputElement ? trigger.value : trigger.textContent;
}

export function openSelect(trigger: HTMLElement) {
  if (trigger instanceof HTMLInputElement) fireEvent.click(trigger);
  else fireEvent.keyDown(trigger, { key: "ArrowDown" });
}

export function choices() {
  return screen.queryByRole("menu") ? screen.getAllByRole("menuitemradio") : screen.getAllByRole("option");
}

// 메뉴가 닫히는 동안 모달 아래의 입력은 접근성 트리에서 숨겨진다.
export async function closeSelect(trigger: HTMLElement) {
  fireEvent.keyDown(trigger instanceof HTMLInputElement ? trigger : choices()[0]!, { key: "Escape" });
  await waitFor(() => expect(trigger.closest('[aria-hidden="true"]')).toBeNull());
}

export async function pick(name: string, value: string) {
  const trigger = screen.getByLabelText(name);
  openSelect(trigger);
  const role = trigger.getAttribute("aria-haspopup") === "menu" ? "menuitemradio" : "option";
  fireEvent.click(await screen.findByRole(role, { name: value }));
  await waitFor(() => expect(trigger.closest('[aria-hidden="true"]')).toBeNull());
}
