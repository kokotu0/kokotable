import { useMemo } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Box, Button, Chip, Stack, Typography } from "#story-controls";
import type { FilterOperator, KokoTableInstance, TableColumnDefs, TableInitial } from "kokotable";
import { defineColumns, cascade } from "kokotable";
import { KokoTable, useKokoTable } from "#kit";
import { purchaseColumns, schedules } from "../demo-site/src/examples/filters-structured/purchase-schedule.example";
import { categoryRows, MAJOR, MINOR, type CategoryRow } from "./data.categories";
import { makeAdvancedColumns, makeRows, type SalesRow } from "./data";

/**
 * 표 안의 필터 — 입력이 요청(`table.request`)에 어떤 모양으로 실리는지 본다.
 * 표 없이 입력 하나만 그리는 모습은 "헤드리스/필터 입력"(FilterInputs.stories.tsx).
 */
const meta: Meta = { title: "필터/입력" };
export default meta;

type Story = StoryObj;

const purchases = schedules.map((dates, index) => ({ ...dates, order_no: `ORD-2025031${index}-0000${index + 1}` }));

function PurchaseDay() {
  const table = useKokoTable({ rows: purchases, columns: purchaseColumns, initial: { filters: { plan_from: "2025-03-10" } } });
  return <KokoTable table={table} title="응용 예제 · 예정 또는 실제 기간에 조회일이 포함된 주문" />;
}

export const 일정: Story = {
  render: () => <PurchaseDay />,
};

// ─────────────────────────────────────────────────────────────
// 검색 상태와 결합 — 입력이 요청(`table.request`)에 어떤 모양으로 실리는지 본다
// ─────────────────────────────────────────────────────────────

const rows = makeRows();

function RequestJson({ table }: { table: KokoTableInstance<SalesRow> }) {
  const columnFilters = table.request.columnFilters ?? [];
  const columnFilterFns = table.request.columnFilterFns ?? {};
  const used: Record<string, string> = {};
  for (const f of columnFilters) used[f.id] = columnFilterFns[f.id] ?? "?";
  return (
    <Box component="pre" sx={{ fontSize: 12, m: 0, p: 1, bgcolor: "action.hover", borderRadius: 1, overflowX: "auto" }}>
      {`request.columnFilters   = ${JSON.stringify(columnFilters)}\nrequest.columnFilterFns = ${JSON.stringify(used)} (사용 중인 컬럼만 표시)`}
    </Box>
  );
}

/** 입력칸에 보이는 값(아직 '검색' 전) — `table.filters.values` */
function DraftJson({ values }: { values: Readonly<Record<string, unknown>> }) {
  return (
    <Box component="pre" sx={{ fontSize: 12, m: 0, p: 1, bgcolor: "action.hover", borderRadius: 1, overflowX: "auto" }}>
      {`filters.values = ${JSON.stringify(values)}`}
    </Box>
  );
}

function useClientTable(columns: TableColumnDefs<SalesRow>, initial?: TableInitial<SalesRow>, data: SalesRow[] = rows) {
  return useKokoTable<SalesRow>({ rows: data, columns, initial: { pageSize: 8, ...initial } });
}

function Guide({ children }: { children: React.ReactNode }) {
  return <Typography variant="body2" color="text.secondary">{children}</Typography>;
}

/** 관계 필터 — hasAny 로 조건 묶음을 편집하면 결과 행 수가 바뀐다 */
export const 관계_hasAny_조건그룹: Story = {
  render: () => {
    const columns = useMemo(() => makeAdvancedColumns(), []);
    const table = useClientTable(columns, {
      filters: { items: { groups: [{ conditions: [{ column: "name", operator: "equals", value: "볼트" }] }] } },
    });
    return (
      <Stack spacing={1.5} sx={{ p: 3 }}>
        <Guide>
          확인: 품목(1:N) 필터. 다른 필드와 같은 <b>한 줄</b>(연산자 아이콘 · 요약 칸 · 편집 버튼) 이고, 조건 묶음 편집기는 팝오버에서 열린다 —
          조건을 아무리 쌓아도 그리드 칸이 늘어나지 않는다. 그룹 안은 AND(같은 자식 행이 모두 만족), 그룹 사이는 hasAny 면 OR · hasAll 이면 AND.
          "볼트" 조건으로 {rows.length}행 중 {table.total}행. 두 번째 묶음에 "수량 &gt; 5" 를 넣거나 연산자를 hasAll 로 바꿔 검색하면 행 수가 달라진다.
          하위 컬럼을 바꾸면 연산자·값이 그 타입 기본으로 초기화된다 — 품목명(string) 은 "포함", 수량(number) 은 비교 연산 + 0, 단위(select) 는 선택지.
        </Guide>
        <Chip size="small" color="primary" sx={{ alignSelf: "flex-start" }} label={`적용 결과: ${table.total}행 / 전체 ${rows.length}행`} />
        <RequestJson table={table} />
        <KokoTable table={table} title="품목 조건 묶음" />
      </Stack>
    );
  },
};

/** hasChild / hasNotChild — 값 없는 연산자는 입력창이 사라지고 요청에 `true` 가 실린다 */
export const 관계_hasChild_값없음: Story = {
  render: () => {
    const columns = useMemo(() => defineColumns<SalesRow>([
      ...makeAdvancedColumns().filter((c) => c.id !== "items"),
      {
        type: "relation",
        key: "items", header: "품목",
        fields: [{ key: "name", header: "품목명", type: "text" }, { key: "quantity", header: "수량", type: "number" }],
        cell: ({ row }) => row.items.length ? row.items.map((i) => i.name).join(", ") : "(품목 없음)",
      },
    ]), []);
    // 절반은 품목을 비워 hasChild / hasNotChild 가 갈리게 한다
    const mixed = useMemo(() => rows.map((r, i) => (i % 2 ? { ...r, items: [] } : r)), []);
    const table = useClientTable(columns, undefined, mixed);
    // 연산자 맵에는 열의 기본(hasAny)과 다른 것만 있다
    const operator = table.filters.operators.items ?? "hasAny";
    return (
      <Stack spacing={1.5} sx={{ p: 3 }}>
        <Guide>
          확인: 품목 필터의 연산자 메뉴(또는 아래 단추)에서 hasChild(자식이 있는 행만) 로 바꾸면 요약 칸에 "자식이 있는 행만" 만 남고 편집 버튼이 사라진다. 검색하면 요청에
          `{"{ id: 'items', value: true }"}` + `columnFilterFns.items = 'hasChild'` 가 실린다. 값을 안 넣어도 항목이 지워지지 않는다.
          hasNotChild 는 품목이 빈 행만 남긴다. 다시 hasAny 로 돌리면 남아 있던 `true` 가 지워진다.
        </Guide>
        <Stack direction="row" spacing={1}>
          {(["hasAny", "hasAll", "hasChild", "hasNotChild"] as FilterOperator[]).map((op) => (
            <Button
              key={op} size="small" variant={operator === op ? "contained" : "outlined"}
              onClick={() => table.filters.set("items", op === "hasChild" || op === "hasNotChild" ? true : undefined, op)}
            >{op}</Button>
          ))}
        </Stack>
        <Chip size="small" color="primary" sx={{ alignSelf: "flex-start" }} label={`적용 결과: ${table.total}행 / 전체 ${mixed.length}행 (품목 있는 행 ${mixed.filter((r) => r.items.length).length})`} />
        <RequestJson table={table} />
        <KokoTable table={table} title="품목 유무" />
      </Stack>
    );
  },
};

/** dateFilterMode — 월/분기/년 선택 UI 가 `[start, end]` 를 채운다 */
export const 날짜_월분기년: Story = {
  render: () => {
    const columns = useMemo(() => defineColumns<SalesRow>([
      { type: "text", key: "customer", header: "거래처" },
      { type: "date", key: "ordered_at", header: "주문일 (month)", withTime: true, filter: { dateMode: "month" } },
      { type: "date", key: "planned_process_date", header: "예정 시작 (quarter)", filter: { dateMode: "quarter" } },
      { type: "date", key: "planned_finish_date", header: "예정 종료 (year)", filter: { dateMode: "year" } },
      { type: "date", key: "actual_process_date", header: "실제 시작 (기본 range)" },
    ]), []);
    const table = useClientTable(columns);
    return (
      <Stack spacing={1.5} sx={{ p: 3 }}>
        <Guide>
          확인: `filter.dateMode` 가 month·quarter·year 인 컬럼은 날짜 두 칸 대신 연도 + 월/분기 Select 가 뜬다(연도만이면 그 해 전체).
          고르면 값이 `["2025-01-01", "2025-01-31"]` 처럼 기간 경계 날짜로 채워져 서버 `betweenInclusive` 와 같은 모양이다. 마지막 컬럼은 비교용 기본 range.
          데이터는 2025년 1~6월에 몰려 있다.
        </Guide>
        <Chip size="small" color="primary" sx={{ alignSelf: "flex-start" }} label={`적용 결과: ${table.total}행 / 전체 ${rows.length}행`} />
        <RequestJson table={table} />
        <KokoTable table={table} title="월 · 분기 · 연도" filterProps={{ direction: "grid", gridCols: { xs: 1, sm: 2, md: 3, lg: 3, xl: 6 } }} />
      </Stack>
    );
  },
};

export const 캐스케이드_종속: Story = {
  render: () => {
    const columns = useMemo(() => defineColumns<CategoryRow>([
      { type: "number", key: "idx", header: "상품번호", filter: false },
      { type: "text", key: "name", header: "상품" },
      {
        type: "number", key: "major", header: "대분류", filter: "multiSelect",
        options: MAJOR.map(({ idx, name }) => ({ value: idx, label: name })),
      },
      {
        type: "number", key: "minor", header: "중분류", filter: "multiSelect",
        options: cascade({
          dependsOn: "major",
          items: MINOR.map(({ idx, name, parentIdx }) => ({
            value: idx, parent: parentIdx, label: `${MAJOR.find((m) => m.idx === parentIdx)!.name} > ${name}`,
          })),
        }),
      },
    ]), []);
    const table = useKokoTable<CategoryRow>({ rows: categoryRows, columns, initial: { pageSize: 10 } });
    return (
      <Stack spacing={1.5} sx={{ p: 3 }}>
        <Guide>
          확인: 중분류는 `dependsOn: "major"` 종속 필터다. 대분류를 고르기 전엔 중분류 선택지가 "전체" 만이고, 식품을 고르면 과일·채소·육류만 남는다
          (라벨은 "식품 &gt; 과일" 체인). 식품 → 과일을 고른 뒤 대분류를 가전으로 바꾸면 무효해진 중분류 값이 **즉시** 지워진다(아래 입력값 참고).
        </Guide>
        <DraftJson values={table.filters.values} />
        <Chip size="small" color="primary" sx={{ alignSelf: "flex-start" }} label={`적용 결과: ${table.total}행 / 전체 ${categoryRows.length}행`} />
        <KokoTable table={table} title="종속 목록" filterProps={{ direction: "grid", gridCols: { xs: 1, sm: 2, md: 3, lg: 3, xl: 3 } }} />
      </Stack>
    );
  },
};

/** 단일 select 값도 요청에서는 배열로 감싸진다 — 서버 ListFilter 가 스칼라를 글자 단위로 쪼개는 사고를 막는다 */
export const enum_단일_요청모양: Story = {
  render: () => {
    const columns = useMemo(() => defineColumns<SalesRow>([
      { type: "text", key: "customer", header: "거래처" },
      { type: "text", key: "status", header: "상태 (단일 select)", options: ["대기", "진행", "완료", "취소"] },
      { type: "text", key: "region", header: "지역 (multiSelect)", options: ["서울", "부산", "대구", "광주"], filter: "multiSelect" },
      { type: "boolean", key: "active", header: "사용 (boolean)" },
    ]), []);
    const table = useClientTable(columns);
    return (
      <Stack spacing={1.5} sx={{ p: 3 }}>
        <Guide>
          확인: 상태(단일 select)에서 "완료" 하나를 고르면 입력값은 문자열 `"완료"` 지만 검색 후 `request.columnFilters` 에는 `["완료"]` 로 감싸져 실린다
          (연산자 `inArray`). 다중 선택도 같은 규칙이다. 불리언(사용)은 배열로 감싸지 않고 `"true"` 그대로 실린다. "(비어 있음)" 을 고르면 센티널도 배열 원소로 유지된다.
        </Guide>
        <DraftJson values={table.filters.values} />
        <RequestJson table={table} />
        <Chip size="small" color="primary" sx={{ alignSelf: "flex-start" }} label={`적용 결과: ${table.total}행 / 전체 ${rows.length}행`} />
        <KokoTable table={table} title="목록 값의 요청 모양" filterProps={{ direction: "grid", gridCols: { xs: 1, sm: 2, md: 4, lg: 4, xl: 4 } }} />
      </Stack>
    );
  },
};

// ── 키 큰 필터의 요약 배치 ──

function CompactGridScreen() {
  const columns = useMemo(() => makeAdvancedColumns(), []);
  const table = useClientTable(columns);
  return (
    <Stack spacing={2} sx={{ p: 2 }}>
      <Typography variant="caption" color="text.secondary">
        그리드에서 품목(관계)·구성(선형) 필터는 요약 한 줄만 자리에 두고, 누르면 팝오버에 편집기가 열립니다 — 한 칸이 높아져 줄 전체가 밀리지 않습니다.
        다른 필터도 한 줄로 접으려면 해당 열에 <code>filter.layout: "compact"</code>를 지정하세요.
      </Typography>
      <DraftJson values={table.filters.values} />
      <KokoTable table={table} title="키 큰 필터" filterProps={{ direction: "grid" }} />
    </Stack>
  );
}

/** 요약 한 줄 + 팝오버 — 관계·선형 필터의 그리드 배치 */
export const 키_큰_필터_요약_팝오버: Story = {
  render: () => <CompactGridScreen />,
  parameters: { docs: { description: { story: "그리드의 관계·선형 필터는 요약 한 줄이고 편집은 팝오버에서 한다." } } },
};
