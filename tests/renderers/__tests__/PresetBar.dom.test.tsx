import { describe, expect, it } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { createMemoryPresetStore, usePresets, type PresetStore, type TablePreset } from "@koko-table/core";
import { type PresetDensity } from "kokotable/engine";
import { SearchField, PresetBar } from "#kit";
import { useScreen } from "./fixture";

function Harness({ store, autoApplyDefault = false, showDefaultMark }: { store: PresetStore; autoApplyDefault?: boolean; showDefaultMark?: boolean }) {
  const { table, search } = useScreen();
  const [density, setDensity] = useState<PresetDensity>("comfortable");
  const presets = usePresets({ tableKey: "sales", store, table, density, setDensity, autoApplyDefault });
  return (
    <>
      <PresetBar presets={presets} showDefaultMark={showDefaultMark} />
      <button onClick={() => search.patchParams({ globalFilter: "ACME" })}>조건 넣기</button>
      <span data-testid="applied">{search.params.globalFilter}</span>
      <span data-testid="density">{density}</span>
      <span data-testid="active">{presets.activeId ?? "-"}</span>
      <span data-testid="default">{presets.defaultPreset?.name ?? "-"}</span>
    </>
  );
}

const seed = (extra: Partial<TablePreset> = {}): TablePreset => ({
  id: "p1", tableKey: "sales", name: "ACME만", state: { globalFilter: "ACME", density: "compact" }, ...extra,
});

const openMenu = (name: string) => {
  act(() => { fireEvent.keyDown(screen.getByLabelText(`${name} 관리`), { key: "Enter" }); });
  return screen.getByRole("menu");
};

describe("PresetBar", () => {
  it("저장 다이얼로그 → 목록에 칩이 생기고 활성이 된다 (범위·기본 여부 포함)", async () => {
    const store = createMemoryPresetStore();
    render(<Harness store={store} />);
    await waitFor(() => expect(screen.getByText("저장된 프리셋 없음")).toBeTruthy());
    act(() => { fireEvent.click(screen.getByText("조건 넣기")); });
    act(() => { fireEvent.click(screen.getByRole("button", { name: "프리셋 저장" })); });
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("이름"), { target: { value: "  ACME 만  " } });
    fireEvent.click(within(dialog).getByLabelText("공유"));
    fireEvent.click(within(dialog).getByLabelText("기본 프리셋으로 지정"));
    await act(async () => { fireEvent.click(within(dialog).getByRole("button", { name: "확인" })); });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(screen.getAllByText("ACME 만").length).toBeGreaterThan(0));
    const stored = store.dump()[0]!;
    expect(stored).toMatchObject({ name: "ACME 만", scope: "shared", isDefault: true, tableKey: "sales" });
    expect(stored.state.globalFilter).toBe("ACME");
    expect(stored.state.density).toBe("comfortable");
    expect(screen.getByTestId("active").textContent).toBe(stored.id);
    expect(screen.getByTestId("default").textContent).toBe("ACME 만");
    expect(screen.getByLabelText("기본")).toBeTruthy();
  });

  it("칩을 누르면 표에 적용된다 · autoApplyDefault 는 첫 로드에 기본 프리셋을 적용한다", async () => {
    const store = createMemoryPresetStore({ seed: [seed()] });
    const view = render(<Harness store={store} />);
    await waitFor(() => expect(screen.getByText("ACME만")).toBeTruthy());
    expect(screen.getByTestId("applied").textContent).toBe("");
    act(() => { fireEvent.click(screen.getByText("ACME만")); });
    expect(screen.getByTestId("applied").textContent).toBe("ACME");
    expect(screen.getByTestId("density").textContent).toBe("compact");
    expect(screen.getByTestId("active").textContent).toBe("p1");
    view.unmount();

    render(<Harness store={createMemoryPresetStore({ seed: [seed({ isDefault: true })] })} autoApplyDefault />);
    await waitFor(() => expect(screen.getByTestId("applied").textContent).toBe("ACME"));
  });

  it("showDefaultMark={false} 면 기본 프리셋 칩에 ★ 를 붙이지 않는다(기본값은 붙인다)", async () => {
    const { unmount } = render(<Harness store={createMemoryPresetStore({ seed: [seed({ isDefault: true })] })} />);
    await waitFor(() => expect(screen.getByTestId("default").textContent).toBe("ACME만"));
    expect(screen.queryByText("★")).not.toBeNull();
    unmount();
    render(<Harness store={createMemoryPresetStore({ seed: [seed({ isDefault: true })] })} showDefaultMark={false} />);
    await waitFor(() => expect(screen.getByTestId("default").textContent).toBe("ACME만"));
    expect(screen.queryByText("★")).toBeNull();
  });

  it("관리 메뉴로 기본 지정 → 별표가 옮겨 가고 setDefault 가 표당 하나만 남긴다", async () => {
    const store = createMemoryPresetStore({
      seed: [seed({ isDefault: true }), seed({ id: "p2", name: "둘째", state: {} })],
    });
    render(<Harness store={store} />);
    await waitFor(() => expect(screen.getByText("둘째")).toBeTruthy());
    expect(screen.getByTestId("default").textContent).toBe("ACME만");
    const menu = openMenu("둘째");
    await act(async () => { fireEvent.click(within(menu).getByText("기본 프리셋으로 지정")); });
    await waitFor(() => expect(screen.getByTestId("default").textContent).toBe("둘째"));
    expect(store.dump().map((p) => [p.id, p.isDefault ?? false])).toEqual([["p1", false], ["p2", true]]);
    // 해제
    const menu2 = openMenu("둘째");
    await act(async () => { fireEvent.click(within(menu2).getByText("기본 지정 해제")); });
    await waitFor(() => expect(screen.getByTestId("default").textContent).toBe("-"));
  });

  it("삭제는 확인 다이얼로그를 거쳐 목록과 활성을 지운다 · 이름 변경·덮어쓰기도 메뉴에서", async () => {
    const store = createMemoryPresetStore({ seed: [seed()] });
    render(<Harness store={store} />);
    await waitFor(() => expect(screen.getByText("ACME만")).toBeTruthy());
    act(() => { fireEvent.click(screen.getByText("ACME만")); });
    expect(screen.getByTestId("active").textContent).toBe("p1");

    // 이름 변경
    let menu = openMenu("ACME만");
    act(() => { fireEvent.click(within(menu).getByText("이름 변경")); });
    let dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("이름"), { target: { value: "새 이름" } });
    await act(async () => { fireEvent.click(within(dialog).getByRole("button", { name: "확인" })); });
    await waitFor(() => expect(screen.getByText("새 이름")).toBeTruthy());

    // 덮어쓰기 — 현재 표 상태(전역검색 비움)로
    act(() => { fireEvent.click(screen.getByText("조건 넣기")); });
    menu = openMenu("새 이름");
    await act(async () => { fireEvent.click(within(menu).getByText("현재 상태를 덮어쓰기")); });
    await waitFor(() => expect(store.dump()[0]!.state.globalFilter).toBe("ACME"));
    expect(store.dump()[0]!.state.columnVisibility).toBeDefined();

    // 삭제
    menu = openMenu("새 이름");
    act(() => { fireEvent.click(within(menu).getByText("삭제")); });
    dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText('"새 이름" 프리셋을 삭제할까요?')).toBeTruthy();
    await act(async () => { fireEvent.click(within(dialog).getByRole("button", { name: "삭제" })); });
    await waitFor(() => expect(screen.queryByText("새 이름")).toBeNull());
    expect(screen.getByTestId("active").textContent).toBe("-");
    expect(store.dump()).toEqual([]);
    expect(screen.getByText("저장된 프리셋 없음")).toBeTruthy();
  });
});

describe("SearchField — applyOnChange debounce", () => {
  function Harness({ debounceMs }: { debounceMs: number }) {
    const { search, data } = useScreen();
    return (
      <>
        <SearchField search={search} applyOnChange debounceMs={debounceMs} />
        <span data-testid="applied">{search.params.globalFilter}</span>
        <span data-testid="total">{data.total}</span>
      </>
    );
  }

  it("타이핑 뒤 지연이 지나면 적용되고, 대기 중에는 스피너가 보인다 · Enter 는 즉시", async () => {
    render(<Harness debounceMs={50} />);
    const input = screen.getByRole("searchbox", { name: "전역검색" });
    fireEvent.change(input, { target: { value: "AC" } });
    fireEvent.change(input, { target: { value: "ACME" } });
    expect(screen.getByLabelText("조회 대기 중")).toBeTruthy();
    expect(screen.getByTestId("applied").textContent).toBe("");
    await waitFor(() => expect(screen.getByTestId("applied").textContent).toBe("ACME"));
    expect(screen.getByTestId("total").textContent).toBe("1");
    expect(screen.queryByLabelText("조회 대기 중")).toBeNull();

    fireEvent.change(input, { target: { value: "무진" } });
    act(() => { fireEvent.keyDown(input, { key: "Enter" }); });
    expect(screen.getByTestId("applied").textContent).toBe("무진");
    expect(screen.queryByLabelText("조회 대기 중")).toBeNull();
  });
});
