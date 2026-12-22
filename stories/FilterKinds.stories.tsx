import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  Alert, Box, Chip, Divider, MenuItem, Paper, Stack, TextField, Typography,
} from "#story-controls";
import { defineColumns, defineFilterKind, type TableColumnDefs } from "kokotable";
import { bundleOf, decodeUrlSearchState, encodeUrlSearchState, textKind, type FilterField, type FilterKindValue } from "kokotable/engine";
import { describeFilter, decodeFilterValues, encodeFilterValues } from "kokotable/engine";
import { KokoProvider, KokoTable, useKokoTable } from "#kit";
import { FilterStatusContent } from "../packages/renderers/core/src/view/addons/FilterStatusModal";
import { withEditor } from "../packages/renderers/core/src/view/filter/FilterInput";
import { makeRows, type SalesRow } from "./data";

/**
 * 필터 kind — 소비자가 자기 코드에서 **값·연산자·판정·직렬화·문구·codec·입력** 을 한 덩어리로 정의해
 * 컬럼의 `filter.kind` 에 끼운다. 내장 kind(text·number·date·…) 도 같은 API 로 정의돼 있다.
 * 의미 부분은 core(`defineFilterKind`), 표시 부분은 화면(`editor`) 가 같은 id 로 합친다.
 */
const meta: Meta = { title: "필터/kind 정의하기", parameters: { layout: "fullscreen" } };
export default meta;

type Story = StoryObj;

const rows = makeRows();

function Guide({ children }: { children: React.ReactNode }) {
  return <Alert severity="info" sx={{ "& .MuiAlert-message": { width: "100%" } }}><Typography variant="body2">{children}</Typography></Alert>;
}

function JsonPanel({ title, value, chips }: { title: string; value: unknown; chips?: React.ReactNode }) {
  return (
    <Paper variant="outlined" sx={{ p: 1.5, flex: "1 1 300px", minWidth: 260 }}>
      <Typography variant="subtitle2" gutterBottom>{title}</Typography>
      {chips && <Stack direction="row" spacing={0.5} sx={{ mb: 1, flexWrap: "wrap", gap: 0.5 }}>{chips}</Stack>}
      <Divider sx={{ mb: 1 }} />
      <Box component="pre" sx={{ m: 0, fontSize: 11, lineHeight: 1.45, overflow: "auto", maxHeight: 760 }}>
        {typeof value === "string" ? value : JSON.stringify(value ?? null, null, 2)}
      </Box>
    </Paper>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. 새 kind — 금액 범위 + 통화 (core: 의미 부분)
// ─────────────────────────────────────────────────────────────────────────────

type Currency = "KRW" | "USD";
interface MoneyValue { amount: [number | null, number | null]; currency: Currency }

/** 스토리 데이터는 KRW — USD 는 환율 1,400 으로 환산해 비교한다 (서버가 같은 규칙이라고 가정) */
const RATE: Record<Currency, number> = { KRW: 1, USD: 1400 };
const toKrw = (n: number | null, currency: Currency) => (n == null ? null : n * RATE[currency]);
const fmt = (n: number | null) => (n == null ? "…" : n.toLocaleString("ko-KR"));

const moneyKind = defineFilterKind({
  id: "money",
  dataKind: "number",
  operators: {
    between: {
      client: (cell, value: MoneyValue) => {
        if (typeof cell !== "number") return false;
        const lo = toKrw(value.amount[0], value.currency);
        const hi = toKrw(value.amount[1], value.currency);
        return (lo == null || cell >= lo) && (hi == null || cell <= hi);
      },
      // 서버 값: 통화를 KRW 로 환산한 [lo, hi] — 서버 NumberFilter(betweenInclusive) 가 그대로 받는다
      serialize: (value) => [toKrw(value.amount[0], value.currency), toKrw(value.amount[1], value.currency)],
      wire: "betweenInclusive",
      describe: (value) => `${fmt(value.amount[0])} ~ ${fmt(value.amount[1])} ${value.currency}`,
    },
    gte: {
      client: (cell, value: MoneyValue) => typeof cell === "number" && cell >= (toKrw(value.amount[0], value.currency) ?? -Infinity),
      serialize: (value) => toKrw(value.amount[0], value.currency),
      wire: "greaterThanOrEqualTo",
      describe: (value) => `${fmt(value.amount[0])} ${value.currency} 이상`,
    },
    isEmpty: {
      client: (cell) => cell == null,
      valueless: true,
      describe: () => "비어 있음",
    },
  },
  defaultOperator: "between",
  offered: ["between", "gte", "isEmpty"],
  isEmpty: (value) => !value || (value.amount[0] == null && value.amount[1] == null),
  // URL·프리셋에는 짧은 배열로
  codec: {
    encode: (value) => [value.amount[0], value.amount[1], value.currency],
    decode: (raw): MoneyValue | undefined =>
      Array.isArray(raw) && raw.length === 3
        ? { amount: [raw[0] ?? null, raw[1] ?? null], currency: raw[2] === "USD" ? "USD" : "KRW" }
        : undefined,
  },
});

// 문자열 id(`kind: "money"`)·인라인 객체 모두에서 연산자·값이 좁혀지도록 레지스트리에 병합한다
declare module "kokotable" {
  interface FilterKindRegistry { money: typeof moneyKind }
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. 표시 부분 — editor · chip (mui)
// ─────────────────────────────────────────────────────────────────────────────

function MoneyFilterInput({ field }: { field: FilterField<MoneyValue> }) {
  const value = field.value ?? { amount: [null, null], currency: "KRW" as Currency };
  const commit = (next: MoneyValue) =>
    field.onChange(next.amount[0] == null && next.amount[1] == null ? undefined : next);
  const num = (s: string) => (s.trim() === "" ? null : Number(s));
  const operator = String(field.operator);
  const single = operator === "gte";
  if (operator === "isEmpty") return <Typography variant="body2" color="text.secondary">비어 있는 값만</Typography>;
  return (
    <Stack direction="row" spacing={0.5} alignItems="center">
      <TextField
        select size="small" value={field.operator} sx={{ minWidth: 92 }}
        onChange={(e) => field.onOperatorChange(e.target.value as typeof field.operator)}
        slotProps={{ select: { inputProps: { "aria-label": "연산자" } } }}
      >
        {field.operatorOptions.map((op) => <MenuItem key={op} value={op}>{op}</MenuItem>)}
      </TextField>
      <TextField
        size="small" type="number" placeholder={single ? "이상" : "최소"} value={value.amount[0] ?? ""}
        onChange={(e) => commit({ ...value, amount: [num(e.target.value), value.amount[1]] })} sx={{ width: 110 }}
      />
      {!single && (
        <TextField
          size="small" type="number" placeholder="최대" value={value.amount[1] ?? ""}
          onChange={(e) => commit({ ...value, amount: [value.amount[0], num(e.target.value)] })} sx={{ width: 110 }}
        />
      )}
      <TextField
        select size="small" value={value.currency} sx={{ minWidth: 80 }}
        onChange={(e) => commit({ ...value, currency: e.target.value as Currency })}
        slotProps={{ select: { inputProps: { "aria-label": "통화" } } }}
      >
        <MenuItem value="KRW">KRW</MenuItem>
        <MenuItem value="USD">USD</MenuItem>
      </TextField>
    </Stack>
  );
}

const moneyWithEditor = withEditor(moneyKind, {
  editor: (field) => <MoneyFilterInput field={field} />,
  chip: (value, operator) => (
    <Chip size="small" color="primary" label={`${operator}: ${describeFilter(moneyKind, operator, value)}`} />
  ),
});

// ─────────────────────────────────────────────────────────────────────────────
// 3. 컬럼에 끼우기
// ─────────────────────────────────────────────────────────────────────────────

const MONEY_COLUMNS: TableColumnDefs<SalesRow> = defineColumns<SalesRow>([
  { type: "text", key: "customer", header: "거래처" },
  { type: "text", key: "status", header: "상태", options: ["대기", "진행", "완료", "취소"].map((v) => ({ label: v, value: v })) },
  // 셀 값 타입은 number, 필터 값 타입은 MoneyValue — 둘은 독립이다
  { type: "number", key: "amount", header: "금액", cell: { format: { currency: "KRW" } }, filter: { kind: moneyWithEditor, defaultValue: { amount: [1_000_000, null], currency: "KRW" } } },
  { type: "date", key: "ordered_at", header: "주문일" },
]);

// 인라인 리터럴로도 같다 — 레지스트리에 병합했으므로 연산자·값이 좁혀진다
const _inline: TableColumnDefs<SalesRow> = [
  { id: "amount", header: "금액", filter: { kind: "money", defaultOperator: "gte", defaultValue: { amount: [1, null], currency: "USD" } } },
  { id: "amount", header: "금액", filter: { kind: moneyWithEditor, defaultOperator: "between" } },
];
void _inline;

function MoneyScreen() {
  const columns = MONEY_COLUMNS;
  const table = useKokoTable({ rows, columns, initial: { pageSize: 10 } });
  // 아래 패널은 kind 의 codec · 문구를 들여다보는 것이라 엔진의 검색 상태를 읽는다 — 화면은 KokoTable 이 그린다
  const search = bundleOf(table).search;

  // URL 왕복 — 저장에는 codec.encode, 읽을 때는 codec.decode 를 거친다
  const encoded = encodeUrlSearchState({
    ...search.params,
    columnFilters: encodeFilterValues(columns, search.params.columnFilters),
  });
  const readBack = decodeUrlSearchState(encoded);
  const decoded = readBack ? decodeFilterValues(columns, readBack.columnFilters ?? []) : undefined;
  const moneyValue = search.params.columnFilters.find((f) => f.id === "amount")?.value as FilterKindValue<typeof moneyKind> | undefined;
  const chip = moneyValue ? moneyWithEditor.chip?.(moneyValue, search.operators.amount as "between") : null;

  return (
    <Stack spacing={2} sx={{ p: 2 }}>
      <Guide>
        <b>money</b> kind — 값 <code>{"{ amount: [lo, hi], currency }"}</code>, 연산자 between · gte · isEmpty.
        client 판정은 통화를 KRW 로 환산해 비교하고, <code>serialize</code> 는 서버 NumberFilter 가 받는 <code>[lo, hi]</code> 로,
        <code>wire</code> 는 연산자 이름을 <code>betweenInclusive</code> 로 바꿔 싣는다. 문구·codec·입력·칩도 kind 가 정한다.
      </Guide>
      <KokoTable table={table} filterProps={{ gridCols: { xs: 1, sm: 2, md: 4, lg: 4, xl: 4 } }} />
      <Stack direction="row" spacing={2} sx={{ flexWrap: "wrap", gap: 2 }}>
        <JsonPanel title="요청 (table.request)" value={{ columnFilters: table.request.columnFilters, columnFilterFns: table.request.columnFilterFns }} chips={chip} />
        <Paper variant="outlined" sx={{ p: 1.5, flex: "1 1 300px", minWidth: 260 }}>
          <Typography variant="subtitle2" gutterBottom>필터 상태 모달 문구 (describe)</Typography>
          <Divider sx={{ mb: 1 }} />
          <FilterStatusContent search={search} showImmediate={false} />
        </Paper>
        <JsonPanel
          title="URL 왕복 (codec.encode → tp= → codec.decode)"
          value={{ encodedFilters: encodeFilterValues(columns, search.params.columnFilters), tp: encoded, decoded }}
        />
      </Stack>
    </Stack>
  );
}

export const 새_kind_money: Story = { render: () => <MoneyScreen /> };

// ─────────────────────────────────────────────────────────────────────────────
// 내장 kind 의 입력 교체
// ─────────────────────────────────────────────────────────────────────────────

function PlainTextInput({ field }: { field: FilterField<any> }) {
  return (
    <TextField
      size="small" fullWidth placeholder={`${String(field.header)} 검색 (교체된 입력)`}
      value={typeof field.value === "string" ? field.value : ""}
      onChange={(e) => field.onChange(e.target.value === "" ? undefined : e.target.value)}
      slotProps={{ input: { sx: { bgcolor: "warning.50" } } }}
    />
  );
}

const replacedText = withEditor(textKind, { editor: (field) => <PlainTextInput field={field} /> });

const REPLACE_COLUMNS: TableColumnDefs<SalesRow> = defineColumns<SalesRow>([
  // 컬럼 단위: kind 객체에 editor 를 붙여 끼운다 (Provider 보다 아래, filter.render 보다 위)
  { type: "text", key: "customer", header: "거래처", filter: { kind: replacedText } },
  // 이 컬럼은 내장 text kind 그대로 — Provider 가 text 입력을 바꾸면 여기가 바뀐다
  { type: "text", key: "memo", header: "메모" },
  { type: "number", key: "amount", header: "금액" },
]);

function ReplaceScreen({ viaProvider }: { viaProvider: boolean }) {
  const table = useKokoTable({ rows, columns: REPLACE_COLUMNS, initial: { pageSize: 10 } });
  const screen = (
    <Stack spacing={2} sx={{ p: 2 }}>
      <Guide>
        입력 우선순위: <code>filter.render</code> → <code>Provider.filterKinds[id].editor</code> → <code>Provider.filterInputs[variant]</code> →
        <code>kind.editor</code> → 내장 기본 입력. 거래처는 컬럼 단위 <code>replacedText.editor</code>,
        메모는 {viaProvider ? "Provider 가 text kind 의 editor 를 교체한 것" : "내장 그대로"}. 판정·직렬화는 그대로 text kind 다.
      </Guide>
      <KokoTable table={table} filterProps={{ gridCols: { xs: 1, sm: 3, md: 3, lg: 3, xl: 3 } }} />
    </Stack>
  );
  if (!viaProvider) return screen;
  // Provider 가 text kind 의 editor 를 교체한다 — 판정·직렬화·문구는 그대로 text kind
  return (
    <KokoProvider filterKinds={{ text: replacedText }}>
      {screen}
    </KokoProvider>
  );
}

export const 내장_kind_교체: Story = {
  render: () => {
    const [viaProvider, setViaProvider] = useState(true);
    return (
      <Box>
        <Stack direction="row" spacing={1} sx={{ px: 2, pt: 2 }}>
          <Chip label="Provider 로 교체" color={viaProvider ? "primary" : "default"} onClick={() => setViaProvider(true)} />
          <Chip label="컬럼 단위만" color={!viaProvider ? "primary" : "default"} onClick={() => setViaProvider(false)} />
        </Stack>
        <ReplaceScreen viaProvider={viaProvider} />
      </Box>
    );
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// 타입 좁힘
// ─────────────────────────────────────────────────────────────────────────────

const TYPE_EXAMPLES = `// packages/core/checks/constraints.tsx — 컴파일러가 잡는 것
import { defineFilterKind, filterSpec, numberKind, type FilterKindValue } from "kokotable";

// 값·연산자 타입은 operators 에서 추론된다
const moneyKind = defineFilterKind({
  id: "money",
  operators: {
    between: { client: (cell, value: MoneyValue) => …, describe: (v) => … },
    gte:     { client: (cell, value: MoneyValue) => …, describe: (v) => …, wire: "greaterThanOrEqualTo" },
  },
  defaultOperator: "between",
});
type V = FilterKindValue<typeof moneyKind>;          // MoneyValue

// 내장 kind 는 이미 등록돼 있어 컬럼 리터럴에서 바로 좁혀진다
{ id: "amount", filter: { kind: numberKind, defaultOperator: "fuzzy" } }   // 오류: fuzzy 는 text 연산자
{ id: "amount", filter: { kind: numberKind, defaultValue: "abc" } }         // 오류: number kind 의 값이 아니다
{ id: "amount", filter: { kind: "number", operators: ["between", "isEmpty"] } }  // OK (문자열 id)

// 등록하지 않은 kind 객체 — 인라인은 kind 만, 연산자·기본값은 제네릭 자리에서
{ id: "amount", filter: { kind: moneyKind, defaultOperator: "gte" } }       // 오류: 좁힐 근거가 없다
{ id: "amount", filter: filterSpec(moneyKind, { defaultOperator: "gte" }) } // OK
{ type: "number", key: "amount", filter: { kind: moneyKind, defaultOperator: "gte" } }  // OK (defineColumns 객체)
filterSpec(moneyKind, { defaultOperator: "fuzzy" })                        // 오류

// 레지스트리에 병합하면 문자열 id 와 인라인 객체 모두 좁혀진다
declare module "kokotable" { interface FilterKindRegistry { money: typeof moneyKind } }
{ id: "amount", filter: { kind: "money", defaultOperator: "gte" } }         // OK
{ id: "amount", filter: { kind: "money", defaultOperator: "fuzzy" } }       // 오류
{ id: "amount", filter: { kind: "money", defaultValue: { amount: [1, 2], currency: 1 } } }  // 오류: currency 는 문자열
{ id: "amount", filter: { kind: "nope" } }                                  // 오류: 등록되지 않은 id

// 셀 값 타입 V 와 필터 값 타입은 독립이다
const col: TableColumnDef<SalesRow, number> = {
  id: "amount", cell: ({ getValue }) => getValue().toFixed(0),
  filter: { kind: "money", defaultValue: { amount: [1, null], currency: "KRW" } },
};`;

export const 타입_좁힘: Story = {
  render: () => (
    <Stack spacing={2} sx={{ p: 2 }}>
      <Guide>
        정의 함수가 값·연산자 타입을 돌려주고 컬럼 정의가 그 타입으로 좁혀진다. 아래는 <code>packages/core/checks/constraints.tsx</code> 가
        <code>@ts-expect-error</code> 로 고정해 둔 예 — 틀린 연산자·값은 컴파일 에러다.
      </Guide>
      <JsonPanel title="컴파일 에러 예시" value={TYPE_EXAMPLES} />
    </Stack>
  ),
};
