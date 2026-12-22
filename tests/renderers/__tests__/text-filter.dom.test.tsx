// 텍스트 필터 — 또는·그리고·제외는 입력칸 끝 버튼의 메뉴로. 칩 줄이 없어 필드가 한 줄이다.
import { describe, expect, it } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { type TableColumnDefs } from "@koko-table/core";
import { buildColumns } from "../../../packages/core/src/columns/ColumnBuilder";
import { createColumnHelper } from "../../../packages/core/src/columns/helper";
import { useTableSearch } from "kokotable/engine";
import { FilterArea } from "#kit";

interface Row { idx: number; customer: string }
const h = createColumnHelper<Row>();
const columns: TableColumnDefs<Row> = buildColumns<Row>([h.text({ key: "customer", header: "거래처" })]);

function Harness() {
  const search = useTableSearch<Row>({ columns });
  return (
    <>
      <FilterArea source={search} direction="grid" />
      <span data-testid="draft">{JSON.stringify(search.draft.columnFilters)}</span>
    </>
  );
}

const endButton = () => screen.getByRole("button", { name: "거래처 결합 추가" });

describe("텍스트 필터 — 끝 버튼으로 결합", () => {
  it("칩 줄이 없고 입력칸 끝 버튼이 있다", () => {
    render(<Harness />);
    expect(endButton()).toBeTruthy();
    expect(screen.queryByText("∨ 또는")).toBeNull();
    expect(screen.queryByText("∧ 그리고")).toBeNull();
    expect(screen.queryByText("¬ 제외")).toBeNull();
  });

  it("끝 버튼 메뉴에서 '또는' 을 고르면 글리프가 붙고, 다음 낱말을 쳐야 값이 반영된다", () => {
    render(<Harness />);
    const box = screen.getByPlaceholderText("검색어") as HTMLInputElement;
    act(() => { fireEvent.change(box, { target: { value: "샤워" } }); });
    act(() => { fireEvent.blur(box); });
    act(() => { fireEvent.keyDown(endButton(), { key: "Enter" }); });
    const menu = screen.getByRole("menu");
    expect(within(menu).getByText("∨ 또는")).toBeTruthy();
    expect(within(menu).getByText("∧ 그리고")).toBeTruthy();
    expect(within(menu).getByText("¬ 제외")).toBeTruthy();
    act(() => { fireEvent.click(within(menu).getByText("∨ 또는")); });
    expect(box.value).toBe("샤워 ∨ ");
    // 덜 친 식(끝에 ∨)은 넘기지 않는다 — 서버가 400 을 낸다. 치는 것과 같은 규칙
    expect(screen.getByTestId("draft").textContent).not.toContain("∨");
    // 고르면 메뉴는 닫힌다
    expect(screen.queryByRole("menu")).toBeNull();
    act(() => { fireEvent.change(box, { target: { value: "샤워 ∨ 비누" } }); });
    expect(screen.getByTestId("draft").textContent).toContain("∨");
  });

  it("덜 친 식은 Enter 로도 넘기지 않고, 칸을 벗어나면 앞의 조건으로 되돌린다", () => {
    render(<Harness />);
    const box = screen.getByPlaceholderText("검색어") as HTMLInputElement;
    fireEvent.change(box, { target: { value: "샤워" } });
    fireEvent.change(box, { target: { value: "샤워 ∨ " } });
    fireEvent.keyDown(box, { key: "Enter" });
    expect(box.value).toBe("샤워 ∨ ");
    expect(screen.getByTestId("draft").textContent).not.toContain("∨");
    fireEvent.blur(box);
    expect(box.value).toBe("샤워");
    expect(screen.getByTestId("draft").textContent).toContain("샤워");
  });

  it("결합을 고르면 초점이 입력칸으로 가 바로 다음 낱말을 친다", async () => {
    render(<Harness />);
    const box = screen.getByPlaceholderText("검색어") as HTMLInputElement;
    fireEvent.change(box, { target: { value: "샤워" } });
    act(() => { fireEvent.keyDown(endButton(), { key: "Enter" }); });
    fireEvent.click(within(screen.getByRole("menu")).getByText("∨ 또는"));
    await waitFor(() => expect(document.activeElement).toBe(box));
  });

  it("'제외' 는 글리프를 바로 뒤에 붙인다", () => {
    render(<Harness />);
    const box = screen.getByPlaceholderText("검색어") as HTMLInputElement;
    act(() => { fireEvent.change(box, { target: { value: "샤워 ∨ " } }); });
    act(() => { fireEvent.keyDown(endButton(), { key: "Enter" }); });
    act(() => { fireEvent.click(within(screen.getByRole("menu")).getByText("¬ 제외")); });
    expect(box.value).toBe("샤워 ∨ ¬");
  });

  it("타이핑 단축(`||`) 은 그대로 글리프가 된다", () => {
    render(<Harness />);
    const box = screen.getByPlaceholderText("검색어") as HTMLInputElement;
    act(() => { fireEvent.change(box, { target: { value: "샤워||" } }); });
    expect(box.value).toBe("샤워 ∨ ");
  });
});

describe("텍스트 · 숫자 필터 — 치는 동안 값을 넘긴다(조회 시점은 코어의 debounce)", () => {
  it("칸을 벗어나지 않아도 친 값이 draft 에 실린다", () => {
    render(<Harness />);
    const box = screen.getByPlaceholderText("검색어") as HTMLInputElement;
    act(() => { fireEvent.change(box, { target: { value: "도담" } }); });
    expect(screen.getByTestId("draft").textContent).toBe(JSON.stringify([{ id: "customer", value: "도담" }]));
    act(() => { fireEvent.change(box, { target: { value: "" } }); });
    expect(screen.getByTestId("draft").textContent).toBe("[]");
  });

  it("덜 친 논리식(끝에 ∨ 만)은 넘기지 않고 앞의 값을 둔다", () => {
    render(<Harness />);
    const box = screen.getByPlaceholderText("검색어") as HTMLInputElement;
    act(() => { fireEvent.change(box, { target: { value: "샤워" } }); });
    act(() => { fireEvent.change(box, { target: { value: "샤워||" } }); });
    expect(box.value).toBe("샤워 ∨ ");
    expect(screen.getByTestId("draft").textContent).toBe(JSON.stringify([{ id: "customer", value: "샤워" }]));
  });

  it("숫자 범위 칸은 '1.' · '-' 를 치는 중에도 글자를 지우지 않고, 수가 되면 넘긴다", () => {
    interface NRow { idx: number; amount: number }
    const nh = createColumnHelper<NRow>();
    const ncols: TableColumnDefs<NRow> = buildColumns<NRow>([nh.number({ key: "amount", header: "금액" })]);
    function NumberHarness() {
      const search = useTableSearch<NRow>({ columns: ncols });
      return (
        <>
          <FilterArea source={search} direction="grid" />
          <span data-testid="draft">{JSON.stringify(search.draft.columnFilters)}</span>
        </>
      );
    }
    render(<NumberHarness />);
    // 숫자 열의 기본 연산자는 범위 — 최소 · 최대 두 칸
    const low = screen.getByPlaceholderText("최소") as HTMLInputElement;
    act(() => { fireEvent.change(low, { target: { value: "-" } }); });
    expect(low.value).toBe("-");
    act(() => { fireEvent.change(low, { target: { value: "1." } }); });
    expect(low.value).toBe("1.");
    expect(screen.getByTestId("draft").textContent).toContain('"value":[1,null]');
    act(() => { fireEvent.change(low, { target: { value: "1.5" } }); });
    expect(screen.getByTestId("draft").textContent).toContain('"value":[1.5,null]');
  });
});
