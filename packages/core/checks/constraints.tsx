/**
 * 타입 레벨 검증 — 설계 조건이 실제로 성립하는지 컴파일러로 확인한다.
 * 런타임 코드가 아니다 (일부 훅은 declare). dist 에 포함되지 않는다.
 */
import type { KokoColumnInput, TableColumnDefs, PresetStore, TablePreset, Path } from "../src";
import type { FilterField, TableColumnDef, ColumnMeta, HeaderProp, AnyFilterSource, AnyContentSource, AnyPaginationSource, AnySortSource, AggRenderFn, FilterKindValue, FilterKindOperator, FilterSpecOf, FilterSpecOfId, FilterKind, ColumnKey, ValueOfKey } from "../src/engine";
import { cascade, customOf, defineColumns, usePresets, createMemoryPresetStore, defineFilterKind, type TableRowContext as RowCtx } from "../src";
import { useTableSearch, useTableData, useDataTable, useUrlSync, filterSpec, numberKind, textKind, dateKind, enumKind } from "../src/engine";
import { tableOptions as defineRowTable } from "../src/definition/types";
import { deriveOperators, columnMetaOf, paginationSource, contentSource } from "../src/engine";

interface SalesRow {
  idx: number;
  customer_name: string;
  amount: number;
  status: string;
  ordered_at: string;
}

// ─────────────────────────────────────────────────────────────
// 세 구역은 모두 table 도, search/data 도 받는다
// ─────────────────────────────────────────────────────────────
declare function FilterArea(props: {
  source: AnyFilterSource<SalesRow>;
  direction?: "column" | "grid";
}): React.ReactElement;

declare function ContentArea(props: {
  source: AnyContentSource<SalesRow>;
  render?: (row: SalesRow) => React.ReactNode;
}): React.ReactElement;

declare function PaginationArea(props: {
  source: AnyPaginationSource<SalesRow>;
}): React.ReactElement;

/** 정렬은 구역이 아니라 계약 — 헤더 안에서도, 단독 드롭다운으로도 쓴다 */
declare function SortControl(props: {
  source: AnySortSource<SalesRow>;
}): React.ReactElement;

// ─────────────────────────────────────────────────────────────
// 조건 2 — 사용처에서 커스텀 필터를 쉽게 정의할 수 있는가
// ─────────────────────────────────────────────────────────────
declare function StatusPicker(props: {
  value: string[] | undefined;
  onChange: (v: string[] | undefined) => void;
}): React.ReactElement;

const columns: TableColumnDefs<SalesRow> = [
  { id: "customer_name", header: "거래처", filter: { variant: "text" } },
  {
    id: "amount",
    header: "금액",
    filter: { variant: "number", operators: ["between", "greaterThan", "isEmpty"] },
  },
  {
    id: "status",
    header: "상태",
    filter: {
      variant: "custom",
      operators: ["inArray", "notInArray"],
      defaultOperator: "inArray",
      applyOnChange: true,
      // table 도 column 인스턴스도 받지 않는다 — 어디서든 같은 코드로 그려진다
      render: (field: FilterField<string[]>) => (
        <StatusPicker value={field.value} onChange={field.onChange} />
      ),
    },
  },
  { id: "ordered_at", header: "주문일", filter: { variant: "date", defaultOperator: "inPeriod" } },
];

// 연산자는 파생값 — useFilterFnsInit 없이 동기적으로 확정된다
const _operators: Record<string, string> = deriveOperators(columns);

// ─────────────────────────────────────────────────────────────
// 조건 1 + 6 — 필터만 두고 결과는 카드로. 테이블 인스턴스 없음
// ─────────────────────────────────────────────────────────────
declare const localRows: SalesRow[];

function CardScreen() {
  const search = useTableSearch<SalesRow>({ columns });
  const data = useTableData<SalesRow>({
    columns,
    request: search.request,
    data: localRows,
    mode: "client", // 조건 6 — client 모드
  });
  useUrlSync(search); // 조건 3 — url sync 는 애드온 훅

  // useDataTable 을 호출하지 않는다. 테이블 없이 세 구역이 전부 성립.
  return (
    <>
      <FilterArea source={search} direction="grid" />
      <ContentArea source={contentSource(data)} render={(row) => <div>{row.customer_name}</div>} />
      <PaginationArea source={paginationSource(search, data)} />
      <button onClick={search.apply} disabled={!search.isDirty}>검색</button>
    </>
  );
}

// ─────────────────────────────────────────────────────────────
// 조건 4 — 기존처럼 테이블로 쓰는 경로. 같은 세 컴포넌트를 그대로 쓴다
// ─────────────────────────────────────────────────────────────
function TableScreen() {
  const search = useTableSearch<SalesRow>({
    columns,
    initial: { pagination: { pageIndex: 0, pageSize: 30 } },
  });
  const data = useTableData<SalesRow>({ columns, request: search.request, data: localRows });
  const table = useDataTable<SalesRow>({ columns, search, data });

  // 세 구역 모두 테이블 인스턴스 하나만 받아도 동작한다 (기존 호출부 형태)
  return (
    <>
      <FilterArea source={table} />
      <ContentArea source={table} />
      <PaginationArea source={table} />
      <SortControl source={table} />
      <span>{table.getRowModel().rows.length}</span>
      <span>{table.search.isDirty ? "미적용" : "적용됨"}</span>
    </>
  );
}

// ─────────────────────────────────────────────────────────────
// 조건 5 — 되풀이하는 열은 객체를 돌려주는 함수로 — 타입이 따라오는가
// ─────────────────────────────────────────────────────────────
const money = (p: { key: "amount"; header: HeaderProp }) =>
  ({ type: "number", ...p, cell: { format: { currency: "KRW", decimals: 0 } } }) satisfies KokoColumnInput<SalesRow>;

const _built = defineColumns<SalesRow>([
  money({ key: "amount", header: "금액" }),
  // 앞의 것을 펴서 칸을 더한다
  { ...money({ key: "amount", header: "순금액" }), total: "sum" as const },
  { type: "text", key: "customer_name", header: "거래처", cell: { link: { to: (p) => `/customer/${p.rowIndex}` } } },
]);
// @ts-expect-error — 함수의 인자도 검사한다
money({ key: "status", header: "상태" });

// ─────────────────────────────────────────────────────────────
// 조건 7 — 열의 셀 값 타입 추론 (key 리터럴 → T[K])
// ─────────────────────────────────────────────────────────────
const _mixed: TableColumnDefs<SalesRow> = defineColumns<SalesRow>([
  { type: "number", key: "amount", header: "금액", cell: ({ value, row }) => `${value.toFixed(0)} / ${row.customer_name}` },
  { type: "text", key: "status", header: "상태", cell: ({ value }) => value.trim() },
]);
// @ts-expect-error — number 열의 값은 문자열이 아니다
defineColumns<SalesRow>([{ type: "number", key: "amount", header: "금액", cell: ({ value }) => value.trim() }]);
// @ts-expect-error — 행에 없는 키
defineColumns<SalesRow>([{ type: "text", key: "customer.name", header: "거래처명" }]);

// 만든 열은 `TableColumnDef<T>` 파라미터에도 그대로 들어간다
declare function takesAnyColumn(column: TableColumnDef<SalesRow>): void;
takesAnyColumn(_mixed[0]!);

// ─────────────────────────────────────────────────────────────
// 조건 8 — ColumnMeta 확장 슬롯 · 헤더 규칙 · aggRender 규약
// ─────────────────────────────────────────────────────────────
interface AppMeta { permission: string; exportGroup?: "basic" | "detail" }

const _appColumn: TableColumnDef<SalesRow, number, AppMeta> = {
  id: "amount",
  header: "금액",
  meta: {
    dataType: "number",
    align: "right",
    headerAlign: "center",
    headerTooltip: "부가세 포함",
    custom: { permission: "sales.read", exportGroup: "basic" },
  },
};
// @ts-expect-error — custom 은 Ext 모양이어야 한다
const _badAppColumn: TableColumnDef<SalesRow, number, AppMeta> = { id: "x", meta: { custom: { nope: 1 } } };

const _readBack: string | undefined = columnMetaOf<AppMeta>(_appColumn)?.custom?.permission;
const _readBackViaAccessor: string | undefined = customOf<AppMeta>(_appColumn)?.permission;
const _plainMeta: ColumnMeta | undefined = columnMetaOf(_appColumn);

const _aggRender: AggRenderFn = ({ value, columnId, allAggregates }) =>
  `${columnId}: ${String(value)} / ${Object.keys(allAggregates).length}`;

const _withRule = defineColumns<SalesRow>([
  { type: "text", key: "customer_name", header: { label: "거래처", tooltip: "거래처 정식 명칭" }, align: { cell: "left", header: "center" }, custom: {} },
]);

// ─────────────────────────────────────────────────────────────
// 조건 9 — 검색 debounce 옵션 · 프리셋 저장소 계약
// ─────────────────────────────────────────────────────────────
const debouncedColumns: TableColumnDefs<SalesRow> = [
  { id: "customer_name", header: "거래처", filter: { applyOnChange: true, debounceMs: 300 } },
];

declare const presetStore: PresetStore;
// 서버 API 를 감싼 저장소 — 네 메서드만 있으면 된다 (setDefault 는 선택)
const _minimalStore: PresetStore = {
  list: async (tableKey) => [] as TablePreset[],
  save: async (preset) => ({ ...preset, id: preset.id ?? "1" }),
  remove: async () => {},
};

function PresetScreen() {
  const search = useTableSearch<SalesRow>({
    columns: debouncedColumns, debounceMs: 250, globalFilterApplyOnChange: true,
  });
  const data = useTableData<SalesRow>({ columns: debouncedColumns, request: search.request, data: localRows });
  const table = useDataTable<SalesRow>({ columns: debouncedColumns, search, data });
  const presets = usePresets<SalesRow>({ tableKey: "sales", store: presetStore, table, autoApplyDefault: true });
  const memory = createMemoryPresetStore({ delayMs: 10 });
  void memory;
  return (
    <>
      <span>{search.pendingApply ? "대기" : ""}</span>
      <button onClick={() => void presets.save("이름", { scope: "shared", isDefault: true })}>저장</button>
      <button onClick={() => presets.apply(presets.presets[0]?.id ?? "")}>적용</button>
      <button onClick={() => void presets.setDefault(null)}>기본 해제</button>
    </>
  );
}

// ─────────────────────────────────────────────────────────────
// 조건 10 — 필터 kind (demo-site/docs/extension-design.md 1절 · 6절)
// 값·연산자 타입은 kind 가 정하고 셀 값 타입 V 와 독립이다
// ─────────────────────────────────────────────────────────────
interface MoneyValue { amount: [number | null, number | null]; currency: string }

const moneyKind = defineFilterKind({
  id: "money",
  operators: {
    between: {
      client: (cell, value: MoneyValue) => typeof cell === "number" && (value.amount[0] ?? -Infinity) <= cell && cell <= (value.amount[1] ?? Infinity),
      serialize: (value) => ({ lo: value.amount[0], hi: value.amount[1], currency: value.currency }),
      describe: (value, ctx) => `${ctx.header} ${value.amount[0] ?? "…"} ~ ${value.amount[1] ?? "…"} ${value.currency}`,
    },
    gte: {
      client: (cell, value: MoneyValue) => typeof cell === "number" && cell >= (value.amount[0] ?? -Infinity),
      describe: (value) => `>= ${value.amount[0]} ${value.currency}`,
      wire: "greaterThanOrEqualTo",
    },
  },
  defaultOperator: "between",
  offered: ["between", "gte"],
  dataKind: "number",
  isEmpty: (value) => !value || (value.amount[0] == null && value.amount[1] == null),
  codec: {
    encode: (value) => [value.amount[0], value.amount[1], value.currency],
    decode: (raw): MoneyValue | undefined =>
      Array.isArray(raw) ? { amount: [raw[0] ?? null, raw[1] ?? null], currency: String(raw[2] ?? "KRW") } : undefined,
  },
});

/** 어디에도 등록하지 않는 kind — "등록되지 않은 kind 객체" 검사용 (module augmentation 은 파일 전체에 걸리므로 money 와 분리) */
const pointKind = defineFilterKind({
  id: "point",
  operators: {
    near: {
      client: (cell, value: { x: number; y: number }) => typeof cell === "string" && cell.includes(`${value.x},${value.y}`),
      describe: (value) => `(${value.x}, ${value.y})`,
    },
  },
  defaultOperator: "near",
});

// 값·연산자 타입이 정의에서 추론된다
const _moneyKindValue: FilterKindValue<typeof moneyKind> = { amount: [1, null], currency: "KRW" };
const _moneyOp: FilterKindOperator<typeof moneyKind> = "gte";
// @ts-expect-error — number kind 의 값은 number | [lo, hi] | boolean 이지 문자열이 아니다
const _badNumberValue: FilterKindValue<typeof numberKind> = "abc";
// @ts-expect-error — fuzzy 는 text 연산자다
const _badNumberOp: FilterKindOperator<typeof numberKind> = "fuzzy";

// 내장 kind 는 등록돼 있어 컬럼 리터럴 안에서 곧바로 좁혀진다 (객체·문자열 id 모두)
const kindColumns: TableColumnDefs<SalesRow> = [
  { id: "amount", header: "금액", filter: { kind: numberKind, defaultOperator: "greaterThan", defaultValue: [1000, null] } },
  { id: "amount", header: "금액", filter: { kind: "number", operators: ["between", "isEmpty"], defaultValue: true } },
  { id: "customer_name", header: "거래처", filter: { kind: textKind, defaultOperator: "startsWith", defaultValue: "듀" } },
  { id: "ordered_at", header: "주문일", filter: { kind: dateKind, defaultOperator: "inPeriod", defaultValue: "thisMonth" } },
  { id: "status", header: "상태", filter: { kind: enumKind, variant: "multiSelect", defaultValue: ["완료", "진행"] } },
  // @ts-expect-error — number kind 에 fuzzy 연산자는 없다
  { id: "amount", header: "금액", filter: { kind: numberKind, defaultOperator: "fuzzy" } },
  // @ts-expect-error — number kind 의 값은 문자열이 아니다
  { id: "amount", header: "금액", filter: { kind: numberKind, defaultValue: "abc" } },
  // @ts-expect-error — 문자열 id 로도 같은 검사
  { id: "amount", header: "금액", filter: { kind: "number", defaultOperator: "fuzzy" } },
  // @ts-expect-error — 등록되지 않은 id
  { id: "amount", header: "금액", filter: { kind: "nope" } },
  // @ts-expect-error — variant 경로는 그대로: 백엔드에 없는 연산자(오타)
  { id: "customer_name", header: "거래처", filter: { variant: "text", defaultOperator: "startsWithh" } },
];

// 등록되지 않은 kind 객체 — 인라인은 kind 만, 연산자·기본값은 filterSpec() 으로
const unregisteredColumns: TableColumnDefs<SalesRow> = [
  { id: "customer_name", header: "위치", filter: { kind: pointKind, hidden: false } },
  { id: "customer_name", header: "위치", filter: filterSpec(pointKind, { defaultOperator: "near", defaultValue: { x: 1, y: 2 } }) },
  // @ts-expect-error — 등록하지 않은 kind 객체에 인라인으로 연산자를 줄 수 없다 (좁힐 근거가 없다)
  { id: "customer_name", header: "위치", filter: { kind: pointKind, defaultOperator: "near" } },
];
// @ts-expect-error — filterSpec 은 kind 의 연산자로 검사한다 (미등록 kind 도)
const _badPointSpec = filterSpec(pointKind, { defaultOperator: "far" });
// @ts-expect-error — filterSpec 은 kind 의 연산자로 검사한다
const _badMoneySpec = filterSpec(moneyKind, { defaultOperator: "fuzzy" });
// @ts-expect-error — 값 모양도 검사한다
const _badMoneyValue = filterSpec(moneyKind, { defaultValue: { amount: [1, 2], currency: 1 } });

// 레지스트리 병합 후에는 문자열 id 로 좁혀진다
declare module "../src" {
  interface FilterKindRegistry { money: typeof moneyKind }
}
const registeredMoney: TableColumnDefs<SalesRow> = [
  { id: "amount", header: "금액", filter: { kind: "money", defaultOperator: "gte", defaultValue: { amount: [1000, null], currency: "KRW" } } },
  // 등록 뒤에는 객체를 인라인으로 써도 좁혀진다
  { id: "amount", header: "금액", filter: { kind: moneyKind, defaultOperator: "between" } },
  // @ts-expect-error — money kind 에 fuzzy 는 없다
  { id: "amount", header: "금액", filter: { kind: "money", defaultOperator: "fuzzy" } },
  // @ts-expect-error — currency 는 문자열
  { id: "amount", header: "금액", filter: { kind: "money", defaultValue: { amount: [1, 2], currency: 1 } } },
];
const _moneySpecById: FilterSpecOfId<"money"> = { kind: moneyKind, defaultOperator: "gte" };
const _moneySpec: FilterSpecOf<typeof moneyKind> = {
  kind: moneyKind,
  // render 의 field.value 도 kind 의 값 타입이다
  render: (field) => <span>{field.value?.currency ?? "-"}</span>,
};

// 셀 값 타입 V(number) 와 필터 값 타입(MoneyValue) 이 독립이다
const _independent: TableColumnDef<SalesRow, number> = {
  id: "amount",
  header: "금액",
  cell: ({ getValue }) => getValue().toFixed(0),
  filter: { kind: "money", defaultValue: { amount: [1, null], currency: "KRW" } },
};

// kind 의 타입 파라미터 — Id·값·연산자
const _kindShape: FilterKind<"money", MoneyValue, "between" | "gte"> = moneyKind;

export {
  kindColumns, unregisteredColumns, registeredMoney, _moneyKindValue, _moneyOp, _badNumberValue, _badNumberOp,
  _badMoneySpec, _badMoneyValue, _badPointSpec, _moneySpecById, _moneySpec, _independent, _kindShape,
};

export {
  CardScreen, TableScreen, PresetScreen, _built, _operators,
  _mixed,
  _appColumn, _badAppColumn, _readBack, _plainMeta, _aggRender, _withRule, _minimalStore,
};

// ──────────────────────────────────────────────────────────────────────────
// 컬럼 `key` 자동완성. 후보는 행 타입의 키와 점 경로, 그래도 아무 문자열이 통과한다.
// ──────────────────────────────────────────────────────────────────────────

interface CustomerInfo { id: number; contact: { name: string; team_id: number } }
interface OrderItemRow {
  idx: number;
  item_code: string;
  qty: number | null;
  customer: CustomerInfo;
  tags: string[];
  made_at: Date;
}

{
  type Keys = Path<OrderItemRow>;

  // 1단 키가 후보에 있다
  const topLevel: Keys = "item_code";
  // 점 경로도 후보다
  const nested: Keys = "customer.id";
  const deeper: Keys = "customer.contact.name";
  void topLevel; void nested; void deeper;

  // 배열·Date 는 더 들어가지 않는다 — 그 안의 키는 컬럼 경로가 아니다
  // @ts-expect-error tags 는 배열이라 하위 경로가 없다
  const intoArray: Keys = "tags.length";
  // @ts-expect-error made_at 은 Date 라 하위 경로가 없다
  const intoDate: Keys = "made_at.getTime";
  void intoArray; void intoDate;

  // 행에 없는 문자열도 통과한다 — 표시 전용 열(서버가 접어 보내는 기간 잎)
  const display: ColumnKey<OrderItemRow> = "2026-09-19__views";
  const dynamic: ColumnKey<OrderItemRow> = `${"2026-09-19"}__views`;
  void display; void dynamic;

  // 값 타입이 점 경로로도 풀린다
  const a: ValueOfKey<OrderItemRow, "qty"> = null;
  const b: ValueOfKey<OrderItemRow, "customer.id"> = 3;
  const c: ValueOfKey<OrderItemRow, "customer.contact.name"> = "김";
  const d: ValueOfKey<OrderItemRow, "2026-09-19__views"> = undefined as unknown;
  void a; void b; void c; void d;

  // 열의 셀 값도 같은 타입으로 온다
  void defineColumns<OrderItemRow>([{ type: "number", key: "customer.id", header: "고객", cell: ({ value }) => value.toFixed(0) }]);

  // 행에 없는 이름의 열은 id 와 value 로 만든다
  void defineColumns<OrderItemRow>([{ type: "text", id: "2026-09-19__views", header: "조회수", value: () => null, cell: () => null }]);
}

// ─────────────────────────────────────────────────────────────
// 행의 칸은 정의의 row 하나에 모이고, 행 콜백은 행 자료 T 와 문맥을 받는다
// ─────────────────────────────────────────────────────────────
declare const rowColumns: TableColumnDefs<SalesRow>;
defineRowTable<SalesRow>({
  key: "row-bundle",
  columns: rowColumns,
  row: {
    id: (row, index) => `${row.idx}-${index}`,
    select: { multi: false, can: (row: SalesRow, ctx: RowCtx) => row.status !== "취소" && !ctx.selected, selected: ["1"] },
    detail: { render: (row) => row.customer_name, can: (row, ctx) => ctx.index >= 0 && row.amount > 0 },
    actions: [{ id: "edit", label: "수정", danger: false, onClick: (row) => void row.idx, show: (row) => row.amount > 0 }],
    numbers: { header: "#" },
  },
});
defineRowTable<SalesRow>({
  key: "row-actions-render",
  columns: rowColumns,
  row: { actions: { position: "first", render: (row, ctx) => `${row.idx}:${ctx.id}` } },
});
defineRowTable<SalesRow>({
  key: "row-actions-both",
  columns: rowColumns,
  // @ts-expect-error — 작업 목록과 그리기는 둘 중 하나다
  row: { actions: { items: [], render: () => null } },
});
defineRowTable<SalesRow>({
  key: "row-old-spot",
  columns: rowColumns,
  // @ts-expect-error — 선택은 features 가 아니라 row.select 다
  features: { selection: true },
});
defineRowTable<SalesRow>({
  key: "row-callback-takes-data",
  columns: rowColumns,
  // @ts-expect-error — 행 콜백은 TanStack Row 가 아니라 행 자료를 받는다 (row.original 없음)
  row: { select: { can: (row) => row.original.idx > 0 } },
});
