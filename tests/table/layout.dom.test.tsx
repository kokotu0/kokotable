import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useEffect, useState } from "react";
import { SideFilterLayout, TopFilterLayout } from "#kit";
import { clampWidth } from "kokotable/renderers/core";

/** 마운트 횟수를 세는 필터 — 접었다 펴도 다시 만들지 않는지 본다 */
function MountProbe({ onMount }: { onMount: () => void }) {
  useEffect(() => { onMount(); }, [onMount]);
  return <div>필터 내용</div>;
}

/** 숨겨져만 있는지 — `hidden` 조상이 있으면 접근성 트리·탭 순서에서 빠진다 */
function isHiddenSubtree(el: HTMLElement | null): boolean {
  return !!el?.closest("[hidden]");
}

/** jsdom 에는 PointerEvent 가 없다 — 같은 이름의 MouseEvent 로 clientX 를 싣는다(React 는 사건 이름으로 받는다) */
function pointer(target: EventTarget, type: "pointerdown" | "pointermove" | "pointerup", clientX = 0): void {
  act(() => { target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX, button: 0 })); });
}

/** 이 jsdom 에는 localStorage 가 없다 — 메모리 스텁을 꽂아 기억 경로를 실제로 태운다 */
function installLocalStorage(): void {
  const map = new Map<string, string>();
  Object.defineProperty(window, "localStorage", {
    configurable: true,
    value: {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => { map.set(k, String(v)); },
      removeItem: (k: string) => { map.delete(k); },
      clear: () => map.clear(),
    },
  });
}

afterEach(() => {
  try { window.localStorage?.clear(); } catch { /* 스텁 없음 */ }
});

describe("SideFilterLayout — 접기", () => {
  it("storageKey 가 있으면 접힘 상태를 기억한다", () => {
    installLocalStorage();
    const first = render(<SideFilterLayout collapsible storageKey="koko-test-side" filter={<div>필터</div>} content={<div>본문</div>} />);
    act(() => { fireEvent.click(screen.getByRole("button", { name: "필터 접기" })); });
    first.unmount();
    render(<SideFilterLayout collapsible storageKey="koko-test-side" filter={<div>필터</div>} content={<div>본문</div>} />);
    expect(screen.queryByText("필터")).toBeNull();
    expect(screen.getByRole("button", { name: "필터 펼치기" })).toBeTruthy();
  });
});

describe("SideFilterLayout — 폭 조절 · 위치", () => {
  it("resizable: 포인터로 끄는 핸들로 폭이 바뀌고 min/max 로 잘리며 onFilterWidthChange 가 불린다", () => {
    const onWidth = vi.fn();
    render(
      <SideFilterLayout
        resizable filterWidth={300} minWidth={220} maxWidth={400} onFilterWidthChange={onWidth}
        filter={<div>필터</div>} content={<div>본문</div>}
      />,
    );
    const handle = screen.getByRole("separator", { name: "필터 패널 폭 조절" });
    // 패널이 오른쪽 → 왼쪽으로 끌면 넓어진다
    pointer(handle, "pointerdown", 500);
    pointer(document, "pointermove", 450);
    expect(onWidth).toHaveBeenLastCalledWith(350);
    pointer(document, "pointermove", 100);
    expect(onWidth).toHaveBeenLastCalledWith(400);
    pointer(document, "pointermove", 900);
    expect(onWidth).toHaveBeenLastCalledWith(220);
    pointer(document, "pointerup");
    expect(clampWidth(999, 100, 300)).toBe(300);
  });

  it("filterPosition=left 면 오른쪽으로 끌 때 넓어진다", () => {
    const onWidth = vi.fn();
    render(
      <SideFilterLayout resizable filterPosition="left" filterWidth={300} onFilterWidthChange={onWidth} filter={<div>필터</div>} content={<div>본문</div>} />,
    );
    pointer(screen.getByRole("separator", { name: "필터 패널 폭 조절" }), "pointerdown", 300);
    pointer(document, "pointermove", 340);
    pointer(document, "pointerup");
    expect(onWidth).toHaveBeenLastCalledWith(340);
  });

  it("filterWidth prop 이 바뀌면(제어) 따라간다", () => {
    const onWidth = vi.fn();
    function Controlled() {
      const [width, setWidth] = useState(300);
      return (
        <>
          <SideFilterLayout resizable filterWidth={width} onFilterWidthChange={(w) => { setWidth(w); onWidth(w); }} filter={<div>필터</div>} content={<div>본문</div>} />
          <button onClick={() => setWidth(250)}>250</button>
          <span data-testid="w">{width}</span>
        </>
      );
    }
    render(<Controlled />);
    const handle = screen.getByRole("separator", { name: "필터 패널 폭 조절" });
    pointer(handle, "pointerdown", 500);
    pointer(document, "pointermove", 480);
    pointer(document, "pointerup");
    expect(screen.getByTestId("w").textContent).toBe("320");
    act(() => { fireEvent.click(screen.getByText("250")); });
    // 다음 드래그는 새 prop 값(250) 에서 시작한다
    pointer(handle, "pointerdown", 500);
    pointer(document, "pointermove", 490);
    pointer(document, "pointerup");
    expect(onWidth).toHaveBeenLastCalledWith(260);
  });
});

describe("필터 마운트 유지 — 접었다 펴도 다시 만들지 않는다", () => {
  it("TopFilterLayout: 토글을 반복해도 필터는 한 번만 만들어진다 (keepFilterMounted=false 면 매번 다시)", async () => {
    const onMount = vi.fn();
    const view = render(
      <TopFilterLayout collapsible filter={<MountProbe onMount={onMount} />} content={<div>본문</div>} />,
    );
    expect(onMount).toHaveBeenCalledTimes(1);
    act(() => { fireEvent.click(screen.getByRole("button", { name: "필터 접기" })); });
    await waitFor(() => expect(document.querySelector("[hidden]")).toBeTruthy());
    act(() => { fireEvent.click(screen.getByRole("button", { name: "필터 펼치기" })); });
    act(() => { fireEvent.click(screen.getByRole("button", { name: "필터 접기" })); });
    act(() => { fireEvent.click(screen.getByRole("button", { name: "필터 펼치기" })); });
    expect(onMount).toHaveBeenCalledTimes(1);
    view.unmount();

    const again = vi.fn();
    render(
      <TopFilterLayout collapsible keepFilterMounted={false} filter={<MountProbe onMount={again} />} content={<div>본문</div>} />,
    );
    expect(again).toHaveBeenCalledTimes(1);
    act(() => { fireEvent.click(screen.getByRole("button", { name: "필터 접기" })); });
    await waitFor(() => expect(screen.queryByText("필터 내용")).toBeNull());
    act(() => { fireEvent.click(screen.getByRole("button", { name: "필터 펼치기" })); });
    expect(again).toHaveBeenCalledTimes(2);
  });

  it("SideFilterLayout: 접으면 패널을 숨기기만 하고, 다시 펴도 필터를 다시 만들지 않는다", () => {
    const onMount = vi.fn();
    render(
      <SideFilterLayout collapsible filter={<MountProbe onMount={onMount} />} content={<div>본문</div>} />,
    );
    expect(onMount).toHaveBeenCalledTimes(1);
    act(() => { fireEvent.click(screen.getByRole("button", { name: "필터 접기" })); });
    act(() => { fireEvent.click(screen.getByRole("button", { name: "필터 펼치기" })); });
    act(() => { fireEvent.click(screen.getByRole("button", { name: "필터 접기" })); });
    act(() => { fireEvent.click(screen.getByRole("button", { name: "필터 펼치기" })); });
    expect(onMount).toHaveBeenCalledTimes(1);
    expect(isHiddenSubtree(screen.getByText("필터 내용"))).toBe(false);
  });
});

