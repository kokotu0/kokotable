import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useEffect, useState } from "react";
import { defineTable, type TableDefinition } from "../../../packages/core/src/definition/types";
import { useTableFromDefinition } from "../../../packages/core/src/definition/useDefinition";
import { SideFilterLayout, TopFilterLayout } from "#kit";
import { KokoTableScreen } from "../../../packages/renderers/core/src/view/KokoTable";
import { clampWidth } from "kokotable/renderers/core";
import { makeColumns, makeRows, type Row } from "./fixture";

/** 마운트 횟수를 세는 필터 — 접었다 펴도 다시 만들지 않는지 본다 */
function MountProbe({ onMount, children }: { onMount: () => void; children?: string }) {
  useEffect(() => { onMount(); }, [onMount]);
  return <div>{children ?? "필터 내용"}</div>;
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
  it("collapsible: 접기 버튼으로 패널이 세로 탭이 되고, 탭을 누르면 다시 펼쳐진다 · 배지에 적용 조건 수", () => {
    const onChange = vi.fn();
    render(
      <SideFilterLayout
        collapsible activeCount={3} onCollapsedChange={onChange}
        filter={<div>필터 내용</div>} content={<div>본문</div>}
      />,
    );
    expect(screen.getByText("필터 내용")).toBeTruthy();
    act(() => { fireEvent.click(screen.getByRole("button", { name: "필터 접기" })); });
    // 기본은 마운트 유지 — DOM 에는 남지만 `hidden` 이라 접근성 트리에는 없다
    expect(isHiddenSubtree(screen.getByText("필터 내용"))).toBe(true);
    expect(screen.queryByRole("button", { name: "필터 접기" })).toBeNull();
    expect(onChange).toHaveBeenLastCalledWith(true);
    const tab = screen.getByRole("button", { name: "필터 펼치기" });
    expect(within(tab).getByText("검색 조건")).toBeTruthy();
    expect(within(tab).getByText("3")).toBeTruthy();
    act(() => { fireEvent.click(tab); });
    expect(screen.getByText("필터 내용")).toBeTruthy();
    expect(onChange).toHaveBeenLastCalledWith(false);
  });

  it("defaultCollapsed 로 접힌 채 시작하고, 제어 모드(collapsed) 는 내부 상태를 쓰지 않는다", () => {
    const a = render(<SideFilterLayout collapsible defaultCollapsed filter={<div>필터 A</div>} content={<div>본문</div>} />);
    expect(screen.queryByText("필터 A")).toBeNull();
    a.unmount();

    function Controlled() {
      const [collapsed, setCollapsed] = useState(false);
      return (
        <>
          <SideFilterLayout collapsible collapsed={collapsed} onCollapsedChange={setCollapsed} filter={<div>필터 B</div>} content={<div>본문</div>} />
          <span data-testid="state">{String(collapsed)}</span>
        </>
      );
    }
    render(<Controlled />);
    act(() => { fireEvent.click(screen.getByRole("button", { name: "필터 접기" })); });
    expect(screen.getByTestId("state").textContent).toBe("true");
    expect(isHiddenSubtree(screen.getByText("필터 B"))).toBe(true);
  });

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
    expect(document.body.style.cursor).toBe("");
    expect(clampWidth(999, 100, 300)).toBe(300);
  });

  it("filterPosition=left 면 패널이 본문 앞에 오고, 핸들은 오른쪽 변에 붙는다", () => {
    const { container } = render(
      <SideFilterLayout
        resizable filterPosition="left" filterWidth={300}
        filter={<div>필터</div>} content={<div>본문</div>}
      />,
    );
    const html = container.innerHTML;
    expect(html.indexOf("필터")).toBeLessThan(html.indexOf("본문"));
    const handle = screen.getByRole("separator", { name: "필터 패널 폭 조절" });
    expect(getComputedStyle(handle).right).toBe("-6px");
    const onWidth = vi.fn();
    render(
      <SideFilterLayout resizable filterPosition="left" filterWidth={300} onFilterWidthChange={onWidth} filter={<div>필터2</div>} content={<div>본문2</div>} />,
    );
    const second = screen.getAllByRole("separator", { name: "필터 패널 폭 조절" })[1]!;
    // 패널이 왼쪽 → 오른쪽으로 끌면 넓어진다
    pointer(second, "pointerdown", 300);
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

describe("TopFilterLayout — 접기", () => {
  it("collapsible: 헤더를 누르면 필터가 접히고 요약 문구가 보인다", async () => {
    render(
      <TopFilterLayout
        collapsible activeCount={2}
        filter={<div>필터 내용</div>} content={<div>본문</div>}
      />,
    );
    expect(screen.getByText("필터 내용")).toBeTruthy();
    expect(screen.queryByTestId("koko-collapsed-summary")).toBeNull();
    act(() => { fireEvent.click(screen.getByRole("button", { name: "필터 접기" })); });
    // 기본은 마운트 유지 — Collapse 가 높이 0 으로 접을 뿐 자식은 남는다
    await waitFor(() => expect(document.querySelector("[hidden]")).toBeTruthy());
    expect(screen.getByText("필터 내용")).toBeTruthy();
    expect(screen.getByTestId("koko-collapsed-summary").textContent).toBe("2개 조건 적용 중");
    act(() => { fireEvent.click(screen.getByText("검색 조건")); });
    expect(screen.getByText("필터 내용")).toBeTruthy();
  });

  it("keepFilterMounted=false 면 예전처럼 접을 때 언마운트한다", async () => {
    render(
      <TopFilterLayout
        collapsible keepFilterMounted={false}
        filter={<div>필터 내용</div>} content={<div>본문</div>}
      />,
    );
    act(() => { fireEvent.click(screen.getByRole("button", { name: "필터 접기" })); });
    // Collapse 는 퇴장 전환이 끝나야 자식을 내린다
    await waitFor(() => expect(screen.queryByText("필터 내용")).toBeNull());
  });

  it("collapsedSummary 슬롯 · defaultCollapsed · 제목 변경", () => {
    render(
      <TopFilterLayout
        collapsible defaultCollapsed filterTitle="조회 조건" collapsedSummary={<b>거래처=ACME</b>}
        filter={<div>필터 내용</div>} content={<div>본문</div>}
      />,
    );
    expect(screen.queryByText("필터 내용")).toBeNull();
    expect(screen.getByText("조회 조건")).toBeTruthy();
    expect(screen.getByText("거래처=ACME")).toBeTruthy();
    expect(screen.getByRole("button", { name: "필터 펼치기" }).getAttribute("aria-expanded")).toBe("false");
  });

  it("collapsible 이 아니면 예전과 같이 Paper 안에 바로 그린다", () => {
    render(<TopFilterLayout filter={<div>필터 내용</div>} content={<div>본문</div>} />);
    expect(screen.getByText("필터 내용")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "필터 접기" })).toBeNull();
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

  it("TopFilterLayout: 접힌 채 시작하면 처음 펼칠 때까지 만들지 않는다", () => {
    const onMount = vi.fn();
    render(
      <TopFilterLayout collapsible defaultCollapsed filter={<MountProbe onMount={onMount} />} content={<div>본문</div>} />,
    );
    expect(onMount).not.toHaveBeenCalled();
    act(() => { fireEvent.click(screen.getByRole("button", { name: "필터 펼치기" })); });
    expect(onMount).toHaveBeenCalledTimes(1);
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

  it("SideFilterLayout: keepFilterMounted=false 면 접을 때 패널이 통째로 빠진다", () => {
    const onMount = vi.fn();
    render(
      <SideFilterLayout collapsible keepFilterMounted={false} filter={<MountProbe onMount={onMount} />} content={<div>본문</div>} />,
    );
    act(() => { fireEvent.click(screen.getByRole("button", { name: "필터 접기" })); });
    expect(screen.queryByText("필터 내용")).toBeNull();
    act(() => { fireEvent.click(screen.getByRole("button", { name: "필터 펼치기" })); });
    expect(onMount).toHaveBeenCalledTimes(2);
  });
});

describe("SideFilterLayout — 제목 줄이 토글", () => {
  it("제목을 눌러도 접힌다 (TopFilterLayout 과 같은 동작)", () => {
    const onChange = vi.fn();
    render(
      <SideFilterLayout collapsible onCollapsedChange={onChange} filter={<div>필터 내용</div>} content={<div>본문</div>} />,
    );
    act(() => { fireEvent.click(screen.getByText("검색 조건")); });
    expect(onChange).toHaveBeenLastCalledWith(true);
    expect(screen.getByRole("button", { name: "필터 펼치기" })).toBeTruthy();
  });

  it("collapsible 이 아니면 제목은 그냥 제목이다", () => {
    const onChange = vi.fn();
    render(
      <SideFilterLayout onCollapsedChange={onChange} filter={<div>필터 내용</div>} content={<div>본문</div>} />,
    );
    act(() => { fireEvent.click(screen.getByText("검색 조건")); });
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText("필터 내용")).toBeTruthy();
  });
});

describe("toolbarPlacement — 툴바를 표 바로 위로", () => {
  it("TopFilterLayout: aboveContent 면 필터 뒤·본문 앞에 그린다", () => {
    const top = render(
      <TopFilterLayout
        title="판매" toolbarLeft={<span>전역검색</span>}
        filter={<div>필터 내용</div>} content={<div>본문</div>}
      />,
    );
    const beforeHtml = top.container.innerHTML;
    expect(beforeHtml.indexOf("판매")).toBeLessThan(beforeHtml.indexOf("필터 내용"));
    top.unmount();

    const { container } = render(
      <TopFilterLayout
        title="판매" toolbarLeft={<span>전역검색</span>} toolbarPlacement="aboveContent"
        filter={<div>필터 내용</div>} content={<div>본문</div>}
      />,
    );
    const html = container.innerHTML;
    expect(html.indexOf("필터 내용")).toBeLessThan(html.indexOf("판매"));
    expect(html.indexOf("판매")).toBeLessThan(html.indexOf("본문"));
    expect(screen.getByText("전역검색")).toBeTruthy();
  });

  it("SideFilterLayout: aboveContent 면 필터 패널 옆 본문 열 안, 표 바로 위에 온다", () => {
    const { container } = render(
      <SideFilterLayout
        toolbarRight={<span>컬럼</span>} toolbarPlacement="aboveContent"
        filter={<div>필터 내용</div>} content={<div>본문</div>}
      />,
    );
    const html = container.innerHTML;
    expect(html.indexOf("컬럼")).toBeLessThan(html.indexOf("본문"));
    // 본문 열 안에 들어갔다 — 필터 패널(오른쪽)보다 앞
    expect(html.indexOf("컬럼")).toBeLessThan(html.indexOf("필터 내용"));
  });

  it("툴바 슬롯이 없으면 자리도 만들지 않는다", () => {
    const { container } = render(
      <TopFilterLayout toolbarPlacement="aboveContent" filter={<div>필터 내용</div>} content={<div>본문</div>} />,
    );
    expect(container.querySelectorAll(".koko-toolbar")).toHaveLength(0);
    expect(screen.getByText("본문")).toBeTruthy();
  });
});

describe("레이아웃 spacing — 툴바 줄이 표를 밀어내는 정도", () => {
  const toolbarRow = (container: HTMLElement) => container.querySelector(".koko-root > .koko-toolbar")!;

  it("기본은 구역 간격 16px + 슬롯 줄 위 라벨 여백 8px", () => {
    const { container } = render(
      <TopFilterLayout toolbarLeft={<input aria-label="검색" />} content={<div>본문</div>} />,
    );
    expect(getComputedStyle(toolbarRow(container)).paddingTop).toBe("0.5rem");
  });

  it("spacing 을 줄이면 라벨 여백도 그만큼만 남는다 (0 이면 없다)", () => {
    const { container } = render(
      <TopFilterLayout spacing={0} toolbarLeft={<input aria-label="검색" />} content={<div>본문</div>} />,
    );
    expect(getComputedStyle(toolbarRow(container)).paddingTop).toBe("0rem");
  });

  it("SideFilterLayout 도 같은 축을 받는다", () => {
    const { container } = render(
      <SideFilterLayout spacing={1} toolbarLeft={<input aria-label="검색" />} filter={<div>필터</div>} content={<div>본문</div>} />,
    );
    expect(getComputedStyle(toolbarRow(container)).paddingTop).toBe("0.5rem");
  });
});

// 라벨 여백(`pt`)이 `spacing` 에 묶여 있어 구역 간격을 같이 희생해야만 끌 수 있었다
describe("toolbarGutter — 라벨 여백을 구역 간격과 따로 끈다", () => {
  const row = () => screen.getByLabelText("검색").closest(".koko-toolbar") as HTMLElement;
  const hasSectionGap = (container: HTMLElement) =>
    container.firstElementChild!.classList.contains("gap-4");

  it("aboveContent + 필터: 툴바가 맨 위가 아니므로 여백이 저절로 사라진다 — 구역 간격은 그대로", () => {
    const { container } = render(
      <TopFilterLayout
        toolbarPlacement="aboveContent" toolbarLeft={<input aria-label="검색" />}
        filter={<div>필터 내용</div>} content={<div>본문</div>}
      />,
    );
    expect(getComputedStyle(row()).paddingTop).toBe("0rem");
    // spacing 을 0 으로 내려서 얻은 게 아니다 — 구역 사이는 여전히 16px
    expect(hasSectionGap(container)).toBe(true);
  });

  it("aboveContent 라도 필터가 없으면 툴바가 맨 위다 — 여백을 남긴다", () => {
    render(
      <TopFilterLayout toolbarPlacement="aboveContent" toolbarLeft={<input aria-label="검색" />} content={<div>본문</div>} />,
    );
    expect(getComputedStyle(row()).paddingTop).toBe("0.5rem");
  });

  it("toolbarGutter 로 직접 끈다 — spacing 은 건드리지 않는다", () => {
    const { container } = render(
      <TopFilterLayout
        toolbarGutter={0} toolbarLeft={<input aria-label="검색" />}
        filter={<div>필터 내용</div>} content={<div>본문</div>}
      />,
    );
    expect(getComputedStyle(row()).paddingTop).toBe("0rem");
    expect(hasSectionGap(container)).toBe(true);
  });

  it("spacing 보다 toolbarGutter 가 이긴다 — 더 크게도 준다", () => {
    render(
      <TopFilterLayout spacing={0} toolbarGutter={2} toolbarLeft={<input aria-label="검색" />} content={<div>본문</div>} />,
    );
    expect(getComputedStyle(row()).paddingTop).toBe("0.5rem");
  });

  it("사이드는 aboveContent 여도 툴바가 본문 열 맨 위라 자동으로 끄지 않는다 — toolbarGutter 로 끈다", () => {
    const first = render(
      <SideFilterLayout
        toolbarPlacement="aboveContent" toolbarLeft={<input aria-label="검색" />}
        filter={<div>필터 내용</div>} content={<div>본문</div>}
      />,
    );
    expect(getComputedStyle(row()).paddingTop).toBe("0.5rem");
    first.unmount();

    render(
      <SideFilterLayout
        toolbarPlacement="aboveContent" toolbarGutter={0} toolbarLeft={<input aria-label="검색" />}
        filter={<div>필터 내용</div>} content={<div>본문</div>}
      />,
    );
    expect(getComputedStyle(row()).paddingTop).toBe("0rem");
  });
});

describe("fillHeight — 바깥 높이를 채우고 표 안에서만 스크롤", () => {
  const outer = (container: HTMLElement) => container.firstElementChild as HTMLElement;

  it("끄면(기본) 지금과 같다 — 높이 사슬을 만들지 않는다", () => {
    const { container } = render(<TopFilterLayout filter={<div>필터</div>} content={<div>본문</div>} />);
    expect(outer(container).classList.contains("flex-1")).toBe(false);
    expect(outer(container).classList.contains("min-h-0")).toBe(false);
  });

  it("TopFilterLayout: 바깥 Stack 과 본문에 flex:1·minHeight:0 이 이어진다", () => {
    const { container } = render(
      <TopFilterLayout fillHeight filter={<div>필터</div>} content={<div>본문</div>} pagination={<div>쪽</div>} />,
    );
    const root = outer(container);
    expect(root.classList.contains("flex-1")).toBe(true);
    expect(root.classList.contains("min-h-0")).toBe(true);
    const body = screen.getByText("본문").parentElement!;
    expect(body.classList.contains("flex-1")).toBe(true);
    expect(body.classList.contains("min-h-0")).toBe(true);
  });

  it("SideFilterLayout: 행이 stretch 가 되고 필터 패널은 자기 안에서 스크롤한다", () => {
    const { container } = render(
      <SideFilterLayout fillHeight filter={<div>필터</div>} content={<div>본문</div>} />,
    );
    expect(outer(container).classList.contains("flex-1")).toBe(true);
    const row = outer(container).firstElementChild!;
    expect(row.classList.contains("items-stretch")).toBe(true);
    const panel = screen.getByText("필터").closest(".koko-filter") as HTMLElement;
    expect(panel.classList.contains("overflow-auto")).toBe(true);
  });
  /** 높이를 정한 상자 안의 진짜 KokoTableScreen — jsdom 은 높이를 계산하지 않아 높이 사슬의 스타일을 본다 */
  function FilledScreen({ definition, maxHeight }: { definition: TableDefinition<Row>; maxHeight?: number | string }) {
    const bundle = useTableFromDefinition(definition);
    return (
      <div style={{ height: 380, display: "flex", flexDirection: "column" }}>
        <KokoTableScreen
          bundle={bundle}
          layoutProps={{ fillHeight: true }}
          contentProps={maxHeight === undefined ? undefined : { maxHeight }}
        />
      </div>
    );
  }

  /** 스크롤 상자(TableContainer) → 표의 바깥 상자 → 본문 묶음 → 레이아웃 본문 자리 */
  function chain(container: HTMLElement) {
    const scroll = container.querySelector(".koko-table") as HTMLElement;
    const outerBox = scroll.parentElement!;
    const bodyStack = outerBox.parentElement!;
    const slot = bodyStack.parentElement!;
    return { scroll, outerBox, bodyStack, slot };
  }

  it("TableScreen: 본문 자리 → 본문 묶음 → 표의 바깥 상자가 높이를 잇고, 스크롤 상자는 그 안에서 줄어든다", () => {
    const definition = defineTable<Row>({ key: "fill-height-real", columns: makeColumns(), data: makeRows(60), initial: { pagination: { pageIndex: 0, pageSize: 30 } } });
    const { container } = render(<FilledScreen definition={definition} />);
    const { scroll, outerBox, bodyStack, slot } = chain(container);
    // 본문 자리는 세로 flex — 그래야 안의 묶음이 flex:1 로 높이를 받는다
    expect(slot.classList.contains("flex")).toBe(true);
    expect(slot.classList.contains("flex-col")).toBe(true);
    expect(slot.classList.contains("flex-1")).toBe(true);
    expect(slot.classList.contains("min-h-0")).toBe(true);
    expect(bodyStack.classList.contains("flex-1")).toBe(true);
    expect(bodyStack.classList.contains("min-h-0")).toBe(true);
    expect(outerBox.classList.contains("flex")).toBe(true);
    expect(outerBox.classList.contains("flex-col")).toBe(true);
    expect(outerBox.classList.contains("flex-1")).toBe(true);
    expect(outerBox.classList.contains("min-h-0")).toBe(true);
    // 스크롤 상자는 남은 높이까지 줄어든다 — 앱이 maxHeight 를 주지 않았으니 수로 자르지 않는다
    expect(scroll.classList.contains("flex-[0_1_auto]")).toBe(true);
    expect(scroll.classList.contains("min-h-0")).toBe(true);
    expect(getComputedStyle(scroll).maxHeight).toBe("");
    // 쪽 바는 본문 자리 밖 — 표가 덮지 않는다
    expect(slot.contains(container.querySelector(".koko-pagination"))).toBe(false);
  });

  it("TableScreen: 앱이 준 contentProps.maxHeight 가 이긴다 — \"100%\" 도 그대로", () => {
    const definition = defineTable<Row>({ key: "fill-height-app-max", columns: makeColumns(), data: makeRows(60) });
    const numeric = render(<FilledScreen definition={definition} maxHeight={240} />);
    expect(getComputedStyle(chain(numeric.container).scroll).maxHeight).toBe("240px");
    expect(chain(numeric.container).outerBox.classList.contains("flex-1")).toBe(true);
    numeric.unmount();
    const percent = render(<FilledScreen definition={definition} maxHeight="100%" />);
    expect(getComputedStyle(chain(percent.container).scroll).maxHeight).toBe("100%");
    expect(chain(percent.container).scroll.classList.contains("min-h-0")).toBe(true);
  });

  it("TableScreen: fillHeight 를 끄면 본문 묶음·바깥 상자에 높이 사슬이 없다", () => {
    const definition = defineTable<Row>({ key: "fill-height-off", columns: makeColumns(), data: makeRows(5) });
    function Plain() {
      const bundle = useTableFromDefinition(definition);
      return <KokoTableScreen bundle={bundle} />;
    }
    const { container } = render(<Plain />);
    const scroll = container.querySelector(".koko-table") as HTMLElement;
    expect(scroll.parentElement!.classList.contains("flex-1")).toBe(false);
    expect(scroll.parentElement!.parentElement!.classList.contains("flex-1")).toBe(false);
    expect(scroll.classList.contains("flex-[0_1_auto]")).toBe(false);
  });
});

describe("stickyHeader — 헤더 셀이 실제로 붙는다", () => {
  it("헤더 셀 position 이 sticky 다 (relative 가 덮지 않는다)", async () => {
    const { TableContent } = await import("#kit");
    const { useDataTable, useTableData, useTableSearch } = await import("kokotable/engine");
    const { buildColumns } = await import("../../../packages/core/src/columns/ColumnBuilder");
    const { createColumnHelper } = await import("../../../packages/core/src/columns/helper");
    const { contentSource } = await import("kokotable/engine");
    interface R { idx: number; name: string }
    const h = createColumnHelper<R>();
    const cols = buildColumns<R>([h.text({ key: "name", header: "이름" })]);
    const data = [{ idx: 1, name: "가" }];
    function Harness({ sticky }: { sticky?: boolean }) {
      const search = useTableSearch<R>({ columns: cols });
      const result = useTableData<R>({ columns: cols, request: search.request, data });
      const table = useDataTable<R>({ columns: cols, search, data: result });
      return <TableContent table={table} content={contentSource(result)} stickyHeader={sticky} />;
    }
    const { unmount } = render(<Harness />);
    const header = () => screen.getByText("이름").closest("th")!;
    expect(getComputedStyle(header()).position).toBe("sticky");
    expect(getComputedStyle(header()).top).toBe("0px");
    unmount();

    render(<Harness sticky={false} />);
    expect(header().classList.contains("relative")).toBe(true);
  });
});

// 접기 전환과 툴바 위 슬롯
describe("접기 폭 전환 · 툴바 위 슬롯", () => {
  const pane = () => document.querySelector('[data-testid="koko-filter-pane"]') as HTMLElement | null;

  it("기본은 전환 래퍼를 두지 않는다 — 레이아웃이 전과 같다", () => {
    render(
      <SideFilterLayout filter={<div>필터</div>} content={<div>본문</div>} collapsible defaultCollapsed={false} />,
    );
    expect(pane()).toBeNull();
  });

  it("collapseTransition 을 켜면 래퍼가 폭을 전환한다", () => {
    const { rerender } = render(
      <SideFilterLayout
        filter={<div>필터</div>} content={<div>본문</div>}
        collapsible collapsed={false} filterWidth={300} collapsedWidth={44} collapseTransition
      />,
    );
    expect(getComputedStyle(pane()!).width).toBe("300px");
    expect(getComputedStyle(pane()!).transition).toContain("width");

    rerender(
      <SideFilterLayout
        filter={<div>필터</div>} content={<div>본문</div>}
        collapsible collapsed filterWidth={300} collapsedWidth={44} collapseTransition
      />,
    );
    expect(getComputedStyle(pane()!).width).toBe("44px");
  });

  it("header 슬롯은 툴바 위 맨 앞에 선다", () => {
    const { container } = render(
      <SideFilterLayout
        filter={<div>필터</div>} content={<div>본문</div>}
        header={<div data-testid="presets">프리셋</div>}
        toolbarLeft={<div data-testid="tl">툴바</div>}
      />,
    );
    const root = container.firstElementChild!;
    const first = root.firstElementChild!;
    expect(first.getAttribute("data-testid")).toBe("presets");
    expect(screen.getByTestId("tl")).toBeTruthy();
  });

  it("header 는 TopFilterLayout 에도 있다", () => {
    render(
      <TopFilterLayout
        filter={<div>필터</div>} content={<div>본문</div>}
        header={<div data-testid="presets2">프리셋</div>}
      />,
    );
    expect(screen.getByTestId("presets2")).toBeTruthy();
  });
});
