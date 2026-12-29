# API 참조 — `kokotable`

`kokotable`에서 가져오는 이름 112개를 이름마다 한 절씩 적었습니다. 절마다 시그니처, 인자, 반환값, 속성이 있습니다. 이름과 한 줄 설명만 훑으려면 [API 목록](api.md#kokotable)을 보세요.

표를 선언하는 데 쓰는 이름입니다. 표 훅(`useKokoTable` — `rows` 면 클라이언트, `getRows` 면 서버) · 피벗 훅(`usePivot`), 열 정의(`defineColumns`), 옵션 · 표 객체 타입, 계약 타입, 확장(`defineAggregation` · `defineFilterKind` · `defineExportFormatter`), 프리셋, 내보내기가 여기 있습니다. 안내: [컬럼 정의](column-definition.md) · [셀 정의](cell-definition.md) · [행 다루기](guides/rows.md) · [핵심 개념](concepts.md).

**읽는 법.** 타입은 소스에 적힌 그대로 옮겨 제네릭과 overload가 남아 있고, 상속한 속성은 이 타입에 적용된 타입 인자로 보입니다. 기본값 칸에 값이 있으면 JSDoc `@default`나 인자 초깃값입니다. `없음`은 기본값이 없다고 적힌 것, `미기재`는 기본 동작이 문서에 없는 것, `해당 없음 (필수)`는 꼭 넘겨야 하는 속성·인자입니다. Provider나 앱 기본값을 주면 여기 적힌 내장값보다 그 값이 먼저입니다.

하려는 일에서 출발하려면 [작업별 핵심 API](api.md#작업별-핵심-api)를 보세요. 다른 진입점에서 먼저 내보낸 이름은 그 진입점의 절로 연결합니다. 이 글은 `npm run api:surface`가 코드의 타입과 JSDoc에서 만들므로, 고칠 내용은 소스의 JSDoc에 적습니다.

## 전체 참조

### `AggregationDef`

타입 · `packages/core/src/grouping/aggregate.ts` · 안내: [확장 계약 설계 › 집계 함수](extension-design.md#집계-함수)

집계 정의 — 설계 문서 4절. core 가 계산·적용 조건·라벨을 알고, mui 는 같은 id 로 칩·아이콘을 붙인다.

- `applies(dataType)` — 어떤 컬럼 타입에 후보로 뜨는가 (`AggregationChips`·그룹 행 칩)
- `compute(values, ctx)` — 클라이언트 모드 계산. NULL 은 SQL 처럼 무시하는 것이 규약
- `server` — 백엔드가 계산할 수 있으면 true. 서버 그룹핑 화면은 이것만 고르게 한다
- `inheritFormat` — 결과를 열의 표기(통화 · 단위 · 날짜 …)로 찍는다
- `format` — 칩에 찍을 문자열 (미지정 시 숫자 규칙: 정수 천 단위, 소수 2자리)

```ts
interface AggregationDef
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `id` | `AggregationId` | 해당 없음 (필수) | 항목을 구분하는 ID. |
| `label` | `string` | 해당 없음 (필수) | 화면에 표시할 이름. |
| `shortLabel` | `string` | 해당 없음 (필수) | 좁은 공간에 표시할 짧은 이름. |
| `applies` | `(dataType?: ColumnDataType) => boolean` | 해당 없음 (필수) | 이 데이터 타입에 집계를 제공할 수 있는지 판정한다. |
| `compute` | `(values: unknown[], ctx: AggregateContext) => unknown` | 해당 없음 (필수) | 값 목록과 집계 문맥으로 결과를 계산한다. |
| `server?` | `boolean` | 미기재 | 서버에서도 지원하는 집계인지 여부. |
| `inheritFormat?` | `boolean` | 미기재 | 결과가 열의 값과 같은 단위인가 — 참이면 열의 표기(통화 · 단위 · 소수 자릿수 · 날짜 · 선택지 라벨)로 보여 준다. 합계 · 최대 · 분위수처럼 금액에서 금액이 나오는 함수에 켠다. 개수 · 비율처럼 단위가 바뀌면 두지 않는다. `format` 이 있으면 그쪽을 쓴다. |
| `format?` | `(value: unknown, locale?: string) => string` | 미기재 | 집계 결과를 표시 문자열로 바꾼다. `locale` 은 표의 숫자 로캘(없으면 앱 기본). |

관련: [`AggregationId`](api-kokotable.md#aggregationid) · [`ColumnDataType`](api-engine.md#columndatatype) · [`AggregateContext`](api-engine.md#aggregatecontext)

### `AggregationId`

타입 · `packages/core/src/grouping/aggregate.ts`

집계 함수 id — 내장 키는 자동완성되고, 레지스트리에 등록한 사용자 집계(`p90` 등)는 문자열로 들어온다.
명세(`AggregationSpec`)·결과(`AggregateResult`)·칩은 이 타입을 쓴다.

```ts
type AggregationId = AggFnKey | (string & {});
```

관련: [`AggFnKey`](api-engine.md#aggfnkey)

### `ApplyMode`

타입 · `packages/core/src/options/types.ts`

필터를 입력 즉시 걸지, '검색' 버튼으로 걸지

```ts
type ApplyMode = "instant" | "button";
```

### `CONTRACT_VERSION`

값 · `packages/core/src/contract.ts` · 안내: [Python 백엔드 API › 상한과 설정](guides/backend-python-api.md#상한과-설정)

백엔드 계약 버전.

프론트는 백엔드 코드를 직접 쓰지 않는다. 서버 모드를 켰을 때 wire 계약
(`TableRequest`/`TableResponse`)으로만 호환을 보증하며, 그 계약은 이 패키지에 실린
`contract/table-request.schema.json`(백엔드 pydantic `TableRequest` 에서 생성, `kokotable/contract/table-request.schema.json`) 이다.
백엔드 패키지 `kokotable-server` 의 `CONTRACT_VERSION` 과 같은 값이어야 하고,
계약이 바뀔 때만 가운데 수를 올린다. 패키지의 릴리스 번호와는 따로 간다(기준은 CHANGELOG.md 의 "버전 번호의 뜻").

```ts
const CONTRACT_VERSION: "0.102.0"
```

### `CellErrors`

타입 · `packages/core/src/options/types.ts` · 안내: [편집 › 서버 검증 오류를 셀에 붙이기](guides/editing.md#서버-검증-오류를-셀에-붙이기)

칸 오류 — 행 id → 열 id → 문구. 키가 행 id 라 정렬하거나 쪽을 넘겨도 오류가 그 행에 붙는다

```ts
type CellErrors = Readonly<Record<string, Readonly<Record<string, string>>>>;
```

### `CellProp`

타입 · `packages/core/src/columns/props.ts`

셀 쪽 칸 — 셀 정의가 정한다. `cell` 은 렌더러 함수이거나 칸이 보이는 법을 모은 묶음.
숫자 표기 `format` 은 숫자 열(`D = "number"`)만 받는다.

```ts
type CellProp<T extends RowData, V = unknown, D extends ColumnType = ColumnType> =
  | CellRender<T, V>
  | ([D] extends ["number"] ? CellSpec<T, V> : Omit<CellSpec<T, V>, "format"> & { format?: undefined });
```

관련: [`ColumnType`](api-kokotable.md#columntype) · [`CellRender`](api-engine.md#cellrender) · [`CellSpec`](api-engine.md#cellspec)

### `CellRenderProps`

타입 · `packages/core/src/columns/cellDecor.ts`

셀 렌더러가 받는 값 — table·row 인스턴스가 아니라 순수 값이다. `V` 는 셀 값 타입(기본 `unknown`)

```ts
interface CellRenderProps<T extends RowData, V = unknown>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `V` | 해당 없음 (필수) | 셀에서 읽은 값. |
| `row` | `T` | 해당 없음 (필수) | 셀에 해당하는 원본 행. 그룹 이름을 그릴 때는 묶은 열의 값만 있다 — 다른 칸을 읽으면 그 이름은 `renderedValue` 로 보인다. |
| `rowIndex` | `number` | 해당 없음 (필수) | 행의 0부터 시작하는 인덱스. |
| `columnId` | `string` | 해당 없음 (필수) | 대상 열의 ID. |
| `renderedValue` | `ReactNode` | 해당 없음 (필수) | 라벨과 포맷을 거친 글자 — 감싸기만 하는 렌더러는 이것을 그대로 쓴다 |

### `ColumnCustom`

타입 · `packages/core/src/columns/read.ts` · 안내: [열 정의 › 앱에서만 쓰는 정보 — custom](column-definition.md#앱에서만-쓰는-정보--custom)

앱이 열에 싣는 자기 칸(`custom`)의 타입 — 라이브러리는 비워 두고 앱이 한 곳에서 모듈 보강으로 채운다:

```ts
import "kokotable"; // 이 줄이 있어야 보강이 된다 — 없으면 선언 파일이 모듈을 통째로 대신해 export 가 사라진다
declare module "kokotable" { interface ColumnCustom { exportWidth?: number } }
```

그러면 쓰는 쪽(`custom` 칸)과 읽는 쪽(`customOf`)이 같은 선언 하나로 검사된다. 비어 있는 동안은 아무 객체나 받는다.

```ts
interface ColumnCustom
```

### `ColumnType`

타입 · `packages/core/src/columns/props.ts`

열 종류 — 값을 읽는 일곱과 그리기만 하는 `display`

```ts
type ColumnType =
  | "text" | "number" | "date" | "boolean"
  | "relation" | "linear" | "composite"
  | "display";
```

### `EditSpecInput`

타입 · `packages/core/src/columns/props.ts`

열의 `edit` 에 적는 객체 — `enabled` 는 생략하면 true

```ts
type EditSpecInput<T extends RowData> = Omit<EditSpec<T>, "enabled"> & { enabled?: boolean };
```

관련: [`EditSpec`](api-engine.md#editspec)

### `ExportFormatterDef`

타입 · `packages/core/src/addons/exportData.ts` · 안내: [확장 계약 설계 › 내보내기 형식](extension-design.md#내보내기-형식)

export 포맷터 정의. `id` 가 dataType 과 같으면 그 타입 컬럼에 쓰이고,
`when(column)` 을 주면 타입과 무관하게 조건이 참인 컬럼에 먼저 쓰인다 (등록 순서).

```ts
interface ExportFormatterDef
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `id` | `ColumnDataType \| (string & {})` | 해당 없음 (필수) | 연결할 데이터 타입 또는 사용자 포맷터 ID. |
| `when?` | `(column: ExportColumn) => boolean` | 미기재 | 이 열에 포맷터를 적용할지 판정한다. |
| `format` | `(value: unknown, column: ExportColumn) => string` | 해당 없음 (필수) | 셀 값과 내보내기 열 정보로 문자열을 만든다. |

관련: [`ColumnDataType`](api-engine.md#columndatatype) · [`ExportColumn`](api-engine.md#exportcolumn)

### `FilterKindRegistry`

타입 · `packages/core/src/filters/filterKind.ts` · 안내: [확장 계약 설계 › 문자열 ID로 등록하기](extension-design.md#문자열-id로-등록하기)

문자열 id → kind 타입 맵. 소비자가 module augmentation 으로 병합한다:

```ts
import "kokotable"; // 이 줄이 있어야 보강이 된다 — 없으면 선언 파일이 모듈을 통째로 대신해 export 가 사라진다
declare module "kokotable" { interface FilterKindRegistry { money: typeof moneyKind } }
// 이후 filter: { kind: "money", defaultOperator: "gte" } — 틀리면 컴파일 에러
```
내장 kind 는 `BuiltinFilterKindMap` 으로 미리 들어 있다.

```ts
interface FilterKindRegistry extends BuiltinFilterKindMap
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `text` | `FilterKind<"text", TextFilterValue, TextOperator, unknown>` | 해당 없음 (필수) | 문자열 필터의 내장 kind. |
| `number` | `FilterKind<"number", NumberFilterValue, NumberOperator, unknown>` | 해당 없음 (필수) | 숫자 필터의 내장 kind. |
| `date` | `FilterKind<"date", DateFilterValue, DateOperator, unknown>` | 해당 없음 (필수) | 날짜 필터의 내장 kind. |
| `period` | `FilterKind<"period", string, "inPeriod", unknown>` | 해당 없음 (필수) | 상대 기간 필터의 내장 kind. |
| `boolean` | `FilterKind<"boolean", BooleanFilterValue \| BooleanFilterValue[], "equals", unknown>` | 해당 없음 (필수) | 참/거짓 필터의 내장 kind. |
| `enum` | `FilterKind<"enum", EnumFilterValue, EnumOperator, unknown>` | 해당 없음 (필수) | 선택지 필터의 내장 kind. |
| `cascade` | `FilterKind<"cascade", EnumFilterValue, EnumOperator, unknown>` | 해당 없음 (필수) | 계층 선택 필터의 내장 kind. |
| `relation` | `FilterKind<"relation", RelationKindValue, RelationOperator, unknown>` | 해당 없음 (필수) | 관계 행 필터의 내장 kind. |
| `linear` | `FilterKind<"linear", LinearFilterValue, LinearOperator, unknown>` | 해당 없음 (필수) | 선형 수량 필터의 내장 kind. |

관련: [`BuiltinFilterKindMap`](api-engine.md#builtinfilterkindmap) · [`FilterKind`](api-engine.md#filterkind) · [`TextFilterValue`](api-engine.md#textfiltervalue) · [`TextOperator`](api-engine.md#textoperator) · [`NumberFilterValue`](api-engine.md#numberfiltervalue) · [`NumberOperator`](api-engine.md#numberoperator) · [`DateFilterValue`](api-engine.md#datefiltervalue) · [`DateOperator`](api-engine.md#dateoperator) · [`BooleanFilterValue`](api-engine.md#booleanfiltervalue) · [`EnumFilterValue`](api-engine.md#enumfiltervalue) · [`EnumOperator`](api-engine.md#enumoperator) · [`RelationKindValue`](api-engine.md#relationkindvalue)

### `FilterOperator`

타입 · `packages/core/src/filters/operators.ts` · 안내: [확장 계약 설계 › 연산자에 적는 항목](extension-design.md#연산자에-적는-항목)

필터 연산자 이름 전부의 유니온 — 요청 `columnFilters[].operator` 에 실리는 값이며 백엔드 연산자와 1:1 대응한다.

```ts
type FilterOperator =
  | TextOperator | NumberOperator | DateOperator | ListOperator
  | BooleanOperator | RelationOperator | LinearOperator
  | PassOperator;
```

관련: [`TextOperator`](api-engine.md#textoperator) · [`NumberOperator`](api-engine.md#numberoperator) · [`DateOperator`](api-engine.md#dateoperator) · [`ListOperator`](api-engine.md#listoperator) · [`BooleanOperator`](api-engine.md#booleanoperator) · [`RelationOperator`](api-engine.md#relationoperator) · [`LinearOperator`](api-engine.md#linearoperator) · [`PassOperator`](api-engine.md#passoperator)

### `FilterStage`

타입 · `packages/core/src/contract.ts` · 안내: [Python 백엔드 API › 요청](guides/backend-python-api.md#요청)

같은 입력에서 모든 조건을 계산하고 모두 만족한 행만 다음 단계에 넘긴다.

```ts
interface FilterStage
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `columnFilters` | `ColumnFilterEntry[]` | 해당 없음 (필수) | 요청 형식의 열 조건. 같은 단계에서 열 ID는 중복될 수 없다. |
| `columnFilterFns?` | `Record<string, FilterOperator>` | 미기재 | 이 단계에서만 쓰는 열별 연산자. 생략한 열은 fuzzy로 비교한다. |

관련: [`ColumnFilterEntry`](api-engine.md#columnfilterentry) · [`FilterOperator`](api-kokotable.md#filteroperator)

### `FilterVariant`

타입 · `packages/core/src/filters/operators.ts`

필터 입력 UI 의 종류. 연산자 기본 후보를 고르는 기준이기도 하다.

```ts
type FilterVariant =
  | "text" | "number" | "date" | "datetime" | "boolean"
  | "select" | "multiSelect" | "relation" | "linear"
  | "custom";
```

### `GetRows`

타입 · `packages/core/src/options/types.ts` · 안내: [클라이언트 · 서버 고르기 › 같은 선언, 두 모드](guides/data-modes.md#같은-선언-두-모드)

서버에 조건마다 묻는 함수 — 걸린 조건(`TableRequest`)과 취소 신호를 받아 `GetRowsResult` 를 돌려준다.
보내는 도구는 앱 것 그대로 — fetch · axios · 생성된 SDK 무엇이든. 400 을 따로 보이려면 오류에 `status` 를 싣는다(axios 오류는 그대로 된다).
재시도가 필요하면 함수 안에서 한다.

```ts
type GetRows<T> = (request: TableRequest, ctx: { signal: AbortSignal }) => Promise<GetRowsResult<T>>;
```

관련: [`TableRequest`](api-kokotable.md#tablerequest) · [`GetRowsResult`](api-kokotable.md#getrowsresult)

### `GetRowsResult`

타입 · `packages/core/src/options/types.ts`

`getRows` 의 결과 — 셋 중 하나.
- `{ rows, total? }` 행 단계. `total` 이 없으면 받은 수
- `{ groups, total? }` 묶음 단계. `total` = 그 단계의 묶음 수
- `TableResponse` koko 계약 응답 본문 그대로 (`{ data, meta, groups }`)

```ts
type GetRowsResult<T> =
  | { rows: T[]; total?: number }
  | { groups: GroupRow[]; total?: number }
  | TableResponse<T>;
```

관련: [`GroupRow`](api-kokotable.md#grouprow) · [`TableResponse`](api-kokotable.md#tableresponse)

### `GroupByEntry`

타입 · `packages/core/src/options/types.ts`

묶기 기준 하나 — 열 id, 또는 묶는 단위 · 단계 방식을 함께

```ts
type GroupByEntry<T> = Path<T> | (string & {}) | { id: Path<T> | (string & {}); transform?: GroupingTransform; cascade?: CascadeGrouping };
```

관련: [`Path`](api-kokotable.md#path) · [`GroupingTransform`](api-engine.md#groupingtransform) · [`CascadeGrouping`](api-engine.md#cascadegrouping)

### `GroupRow`

타입 · `packages/core/src/options/types.ts` · 안내: [덮어쓰기와 확장 › 컴포넌트 바꾸기 — components](customization.md#컴포넌트-바꾸기--components)

묶음 한 줄 — `getRows` 가 묶음 단계(path 깊이 < 묶은 열 수)에서 돌려준다

```ts
interface GroupRow
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `key` | `string` | 해당 없음 (필수) | 묶은 열 id |
| `value` | `unknown` | 해당 없음 (필수) | 그 묶음의 값 |
| `count` | `number` | 해당 없음 (필수) | 묶음 안의 행 수 |
| `aggregates?` | `Record<string, Record<string, unknown>>` | 미기재 | 열 id → 집계 이름 → 값 (`{ amount: { sum: 1200 } }`) |

### `KokoColumn`

타입 · `packages/core/src/columns/defineColumns.ts` · 안내: [열 정의 › 공통 열 내보내기](column-definition.md#공통-열-내보내기)

열 하나. `key` 가 행의 키면 셀 값 타입이 그 필드 타입으로 좁혀진다.

```ts
{ type: "number", key: "amount", header: "금액", cell: { format: { currency: "KRW" } } }
{ type: "number", id: "lineTotal", header: "품목 금액", value: (row) => row.unit_price * row.quantity }
{ type: "number", key: "details.quantity", reduce: "sum", header: "총 수량" }
{ type: "display", id: "actions", header: "", cell: ({ row }) => <RowMenu row={row} /> }
```

```ts
type KokoColumn<T extends RowData> =
  | { [K in Path<T>]: KeyedColumn<T, K> }[Path<T>]
  | { [K in ListPath<T>]: ListColumn<T, K> }[ListPath<T>]
  | ComputedColumn<T>
  | FilterOnlyColumn<T>
  | DisplayColumn<T>;
```

관련: [`Path`](api-kokotable.md#path)

### `KokoColumnGroup`

타입 · `packages/core/src/columns/defineColumns.ts`

여러 열을 머리글 하나 아래 묶는다(다단 머리글)

```ts
interface KokoColumnGroup<T extends RowData>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `type?` | `never` | 미기재 | 묶음에는 종류를 적지 않는다 — `type` 이 있으면 열로 읽는다. |
| `header` | `TableColumnDef<T, any>["header"]` | 해당 없음 (필수) | 묶음 머리글 |
| `id?` | `string` | 미기재 | 묶음 id. 없으면 글자 머리글을 쓴다 |
| `columns` | `ReadonlyArray<KokoColumnInput<T>>` | 해당 없음 (필수) | 묶음 안의 열. 묶음을 또 넣을 수 있다. |

관련: [`TableColumnDef`](api-engine.md#tablecolumndef) · [`KokoColumnInput`](api-kokotable.md#kokocolumninput)

### `KokoColumnInput`

타입 · `packages/core/src/columns/defineColumns.ts`

`defineColumns` 배열의 한 칸 — 열, 열 묶음, 또는 직접 쓴 TanStack 열 정의

```ts
type KokoColumnInput<T extends RowData> = KokoColumn<T> | KokoColumnGroup<T> | (TableColumnDef<T, any> & { type?: never });
```

관련: [`KokoColumn`](api-kokotable.md#kokocolumn) · [`KokoColumnGroup`](api-kokotable.md#kokocolumngroup) · [`TableColumnDef`](api-engine.md#tablecolumndef)

### `KokoTableInstance`

타입 · `packages/core/src/options/types.ts` · 안내: [집계와 합계 줄 › 칩 대신 숫자만 보이기](guides/aggregation.md#칩-대신-숫자만-보이기)

`useKokoTable` 이 돌려주는 표 — `<KokoTable table={table} />` 에 넘긴다

```ts
interface KokoTableInstance<T extends RowData>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `rows` | `T[]` | 해당 없음 (필수) | 지금 쪽의 행 — 무한 스크롤(`infinite`)이면 지금까지 받은 행 전부 |
| `total` | `number` | 해당 없음 (필수) | 조건에 맞는 전체 건수 — 묶은 표면 맨 위 그룹의 수 |
| `status` | `TableStatus` | 해당 없음 (필수) | `"loading"` 첫 로드 · `"refreshing"` 행을 둔 채 재조회 · `"error"` (행이 있으면 그대로 둔다) · `"ready"` |
| `error` | `Error \| undefined` | 해당 없음 (필수) | 조회가 실패한 까닭. 성공하면 `undefined`. |
| `fetching` | `boolean` | 해당 없음 (필수) | 요청이 나가 있는가 — 조건이 그대로인 배경 재조회도 참 |
| `refetch` | `() => void` | 해당 없음 (필수) | 다시 부른다 — 서버 모드는 기억해 둔 결과를 비우고 지금 조건을 다시 받는다 |
| `mode` | `TableMode` | 해당 없음 (필수) | `"client"`(`rows` 를 준 표) 또는 `"server"`(`getRows` 를 준 표). |
| `filters` | `TableFilters` | 해당 없음 (필수) | 필터 값을 읽고 바꾼다. |
| `search` | `{ readonly text: string; set(text: string): void }` | 해당 없음 (필수) | 위쪽 검색창 — `set` 은 검색어 칸을 바꾼다. `apply: "button"`(기본)이면 `table.apply()` 를 불러야 조회에 걸린다 |
| `sort` | `{ readonly by: readonly string[]; set(by: SortKey<T> \| ReadonlyArray<SortKey<T>>): void }` | 해당 없음 (필수) | 정렬 — `by` 는 `["status", "-amount"]` 꼴이고, `set` 은 바로 조회에 걸린다. |
| `page` | `{ readonly index: number; readonly size: number; set(page: { index?: number; size?: number }): void }` | 해당 없음 (필수) | 쪽 — `index` 는 0부터. `set` 에 `size` 만 주면 첫 쪽으로 간다. |
| `pageCount` | `number` | 해당 없음 (필수) | 전체 쪽 수. 행이 없어도 1이다. |
| `more?` | `TableMore` | 미기재 | 무한 스크롤(`infinite`)의 상태와 `load()` — 켜지 않았거나 묶은 동안에는 없다 |
| `group` | `TableGroup<T>` | 해당 없음 (필수) | 묶기 — 묶은 열, 펼침 상태, 화면 순서로 편 줄. |
| `selection` | `{ readonly ids: readonly string[]; readonly rows: T[]; set(ids: readonly string[]): void; clear(): void }` | 해당 없음 (필수) | 선택 — `ids` 가 기준, `rows` 는 불러온(지금 쪽) 행만 |
| `apply` | `() => void` | 해당 없음 (필수) | `apply: "button"` — 입력을 건다 |
| `unapplied` | `boolean` | 해당 없음 (필수) | `apply: "button"` — 아직 걸지 않은 입력이 있는가 |
| `reset` | `() => void` | 해당 없음 (필수) | 처음 상태로 |
| `state` | `TableState` | 해당 없음 (필수) | 지금 조건 스냅숏 |
| `restore` | `(state: TableState) => void` | 해당 없음 (필수) | 스냅숏으로 되돌린다 |
| `request` | `TableRequest` | 해당 없음 (필수) | 걸려 있는 조건 — 피벗 · 서버 호출이 읽는다 |
| `fetchAll` | `() => Promise<T[]>` | 해당 없음 (필수) | 조건에 맞는 전체 행 (내보내기 · 피벗). 서버가 알려 준 전체 건수보다 적게 오면 오류를 던진다 |
| `urlSync` | `UrlSync \| undefined` | 해당 없음 (필수) | `urlSync` 를 켰을 때 주소와 이어진 상태. 공유 주소를 만든다. |
| `history` | `SearchHistory \| undefined` | 해당 없음 (필수) | `history` 를 켰을 때 조건 되돌리기 · 다시 하기. |
| `tanstack` | `DataTable<T>` | 해당 없음 (필수) | TanStack 표 인스턴스 — 엔진을 직접 쓸 때 |

관련: [`TableStatus`](api-kokotable.md#tablestatus) · [`TableMode`](api-engine.md#tablemode) · [`TableFilters`](api-kokotable.md#tablefilters) · [`SortKey`](api-kokotable.md#sortkey) · [`TableMore`](api-kokotable.md#tablemore) · [`TableGroup`](api-kokotable.md#tablegroup) · [`TableState`](api-kokotable.md#tablestate) · [`TableRequest`](api-kokotable.md#tablerequest) · [`UrlSync`](api-engine.md#urlsync) · [`SearchHistory`](api-engine.md#searchhistory) · [`DataTable`](api-engine.md#datatable)

### `KokoTableOptions`

타입 · `packages/core/src/options/types.ts` · 안내: [클라이언트 · 서버 고르기 › 같은 선언, 두 모드](guides/data-modes.md#같은-선언-두-모드)

`useKokoTable` 의 옵션 — 자료 자리(`rows` · `getRows` 중 하나)와 나머지.

```tsx
const table = useKokoTable({ getRows: fetchOrders, columns, initial: { pageSize: 50, sort: "-ordered_at" } });
```

```ts
type KokoTableOptions<T extends RowData> = TableSource<T> & TableSettings<T>;
```

관련: [`TableSource`](api-kokotable.md#tablesource) · [`TableSettings`](api-kokotable.md#tablesettings)

### `LoadedOptions`

타입 · `packages/core/src/columns/props.ts`

`load(fn)` 의 결과 — 표가 처음 그려질 때 한 번 부르고 그 표가 살아 있는 동안 결과를 쓴다.
`I` 는 항목 모양: 선택지(`OptionItem`)나 단계 항목(`CascadeItem`).

```ts
interface LoadedOptions<I extends OptionItem<unknown> = OptionItem<unknown>>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `kind` | `"load"` | 해당 없음 (필수) | 비동기 로딩 선택지임을 나타내는 식별자. |
| `load` | `() => readonly I[] \| Promise<readonly I[]>` | 해당 없음 (필수) | 선택지 배열을 동기 또는 비동기로 불러온다. |

관련: [`OptionItem`](api-kokotable.md#optionitem)

### `OptionItem`

타입 · `packages/core/src/columns/props.ts`

선택지 하나 — `value` 는 그 열의 값 타입을 따른다. 필터 값·요청·공유 링크에는 지금처럼 글자로 실린다

```ts
interface OptionItem<V = unknown>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `V` | 해당 없음 (필수) | 필터나 편집 확정 시 사용할 선택지 값. |
| `label` | `string` | 해당 없음 (필수) | 선택지에 표시할 이름. |
| `inactive?` | `boolean` | 미기재 | 쓰지 않는 선택지(공통코드의 사용 안 함 등) — 옛 행의 칸 · 필터에는 라벨이 그대로 남고, 편집 고르기에서는 그 칸이 이미 가진 값일 때만 보인다. |

### `PAGE_SIZE_ALL`

값 · `packages/core/src/defaults.ts` · 안내: [페이지 · 가상화 › 한 페이지에 전체 보기](guides/pagination-virtualization.md#한-페이지에-전체-보기)

"전체" 페이지 크기 — 서버가 페이지네이션을 사실상 끄는 값

```ts
const PAGE_SIZE_ALL: 999999
```

### `PagedPivotOptions`

타입 · `packages/core/src/pivot/usePagedPivot.ts`

앱 전용 서버 연동. key에는 검색 조건, 모델, 자료와 권한 버전을 포함한다.

```ts
interface PagedPivotOptions
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `fields?` | `UsePivotOptions["fields"]` | 미기재 | 페이지를 바꾸지 않고 행·열 이름에 적용할 표시 규칙. |
| `key` | `string` | 해당 없음 (필수) | 검색 조건 · 자료 · 권한이 바뀌면 달라지는 글 — 달라지면 다시 조회한다. |
| `spec` | `PivotSpec` | 해당 없음 (필수) | 지금 피벗 명세. |
| `onSpecChange` | `(next: PivotSpec) => void` | 해당 없음 (필수) | 머리에서 정렬 · 열 순서 · 조건을 바꿨을 때 새 명세를 받는다. |
| `pageSize?` | `number` | `` `KokoProvider defaults.pageSize`, 없으면 30 `` | 처음 페이지 크기(첫 행 그룹 수). 사용자가 바꾼 크기는 이 값이 바뀔 때까지 유지된다. |
| `getPage` | `(request: { spec: PivotSpec; page: number; pageSize: number; signal: AbortSignal }) => Promise<PivotPage>` | 해당 없음 (필수) | 한 쪽을 조회한다. `page` 는 0부터다. |
| `getAll?` | `(request: { spec: PivotSpec; signal: AbortSignal }) => Promise<PivotPage>` | 미기재 | 쪽을 나누지 않은 전체를 조회한다 — CSV · 엑셀 · 인쇄가 쓴다. 없으면 전체 내보내기를 할 수 없다. |
| `can?` | `(action: PivotAction, spec: PivotSpec) => boolean` | 미기재 | 조회나 출력을 허락할지. 없으면 모두 허락한다. |

관련: [`UsePivotOptions`](api-kokotable.md#usepivotoptions) · [`PivotSpec`](api-kokotable.md#pivotspec) · [`PivotPage`](api-kokotable.md#pivotpage) · [`PivotAction`](api-kokotable.md#pivotaction)

### `Path`

타입 · `packages/core/src/types/column.ts`

행 타입 `T` 의 키와 **점 경로** (`"customer.id"`). 편집기 자동완성 후보다.

깊이는 기본 3단까지다. 제한이 없으면 서로 참조하는 타입에서 재귀가 폭발하고 `tsc` 가 느려진다.
배열·`Date`·함수는 더 들어가지 않는다 — 그 안의 키는 컬럼 경로로 쓰이지 않는다.

```ts
type Path<T, D extends 0 | 1 | 2 | 3 = 3> =
  [D] extends [0] ? never
    : T extends PathLeaf ? never
      : {
        [K in Extract<keyof T, string>]:
        | K
        | (NonNullable<T[K]> extends PathLeaf ? never : `${K}.${Path<NonNullable<T[K]>, Prev[D]>}`);
      }[Extract<keyof T, string>];
```

### `PivotAction`

타입 · `packages/core/src/pivot/usePagedPivot.ts`

조회와 출력에 각각 적용할 앱 권한.

```ts
type PivotAction = "query" | "copy" | "csv" | "xlsx" | "print" | "fullscreen";
```

### `PivotAggFunc`

타입 · `packages/core/src/pivot/runClientPivot.ts`

피벗 집계 함수 — 열 `agg` 와 같은 id(`"sum"` · `"count"` · `"avg"` · `"min"` · `"max"` · `"count_distinct"`).
백엔드 계약 이름인 대문자(`"SUM"`)도 받는다. 서버에는 늘 대문자로 보내고, 값 키(`amount_SUM`)도 대문자로 만든다.

```ts
type PivotAggFunc =
  | "sum" | "count" | "avg" | "min" | "max" | "count_distinct"
  | "SUM" | "COUNT" | "AVG" | "MIN" | "MAX" | "COUNT_DISTINCT";
```

### `PivotAxisNode`

타입 · `packages/core/src/pivot/runClientPivot.ts`

피벗 축 트리의 노드 하나 — 축 값과 라벨, 상위 경로를 이은 `key`, 깊이와 하위 노드를 담는다.

```ts
interface PivotAxisNode
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `attributes?` | `PivotAttributes` | 미기재 | 축 값에 딸린 표시용 속성. 묶음 키에 포함하지 않는다. |
| `key` | `string` | 해당 없음 (필수) | 위 단계 값부터 이 노드 값까지 `PIVOT_SEPARATOR`(`\|`)로 이은 경로 키 — 열 leaf 이면 셀 · 합계 맵의 키가 된다 |
| `label` | `string` | 해당 없음 (필수) | 헤더에 보일 글 — 변환 없는 축은 컬럼의 값 라벨(코드 → 이름), 아니면 변환한 값의 글 |
| `value` | `unknown` | 해당 없음 (필수) | 이 노드의 축 값(변환을 거친 값) |
| `source` | `string` | 해당 없음 (필수) | 이 단계 축의 원본 컬럼 필드(`PivotColumnSpec.source`) |
| `transform?` | `ColumnTransform` | 미기재 | 이 단계 축의 변환 — 화면이 구간 이름("5월")을 고른 언어로 바꿀 때 읽는다 |
| `depth` | `number` | 해당 없음 (필수) | 축 안 단계 — 맨 위가 0 |
| `children?` | `PivotAxisNode[]` | 미기재 | 다음 단계 노드들. 마지막 단계(leaf)에서는 없다 |

관련: [`ColumnTransform`](api-engine.md#columntransform)

### `PivotChartMark`

타입 · `packages/core/src/pivot/chart.ts`

차트 모양 — 그리기는 앱의 차트 라이브러리가 한다

```ts
type PivotChartMark = "bar" | "stackedBar" | "groupedBar" | "line" | "area" | "stackedArea" | "heatmap";
```

### `PivotChartOptions`

타입 · `packages/core/src/pivot/chart.ts`

차트만 바꾼다 — 명세와 표의 축은 그대로 둔다

```ts
interface PivotChartOptions
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `mark?` | `PivotChartMark` | 미기재 | 지정하지 않으면 모양을 추천한다 |
| `x?` | `"rows" \| "columns"` | 미기재 | 가로축으로 쓸 그룹 — 기본은 행, 한 축만 있으면 그 축 |

관련: [`PivotChartMark`](api-kokotable.md#pivotchartmark)

### `PivotChartPlan`

타입 · `packages/core/src/pivot/chart.ts`

`planChart` 의 결과 — 그릴 모양과 긴 꼴 자료

```ts
interface PivotChartPlan
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `mark` | `PivotChartMark` | 해당 없음 (필수) | 그릴 모양. |
| `explicit?` | `true` | 미기재 | 지정한 모양이면 추천과 달리 음수가 있어도 쌓는 등 그대로 그린다 |
| `x` | `{ axis: "rows" \| "columns"; time: boolean }` | 해당 없음 (필수) | 가로축이 된 피벗 축 |
| `color?` | `{ axis: "rows" \| "columns" }` | 미기재 | 색(계열)이 된 축 — 한 갈래뿐이면 없다 |
| `note?` | `string` | 미기재 | 쌓지 않은 이유 또는 직접 쌓기를 골랐을 때 주의할 점 |
| `noteKind?` | `"notAdditive" \| "ordered" \| "stackedNotAdditive" \| "stackedOrdered"` | 미기재 | 더할 수 없는 값 · 순서 있는 계열. 직접 쌓기를 고르면 `stacked` 로 시작한다 |
| `ticks` | `Array<{ key: string; label: string; band?: string; other?: boolean }>` | 해당 없음 (필수) | 가로축 눈금 순서대로 — `band` 는 위 단계 이름(2026년 › 4분기의 "2026년"), `other` 는 넘쳐서 접은 "기타" |
| `series` | `Array<{ key: string; label: string; other?: boolean }>` | 해당 없음 (필수) | 계열 순서대로 — `other` 는 넘쳐서 접은 "기타" |
| `rows` | `Array<{ x: string; color?: string; value: number \| null }>` | 해당 없음 (필수) | 긴 꼴 — 눈금 × 계열마다 한 줄. 값이 없으면 `null`(시간 축의 빈 칸은 합계 · 개수면 0) |
| `folded` | `{ ticks: number; series: number }` | 해당 없음 (필수) | 넘쳐서 기타로 접었거나(더하는 값) 뺀(더할 수 없는 값) 눈금 · 계열 수 |

관련: [`PivotChartMark`](api-kokotable.md#pivotchartmark)

### `PivotColumnRef`

타입 · `packages/core/src/pivot/runClientPivot.ts`

축 키마다 표시 이름 대신 원본 값을 보존하는 열 경로.

```ts
type PivotColumnRef = Record<string, string | number | boolean | null>;
```

### `PivotColumnSpec`

타입 · `packages/core/src/pivot/runClientPivot.ts`

피벗 축의 한 단계 — 원본 컬럼(`source`)과 값 변환(`transform`, 기본 `"none"`), 키 이름(`alias`)을 정한다.

```ts
interface PivotColumnSpec
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `display?` | `{ id: string; template?: string }` | 미기재 | 고른 표시 형식. 직접 쓴 형식은 id가 `custom`이고 template도 함께 저장한다. |
| `filter?` | `{ operator?: "contains" \| "startsWith"; text?: string; topN?: { valueKey: string; count: number; bottom?: boolean }; }` | 미기재 | 같은 부모 아래에서 라벨로 거른 뒤 집계값 순으로 남긴다. |
| `source` | `string` | 해당 없음 (필수) | 피벗 축 값을 읽을 원본 필드 경로. |
| `transform?` | `ColumnTransform` | `"none"` | 축 값에 적용할 날짜·금액 변환. |
| `hierarchy?` | `boolean` | 미기재 | 연-월 · 연-분기 · 날짜에 위 단계를 자동으로 붙인다. 한 줄로 보이려면 false. |
| `alias?` | `string` | 미기재 | 결과에 사용할 축 이름. |

관련: [`ColumnTransform`](api-engine.md#columntransform)

### `PivotDepth`

타입 · `packages/core/src/pivot/runClientPivot.ts`

피벗 축마다 보일 깊이(1 부터). 축 길이보다 크면 축 전부

```ts
interface PivotDepth
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `rows?` | `number` | 미기재 | 행 축에서 보일 단계 수. |
| `columns?` | `number` | 미기재 | 열 축에서 보일 단계 수. |

### `PivotDisplay`

타입 · `packages/core/src/pivot/runClientPivot.ts`

묶음 키는 그대로 두고 집계 뒤에 축 이름만 바꾼다.

```ts
interface PivotDisplay
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `options` | `readonly PivotDisplayOption[]` | 해당 없음 (필수) | 설명 미기재 |
| `default?` | `string` | 미기재 | 축에서 따로 고르지 않았을 때 쓸 형식의 id. |
| `customizable?` | `boolean` | 미기재 | 설명 미기재 |
| `attributes?` | `(value: unknown) => PivotAttributes \| undefined` | 미기재 | 서버가 속성을 주지 않았을 때 축 값으로 코드 · 이름 등을 찾는다. |

관련: [`PivotDisplayOption`](api-kokotable.md#pivotdisplayoption)

### `PivotDisplayOption`

타입 · `packages/core/src/pivot/runClientPivot.ts`

피벗 축에서 고를 표시 형식 하나.

```ts
interface PivotDisplayOption
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `id` | `string` | 해당 없음 (필수) | 설명 미기재 |
| `label` | `string` | 해당 없음 (필수) | 설명 미기재 |
| `template` | `string` | 해당 없음 (필수) | 설명 미기재 |
| `transforms?` | `readonly ColumnTransform[]` | 미기재 | 이 형식을 쓸 수 있는 변환. 생략하면 모든 변환에서 쓴다. |

관련: [`ColumnTransform`](api-engine.md#columntransform)

### `PivotPage`

타입 · `packages/core/src/pivot/usePagedPivot.ts`

앱이 전체 자료를 집계한 뒤 자른 첫 행 축 그룹과 전체 그룹 수.

```ts
interface PivotPage
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `result` | `PivotResult` | 해당 없음 (필수) | 이 쪽의 첫 행 그룹만 담은 결과. 소계와 총계는 전체 기준이어야 한다. |
| `groupCount` | `number` | 해당 없음 (필수) | 첫 행 축의 전체 그룹 수 — 쪽 수를 정한다. |

관련: [`PivotResult`](api-kokotable.md#pivotresult)

### `PivotPath`

타입 · `packages/core/src/pivot/runClientPivot.ts`

피벗 축마다 들어간 갈래 — 위 단계부터의 축 값

```ts
interface PivotPath
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `rows?` | `readonly unknown[]` | 미기재 | 행 축에서 들어간 값 — 위 단계부터. |
| `columns?` | `readonly unknown[]` | 미기재 | 열 축에서 들어간 값 — 위 단계부터. |

### `PivotResult`

타입 · `packages/core/src/pivot/runClientPivot.ts` · 안내: [피벗 페이지 나누기 › 서버가 돌려줄 것](guides/pivot-pages.md#서버가-돌려줄-것)

`runClientPivot` 의 결과 — 행 트리 · 열 헤더 트리 · leaf 키 · 값 키 · 총계 · 열 합계를 담는다.

```ts
interface PivotResult
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `columnPath?` | `readonly unknown[]` | 미기재 | 들어간 열 갈래의 원본 값. 아래 단계 머리에서도 전체 열 경로를 만든다. |
| `showAs?` | `Record<string, PivotShowAs>` | 미기재 | 값 키 → 걸려 있는 값 보기 방식(비율 · 누계 …). |
| `hasHaving?` | `boolean` | 미기재 | 집계 조건을 걸어 센 결과인가 — 합계가 보이는 행의 합과 다를 수 있다. |
| `rowSort?` | `PivotSpec["rowSort"]` | 미기재 | 이 결과에 걸린 행 정렬. |
| `filteredTargets?` | `{ leafKey?: string; column?: Record<string, unknown>; appliedKey: string }[]` | 미기재 | 열 필터가 가린 정렬·순위 기준의 원래 지정과 실제 적용한 열 키. |
| `formats?` | `Record<string, PivotValueFormat>` | 미기재 | 값 키 → 표시 형식. |
| `formatValue?` | `(key: string, value: unknown, locale?: string) => string \| undefined` | 미기재 | 값 하나를 그 값 키의 형식으로 적는다. 형식이 없으면 `undefined`. |
| `rows` | `PivotRowNode[]` | 해당 없음 (필수) | 행 축의 계층 트리. |
| `columns` | `PivotAxisNode[]` | 해당 없음 (필수) | 중첩 열 헤더 |
| `leafKeys` | `string[]` | 해당 없음 (필수) | 열 leaf 키 (화면 왼→오 순서) |
| `legacyLeafKeys?` | `Record<string, string \| null>` | 미기재 | 이전 판의 열 키가 달라진 경우에만 저장한다. null은 합쳐져 구별할 수 없는 열이다. |
| `leafLabels` | `Record<string, string[]>` | 해당 없음 (필수) | leaf 키 → 라벨 경로 |
| `valueKeys` | `string[]` | 해당 없음 (필수) | 값 키 목록 (`source_AGG` 또는 alias) |
| `grandTotal` | `Record<string, unknown>` | 해당 없음 (필수) | 전체 총계 |
| `colTotals` | `Record<string, Record<string, unknown>>` | 해당 없음 (필수) | 열 합계 — 열 leaf 키 → 값 키 → 집계값. 행 `total`·`grandTotal` 과 같은 규칙으로 **원본 행 기준**으로 계산한다 (행별 셀 값을 다시 집계하지 않는다 — AVG 를 셀 평균의 평균으로 내면 가중치가 사라진다). 원본 행이 없는 열은 키가 없다. |
| `droppedColumns` | `number` | 해당 없음 (필수) | `maxPivotValues` 로 잘려나간 열 leaf 수 — 0 이 아니면 화면에 알려야 한다 |
| `partialRows?` | `boolean` | 미기재 | 첫 행 그룹의 일부만 담은 결과. 관계 축의 합을 원본 소계와 비교할 수 없다. |

관련: [`PivotShowAs`](api-kokotable.md#pivotshowas) · [`PivotSpec`](api-kokotable.md#pivotspec) · [`PivotValueFormat`](api-kokotable.md#pivotvalueformat) · [`PivotRowNode`](api-kokotable.md#pivotrownode) · [`PivotAxisNode`](api-kokotable.md#pivotaxisnode)

### `PivotRowNode`

타입 · `packages/core/src/pivot/runClientPivot.ts`

피벗 행 축의 노드 — 축 노드에 열 leaf 별 셀 집계 · 행 합계 · 원본 행 수를 더한다.

```ts
interface PivotRowNode extends PivotAxisNode
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `cells` | `Record<string, Record<string, unknown>>` | 해당 없음 (필수) | 열 leaf 키 → 값 키 → 집계값 |
| `total` | `Record<string, unknown>` | 해당 없음 (필수) | 이 행 전체(모든 열)의 집계 |
| `count` | `number` | 해당 없음 (필수) | 이 행에 속한 원본 행 수 |
| `children?` | `PivotRowNode[]` | 미기재 | 다음 단계 노드들. 마지막 단계(leaf)에서는 없다 |
| `attributes?` | `PivotAttributes \| undefined` | 미기재 | 축 값에 딸린 표시용 속성. 묶음 키에 포함하지 않는다. |
| `key` | `string` | 해당 없음 (필수) | 위 단계 값부터 이 노드 값까지 `PIVOT_SEPARATOR`(`\|`)로 이은 경로 키 — 열 leaf 이면 셀 · 합계 맵의 키가 된다 |
| `label` | `string` | 해당 없음 (필수) | 헤더에 보일 글 — 변환 없는 축은 컬럼의 값 라벨(코드 → 이름), 아니면 변환한 값의 글 |
| `value` | `unknown` | 해당 없음 (필수) | 이 노드의 축 값(변환을 거친 값) |
| `source` | `string` | 해당 없음 (필수) | 이 단계 축의 원본 컬럼 필드(`PivotColumnSpec.source`) |
| `transform?` | `ColumnTransform \| undefined` | 미기재 | 이 단계 축의 변환 — 화면이 구간 이름("5월")을 고른 언어로 바꿀 때 읽는다 |
| `depth` | `number` | 해당 없음 (필수) | 축 안 단계 — 맨 위가 0 |

관련: [`PivotAxisNode`](api-kokotable.md#pivotaxisnode) · [`ColumnTransform`](api-engine.md#columntransform)

### `PivotServerFn`

타입 · `packages/core/src/pivot/usePivot.ts` · 안내: [서버 피벗 › 2. React에서 연결하기](guides/pivot-server.md#2-react에서-연결하기)

서버 피벗을 묻는 함수 — 표와 같은 조건과 피벗 명세를 받아 긴 꼴 응답을 돌려준다

```ts
type PivotServerFn = (
  body: { request: TableConditions; spec: PivotSpec },
  ctx: { signal: AbortSignal },
) => Promise<ServerPivotLongResponse>;
```

관련: [`TableConditions`](api-kokotable.md#tableconditions) · [`PivotSpec`](api-kokotable.md#pivotspec) · [`ServerPivotLongResponse`](api-engine.md#serverpivotlongresponse)

### `PivotShowAs`

타입 · `packages/core/src/pivot/runClientPivot.ts`

합계 대비 비율 또는 같은 부모 아래 행끼리의 누계 · 차이 · 순위.

```ts
type PivotShowAs = "value" | "grand" | "row" | "column" | "parent" | "running" | "difference" | "rank";
```

### `PivotSort`

타입 · `packages/core/src/pivot/runClientPivot.ts`

행 축 또는 집계 값에 적용하는 정렬 기준 한 개.

```ts
interface PivotSort
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `axis?` | `string` | 미기재 | 이름순으로 세울 행 축의 키. `valueKey` 와 함께 적지 않는다. |
| `valueKey?` | `string` | 미기재 | 생략하면 행 축, 지정하면 열 경로나 행 합계를 비교한다. |
| `column?` | `PivotColumnRef` | 미기재 | 값을 볼 열. 없으면 행 합계. |
| `direction` | `"asc" \| "desc"` | 해당 없음 (필수) | 오름차순 또는 내림차순. |

관련: [`PivotColumnRef`](api-kokotable.md#pivotcolumnref)

### `PivotSpec`

타입 · `packages/core/src/pivot/runClientPivot.ts` · 안내: [피벗 › 행 · 열 · 값 정하기 — PivotSpec](guides/pivot.md#행--열--값-정하기--pivotspec)

피벗 명세 — 두 축(`axes`) · 값(`values`) · HAVING · 열 상한을 담고, 공통 서버 요청에는 지원하는 항목만 담는다.

```ts
interface PivotSpec
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `valueFilters?` | `PivotValueFilter[]` | 미기재 | 첫 행 축 집계 조건. 수치 조건을 통과한 그룹 전체에서 각 비율 순위를 구해 교집합을 남긴다. |
| `prioritySort?` | `PivotSort[]` | 미기재 | 앞 항목부터 비교한다. 기존 rowSort보다 우선한다. |
| `compare?` | `{ period: "year" \| "month"; mode: "diff" \| "pct" }` | 미기재 | 달력 기준 직전 구간과의 차이 또는 증감률. |
| `columnOrder?` | `PivotColumnRef[]` | 미기재 | 표시 순서대로 나열한 원본 열 경로. |
| `rowSort?` | `{ valueKey?: string; leafKey?: string; direction: "asc" \| "desc"; column?: Record<string, unknown> }` | 미기재 | 같은 부모의 행 순서. 값 키를 생략하면 라벨순, 열 키를 생략하면 행 합계순이다. |
| `topN?` | `{ valueKey: string; count: number; bottom?: boolean; leafKey?: string; column?: PivotColumnRef }` | 미기재 | 맨 위 단계에서 남길 행 수. 특정 열은 원본 경로(`column`)가 표시 키(`leafKey`)보다 우선한다. |
| `axes` | `[PivotColumnSpec[], PivotColumnSpec[]]` | 해당 없음 (필수) | 정확히 2 개의 **동등한** 축. `axes[0]` 이 행 자리, `axes[1]` 이 열 자리다. 빈 축은 전체 한 묶음으로 센다. |
| `values` | `PivotValueSpec[]` | 해당 없음 (필수) | 계산할 집계 값 명세(하나 이상). |
| `having?` | `PivotHaving[]` | 미기재 | 피벗 그룹에 적용할 집계 결과 조건. |
| `maxPivotValues?` | `number` | 미기재 | 열 축 leaf 의 distinct 값 상한 — 초과분은 버린다 (성능·UI 보호) |
| `depth?` | `PivotDepth` | 미기재 | 축마다 보일 깊이 — `{ rows: 1, columns: 2 }` 면 행은 첫 단계, 열은 둘째 단계까지만 센다. 그 깊이로 줄인 축을 한 번에 세므로(`GROUP BY` 한 번) 고유 개수 · 평균도 그 깊이에서 정확하다. 없으면 축 전부. |
| `path?` | `PivotPath` | 미기재 | 축마다 들어간 갈래 — `{ rows: ["서울"] }` 이면 행 축 첫 단계가 서울인 것만 세고, 행은 그 아래 단계부터 보인다. 값은 변환한 축 값(`PivotAxisNode.value`)이다. 깊이는 경로보다 늘 한 단계 깊다. |

관련: [`PivotValueFilter`](api-kokotable.md#pivotvaluefilter) · [`PivotSort`](api-kokotable.md#pivotsort) · [`PivotColumnRef`](api-kokotable.md#pivotcolumnref) · [`PivotColumnSpec`](api-kokotable.md#pivotcolumnspec) · [`PivotValueSpec`](api-kokotable.md#pivotvaluespec) · [`PivotHaving`](api-engine.md#pivothaving) · [`PivotDepth`](api-kokotable.md#pivotdepth) · [`PivotPath`](api-kokotable.md#pivotpath)

### `PivotState`

타입 · `packages/core/src/pivot/usePivot.ts`

`usePivot` 의 결과

```ts
interface PivotState
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `paging?` | `{ page: number; /** 한 페이지에 담는 첫 행 그룹 수. */ pageSize: number; pageCount: number; groupCount?: number; setPage(page: number): void; setPageSize(pageSize: number): void; can(action: import("./usePagedPivot").PivotAction): boolean; fetchAll?(signal: AbortSignal): Promise<PivotResult>; }` | 미기재 | 앱이 그룹 단위로 자른 결과만 설정한다. |
| `spec?` | `PivotSpec` | 미기재 | 지금 요청한 명세 — 머리에서 바꾼 정렬 · 열 순서 · 조건까지 담는다. |
| `retainedSpec?` | `PivotSpec` | 미기재 | 다른 명세로 센 이전 결과가 남아 있을 때 그 결과의 제목과 단위를 결정한 명세. |
| `requestedPosition?` | `Pick<PivotSpec, "path" \| "depth">` | 미기재 | 앞 결과를 보여 주는 동안 조건 편집에 사용할 새 요청의 위치. |
| `restorePosition?` | `() => void` | 미기재 | 깊이 · 갈래 조회가 실패하면 다른 설정은 그대로 두고 마지막으로 조회한 위치로 복구한다. |
| `setSpec?` | `(next: PivotSpec) => void` | 미기재 | 명세를 바꾼다. 훅에 `onSpecChange` 를 줬으면 그리로 나가고, 없으면 훅이 기억한다. |
| `setRowSort?` | `(sort: PivotSpec["rowSort"]) => void` | 미기재 | 행 정렬을 바꾼다. `undefined` 면 푼다. |
| `setShowAs?` | `(valueKey: string, mode: PivotShowAs) => void` | 미기재 | 값 하나의 보기 방식을 바꾼다. |
| `result` | `PivotResult \| undefined` | 해당 없음 (필수) | 교차표 — 아직 없으면 `undefined`. 조건이 바뀌어 다시 세는 동안은 앞의 결과를 둔다 |
| `status` | `"loading" \| "refreshing" \| "error" \| "ready"` | 해당 없음 (필수) | `"loading"` 첫 계산 · `"refreshing"` 앞 결과를 둔 채 다시 셈 · `"error"` · `"ready"` |
| `error` | `Error \| undefined` | 해당 없음 (필수) | 세지 못한 까닭. 없으면 `undefined`. |
| `refetch` | `() => void` | 해당 없음 (필수) | 다시 센다 — 오류 뒤 '다시 시도' (표 객체의 `refetch` 와 같은 이름) |
| `depth` | `{ readonly rows: number; readonly columns: number }` | 해당 없음 (필수) | 축마다 지금 보이는 깊이(1 부터) — 처음은 명세의 `depth`, 없으면 축 전부 |
| `levels` | `{ readonly rows: readonly string[]; readonly columns: readonly string[] }` | 해당 없음 (필수) | 축마다 단계 이름(열 머리 + 변환, "주문일(연도)") — 깊이 고르기가 읽는다 |
| `setDepth` | `(depth: PivotDepth) => void` | 해당 없음 (필수) | 깊이를 바꾼다 — 바뀐 깊이로 다시 센다. 준 축만 바뀐다. 경로보다 얕게 고르면 경로를 그만큼 거슬러 오른다 |
| `path` | `{ readonly rows: readonly PivotStep[]; readonly columns: readonly PivotStep[] }` | 해당 없음 (필수) | 축마다 들어간 갈래 — 위 단계부터 `{ value, label }`. 행 · 열 머리의 칩이 읽는다 |
| `setPath` | `(axis: "rows" \| "columns", path: readonly PivotStep[]) => void` | 해당 없음 (필수) | 한 축의 갈래를 통째로 정한다(빈 배열이면 전체). 깊이는 경로보다 한 단계 깊게 맞춘다 |
| `cellFilter` | `(rowKey: string \| null, leafKey: string \| null) => FilterStage[] \| null` | 해당 없음 (필수) | 칸 하나의 원본 행 조건 — 표의 지금 조건 뒤에 걸 `filterStages`(두 모드 같은 행). 행 키 · 열 leaf 키(합계 칸이면 `null`). 해 없는 월처럼 조건으로 못 적는 칸과, 표의 조건이 바뀌었는데 아직 앞 조건의 결과가 보이는 동안은 `null`. 칸을 눌러 그 칸의 주문 목록을 보일 때 쓴다. |
| `chart` | `(valueKey?: string, options?: PivotChartOptions) => PivotChartPlan \| undefined` | 해당 없음 (필수) | 지금 보이는 깊이 · 갈래의 차트 모양과 긴 꼴 자료(`planChart`). 결과가 아직 없으면 `undefined` |

관련: [`PivotAction`](api-kokotable.md#pivotaction) · [`PivotResult`](api-kokotable.md#pivotresult) · [`PivotSpec`](api-kokotable.md#pivotspec) · [`PivotShowAs`](api-kokotable.md#pivotshowas) · [`PivotDepth`](api-kokotable.md#pivotdepth) · [`PivotStep`](api-kokotable.md#pivotstep) · [`FilterStage`](api-kokotable.md#filterstage) · [`PivotChartOptions`](api-kokotable.md#pivotchartoptions) · [`PivotChartPlan`](api-kokotable.md#pivotchartplan)

### `PivotStep`

타입 · `packages/core/src/pivot/usePivot.ts`

들어간 갈래의 한 단계 — 축 값과 보일 이름

```ts
interface PivotStep
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `unknown` | 해당 없음 (필수) | 들어간 갈래의 축 값(변환한 값). |
| `label` | `string` | 해당 없음 (필수) | 화면에 보일 이름. |

### `PivotValueFilter`

타입 · `packages/core/src/pivot/runClientPivot.ts`

특정 열이나 합계의 집계 값에 적용하는 수치 또는 비율 조건.

```ts
interface PivotValueFilter
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `valueKey` | `string` | 해당 없음 (필수) | 견줄 값의 키(`amount_SUM` 또는 `alias`). |
| `column?` | `PivotColumnRef` | 미기재 | 견줄 열. 없으면 행 합계. |
| `operator` | `HavingOperator \| "top_pct" \| "bottom_pct"` | 해당 없음 (필수) | 비교 연산자. `top_pct` · `bottom_pct` 는 위 · 아래에서 몇 퍼센트까지인지 본다. |
| `value` | `number` | 해당 없음 (필수) | 견줄 숫자. 비율 연산자면 퍼센트(0~100). |

관련: [`PivotColumnRef`](api-kokotable.md#pivotcolumnref) · [`HavingOperator`](api-engine.md#havingoperator)

### `PivotValueFormat`

타입 · `packages/core/src/pivot/runClientPivot.ts`

피벗 값의 단위 · 소수 자리와 백분율 표시.

```ts
interface PivotValueFormat extends NumberFormat
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `scale?` | `number` | 미기재 | 표시할 때만 나눌 양의 유한한 수. 백분율과 순위에는 적용하지 않는다. |
| `percent?` | `boolean` | 미기재 | 0.25를 25%로 표시한다. |
| `decimals?` | `number \| undefined` | 미기재 | 소수 자릿수 — 기본 포맷이 이 자릿수로 그린다 |
| `currency?` | `string \| undefined` | 미기재 | 통화 코드(`KRW` 등) |
| `unit?` | `string \| undefined` | 미기재 | 숫자 뒤에 붙는 단위 글자(`개`) — 칸과 내보내기가 같은 글자를 쓴다 |

관련: [`NumberFormat`](api-engine.md#numberformat)

### `PivotValueSpec`

타입 · `packages/core/src/pivot/runClientPivot.ts`

피벗 셀에 넣을 값 하나 — `source` 컬럼에 집계 함수 `agg` 를 적용하고, 값 키는 `alias` 나 `source_AGG` 다.

```ts
interface PivotValueSpec
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `showAs?` | `PivotShowAs` | `"value"` | 값 대신 보일 계산 — 합계 대비 비율, 누계, 차이, 순위. |
| `format?` | `PivotValueFormat` | 미기재 | 단위 · 소수 자리 · 백분율 표시. |
| `ratio?` | `{ numerator: string; denominator: string; scope: "cell" \| "row" \| "column" \| "grand" }` | 미기재 | 기존 두 값의 키로 계산한다. 결과에는 별도 alias를 준다. |
| `agg` | `PivotAggFunc` | 해당 없음 (필수) | 피벗 값에 사용할 집계 함수. |
| `source` | `string` | 해당 없음 (필수) | 집계할 원본 필드 경로. |
| `alias?` | `string` | `source_AGG` | 결과 집계 값의 이름. |

관련: [`PivotShowAs`](api-kokotable.md#pivotshowas) · [`PivotValueFormat`](api-kokotable.md#pivotvalueformat) · [`PivotAggFunc`](api-kokotable.md#pivotaggfunc)

### `PresetStore`

타입 · `packages/core/src/addons/presetStore.ts`

프리셋을 어디에 저장할지 정하는 비동기 저장소 인터페이스다 — localStorage 든 서버 API 든 이 메서드만 있으면
`usePresets`·mui `PresetBar` 가 붙는다. 내장 구현은 `createMemoryPresetStore`·`createLocalStoragePresetStore`.

```ts
interface PresetStore
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `list` | `(tableKey: string) => Promise<TablePreset[]>` | 해당 없음 (필수) | 표 키에 속한 프리셋 목록을 불러온다. |
| `save` | `(preset: PresetInput) => Promise<TablePreset>` | 해당 없음 (필수) | `id` 없으면 생성, 있으면 덮어쓰기. 저장된 결과(서버가 채운 id·시각 포함)를 돌려준다 |
| `remove` | `(id: string) => Promise<void>` | 해당 없음 (필수) | ID로 프리셋을 삭제한다. |
| `setDefault?` | `(tableKey: string, id: string \| null) => Promise<void>` | 미기재 | 기본 프리셋 지정(`null` 이면 해제). 미구현이면 `usePresets` 가 `save` 로 `isDefault` 를 바꿔 가며 흉내 낸다 — 서버가 "표당 하나" 를 보장하는 API 가 있으면 여기에 연결한다. |

관련: [`TablePreset`](api-kokotable.md#tablepreset) · [`PresetInput`](api-engine.md#presetinput)

### `RelationField`

타입 · `packages/core/src/columns/defineColumns.ts` · 안내: [구조 값 필터 › 조건을 걸 필드 — fields](guides/filters-structured.md#조건을-걸-필드--fields)

관계 열이 거를 수 있는 안쪽 필드 — 바깥 열처럼 `key` · `header` · `type` 으로 적는다.
`P` 는 관계 행 안의 필드 경로다. `defineColumns` 가 열의 `key` 에서 읽어 오타를 잡는다.

```ts
type RelationField<P extends string = string> = {
  // 조건 편집기에 보일 이름
  header: string;
  // `select` 의 선택지 · `tree` 의 나무 선택지(`parent` 로 잇는다). `load(fn)` 이면 편집기가 열릴 때 한 번 불러온다
  options?: readonly RelationInnerOption[] | LoadedOptions<RelationInnerOption>;
} & ({
  // 관계 행 안의 필드 경로 — 안의 목록도 지난다
  key: P;
  levels?: undefined;
} & {
  [D in RelationFieldType]: {
    // `text` · `number` · `boolean` · `select` · `isNull` · `tree`. 없으면 연산자 전부에 기본 `equals`
    type: D;
    // 이 필드에서 고를 수 있는 연산자 — 그 `type` 의 것이거나 빈 값 찾기. 없으면 `type` 에 맞는 전부.
    operators?: readonly RelationOperatorOf<D>[];
  }
}[RelationFieldType] | {
  key: P;
  type?: undefined;
  levels?: undefined;
  operators?: readonly RelationConditionOperator[];
} | {
  // 조건 편집기의 이름일 뿐이다 — 경로는 `levels` 에 적는다
  key: P | (string & {});
  type: "tree";
  operators?: readonly RelationOperatorOf<"tree">[];
  // 단계 필드의 경로 (위 → 아래)
  levels?: readonly P[] | WideArray<string>;
});
```

관련: [`RelationInnerOption`](api-engine.md#relationinneroption) · [`LoadedOptions`](api-kokotable.md#loadedoptions) · [`RelationConditionOperator`](api-engine.md#relationconditionoperator)

### `SortKey`

타입 · `packages/core/src/options/types.ts`

정렬 열 — `"price"` 는 오름차순, `"-price"` 는 내림차순

```ts
type SortKey<T> = Path<T> | `-${Path<T>}` | (string & {});
```

관련: [`Path`](api-kokotable.md#path)

### `SortSpec`

타입 · `packages/core/src/columns/props.ts`

열의 `sort` 에 적는 객체

```ts
interface SortSpec
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `enabled?` | `boolean` | 미기재 | 정렬 가능 여부 (기본 true) |
| `expandsTo?` | `string[]` | 미기재 | 이 컬럼으로 정렬할 때 서버에 대신 보낼 실제 필드 (가상·통합 컬럼) |
| `descFirst?` | `boolean` | 미기재 | 첫 클릭이 내림차순 |

### `TableColumnDefs`

타입 · `packages/core/src/types/column.ts`

이종 컬럼 배열.

컬럼마다 필터 값 타입이 다른데(텍스트는 string, 상태는 string[], 기간은 [Date, Date])
동종 배열 하나로는 "원소마다 각자의 V" 를 표현할 수 없다 — 존재 타입이 필요한데
TS 에 없다. TanStack 이 `ColumnDef<T, any>[]` 를 권장하는 것과 같은 이유이고,
같은 관례를 따른다. 개별 컬럼을 만들 때는 `TableColumnDef<T, V>` 로 V 를 살린다.

```ts
type TableColumnDefs<T extends RowData, Ext = {}> = Array<TableColumnDef<T, any, Ext>>;
```

관련: [`TableColumnDef`](api-engine.md#tablecolumndef)

### `TableConditions`

타입 · `packages/core/src/options/conditions.ts`

걸린 조건 가운데 행을 거르는 부분과 그 조건이 가리키는 식 열 — 쪽 · 정렬 · 묶기를 뺀 것

```ts
type TableConditions = Pick<TableRequest, "columnFilters" | "columnFilterFns" | "globalFilter" | "globalfilterFns" | "filterStages" | "virtualColumns">
  & { globalFilterFields?: string[] };
```

관련: [`TableRequest`](api-kokotable.md#tablerequest)

### `TableEdit`

타입 · `packages/core/src/options/types.ts`

편집 조정 — 열에 `edit` 가 하나라도 있으면 편집이 켜진다(기본 칸 편집). 이 옵션은 방식 · 몸짓 · 확정만 바꾼다.

```ts
interface TableEdit<T>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `mode?` | `"cell" \| "row" \| "modal"` | 미기재 | `"cell"` 칸 하나(기본) · `"row"` 행 전체를 입력으로 · `"modal"` 행 두 번 누름으로 편집 창 |
| `activate?` | `EditActivate` | 미기재 | 칸 편집으로 들어가는 몸짓 — 없으면 앱 기본값(`defaults.editActivate`), 그것도 없으면 `"doubleClick"` |
| `onCommit?` | `(value: unknown, row: T, columnId: string) => void \| Promise<unknown>` | 미기재 | 값 확정 — 자기 `edit.onCommit` 이 없는 열에서 불린다(열의 것이 이긴다). Promise 면 기다리는 동안 칸을 흐리게, 거부되면 되돌리고 오류를 보인다. 칸 편집에서 이것 없이 `onSave` 만 주면 고친 칸 하나를 담은 `onSave(patch, row)` 를 대신 부른다. |
| `onCancel?` | `(row: T) => void` | 미기재 | 편집 취소 — 칸 · 행 편집을 그만두거나, 기본 편집 창을 저장하지 않고 닫을 때 |
| `onEditRow?` | `(row: T) => void` | 미기재 | row · modal 방식에서 편집에 들어갈 때 |
| `rowId?` | `string \| null` | 미기재 | row 방식에서 편집 중인 행 id (제어형). 없으면 행 두 번 누름이 정한다 |
| `enabled?` | `(row: T) => boolean` | 미기재 | 행마다 편집을 허락할지 — `false` 인 행은 칸이 입력으로 바뀌지 않고(늘 입력 · 스위치 칸도 보기로), 행 · 편집 창 편집에도 들어가지 않는다. 없으면 모든 행. 예: `enabled: (row) => row.status !== "완료"` |
| `onSave?` | `(patch: Partial<T>, row: T) => void \| Promise<unknown>` | 미기재 | 행 저장 — row 방식의 '저장' 단추와 편집 창의 '저장'이 부른다. 칸 편집은 `onCommit` 이 없을 때 고친 칸마다 부른다. `patch` 에는 **바뀐 칸만** 담긴다(점 경로 열은 그 모양대로 중첩). 이것을 주면 row 방식은 칸마다 확정하지 않고 모았다가 저장 때 한 번에 넘긴다. Promise 면 기다리는 동안 단추를 막고, 거부되면 편집을 닫지 않고 오류를 보인다. 없으면 편집 창은 바뀐 칸마다 `onCommit`(없으면 원본에 직접 쓰기)을 부른다. |
| `onCreate?` | `(values: Partial<T>) => void \| Promise<unknown>` | 미기재 | 새 행 — 주면 표 위에 '추가' 단추가 생기고, 같은 편집 창을 빈 값으로 연다. `values` 는 입력한 칸만 담는다. 행을 실제로 넣는 것(자료 배열 · 서버 요청 뒤 다시 조회)은 앱 몫이다. Promise 규칙은 `onSave` 와 같다. |
| `onDelete?` | `(row: T) => void \| Promise<unknown>` | 미기재 | 행 삭제 — 주면 행 끝에 '삭제' 단추가 생기고, 확인 창을 거쳐 부른다. 지우는 것은 앱 몫이다 |
| `actions?` | `boolean` | 미기재 | 행 끝 글자 단추('수정' · '삭제', 편집 중 '저장' · '취소') — 기본은 `onSave` · `onCreate` · `onDelete` 가운데 하나라도 있으면 켠다. '수정'은 row · modal 방식에서만, '삭제'는 `onDelete` 가 있을 때만 보인다. 행 작업 열(`rowActions`)이 있으면 그 앞에 놓인다. |

관련: [`EditActivate`](api-engine.md#editactivate)

### `TableFeature`

타입 · `packages/core/src/options/types.ts`

표 기능 — 기본으로 묶기만 꺼져 있다

```ts
type TableFeature =
  | "sort" | "multiSort" | "filters" | "search" | "page" | "group"
  | "columnMenu" | "columnDrag" | "columnResize" | "columnVisibility" | "appliedFilters";
```

### `TableFilters`

타입 · `packages/core/src/options/types.ts`

필터 — 입력칸이 보이는 값

```ts
interface TableFilters
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `values` | `Readonly<Record<string, unknown>>` | 해당 없음 (필수) | 열 id → 값 |
| `operators` | `Readonly<Record<string, FilterOperator>>` | 해당 없음 (필수) | 열 id → 연산자 — 열의 기본 연산자와 다른 것만(`initial.operators` 와 같은 모양) |
| `set` | `(id: string, value: unknown, operator?: FilterOperator) => void` | 해당 없음 (필수) | 하나: `set("district", ["강남구"])`, 여럿: `set({ built: 2015, households: 1000 })`. 입력칸의 값을 바꾼다 — `apply: "button"`(기본)이면 `table.apply()` 를 불러야 조회에 걸린다. |
| `set` | `(values: Record<string, unknown>) => void` | 해당 없음 (필수) | 하나: `set("district", ["강남구"])`, 여럿: `set({ built: 2015, households: 1000 })`. 입력칸의 값을 바꾼다 — `apply: "button"`(기본)이면 `table.apply()` 를 불러야 조회에 걸린다. |
| `clear` | `(id?: string) => void` | 해당 없음 (필수) | 하나 또는 전부 지우기 — `set` 처럼 `apply: "button"` 이면 `table.apply()` 가 필요하다 |

관련: [`FilterOperator`](api-kokotable.md#filteroperator)

### `TableFormulaColumns`

타입 · `packages/core/src/options/types.ts`

사용자가 화면에서 식을 적어 더하는 열 — 서버 모드는 서버가, 클라이언트 모드는 표 엔진이 같은 뜻으로 계산한다

```ts
type TableFormulaColumns = boolean | {
  // 한 번에 둘 수 있는 식 열 수 (기본 10)
  max?: number;
  // 식 열 카드에 필터 입력을 붙인다 (기본 true)
  filter?: boolean;
  // 식을 바꾸면 바로 조회할지, '검색' 버튼으로 걸지 (기본 instant)
  apply?: ApplyMode;
};
```

관련: [`ApplyMode`](api-kokotable.md#applymode)

### `TableGroup`

타입 · `packages/core/src/options/types.ts`

묶기

```ts
interface TableGroup<T>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `by` | `readonly string[]` | 해당 없음 (필수) | 묶은 열 (위 → 아래) |
| `set` | `(by: ReadonlyArray<GroupByEntry<T>>) => void` | 해당 없음 (필수) | 묶을 열을 바꾼다. 위 단계부터 적고, 빈 배열이면 묶기를 푼다. |
| `items` | `ReadonlyArray<FlatItem<T>>` | 해당 없음 (필수) | 화면 순서로 편 묶음 · 행 |
| `expand` | `ExpandState \| undefined` | 해당 없음 (필수) | 펼침 상태 |
| `loadMore?` | `(path: GroupPath) => void` | 미기재 | 묶음 안의 '더 보기' — 다음 행이나 하위 묶음을 이어 보인다. 두 모드 모두 있다 |
| `retry?` | `(path: GroupPath) => void` | 미기재 | 서버 묶기 — 받지 못한 묶음 다시 부르기 |

관련: [`GroupByEntry`](api-kokotable.md#groupbyentry) · [`FlatItem`](api-engine.md#flatitem) · [`ExpandState`](api-engine.md#expandstate) · [`GroupPath`](api-engine.md#grouppath)

### `TableInitial`

타입 · `packages/core/src/options/types.ts`

처음 상태 — 말하듯 적는다. 엔진 모양은 안에서 만든다

```ts
interface TableInitial<T>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `page?` | `number` | 미기재 | 처음 쪽(0부터) |
| `pageSize?` | `number` | 미기재 | 쪽 크기 — 없으면 앱 기본값 |
| `sort?` | `SortKey<T> \| ReadonlyArray<SortKey<T>>` | 미기재 | 정렬 — `"-idx"` · `["district", "-price"]` |
| `filters?` | `Record<string, unknown>` | 미기재 | 열 id → 필터 값 |
| `operators?` | `Record<string, FilterOperator>` | 미기재 | 열 id → 연산자 |
| `filterStages?` | `TableRequest["filterStages"]` | 미기재 | 같은 열을 한 번 더 거르는 단계 필터 — 계약 모양 그대로(드묾) |
| `search?` | `string` | 미기재 | 위쪽 검색창의 처음 값 |
| `groupBy?` | `ReadonlyArray<GroupByEntry<T>>` | 미기재 | 처음 묶기 |
| `expand?` | `number \| "all"` | 미기재 | 묶음을 몇 단계까지 펼쳐 둘지 — 두 모드 같은 뜻(1 = 맨 위 묶음만 펼침) |
| `formulaColumns?` | `ReadonlyArray<{ name: string; expr: string; type?: VirtualColumnSpec["type"] }>` | 미기재 | 처음 식 열 — 순서대로 `vc_1` · `vc_2` … 자리에 놓인다. 두 모드 같은 뜻(`formulaColumns` 와 같다) |

관련: [`SortKey`](api-kokotable.md#sortkey) · [`FilterOperator`](api-kokotable.md#filteroperator) · [`TableRequest`](api-kokotable.md#tablerequest) · [`GroupByEntry`](api-kokotable.md#groupbyentry) · [`VirtualColumnSpec`](api-engine.md#virtualcolumnspec)

### `TableMore`

타입 · `packages/core/src/pagination/infinite.ts`

무한 스크롤(`infinite: true`)의 상태 — `table.more`. 묶은 동안에는 쪽으로 나누므로 없다

```ts
interface TableMore
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `loaded` | `number` | 해당 없음 (필수) | 지금까지 받은 행 수 |
| `hasMore` | `boolean` | 해당 없음 (필수) | 아직 받지 않은 행이 있는가 |
| `loading` | `boolean` | 해당 없음 (필수) | 요청이 나가 있어 지금은 더 받지 않는가 |
| `error` | `Error \| undefined` | 해당 없음 (필수) | 다음 행을 받지 못한 까닭. 이미 받은 행은 그대로 있고 `load()` 가 다시 시도한다 |
| `load` | `() => void` | 해당 없음 (필수) | 다음 행을 이어 받는다. 받는 중이거나 끝까지 받았으면 아무 일도 하지 않는다 |
| `totalKnown` | `boolean` | 해당 없음 (필수) | `table.total` 이 전체 건수인가 — 서버가 `total` 을 주지 않으면 거짓이고 `table.total` 은 받은 수다 |
| `key` | `string` | 해당 없음 (필수) | 조건의 이름 — 바뀌면 처음부터 다시 받은 것이라 화면이 스크롤을 맨 위로 되돌린다 |

### `TablePreset`

타입 · `packages/core/src/addons/presetStore.ts`

저장소에 들어가는 프리셋 한 건이다 — 이름·표 식별자·공유 범위·기본 여부와 표 상태(`PresetState`)를 담는다.

```ts
interface TablePreset
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `id` | `string` | 해당 없음 (필수) | 저장된 프리셋의 ID. |
| `tableKey` | `string` | 해당 없음 (필수) | 표 식별자 — 같은 컬럼 세트를 쓰는 화면끼리 공유한다 (`usePresets` 의 `tableKey` 와 같은 값) |
| `name` | `string` | 해당 없음 (필수) | 프리셋 표시 이름. |
| `description?` | `string` | 미기재 | 짧은 설명 — 칩에 손을 올리면 툴팁으로 보인다. |
| `state` | `PresetState` | 해당 없음 (필수) | 저장한 검색·열 배치 상태. |
| `scope?` | `PresetScope` | 미기재 | 개인 또는 공용 프리셋 구분. |
| `isDefault?` | `boolean` | 미기재 | 표를 열 때 자동 적용되는 프리셋. 표 하나에 하나만 |
| `createdAt?` | `string` | 미기재 | 프리셋 생성 시각 문자열. |
| `updatedAt?` | `string` | 미기재 | 마지막 수정 시각 문자열. |
| `owner?` | `string` | 미기재 | 만든 사람 식별자 — 공유 프리셋의 수정 권한 판정은 소비 앱 몫 |

관련: [`PresetState`](api-engine.md#presetstate) · [`PresetScope`](api-engine.md#presetscope)

### `TableRememberField`

타입 · `packages/core/src/definition/types.ts`

기억할 화면 설정 항목 — 표의 `remember: { include }` 에 적는 이름이다

```ts
type TableRememberField =
  | "columnSizing" | "columnOrder" | "columnVisibility" | "columnPinning" | "pageSize" | "groupedColumnMode"
  // 그룹 행 집계 명세 — 그룹핑 설정(톱니)에서 바꾼 값
  | "aggregation";
```

### `TableRememberOption`

타입 · `packages/core/src/definition/types.ts`

표 정의의 `remember` — `true` 면 화면 설정을 모두, `{ include }` 면 고른 항목만 표 `key` 별로 localStorage 에 기억한다.

```ts
type TableRememberOption = boolean | { include?: ReadonlyArray<TableRememberField> };
```

관련: [`TableRememberField`](api-kokotable.md#tablerememberfield)

### `TableRequest`

타입 · `packages/core/src/contract.ts` · 안내: [서버 모드 › 요청 — TableRequest](guides/server-mode.md#요청--tablerequest)

표 조회 요청. 식 열의 표시 이름(`virtualColumnNames`)은 앱의 검색 상태에만 둔다.

```ts
interface TableRequest
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `filterStages?` | `FilterStage[]` | 미기재 | 기존 필터를 통과한 행에 순서대로 적용할 1~8단계. 사용하지 않으면 생략한다. |
| `columnFilterFns?` | `Record<string, FilterOperator>` | 미기재 | 컬럼별 연산자. **클라이언트에서는 상태가 아니라 파생값이다** — `TableSearch.operators` 참조 |
| `columnFilters?` | `ColumnFilterEntry[]` | 미기재 | 열 ID별 필터 값 목록. |
| `pagination?` | `Pagination` | 미기재 | 현재 쪽 번호와 쪽당 행 수. |
| `sorting?` | `SortEntry[]` | 미기재 | 우선순위 순서의 열 정렬 조건. |
| `globalFilter?` | `string` | 미기재 | 전체 검색 대상 열에서 찾을 검색어. |
| `globalFilterFields?` | `string[]` | 미기재 | 전체 검색 대상 열 — **검색어가 있을 때만** 싣는다(정의의 `globalFilterFields`, 없으면 선언한 글자 열). 서버는 자기가 허용한 열과 겹치는 것만 보고, 실제로 본 열을 응답 `meta.globalFilterFields` 로 돌려준다. 클라이언트 엔진도 같은 목록으로 찾는다 — 두 모드의 검색 범위가 같다. |
| `globalfilterFns?` | `FilterOperator` | 미기재 | 서버 전역 검색 연산자. 스키마 기본값은 `contains`다. 기본 표는 보내지 않고 클라이언트 검색은 기존 공백 무시 규칙을 쓴다. |
| `grouping?` | `string[]` | 미기재 | 그룹을 묶는 열 ID 목록. 앞의 열부터 바깥 그룹이 된다. |
| `groupExpansion?` | `GroupExpansionRequest` | 미기재 | 그룹 확장 요청 (백엔드 `GroupExpansion`). - `path` 깊이 < `grouping` 깊이 → 다음 레벨 그룹 노드(`groups.nodes`) - `path` 깊이 = `grouping` 깊이 → 말단 행(`data`) - `path: []` 가 최상위 헤더 페이지다. 없으면 서버가 `pagination` 으로 같은 값을 만든다. |
| `groupingTransforms?` | `GroupingTransforms` | 미기재 | 열 id → 묶는 단위. 날짜 · 숫자처럼 이어진 값을 구간으로 묶는다 — 키는 `grouping` 에 있는 열 (`grouping/transforms`) |
| `virtualColumns?` | `Record<string, VirtualColumnSpec>` | 미기재 | 식 열 키별 표현식과 결과 타입. |
| `aggregation?` | `Record<string, string[]>` | 미기재 | `{ "quantity": ["sum", "avg"] }` — 미지정 시 집계 없음 |

관련: [`FilterStage`](api-kokotable.md#filterstage) · [`FilterOperator`](api-kokotable.md#filteroperator) · [`ColumnFilterEntry`](api-engine.md#columnfilterentry) · [`Pagination`](api-engine.md#pagination) · [`SortEntry`](api-engine.md#sortentry) · [`GroupExpansionRequest`](api-engine.md#groupexpansionrequest) · [`GroupingTransforms`](api-engine.md#groupingtransforms) · [`VirtualColumnSpec`](api-engine.md#virtualcolumnspec)

### `TableResponse`

타입 · `packages/core/src/contract.ts` · 안내: [서버 모드 › koko 응답 — TableResponse](guides/server-mode.md#koko-응답--tableresponse)

서버 응답 봉투 — 백엔드 `TableResponse` 의 `data`·`meta`·`groups`.

그룹 노드 조회(`grouping` 있고 `groupExpansion.path` 깊이 < `grouping` 깊이)면
`data` 는 비고 `groups.nodes` 가 차며 `meta.total_count` 는 **그 레벨의 전체 그룹 수**다.
말단 행 조회·일반 조회면 `groups` 가 없고 `data` 가 찬다.

```ts
interface TableResponse<T>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `data` | `T[]` | 해당 없음 (필수) | 이 쪽의 행. 그룹 노드 조회면 빈 배열 |
| `meta?` | `TableResponseMeta \| null` | 미기재 | 전체 건수(`total_count`) 등 — 그룹 노드 조회면 그 레벨의 전체 그룹 수 |
| `groups?` | `GroupsResult \| null` | 미기재 | 그룹 노드 조회일 때만 — 다음 레벨 그룹 노드 |

관련: [`TableResponseMeta`](api-kokotable.md#tableresponsemeta) · [`GroupsResult`](api-engine.md#groupsresult)

### `TableResponseMeta`

타입 · `packages/core/src/contract.ts` · 안내: [Python 백엔드 API › 응답](guides/backend-python-api.md#응답)

서버 응답의 `meta` — 전체 건수 `total_count`(묶은 요청이면 그 레벨의 그룹 수)와 성공 · 실패 건수, 그 밖에 서버가 더 싣는 키를 담는다.

```ts
interface TableResponseMeta
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `total_count?` | `number \| null` | 미기재 | 조건에 맞는 전체 행 수. 모르면 null 또는 생략한다. |
| `failed_count?` | `number \| null` | 미기재 | 처리에 실패한 행 수. |
| `success_count?` | `number \| null` | 미기재 | 처리에 성공한 행 수. |
| `globalFilterFields?` | `string[]` | 미기재 | 요청이 `globalFilterFields` 를 보냈을 때 서버 전역 검색이 실제로 본 열. |

### `TableRowAction`

타입 · `packages/core/src/definition/types.ts`

행 작업 하나 — 작업 열의 단추와 오른쪽 클릭 메뉴 항목으로 함께 그려진다

```ts
interface TableRowAction<T extends RowData>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `id` | `string` | 해당 없음 (필수) | 행 작업을 구분하는 ID. |
| `label` | `string` | 해당 없음 (필수) | 단추의 툴팁·접근명이자 메뉴 항목 문구 |
| `icon?` | `ReactNode` | 미기재 | 행 작업 버튼의 아이콘. |
| `onClick` | `(row: T, ctx: TableRowContext) => void` | 해당 없음 (필수) | 원본 행과 선택·펼침 문맥을 받아 작업을 실행한다. |
| `show?` | `(row: T, ctx: TableRowContext) => boolean` | 미기재 | 이 행에 보일지 (기본 보임) |
| `danger?` | `boolean` | 미기재 | 지우기처럼 되돌릴 수 없는 작업 — 빨강으로 그린다 |

관련: [`TableRowContext`](api-kokotable.md#tablerowcontext)

### `TableRowActions`

타입 · `packages/core/src/definition/types.ts`

행 작업 — 작업 목록 하나가 기본 꼴이다. 열의 자리를 바꾸려면 `{ items, position, … }`,
작업 열을 자유롭게 그려야 하면 `{ render }`(이때는 오른쪽 클릭 메뉴에 항목이 생기지 않는다).

```ts
type TableRowActions<T extends RowData> =
  | ReadonlyArray<TableRowAction<T>>
  | (TableRowActionsColumn & { items: ReadonlyArray<TableRowAction<T>>; render?: never })
  | (TableRowActionsColumn & { render: (row: T, ctx: TableRowContext) => ReactNode; items?: never });
```

관련: [`TableRowAction`](api-kokotable.md#tablerowaction) · [`TableRowActionsColumn`](api-kokotable.md#tablerowactionscolumn) · [`TableRowContext`](api-kokotable.md#tablerowcontext)

### `TableRowActionsColumn`

타입 · `packages/core/src/definition/types.ts`

작업 열의 자리·머리글·폭 — 목록 꼴과 그리기 꼴이 같이 쓴다

```ts
interface TableRowActionsColumn
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `position?` | `"first" \| "last"` | 미기재 | 기본 `"last"` |
| `header?` | `ReactNode` | `""` | 행 작업 열의 머리글. |
| `size?` | `number` | `96` | 행 작업 열의 폭(px). |
| `id?` | `string` | 미기재 | 열 id. 기본 `koko-row-actions` |

### `TableRowContext`

타입 · `packages/core/src/definition/types.ts` · 안내: [행 다루기 › 함수가 받는 row와 ctx](guides/rows.md#함수가-받는-row와-ctx)

행 쪽 콜백이 행 자료와 함께 받는 것. 칸 렌더러가 TanStack 인스턴스가 아니라 값을 받듯,
정의에 적는 행의 판정·그리기 콜백도 `row.original` 을 꺼내지 않게 행 자료 `T` 와 이것을 받는다.

```ts
interface TableRowContext
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `id` | `string` | 해당 없음 (필수) | 행 id (표의 `rowId` → 앱 기본 → 자료의 `id` 칸 → `idx` 칸 → 쪽 안 순번) |
| `index` | `number` | 해당 없음 (필수) | 쪽 안의 순번 (0부터) |
| `selected` | `boolean` | 해당 없음 (필수) | 행이 선택되어 있는지 여부. |
| `expanded` | `boolean` | 해당 없음 (필수) | 이 행이나 그룹이 펼쳐져 있는지 여부. |

### `TableRowDetail`

타입 · `packages/core/src/definition/types.ts`

`row.detail` — 펼친 행 아래 그릴 상세 패널(`render`)과 펼칠 수 있는 행 판정, 모두 펼치기 단추, 펼침 열 모양을 정한다.

```ts
interface TableRowDetail<T extends RowData>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `render` | `(row: T, ctx: TableRowContext) => ReactNode` | 해당 없음 (필수) | 펼친 행 아래 패널 |
| `can?` | `(row: T, ctx: TableRowContext) => boolean` | 미기재 | 펼칠 수 있는 행 판정 |
| `expandAll?` | `boolean` | 미기재 | 머리글 "모두 펼치기" 버튼 (기본 true). 좌클릭은 토글, 우클릭은 메뉴 — 모두 펼치기 / 현재 페이지만 펼치기(페이지가 둘 이상일 때) / 모두 접기. 문구는 `labels.ui.expandAll` · `expandPage` · `collapseAll` |
| `size?` | `number` | 미기재 | 펼침 열의 폭 |
| `iconSize?` | `number` | 미기재 | 펼침 단추 아이콘 크기(px). 없으면 렌더러의 작은 아이콘 |
| `id?` | `string` | 미기재 | 펼침 열 id. 기본 `koko-row-expand`. 렌더러는 `koko-row-` 로 시작하는 열만 표시 전용 열로 다루므로 그 접두를 지킨다 |

관련: [`TableRowContext`](api-kokotable.md#tablerowcontext)

### `TableRowNumbers`

타입 · `packages/core/src/definition/types.ts`

`row.numbers` 의 객체 꼴 — 행 번호 열의 머리글 · 폭 · 열 id 를 정한다. 기본 열 id 는 `koko-row-number`

```ts
interface TableRowNumbers
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `header?` | `ReactNode` | `"#"` | 행 번호 열의 머리글. |
| `size?` | `number` | `56` | 행 번호 열의 폭(px). |
| `id?` | `string` | `"koko-row-number"` | 행 번호 열의 ID. |

### `TableRowSelect`

타입 · `packages/core/src/definition/types.ts`

`row.select` 의 객체 꼴 — 다중 · 단일 선택, 행 클릭 토글, 모두 고르기, 고를 수 있는 행 판정, 앱이 쥐는 선택을 정한다.

```ts
interface TableRowSelect<T extends RowData>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `actions?` | `(rows: T[]) => ReactNode` | 미기재 | 고른 행이 있을 때 일괄 작업 막대에 놓을 것 (`select.actions`) |
| `multi?` | `boolean` | 미기재 | 다중 선택 (기본 true). false 면 라디오 |
| `onRowClick?` | `boolean` | 미기재 | 행 아무 곳을 눌러도 토글 |
| `selectAll?` | `boolean` | 미기재 | 머리글의 '모두 고르기' (기본 true). 보이는 쪽의 행만 고른다 |
| `can?` | `(row: T, ctx: TableRowContext) => boolean` | 미기재 | 고를 수 있는 행 판정 |
| `exists?` | `(id: string) => boolean` | 미기재 | `rows` 에 없는 행이 아직 있는가. 접거나 거른 행을 뺀 `rows` 를 넘기는 표가 적는다 — 없으면 새 `rows` 에서 빠진 행을 지운 것으로 보고 선택을 푼다 |
| `selected?` | `string[]` | 미기재 | 고른 행 id 목록 — 주면 앱이 선택을 쥔다(`onSelectedChange` 와 짝) |
| `onSelectedChange?` | `(ids: string[]) => void` | 미기재 | 선택이 바뀔 때 고른 행 id 목록. `selected` 없이 주면 표가 선택을 들고 알려만 준다 |
| `size?` | `number` | 미기재 | 선택 열의 폭 |
| `id?` | `string` | 미기재 | 선택 열 id. 기본 `koko-row-select`. 렌더러는 `koko-row-` 로 시작하는 열만 표시 전용 열로 다루므로 그 접두를 지킨다 |

관련: [`TableRowContext`](api-kokotable.md#tablerowcontext)

### `TableSelectOption`

타입 · `packages/core/src/options/types.ts`

선택 — 켜면 앞에 고르기 칸, 고른 행이 있으면 일괄 작업 막대

```ts
type TableSelectOption<T extends RowData> = boolean | (Omit<TableRowSelect<T>, "actions"> & {
  // 고른 행이 있을 때 막대에 놓을 일괄 작업 — 고른 행과 표 객체를 받는다(내보내기 · 선택 지우기에 쓴다)
  actions?: (rows: T[], table: KokoTableInstance<T>) => ReactNode;
});
```

관련: [`TableRowSelect`](api-kokotable.md#tablerowselect) · [`KokoTableInstance`](api-kokotable.md#kokotableinstance)

### `TableSettings`

타입 · `packages/core/src/options/types.ts`

표 옵션의 자료 자리를 뺀 나머지

```ts
interface TableSettings<T extends RowData>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `columns` | `TableColumnDefs<T>` | 해당 없음 (필수) | 열 — `defineColumns` 로 만든 배열. 모듈 상수로 두거나 메모한다 |
| `key?` | `string` | 미기재 | 이름 — 설정 기억(`remember`) · 프리셋. 없으면 이 화면 안에서만 산다 |
| `searchIn?` | `ReadonlyArray<Path<T> \| (string & {})>` | 미기재 | 위쪽 검색창이 뒤지는 열. 기본: 선언한 글자 열 전부 |
| `apply?` | `ApplyMode` | 미기재 | 필터를 거는 때. 기본: 앱 기본값(내장 `"button"`) |
| `initial?` | `TableInitial<T>` | 미기재 | 처음 상태 |
| `features?` | `Partial<Record<TableFeature, boolean>>` | 미기재 | 표 기능 — 앱 기본값보다 우선. 내장값은 group만 false |
| `infinite?` | `boolean` | 미기재 | 무한 스크롤 — 표 끝까지 내리면 다음 행(`initial.pageSize` 만큼)을 이어 받는다. 쪽 번호 대신 받은 건수를 보인다. 묶은 동안에는 맨 위 그룹을 쪽으로 나눈다. 상태는 `table.more`. |
| `columnDefaults?` | `{ group?: boolean }` | 미기재 | 개별 열에서 group을 생략했을 때의 묶기 허용 여부. 내장값은 false |
| `rowId?` | `(row: T, index: number) => string` | 미기재 | 행 id. 기본: 앱 기본값 → 자료의 `id` → `idx` → 순번 |
| `detail?` | `((row: T) => ReactNode) \| TableRowDetail<T>` | 미기재 | 행 펼침 — 펼친 행 아래 그릴 내용 |
| `select?` | `TableSelectOption<T>` | 미기재 | 행 선택 · 일괄 작업 |
| `rowActions?` | `TableRowActions<T>` | 미기재 | 행 끝의 작업 메뉴 |
| `rowNumbers?` | `boolean \| TableRowNumbers` | 미기재 | 행 번호 칸 |
| `edit?` | `TableEdit<T>` | 미기재 | 편집 조정 — 열의 `edit` 가 편집을 켜고, 이것은 방식 · 확정을 바꾼다 |
| `embed?` | `boolean \| TableEmbed` | 미기재 | 다른 페이지 안(노션 `/embed` · iframe)에 띄우는 모양 — 조건 칸 · 검색창 · 열 도구 · 묶기 막대를 접고, 편집 · 선택 · 행 작업을 끄고, 맨 아래에 "원본에서 열기" 링크를 둔다. 걸린 조건(링크의 `tp` · `initial`)과 정렬 · 쪽은 그대로다. `features` 에 직접 켠 것은 이긴다. 링크로 켜려면 `embed: new URLSearchParams(location.search).has("embed")`. |
| `formulaColumns?` | `TableFormulaColumns` | 미기재 | 사용자가 식을 적어 더하는 열 — 두 모드 같은 뜻으로 계산한다 |
| `remember?` | `TableRememberOption` | 미기재 | 열 폭 · 순서 기억 (`key` 필요) |
| `urlSync?` | `boolean \| TableUrlSyncOptions` | 미기재 | 조건을 주소에 — 파라미터 이름은 `paramKey`(기본 `tp`) |
| `history?` | `boolean \| { limit?: number }` | 미기재 | 조건 되돌리기 |
| `cellErrors?` | `CellErrors` | 미기재 | 칸 오류 — 그 칸에 빨간 테두리와 문구 툴팁을 붙인다(서버 검증 결과 등) |
| `tanstack?` | `Partial<TableOptions<T>>` | 미기재 | TanStack 표 옵션 — 엔진 탈출구 |

관련: [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) · [`Path`](api-kokotable.md#path) · [`ApplyMode`](api-kokotable.md#applymode) · [`TableInitial`](api-kokotable.md#tableinitial) · [`TableFeature`](api-kokotable.md#tablefeature) · [`TableRowDetail`](api-kokotable.md#tablerowdetail) · [`TableSelectOption`](api-kokotable.md#tableselectoption) · [`TableRowActions`](api-kokotable.md#tablerowactions) · [`TableRowNumbers`](api-kokotable.md#tablerownumbers) · [`TableEdit`](api-kokotable.md#tableedit) · [`TableFormulaColumns`](api-kokotable.md#tableformulacolumns) · [`TableRememberOption`](api-kokotable.md#tablerememberoption)

### `TableSource`

타입 · `packages/core/src/options/types.ts`

자료 자리 — 둘 중 하나만. `rows` 면 클라이언트(브라우저가 거르고 정렬), `getRows` 면 서버(조건마다 부른다).
마운트 뒤에는 바꿀 수 없다 — 바꾸려면 React key 로 새로 마운트한다.

감싸는 훅이 자료 자리만 받을 때 쓴다: `function useOrdersTable(source: TableSource<Order>)`.

```ts
type TableSource<T> =
  | { /** 이미 있는 행. `undefined` 는 받는 중 */ rows: T[] | undefined; getRows?: never }
  | { /** 조건마다 부르는 함수 — `(request, { signal }) => api.orders(request, signal)` */ getRows: GetRows<T>; rows?: never };
```

관련: [`GetRows`](api-kokotable.md#getrows)

### `TableState`

타입 · `packages/core/src/options/types.ts`

지금 조건 스냅숏 — 속을 들여다보지 않고 저장했다가 `restore` 에 돌려준다

```ts
type TableState = { readonly __kokoTableState: true } & Record<string, unknown>;
```

### `TableStatus`

타입 · `packages/core/src/options/types.ts`

조회 상태

```ts
type TableStatus = "loading" | "refreshing" | "error" | "ready";
```

### `TableUrlSyncOptions`

타입 · `packages/core/src/definition/types.ts`

표 정의의 `urlSync` 객체 꼴 — 주소창 키(기본 `tp`), 다른 스킴의 폴백 디코더, 공유 링크 값 정규화 옵션을 정한다.

```ts
interface TableUrlSyncOptions
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `paramKey?` | `string` | 미기재 | 기본 `tp` |
| `fallback?` | `UrlSearchStateFallback` | 미기재 | koko 인코딩으로 읽히지 않을 때의 폴백 디코더 |
| `sanitize?` | `SanitizeSearchStateOptions` | 미기재 | 주소창 값 정규화 옵션 — 공유 링크는 남이 만든 값이라 늘 `sanitizeSearchState` 를 거친다(끌 수 없다). 페이지 크기 상한(`maxPageSize`, 기본 1000)·"전체"(`allowAll`)·식 열이 참조할 수 있는 필드(`virtualColumnFields`)를 여기서 연다. ```ts useKokoTable({ …, urlSync: { sanitize: { maxPageSize: 5000, allowAll: true } } }) ``` |

관련: [`SanitizeSearchStateOptions`](api-engine.md#sanitizesearchstateoptions)

### `UsePivotOptions`

타입 · `packages/core/src/pivot/usePivot.ts`

`usePivot` 의 옵션

```ts
interface UsePivotOptions
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `fields?` | `readonly { id: string; display?: PivotDisplay }[]` | 미기재 | 패널과 같은 필드 선언. 표시 선택만 바꿀 때는 집계하거나 서버에 다시 묻지 않는다. |
| `onSpecChange?` | `(spec: PivotSpec) => void` | 미기재 | 분석 설정과 결과 머리에서 같은 명세를 쓰려면 설정의 갱신 함수를 준다. |
| `getPivot?` | `PivotServerFn` | 미기재 | 서버 모드에서 피벗을 묻는 함수 — `{ request, spec }` 을 보내 긴 꼴 응답을 받는다. 보내는 도구는 앱 것 그대로. 서버 모드에서는 꼭 준다. 클라이언트 모드는 보지 않는다(브라우저가 센다). |
| `labelOf?` | `LabelResolver` | 미기재 | 축 값 → 라벨. 없으면 열 선택지 라벨(클라이언트) · 서버가 준 라벨을 쓴다 |
| `urlSync?` | `boolean` | `true` | 표 정의에 `urlSync` 가 켜져 있으면 바꾼 깊이 · 갈래와 `onSpecChange` 로 편집하는 명세를 주소(`pv`)에 싣는다. 한 표에 피벗이 여럿이거나 고정 요약이면 `false` 로 끈다. |

관련: [`PivotDisplay`](api-kokotable.md#pivotdisplay) · [`PivotSpec`](api-kokotable.md#pivotspec) · [`PivotServerFn`](api-kokotable.md#pivotserverfn) · [`LabelResolver`](api-engine.md#labelresolver)

### `cascade`

함수 · `packages/core/src/columns/props.ts` · 안내: [종속 필터](guides/filters-cascade.md)

위아래로 이어진 선택지 — `levels`(한 열이 단계 필드마다 거름) 또는 `dependsOn`(상위 열 값으로 좁힘)

```ts
function cascade<V, P = V>(spec: {
  levels: readonly string[]; items: CascadeItems<V, P> | ReadonlyArray<string | number>; tree?: boolean;
}): CascadeOptions<V, P>
function cascade<V, P = V>(spec: { dependsOn: string; items: CascadeItems<V, P> | ReadonlyArray<string | number> }): CascadeOptions<V, P>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `spec` | `{ levels: readonly string[]; items: CascadeItems<V, P> \| ReadonlyArray<string \| number>; tree?: boolean; }` | 해당 없음 (필수) | 단계 키 목록 또는 상위 필터 ID와 계층 선택지 목록. |

반환: `CascadeOptions<V, P>`

관련: [`CascadeItems`](api-engine.md#cascadeitems) · [`CascadeOptions`](api-engine.md#cascadeoptions)

### `conditions`

함수 · `packages/core/src/options/conditions.ts` · 안내: [피벗 설정 패널 › 집계 기준을 바꾸지 않고 이름과 단위 바꾸기](guides/pivot-panel.md#집계-기준을-바꾸지-않고-이름과-단위-바꾸기)

표의 요청에서 행을 거르는 조건만 꺼낸다 — 피벗 · 집계 · 내보내기가 표와 같은 행을 보게 한다.
쪽이 바뀌거나 정렬해도 값이 같아서 캐시 키로 써도 다시 세지 않는다.

```ts
const pivot = useQuery({ queryKey: ["pivot", conditions(table.request)], queryFn: … });
```

```ts
function conditions(request: TableRequest): TableConditions
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `request` | `TableRequest` | 해당 없음 (필수) | 속성은 [`TableRequest`](api-kokotable.md#tablerequest) |

반환: `TableConditions`

관련: [`TableRequest`](api-kokotable.md#tablerequest) · [`TableConditions`](api-kokotable.md#tableconditions)

### `createLocalStoragePresetStore`

함수 · `packages/core/src/addons/presetStore.ts` · 안내: [프리셋 · URL · 기억 › 프리셋 — usePresets](guides/presets-url.md#프리셋--usepresets)

localStorage 저장소 — 서버 없이 브라우저에만 남긴다.
접근 실패(사파리 프라이빗 모드·권한)는 삼키고 빈 목록으로 동작한다.

```ts
function createLocalStoragePresetStore(namespaceOrOptions?: string | LocalStoragePresetStoreOptions): PresetStore
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `namespaceOrOptions?` | `string \| LocalStoragePresetStoreOptions` | `{}` | 저장 키 접두사 또는 저장소 옵션. |

반환: `PresetStore`

관련: [`LocalStoragePresetStoreOptions`](api-engine.md#localstoragepresetstoreoptions) · [`PresetStore`](api-kokotable.md#presetstore)

### `createMemoryPresetStore`

함수 · `packages/core/src/addons/presetStore.ts` · 안내: [프리셋 · URL · 기억 › 서버에 저장하기](guides/presets-url.md#서버에-저장하기)

메모리 저장소 — 테스트·스토리·"서버가 아직 없는" 화면용.
돌려주는 객체는 매번 복사본이라 호출부가 바꿔도 내부 상태가 오염되지 않는다.

```ts
function createMemoryPresetStore(options?: MemoryPresetStoreOptions): PresetStore & {
  /** 현재 내용 (테스트용) */
  dump(): TablePreset[];
}
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `options?` | `MemoryPresetStoreOptions` | `{}` | 속성은 [`MemoryPresetStoreOptions`](api-engine.md#memorypresetstoreoptions) |

반환: `PresetStore & { /** 현재 내용 (테스트용) */ dump(): TablePreset[]; }`

관련: [`MemoryPresetStoreOptions`](api-engine.md#memorypresetstoreoptions) · [`PresetStore`](api-kokotable.md#presetstore) · [`TablePreset`](api-kokotable.md#tablepreset)

### `customOf`

함수 · `packages/core/src/columns/read.ts` · 안내: [열 정의 › 앱에서만 쓰는 정보 — custom](column-definition.md#앱에서만-쓰는-정보--custom)

소비 앱 확장 슬롯(`meta.custom`) 읽기 — 열의 `custom` 에 적은 것. 라이브러리는 읽지 않는다.
타입은 앱이 선언한 `ColumnCustom` 이다. 제네릭으로 반환 타입을 지정할 수도 있다.

```ts
function customOf<Ext = ColumnCustom>(column: ColumnMetaSource): Ext | undefined
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column` | `ColumnMetaSource` | 해당 없음 (필수) | 속성은 [`ColumnMetaSource`](api-engine.md#columnmetasource) |

반환: `Ext \| undefined`

관련: [`ColumnCustom`](api-kokotable.md#columncustom) · [`ColumnMetaSource`](api-engine.md#columnmetasource)

### `defineAggregation`

함수 · `packages/core/src/grouping/aggregate.ts` · 안내: [집계와 합계 줄 › 직접 만든 함수로 집계하기 — defineAggregation](guides/aggregation.md#직접-만든-함수로-집계하기--defineaggregation)

정의 헬퍼 — 타입만 고정한다 (`as const` 불필요)

```ts
function defineAggregation(def: AggregationDef): AggregationDef
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `def` | `AggregationDef` | 해당 없음 (필수) | 속성은 [`AggregationDef`](api-kokotable.md#aggregationdef) |

반환: `AggregationDef`

관련: [`AggregationDef`](api-kokotable.md#aggregationdef)

### `defineColumns`

함수 · `packages/core/src/columns/defineColumns.ts` · 안내: [계산 열 › 목록의 값을 하나로 줄이기 — reduce](guides/computed-columns.md#목록의-값을-하나로-줄이기--reduce)

열 배열을 표 열 정의로 만든다. 모듈 상수로 두거나 메모한다 — 렌더마다 새 배열이면 열을 다시 계산한다.

```ts
export const columns = defineColumns<Order>([
  { type: "text", key: "order_no", header: "주문번호" },
  { type: "text", key: "customer.name", header: "고객" },
  { type: "number", key: "amount", header: "금액", cell: { format: { currency: "KRW" } } },
  { header: "기간", columns: [{ type: "date", key: "ordered_at", header: "주문일" }] },
]);
```

```ts
function defineColumns<T extends RowData>(entries: ReadonlyArray<KokoColumnInput<T>>): Array<TableColumnDef<T, any>>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `entries` | `ReadonlyArray<KokoColumnInput<T>>` | 해당 없음 (필수) | 열 · 열 묶음 · 직접 쓴 TanStack 열 정의. |

반환: `Array<TableColumnDef<T, any>>`

관련: [`KokoColumnInput`](api-kokotable.md#kokocolumninput) · [`TableColumnDef`](api-engine.md#tablecolumndef)

### `defineExportFormatter`

함수 · `packages/core/src/addons/exportData.ts` · 안내: [내보내기 › 열마다 값 바꾸기 — defineExportFormatter](guides/export.md#열마다-값-바꾸기--defineexportformatter)

정의 헬퍼 — 타입만 고정한다

```ts
function defineExportFormatter(def: ExportFormatterDef): ExportFormatterDef
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `def` | `ExportFormatterDef` | 해당 없음 (필수) | 속성은 [`ExportFormatterDef`](api-kokotable.md#exportformatterdef) |

반환: `ExportFormatterDef`

관련: [`ExportFormatterDef`](api-kokotable.md#exportformatterdef)

### `defineFilterKind`

함수 · `packages/core/src/filters/kind.ts` · 안내: [구조 값 필터 › 직접 만드는 필터](guides/filters-structured.md#직접-만드는-필터)

정의 → 브랜드된 kind. `operators` 의 키 순서를 `operatorNames` 로 남긴다.
값·연산자 타입은 `operators` 에서 추론된다 (`FilterKindInput` 참조) — 나머지 필드는 그 타입으로 검사된다.

```ts
function defineFilterKind<Id extends string, TValue, TOp extends string, TRow = unknown>(def: FilterKindInput<Id, TValue, TOp, TRow>): FilterKind<Id, TValue, TOp, TRow>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `def` | `FilterKindInput<Id, TValue, TOp, TRow>` | 해당 없음 (필수) | 속성은 [`FilterKindInput`](api-engine.md#filterkindinput) |

반환: `FilterKind<Id, TValue, TOp, TRow>`

관련: [`FilterKindInput`](api-engine.md#filterkindinput) · [`FilterKind`](api-engine.md#filterkind)

### `describeColumns`

함수 · `packages/core/src/addons/describeColumns.ts`

선언된 컬럼 전부를 요약한다. display 컬럼(`koko-` 접두)은 제외한다.
필터가 숨겨진 컬럼도 포함하되 `filterHidden` 으로 표시한다 — 걸러내는 기준은 호출부가 정한다.

```ts
function describeColumns<T extends RowData>(columns: TableColumnDefs<T>): ColumnDescription[]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `columns` | `TableColumnDefs<T>` | 해당 없음 (필수) | 속성은 [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) |

반환: `ColumnDescription[]`

관련: [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) · [`ColumnDescription`](api-engine.md#columndescription)

### `extractExportData`

함수 · `packages/core/src/addons/exportData.ts` · 안내: [내보내기 › 파일에 들어가는 값](guides/export.md#파일에-들어가는-값)

인스턴스 없이 컬럼 정의 + 행 배열로 추출한다.

서버 모드에서 "전체 내보내기"는 별도 조회(예: `pageSize: PAGE_SIZE_ALL`)로 받은
행을 여기에 넘긴다. `visibility: "never"` 컬럼과 키 없는 컬럼은 항상 뺀다.

```ts
function extractExportData<T extends RowData>(source: ExtractExportDataSource<T>): ExtractedTableData<T>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `source` | `ExtractExportDataSource<T>` | 해당 없음 (필수) | 속성은 [`ExtractExportDataSource`](api-engine.md#extractexportdatasource) |

반환: `ExtractedTableData<T>`

관련: [`ExtractExportDataSource`](api-engine.md#extractexportdatasource) · [`ExtractedTableData`](api-engine.md#extractedtabledata)

### `extractTableData`

함수 · `packages/core/src/addons/exportData.ts` · 안내: [내보내기 › 파일에 들어가는 값](guides/export.md#파일에-들어가는-값)

TanStack 테이블에서 내보내기용 데이터를 추출한다.

기본: 열은 보이는 leaf 컬럼 중 display 컬럼을 뺀 것, 행은 `options.rows` → `options.selectedRows`(비지 않았으면)
→ `getPrePaginationRowModel().rows` 순. `useDataTable` 은 지금 쪽 행만 싣으므로 마지막 것은 두 모드 모두 지금 쪽이다.

```ts
function extractTableData<T extends RowData>(source: KokoTableInstance<T> | Table<T>, options?: ExtractTableDataOptions<T>): ExtractedTableData<T>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `source` | `KokoTableInstance<T> \| Table<T>` | 해당 없음 (필수) | `useKokoTable` 이 준 표(또는 TanStack 표). |
| `options?` | `ExtractTableDataOptions<T>` | `{}` | 속성은 [`ExtractTableDataOptions`](api-engine.md#extracttabledataoptions) |

반환: `ExtractedTableData<T>`

관련: [`KokoTableInstance`](api-kokotable.md#kokotableinstance) · [`ExtractTableDataOptions`](api-engine.md#extracttabledataoptions) · [`ExtractedTableData`](api-engine.md#extractedtabledata)

### `invalidateTables`

함수 · `packages/core/src/server/invalidate.ts` · 안내: [서버 모드 › 저장 뒤 다시 받기](guides/server-mode.md#저장-뒤-다시-받기)

마운트된 표를 다시 받게 한다 — 저장 · 삭제 뒤, 그 자료를 보여 주는 다른 화면의 표까지 새로 받을 때.

- 인자가 없으면 마운트된 표 전부.
- 글자면 표 옵션 `key` 가 그와 같거나 `그 글자:` · `그 글자/` 로 시작하는 표(`"orders"` → `orders` · `orders:list`).
- 함수면 그 함수가 `true` 를 돌려주는 `key` 의 표. `key` 가 없는 표는 인자 없이 부를 때만 다시 받는다.

클라이언트 모드(`rows`) 표는 앱이 행을 넘기므로 아무 일도 하지 않는다 — 앱이 자기 자료를 새로 받는다.
react-query 를 쓰는 앱은 `invalidateQueries` 옆에서 같이 부른다.

```ts
function invalidateTables(match?: string | ((key: string) => boolean)): number
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `match?` | `string \| ((key: string) => boolean)` | 미기재 | 표 key, key 앞부분, 또는 key 를 받는 판별 함수. |

반환: `number` — 다시 받게 한 표 수.

### `load`

함수 · `packages/core/src/columns/props.ts` · 안내: [선택 · 목록 필터 › 서버에서 선택지 받기 — load](guides/filters-list.md#서버에서-선택지-받기--load)

목록을 돌려주는 함수를 선택지로 — 앱이 쓰는 데이터 도구(fetch · react-query)를 그대로 부른다

```ts
function load<I extends OptionItem<unknown>>(fn: () => readonly I[] | Promise<readonly I[]>): LoadedOptions<I>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `fn` | `() => readonly I[] \| Promise<readonly I[]>` | 해당 없음 (필수) | 선택지 배열을 동기 또는 비동기로 반환하는 로더. |

반환: `LoadedOptions<I>`

관련: [`OptionItem`](api-kokotable.md#optionitem) · [`LoadedOptions`](api-kokotable.md#loadedoptions)

### `orderPivotColumns`

함수 · `packages/core/src/pivot/analysis.ts` · 안내: [피벗 분석 › 결과 열의 순서 — columnOrder](guides/pivot-analysis.md#결과-열의-순서--columnorder)

집계·셀·행은 그대로 두고 형제 열만 재배치한다. 새 열은 같은 부모의 뒤에 붙인다.

```ts
function orderPivotColumns(result: PivotResult, spec: PivotSpec): PivotResult
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `result` | `PivotResult` | 해당 없음 (필수) | 속성은 [`PivotResult`](api-kokotable.md#pivotresult) |
| `spec` | `PivotSpec` | 해당 없음 (필수) | 속성은 [`PivotSpec`](api-kokotable.md#pivotspec) |

반환: `PivotResult`

관련: [`PivotResult`](api-kokotable.md#pivotresult) · [`PivotSpec`](api-kokotable.md#pivotspec)

### `pivotColumnRef`

함수 · `packages/core/src/pivot/analysis.ts` · 안내: [피벗 분석 › 필요한 그룹만 남기기](guides/pivot-analysis.md#필요한-그룹만-남기기)

화면의 열 키에서 저장할 원본 경로를 얻는다.

```ts
function pivotColumnRef(result: PivotResult, spec: PivotSpec, leafKey: string): PivotColumnRef | undefined
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `result` | `PivotResult` | 해당 없음 (필수) | 속성은 [`PivotResult`](api-kokotable.md#pivotresult) |
| `spec` | `PivotSpec` | 해당 없음 (필수) | 속성은 [`PivotSpec`](api-kokotable.md#pivotspec) |
| `leafKey` | `string` | 해당 없음 (필수) | 설명 미기재 |

반환: `PivotColumnRef \| undefined`

관련: [`PivotResult`](api-kokotable.md#pivotresult) · [`PivotSpec`](api-kokotable.md#pivotspec) · [`PivotColumnRef`](api-kokotable.md#pivotcolumnref)

### `pivotColumnRefs`

함수 · `packages/core/src/pivot/analysis.ts` · 안내: [피벗 분석 › 결과 열의 순서 — columnOrder](guides/pivot-analysis.md#결과-열의-순서--columnorder)

전체 머리 메뉴에 사용할 열 경로를 한 번에 만든다.

```ts
function pivotColumnRefs(result: PivotResult, spec: PivotSpec): Map<string, PivotColumnRef>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `result` | `PivotResult` | 해당 없음 (필수) | 속성은 [`PivotResult`](api-kokotable.md#pivotresult) |
| `spec` | `PivotSpec` | 해당 없음 (필수) | 속성은 [`PivotSpec`](api-kokotable.md#pivotspec) |

반환: `Map<string, PivotColumnRef>`

관련: [`PivotResult`](api-kokotable.md#pivotresult) · [`PivotSpec`](api-kokotable.md#pivotspec) · [`PivotColumnRef`](api-kokotable.md#pivotcolumnref)

### `planChart`

함수 · `packages/core/src/pivot/chart.ts` · 안내: [피벗 색칠 · 차트 › 차트 라이브러리로 직접 그리기 — pivot.chart()](guides/pivot-visuals.md#차트-라이브러리로-직접-그리기--pivotchart)

피벗 결과 → 차트 추천 모양 + 긴 꼴 자료. 지금 보이는 깊이 · 갈래 그대로(P1: 같은 레벨끼리만 견준다).

- 가로축: 한 축만 있으면 그 축, 둘이면 행 그룹(`x: "columns"` 면 열 그룹). 색: 남은 축
- 넘침: 계열 10개 넘으면 상위 9 + 기타, 명목형 가로축 50개 넘으면 상위 30 + 기타, 둘 다 넘치면 히트맵
- 쌓기 추천: 합계 · 개수이고 색 축이 명목형일 때만(그 외는 `note` 로 안내)
- 겹치는 관계 갈래(한 주문의 여러 품목): 갈래의 합이 원본 소계와 다르거나 확인할 수 없으면 쌓지도 기타로 더하지도 않는다
- 모양: 고른 대로, 없으면 추천(순서형 가로축 눈금이 30개 넘으면 선 · 면적)
- 시간 축(연도 · 연-월 · 연-분기와 그 연도 띠)은 빈 기간을 채운다 — 합계 · 개수는 0

```ts
function planChart(result: PivotResult, spec: PivotSpec, options?: PivotChartOptions & { valueKey?: string; bucketLabel?: BucketLabel }): PivotChartPlan
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `result` | `PivotResult` | 해당 없음 (필수) | 그 명세로 센 피벗 결과(`usePivot().result`). |
| `spec` | `PivotSpec` | 해당 없음 (필수) | 깊이 · 경로를 담은 명세(`usePivot` 에 준 것 + 지금 깊이 · 경로면 결과와 맞는다). |
| `options?` | `PivotChartOptions & { valueKey?: string; bucketLabel?: BucketLabel }` | `{}` | 그릴 값 키(없으면 첫 값) · 모양 · 가로축 · 채운 기간의 이름(결과에 준 `bucketLabel` 과 같은 것). |

반환: `PivotChartPlan`

관련: [`PivotResult`](api-kokotable.md#pivotresult) · [`PivotSpec`](api-kokotable.md#pivotspec) · [`PivotChartOptions`](api-kokotable.md#pivotchartoptions) · [`BucketLabel`](api-engine.md#bucketlabel) · [`PivotChartPlan`](api-kokotable.md#pivotchartplan)

### `safeLinkHref`

함수 · `packages/core/src/columns/link.ts` · 안내: [셀 정의 › 링크](cell-definition.md#링크)

링크 셀 href 검사 — 행 값(서버 데이터)으로 만든 주소가 스크립트 실행·외부 이동이 되지 않게 한다.

- 허용: `/` 하나로 시작하는 앱 안 경로(`/item/1`), `?…`·`#…` 상대 주소.
  `//host`·`/\host` 는 다른 호스트로 가는 주소(protocol-relative)라 거부한다.
- `allowExternal` 이면 `http:`/`https:` 절대 URL 도 허용한다.
- 그 밖(`javascript:`·`data:`·`vbscript:`·`mailto:`·상대 경로 `item/1` 등)은 거부한다.

브라우저 URL 파서처럼 탭·줄바꿈과 앞뒤 제어 문자를 먼저 지운 값을 검사하고 **그 값을 돌려준다.**
거부하면 `undefined`.

```ts
function safeLinkHref(href: unknown, options?: SafeLinkHrefOptions): string | undefined
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `href` | `unknown` | 해당 없음 (필수) | 안전한 프로토콜인지 검사할 링크 주소. |
| `options?` | `SafeLinkHrefOptions` | `{}` | 속성은 [`SafeLinkHrefOptions`](api-engine.md#safelinkhrefoptions) |

반환: `string \| undefined`

관련: [`SafeLinkHrefOptions`](api-engine.md#safelinkhrefoptions)

### `sanitizePivotAnalysis`

함수 · `packages/core/src/pivot/analysis.ts` · 안내: [피벗 분석 › 결과 열의 순서 — columnOrder](guides/pivot-analysis.md#결과-열의-순서--columnorder)

주소·프리셋·편집기에서 현재 축이나 값과 맞지 않는 조건을 제거한다.

```ts
function sanitizePivotAnalysis(spec: PivotSpec): PivotSpec
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `spec` | `PivotSpec` | 해당 없음 (필수) | 속성은 [`PivotSpec`](api-kokotable.md#pivotspec) |

반환: `PivotSpec`

관련: [`PivotSpec`](api-kokotable.md#pivotspec)

### `toCsv`

함수 · `packages/core/src/addons/exportData.ts` · 안내: [내보내기 › CSV 옵션 — toCsv](guides/export.md#csv-옵션--tocsv)

`ExtractedTableData` → CSV 문자열

```ts
function toCsv<T>(data: ExtractedTableData<T>, options?: CsvOptions): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `data` | `ExtractedTableData<T>` | 해당 없음 (필수) | 속성은 [`ExtractedTableData`](api-engine.md#extractedtabledata) |
| `options?` | `CsvOptions` | `{}` | 속성은 [`CsvOptions`](api-engine.md#csvoptions) |

반환: `string`

관련: [`ExtractedTableData`](api-engine.md#extractedtabledata) · [`CsvOptions`](api-engine.md#csvoptions)

### `useKokoTable`

훅 · `packages/core/src/options/useKokoTable.ts` · 안내: [클라이언트 · 서버 고르기 › 같은 선언, 두 모드](guides/data-modes.md#같은-선언-두-모드)

표 하나를 만든다 — `rows` 면 클라이언트, `getRows` 면 서버.

```tsx
const table = useKokoTable({ rows: orders, columns });                                  // 브라우저가 거르고 정렬한다
const table = useKokoTable({ getRows: fetchOrders, columns, initial: { pageSize: 50 } }); // 조건마다 서버에 묻는다
return <KokoTable table={table} />;
```

옵션 객체는 렌더마다 새로 만들어도 된다. 열 배열은 모듈 상수로 두거나 메모한다(TanStack 과 같은 규칙).
`getRows` 가 렌더마다 새로 만들어져도 다시 부르지 않는다 — 다시 부르는 기준은 조건과 `table.refetch()` 다.
자료 칸(`rows` / `getRows`)은 마운트 동안 바꿀 수 없다 — 다른 자료면 React key 로 다시 마운트한다.

```ts
function useKokoTable<T extends RowData>(options: KokoTableOptions<T>): KokoTableInstance<T>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `options` | `KokoTableOptions<T>` | 해당 없음 (필수) | 속성은 [`KokoTableOptions`](api-kokotable.md#kokotableoptions) |

반환: `KokoTableInstance<T>`

관련: [`KokoTableOptions`](api-kokotable.md#kokotableoptions) · [`KokoTableInstance`](api-kokotable.md#kokotableinstance)

### `usePagedPivot`

훅 · `packages/core/src/pivot/usePagedPivot.ts` · 안내: [피벗 페이지 나누기 › 화면 만들기](guides/pivot-pages.md#화면-만들기)

적용된 명세로만 그룹 페이지를 조회한다. 앱은 결과와 소계 · 총계를 직접 제공한다.

```ts
function usePagedPivot(options: PagedPivotOptions): { pivot: PivotState; activeSpec: PivotSpec; page: number; pageSize: number; pageCount: number; groupCount: number | undefined; setPage: (next: number) => void; setPageSize: (next: number) => void; importSpec(raw: unknown): boolean; }
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `options` | `PagedPivotOptions` | 해당 없음 (필수) | 속성은 [`PagedPivotOptions`](api-kokotable.md#pagedpivotoptions) |

반환: `{ pivot: PivotState; activeSpec: PivotSpec; page: number; pageSize: number; pageCount: number; groupCount: number \| undefined; setPage: (next: number) => void; setPageSize: (next: number) => void; importSpec(raw: unknown): boolean; }`

관련: [`PagedPivotOptions`](api-kokotable.md#pagedpivotoptions) · [`PivotState`](api-kokotable.md#pivotstate) · [`PivotSpec`](api-kokotable.md#pivotspec)

### `usePivot`

훅 · `packages/core/src/pivot/usePivot.ts` · 안내: [피벗 › usePivot이 돌려주는 값](guides/pivot.md#usepivot이-돌려주는-값)

표와 같은 조건의 교차표.

```tsx
const pivot = usePivot(table, spec, { getPivot: askPivot });
return <PivotTable pivot={pivot} />; // 세는 중 · 오류와 다시 시도 · 깊이 · 자세히 보기까지
```

```ts
function usePivot<T extends RowData>(table: KokoTableInstance<T>, spec: PivotSpec, options?: UsePivotOptions): PivotState
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `table` | `KokoTableInstance<T>` | 해당 없음 (필수) | `useKokoTable` 의 표. |
| `spec` | `PivotSpec` | 해당 없음 (필수) | 피벗 명세(축 · 값). 모듈 상수로 두거나 메모한다. |
| `options?` | `UsePivotOptions` | `{}` | 서버 모드의 `getPivot`, 라벨 해석. |

반환: `PivotState`

관련: [`KokoTableInstance`](api-kokotable.md#kokotableinstance) · [`PivotSpec`](api-kokotable.md#pivotspec) · [`UsePivotOptions`](api-kokotable.md#usepivotoptions) · [`PivotState`](api-kokotable.md#pivotstate)

### `usePresets`

훅 · `packages/core/src/addons/usePresets.ts` · 안내: [프리셋 · URL · 기억 › 프리셋 — usePresets](guides/presets-url.md#프리셋--usepresets)

`PresetStore` 를 붙여 프리셋 목록·저장·적용·기본 지정을 한 곳에서 다루는 훅이다.
조작이 끝날 때마다 `store.list` 를 다시 읽는다. `table` 을 주면 표 상태를 읽고 쓰고, 없으면 `onApply` 가 적용을 맡는다.

```ts
function usePresets<T extends RowData>(options: UsePresetsOptions<T>): Presets
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `options` | `UsePresetsOptions<T>` | 해당 없음 (필수) | 속성은 [`UsePresetsOptions`](api-engine.md#usepresetsoptions) |

반환: `Presets`

관련: [`UsePresetsOptions`](api-engine.md#usepresetsoptions) · [`Presets`](api-engine.md#presets)

### `withPivotColumnOrder`

함수 · `packages/core/src/pivot/analysis.ts` · 안내: [피벗 분석 › 결과 열의 순서 — columnOrder](guides/pivot-analysis.md#결과-열의-순서--columnorder)

화면에 놓인 잎 열 순서를 명세의 `columnOrder` 로 옮긴다. 들어간 갈래 밖의 형제는 이전 자리를 유지한다.
원래 경로를 모르는 열(축보다 얕게 접은 결과)이 있으면 저장할 수 없어 `undefined` 다.

```ts
function withPivotColumnOrder(result: PivotResult, spec: PivotSpec, leafKeys: readonly string[]): PivotSpec | undefined
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `result` | `PivotResult` | 해당 없음 (필수) | 속성은 [`PivotResult`](api-kokotable.md#pivotresult) |
| `spec` | `PivotSpec` | 해당 없음 (필수) | 속성은 [`PivotSpec`](api-kokotable.md#pivotspec) |
| `leafKeys` | `readonly string[]` | 해당 없음 (필수) | 설명 미기재 |

반환: `PivotSpec \| undefined`

관련: [`PivotResult`](api-kokotable.md#pivotresult) · [`PivotSpec`](api-kokotable.md#pivotspec)
