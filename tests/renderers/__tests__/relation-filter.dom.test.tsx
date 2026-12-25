import { choices, closeSelect, openSelect, pick, selectedLabel } from "./selectMenu";
// 관계 필터 — 그리드에서 다른 필드와 같은 한 줄(요약 칸 + 편집 버튼), 조건 편집은 팝오버.
// 조건 줄의 연산자·기본값·값 입력은 하위 컬럼 type/operators/options 가 정한다.
import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { load, type TableColumnDefs } from "kokotable";
import { defineColumns, type RelationField } from "../../../packages/core/src/columns/defineColumns";
import { useTableSearch } from "kokotable/engine";
import { ValueInput } from "../../../packages/renderers/core/src/html/ValueInput";
import { FilterArea } from "#kit";

interface Row { idx: number; customer: string; items: Array<{ name: string; price: number; grade?: string; used?: boolean; memo?: string | null; legacy?: string }> }

const INNER: RelationField<keyof Row["items"][number]>[] = [
  { key: "name", header: "옵션명", type: "text" },
  { key: "price", header: "단가", type: "number" },
  { key: "grade", header: "등급", type: "select", options: [{ value: "A", label: "상" }, { value: "B", label: "하" }] },
  { key: "used", header: "사용", type: "boolean" },
  { key: "memo", header: "메모", operators: ["equals", "isNull"] },
  { key: "legacy", header: "구필드" },
];

function makeColumns(): TableColumnDefs<Row> {
  return defineColumns<Row>([
    { type: "text", key: "customer", header: "거래처" },
    { type: "relation", key: "items", header: "품목", fields: INNER, cell: () => null },
  ]);
}

function Harness({ direction = "grid", searchMode, onApply }: {
  direction?: "grid" | "column"; searchMode?: "button" | "auto"; onApply?: () => void;
}) {
  const columns = makeColumns();
  const search = useTableSearch<Row>({ columns, searchMode, onApply });
  return (
    <>
      <FilterArea source={search} direction={direction} />
      <span data-testid="draft">{JSON.stringify(search.draft.columnFilters)}</span>
    </>
  );
}

const summaryBox = () => screen.getByRole("textbox", { name: "품목 조건 편집" }) as HTMLInputElement;
const openEditor = () => act(() => { fireEvent.click(screen.getByRole("button", { name: "품목 조건 편집" })); });
const addGroup = () => act(() => { fireEvent.click(screen.getByText("조건 묶음 추가")); });
const fillText = (value: string, index = 0) =>
  fireEvent.change(screen.getAllByRole("textbox", { name: "조건 값" })[index]!, { target: { value } });
async function operators() {
  const trigger = screen.getByLabelText("조건 연산자");
  openSelect(trigger);
  const labels = choices().map(option => option.textContent);
  await closeSelect(trigger);
  return labels;
}
const draft = () => screen.getByTestId("draft").textContent ?? "";

describe("관계 필터 — 한 줄 + 팝오버", () => {
  it("그리드 칸은 요약 입력칸 한 줄이고, 조건 묶음 편집기는 팝오버에서 열린다", () => {
    render(<Harness />);
    const box = summaryBox();
    expect(box.readOnly).toBe(true);
    expect(box.getAttribute("placeholder")).toBe("조건 없음");
    // 편집기는 접혀 있다 — 조건을 쌓아도 그리드 칸이 늘어나지 않는다
    expect(screen.queryByText("조건 묶음 추가")).toBeNull();
    openEditor();
    expect(screen.getByTestId("relation-filter-editor")).toBeTruthy();
    expect(screen.getByText("조건 묶음 추가")).toBeTruthy();
  });

  it("팝오버 머리는 필드 이름만 보이고, 칸에 이미 있는 요약을 되풀이하지 않는다", () => {
    render(<Harness />);
    openEditor();
    addGroup();
    act(() => { fireEvent.change(screen.getByRole("textbox", { name: "조건 값" }), { target: { value: "샤워" } }); });
    const editor = screen.getByTestId("relation-filter-editor").parentElement!;
    expect(within(editor).getByText("품목")).toBeTruthy();
    expect(within(editor).queryByText(/옵션명 포함 샤워/)).toBeNull();
    expect(within(editor).queryByText("조건 없음")).toBeNull();
  });

  it("세로 일렬(사이드 패널)에서도 같은 한 줄이다", () => {
    render(<Harness direction="column" />);
    expect(summaryBox()).toBeTruthy();
    expect(screen.queryByText("조건 묶음 추가")).toBeNull();
  });

  it("조건을 넣으면 요약이 '첫 조건 + 외 N개' 가 되고, x 로 지운다", () => {
    render(<Harness />);
    openEditor();
    addGroup();
    act(() => { fireEvent.change(screen.getByRole("textbox", { name: "조건 값" }), { target: { value: "샤워" } }); });
    act(() => { fireEvent.click(screen.getByText("조건 추가 (그룹 안은 AND)")); });
    fillText("헤드", 1);
    act(() => { fireEvent.click(screen.getByText("완료")); });
    expect(summaryBox().value).toBe("옵션명 포함 샤워 외 1개");

    act(() => { fireEvent.click(screen.getByRole("button", { name: "품목 조건 지우기" })); });
    expect(draft()).toBe("[]");
    expect(summaryBox().value).toBe("");
  });

  it("hasChild 로 바꾸면 문구만 보이고 편집 버튼이 없다", () => {
    render(<Harness />);
    // 거래처(텍스트)·품목(관계) 둘 다 연산자 버튼이 있다 — 두 번째가 관계
    act(() => { fireEvent.keyDown(screen.getAllByRole("button", { name: "필터 방식 변경" })[1]!, { key: "Enter" }); });
    act(() => { fireEvent.click(within(screen.getByRole("menu")).getByText("자식 있음")); });
    expect(screen.queryByRole("button", { name: "품목 조건 편집" })).toBeNull();
    expect((screen.getByRole("textbox", { name: "품목" }) as HTMLInputElement).value).toBe("자식이 있는 행만");
  });
});

describe("관계 조건 — 하위 컬럼 타입별 연산자·기본값", () => {
  it("string 은 '포함' 으로 시작하고, number 로 바꾸면 비교 연산만 남고 값이 0 이 된다", async () => {
    render(<Harness />);
    openEditor();
    addGroup();
    // 첫 하위 컬럼(string) → contains
    fillText("샤워");
    expect(draft()).toContain('"operator":"contains"');
    const stringOps = await operators();
    expect(stringOps).toEqual(["포함", "미포함", "같음", "다름", "시작", "끝", "비어 있음", "비어 있지 않음"]);

    // 하위 컬럼을 숫자로 바꾸면 연산자·값이 그 타입의 기본으로 초기화된다
    await pick("하위 컬럼", "단가");
    expect(draft()).toContain('"operator":"equals"');
    expect(draft()).toContain('"value":0');
    const numberOps = await operators();
    expect(numberOps).toEqual(["같음", "다름", "초과", "미만", "이상", "이하"]);
  });

  it("select 는 첫 선택지를 기본값으로 잡고 값 입력이 선택지가 된다", async () => {
    render(<Harness />);
    openEditor();
    addGroup();
    await pick("하위 컬럼", "등급");
    expect(draft()).toContain('"value":"A"');
    await pick("조건 값", "하");
    expect(draft()).toContain('"value":"B"');
    act(() => { fireEvent.click(screen.getByText("완료")); });
    expect(summaryBox().value).toBe("등급 같음 하");
  });

  it("boolean 은 예/아니오 선택이고 기본이 참이다", async () => {
    render(<Harness />);
    openEditor();
    addGroup();
    await pick("하위 컬럼", "사용");
    expect(draft()).toContain('"value":true');
    await pick("조건 값", "아니오");
    expect(draft()).toContain('"value":false');
  });

  it("컬럼 operators 가 있으면 그 목록으로 제한하고, 값 없는 연산자는 값 입력을 감춘다", async () => {
    render(<Harness />);
    openEditor();
    addGroup();
    await pick("하위 컬럼", "메모");
    expect(await operators()).toEqual(["같음", "값 없음"]);
    await pick("조건 연산자", "값 없음");
    expect(screen.queryByRole("textbox", { name: "조건 값" })).toBeNull();
    act(() => { fireEvent.click(screen.getByText("완료")); });
    expect(summaryBox().value).toBe("메모 값 없음");
  });

  it("type 이 없으면 예전처럼 전체 연산자에 기본 '같음' 이다 (하위 호환)", async () => {
    render(<Harness />);
    openEditor();
    addGroup();
    await pick("하위 컬럼", "구필드");
    fillText("샤워");
    expect(draft()).toContain('"operator":"equals"');
    expect(await operators()).toHaveLength(14);
  });
});

// 편집기가 field.value 를 직접 써서 "조건 없는 그룹" 이라는 중간 상태가 없었다.
// 마지막 조건을 지우면 그룹이 값에서 빠지고 편집을 이어갈 수 없었고, 묶음이 둘이면 빈 묶음이
// 값에 그대로 실려 matchRelation 의 "빈 그룹은 항상 참" 에 걸려 필터가 조용히 풀렸다.
describe("조건 없는 중간 상태", () => {
  const editor = () => screen.getByTestId("relation-filter-editor");
  const conditionRows = () => editor().querySelectorAll('[aria-label="하위 컬럼"]').length;
  const groupBoxes = () => screen.queryAllByRole("button", { name: "조건 묶음 삭제" }).length;
  const deleteCondition = (index = 0) =>
    act(() => { fireEvent.click(screen.getAllByRole("button", { name: "조건 삭제" })[index]!); });
  const addCondition = (index = 0) =>
    act(() => { fireEvent.click(screen.getAllByText("조건 추가 (그룹 안은 AND)")[index]!); });
  const done = () => act(() => { fireEvent.click(screen.getByText("완료")); });

  it("① 마지막 조건을 지우면 값에서 묶음이 빠진다 — 빈 그룹은 서버로 나가지 않는다", () => {
    render(<Harness />);
    openEditor();
    addGroup();
    fillText("샤워");
    expect(draft()).toContain('"conditions"');
    deleteCondition();
    // 값은 해제된다
    expect(draft()).toBe("[]");
  });

  it("② 조건을 지운 뒤에도 그 묶음에 다시 조건을 넣을 수 있다 — 틀이 남는다", () => {
    render(<Harness />);
    openEditor();
    addGroup();
    fillText("샤워");
    deleteCondition();
    // 값은 비었지만 편집 틀은 남아 있다
    expect(groupBoxes()).toBe(1);
    expect(conditionRows()).toBe(0);

    addCondition();
    fillText("헤드");
    expect(conditionRows()).toBe(1);
    expect(draft()).toContain('"conditions"');
  });

  it("③ 팝오버를 닫았다 열면 커밋된 값만 보인다 — 빈 묶음은 남지 않는다", () => {
    render(<Harness />);
    openEditor();
    addGroup();
    fillText("샤워");
    addGroup();
    fillText("헤드", 1);
    deleteCondition(0);
    expect(groupBoxes()).toBe(2); // 편집 중에는 빈 틀이 보인다
    done();

    openEditor();
    expect(groupBoxes()).toBe(1); // 조건이 있는 묶음 하나만
    expect(conditionRows()).toBe(1);
  });

  it("④ 마지막 조건을 지우고 닫으면 필터가 해제된다", () => {
    render(<Harness />);
    openEditor();
    addGroup();
    fillText("샤워");
    deleteCondition();
    done();
    expect(draft()).toBe("[]");
    expect(summaryBox().value).toBe("");
  });

  it("묶음이 둘일 때 한쪽을 비워도 값에는 빈 그룹이 실리지 않는다 — 필터가 조용히 풀리면 안 된다", () => {
    render(<Harness />);
    openEditor();
    addGroup();
    fillText("샤워");
    addGroup();
    fillText("헤드", 1);
    deleteCondition(0);
    // 편집 중에는 빈 틀이 보이지만
    expect(groupBoxes()).toBe(2);
    // 값에는 조건이 있는 그룹만 — `{"conditions":[]}` 가 실리면 hasAny 에서 모든 행이 통과한다
    expect(draft()).not.toContain('"conditions":[]');
    const parsed = JSON.parse(draft()) as Array<{ value: { groups: Array<{ conditions: unknown[] }> } }>;
    expect(parsed[0]!.value.groups).toHaveLength(1);
  });

  it("묶음을 통째로 지울 수 있다 — 빈 틀이 덫이 되지 않는다", () => {
    render(<Harness />);
    openEditor();
    addGroup();
    fillText("샤워");
    deleteCondition();
    expect(groupBoxes()).toBe(1);
    act(() => { fireEvent.click(screen.getByRole("button", { name: "조건 묶음 삭제" })); });
    expect(groupBoxes()).toBe(0);
    expect(draft()).toBe("[]");
  });

  it("지우기(X) 는 편집 상태까지 비운다 — 다시 열었을 때 옛 틀이 살아 있지 않다", () => {
    render(<Harness />);
    openEditor();
    addGroup();
    fillText("샤워");
    done();
    // 요약 칸의 X
    act(() => { fireEvent.click(screen.getByRole("button", { name: "품목 조건 지우기" })); });
    expect(draft()).toBe("[]");
    openEditor();
    expect(groupBoxes()).toBe(0);
  });
});


describe("관계 조건을 키보드로 조회", () => {
  it.each(["button", "auto"] as const)("%s에서 조합 중인 Enter는 무시하고 완성된 조건으로 한 번 조회한다", mode => {
    const onApply = vi.fn();
    render(<Harness searchMode={mode} onApply={onApply} />);
    fireEvent.keyDown(summaryBox(), { key: "Enter" });
    addGroup();
    const input = screen.getByRole("textbox", { name: "조건 값" });
    fireEvent.compositionStart(input);
    fireEvent.change(input, { target: { value: "단지" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onApply).not.toHaveBeenCalled();
    expect(draft()).not.toContain("단지");
    fireEvent.compositionEnd(input);
    expect(fireEvent.keyDown(input, { key: "Tab", shiftKey: true })).toBe(true);
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onApply).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(onApply.mock.calls)).toContain("단지");
    expect(screen.queryByTestId("relation-filter-editor")).toBeNull();
  });

  it.each(["", "   "])("글자 조건을 %j로 비우면 남은 조건만 조회하고 마지막 조건도 비우면 해제한다", blank => {
    render(<Harness searchMode="button" />);
    openEditor();
    addGroup();
    expect(draft()).toBe("[]");
    fillText("샤워");
    fireEvent.click(screen.getByText("조건 추가 (그룹 안은 AND)"));
    fillText("헤드", 1);
    fillText(blank);
    expect(draft()).not.toContain("샤워");
    expect(draft()).toContain("헤드");
    expect(JSON.parse(draft())[0].value.groups[0].conditions).toHaveLength(1);
    fillText(blank, 1);
    expect(draft()).toBe("[]");
    fireEvent.keyDown(screen.getAllByRole("textbox", { name: "조건 값" })[1]!, { key: "Enter" });
    expect(summaryBox().value).toBe("");
  });

  it("빈 숫자 조건은 보내지 않고 다시 입력한 숫자로 조회한다", async () => {
    const onApply = vi.fn();
    render(<Harness searchMode="button" onApply={onApply} />);
    openEditor();
    addGroup();
    await pick("하위 컬럼", "단가");
    const input = screen.getByRole("spinbutton", { name: "조건 값" });
    fireEvent.change(input, { target: { value: "" } });
    expect(draft()).toBe("[]");
    fireEvent.change(input, { target: { value: "125" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(JSON.stringify(onApply.mock.calls)).toContain('"value":125');
  });
});

describe("고르기 하위 컬럼의 options: load(fn)", () => {
  type Item = Row["items"][number];
  function show(fetchGrades: () => Promise<Array<{ value: string | number; label: string }>>, plain = false, applied?: string) {
    const columns = defineColumns<Row>([{ type: "relation", key: "items", header: "품목", cell: () => null,
      fields: [{ key: "grade" satisfies keyof Item, header: "등급", type: "select", options: load(fetchGrades) }] }]);
    const columnFilters = [{ id: "items", value: { groups: [{ conditions: [{ column: "grade", operator: "equals", value: applied }] }] } }];
    function Table() {
      const search = useTableSearch<Row>({ columns, initial: applied ? { columnFilters } : undefined });
      return (
        <>
          {plain ? <ValueInput field={search.getFilterFields()[0]!} /> : <FilterArea source={search} direction="grid" />}
          <span data-testid="draft">{JSON.stringify(search.draft.columnFilters)}</span>
        </>
      );
    }
    return render(<Table />);
  }
  const shown = () => {
    const trigger = screen.getByLabelText("조건 값");
    return trigger instanceof HTMLSelectElement ? trigger.selectedOptions[0]?.textContent : selectedLabel(trigger);
  };
  const condition = () => JSON.parse(draft())[0]?.value.groups[0].conditions[0];

  it("편집기를 열 때 한 번 불러 선택지로 보이고, 고른 값은 받은 값 그대로 실린다", async () => {
    const fetchGrades = vi.fn(async () => [{ value: 1, label: "상" }, { value: 2, label: "하" }]);
    show(fetchGrades);
    expect(fetchGrades).not.toHaveBeenCalled();
    await act(async () => { openEditor(); });
    addGroup();
    expect(condition()).toMatchObject({ column: "grade", value: 1 });
    await pick("조건 값", "하");
    expect(condition()).toMatchObject({ column: "grade", value: 2 });
    act(() => { fireEvent.click(screen.getByText("완료")); });
    expect(summaryBox().value).toBe("등급 같음 하");
    await act(async () => { openEditor(); });
    expect(fetchGrades).toHaveBeenCalledTimes(1);
  });

  it.each([["키트", false], ["HTML", true]] as const)("%s — 목록이 오기 전에 더한 조건은 고를 때까지 실리지 않는다", async (_, plain) => {
    let answer!: (list: Array<{ value: string; label: string }>) => void;
    show(() => new Promise((resolve) => { answer = resolve; }), plain);
    await act(async () => { openEditor(); });
    addGroup();
    expect(draft()).toBe("[]");
    expect(shown()).toBe("불러오는 중");
    await act(async () => { answer([{ value: "A", label: "상" }, { value: "B", label: "하" }]); });
    // 첫 선택지가 골라진 것처럼 보이면 고르지 않은 줄 모른다
    expect(shown()).toBe("선택");
    expect(draft()).toBe("[]");
    if (plain) fireEvent.change(screen.getByLabelText("조건 값"), { target: { value: "A" } });
    else await pick("조건 값", "상");
    expect(condition()).toMatchObject({ column: "grade", value: "A" });
  });

  it.each([["키트", false], ["HTML", true]] as const)("%s — 이미 걸린 값의 칸도 목록이 오기 전에는 비지 않고 불러오는 중이라고 보인다", async (_, plain) => {
    let answer!: (list: Array<{ value: string; label: string }>) => void;
    show(() => new Promise((resolve) => { answer = resolve; }), plain, "B");
    await act(async () => { openEditor(); });
    expect(shown()).toBe("불러오는 중");
    await act(async () => { answer([{ value: "A", label: "상" }, { value: "B", label: "하" }]); });
    expect(shown()).toBe("하");
    expect(condition()).toMatchObject({ column: "grade", value: "B" });
  });

  it("불러오지 못하면 다음에 편집기를 열 때 다시 부른다", async () => {
    const fetchGrades = vi.fn(async () => [{ value: "A", label: "상" }]).mockRejectedValueOnce(new Error("끊김"));
    show(fetchGrades);
    await act(async () => { openEditor(); });
    act(() => { fireEvent.click(screen.getByText("완료")); });
    await act(async () => { openEditor(); });
    addGroup();
    expect(fetchGrades).toHaveBeenCalledTimes(2);
    expect(condition()).toMatchObject({ value: "A" });
  });
});

describe("나무 하위 컬럼의 options: load(fn)", () => {
  it("편집기를 다시 열어도 한 번만 부르고, load(fn) 을 새로 만들면 같은 함수라도 다시 부른다", async () => {
    const fetchNames = vi.fn(() => [{ value: "식품", label: "식품" }]);
    const makeTree = () => defineColumns<Row>([{ type: "relation", key: "items", header: "품목", cell: () => null,
      fields: [{ key: "name", header: "분류", type: "tree", levels: ["name"], options: load(fetchNames) }] }]);
    function Table({ columns }: { columns: TableColumnDefs<Row> }) {
      return <FilterArea source={useTableSearch<Row>({ columns })} direction="grid" />;
    }
    const open = async () => { await act(async () => { openEditor(); }); await act(async () => { addGroup(); }); };
    const close = () => act(() => { fireEvent.click(screen.getByText("완료")); });
    const columns = makeTree();
    const view = render(<Table columns={columns} />);
    await open(); close(); await open(); close();
    expect(fetchNames).toHaveBeenCalledTimes(1);
    view.rerender(<Table columns={makeTree()} />);
    await open();
    expect(fetchNames).toHaveBeenCalledTimes(2);
  });
});
