import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useMemo, type ReactNode } from "react";
import { defineTable, type TableDefinition } from "../../../packages/core/src/definition/types";
import { useTableFromDefinition } from "../../../packages/core/src/definition/useDefinition";
import { type TableBundle } from "kokotable/engine";
import { KokoTableScreen } from "../../../packages/renderers/core/src/view/KokoTable";
import { ROW_SELECT_COLUMN_ID, ROW_NUMBER_COLUMN_ID, ROW_ACTIONS_COLUMN_ID, ROW_EXPAND_COLUMN_ID } from "kokotable/renderers/core";
import { buildColumns } from "../../../packages/core/src/columns/ColumnBuilder";
import { helper, makeColumns, rows, type Row } from "./fixture";

const columns = makeColumns();

function Screen({
  definition, ...props
}: { definition: TableDefinition<Row> } & Omit<Parameters<typeof KokoTableScreen<Row>>[0], "bundle">) {
  const bundle = useTableFromDefinition(definition);
  return <KokoTableScreen bundle={bundle} {...props} />;
}

/** 번들을 밖으로 꺼내 보는 하니스 */
function Capture({ definition, onBundle, ...props }: {
  definition: TableDefinition<Row>; onBundle: (bundle: TableBundle<Row>) => void;
} & Omit<Parameters<typeof KokoTableScreen<Row>>[0], "bundle">) {
  const bundle = useTableFromDefinition(definition);
  onBundle(bundle);
  return <KokoTableScreen bundle={bundle} {...props} />;
}

describe("TableScreen — 정의 한 장으로 화면", () => {
  it("row 대로 표시 전용 열(번호·선택·액션)이 3층에 등록되고 그려진다", () => {
    const onAction = vi.fn();
    const definition = defineTable<Row>({
      key: "feat", columns, data: rows,
      row: {
        id: (row) => String(row.idx),
        numbers: true,
        select: true,
        actions: { header: "액션", render: (row) => <button onClick={() => onAction(row.idx)}>수정</button> },
      },
    });
    let bundle: TableBundle<Row> | undefined;
    render(<Capture definition={definition} onBundle={(b) => { bundle = b; }} title="판매" />);

    const ids = bundle!.tanstack.getAllLeafColumns().map((c) => c.id);
    expect(ids.slice(0, 2)).toEqual([ROW_SELECT_COLUMN_ID, ROW_NUMBER_COLUMN_ID]);
    expect(ids[ids.length - 1]).toBe(ROW_ACTIONS_COLUMN_ID);
    // 검색 상태의 컬럼에는 표시 전용 열이 섞이지 않는다
    expect(bundle!.search.columns).toBe(columns);
    expect(bundle!.search.getFilterFields().map((f) => f.id)).not.toContain(ROW_SELECT_COLUMN_ID);

    expect(screen.getByText("판매")).toBeTruthy();
    expect(screen.getAllByRole("checkbox", { name: "행 선택" })).toHaveLength(rows.length);
    expect(screen.getByRole("checkbox", { name: "전체 선택" })).toBeTruthy();
    expect(screen.getByText("#")).toBeTruthy();
    expect(screen.getByText("액션")).toBeTruthy();
    const buttons = screen.getAllByRole("button", { name: "수정" });
    expect(buttons).toHaveLength(rows.length);
    fireEvent.click(buttons[1]!);
    expect(onAction).toHaveBeenCalledWith(2);
    // 기본 구역: 필터·검색 버튼·페이지네이션
    expect(screen.getByRole("button", { name: /검색/ })).toBeTruthy();
    expect(screen.getByLabelText("페이지당 행 수")).toBeTruthy();
  });

  it("components 가 구역 하나씩을 바꾼다 — FilterArea · SearchBar · Pagination · EmptyState · TableContent(Default 로 감싸기)", () => {
    const definition = defineTable<Row>({
      key: "regions", columns, data: rows,
      initial: { columnFilters: [{ id: "customer", value: "없는거래처" }] },
    });
    const { rerender } = render(
      <Screen
        definition={definition}
        components={{
          FilterArea: (({ source }: { source: TableBundle<Row>["search"] }) => (
            <div data-testid="my-filter">조건 {source.params.columnFilters.length}개</div>
          )) as never,
          SearchBar: (() => null) as never,
          Pagination: (() => null) as never,
          EmptyState: () => <div data-testid="my-empty">결과 없음</div>,
        }}
      />,
    );
    expect(screen.getByTestId("my-filter").textContent).toBe("조건 1개");
    expect(screen.queryByRole("button", { name: /검색/ })).toBeNull();
    expect(screen.queryByLabelText("페이지당 행 수")).toBeNull();
    // 0건 → 바꾼 EmptyState
    expect(screen.getByTestId("my-empty")).toBeTruthy();
    expect(screen.queryByText("표시할 데이터가 없습니다")).toBeNull();

    const plain = defineTable<Row>({ key: "regions-wrap", columns, data: rows });
    rerender(
      <Screen
        definition={plain}
        components={{
          TableContent: (({ Default, ...props }: { Default: (p: object) => ReactNode }) => (
            <section data-testid="wrapped"><Default {...props} /></section>
          )) as never,
        }}
      />,
    );
    // 바꾼 부품이 기본 본문을 감쌌다 — 표는 그대로 그려진다
    expect(within(screen.getByTestId("wrapped")).getByRole("table")).toBeTruthy();
    // 기본 필터 구역이 돌아온다
    expect(screen.getByRole("button", { name: /검색/ })).toBeTruthy();
  });

  it("layout=side 는 사이드 패널(제목 '검색 조건')로, top 은 필터 Paper 로 그린다", () => {
    const definition = defineTable<Row>({ key: "layout", columns, data: rows });
    const { rerender } = render(<Screen definition={definition} layout="side" />);
    expect(screen.getByText("검색 조건")).toBeTruthy();
    // 사이드 패널 안에 필터 구역(검색 버튼)과 표가 함께 있다
    expect(screen.getByRole("button", { name: /검색/ })).toBeTruthy();
    expect(screen.getByRole("table")).toBeTruthy();

    rerender(<Screen definition={definition} layout="top" />);
    expect(screen.queryByText("검색 조건")).toBeNull();
    expect(screen.getByRole("table")).toBeTruthy();

    // 접기 옵션은 layoutProps 로 통과된다
    rerender(<Screen definition={definition} layout="top" layoutProps={{ collapsible: true }} />);
    expect(screen.getByText("검색 조건")).toBeTruthy();
    expect(screen.getByRole("button", { name: "필터 접기" })).toBeTruthy();
  });

  it("row.select: 행을 고르면 선택 액션바가 뜨고 select.actions 가 선택 행을 받는다", () => {
    const onExport = vi.fn();
    const definition = defineTable<Row>({
      key: "sel", columns, data: rows,
      row: {
        id: (row) => String(row.idx),
        select: {
          onRowClick: true, can: (row) => row.channel === "쿠팡",
          actions: (selected) => <button onClick={() => onExport(selected.map((r) => r.idx))}>내보내기</button>,
        },
      },
    });
    render(<Screen definition={definition} />);
    expect(screen.queryByRole("toolbar", { name: "선택 액션" })).toBeNull();

    const boxes = screen.getAllByRole("checkbox", { name: "행 선택" });
    // 네이버(2번) 는 선택 불가
    expect((boxes[1] as HTMLInputElement).disabled).toBe(true);
    act(() => { fireEvent.click(boxes[0]!); });
    const bar = screen.getByRole("toolbar", { name: "선택 액션" });
    expect(within(bar).getByText("1개 선택")).toBeTruthy();

    // 행 클릭 선택 — 3번 행(무진상사) 의 셀을 누른다
    act(() => { fireEvent.click(screen.getByText("무진상사")); });
    expect(within(bar).getByText("2개 선택")).toBeTruthy();
    fireEvent.click(within(bar).getByRole("button", { name: "내보내기" }));
    expect(onExport).toHaveBeenCalledWith([1, 3]);

    fireEvent.click(within(bar).getByRole("button", { name: "해제" }));
    expect(screen.queryByRole("toolbar", { name: "선택 액션" })).toBeNull();
    expect(screen.queryByText("2개 선택")).toBeNull();
  });

  it("row.detail 이 확장 열을 켜고, 토글하면 패널이 그려진다", () => {
    const definition = defineTable<Row>({
      key: "detail", columns, data: rows,
      row: {
        id: (row) => String(row.idx),
        detail: {
          render: (row) => <div data-testid="panel">{row.customer} 상세</div>,
          can: (row) => row.ref_idx !== null,
        },
      },
    });
    let bundle: TableBundle<Row> | undefined;
    render(<Capture definition={definition} onBundle={(b) => { bundle = b; }} />);
    expect(bundle!.tanstack.getAllLeafColumns()[0]!.id).toBe(ROW_EXPAND_COLUMN_ID);
    // ref_idx 가 null 인 ACME 는 토글이 없다
    const toggles = screen.getAllByRole("button", { name: "펼치기" });
    expect(toggles).toHaveLength(2);
    expect(screen.queryByTestId("panel")).toBeNull();

    act(() => { fireEvent.click(toggles[0]!); });
    expect(screen.getByTestId("panel").textContent).toBe("도 담 상사 상세");
    expect(bundle!.tanstack.getRowModel().rows[0]!.getIsExpanded()).toBe(true);

    act(() => { fireEvent.click(screen.getByRole("button", { name: "접기" })); });
    expect(screen.queryByTestId("panel")).toBeNull();
  });
});

describe("TableScreen — 인라인 정의", () => {
  it("정의 객체가 렌더마다 새로 만들어져도 컬럼 등록이 반복되지 않는다", () => {
    const registered: number[] = [];
    function Inline() {
      // 행 작업 그리기를 인라인 함수로 — 참조가 매번 바뀐다
      const definition = useMemo(() => defineTable<Row>({
        key: "inline", columns, data: rows,
        row: { numbers: true, select: true, actions: { render: () => <span>act</span> } },
      }), []);
      const bundle = useTableFromDefinition(definition);
      registered.push(bundle.tableColumns.length);
      return <KokoTableScreen bundle={bundle} />;
    }
    render(<Inline />);
    // 마운트 후 등록 1회 → 컬럼 수는 선언 6 + 번호·선택·액션 3
    expect(registered[registered.length - 1]).toBe(columns.length + 3);
    expect(registered.length).toBeLessThan(6);
  });

  it("컬럼 배열까지 렌더마다 새로 만들어도 무한 렌더에 빠지지 않고, 셀은 최신 클로저를 쓴다", () => {
    // React 사용자가 가장 먼저 쓰는 모양 — useMemo 없이 컴포넌트 안에서 컬럼·정의를 만든다.
    // 예전에는 KokoTableScreen 이 매 렌더 새 목록을 상태에 넣어 "Maximum update depth exceeded" 로 죽었다.
    let renders = 0;
    function Inline({ suffix }: { suffix: string }) {
      renders += 1;
      const inlineColumns = buildColumns<Row>([
        helper.text({ key: "customer", header: "거래처" }).setCell(({ value }) => `${String(value)}${suffix}`),
        helper.number({ key: "amount", header: "금액" }),
      ]);
      const definition = defineTable<Row>({
        key: "inline-columns", columns: inlineColumns, data: rows,
        row: { id: (row) => String(row.idx), numbers: true, select: true },
      });
      const bundle = useTableFromDefinition(definition);
      return <KokoTableScreen bundle={bundle} />;
    }
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { rerender } = render(<Inline suffix="" />);
    expect(screen.getByText("ACME")).toBeTruthy();
    expect(screen.getAllByRole("checkbox", { name: "행 선택" })).toHaveLength(rows.length);
    expect(renders).toBeLessThan(10);

    // 부모가 다시 그리면 새 컬럼의 셀 렌더러(새 클로저)가 그대로 반영된다 — 옛 목록에 묶이지 않는다
    rerender(<Inline suffix="!" />);
    expect(screen.getByText("ACME!")).toBeTruthy();
    expect(renders).toBeLessThan(20);
    expect(error.mock.calls.map((c) => String(c[0])).join("\n")).not.toMatch(/Maximum update depth/);
    error.mockRestore();
  });
});

describe("TableScreen — 레이아웃 옵션 전달", () => {
  it("layoutProps.toolbarPlacement=aboveContent 면 툴바(전역검색)가 필터 아래·표 바로 위로 간다", () => {
    const definition = defineTable<Row>({
      key: "toolbar-place", columns, data: rows,
    });
    const top = render(<Screen definition={definition} title="판매" searchPlacement="toolbar" />);
    const beforeHtml = top.container.innerHTML;
    // 기본은 맨 위 — 필터 구역(초기화 버튼이 있는 검색 바) 보다 앞
    expect(beforeHtml.indexOf("전역검색")).toBeLessThan(beforeHtml.indexOf("초기화"));
    top.unmount();

    const { container } = render(
      <Screen definition={definition} title="판매" searchPlacement="toolbar" layoutProps={{ toolbarPlacement: "aboveContent" }} />,
    );
    const html = container.innerHTML;
    expect(html.indexOf("초기화")).toBeLessThan(html.indexOf("전역검색"));
    expect(html.indexOf("전역검색")).toBeLessThan(html.indexOf("<table"));
    expect(screen.getByRole("searchbox", { name: "전역검색" })).toBeTruthy();
  });
});
