// 선형결합 필터 — 관계 필터와 같은 한 줄(요약 칸 + 편집 버튼), 항목 편집은 팝오버.
// 대상은 searchFn 으로 검색해서 고른다 — 화면에 idx 를 보이지 않고, 값에는 idx 가 실린다.
import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { type TableColumnDefs } from "@koko-table/core";
import { buildColumns } from "../../../packages/core/src/columns/ColumnBuilder";
import { createColumnHelper } from "../../../packages/core/src/columns/helper";
import { useTableSearch, type LinearEditorMeta } from "kokotable/engine";
import { FilterArea } from "#kit";
import { KokoProvider } from "#kit";

interface Row { idx: number; customer: string }
const h = createColumnHelper<Row>();

const ITEMS = [
  { idx: 11, name: "철제 책장", code: "BK001" },
  { idx: 12, name: "철제 선반", code: "BK002" },
];

function makeColumns(editor?: LinearEditorMeta): TableColumnDefs<Row> {
  return buildColumns<Row>([
    h.text({ key: "customer", header: "거래처" }),
    h.linear({
      key: "items", header: "구성 아이템",
      config: { relation: "composition.items", target_fk: "item_idx", quantity_field: "quantity" },
      editor,
    }),
  ]);
}

function Harness({ editor }: { editor?: LinearEditorMeta }) {
  const columns = makeColumns(editor);
  const search = useTableSearch<Row>({ columns });
  return (
    // debounce 0 — 검색이 바로 돌게
    <KokoProvider defaults={{ debounceMs: 0 }}>
      <FilterArea source={search} direction="grid" />
      <span data-testid="draft">{JSON.stringify(search.draft.columnFilters)}</span>
    </KokoProvider>
  );
}

const searchFn = (found = ITEMS) => vi.fn(async (keyword: string) =>
  found.filter((item) => !keyword || item.name.includes(keyword) || item.code.includes(keyword)));

const summaryBox = () => screen.getByRole("textbox", { name: "구성 아이템 조건 편집" }) as HTMLInputElement;
const openEditor = () => act(() => { fireEvent.click(screen.getByRole("button", { name: "구성 아이템 조건 편집" })); });
const addTerm = () => act(() => { fireEvent.click(screen.getByText("항목 추가")); });
const draft = () => screen.getByTestId("draft").textContent ?? "";

describe("선형결합 필터 — 한 줄 + 팝오버", () => {
  it("그리드 칸은 요약 입력칸 한 줄이고, 항목 편집기는 팝오버에서 열린다", () => {
    render(<Harness editor={{ label: "구성 아이템", searchFn: searchFn() }} />);
    const box = summaryBox();
    expect(box.readOnly).toBe(true);
    expect(box.getAttribute("placeholder")).toBe("조건 없음");
    expect(screen.queryByText("항목 추가")).toBeNull();
    openEditor();
    expect(screen.getByTestId("linear-filter-editor")).toBeTruthy();
    expect(screen.getByText("항목 추가")).toBeTruthy();
    // "모든 항목 충족" 은 캡션·스위치가 아니라 팝오버 안에 있다
    expect(within(screen.getByTestId("linear-filter-editor").closest("[data-slot=popover-content]")!)
      .getByRole("checkbox", { name: "모든 항목 충족" })).toBeTruthy();
  });

  it("항목 추가로 막 만든 빈 줄(대상 없음)은 값에 실리지 않고, 편집기에는 남는다", () => {
    render(<Harness editor={{ label: "구성 아이템", searchFn: searchFn() }} />);
    openEditor();
    addTerm();
    // 실리면 대상 0 을 만족하는 행이 없어 표가 통째로 빈다
    expect(draft()).toBe("[]");
    expect(screen.getByRole("button", { name: "구성 아이템" })).toBeTruthy();
  });

  it("searchFn 으로 찾아 고르면 값에는 idx 가 실리고, 요약은 [코드] 이름 ≥ 수량 이다", async () => {
    const find = searchFn();
    render(<Harness editor={{ label: "구성 아이템", searchFn: find }} />);
    openEditor();
    addTerm();

    const target = screen.getByRole("button", { name: "구성 아이템" });
    fireEvent.click(target);
    fireEvent.change(screen.getByPlaceholderText("구성 아이템"), { target: { value: "철제" } });
    await waitFor(() => expect(find).toHaveBeenCalledWith("철제"));
    await waitFor(() => expect(within(screen.getByRole("listbox")).getAllByRole("option")).toHaveLength(2));
    const listed = within(screen.getByRole("listbox")).getAllByRole("option").map((o) => o.textContent);
    expect(listed).toEqual(["[BK001] 철제 책장", "[BK002] 철제 선반"]);

    act(() => { fireEvent.click(within(screen.getByRole("listbox")).getByText("[BK001] 철제 책장")); });
    expect(draft()).toContain('"target_idx":11');
    expect(draft()).toContain("composition.items");

    act(() => { fireEvent.change(screen.getByRole("textbox", { name: "수량" }), { target: { value: "2" } }); });
    act(() => { fireEvent.click(screen.getByText("완료")); });
    expect(summaryBox().value).toBe("[BK001] 철제 책장 ≥ 2");
  });

  it("항목이 둘이면 '외 N개' 로 줄이고, x 로 지운다", async () => {
    const find = searchFn();
    render(<Harness editor={{ searchFn: find }} />);
    openEditor();
    const pick = async (index: number, item: typeof ITEMS[number]) => {
      addTerm();
      const targets = within(screen.getByTestId("linear-filter-editor")).getAllByRole("button", { name: "대상" });
      expect(targets).toHaveLength(index + 1);
      fireEvent.click(targets[index]!);
      fireEvent.change(screen.getByPlaceholderText("대상"), { target: { value: item.name } });
      await waitFor(() => expect(find).toHaveBeenLastCalledWith(item.name));
      const options = within(screen.getByRole("listbox"));
      fireEvent.click(await options.findByRole("option", { name: new RegExp(item.name) }));
      expect(screen.queryByRole("listbox")).toBeNull();
      expect(draft()).toContain(`"target_idx":${item.idx}`);
      // 목록이 닫힌 뒤 초점이 단추로 돌아온 다음에 다음 항목을 연다.
      await waitFor(() => expect(document.activeElement).toBe(targets[index]));
    };
    await pick(0, ITEMS[0]!);
    await pick(1, ITEMS[1]!);
    act(() => { fireEvent.click(screen.getByText("완료")); });
    expect(summaryBox().value).toBe("[BK001] 철제 책장 외 1개");

    act(() => { fireEvent.click(screen.getByRole("button", { name: "구성 아이템 조건 지우기" })); });
    expect(draft()).toBe("[]");
  });

  it("enableQuantity=false 면 비교·수량 칸이 없다", () => {
    render(<Harness editor={{ searchFn: searchFn(), enableQuantity: false }} />);
    openEditor();
    addTerm();
    expect(screen.getByRole("button", { name: "대상" })).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: "수량" })).toBeNull();
    expect(screen.queryByRole("combobox", { name: "수량 비교" })).toBeNull();
  });

  it("searchFn 이 없으면 options 목록으로 고르고, 둘 다 없을 때만 idx 칸이 나온다", async () => {
    const { unmount } = render(<Harness editor={{ options: ITEMS }} />);
    openEditor();
    addTerm();
    act(() => { fireEvent.click(screen.getByRole("button", { name: "대상" })); });
    await waitFor(() => expect(screen.getByRole("listbox")).toBeTruthy());
    expect(within(screen.getByRole("listbox")).getAllByRole("option")).toHaveLength(2);
    act(() => { fireEvent.click(within(screen.getByRole("listbox")).getByText("[BK002] 철제 선반")); });
    expect(draft()).toContain('"target_idx":12');
    unmount();

    // 재료가 없으면 마지막 수단으로 예전 숫자 칸
    render(<Harness />);
    openEditor();
    addTerm();
    expect(screen.getByRole("textbox", { name: "대상" }).getAttribute("placeholder")).toBe("대상 idx");
  });

  it("새 필드는 빈 항목을 미리 만들지 않는다", () => {
    render(<Harness editor={{ searchFn: searchFn() }} />);
    expect(draft()).toBe("[]");
    openEditor();
    expect(screen.queryByRole("button", { name: "대상" })).toBeNull();
  });
});
