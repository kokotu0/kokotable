import { afterEach, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, render, renderHook, screen, within } from "@testing-library/react";
import { useState } from "react";
import { type TableColumnDefs } from "kokotable";
import { defineColumns } from "../../../../core/src/columns/defineColumns";
import type { GroupProp } from "../../../../core/src/columns/props";
import { useGrouping, type AggregationSpec, type ExpandState, type GroupingTransforms } from "kokotable/engine";
import { runClientPivot } from "../../../../core/src/pivot/runClientPivot";
import {
  GROUP_DRAG_COLUMN_TYPE, GROUP_REJECTED_MESSAGE, KokoHeadlessProvider, EN_LABELS,
  aggIconKey, aggregatableColumns, formatAggValue, toggleAggregation,
  useAggregateChip, useAggregationChips, useGroupingBar, useGroupingSettings, usePivot, useStepExpand,
  type UsePivotOptions,
} from "kokotable/renderers/core";

// 화면 키트 없이 훅만으로 그려 본다 — shadcn 같은 두 번째 키트가 이 훅만 보고 같은 기능을 낼 수 있는지 확인한다

interface Row {
  channel: string;
  region: string;
  memo: string;
  amount: number;
}

const columns: TableColumnDefs<Row> = defineColumns<Row>([
  { type: "text", key: "channel", header: "채널", group: true },
  { type: "text", key: "region", header: "지역", group: true },
  { type: "text", key: "memo", header: "메모" },
  { type: "number", key: "amount", header: "금액" },
]);

const data: Row[] = [
  { channel: "쿠팡", region: "서울", memo: "", amount: 1000 },
  { channel: "쿠팡", region: "부산", memo: "", amount: 2000 },
  { channel: "네이버", region: "서울", memo: "", amount: 3000 },
];

afterEach(cleanup);

function fakeDataTransfer(initial: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    effectAllowed: "uninitialized",
    dropEffect: "none",
    get types() { return Array.from(store.keys()); },
    setData(type: string, value: string) { store.set(type, value); },
    getData(type: string) { return store.get(type) ?? ""; },
    clearData() { store.clear(); },
  };
}

if (typeof (window as unknown as { DragEvent?: unknown }).DragEvent === "undefined") {
  (window as unknown as { DragEvent: unknown }).DragEvent = class DragEvent extends MouseEvent {};
}

function StepButton({ expand }: { expand: ExpandState }) {
  const step = useStepExpand({ expand, levelLabels: ["채널", "지역"] });
  if (!step.visible) return null;
  return (
    <span>
      <button type="button" aria-label={step.nextLabel} data-tone={step.tone} onClick={step.cycle}>{step.statusText}</button>
      {step.levels.map((level) => (
        <button key={level.level} type="button" aria-pressed={level.selected} onClick={level.select}>{level.label}</button>
      ))}
    </span>
  );
}

function AggChip({ fn, value }: { fn: string; value: unknown }) {
  const chip = useAggregateChip({ aggFn: fn, value, columnLabel: "금액" });
  return <span data-testid="agg-chip" data-color={chip.color} aria-label={chip.ariaLabel}>{chip.fnLabel}: {chip.valueText}</span>;
}

function GroupedTable({ initialGrouping = [] as string[], initialAgg = {} as AggregationSpec }) {
  const [grouping, setGrouping] = useState<string[]>(initialGrouping);
  const [aggregation, setAggregation] = useState<AggregationSpec>(initialAgg);
  const bar = useGroupingBar({ grouping, onChange: setGrouping, columns });
  const chips = useAggregationChips({ value: aggregation, onChange: setAggregation, columns });
  const result = useGrouping({ rows: data, columns, grouping, aggregation, initialExpanded: false });

  return (
    <div>
      <div
        ref={bar.barRef}
        role="group"
        aria-label={bar.ariaLabel}
        className={bar.className}
        data-testid="bar"
        data-drag-state={bar.dragState}
        {...bar.barHandlers}
      >
        {bar.groups.map((group) => (
          <span key={group.id} ref={group.ref} data-testid="chip" {...group.dragProps}>
            {group.text}
            <button type="button" aria-label={group.moveLeftLabel} disabled={!group.canMoveLeft} onClick={group.moveLeft} />
            <button type="button" aria-label={group.moveRightLabel} disabled={!group.canMoveRight} onClick={group.moveRight} />
            <button type="button" aria-label={`remove ${group.id}`} onClick={group.remove} />
          </span>
        ))}
        {bar.addable.map((candidate) => (
          <button key={candidate.id} type="button" onClick={() => bar.add(candidate.id)}>+{candidate.label}</button>
        ))}
        {bar.isGrouped && <button type="button" onClick={bar.clear}>{bar.clearLabel}</button>}
        <span data-testid="hint" data-tone={bar.hintTone}>{bar.hint}</span>
      </div>

      <div role="group" aria-label={chips.ariaLabel}>
        {chips.rows.map((row) => row.chips.map((chip) => (
          <button key={`${row.id}-${chip.fn}`} type="button" aria-pressed={chip.active} aria-label={chip.ariaLabel} onClick={chip.toggle}>
            {chip.label}
          </button>
        )))}
      </div>

      <StepButton expand={result.expand} />

      <table>
        <tbody>
          {result.items.map((item) => (item.type === "group" ? (
            <tr key={item.index} className="koko-group-row" data-depth={item.depth}>
              <td>{item.node.label ?? String(item.node.groupValue)} ({item.node.count})</td>
              <td>
                {Object.entries(item.node.aggregates?.amount ?? {}).map(([fn, value]) => (
                  <AggChip key={fn} fn={fn} value={value} />
                ))}
              </td>
            </tr>
          ) : null))}
        </tbody>
      </table>
      <span data-testid="grouping">{grouping.join(",")}</span>
    </div>
  );
}

const groupRows = () => Array.from(document.querySelectorAll("tr.koko-group-row")).map((tr) => tr.textContent);

describe("useGroupingBar — 훅만으로 그린 그룹핑 바", () => {
  it("빈 바는 koko-grouping-bar class 와 안내 문구를 갖고, 추가하면 core useGrouping 이 그룹 줄을 낸다", () => {
    render(<GroupedTable />);
    const bar = screen.getByTestId("bar");
    expect(bar.className).toBe("koko-grouping-bar");
    expect(bar.getAttribute("data-drag-state")).toBe("empty");
    expect(screen.getByTestId("hint").textContent).toBe("열을 드래그하여 그룹핑");
    // 그룹 불가(memo)·숫자(amount) 는 후보가 아니다
    expect(within(bar).queryByText("+메모")).toBeNull();

    fireEvent.click(screen.getByText("+채널"));
    expect(screen.getByTestId("grouping").textContent).toBe("channel");
    expect(bar.getAttribute("data-drag-state")).toBe("grouped");
    expect(screen.getAllByTestId("chip").map((c) => c.firstChild?.textContent)).toEqual(["1. 채널"]);
    expect(groupRows()).toEqual(["네이버 (1)", "쿠팡 (2)"]);
    expect(screen.getByTestId("hint").textContent).toBe("");
  });

  it("순서 이동 · 제거 · 모두 해제", () => {
    render(<GroupedTable initialGrouping={["channel", "region"]} />);
    expect(screen.getAllByTestId("chip").map((c) => c.firstChild?.textContent)).toEqual(["1. 채널", "2. 지역"]);
    expect((screen.getByRole("button", { name: "채널 상위로" }) as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "채널 하위로" }));
    expect(screen.getByTestId("grouping").textContent).toBe("region,channel");
    expect(groupRows()).toEqual(["부산 (1)", "서울 (2)"]);

    fireEvent.click(screen.getByRole("button", { name: "remove region" }));
    expect(screen.getByTestId("grouping").textContent).toBe("channel");

    fireEvent.click(screen.getByText("해제"));
    expect(screen.getByTestId("grouping").textContent).toBe("");
    expect(groupRows()).toEqual([]);
  });

  it("머리 끌기: 그룹 불가 열은 거부 문구, 후보 열은 추가", () => {
    render(<GroupedTable />);
    const bar = screen.getByTestId("bar");
    const rejected = fakeDataTransfer({ [GROUP_DRAG_COLUMN_TYPE]: "memo" });
    act(() => { fireEvent.dragOver(bar, { dataTransfer: rejected }); });
    expect(bar.getAttribute("data-drag-state")).toBe("dragging");
    act(() => { fireEvent.drop(bar, { dataTransfer: rejected }); });
    expect(bar.getAttribute("data-drag-state")).toBe("rejected");
    expect(screen.getByTestId("hint").textContent).toBe(GROUP_REJECTED_MESSAGE);
    expect(screen.getByTestId("hint").getAttribute("data-tone")).toBe("error");
    expect(screen.getByTestId("grouping").textContent).toBe("");

    const ok = fakeDataTransfer({ [GROUP_DRAG_COLUMN_TYPE]: "region" });
    act(() => { fireEvent.dragOver(bar, { dataTransfer: ok }); });
    act(() => { fireEvent.drop(bar, { dataTransfer: ok }); });
    expect(screen.getByTestId("grouping").textContent).toBe("region");
  });
});

describe("useAggregationChips · useAggregateChip", () => {
  it("집계를 켜면 그룹 줄 집계 값이 서식을 거쳐 칩에 찍힌다", () => {
    render(<GroupedTable initialGrouping={["channel"]} />);
    const sum = screen.getByRole("button", { name: "금액 합계" });
    expect(sum.getAttribute("aria-pressed")).toBe("false");
    expect(screen.queryAllByTestId("agg-chip")).toHaveLength(0);

    fireEvent.click(sum);
    expect(sum.getAttribute("aria-pressed")).toBe("true");
    const chips = screen.getAllByTestId("agg-chip");
    expect(chips.map((c) => c.getAttribute("aria-label"))).toEqual(["금액 합계: 3,000", "금액 합계: 3,000"]);
    expect(chips[0]!.getAttribute("data-color")).toBe("primary");

    fireEvent.click(sum);
    expect(screen.queryAllByTestId("agg-chip")).toHaveLength(0);
  });

  it("Provider 문구를 따른다 (영어)", () => {
    render(<KokoHeadlessProvider labels={EN_LABELS}><GroupedTable initialGrouping={["channel"]} /></KokoHeadlessProvider>);
    expect(screen.getByRole("button", { name: "금액 Sum" })).toBeTruthy();
  });

  it("순수 함수 — 후보 · 토글 · 값 서식 · 아이콘 키", () => {
    expect(aggregatableColumns(columns).map((c) => c.id)).toEqual(["amount"]);
    expect(toggleAggregation({ amount: ["sum"] }, "amount", "sum")).toEqual({});
    expect(toggleAggregation({}, "amount", "avg")).toEqual({ amount: ["avg"] });
    expect(formatAggValue(0.256, "ratio")).toBe("25.6%");
    expect(formatAggValue(1234.567, "avg")).toBe("1,234.57");
    expect(aggIconKey("p90")).toBe("sum");
    expect(aggIconKey("max")).toBe("max");
  });
});

describe("useStepExpand", () => {
  it("한 단계씩 펼치고 끝에서 모두 접는다", () => {
    render(<GroupedTable initialGrouping={["channel", "region"]} />);
    const cycle = () => screen.getByText(/^\d\/2$/);
    expect(cycle().textContent).toBe("0/2");
    expect(cycle().getAttribute("data-tone")).toBe("collapsed");
    expect(groupRows()).toHaveLength(2);

    fireEvent.click(cycle());
    expect(cycle().textContent).toBe("1/2");
    expect(cycle().getAttribute("data-tone")).toBe("partial");
    expect(groupRows()).toHaveLength(5);

    fireEvent.click(cycle());
    expect(cycle().textContent).toBe("2/2");
    expect(cycle().getAttribute("aria-label")).toBe("모두 접기");
    fireEvent.click(cycle());
    expect(cycle().textContent).toBe("0/2");

    fireEvent.click(screen.getByText("2단계(지역)까지 펼치기"));
    expect(cycle().textContent).toBe("2/2");
  });
});

function SettingsProbe({ onMode }: { onMode: (mode: unknown) => void }) {
  const settings = useGroupingSettings({
    columns, value: {}, onChange: () => {}, groupedColumnMode: false, onGroupedColumnModeChange: onMode,
  });
  return (
    <div data-visible={settings.visible} data-divider={settings.showDivider} data-mode={settings.modeValue}>
      {settings.modeOptions.map((o) => (
        <button key={o.value} type="button" onClick={() => settings.setMode(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

describe("useGroupingSettings", () => {
  it("보일 칸과 배치 토글", () => {
    const modes: unknown[] = [];
    const { container } = render(<SettingsProbe onMode={(m) => modes.push(m)} />);
    const root = container.firstChild as HTMLElement;
    expect(root.dataset.visible).toBe("true");
    expect(root.dataset.divider).toBe("true");
    expect(root.dataset.mode).toBe("false");
    fireEvent.click(screen.getByText("본문에서 빼기"));
    expect(modes).toEqual(["remove"]);
  });

  it("묶는 단위 줄은 고를 것이 있는 열만 — 숫자 열은 단위를 적거나 저장한 단위가 있을 때", () => {
    const rowsOf = (group: GroupProp, transforms?: GroupingTransforms) => renderHook(() => useGroupingSettings({
      columns: defineColumns<Row>([{ type: "number", key: "amount", header: "금액", group }]), value: {}, transforms, onTransformChange: () => {},
    })).result.current.transformRows.map(({ value, options, allowRaw }) => ({ value, options, allowRaw }));
    expect(rowsOf(true)).toEqual([]);
    expect(rowsOf({ transform: "range_100k" })).toEqual([]);
    expect(rowsOf({ transforms: ["range_100k"] })).toEqual([{ value: null, options: ["range_100k"], allowRaw: true }]);
    expect(rowsOf(true, { amount: "range_10k" })).toEqual([{ value: "range_10k", options: ["range_10k"], allowRaw: true }]);
  });
});

// ── 피벗 ──

interface Sale { channel: string; region: string; month: string; amount: number }
const sales: Sale[] = [
  { channel: "쿠팡", region: "서울", month: "1월", amount: 100 },
  { channel: "쿠팡", region: "부산", month: "2월", amount: 200 },
  { channel: "네이버", region: "서울", month: "1월", amount: 300 },
];

function PlainPivot(props: UsePivotOptions) {
  const pivot = usePivot(props);
  if (!pivot.valueKey) return <p>{pivot.noValueText}</p>;
  return (
    <table>
      <thead ref={pivot.theadRef}>
        {pivot.levels.map((level, depth) => (
          <tr key={depth}>
            {depth === 0 && <th className={pivot.classNames.headerCell} rowSpan={pivot.levels.length} />}
            {level.map((node) => (
              <th key={node.key} className={pivot.classNames.headerCell} colSpan={pivot.leafSpan(node)}>{node.label}</th>
            ))}
            {depth === 0 && pivot.showTotal && <th className={pivot.classNames.headerCell}>{pivot.totalLabel}</th>}
          </tr>
        ))}
      </thead>
      <tbody>
        {pivot.bodyRows.map(({ row, index, hasChildren, toggle, toggleLabel }) => (
          <tr key={row.key} className={pivot.classNames.row} data-index={index}>
            <td className={pivot.classNames.cell}>
              {hasChildren && <button type="button" aria-label={`${toggleLabel} ${row.label}`} onClick={toggle} />}
              {row.label}
            </td>
            {pivot.leafKeys.map((leafKey) => <td key={leafKey} className={pivot.classNames.cell}>{pivot.cellText(row, leafKey)}</td>)}
            {pivot.showTotal && <td className={pivot.classNames.cell}>{pivot.rowTotalText(row)}</td>}
          </tr>
        ))}
        {pivot.showTotal && (
          <tr className={pivot.classNames.totalRow}>
            <td>{pivot.totalLabel}</td>
            {pivot.leafKeys.map((leafKey) => <td key={leafKey}>{pivot.columnTotalText(leafKey)}</td>)}
            <td>{pivot.grandTotalText()}</td>
          </tr>
        )}
      </tbody>
    </table>
  );
}

describe("usePivot", () => {
  const result = runClientPivot(sales, {
    axes: [[{ source: "channel" }, { source: "region" }], [{ source: "month" }]],
    values: [{ agg: "SUM", source: "amount" }],
  });

  it("열 합계 · 행 합계 · 총계와 자리 class", () => {
    const { container } = render(<PlainPivot result={result} />);
    const total = container.querySelector("tr.koko-total-row") as HTMLElement;
    expect(total).toBeTruthy();
    expect(Array.from(total.children).map((td) => td.textContent)).toEqual(["합계", "400", "200", "600"]);
    expect(container.querySelectorAll("th.koko-header-cell").length).toBe(4);
    expect(container.querySelectorAll("tr.koko-row").length).toBe(5);
    expect(container.querySelectorAll("td.koko-cell").length).toBe(5 * 4);
  });

  it("행 접기 · 시작 깊이 · 제어 콜백", () => {
    const seen: string[][] = [];
    const { container } = render(
      <PlainPivot result={result} defaultCollapsed={0} onCollapsedChange={(next) => seen.push([...next])} />,
    );
    expect(container.querySelectorAll("tr.koko-row").length).toBe(2);
    fireEvent.click(screen.getByRole("button", { name: "펼치기 쿠팡" }));
    expect(container.querySelectorAll("tr.koko-row").length).toBe(4);
    expect(seen).toHaveLength(1);
  });

  it("가상 범위 — 보이는 행만 주고 위 · 아래 패딩", () => {
    let captured: ReturnType<typeof usePivot> | undefined;
    function Probe() {
      captured = usePivot({ result, virtual: { items: [{ index: 1, start: 37, end: 74 }], totalSize: 185 } });
      return null;
    }
    render(<Probe />);
    expect(captured!.bodyRows.map((r) => r.index)).toEqual([1]);
    expect(captured!.paddingTop).toBe(37);
    expect(captured!.paddingBottom).toBe(111);
    expect(captured!.columnCount).toBe(4);
  });
});
