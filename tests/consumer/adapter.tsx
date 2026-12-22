import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { JSDOM } from "jsdom";
import { cascade, customOf, defineColumns, defineFilterKind, useKokoTable, type KokoColumn, type GetRows, type TableRequest, type TableResponse } from "kokotable";
import { filterKinds, type FilterField, type FilterKind, type FilterKindRegistry } from "kokotable/engine";
import { describeList, matchListOperator, runClientQuery, selectOptionsOf, toListFilterValue } from "kokotable/engine";
import { resolveFilterInputKind } from "kokotable/renderers/core";
import { FilterInput, KokoProvider } from "kokotable/table";

type Row = { id: number; track: number; genre: number; style: number; tracks: { track: number }[]; tree?: number; composition?: string };
const row: Row = { id: 7, track: 12, genre: 1, style: 11, tracks: [{ track: 12 }] };
declare module "kokotable" {
  interface ColumnCustom { source?: string }
  interface FilterKindRegistry { "app-tree": FilterKind<"app-tree", unknown, "inArray"> }
}
// 앱이 되풀어 쓰는 열은 열 객체를 돌려주는 함수로 둔다
const referenceLink = (): KokoColumn<Row> => ({
  type: "number", key: "id", header: "번호", size: 180, minSize: 50, filter: { allowEmpty: false },
  cell: { render: ({ value }) => <a>{value}</a>, chip: false },
});
const styleColumn = (): KokoColumn<Row> => ({
  type: "text", key: "style", header: "세부 장르", custom: { source: "catalog" },
  options: cascade({ dependsOn: "genre", items: [{ value: 11, parent: 1, label: "스윙" }] }),
  filter: "multiSelect",
});
const [link] = defineColumns<Row>([referenceLink()]);
assert.equal(link.size, 180);
assert.equal(link.minSize, 50);
assert.equal(link.meta?.chip, false);
assert.equal(link.filter?.allowEmpty, false);
const [style] = defineColumns<Row>([styleColumn()]);
assert.equal(customOf(style)?.source, "catalog");
assert.equal(selectOptionsOf(style)?.at(-1)?.label, "스윙");
const linear = () => <span>구성 선택</span>;
const relation = () => <span>수록곡 선택</span>;
const list = () => <span>곡 번호</span>;
const tree = () => <span>분류 트리</span>;
const split = (value: unknown) => ["genre", "style"].flatMap((id, index) => {
  const codes = toListFilterValue(value).map(String).filter(code => code === ["1", "11"][index]);
  return codes.length ? [{ id, value: codes }] : [];
});
const kind = defineFilterKind({
  id: "app-tree", variant: "select", dataKind: "text", defaultOperator: "inArray",
  operators: { inArray: {
    client: (_, value: unknown, ctx) => split(value).every(part =>
      matchListOperator(Reflect.get(ctx.row as Row, part.id), part.value, "inArray")),
    serialize: toListFilterValue, describe: describeList,
  } },
});
filterKinds.register(kind);
const registered: FilterKindRegistry["app-tree"] = kind;
assert.equal(filterKinds.get("app-tree"), registered);
const columns = defineColumns<Row>([
  { type: "text", key: "genre", header: "장르", options: [{ value: 1, label: "재즈" }] }, styleColumn(),
  { type: "relation", key: "tracks", header: "수록곡", fields: [{ key: "track", header: "번호", type: "number" }],
    filter: { layout: "inline", operators: ["hasAny", "hasAll"], render: relation } },
  { type: "number", key: "track", header: "곡", hidden: true,
    filter: { layout: "inline", operators: ["inArray", "notInArray"], render: list } },
  { type: "text", key: "tree", header: "분류",
    options: cascade({ levels: ["genre", "style"], items: [{ value: 11, label: "스윙" }] }),
    filter: { kind, layout: "inline", render: tree } },
  { type: "linear", key: "composition", header: "구성", config: { relation: "tracks" } },
]);
const filterInputs = { linear };
const albums = [row];
function App() {
  const { tanstack: table } = useKokoTable({ key: "albums", rows: albums, columns, rowId: r => String(r.id), select: true });
  const fields = table.search.getFilterFields();
  const field = (id: string): FilterField => fields.find(f => f.id === id)!;
  assert.equal(resolveFilterInputKind(field("style")), "multiSelect");
  return <KokoProvider filterInputs={filterInputs}>
    {["tracks", "track", "tree", "composition"].map(id => <FilterInput key={id} field={field(id)} />)}
    <button onClick={() => table.getRow("7").toggleSelected(true)}>선택</button>
    <button onClick={() => table.resetRowSelection()}>작업 완료</button>
    <output>{table.getSelectedRowModel().rows.map(r => r.original.id).join(",")}</output>
  </KokoProvider>;
}
const markup = renderToStaticMarkup(<App />);
for (const label of ["수록곡 선택", "곡 번호", "분류 트리", "구성 선택"]) assert.ok(markup.includes(label));
const { window } = new JSDOM("<main></main>");
Object.assign(globalThis, { window, document: window.document });
const host = window.document.querySelector("main")!;
const root = createRoot(host);
flushSync(() => root.render(<App />));
const buttons = host.querySelectorAll("button");
flushSync(() => buttons[0]!.click());
assert.equal(host.querySelector("output")!.textContent, "7");
flushSync(() => buttons[1]!.click());
assert.equal(host.querySelector("output")!.textContent, "");
root.unmount();
window.close();
const request: TableRequest = {
  columnFilters: [
    { id: "tree", value: ["1", "11"] },
    { id: "tracks", value: { groups: [{ conditions: [{ column: "track", operator: "equals", value: 12 }] }] } },
    { id: "track", value: [12] },
  ],
  columnFilterFns: { tree: "inArray", tracks: "hasAny", track: "inArray" },
};
const data = [row, { ...row, style: 13 }, { ...row, tracks: [] }, { ...row, track: 3 }];
assert.deepEqual(runClientQuery(data, columns, request).rows, [row]);
const controller = new AbortController();
// 앱의 SDK 대신 요청을 읽고 가상 응답을 돌려준다.
const queryFn = async (input: TableRequest, { signal }: { signal: AbortSignal }): Promise<TableResponse<Row>> => {
  const { tree, ...ops } = input.columnFilterFns!;
  const body = {
    ...input, columnFilterFns: { ...ops, genre: tree, style: tree },
    columnFilters: input.columnFilters!.flatMap(f => f.id === "tree" ? split(f.value) : [f]),
  };
  const query = JSON.stringify(body);
  assert.equal(signal, controller.signal);
  assert.deepEqual(JSON.parse(query).columnFilters.slice(0, 2), [{ id: "genre", value: ["1"] }, { id: "style", value: ["11"] }]);
  return { data: [row], meta: { total_count: 1 } };
};
// 표의 getRows 자리에 그대로 들어간다
const getRows: GetRows<Row> = queryFn;
void getRows;
const response = await queryFn(request, { signal: controller.signal });
assert.equal(response.meta?.total_count, 1);
assert.deepEqual(response.data, [row]);
