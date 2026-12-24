import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useMemo, useState } from "react";
import { type TableColumnDefs } from "@koko-table/core";
import { buildColumns } from "../../../packages/core/src/columns/ColumnBuilder";
import { createColumnHelper } from "../../../packages/core/src/columns/helper";
import { useTableSearch, useUrlSync, type SearchState, type TableSearch } from "kokotable/engine";
import { FilterModalButton, AppliedFiltersButton, ShareMenu } from "#kit";
import { FilterModal } from "../../../packages/renderers/core/src/view/addons/FilterModal";
import { FilterStatusContent } from "../../../packages/renderers/core/src/view/addons/FilterStatusModal";
import { countActiveConditions, createSearchStore, formatConditionValue, summarizeSearch, useSearchStore, useSearchStoreBridge } from "kokotable/renderers/core";
import { makeColumns, rows, useScreen, type Row } from "./fixture";

// ─────────────────────────────────────────────────────────────
// gap 18 — 검색 상태 요약 · FilterStatusModal
// ─────────────────────────────────────────────────────────────

describe("summarizeSearch / formatConditionValue", () => {
  const columns = makeColumns();
  const base = (partial: Partial<SearchState>): SearchState => ({
    columnFilters: [], columnFilterFns: {}, globalFilter: "", sorting: [],
    pagination: { pageIndex: 0, pageSize: 10 }, ...partial,
  });

  it("컬럼 헤더 · 연산자 라벨 · 선택지 라벨 · 범위 · 값 없는 연산자를 사람이 읽는 표로", () => {
    const params = base({
      columnFilters: [
        { id: "customer", value: "도담" },
        { id: "channel", value: ["쿠팡", "네이버"] },
        { id: "amount", value: [1000, null] },
        { id: "memo", value: true },
        { id: "ref_idx", value: "" },
      ],
      columnFilterFns: { customer: "fuzzy", channel: "inArray", amount: "betweenInclusive", memo: "empty" },
      globalFilter: "ACME",
      sorting: [{ id: "amount", desc: true }],
      grouping: ["channel"],
      pagination: { pageIndex: 2, pageSize: 25 },
    });
    const summary = summarizeSearch({ columns, params });
    const byId = Object.fromEntries(summary.conditions.map((c) => [c.id, c]));

    expect(summary.conditions.map((c) => c.id)).toEqual(["customer", "channel", "amount", "memo"]);
    expect(byId.customer).toMatchObject({ header: "거래처", operatorLabel: "포함(공백무시)", value: "도담", status: "applied" });
    expect(byId.channel).toMatchObject({ header: "채널", operatorLabel: "포함", value: "쿠팡, 네이버" });
    expect(byId.amount).toMatchObject({ header: "금액", operatorLabel: "범위", value: "1000 ~ …" });
    expect(byId.memo).toMatchObject({ header: "메모", operatorLabel: "비어 있음", value: "-" });
    expect(summary.globalFilter).toEqual({ value: "ACME", draftValue: "ACME", pending: false });
    expect(summary.sorting[0]!.label).toBe("금액 내림차순");
    expect(summary.grouping).toEqual(["채널"]);
    expect(summary.pagination).toEqual({ pageIndex: 2, pageSize: 25 });
    expect(summary.appliedCount).toBe(5);
    expect(summary.pendingCount).toBe(0);
  });

  it("목록의 between 은 양끝을 포함하므로 숫자의 between 과 다른 말로 적는다", () => {
    const summary = summarizeSearch({
      columns,
      params: base({
        columnFilters: [{ id: "channel", value: ["네이버", "쿠팡"] }, { id: "amount", value: [1, 2] }],
        columnFilterFns: { channel: "between", amount: "between" },
      }),
    });
    expect(Object.fromEntries(summary.conditions.map((c) => [c.id, c.operatorLabel]))).toEqual({ channel: "범위", amount: "범위(초과·미만)" });
  });

  it("draft 와 다른 항목은 changed/added/removed 로 표시하고 편집값을 함께 준다", () => {
    const params = base({
      columnFilters: [{ id: "customer", value: "도담" }, { id: "amount", value: [1, 2] }],
      columnFilterFns: { customer: "fuzzy", amount: "betweenInclusive" },
    });
    const draft = base({
      columnFilters: [{ id: "customer", value: "ACME" }, { id: "channel", value: ["쿠팡"] }],
      columnFilterFns: { customer: "equals", amount: "betweenInclusive", channel: "inArray" },
      globalFilter: "x",
    });
    const summary = summarizeSearch({ columns, params, draft });
    const byId = Object.fromEntries(summary.conditions.map((c) => [c.id, c]));
    expect(byId.customer).toMatchObject({
      status: "changed", value: "도담", draftValue: "ACME", operatorLabel: "포함(공백무시)", draftOperatorLabel: "같음",
    });
    expect(byId.amount).toMatchObject({ status: "removed", value: "1 ~ 2", draftValue: "(없음)" });
    expect(byId.channel).toMatchObject({ status: "added", value: "(없음)", draftValue: "쿠팡" });
    expect(summary.globalFilter.pending).toBe(true);
    expect(summary.pendingCount).toBe(4);
    expect(summary.appliedCount).toBe(2);
  });

  it("관계·선형 값은 요약 문구, 긴 배열은 '외 N개', 날짜는 YYYY-MM-DD", () => {
    const relation = { groups: [{ conditions: [{ column: "name", operator: "equals", value: "볼트" }] }, { conditions: [{ column: "name", operator: "equals", value: "너트" }] }] };
    expect(formatConditionValue(relation, { column: { variant: "relation", relationColumns: [{ key: "name", label: "품목명" }] } })).toBe("품목명: 볼트, 너트");
    const mixed = { groups: [{ conditions: [{ column: "name", operator: "contains", value: "볼" }, { column: "quantity", operator: "greaterThan", value: 2 }] }] };
    expect(formatConditionValue(mixed, { column: { variant: "relation" } })).toBe("1개 그룹 · 조건 2개");
    const linear = { relation: "items", mode: "contains", match_all: true, terms: [{ target_idx: 1, target_name: "볼트", quantity: 2, quantity_op: "gte" }, { target_idx: 2 }] };
    expect(formatConditionValue(linear, { column: { variant: "linear" } })).toBe("볼트 ≥2, #2 (모두 충족)");
    expect(formatConditionValue("2025-03-01T15:00:00.000Z")).toBe("2025-03-01");
    expect(formatConditionValue(["a", "b", "c", "d", "e", "f", "g"])).toBe("a, b, c, d, e 외 2개");
    expect(formatConditionValue(new Date(2025, 4, 6))).toBe("2025-05-06");
    expect(formatConditionValue(undefined)).toBe("(없음)");
    expect(formatConditionValue("x", { operator: "hasChild" })).toBe("-");
    expect(formatConditionValue(["2025-01-01", "2025-02-01"], { operator: "between" })).toBe("2025-01-01 ~ 2025-02-01");
    expect(countActiveConditions(base({ columnFilters: [{ id: "a", value: "" }, { id: "b", value: [null, ""] }], globalFilter: "q" }))).toBe(1);
  });
});

describe("FilterStatusModal / AppliedFiltersButton", () => {
  function Harness() {
    const { search } = useScreen();
    return (
      <>
        <AppliedFiltersButton search={search} onApply={search.apply} />
        <button onClick={() => search.patchParams({ columnFilters: [{ id: "channel", value: ["쿠팡"] }], globalFilter: "ACME" })}>적용</button>
        <button onClick={() => search.setFilter("customer", "도담")}>편집</button>
        <span data-testid="applied">{search.params.columnFilters.map((f) => f.id).join(",")}</span>
      </>
    );
  }

  it("배지가 적용 조건 수를 보이고, 모달 표에 헤더·연산자·값이 그려진다", () => {
    render(<Harness />);
    act(() => { fireEvent.click(screen.getByText("적용")); });
    const button = screen.getByRole("button", { name: "적용 조건 보기" });
    expect(within(button).getByText("2")).toBeTruthy();
    act(() => { fireEvent.click(button); });
    const dialog = screen.getByRole("dialog");
    const table = within(dialog).getByRole("table", { name: "적용 조건" });
    const row = within(table).getAllByRole("row")[1]!;
    expect(within(row).getByText("채널")).toBeTruthy();
    expect(within(row).getByText("포함")).toBeTruthy();
    expect(within(row).getByText("쿠팡")).toBeTruthy();
    expect(within(dialog).getByText("ACME")).toBeTruthy();
    expect(within(dialog).queryByText("미적용 변경 있음")).toBeNull();
    expect(within(dialog).getByText(/페이지: 1 \/ 10개씩/)).toBeTruthy();
  });

  it("draft 가 다르면 미적용 칩과 '편집 중인 조건 적용' 버튼이 생기고, 누르면 적용된다", () => {
    render(<Harness />);
    act(() => { fireEvent.click(screen.getByText("편집")); });
    act(() => { fireEvent.click(screen.getByRole("button", { name: "적용 조건 보기" })); });
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("미적용 변경 있음")).toBeTruthy();
    const row = within(dialog).getByText("거래처").closest("tr")!;
    expect(row.getAttribute("data-status")).toBe("added");
    expect(within(row).getByText("미적용(추가)")).toBeTruthy();
    expect(within(row).getByText("도담")).toBeTruthy();
    act(() => { fireEvent.click(within(dialog).getByText("편집 중인 조건 적용")); });
    expect(screen.getByTestId("applied").textContent).toBe("customer");
  });

  it("FilterStatusContent 단독 — compareDraft=false 면 상태 열이 없다", () => {
    function Content() {
      const { search } = useScreen();
      return <FilterStatusContent search={search} compareDraft={false} showImmediate={false} />;
    }
    render(<Content />);
    expect(screen.getByText("적용된 컬럼 조건 없음")).toBeTruthy();
    expect(screen.queryByText("즉시 적용 항목")).toBeNull();
  });
});

// ─────────────────────────────────────────────────────────────
// gap 19 — ShareMenu
// ─────────────────────────────────────────────────────────────

describe("ShareDropdown", () => {
  it("URL 복사 성공 → 스낵바, extraActions 는 shareUrl 을 받는다", async () => {
    const copy = vi.fn(async () => true);
    const notify = vi.fn();
    render(
      <ShareMenu
        urlSync={{ shareUrl: "https://example.test/list?tp=abc", copyShareUrl: copy }}
        extraActions={[{ key: "notify", label: "알림으로 공유", onClick: notify }]}
      />,
    );
    act(() => { fireEvent.keyDown(screen.getByRole("button", { name: "공유" }), { key: "Enter" }); });
    await act(async () => { fireEvent.click(screen.getByText("URL 복사")); });
    expect(copy).toHaveBeenCalledTimes(1);
    expect(screen.getByText("URL 을 복사했습니다")).toBeTruthy();

    act(() => { fireEvent.keyDown(screen.getByRole("button", { name: "공유" }), { key: "Enter" }); });
    await act(async () => { fireEvent.click(screen.getByText("알림으로 공유")); });
    expect(notify).toHaveBeenCalledWith("https://example.test/list?tp=abc");
  });

  it("클립보드 실패 → URL 을 보여 주는 다이얼로그 폴백", async () => {
    const onCopy = vi.fn();
    render(
      <ShareMenu
        urlSync={{ shareUrl: "https://example.test/list?tp=zzz", copyShareUrl: async () => false }}
        onCopy={onCopy}
      />,
    );
    act(() => { fireEvent.keyDown(screen.getByRole("button", { name: "공유" }), { key: "Enter" }); });
    await act(async () => { fireEvent.click(screen.getByText("URL 복사")); });
    expect(onCopy).toHaveBeenCalledWith(false, "https://example.test/list?tp=zzz");
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("URL 복사 실패")).toBeTruthy();
    expect((within(dialog).getByLabelText("공유 URL") as HTMLTextAreaElement).value).toBe("https://example.test/list?tp=zzz");
    expect(screen.queryByText("URL 을 복사했습니다")).toBeNull();
  });

  it("useUrlSync 결과를 그대로 받는다", () => {
    function Harness() {
      const { search } = useScreen();
      const urlSync = useUrlSync(search);
      return <ShareMenu urlSync={urlSync} variant="button" tooltip="링크 공유" />;
    }
    render(<Harness />);
    expect(screen.getByRole("button", { name: "링크 공유" })).toBeTruthy();
  });
});

// ─────────────────────────────────────────────────────────────
// gap 56 — 검색 상태 스토어
// ─────────────────────────────────────────────────────────────

describe("createSearchStore / useSearchStoreBridge / useSearchStore", () => {
  function TableSide({ store, columns }: { store: ReturnType<typeof createSearchStore>; columns: TableColumnDefs<Row> }) {
    const search = useTableSearch<Row>({ columns, initial: { pagination: { pageIndex: 0, pageSize: 10 } } });
    useSearchStoreBridge(store, search);
    return (
      <>
        <button onClick={() => search.setFilter("customer", "도담")}>편집</button>
        <span data-testid="params">{JSON.stringify(search.params.columnFilters)}</span>
        <span data-testid="draft">{JSON.stringify(search.draft.columnFilters)}</span>
      </>
    );
  }
  function Outside({ store }: { store: ReturnType<typeof createSearchStore> }) {
    const count = useSearchStore(store, (s) => countActiveConditions(s.params));
    const dirty = useSearchStore(store, (s) => s.isDirty);
    const bound = useSearchStore(store, (s) => s.bound);
    return <span data-testid="outside">{`${count}/${dirty}/${bound}`}</span>;
  }

  it("브리지가 params/draft/isDirty 를 밀어넣고, 표 밖 구독자가 본다 · 원격 조작이 search 로 간다", () => {
    const store = createSearchStore();
    const columns = makeColumns();
    render(<><TableSide store={store} columns={columns} /><Outside store={store} /></>);
    expect(screen.getByTestId("outside").textContent).toBe("0/false/true");

    act(() => { fireEvent.click(screen.getByText("편집")); });
    expect(screen.getByTestId("outside").textContent).toBe("0/true/true");

    act(() => { store.apply(); });
    expect(screen.getByTestId("outside").textContent).toBe("1/false/true");
    expect(screen.getByTestId("params").textContent).toContain("도담");

    act(() => { store.patchParams({ columnFilters: [{ id: "channel", value: ["쿠팡"] }], globalFilter: "q" }); });
    expect(screen.getByTestId("outside").textContent).toBe("2/false/true");
    expect(store.getState().params.globalFilter).toBe("q");

    act(() => { store.patchDraft({ globalFilter: "zz" }); });
    expect(store.getState().draft.globalFilter).toBe("zz");
    expect(store.getState().isDirty).toBe(true);

    act(() => { store.reset(); });
    expect(screen.getByTestId("outside").textContent).toBe("0/false/true");
  });

  it("브리지가 붙기 전 조작은 무시(콜백 통보)되고, 언마운트하면 bound 가 false 가 된다", () => {
    const unbound = vi.fn();
    const store = createSearchStore({ onUnboundAction: unbound });
    store.patchParams({ globalFilter: "x" });
    expect(unbound).toHaveBeenCalledWith("patchParams");
    expect(store.getSnapshot().bound).toBe(false);

    const columns = makeColumns();
    const view = render(<><TableSide store={store} columns={columns} /><Outside store={store} /></>);
    expect(screen.getByTestId("outside").textContent).toBe("0/false/true");
    view.unmount();
    expect(store.getSnapshot().bound).toBe(false);
    // 스냅샷은 마지막 값으로 남는다
    expect(store.getSnapshot().params.pagination.pageSize).toBe(10);
  });

  it("selector 결과가 같으면 리렌더하지 않는다 (equalityFn)", () => {
    const store = createSearchStore();
    const renders = vi.fn();
    function Ids() {
      renders();
      const ids = useSearchStore(
        store,
        (s) => s.params.columnFilters.map((f) => f.id),
        (a, b) => a.join() === b.join(),
      );
      return <span data-testid="ids">{ids.join(",")}</span>;
    }
    const columns = makeColumns();
    render(<><TableSide store={store} columns={columns} /><Ids /></>);
    const before = renders.mock.calls.length;
    // globalFilter 만 바뀌면 id 목록은 그대로 → 리렌더 없음
    act(() => { store.patchParams({ globalFilter: "abc" }); });
    expect(renders.mock.calls.length).toBe(before);
    act(() => { store.patchParams({ columnFilters: [{ id: "amount", value: [1, 2] }] }); });
    expect(screen.getByTestId("ids").textContent).toBe("amount");
    expect(renders.mock.calls.length).toBeGreaterThan(before);
  });
});

// ─────────────────────────────────────────────────────────────
// gap 57 — FilterModal
// ─────────────────────────────────────────────────────────────

describe("FilterModal / FilterModalButton", () => {
  const helper = createColumnHelper<Row>();
  function simpleColumns(): TableColumnDefs<Row> {
    return buildColumns<Row>([
      helper.text({ key: "customer", header: "거래처" }),
      helper.number({ key: "amount", header: "금액" }),
    ]);
  }

  function Harness({ closeOnReset = false }: { closeOnReset?: boolean }) {
    const columns = useMemo(() => simpleColumns(), []);
    const { search, data } = useScreen({ columns, data: rows });
    return (
      <>
        <FilterModalButton search={search} label="필터" closeOnReset={closeOnReset} />
        <span data-testid="total">{data.total}</span>
        <span data-testid="applied">{search.params.globalFilter}|{JSON.stringify(search.params.columnFilters)}</span>
        <span data-testid="draft">{JSON.stringify(search.draft.columnFilters)}</span>
      </>
    );
  }

  const typeCustomer = (dialog: HTMLElement, value: string) => {
    const input = within(dialog).getAllByPlaceholderText("검색어")[0]!;
    fireEvent.change(input, { target: { value } });
    fireEvent.blur(input);
  };

  it("검색 버튼이 apply 뒤 닫고, 배지가 적용 조건 수를 보인다", async () => {
    render(<Harness />);
    act(() => { fireEvent.click(screen.getByRole("button", { name: "필터 설정" })); });
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("검색 조건")).toBeTruthy();
    act(() => { typeCustomer(dialog, "ACME"); });
    act(() => { fireEvent.click(within(dialog).getByRole("button", { name: "검색" })); });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByTestId("total").textContent).toBe("1");
    expect(screen.getByTestId("applied").textContent).toContain("ACME");
    expect(within(screen.getByRole("button", { name: "필터 설정" })).getByText("1")).toBeTruthy();
  });

  it("취소는 setDraft(params) 로 편집분을 버리고, 초기화는 reset 한다", async () => {
    render(<Harness />);
    act(() => { fireEvent.click(screen.getByRole("button", { name: "필터 설정" })); });
    let dialog = screen.getByRole("dialog");
    act(() => { typeCustomer(dialog, "무진"); });
    expect(screen.getByTestId("draft").textContent).toContain("무진");
    act(() => { fireEvent.click(within(dialog).getByRole("button", { name: "취소" })); });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByTestId("draft").textContent).toBe("[]");
    expect(screen.getByTestId("total").textContent).toBe("3");

    act(() => { fireEvent.click(screen.getByRole("button", { name: "필터 설정" })); });
    dialog = screen.getByRole("dialog");
    act(() => { typeCustomer(dialog, "ACME"); });
    act(() => { fireEvent.click(within(dialog).getByRole("button", { name: "검색" })); });
    expect(screen.getByTestId("total").textContent).toBe("1");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    act(() => { fireEvent.click(screen.getByRole("button", { name: "필터 설정" })); });
    dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("1개 적용 중")).toBeTruthy();
    act(() => { fireEvent.click(within(dialog).getByRole("button", { name: "초기화" })); });
    // 기본은 열린 채 — 비워진 필드를 확인하고 닫는다
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByTestId("total").textContent).toBe("3");
    expect(screen.getByTestId("applied").textContent).toBe("|[]");
  });

  it("FilterModal 을 직접 제어할 수 있다 — 배경 닫기도 취소로 취급", () => {
    function Controlled() {
      const columns = useMemo(() => simpleColumns(), []);
      const { search } = useScreen({ columns });
      const [open, setOpen] = useState(true);
      return (
        <>
          <FilterModal search={search as TableSearch<Row>} open={open} onClose={() => setOpen(false)} title="상세 검색" />
          <span data-testid="draft">{JSON.stringify(search.draft.columnFilters)}</span>
        </>
      );
    }
    render(<Controlled />);
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("상세 검색")).toBeTruthy();
    act(() => { typeCustomer(dialog, "x"); });
    expect(screen.getByTestId("draft").textContent).toContain("x");
    act(() => { fireEvent.keyDown(dialog, { key: "Escape" }); });
    expect(screen.getByTestId("draft").textContent).toBe("[]");
  });
});
