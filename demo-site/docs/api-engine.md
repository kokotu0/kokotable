# API 참조 — `kokotable/engine`

`kokotable/engine`에서 가져오는 이름 551개를 이름마다 한 절씩 적었습니다. 절마다 시그니처, 인자, 반환값, 속성이 있습니다. 이름과 한 줄 설명만 훑으려면 [API 목록](api.md#kokotableengine)을 보세요.

렌더러나 프리셋 팩을 만들거나 표를 손으로 조립할 때 쓰는 이름입니다. 조립 훅(`useTableSearch` · `useTableData` · `useGrouping` · `useUrlSync`), 상태 codec, 필터 엔진, 연산자 표, 클라이언트 파이프라인, 소스 어댑터, meta 접근자(`…Of`), 구조 값 열의 세터가 여기 있습니다. 배열로 [피벗 교차표](guides/pivot.md)를 만들 때는 여기서 `runClientPivot`을 가져옵니다. 안내: [확장 계약 설계](extension-design.md).

**읽는 법.** 타입은 소스에 적힌 그대로 옮겨 제네릭과 overload가 남아 있고, 상속한 속성은 이 타입에 적용된 타입 인자로 보입니다. 기본값 칸에 값이 있으면 JSDoc `@default`나 인자 초깃값입니다. `없음`은 기본값이 없다고 적힌 것, `미기재`는 기본 동작이 문서에 없는 것, `해당 없음 (필수)`는 꼭 넘겨야 하는 속성·인자입니다. Provider나 앱 기본값을 주면 여기 적힌 내장값보다 그 값이 먼저입니다.

하려는 일에서 출발하려면 [작업별 핵심 API](api.md#작업별-핵심-api)를 보세요. 다른 진입점에서 먼저 내보낸 이름은 그 진입점의 절로 연결합니다. 이 글은 `npm run api:surface`가 코드의 타입과 JSDoc에서 만들므로, 고칠 내용은 소스의 JSDoc에 적습니다.

## 전체 참조

### `AGG_FUNCS_BY_TYPE`

값 · `packages/core/src/pivot/runClientPivot.ts`

컬럼 타입별 사용 가능한 집계(열 `agg` 와 같은 소문자 id) — 백엔드 `COLUMN_TYPE_AGG_FUNCS`

```ts
const AGG_FUNCS_BY_TYPE: Record<string, Lowercase<PivotAggFunc>[]>
```

관련: [`PivotAggFunc`](api-kokotable.md#pivotaggfunc)

### `AGG_LABELS`

값 · `packages/core/src/grouping/aggregate.ts`

내장 집계 키 → 긴 라벨(`sum` → "합계") — 내장 세트 기준, 사용자 집계는 `aggregationLabels(registry)`.

```ts
const AGG_LABELS: Record<AggFnKey, string>
```

관련: [`AggFnKey`](api-engine.md#aggfnkey)

### `AGG_SHORT_LABELS`

값 · `packages/core/src/grouping/aggregate.ts`

내장 집계 키 → 칩에 쓰는 짧은 라벨(`sum` → "합") — 내장 세트 기준.

```ts
const AGG_SHORT_LABELS: Record<AggFnKey, string>
```

관련: [`AggFnKey`](api-engine.md#aggfnkey)

### `ALL_FILTER_VALUE`

값 · `packages/core/src/filters/list.ts`

"전체" 선택 — 서버가 필터를 통째로 건너뛴다

```ts
const ALL_FILTER_VALUE: "_ALL_SELECTED"
```

### `AggFnKey`

타입 · `packages/core/src/grouping/aggregate.ts`

내장 집계 함수 키 — 백엔드 `AGG_FUNCS` 와 이름을 맞춘다.
서버에 없는 것(`median`·`stddev`·`ratio`·`mode`)은 클라이언트 전용이다.
`Record<AggFnKey, …>`(라벨·칩 색) 는 내장 키만 가진다.

```ts
type AggFnKey =
  | "sum" | "avg" | "median" | "min" | "max"
  | "stddev" | "count" | "count_distinct" | "count_true" | "ratio" | "mode";
```

### `AggProp`

타입 · `packages/core/src/columns/props.ts`

`agg` — 켜고 끄기, 또는 함수 목록. 목록 없이 켜면 숫자는 `sum`, 그 밖은 `count_distinct`

```ts
type AggProp = boolean | { aggregations?: AggregationId[] };
```

관련: [`AggregationId`](api-kokotable.md#aggregationid)

### `AggRenderFn`

타입 · `packages/core/src/types/column.ts`

커스텀 집계 렌더러 — `(values, column)` 규약.
`column` 은 렌더러 패키지의 컬럼 인스턴스(TanStack `Column`)라 코어에서는 `unknown` 이다.

```ts
type AggRenderFn = (values: AggRenderValues, column?: unknown) => ReactNode;
```

관련: [`AggRenderValues`](api-engine.md#aggrendervalues)

### `AggRenderMeta`

타입 · `packages/core/src/columns/presets/composite.ts`

열 meta 의 합성 집계 슬라이스 — 그룹 행 집계 셀을 그리는 `aggRender` 를 담는다. 읽기는 `aggRenderOf`.

```ts
interface AggRenderMeta
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `aggRender?` | `AggRenderFn` | 미기재 | 합성 집계 행 렌더러 — `({ value, columnId, allAggregates }, column)` 로 불린다 |

관련: [`AggRenderFn`](api-engine.md#aggrenderfn)

### `AggRenderValues`

타입 · `packages/core/src/types/column.ts`

`meta.aggRender` 가 받는 값 — mui `AggRenderProps` 와 같은 모양

```ts
interface AggRenderValues
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `unknown` | 해당 없음 (필수) | 선택된(또는 첫) 집계 함수의 값 |
| `columnId` | `string` | 해당 없음 (필수) | 대상 열의 ID. |
| `allAggregates` | `Record<string, Record<string, unknown>>` | 해당 없음 (필수) | 이 그룹 노드의 집계 전체 (`node.aggregates`) — 다른 컬럼의 값도 볼 수 있다 |

### `AggregateContext`

타입 · `packages/core/src/grouping/aggregate.ts`

집계 함수 `compute` 가 받는 둘째 인자 — 전체 건수·대상 컬럼처럼 값 배열 밖의 정보를 담는다.

```ts
interface AggregateContext
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `totalCount?` | `number` | 미기재 | `ratio` 계산 기준 — 전체 건수 |
| `columnId?` | `string` | 미기재 | 집계 대상 컬럼 (`aggregateRows` 가 채운다) |

### `AggregateResult`

타입 · `packages/core/src/grouping/aggregate.ts`

`{ 컬럼: { 함수: 값 } }` — 서버 응답 `aggregates` 와 같은 모양

```ts
type AggregateResult = Record<string, AggregateValues>;
```

관련: [`AggregateValues`](api-engine.md#aggregatevalues)

### `AggregateValues`

타입 · `packages/core/src/grouping/aggregate.ts`

컬럼 하나의 `{ 함수: 값 }` — 내장 키는 자동완성, 사용자 집계는 문자열 키

```ts
type AggregateValues = Partial<Record<AggFnKey, unknown>> & Record<string, unknown>;
```

관련: [`AggFnKey`](api-engine.md#aggfnkey)

### `AggregationRegistryContext`

컴포넌트 · 값 · `packages/core/src/grouping/aggregationRegistry.ts`

렌더러의 Provider 가 등록한 집계(`p90` 같은 것)를 코어 훅에 건네는 문맥.

코어는 렌더러 Provider 를 볼 수 없어, 이 자리가 없으면 Provider 에만 등록한 집계가 칩에는 보여도
클라이언트 모드 그룹 행의 계산에는 전역 레지스트리만 쓰여 빈 값이 된다. 렌더러 Provider 가 채우고
`useClientTable` 이 읽는다. 비어 있으면 전역 `aggregations` 그대로다.

```ts
const AggregationRegistryContext: Context<Registry<AggregationDef> | undefined>
```

관련: [`Registry`](api-engine.md#registry) · [`AggregationDef`](api-kokotable.md#aggregationdef)

### `AggregationSpec`

타입 · `packages/core/src/grouping/aggregate.ts`

컬럼 → 적용할 집계 함수들 (사용자 집계 id 포함)

```ts
type AggregationSpec = Record<string, AggregationId[]>;
```

관련: [`AggregationId`](api-kokotable.md#aggregationid)

### `AiColumnMeta`

타입 · `packages/core/src/addons/aiColumnMeta.ts`

AI 에 전달할 컬럼 메타데이터

```ts
interface AiColumnMeta
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `key` | `string` | 해당 없음 (필수) | 검색 조건에서 사용할 열 키. |
| `header` | `string` | 해당 없음 (필수) | 열의 표시 이름. |
| `type` | `AiColumnType` | 해당 없음 (필수) | AI에 제공할 열 타입. |
| `options?` | `Array<{ value: string; label: string }>` | 미기재 | 선택 가능한 값과 표시 이름 목록. |
| `inner?` | `AiInnerColumnMeta[]` | 미기재 | relation 타입일 때의 하위 컬럼 — groups 조건의 column 으로 쓸 수 있는 것들 |

관련: [`AiColumnType`](api-engine.md#aicolumntype) · [`AiInnerColumnMeta`](api-engine.md#aiinnercolumnmeta)

### `AiColumnType`

타입 · `packages/core/src/addons/aiColumnMeta.ts`

AI 검색 계약의 컬럼 타입이다 — 컬럼의 `filter.variant`(없으면 dataType)에서 `toAiColumnType` 이 고른다.

```ts
type AiColumnType =
  | "text" | "number" | "date" | "select" | "multiSelect" | "boolean" | "relation";
```

### `AiInnerColumnMeta`

타입 · `packages/core/src/addons/aiColumnMeta.ts`

관계(1:N) 컬럼 안쪽 필드 — 구성품·주문상세처럼 자식 행을 가진 컬럼용

```ts
interface AiInnerColumnMeta
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `key` | `string` | 해당 없음 (필수) | 관계 데이터 안의 필드 키. |
| `header` | `string` | 해당 없음 (필수) | 하위 필드의 표시 이름. |
| `type` | `"text" \| "number" \| "date"` | 해당 없음 (필수) | 하위 필드의 값 타입. |

### `AlignProp`

타입 · `packages/core/src/columns/props.ts`

열의 `align` 칸 — 글자면 칸 정렬, `{ cell, header }` 면 칸·머리글을 따로 정한다.

```ts
type AlignProp = CellAlign | { cell?: CellAlign; header?: CellAlign };
```

관련: [`CellAlign`](api-engine.md#cellalign)

### `AnyContentSource`

타입 · `packages/core/src/types/table.ts`

본문 영역(`CardContent` 등)이 받는 값 — 내용 소스, TanStack 인스턴스, `DataTable` 가운데 무엇이든 된다.

```ts
type AnyContentSource<T extends RowData> = ContentSource<T> | Table<T> | DataTable<T>;
```

관련: [`ContentSource`](api-engine.md#contentsource) · [`DataTable`](api-engine.md#datatable)

### `AnyFilterKind`

타입 · `packages/core/src/filters/filterKind.ts`

아무 필터 kind — 값 · 연산자 타입을 묻지 않고 kind 객체를 받는 자리에 쓴다.

```ts
type AnyFilterKind = FilterKind<any, any, any, any>;
```

관련: [`FilterKind`](api-engine.md#filterkind)

### `AnyFilterSource`

타입 · `packages/core/src/types/table.ts`

`FilterArea` 등이 받는 값. 테이블 인스턴스든 검색 상태든 상관없다.

표 화면은 `table={table}`, 카드 화면은 `source={search}` 로 넘길 수 있다.

```ts
type AnyFilterSource<T extends RowData> = FilterSource | Table<T> | DataTable<T>;
```

관련: [`FilterSource`](api-engine.md#filtersource) · [`DataTable`](api-engine.md#datatable)

### `AnyPaginationSource`

타입 · `packages/core/src/types/table.ts`

페이지 영역(`Pagination`)이 받는 값 — 페이지 소스, TanStack 인스턴스, `DataTable` 가운데 무엇이든 된다.

```ts
type AnyPaginationSource<T extends RowData> = PaginationSource | Table<T> | DataTable<T>;
```

관련: [`PaginationSource`](api-engine.md#paginationsource) · [`DataTable`](api-engine.md#datatable)

### `AnySelectionSource`

타입 · `packages/core/src/types/table.ts`

선택 영역(`SelectionBar`)이 받는 값 — 선택 소스, TanStack 인스턴스, `DataTable` 가운데 무엇이든 된다.

```ts
type AnySelectionSource<T extends RowData> = SelectionSource<T> | Table<T> | DataTable<T>;
```

관련: [`SelectionSource`](api-engine.md#selectionsource) · [`DataTable`](api-engine.md#datatable)

### `AnySortSource`

타입 · `packages/core/src/types/table.ts`

정렬 조작(`SortControl`)이 받는 값 — 정렬 소스, TanStack 인스턴스, `DataTable` 가운데 무엇이든 된다.

```ts
type AnySortSource<T extends RowData> = SortSource | Table<T> | DataTable<T>;
```

관련: [`SortSource`](api-engine.md#sortsource) · [`DataTable`](api-engine.md#datatable)

### `ApplyPresetHandlers`

타입 · `packages/core/src/addons/preset.ts`

`applyPresetState` 가 표 상태 밖의 값을 돌려줄 곳이다 — density 와 피벗 명세.

```ts
interface ApplyPresetHandlers
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `pivotOnly?` | `boolean` | 미기재 | 피벗만 적용하고 표의 검색 조건과 열 설정은 그대로 둔다. |
| `setDensity?` | `(density: PresetDensity) => void` | 미기재 | 저장된 density 를 받을 곳. 미지정이면 density 는 무시된다 |
| `setPivot?` | `(spec: PivotSpec) => void` | 미기재 | 저장된 피벗 명세를 받을 곳 — 모양을 검사한 것만 온다. 미지정이거나 프리셋에 피벗이 없으면 부르지 않는다 |

관련: [`PresetDensity`](api-engine.md#presetdensity) · [`PivotSpec`](api-kokotable.md#pivotspec)

### `BOOLEAN_AGG_KEYS`

값 · `packages/core/src/grouping/aggregate.ts`

boolean 컬럼에 뜨는 집계 (내장 세트 기준) — "참 개수" 가 본래 의미라 앞에 둔다

```ts
const BOOLEAN_AGG_KEYS: AggFnKey[]
```

관련: [`AggFnKey`](api-engine.md#aggfnkey)

### `BOOLEAN_OPERATORS`

값 · `packages/core/src/filters/operators.ts`

참거짓 연산자 목록 — `equals` 하나다.

```ts
const BOOLEAN_OPERATORS: readonly ["equals"]
```

### `BUILTIN_AGGREGATIONS`

값 · `packages/core/src/grouping/aggregate.ts`

내장 집계 정의. 배열 순서가 칩·메뉴의 기본 순서다.
`applies` 는 데이터 타입에 따라 집계 후보를 제한한다.

```ts
const BUILTIN_AGGREGATIONS: readonly AggregationDef[]
```

관련: [`AggregationDef`](api-kokotable.md#aggregationdef)

### `BUILTIN_EXPORT_FORMATTERS`

값 · `packages/core/src/addons/exportData.ts`

내장 포맷터 — dataType별 기본 문자열 변환.
선택지가 있는 열은 칸과 같은 **라벨**을 쓴다(셀 정의: 내보내기가 라벨을 씀). 그 밖의 값은 다음과 같이 문자열로 바꾼다:
문자열 날짜는 그대로, `Date` 객체만 앱 로캘(`<KokoProvider defaults={{ locale }}>`, 기본 ko-KR)로. `select` 는 `enum` 별칭.

```ts
const BUILTIN_EXPORT_FORMATTERS: readonly ExportFormatterDef[]
```

관련: [`ExportFormatterDef`](api-kokotable.md#exportformatterdef)

### `BUILTIN_FILTER_KINDS`

값 · `packages/core/src/filters/kinds/index.ts`

내장 필터 kind 전부(text · number · date · period · boolean · enum · cascade · relation · linear) — 불러오는 순간 전역 `filterKinds` 에 등록된다.

```ts
const BUILTIN_FILTER_KINDS: readonly [FilterKind<"text", TextFilterValue, TextOperator, unknown>, FilterKind<"number", NumberFilterValue, NumberOperator, unknown>, ... 6 more ..., FilterKind<...>]
```

관련: [`FilterKind`](api-engine.md#filterkind) · [`TextFilterValue`](api-engine.md#textfiltervalue) · [`TextOperator`](api-engine.md#textoperator) · [`NumberFilterValue`](api-engine.md#numberfiltervalue) · [`NumberOperator`](api-engine.md#numberoperator)

### `BUILTIN_KIND_BY_VARIANT`

값 · `packages/core/src/filters/kinds/index.ts`

variant → 내장 kind. 열의 `filter: { variant }` 와 `dataType` 유추가 kind 를 함께 붙이는 표.
`custom` 은 kind 가 없다(호출부가 `render` 로 값 해석을 전담).

```ts
const BUILTIN_KIND_BY_VARIANT: Partial<Record<FilterVariant, AnyFilterKind>>
```

관련: [`FilterVariant`](api-kokotable.md#filtervariant) · [`AnyFilterKind`](api-engine.md#anyfilterkind)

### `BooleanFilterValue`

타입 · `packages/core/src/filters/kinds/boolean.ts`

참거짓 필터 값 — `true`/`false`(또는 문자열 `"true"`·`"false"`)나 비어 있음 센티널 `EMPTY_FILTER_VALUE`.

```ts
type BooleanFilterValue = boolean | "true" | "false" | typeof EMPTY_FILTER_VALUE;
```

### `BooleanOperator`

타입 · `packages/core/src/filters/operators.ts`

참거짓 필터 연산자 — `equals` 하나뿐이다.

```ts
type BooleanOperator = "equals";
```

### `BooleanProps`

타입 · `packages/core/src/columns/props.ts`

`boolean` 열의 props — 공통 칸(`ColumnProps`)을 참거짓 열로 좁힌 것이다. 선택지 '참' · '거짓' 이 기본으로 붙는다

```ts
type BooleanProps<T extends RowData, K extends string = string> = ColumnProps<T, K, ValueOfKey<T, K>, "boolean">;
```

관련: [`ColumnProps`](api-engine.md#columnprops) · [`ValueOfKey`](api-engine.md#valueofkey)

### `BucketLabel`

타입 · `packages/core/src/grouping/transforms.ts`

묶은 값의 이름을 짓는 함수 — 화면 문구 `labels.ui.bucketLabel` 의 모양이다. 행 묶기와 피벗 축이 함께 쓴다.
`short` 는 바로 위 단계에 해 · 달이 보일 때의 짧은 이름("2026년 5월" → "5월"), 단위 `"all"` 은 축이 빈 피벗의 "전체"다.

```ts
type BucketLabel = (value: unknown, transform: ColumnTransform | GroupingTransform | "all", short?: boolean) => string;
```

관련: [`ColumnTransform`](api-engine.md#columntransform) · [`GroupingTransform`](api-engine.md#groupingtransform)

### `BuiltinAggFnKey`

타입 · `packages/core/src/grouping/aggregate.ts`

`AggFnKey` 의 다른 이름 — 사용자 집계와 구분할 때

```ts
type BuiltinAggFnKey = AggFnKey;
```

관련: [`AggFnKey`](api-engine.md#aggfnkey)

### `BuiltinFilterKindMap`

타입 · `packages/core/src/filters/filterKind.ts`

내장 kind 맵 — `filters/kinds/index.ts` 가 채운다 (타입만 순환 참조)

```ts
interface BuiltinFilterKindMap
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

관련: [`FilterKind`](api-engine.md#filterkind) · [`TextFilterValue`](api-engine.md#textfiltervalue) · [`TextOperator`](api-engine.md#textoperator) · [`NumberFilterValue`](api-engine.md#numberfiltervalue) · [`NumberOperator`](api-engine.md#numberoperator) · [`DateFilterValue`](api-engine.md#datefiltervalue) · [`DateOperator`](api-engine.md#dateoperator) · [`BooleanFilterValue`](api-engine.md#booleanfiltervalue) · [`EnumFilterValue`](api-engine.md#enumfiltervalue) · [`EnumOperator`](api-engine.md#enumoperator) · [`RelationKindValue`](api-engine.md#relationkindvalue) · [`RelationOperator`](api-engine.md#relationoperator)

### `CASCADE_GROUPINGS`

값 · `packages/core/src/grouping/cascade.ts`

고를 수 있는 그룹 방식 — 앞이 기본

```ts
const CASCADE_GROUPINGS: readonly CascadeGrouping[]
```

관련: [`CascadeGrouping`](api-engine.md#cascadegrouping)

### `CASCADE_PATH_SEPARATOR`

값 · `packages/core/src/filters/kinds/cascade.ts`

나무 선택 값의 경로 구분자 — 값 하나가 위 단계부터 이은 경로다(`"경기\u001f포천시"`). 값에 섞일 일 없는 제어 문자

```ts
const CASCADE_PATH_SEPARATOR: "\u001F"
```

### `CascadeFilterLevel`

타입 · `packages/core/src/columns/presets/cascade.ts`

통합 열이 실제로 필터를 거는 단계 필드

```ts
interface CascadeFilterLevel
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `key` | `string` | 해당 없음 (필수) | 단계에 해당하는 필터 열 키. |
| `operator` | `string` | 해당 없음 (필수) | 이 단계의 기본 연산자. |
| `operatorOptions` | `string[]` | 해당 없음 (필수) | 이 단계에서 고를 수 있는 연산자 목록. |

### `CascadeGrouping`

타입 · `packages/core/src/grouping/cascade.ts`

통합 열의 그룹 방식 — 단계마다 한 겹(`levels`) 또는 가장 깊은 단계 하나(`leaf`)

```ts
type CascadeGrouping = "levels" | "leaf";
```

### `CascadeItem`

타입 · `packages/core/src/columns/props.ts`

위아래로 이어진 선택지의 항목 — `parent` 는 상위 단계(또는 `dependsOn` 열)의 값

```ts
interface CascadeItem<V = unknown, P = V> extends OptionItem<V>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `parent?` | `P \| null` | 미기재 | 이 선택지가 속한 상위 선택지 값. 없으면 상위 연결이 없다. |
| `value` | `V` | 해당 없음 (필수) | 필터나 편집 확정 시 사용할 선택지 값. |
| `label` | `string` | 해당 없음 (필수) | 선택지에 표시할 이름. |
| `inactive?` | `boolean \| undefined` | 미기재 | 쓰지 않는 선택지(공통코드의 사용 안 함 등) — 옛 행의 칸 · 필터에는 라벨이 그대로 남고, 편집 고르기에서는 그 칸이 이미 가진 값일 때만 보인다. |

관련: [`OptionItem`](api-kokotable.md#optionitem)

### `CascadeItems`

타입 · `packages/core/src/columns/props.ts`

`cascade(...)` 의 `items` — 단계 항목(`CascadeItem`)의 고정 목록, 또는 `load(fn)` 으로 불러오는 목록이다.

```ts
type CascadeItems<V = unknown, P = V> = ReadonlyArray<CascadeItem<V, P>> | LoadedOptions<CascadeItem<V, P>>;
```

관련: [`CascadeItem`](api-engine.md#cascadeitem) · [`LoadedOptions`](api-kokotable.md#loadedoptions)

### `CascadeMeta`

타입 · `packages/core/src/columns/presets/cascade.ts`

열 meta 의 단계 선택지 슬라이스 — 한 열이 필터를 거는 단계 필드(`cascadeFilterLevels`)를 담는다. 읽기는 `cascadeLevelsOf`.

```ts
interface CascadeMeta
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `cascadeFilterLevels?` | `CascadeFilterLevel[]` | 미기재 | 계층 필터의 단계별 키와 연산자 설정. |

관련: [`CascadeFilterLevel`](api-engine.md#cascadefilterlevel)

### `CascadeOptionMap`

타입 · `packages/core/src/columnFilters/cascade.ts`

컬럼 id → 상위 선택으로 좁혀진 선택지

```ts
type CascadeOptionMap = Map<string, SelectOption[]>;
```

관련: [`SelectOption`](api-engine.md#selectoption)

### `CascadeOptions`

타입 · `packages/core/src/columns/props.ts`

`cascade(...)` 의 결과. `levels` 는 한 열이 단계 필드마다 필터를 거는 꼴, `dependsOn` 은 다른 열에서 고른 값의
자식만 남기는 꼴이다 — 둘 중 하나만.

```ts
type CascadeOptions<V = unknown, P = V> = {
  readonly kind: "cascade";
  readonly items: CascadeItems<V, P>;
} & (
  | { readonly levels: readonly string[]; readonly dependsOn?: undefined; readonly tree?: boolean }
  | { readonly dependsOn: string; readonly levels?: undefined; readonly tree?: undefined }
);
```

관련: [`CascadeItems`](api-engine.md#cascadeitems)

### `CellAlign`

타입 · `packages/core/src/types/column.ts`

칸·머리글의 가로 정렬 — `left` · `center` · `right` 가운데 하나다.

```ts
type CellAlign = "left" | "center" | "right";
```

### `CellDecorMeta`

타입 · `packages/core/src/columns/cellDecor.ts`

열 meta 에 놓이는 셀 슬라이스

```ts
interface CellDecorMeta
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `chip?` | `boolean` | 미기재 | 값을 칩으로 감싼다 |
| `placeholder?` | `string` | 미기재 | 값이 비었을 때 대신 그릴 것 |
| `ellipsis?` | `boolean` | 미기재 | 좁은 컬럼 말줄임 — 렌더러가 읽는다 |
| `tooltip?` | `CellTooltip` | 미기재 | 칸 툴팁 |
| `format?` | `NumberFormat` | 미기재 | 숫자 표기 |

관련: [`CellTooltip`](api-engine.md#celltooltip) · [`NumberFormat`](api-engine.md#numberformat)

### `CellLink`

타입 · `packages/core/src/columns/cellDecor.ts`

칸을 링크로 — `to` 는 "/" 로 시작하는 앱 안 경로(또는 `?…`·`#…`)를 돌려준다. 렌더러가 `safeLinkHref` 로 검사한다

```ts
interface CellLink<T extends RowData = any, V = any>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `to` | `(props: CellRenderProps<T, V>) => string` | 해당 없음 (필수) | 셀 값과 행을 받아 이동할 URL을 만든다. |
| `external?` | `boolean` | 미기재 | `http:`/`https:` 외부 URL 도 링크로 둔다 (기본 false) |

관련: [`CellRenderProps`](api-kokotable.md#cellrenderprops)

### `CellRender`

타입 · `packages/core/src/columns/cellDecor.ts`

셀 렌더러 함수 — 순수 값 props(`CellRenderProps`)를 받아 칸에 그릴 것을 돌려준다. `cell` 칸에 함수만 주면 이것이다

```ts
type CellRender<T extends RowData, V = unknown> = (props: CellRenderProps<T, V>) => ReactNode;
```

관련: [`CellRenderProps`](api-kokotable.md#cellrenderprops)

### `CellSpec`

타입 · `packages/core/src/columns/cellDecor.ts`

열의 `cell` 에 적는 객체 — 칸이 보이는 법을 모두 여기 하나에

```ts
interface CellSpec<T extends RowData, V = unknown>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `render?` | `CellRender<T, V>` | 미기재 | 앱이 그림 — `renderedValue` 는 라벨과 포맷을 거친 글자 |
| `format?` | `NumberFormat` | 미기재 | 숫자 표기(소수 · 통화 · 단위) — 숫자 열만 |
| `chip?` | `boolean` | 미기재 | 값을 칩으로 감싼다 |
| `placeholder?` | `string` | 미기재 | 빈 칸(`null` · `undefined` · `""`)에 그릴 글자 — 있으면 앱의 렌더러를 부르지 않는다 |
| `ellipsis?` | `boolean` | 미기재 | 한 줄로 자르고 말줄임 |
| `link?` | `CellLink<T, V>` | 미기재 | 칸을 링크로 — 빈 값 기본 글자는 "-" |
| `tooltip?` | `CellTooltip<T, V>` | 미기재 | 마우스를 올리면 뜨는 글 |

관련: [`CellRender`](api-engine.md#cellrender) · [`NumberFormat`](api-engine.md#numberformat) · [`CellLink`](api-engine.md#celllink) · [`CellTooltip`](api-engine.md#celltooltip)

### `CellTooltip`

타입 · `packages/core/src/columns/cellDecor.ts`

칸 툴팁 — `true` 면 칸의 글자 전체(라벨 · 포맷을 거친 것), 함수면 그 글. 빈 글이면 띄우지 않는다.
말줄임(`ellipsis`)과는 따로 켠다.

```ts
type CellTooltip<T extends RowData = any, V = any> = true | ((props: CellRenderProps<T, V>) => string | undefined | null);
```

관련: [`CellRenderProps`](api-kokotable.md#cellrenderprops)

### `CheckedFilterSpec`

타입 · `packages/core/src/filters/filterKind.ts`

`filterSpec(kind, spec)` 이 돌려주는 모양 — 제네릭 자리에서 이미 검사됐으므로 느슨하게 들어간다.
브랜드 심볼은 타입에만 있다(런타임 속성 없음). 인라인 리터럴은 이 멤버에 맞지 않는다.

```ts
interface CheckedFilterSpec extends FilterSpecCommon<any>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `kind` | `AnyFilterKind` | 해당 없음 (필수) | 이 필터의 비교·직렬화 의미를 정의하는 kind. |
| `operators?` | `readonly string[]` | 미기재 | 이 열에서 제공할 연산자 목록. |
| `defaultOperator?` | `string` | 미기재 | 이 열의 초기 연산자. |
| `defaultValue?` | `unknown` | 미기재 | 이 열 필터의 초기 값. |
| `render?` | `FilterRender<any> \| undefined` | 미기재 | 커스텀 입력. 지정하면 kind.editor·variant 기본 렌더러보다 우선한다 |
| `hidden?` | `boolean \| undefined` | 미기재 | 필터 UI 에서 완전히 제외 |
| `detail?` | `boolean \| undefined` | 미기재 | **사용 비권장.** 입력해도 무시됨. 배치는 `layout` 을 쓴다. |
| `layout?` | `FilterLayout \| undefined` | 미기재 | 배치 — `"compact"`(요약 한 줄 + 팝오버 편집) / `"inline"`. 미지정이면 렌더러 기본 |
| `allowEmpty?` | `boolean \| undefined` | 미기재 | 선택·다중선택 입력에 "(비어 있음)" 선택지를 둘지 (기본 false — nullable 컬럼에서 켠다) |
| `applyOnChange?` | `boolean \| undefined` | 미기재 | 값 변경 즉시 조회 |
| `debounceMs?` | `number \| undefined` | 미기재 | `applyOnChange` 의 지연(ms) |
| `variant?` | `FilterVariant \| undefined` | 미기재 | 입력 UI 힌트. kind 가 있으면 **editor 선택에만** 쓰인다 (enum kind 의 select/multiSelect 구분 등). 없으면 지금의 variant 경로(연산자 후보·판정의 근거). |

관련: [`FilterSpecCommon`](api-engine.md#filterspeccommon) · [`AnyFilterKind`](api-engine.md#anyfilterkind) · [`FilterRender`](api-engine.md#filterrender) · [`FilterLayout`](api-engine.md#filterlayout) · [`FilterVariant`](api-kokotable.md#filtervariant)

### `ClientQueryOptions`

타입 · `packages/core/src/client/runClientQuery.ts`

`runClientQuery` · `filterAndSortRows` 의 선택 인자 — 필터 판정 문맥(`now`)과 전역 검색 대상 필드.

```ts
interface ClientQueryOptions<T extends RowData> extends MatchContext
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `globalFilterFields?` | `string[]` | 미기재 | globalFilter 대상 필드. 미지정이면 **선언된 텍스트 계열 컬럼**의 경로를 쓴다 (`defaultGlobalFilterFields` — enum/select 포함, number/date/boolean/ 관계·선형 제외). 서버는 모델의 varchar/text/enum 컬럼과 FK 대상 테이블의 텍스트 컬럼을 자동 탐색하므로(`GlobalFilterMixin._collect_auto_columns`), 화면에 선언하지 않은 컬럼까지 훑는다. 클라이언트는 선언된 컬럼만 볼 수 있어 이 지점만은 완전한 동치가 불가능하다 — 필요하면 여기에 명시적으로 넘긴다. |
| `now?` | `Date \| undefined` | 미기재 | 상대 기간(`inPeriod`) 해석 기준 시각. 테스트에서 고정한다 |

관련: [`MatchContext`](api-engine.md#matchcontext)

### `ClientQueryResult`

타입 · `packages/core/src/client/runClientQuery.ts`

`runClientQuery` 의 결과 — 페이지 행 · 페이지 전 건수 · 페이지 전 전체 행.

```ts
interface ClientQueryResult<T>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `rows` | `T[]` | 해당 없음 (필수) | 필터·정렬·페이지까지 적용된 행 |
| `total` | `number` | 해당 없음 (필수) | 페이지 적용 **전** 건수 — 서버 `meta.total_count` 에 대응 |
| `filtered` | `T[]` | 해당 없음 (필수) | 페이지 적용 전 전체 행 (집계·내보내기용) |

### `ColumnAggregation`

타입 · `packages/core/src/columns/read.ts`

`aggregationOf` 결과 — `meta.enableAgg` / `meta.aggregations` 를 한 번에 읽은 것

```ts
interface ColumnAggregation
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `enabled` | `boolean` | 해당 없음 (필수) | `enableAgg: true` — 서버 요청·클라이언트 집계 명세(`deriveAggregation`)에 싣는다 |
| `disabled` | `boolean` | 해당 없음 (필수) | `enableAgg: false` — "집계 대상 아님" 명시. 주문번호처럼 숫자지만 합계가 뜻이 없는 컬럼이 여기 든다. 미지정(`undefined`)과 다르다 — 칩 UI 는 미지정 숫자/enum/boolean 을 즉석 집계 후보로 올리지만 명시 false 는 뺀다. |
| `functions` | `AggregationId[]` | 해당 없음 (필수) | 켜져 있을 때의 함수 목록(빈 문자열·비문자열 제거). 꺼져 있으면 `[]`. 선언값 그대로다 — 기본(`defaultAggregationsFor`)은 `setAgg` 가 정의 시점에 채우므로, `{ enableAgg: true }` 만 손으로 넣은 컬럼은 켜져 있어도 함수가 없다(명세에 실리지 않는다). |

관련: [`AggregationId`](api-kokotable.md#aggregationid)

### `ColumnDataKind`

타입 · `packages/core/src/columns/props.ts`

빌더가 실은 데이터 종류 — 헬퍼 메서드 이름과 같다. 종류에 따라 받는 칸이 좁혀진다
(`filter.dateMode` 는 `"date"` 만). 저장되는 `dataType`(`ColumnDataType`)과는 다르다: 날짜는 `withTime` 으로
`date` · `datetime` 둘이 되고, 구조 값 열은 `text` 로 저장된다.

```ts
type ColumnDataKind =
  | "text" | "number" | "date" | "boolean"
  | "relation" | "linear" | "composite"
  | "display";
```

### `ColumnDataType`

타입 · `packages/core/src/types/column.ts` · 안내: [확장 계약 설계 › 셀 표시 규칙](extension-design.md#셀-표시-규칙)

컬럼의 실제 데이터 타입. 필터 UI 종류(`FilterVariant`)와는 직교다.
`"select"` 는 `"enum"` 의 별칭이다(모든 판정에서 같게 취급) — 새 코드는 `"enum"` 을 쓴다.

```ts
type ColumnDataType =
  | "number" | "text" | "date" | "datetime" | "boolean" | "enum" | "select";
```

### `ColumnDescription`

타입 · `packages/core/src/addons/describeColumns.ts`

`describeColumns` 가 돌려주는 컬럼 하나의 요약이다 — 필터 종류·연산자·선택지·관계 하위 컬럼을 한 번에 담는다.

```ts
interface ColumnDescription
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `id` | `string` | 해당 없음 (필수) | 컬럼 id (= 서버 요청의 필터·정렬 키) |
| `header` | `string` | 해당 없음 (필수) | 열의 문자열 표시 이름. |
| `variant` | `FilterVariant` | 해당 없음 (필수) | koko 필터 UI 종류 (relation/linear/cascade …) |
| `dataType?` | `ColumnDataType` | 미기재 | 열 값의 데이터 타입. |
| `operators` | `readonly FilterOperator[]` | 해당 없음 (필수) | 이 컬럼이 허용하는 연산자 |
| `defaultOperator` | `FilterOperator` | 해당 없음 (필수) | 컬럼 정의에서 파생된 기본 연산자 |
| `selectOptions?` | `SelectOption[]` | 미기재 | 필터 선택지의 값·표시 이름 목록. |
| `relationColumns?` | `Array<{ key: string; label: string; type?: string }>` | 미기재 | 관계 필터의 하위 필드 정의. |
| `sortExpandsTo?` | `string[]` | 미기재 | 이 열을 정렬할 때 펼칠 실제 정렬 키 목록. |
| `cascadeFilterLevels?` | `Array<{ key: string; operator: string; operatorOptions: string[] }>` | 미기재 | 계층 필터의 단계별 필드와 연산자. |
| `filterHidden` | `boolean` | 해당 없음 (필수) | 필터 UI 에서 빠지는 컬럼인가 (`filter.hidden` 또는 `visibility: "never"`) |
| `visibility` | `ColumnVisibility` | 해당 없음 (필수) | 컬럼 표시 — `"never"` 는 값 보관 전용(표시·토글·AI 컨텍스트 모두 제외 대상) |

관련: [`FilterVariant`](api-kokotable.md#filtervariant) · [`ColumnDataType`](api-engine.md#columndatatype) · [`FilterOperator`](api-kokotable.md#filteroperator) · [`SelectOption`](api-engine.md#selectoption) · [`ColumnVisibility`](api-engine.md#columnvisibility)

### `ColumnFilterEntry`

타입 · `packages/core/src/columnFilters/filter.ts`

요청 `columnFilters` 의 항목 하나 — 열 id 와 필터 값. 연산자는 `columnFilterFns` 에 따로 실린다

```ts
interface ColumnFilterEntry<V = unknown>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `id` | `string` | 해당 없음 (필수) | 필터를 적용할 열 ID. |
| `value` | `V` | 해당 없음 (필수) | 연산자에 전달할 필터 값. |

### `ColumnKey`

타입 · `packages/core/src/types/column.ts`

컬럼 `key` 에 올 수 있는 것 — 행 타입의 키·점 경로를 **후보로 띄우되 아무 문자열도 받는다**.

`(string & {})` 가 핵심이다. 그냥 `Path<T> | string` 이면 유니온이 `string` 으로 접혀 후보가 사라진다.
행에 없는 키(표시 전용 열, 서버가 접어 보내는 기간 잎 `2026-09-19__views` 등)도 그대로 통과한다.

```ts
type ColumnKey<T> = Path<T> | (string & {});
```

관련: [`Path`](api-kokotable.md#path)

### `ColumnMeta`

타입 · `packages/core/src/types/column.ts`

컬럼 메타 — 슬라이스의 합. 각 슬라이스는 자기 모듈이 쓰고 읽는다(파일 머리 표).

필터 관련 항목은 `FilterSpec` 에 있다(`filter.hidden` 등). `visibility` 는 순수하게 **컬럼 표시** 여부이며
`defineColumns` 가 정의 시점에 확정해 둔다 — 읽는 쪽은 `columns/read.ts` 의 접근자를 쓰고 다시 해석하지 않는다.

```ts
interface ColumnMeta<Ext = {}> extends CoreMeta, HeaderMeta, CellDecorMeta, EditMeta, SortMeta, DateFilterMeta,
    LinkMeta, RelationMeta, LinearMeta, AggRenderMeta, CascadeMeta, DependentFilterSlice, OptionsMeta
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `custom?` | `Ext` | 미기재 | 소비 앱 확장 슬롯. 코어·렌더러는 읽지 않는다. 열의 `custom` 에 쓰고 `customOf<Ext>(column)` 으로 읽는다 — `TableColumnDef<T, V, Ext>` 로 타입을 살린다. |
| `dataType?` | `ColumnDataType \| undefined` | 미기재 | 열 값의 데이터 타입. |
| `visibility?` | `ColumnVisibility \| undefined` | 미기재 | 컬럼 표시. 미지정 = `"visible"`. `"never"` 는 영구 숨김(통합 cascade 에 흡수된 레벨 등). 필터 축은 `filter.hidden` 이 따로 |
| `selectOptions?` | `SelectOption[] \| undefined` | 미기재 | select/multiSelect 선택지 |
| `enableAgg?` | `boolean \| undefined` | 미기재 | 집계 활성 여부 |
| `aggregations?` | `AggregationId[] \| undefined` | 미기재 | 집계 함수 id — 내장 키는 자동완성, 레지스트리에 등록한 사용자 집계는 문자열 |
| `groupTransform?` | `GroupingTransform \| null \| undefined` | 미기재 | 그룹 기본 묶는 단위 — `group: { transform }`. 사용자가 그룹 설정에서 바꿀 수 있다 |
| `groupTransforms?` | `readonly GroupingTransform[] \| undefined` | 미기재 | 그룹 설정에서 고를 단위 목록 — `group: { transforms }`. 없으면 열 타입의 기본 목록 |
| `groupCascade?` | `CascadeGrouping \| undefined` | 미기재 | 통합 열의 기본 묶는 방식 — `group: { cascade }` |
| `pin?` | `"left" \| "right" \| undefined` | 미기재 | 처음 고정할 쪽 — `defineColumns` 의 `pin`. 표의 처음 열 고정(`columnPinning`)이 이것을 모은다 |
| `align?` | `CellAlign \| undefined` | 미기재 | 셀 내용 정렬 — 렌더러가 읽는다. 미지정 시 표 기본(`cellAlign`) |
| `headerAlign?` | `CellAlign \| undefined` | 미기재 | 헤더 정렬 — 미지정 시 `align` 을 따른다 |
| `headerTooltip?` | `string \| undefined` | 미기재 | 헤더에 마우스를 올리면 보이는 설명 |
| `header?` | `HeaderDefRef \| undefined` | 미기재 | 헤더 정의 — Provider `headers[]` 또는 내장(`default` · `compact`) id, 혹은 정의 객체 |
| `headerText?` | `string \| undefined` | 미기재 | 머리를 함수로 그리는 열의 이름 글자 — 열 메뉴 · 폭 손잡이의 접근명과 '헤더 복사' 가 쓴다 |
| `orderFixed?` | `boolean \| undefined` | 미기재 | 자리를 옮기지 않는 열 — 끌기와 메뉴의 이동에서 빠지고, 다른 열도 이 열을 넘어가지 않는다 |
| `chip?` | `boolean \| undefined` | 미기재 | 값을 칩으로 감싼다 |
| `placeholder?` | `string \| undefined` | 미기재 | 값이 비었을 때 대신 그릴 것 |
| `ellipsis?` | `boolean \| undefined` | 미기재 | 좁은 컬럼 말줄임 — 렌더러가 읽는다 |
| `tooltip?` | `CellTooltip<any, any> \| undefined` | 미기재 | 칸 툴팁 |
| `format?` | `NumberFormat \| undefined` | 미기재 | 숫자 표기 |
| `edit?` | `EditSpec<any> \| undefined` | 미기재 | 편집 선언. 실제 입력 컴포넌트는 렌더러 패키지가 그린다 — 코어가 MUI 를 모르는 채로 편집 가능 여부·방식을 표현하기 위한 자리다. |
| `sortExpandsTo?` | `string[] \| undefined` | 미기재 | 이 컬럼으로 정렬할 때 서버에 대신 보낼 실제 필드 (상위 → 하위) |
| `dateFilterMode?` | `DateFilterMode \| undefined` | 미기재 | 날짜 입력에서 고를 수 있는 기간 단위. |
| `link?` | `LinkSpec \| undefined` | 미기재 | 링크 컬럼 — `to` 는 "/" 로 시작하는 절대 경로를 반환해야 한다 |
| `relationColumns?` | `RelationInnerColumn[] \| undefined` | 미기재 | 1:N 관계 컬럼의 하위 필드 |
| `linearConfig?` | `Partial<LinearFilterValue> \| undefined` | 미기재 | 선형결합 필터 기본 설정 — 값에 실려 wire 로 나간다 |
| `linearEditor?` | `LinearEditorMeta \| undefined` | 미기재 | 편집기 재료 — 화면에서만 쓴다 |
| `aggRender?` | `AggRenderFn \| undefined` | 미기재 | 합성 집계 행 렌더러 — `({ value, columnId, allAggregates }, column)` 로 불린다 |
| `cascadeFilterLevels?` | `CascadeFilterLevel[] \| undefined` | 미기재 | 계층 필터의 단계별 키와 연산자 설정. |
| `dependentFilter?` | `DependentFilterMeta \| undefined` | 미기재 | 상위 필터 값에 따라 선택지를 제한하는 메타데이터. |
| `optionsLoad?` | `LoadedOptions<OptionItem<unknown>> \| undefined` | 미기재 | `load(fn)` 으로 준 선택지 — 표가 처음 그려질 때 부른다 |
| `optionsAll?` | `boolean \| undefined` | 미기재 | 불러온 목록 앞에 '전체' 항목을 붙일지 (`filter.allOption`, 기본 true) |

관련: [`CoreMeta`](api-engine.md#coremeta) · [`HeaderMeta`](api-engine.md#headermeta) · [`CellDecorMeta`](api-engine.md#celldecormeta) · [`EditMeta`](api-engine.md#editmeta) · [`SortMeta`](api-engine.md#sortmeta) · [`DateFilterMeta`](api-engine.md#datefiltermeta) · [`LinkMeta`](api-engine.md#linkmeta) · [`RelationMeta`](api-engine.md#relationmeta) · [`LinearMeta`](api-engine.md#linearmeta) · [`AggRenderMeta`](api-engine.md#aggrendermeta) · [`CascadeMeta`](api-engine.md#cascademeta) · [`DependentFilterSlice`](api-engine.md#dependentfilterslice)

### `ColumnMetaSource`

타입 · `packages/core/src/columns/read.ts`

`meta` 를 가진 것이면 된다 — 정의(`TableColumnDef`)든 TanStack 인스턴스의 `column.columnDef` 든.
TanStack 쪽 `meta` 는 모듈 보강 없이 빈 타입이라 여기서 `ColumnMeta` 로 본다(`columnMetaOf` 와 같은 처리).

```ts
type ColumnMetaSource = { meta?: unknown } | undefined;
```

### `ColumnProps`

타입 · `packages/core/src/columns/props.ts`

어느 데이터 종류든 받는 공통 칸. `K` 는 `key` 리터럴이라 행의 키·점 경로 후보가 뜨고 셀 값 타입 `V` 가 그것에서
추론된다(행에 없는 키면 `unknown`).

```ts
interface ColumnProps<T extends RowData, K extends string = string, V = ValueOfKey<T, K>, D extends ColumnDataKind = ColumnDataKind> extends SizingProps
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `key` | `K` | 해당 없음 (필수) | 행의 키 · 점 경로(3단까지) — 셀 값을 읽는 곳이자 열 id |
| `header` | `HeaderProp` | 해당 없음 (필수) | 머리글 — 글자, 또는 툴팁 · 헤더 정의까지 적은 객체 |
| `visibility?` | `VisibilitySpec` | 미기재 | 표와 필터 구역에서의 표시 |
| `filter?` | `FilterProps<D>` | 미기재 | 필터 — 입력 종류 · 연산자 · 거는 때 |
| `sort?` | `boolean \| SortSpec` | 미기재 | 정렬 — 켜고 끄기, 첫 클릭 방향, 서버에 대신 보낼 필드 |
| `group?` | `GroupProp` | 미기재 | 이 열로 묶을 수 있는가(기본 꺼짐). 객체면 묶는 단위까지 정한다 |
| `agg?` | `AggProp` | 미기재 | 묶은 그룹 줄의 집계 |
| `options?` | `Options<OptionValue<V>>` | 미기재 | 선택지 — 필터 입력을 고르기로, 칸에 라벨을, 편집을 고르기로 |
| `custom?` | `ColumnCustom` | 미기재 | 앱의 칸 — 라이브러리는 읽지 않는다. 타입은 앱이 `ColumnCustom` 에 한 번 선언한다 |
| `cell?` | `CellProp<T, V, D>` | 미기재 | 셀 — 렌더러 함수, 또는 표기 · 칩 · 링크 · 툴팁 등을 적은 객체 |
| `edit?` | `EditProp<T>` | 미기재 | 셀 편집 — 켜고 끄기, 또는 편집 정의 객체 |
| `align?` | `AlignProp` | 미기재 | 칸 정렬 — 글자, 또는 `{ cell, header }` |
| `size?` | `number \| undefined` | 미기재 | 열 폭(px) — TanStack `size`. 열 가상화 · `colgroup` 은 선언한 폭을 그대로 쓴다 |
| `minSize?` | `number \| undefined` | 미기재 | 사용자가 줄일 수 있는 가장 좁은 폭(px) — TanStack `minSize` |
| `maxSize?` | `number \| undefined` | 미기재 | 사용자가 늘릴 수 있는 가장 넓은 폭(px) — TanStack `maxSize` |

관련: [`ValueOfKey`](api-engine.md#valueofkey) · [`ColumnDataKind`](api-engine.md#columndatakind) · [`SizingProps`](api-engine.md#sizingprops) · [`HeaderProp`](api-engine.md#headerprop) · [`VisibilitySpec`](api-engine.md#visibilityspec) · [`FilterProps`](api-engine.md#filterprops) · [`SortSpec`](api-kokotable.md#sortspec) · [`AggProp`](api-engine.md#aggprop) · [`Options`](api-engine.md#options) · [`OptionValue`](api-engine.md#optionvalue) · [`ColumnCustom`](api-kokotable.md#columncustom) · [`CellProp`](api-kokotable.md#cellprop)

### `ColumnSortState`

타입 · `packages/core/src/sorting/types.ts`

열 하나의 정렬 상태 — 방향(`desc`)과 다중 정렬에서의 순서(`index`)다.

```ts
interface ColumnSortState
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `desc` | `boolean` | 해당 없음 (필수) | true이면 내림차순, false이면 오름차순. |
| `index` | `number` | 해당 없음 (필수) | 다중 정렬에서의 순서 (0부터) |

### `ColumnTransform`

타입 · `packages/core/src/pivot/transforms.ts` · 안내: [Node 백엔드 API › 타입](guides/backend-node-api.md#타입)

피벗 축 변환 — 백엔드 `PivotBuilder/transforms` 와 값·라벨을 맞춘다.
변환된 **값**이 같은 그룹으로 묶이므로, 값이 어긋나면 축이 쪼개진다.
`month` · `quarter` · `week` 는 해를 담지 않는 주기 값(11월)이다. 해를 담은 달력 구간은 `year_month`(연*100+월, 202611 → "2026년 11월") ·
`year_quarter`(연*10+분기, 20264 → "2026년 4분기")로, 행 묶기의 같은 이름 단위와 값 · 라벨이 같다.
그래서 "전체 › 2026년 › 11월" 처럼 축 한 단계에서 해를 넘는 달을 나누고, 값 순서가 곧 시간 순서다.

```ts
type ColumnTransform =
  | "none"
  | "year" | "quarter" | "month" | "week" | "day_of_week" | "date" | "year_month" | "year_quarter"
  | "range_10k" | "range_100k" | "range_1m" | "range_10m" | "range_100m";
```

### `ColumnVisibility`

타입 · `packages/core/src/types/column.ts`

컬럼 표시 — 표 축만 말한다. 필터 축은 `filter.hidden` 이 따로 정한다. 열에서는 `hidden: true` 가 `"hidden"`, `hidden: "always"` 가 `"never"` 다.
- `"hidden"` — 기본 숨김. 열 표시 메뉴·프리셋으로 켤 수 있다.
- `"never"` — 영구 숨김. 토글·프리셋으로도 안 보이고 정렬·그룹·집계 후보·내보내기에서도 빠진다.
  필터는 **기본으로 같이 꺼지지만**(고스트 필터 방지) `filter.hidden: false` 면 남는다(`hidden: "always"` 가 그렇다) —
  통합 열이 이미 보여 주는 값을 필터로만 쓰고 싶을 때.

```ts
type ColumnVisibility = "visible" | "hidden" | "never";
```

### `CompositeComponent`

타입 · `packages/core/src/columns/presets/composite.ts`

합성 열의 부품 하나 — 서버가 집계할 열 `key` 와 집계 함수 `agg`. 부품마다 숨김 집계 열이 딸려 나온다

```ts
interface CompositeComponent
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `key` | `string` | 해당 없음 (필수) | 복합 열을 구성하는 원본 필드 경로. |
| `agg` | `string` | 해당 없음 (필수) | 서버 집계 함수 — `sum` / `avg` / `min` / `max` / `count_distinct` |

### `CompositeProps`

타입 · `packages/core/src/columns/props.ts`

합성 — 여러 부품 열을 서버가 집계해 한 칸으로. 칸은 앱이 그린다

```ts
interface CompositeProps<T extends RowData, K extends string = string> extends Omit<ColumnProps<T, K, ValueOfKey<T, K>, "composite">, "cell">
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `components` | `CompositeComponent[]` | 해당 없음 (필수) | 복합 값을 구성할 필드 목록. |
| `cell` | `CellProp<T, ValueOfKey<T, K>, "composite">` | 해당 없음 (필수) | 복합 값을 표시할 셀 렌더러. |
| `aggRender?` | `AggRenderFn` | 미기재 | 복합 열의 집계 결과 렌더러. |
| `options?` | `Options<OptionValue<ValueOfKey<T, K>>> \| undefined` | 미기재 | 선택지 — 필터 입력을 고르기로, 칸에 라벨을, 편집을 고르기로 |
| `size?` | `number \| undefined` | 미기재 | 열 폭(px) — TanStack `size`. 열 가상화 · `colgroup` 은 선언한 폭을 그대로 쓴다 |
| `custom?` | `ColumnCustom \| undefined` | 미기재 | 앱의 칸 — 라이브러리는 읽지 않는다. 타입은 앱이 `ColumnCustom` 에 한 번 선언한다 |
| `header` | `HeaderProp` | 해당 없음 (필수) | 머리글 — 글자, 또는 툴팁 · 헤더 정의까지 적은 객체 |
| `key` | `K` | 해당 없음 (필수) | 행의 키 · 점 경로(3단까지) — 셀 값을 읽는 곳이자 열 id |
| `visibility?` | `VisibilitySpec \| undefined` | 미기재 | 표와 필터 구역에서의 표시 |
| `agg?` | `AggProp \| undefined` | 미기재 | 묶은 그룹 줄의 집계 |
| `filter?` | `FilterProps<"composite"> \| undefined` | 미기재 | 필터 — 입력 종류 · 연산자 · 거는 때 |
| `sort?` | `boolean \| SortSpec \| undefined` | 미기재 | 정렬 — 켜고 끄기, 첫 클릭 방향, 서버에 대신 보낼 필드 |
| `group?` | `GroupProp \| undefined` | 미기재 | 이 열로 묶을 수 있는가(기본 꺼짐). 객체면 묶는 단위까지 정한다 |
| `edit?` | `EditProp<T> \| undefined` | 미기재 | 셀 편집 — 켜고 끄기, 또는 편집 정의 객체 |
| `align?` | `AlignProp \| undefined` | 미기재 | 칸 정렬 — 글자, 또는 `{ cell, header }` |
| `minSize?` | `number \| undefined` | 미기재 | 사용자가 줄일 수 있는 가장 좁은 폭(px) — TanStack `minSize` |
| `maxSize?` | `number \| undefined` | 미기재 | 사용자가 늘릴 수 있는 가장 넓은 폭(px) — TanStack `maxSize` |

관련: [`ColumnProps`](api-engine.md#columnprops) · [`ValueOfKey`](api-engine.md#valueofkey) · [`CompositeComponent`](api-engine.md#compositecomponent) · [`CellProp`](api-kokotable.md#cellprop) · [`AggRenderFn`](api-engine.md#aggrenderfn) · [`Options`](api-engine.md#options) · [`OptionValue`](api-engine.md#optionvalue) · [`ColumnCustom`](api-kokotable.md#columncustom) · [`HeaderProp`](api-engine.md#headerprop) · [`VisibilitySpec`](api-engine.md#visibilityspec) · [`AggProp`](api-engine.md#aggprop) · [`FilterProps`](api-engine.md#filterprops)

### `ContentSource`

타입 · `packages/core/src/types/sources.ts`

콘텐츠 구역 — 테이블 본문이든 카드 그리드든 차트든 이것만 있으면 그린다

```ts
interface ContentSource<T>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `getRows` | `() => T[]` | 해당 없음 (필수) | 현재 화면에 표시할 원본 행 목록을 반환한다. |
| `getStatus` | `() => ContentStatus` | 해당 없음 (필수) | 조회·오류·빈 결과 상태를 반환한다. |
| `refetch` | `() => void` | 해당 없음 (필수) | 현재 조건으로 데이터를 다시 불러온다. |

관련: [`ContentStatus`](api-engine.md#contentstatus)

### `ContentStatus`

타입 · `packages/core/src/types/sources.ts`

콘텐츠 구역의 상태 — 불러오는 중 · 첫 로드 · 오류 · 0건 여부와 재조회 이유를 담는다.

```ts
interface ContentStatus
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `isLoading` | `boolean` | 해당 없음 (필수) | 조회가 진행 중인지 여부. |
| `isInitialLoading` | `boolean` | 해당 없음 (필수) | 첫 로드인가 — 이후 refetch 는 기존 행을 유지한 채 갱신된다 |
| `refetchReason?` | `RefetchReason` | 미기재 | 재조회 이유(`TableData.refetchReason`) — 없으면 콘텐츠 구역은 조건 변경 재조회로 본다 |
| `isError` | `boolean` | 해당 없음 (필수) | 조회가 실패했는지 여부. |
| `error?` | `Error` | 미기재 | 실패 원인을 담은 오류. |
| `isEmpty` | `boolean` | 해당 없음 (필수) | 필터를 걸어 0건인가, 애초에 데이터가 없는가 |

관련: [`RefetchReason`](api-engine.md#refetchreason)

### `CoreMeta`

타입 · `packages/core/src/columns/read.ts`

코어 슬라이스 — 이 모듈이 소유하는 키. `dataType`(열의 `type`) · `visibility`(`hidden`) ·
`selectOptions`(`options`) · `enableAgg`/`aggregations`(`agg` · `total`). 읽기는 아래 접근자.

```ts
interface CoreMeta
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `dataType?` | `ColumnDataType` | 미기재 | 열 값의 데이터 타입. |
| `visibility?` | `ColumnVisibility` | 미기재 | 컬럼 표시. 미지정 = `"visible"`. `"never"` 는 영구 숨김(통합 cascade 에 흡수된 레벨 등). 필터 축은 `filter.hidden` 이 따로 |
| `selectOptions?` | `SelectOption[]` | 미기재 | select/multiSelect 선택지 |
| `enableAgg?` | `boolean` | 미기재 | 집계 활성 여부 |
| `aggregations?` | `AggregationId[]` | 미기재 | 집계 함수 id — 내장 키는 자동완성, 레지스트리에 등록한 사용자 집계는 문자열 |
| `groupTransform?` | `GroupingTransform \| null` | 미기재 | 그룹 기본 묶는 단위 — `group: { transform }`. 사용자가 그룹 설정에서 바꿀 수 있다 |
| `groupTransforms?` | `readonly GroupingTransform[]` | 미기재 | 그룹 설정에서 고를 단위 목록 — `group: { transforms }`. 없으면 열 타입의 기본 목록 |
| `groupCascade?` | `CascadeGrouping` | 미기재 | 통합 열의 기본 묶는 방식 — `group: { cascade }` |
| `pin?` | `"left" \| "right"` | 미기재 | 처음 고정할 쪽 — `defineColumns` 의 `pin`. 표의 처음 열 고정(`columnPinning`)이 이것을 모은다 |

관련: [`ColumnDataType`](api-engine.md#columndatatype) · [`ColumnVisibility`](api-engine.md#columnvisibility) · [`SelectOption`](api-engine.md#selectoption) · [`AggregationId`](api-kokotable.md#aggregationid) · [`GroupingTransform`](api-engine.md#groupingtransform) · [`CascadeGrouping`](api-engine.md#cascadegrouping)

### `CsvOptions`

타입 · `packages/core/src/addons/exportData.ts`

`toCsv` 의 옵션이다 — 구분자·따옴표·헤더·BOM·줄바꿈·값 포맷터·수식 주입 방어를 정한다.

```ts
interface CsvOptions
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `fieldSeparator?` | `string` | `","` | 구분자 (기본 `,`) |
| `quoteStrings?` | `boolean` | `true` | 모든 필드를 따옴표로 감싼다 (기본 true) |
| `showColumnHeaders?` | `boolean` | `true` | 헤더 행 포함 (기본 true) |
| `bom?` | `boolean` | `true` | UTF-8 BOM 접두 — Excel 이 한글을 바로 읽게 (기본 true) |
| `lineEnding?` | `string` | `"\r\n"` | 줄바꿈 (기본 `\r\n`) |
| `format?` | `(value: unknown, columnKey: string) => string` | `포맷터 레지스트리 → formatValueForExport` | 값 포맷터 — 주면 `formatters` 보다 우선한다 (기본은 포맷터 레지스트리 → `formatValueForExport`) |
| `formatters?` | `ExportFormatters` | `exportFormatters` | 포맷터 레지스트리 또는 정의 배열(내장 세트 위에 add). 미지정 시 전역 `exportFormatters` |
| `escapeFormulas?` | `boolean` | `true` | 수식 주입 방어 (기본 true) — 글자 셀·헤더가 `=` `+` `-` `@` 탭·CR 로 시작하면 앞에 `'` 를 붙인다 (`escapeSpreadsheetFormula`). 숫자 값과 숫자처럼 생긴 글자(`-1,234.5`)는 건드리지 않는다. 서버 데이터(거래처명·메모 등)에 `=HYPERLINK(…)`·`=cmd\|…` 가 들어 있어도 Excel 이 실행하지 않게 한다. |
| `locale?` | `string` | 미기재 | 숫자·날짜 로캘 — 주면 `data.columns` 에 실린 로캘보다 우선한다. 미지정이면 그 로캘, 없으면 앱 기본 |

관련: [`ExportFormatters`](api-engine.md#exportformatters)

### `DATE_GROUPING_TRANSFORMS`

값 · `packages/core/src/grouping/transforms.ts`

날짜 · 시각 열에 고를 수 있는 단위 — 짧은 구간부터

```ts
const DATE_GROUPING_TRANSFORMS: readonly GroupingTransform[]
```

관련: [`GroupingTransform`](api-engine.md#groupingtransform)

### `DATE_OPERATORS`

값 · `packages/core/src/filters/operators.ts`

백엔드의 날짜 필터가 받는 연산자 목록 — 검증용이며 순서는 UI 노출 순서가 아니다. `isEmpty` 는 백엔드가 열 종류와 상관없이 먼저 처리해 여기 없다.

```ts
const DATE_OPERATORS: readonly ["equals", "notEquals", "lessThan", "lessThanOrEqualTo", "greaterThan", "greaterThanOrEqualTo", "between", "betweenInclusive", "dateBetween", "inPeriod"]
```

### `DEFAULT_DESCRIBE_LABELS`

값 · `packages/core/src/filters/describe.ts`

필터 값 문구의 기본 한국어 라벨 — `(없음)`·`예`/`아니오`·`외 N개` 등, `labels` 를 주지 않으면 이것을 쓴다.

```ts
const DEFAULT_DESCRIBE_LABELS: FilterDescribeLabels
```

관련: [`FilterDescribeLabels`](api-engine.md#filterdescribelabels)

### `DEFAULT_GROUP_BATCH_SIZE`

값 · `packages/core/src/defaults.ts`

서버 그룹핑 "더 보기" 한 배치 — 사용자가 고르지 않는 값이다. 100 이면 한두 번 펼침에 그룹이 다 보인다

```ts
const DEFAULT_GROUP_BATCH_SIZE: 100
```

### `DEFAULT_MAX_PAGE_SIZE`

값 · `packages/core/src/pagination/restore.ts`

`pageSize` 상한 기본값 — 앱 기본 쪽 크기(`options.pageSize`)가 더 크면 그쪽

```ts
const DEFAULT_MAX_PAGE_SIZE: 1000
```

### `DEFAULT_OPTION_LABELS`

값 · `packages/core/src/columns/optionLabels.ts`

선택지 문구의 기본값 — 참거짓 열의 '참' · '거짓' 과 선택지 앞 '전체' 항목. Provider `labels` 가 그릴 때 덮어쓴다

```ts
const DEFAULT_OPTION_LABELS: OptionLabels
```

관련: [`OptionLabels`](api-engine.md#optionlabels)

### `DEFAULT_PAGE_SIZE`

값 · `packages/core/src/defaults.ts`

내장 페이지 크기. 앱 값은 `getTableDefaults().pageSize` — 상태 초기값은 `defaultPagination()` 을 쓴다

```ts
const DEFAULT_PAGE_SIZE: 30
```

### `DEFAULT_TABLE_STALE_TIME`

값 · `packages/core/src/defaults.ts`

서버 모드에서 받은 결과를 다시 부르지 않고 쓰는 시간(ms, 5분) — 표 안 요청 관리자(`useServerTableData` · `useServerGrouping`)의 기본값. 표 옵션으로는 바꾸지 않는다.

```ts
const DEFAULT_TABLE_STALE_TIME: number
```

### `DEFAULT_URL_PARAM_KEY`

값 · `packages/core/src/state/useUrlSync.ts`

검색 조건을 싣는 URL 파라미터의 기본 이름(`tp`)이다 — `readUrlSearchState`·`useUrlSync` 의 `paramKey` 기본값이다.

```ts
const DEFAULT_URL_PARAM_KEY: "tp"
```

### `DISPLAY_COLUMN_PREFIXES`

값 · `packages/core/src/addons/exportData.ts`

koko 가 합성하는 display 컬럼 id 접두사

```ts
const DISPLAY_COLUMN_PREFIXES: readonly ["koko-"]
```

### `DataKind`

타입 · `packages/core/src/filters/registry.ts`

필터를 고르는 기준이 되는 데이터 종류.
백엔드는 SQLAlchemy 컬럼 타입(`path_info.column_type`)으로 고르는데,
클라이언트의 대응물은 `meta.dataType` 이고 없으면 `filter.variant` 로 유추한다.

```ts
type DataKind = "number" | "date" | "boolean" | "relation" | "text";
```

### `DataTable`

타입 · `packages/core/src/types/table.ts` · 안내: [기본 HTML과 직접 조립하기](guides/headless.md)

3층 — TanStack 인스턴스에 1·2층을 연결한 것. **선택 사항이다.**

1·2층만으로 필터·페이지네이션·데이터가 전부 성립하므로, 결과를 카드나 차트로
그리는 화면은 이 층을 만들지 않아도 된다.

`search`(1층) / `data`(2층) 를 프로퍼티로 얹기만 하고 `getState()` 는 TanStack 그대로다.
`useDataTable` 이 만들고, `useClientTable`·`useServerTable` 번들의 `table` 이 이것이다.

```ts
type DataTable<T extends RowData> = Table<T> & {
  search: TableSearch<T>;
  data: TableData<T>;
  fieldErrors?: FieldErrors;
};
```

관련: [`TableSearch`](api-engine.md#tablesearch) · [`TableData`](api-engine.md#tabledata) · [`FieldErrors`](api-engine.md#fielderrors)

### `DataTableOptions`

타입 · `packages/core/src/types/table.ts`

`useDataTable` 이 받는 옵션 — 열 정의, 검색 상태(1층), 데이터(2층)를 TanStack 인스턴스(3층)에 잇는다.
`tableOptions` 로 TanStack 원본 옵션을 그대로 넘길 수 있다.

```ts
interface DataTableOptions<T extends RowData>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `columns` | `TableColumnDefs<T>` | 해당 없음 (필수) | 표의 열 정의 목록. |
| `search` | `TableSearch<T>` | 해당 없음 (필수) | 검색 상태와 조건 변경 API. |
| `data` | `TableData<T>` | 해당 없음 (필수) | 현재 조회 결과와 로딩 상태. |
| `fieldErrors?` | `FieldErrors` | 미기재 | 행 ID·열 ID별 셀 오류. |
| `tableOptions?` | `Partial<TableOptions<T>>` | 미기재 | TanStack 원본 옵션 통과구 — 이 패키지가 감싸지 않은 기능을 그대로 쓴다 |

관련: [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) · [`TableSearch`](api-engine.md#tablesearch) · [`TableData`](api-engine.md#tabledata) · [`FieldErrors`](api-engine.md#fielderrors)

### `DateBound`

타입 · `packages/core/src/filters/kinds/date.ts`

날짜 범위의 한쪽 끝 — `YYYY-MM-DD` 문자열이나 Date, `null` 이면 그쪽이 열린 범위다.

```ts
type DateBound = string | Date | null;
```

### `DateFilterMeta`

타입 · `packages/core/src/columns/dateMeta.ts`

열 meta 의 날짜 필터 슬라이스 — `dateFilterMode`(범위 입력 방식)를 담는다. 읽기는 `dateFilterModeOf`.

```ts
interface DateFilterMeta
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `dateFilterMode?` | `DateFilterMode` | 미기재 | 날짜 입력에서 고를 수 있는 기간 단위. |

관련: [`DateFilterMode`](api-engine.md#datefiltermode)

### `DateFilterMode`

타입 · `packages/core/src/types/column.ts`

날짜 열 필터의 범위 입력 방식 — `month` · `quarter` · `year` 는 그 기간 하나를 골라 범위로 채우고, `range` 는 시작·끝 날짜를 직접 넣는다.
열에서는 `filter: { dateMode }` 로 정한다.

```ts
type DateFilterMode = "month" | "quarter" | "year" | "range";
```

### `DateFilterValue`

타입 · `packages/core/src/filters/kinds/date.ts`

`YYYY-MM-DD`(또는 Date) 하나 · 범위 `[lo, hi]` · `inPeriod` 토큰 · `isEmpty` 방향 boolean

```ts
type DateFilterValue = string | Date | [DateBound, DateBound] | boolean;
```

관련: [`DateBound`](api-engine.md#datebound)

### `DateOperator`

타입 · `packages/core/src/filters/operators.ts`

날짜 필터 연산자 — 비교, 범위(`between` · `betweenInclusive` · `dateBetween`), 상대 기간(`inPeriod`), 비어 있음(`isEmpty`).

```ts
type DateOperator =
  | "equals" | "notEquals"
  | "lessThan" | "lessThanOrEqualTo" | "greaterThan" | "greaterThanOrEqualTo"
  | "between" | "betweenInclusive" | "dateBetween" | "inPeriod" | "isEmpty";
```

### `DateProps`

타입 · `packages/core/src/columns/props.ts`

`date` 열의 props — 공통 칸에 `withTime`(시각까지) 을 더한 것이다. `filter.dateMode` 는 이 열만 받는다

```ts
interface DateProps<T extends RowData, K extends string = string> extends ColumnProps<T, K, ValueOfKey<T, K>, "date">
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `withTime?` | `boolean` | 미기재 | 시각까지 받음(dataType `datetime`). 기본 꺼짐 |
| `key` | `K` | 해당 없음 (필수) | 행의 키 · 점 경로(3단까지) — 셀 값을 읽는 곳이자 열 id |
| `header` | `HeaderProp` | 해당 없음 (필수) | 머리글 — 글자, 또는 툴팁 · 헤더 정의까지 적은 객체 |
| `visibility?` | `VisibilitySpec \| undefined` | 미기재 | 표와 필터 구역에서의 표시 |
| `filter?` | `FilterProps<"date"> \| undefined` | 미기재 | 필터 — 입력 종류 · 연산자 · 거는 때 |
| `sort?` | `boolean \| SortSpec \| undefined` | 미기재 | 정렬 — 켜고 끄기, 첫 클릭 방향, 서버에 대신 보낼 필드 |
| `group?` | `GroupProp \| undefined` | 미기재 | 이 열로 묶을 수 있는가(기본 꺼짐). 객체면 묶는 단위까지 정한다 |
| `agg?` | `AggProp \| undefined` | 미기재 | 묶은 그룹 줄의 집계 |
| `options?` | `Options<OptionValue<ValueOfKey<T, K>>> \| undefined` | 미기재 | 선택지 — 필터 입력을 고르기로, 칸에 라벨을, 편집을 고르기로 |
| `custom?` | `ColumnCustom \| undefined` | 미기재 | 앱의 칸 — 라이브러리는 읽지 않는다. 타입은 앱이 `ColumnCustom` 에 한 번 선언한다 |
| `cell?` | `CellProp<T, ValueOfKey<T, K>, "date"> \| undefined` | 미기재 | 셀 — 렌더러 함수, 또는 표기 · 칩 · 링크 · 툴팁 등을 적은 객체 |
| `edit?` | `EditProp<T> \| undefined` | 미기재 | 셀 편집 — 켜고 끄기, 또는 편집 정의 객체 |
| `align?` | `AlignProp \| undefined` | 미기재 | 칸 정렬 — 글자, 또는 `{ cell, header }` |
| `size?` | `number \| undefined` | 미기재 | 열 폭(px) — TanStack `size`. 열 가상화 · `colgroup` 은 선언한 폭을 그대로 쓴다 |
| `minSize?` | `number \| undefined` | 미기재 | 사용자가 줄일 수 있는 가장 좁은 폭(px) — TanStack `minSize` |
| `maxSize?` | `number \| undefined` | 미기재 | 사용자가 늘릴 수 있는 가장 넓은 폭(px) — TanStack `maxSize` |

관련: [`ColumnProps`](api-engine.md#columnprops) · [`ValueOfKey`](api-engine.md#valueofkey) · [`HeaderProp`](api-engine.md#headerprop) · [`VisibilitySpec`](api-engine.md#visibilityspec) · [`FilterProps`](api-engine.md#filterprops) · [`SortSpec`](api-kokotable.md#sortspec) · [`AggProp`](api-engine.md#aggprop) · [`Options`](api-engine.md#options) · [`OptionValue`](api-engine.md#optionvalue) · [`ColumnCustom`](api-kokotable.md#columncustom) · [`CellProp`](api-kokotable.md#cellprop) · [`EditProp`](api-engine.md#editprop)

### `DependentFilterMeta`

타입 · `packages/core/src/columnFilters/dependentFilter.ts`

상위 열 값에 매인 선택지 — 항목의 `parent` 가 상위 열의 값이다

```ts
interface DependentFilterMeta
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `dependsOn` | `string` | 해당 없음 (필수) | 이 필터의 선택지를 제한하는 상위 필터의 열 ID. |
| `items` | `ReadonlyArray<CascadeItem<unknown, unknown>> \| LoadedOptions<CascadeItem<unknown, unknown>>` | 해당 없음 (필수) | 상위 값(parent) 연결을 포함한 선택지 또는 로더. |

관련: [`CascadeItem`](api-engine.md#cascadeitem) · [`LoadedOptions`](api-kokotable.md#loadedoptions)

### `DependentFilterSlice`

타입 · `packages/core/src/columnFilters/dependentFilter.ts`

`ColumnMeta` 슬라이스

```ts
interface DependentFilterSlice
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `dependentFilter?` | `DependentFilterMeta` | 미기재 | 상위 필터 값에 따라 선택지를 제한하는 메타데이터. |

관련: [`DependentFilterMeta`](api-engine.md#dependentfiltermeta)

### `DescribeFilterValueOptions`

타입 · `packages/core/src/filters/describe.ts`

`describeFilterValue` 의 선택 인자 — 문구 문맥에 연산자와 값 모양 힌트(`variant`)를 더한다.

```ts
interface DescribeFilterValueOptions extends DescribeOptions
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `operator?` | `FilterOperator \| string` | 미기재 | 필터 값을 비교할 연산자. |
| `variant?` | `string` | 미기재 | 값 모양이 애매할 때 판단 근거 (relation/linear) |
| `header?` | `string \| undefined` | 미기재 | 조건 요약에 표시할 열 이름. |
| `labels?` | `FilterDescribeLabels \| undefined` | 미기재 | 조건 요약에서 사용할 문구. |
| `options?` | `readonly SelectOption[] \| undefined` | 미기재 | 선택지 라벨 — 선택형 필터가 값 대신 라벨을 보일 때 (`meta.selectOptions`) |
| `relationColumns?` | `readonly { key: string; label: string; }[] \| undefined` | 미기재 | 관계 컬럼의 하위 컬럼 라벨 (`meta.relationColumns`) |
| `maxListItems?` | `number \| undefined` | 미기재 | 배열 값이 이보다 길면 앞부분만 (기본 5) |

관련: [`DescribeOptions`](api-engine.md#describeoptions) · [`FilterOperator`](api-kokotable.md#filteroperator) · [`FilterDescribeLabels`](api-engine.md#filterdescribelabels) · [`SelectOption`](api-engine.md#selectoption)

### `DescribeOptions`

타입 · `packages/core/src/filters/describe.ts`

`describe…` 함수들의 선택 인자 — 필터 문구 문맥(`FilterDescribeContext`)의 일부, 빠진 칸은 기본값(라벨은 `DEFAULT_DESCRIBE_LABELS`)으로 채운다.

```ts
type DescribeOptions = Partial<FilterDescribeContext>;
```

관련: [`FilterDescribeContext`](api-engine.md#filterdescribecontext)

### `DisplayProps`

타입 · `packages/core/src/columns/props.ts`

그리기만 하는 열 — 값을 읽지 않는다. 필터·정렬·묶기·집계·선택지가 없다

```ts
interface DisplayProps<T extends RowData> extends SizingProps
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `id` | `string` | 해당 없음 (필수) | 데이터 필드와 독립적인 표시 열 ID. |
| `header` | `HeaderProp` | 해당 없음 (필수) | 표시 열의 머리글. |
| `cell` | `CellProp<T, undefined, "display">` | 해당 없음 (필수) | 원본 행으로 표시 내용을 만드는 렌더러. |
| `visibility?` | `Pick<VisibilitySpec, "column">` | 미기재 | 표시 열의 표시·숨김 규칙. |
| `custom?` | `ColumnCustom` | 미기재 | 표시 열에 보관할 앱 메타데이터. |
| `align?` | `AlignProp` | 미기재 | 표시 열의 셀·머리글 정렬. |
| `size?` | `number \| undefined` | 미기재 | 열 폭(px) — TanStack `size`. 열 가상화 · `colgroup` 은 선언한 폭을 그대로 쓴다 |
| `minSize?` | `number \| undefined` | 미기재 | 사용자가 줄일 수 있는 가장 좁은 폭(px) — TanStack `minSize` |
| `maxSize?` | `number \| undefined` | 미기재 | 사용자가 늘릴 수 있는 가장 넓은 폭(px) — TanStack `maxSize` |

관련: [`SizingProps`](api-engine.md#sizingprops) · [`HeaderProp`](api-engine.md#headerprop) · [`CellProp`](api-kokotable.md#cellprop) · [`VisibilitySpec`](api-engine.md#visibilityspec) · [`ColumnCustom`](api-kokotable.md#columncustom) · [`AlignProp`](api-engine.md#alignprop)

### `EMPTY_FILTER_VALUE`

값 · `packages/core/src/filters/list.ts`

"비어 있음"을 선택지로 쓰는 센티널 값.
백엔드 `list_filter.EMPTY_FILTER_VALUE` 와 같은 문자열이어야 한다.

```ts
const EMPTY_FILTER_VALUE: "EMPTY"
```

### `ENUM_AGG_KEYS`

값 · `packages/core/src/grouping/aggregate.ts`

enum/텍스트 컬럼에 뜨는 집계 (내장 세트 기준)

```ts
const ENUM_AGG_KEYS: AggFnKey[]
```

관련: [`AggFnKey`](api-engine.md#aggfnkey)

### `ENUM_OPERATORS`

값 · `packages/core/src/filters/kinds/_list.ts`

`EnumOperator` 의 전체 목록 — 리스트 연산자 뒤에 `equals`·`notEquals` 가 붙는다.

```ts
const ENUM_OPERATORS: readonly EnumOperator[]
```

관련: [`EnumOperator`](api-engine.md#enumoperator)

### `EditActivate`

타입 · `packages/core/src/defaults.ts`

셀 편집 진입 몸짓 — 두 번 클릭 / 한 번 클릭 / 늘 입력

```ts
type EditActivate = "doubleClick" | "singleClick" | "always";
```

### `EditCommit`

타입 · `packages/core/src/types/column.ts`

편집 확정 — Promise 를 돌려주면 칸이 기다리는 동안 흐려지고, 거부되면 값을 되돌리고 칸에 오류를 보인다

```ts
type EditCommit<T extends RowData = any> = (value: unknown, row: T, columnId: string) => void | Promise<unknown>;
```

### `EditKind`

타입 · `packages/core/src/types/column.ts`

편집 입력의 종류 — 주지 않으면 렌더러가 데이터 종류와 선택지에서 고른다(`editKindOf`):
참거짓 → `boolean`(누르면 바로 확정되는 스위치), 선택지 → `select`, 숫자 → `number`, 날짜 → `date`(시각까지면 `datetime`), 그 밖 → `text`.

```ts
type EditKind = "text" | "number" | "select" | "date" | "datetime" | "boolean";
```

### `EditMeta`

타입 · `packages/core/src/columns/editMeta.ts`

열 meta 의 편집 슬라이스 — `edit`(편집 선언)을 담는다. 읽기는 `editOf` · `editKindOf` · `editOptionsOf`.

```ts
interface EditMeta
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `edit?` | `EditSpec<any>` | 미기재 | 편집 선언. 실제 입력 컴포넌트는 렌더러 패키지가 그린다 — 코어가 MUI 를 모르는 채로 편집 가능 여부·방식을 표현하기 위한 자리다. |

관련: [`EditSpec`](api-engine.md#editspec)

### `EditProp`

타입 · `packages/core/src/columns/props.ts`

열의 `edit` 칸 — `true`/`false` 로 켜고 끄거나, 편집 정의 객체를 준다(객체에서 `enabled` 를 빼면 켠다).

```ts
type EditProp<T extends RowData> = boolean | EditSpecInput<T>;
```

관련: [`EditSpecInput`](api-kokotable.md#editspecinput)

### `EditSpec`

타입 · `packages/core/src/types/column.ts`

편집 선언 — 열의 `edit` 에 적은 값이 `ColumnMeta.edit` 에 이 타입으로 담긴다

```ts
interface EditSpec<T extends RowData = any>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `enabled` | `boolean` | 해당 없음 (필수) | 셀 편집을 허용할지 여부. |
| `kind?` | `EditKind` | 미기재 | 값을 편집할 입력 종류. |
| `variant?` | `"dropdown" \| "chip" \| "button"` | `"dropdown"` | 선택형 편집기의 표시 방식. |
| `options?` | `SelectOption[] \| ((row: T, options: SelectOption[]) => SelectOption[])` | 미기재 | 고르기 목록 — 기본은 열의 선택지(`options`, 참거짓 열이면 "참"·"거짓")다. 행마다 좁힐 때만 함수 `(row, options) => options` 를 준다. 배열을 주면 열 선택지 대신 그 목록을 쓴다. |
| `color?` | `string` | `"primary"` | 칩·버튼 편집기에 적용할 MUI 색상. |
| `size?` | `"small" \| "medium"` | `"small"` | 칩·버튼 편집기의 크기. |
| `onCommit?` | `EditCommit<T>` | 미기재 | 이 열의 값 확정 — 있으면 표의 `edit.onCommit` 대신 이것만 불린다(좁은 것이 이긴다, 두 번 저장하지 않는다). 둘 다 없으면 `row[key]` 에 직접 반영한다 |
| `inputProps?` | `Record<string, unknown>` | 미기재 | 렌더러가 그대로 전달할 입력 props |

관련: [`EditKind`](api-engine.md#editkind) · [`SelectOption`](api-engine.md#selectoption) · [`EditCommit`](api-engine.md#editcommit)

### `EnumFilterValue`

타입 · `packages/core/src/filters/kinds/_list.ts`

목록 필터 값 — 선택지 값 하나(문자열·숫자)나 그 배열, 스칼라는 보낼 때 `[value]` 로 감싼다.

```ts
type EnumFilterValue = string | number | Array<string | number>;
```

### `EnumOperator`

타입 · `packages/core/src/filters/kinds/_list.ts`

enum · cascade 필터가 받는 연산자 — 리스트 연산자(`in`·`notIn`·`between` …)에 텍스트 `equals`/`notEquals` 를 더한 것이다.

```ts
type EnumOperator = ListOperator | "equals" | "notEquals";
```

관련: [`ListOperator`](api-engine.md#listoperator)

### `ExpandState`

타입 · `packages/core/src/grouping/grouping.ts`

그룹 펼침 상태와 조작 — 경로별 펼침 여부, 토글, 모두 펼치기 · 접기, 깊이까지 펼치기를 준다.
`useGrouping` · `useServerGrouping` 의 `expand` 이며, 렌더러가 그룹 줄과 단계 펼치기 버튼에서 쓴다.

```ts
interface ExpandState
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `isExpanded` | `(path: GroupPath) => boolean` | 해당 없음 (필수) | 경로에 해당하는 그룹이 펼쳐졌는지 확인한다. |
| `toggle` | `(path: GroupPath) => void` | 해당 없음 (필수) | 해당 그룹의 펼침 상태를 반전한다. |
| `expandAll` | `() => void` | 해당 없음 (필수) | 모든 그룹을 펼친다. |
| `collapseAll` | `() => void` | 해당 없음 (필수) | 모든 그룹을 접는다. |
| `expandToDepth` | `(depth: number) => void` | 해당 없음 (필수) | 지정 깊이까지만 펼친다 (0 = 전부 접기) |
| `expandNodeToDepth?` | `(path: GroupPath, depth: number) => void` | 미기재 | **그 노드 아래만** 지정 깊이까지 펼친다 — 그룹 줄 행 메뉴 "N단계까지 펼치기 / 하위 펼치기". `depth` 는 `expandToDepth` 와 같은 절대 깊이다: 노드 자신과 그 아래에서 `node.depth < depth` 인 그룹은 펼치고, 그 아래 더 깊은 것은 접는다. 범위 밖 그룹의 펼침은 건드리지 않는다. 선택 항목이라 직접 만든 `ExpandState` 는 없어도 된다 — 없으면 행 메뉴에 그 항목이 안 나온다. |
| `depth` | `number` | 해당 없음 (필수) | 현재 펼침 깊이 — 단계 펼치기 버튼이 다음 단계를 계산할 때 쓴다 |
| `maxDepth` | `number` | 해당 없음 (필수) | 그룹을 펼칠 수 있는 최대 단계 수. |
| `levels?` | `readonly string[]` | 미기재 | 단계마다 묶는 키(상위 → 하위) — 통합 열(`cascade`)을 단계별로 묶으면 단계 필드로 편 키라 화면의 그룹 기준보다 길다. 행 메뉴 "N단계까지 펼치기" 와 단계 펼치기 메뉴가 이 길이로 단계를 센다. 없으면 화면의 그룹 기준으로 센다. |
| `canExpand` | `boolean` | 해당 없음 (필수) | 그룹 펼침 조작을 사용할 수 있는지 여부. |
| `isLoading?` | `boolean` | 미기재 | 하위를 받아 오는 중인 경로가 있는가 (서버 그룹핑) — 단계 펼치기 아이콘이 스피너를 보인다 |

관련: [`GroupPath`](api-engine.md#grouppath)

### `ExportAdapter`

타입 · `packages/core/src/addons/exportData.ts` · 안내: [내보내기 › 엑셀과 PDF — ExportAdapter](guides/export.md#엑셀과-pdf--exportadapter)

XLSX·PDF·인쇄 내보내기를 앱이 직접 구현해 넘기는 어댑터다 — koko 는 변환 라이브러리를 들고 있지 않다.
`useTableExport(table, adapter)` 로 넘기면 `exp.adapter` 로 그대로 돌려받는다. 필요한 것만 채운다.

```ts
interface ExportAdapter<T>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `toXlsx?` | `(data: ExtractedTableData<T>, options?: Record<string, unknown>) => Promise<unknown>` | 미기재 | exceljs 등으로 워크북을 만들어 저장/반환 |
| `toPdf?` | `(data: ExtractedTableData<T>, options?: Record<string, unknown>) => Promise<unknown>` | 미기재 | jspdf 등 |
| `print?` | `(data: ExtractedTableData<T>, options?: Record<string, unknown>) => void \| Promise<void>` | 미기재 | 새 창 인쇄 |

관련: [`ExtractedTableData`](api-engine.md#extractedtabledata)

### `ExportColumn`

타입 · `packages/core/src/addons/exportData.ts` · 안내: [확장 계약 설계 › 내보내기 형식](extension-design.md#내보내기-형식)

포맷터가 보는 컬럼 — TanStack 인스턴스·컬럼 정의 어느 쪽에서 왔든 같은 모양

```ts
interface ExportColumn
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `id` | `string` | 해당 없음 (필수) | 내보낼 열의 ID. |
| `header` | `string` | 해당 없음 (필수) | 내보낸 파일의 머리글 문자열. |
| `dataType?` | `ColumnDataType` | 미기재 | 열 값의 데이터 타입. |
| `meta?` | `ColumnMeta` | 미기재 | 열의 필터·표시·편집 메타데이터. |
| `optionLabels?` | `Partial<OptionLabels>` | 미기재 | 선택지 문구("참"·"거짓" 등) — 있으면 정의의 기본 문구 대신 이것. mui `useExportFormatters()` 가 Provider `labels.ui` 를 실어 칸과 같은 문구로 내보낸다(`withOptionLabels`) |
| `locale?` | `string` | 미기재 | 숫자·날짜 로캘(BCP 47) — 없으면 앱 기본. `extractTableData` 는 표의 로캘(Provider `defaults.locale`)을 싣는다 |

관련: [`ColumnDataType`](api-engine.md#columndatatype) · [`ColumnMeta`](api-engine.md#columnmeta) · [`OptionLabels`](api-engine.md#optionlabels)

### `ExportFormatters`

타입 · `packages/core/src/addons/exportData.ts`

배열·레지스트리 어느 쪽으로도 받는다

```ts
type ExportFormatters = ExportFormatterDef[] | Registry<ExportFormatterDef>;
```

관련: [`ExportFormatterDef`](api-kokotable.md#exportformatterdef) · [`Registry`](api-engine.md#registry)

### `ExtractColumnMetaOptions`

타입 · `packages/core/src/addons/aiColumnMeta.ts`

`extractColumnMeta` 의 옵션이다 — 선택지에서 센티널 값을 뺄지 정한다.

```ts
interface ExtractColumnMetaOptions
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `stripSentinels?` | `boolean` | 미기재 | "전체"(`_ALL_SELECTED`) / "(비어있음)"(`EMPTY`) 센티널을 옵션에서 뺀다. 기본 false. |

### `ExtractExportDataSource`

타입 · `packages/core/src/addons/exportData.ts`

`extractExportData` 에 넘기는 입력이다 — 표 인스턴스 없이 컬럼 정의와 행 배열(선택으로 표시·순서 상태)을 담는다.

```ts
interface ExtractExportDataSource<T extends RowData>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `columns` | `TableColumnDefs<T>` | 해당 없음 (필수) | 표의 열 정의 목록. |
| `rows` | `T[]` | 해당 없음 (필수) | 처리할 원본 행 목록. |
| `columnVisibility?` | `Record<string, boolean>` | 미기재 | `table.getState().columnVisibility` — 주면 false 인 컬럼을 뺀다 |
| `columnOrder?` | `string[]` | 미기재 | `table.getState().columnOrder` — 주면 이 순서로 정렬(없는 id 는 정의 순서로 뒤에) |
| `locale?` | `string` | 미기재 | 숫자·날짜 로캘 — 미지정이면 앱 기본 |

관련: [`TableColumnDefs`](api-kokotable.md#tablecolumndefs)

### `ExtractPresetExtras`

타입 · `packages/core/src/addons/preset.ts`

`extractPresetState` 에 표 상태 밖의 값을 함께 넘긴다 — density 와 피벗 명세.

```ts
interface ExtractPresetExtras
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `density?` | `PresetDensity` | 미기재 | koko 에는 density 상태가 없다 — 렌더러/호출부가 들고 있는 값을 넘긴다 |
| `pivot?` | `PivotSpec` | 미기재 | 지금 `usePivot` 에 준 명세 — 저장하면 프리셋에 실린다 |

관련: [`PresetDensity`](api-engine.md#presetdensity) · [`PivotSpec`](api-kokotable.md#pivotspec)

### `ExtractTableDataOptions`

타입 · `packages/core/src/addons/exportData.ts`

`extractTableData` 의 옵션이다 — 내보낼 행(선택 행·원본 행)과 컬럼 범위(보이는 것만·display 제외)를 정한다.

```ts
interface ExtractTableDataOptions<T extends RowData>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `selectedRows?` | `Row<T>[]` | 미기재 | 선택된 행 — 있으면 이 행들만 내보낸다 |
| `rows?` | `T[]` | 미기재 | 행 모델 대신 쓸 원본 행 — 서버 모드에서 전체 조회 결과를 넘길 때 |
| `visibleOnly?` | `boolean` | `true` | 보이는 컬럼만 (기본 true). false 면 숨김 컬럼도 포함 |
| `excludeDisplayColumns?` | `boolean` | `true` | 행 번호·선택·액션 같은 display 컬럼 제외 (기본 true) |
| `locale?` | `string` | 미기재 | 숫자·날짜 로캘 — 미지정이면 표에 실린 로캘(Provider `defaults.locale`), 그것도 없으면 앱 기본 |

### `ExtractedTableData`

타입 · `packages/core/src/addons/exportData.ts`

내보내기 대상 머리글·열 키·원본 행과 포맷터용 열 정보.

```ts
interface ExtractedTableData<T>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `headers` | `string[]` | 해당 없음 (필수) | 내보내기 순서대로 나열한 머리글. |
| `columnKeys` | `string[]` | 해당 없음 (필수) | 내보내기 순서대로 나열한 열 키. |
| `rows` | `T[]` | 해당 없음 (필수) | 내보내기 대상 원본 행. |
| `columns?` | `ExportColumn[]` | 미기재 | `columnKeys` 순서의 컬럼 설명 — 포맷터 해석용. 직접 만든 데이터에는 없을 수 있다 |
| `readValue?` | `(row: unknown, key: string) => unknown` | 미기재 | 행에서 열 값을 읽는 함수 — 계산 열(앱이 `accessorFn` 으로 값을 만드는 열)은 그 함수로, 나머지는 경로로 읽는다. 없으면 경로 읽기. `extractRowValues(row, data.columnKeys, data.readValue)` 로 쓴다 |

관련: [`ExportColumn`](api-engine.md#exportcolumn)

### `FieldErrors`

타입 · `packages/core/src/types/data.ts`

칸 오류 — 행 id → 열 id → `{ message, type }`.
키가 행 id(TanStack `row.id`)라 정렬하거나 쪽을 넘겨도 오류가 그 행에 붙는다.

```ts
type FieldErrors =
  | { [rowId: string]: Record<string, { message?: string; type?: string }> | undefined }
  | undefined;
```

### `FilterClientContext`

타입 · `packages/core/src/filters/filterKind.ts`

`operators[op].client` 가 받는 행 문맥

```ts
interface FilterClientContext<TRow = unknown>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `row` | `TRow` | 해당 없음 (필수) | 필터를 평가할 원본 행. |
| `columnId` | `string` | 해당 없음 (필수) | 필터를 적용할 열 ID. |
| `now?` | `Date` | 미기재 | 상대 기간(`inPeriod`) 기준 시각 — 테스트에서 고정한다 |

### `FilterDataKind`

타입 · `packages/core/src/filters/filterKind.ts`

필터 kind 의 데이터 종류 — 서버 `column_type` 에 대응하며, 판정 경로와 기본 입력 UI 를 고르는 데 쓴다.

```ts
type FilterDataKind = "text" | "number" | "date" | "boolean" | "relation";
```

### `FilterDescribeContext`

타입 · `packages/core/src/filters/filterKind.ts` · 안내: [확장 계약 설계 › 연산자에 적는 항목](extension-design.md#연산자에-적는-항목)

연산자 `describe` 가 받는 문맥 — 열 머리글, 문구 묶음, 선택지·관계 하위 열 라벨처럼 문구를 만드는 데 쓰는 것을 담는다.

```ts
interface FilterDescribeContext
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `header` | `string` | 해당 없음 (필수) | 조건 요약에 표시할 열 이름. |
| `labels` | `FilterDescribeLabels` | 해당 없음 (필수) | 조건 요약에서 사용할 문구. |
| `options?` | `readonly SelectOption[]` | 미기재 | 선택지 라벨 — 선택형 필터가 값 대신 라벨을 보일 때 (`meta.selectOptions`) |
| `relationColumns?` | `ReadonlyArray<{ key: string; label: string }>` | 미기재 | 관계 컬럼의 하위 컬럼 라벨 (`meta.relationColumns`) |
| `maxListItems?` | `number` | 미기재 | 배열 값이 이보다 길면 앞부분만 (기본 5) |

관련: [`FilterDescribeLabels`](api-engine.md#filterdescribelabels) · [`SelectOption`](api-engine.md#selectoption)

### `FilterDescribeLabels`

타입 · `packages/core/src/filters/filterKind.ts`

describe 가 쓰는 문구. core 는 React·Provider 를 모르므로 **문자열 묶음**만 받는다
(설계 문서의 `labels: Labels` 자리 — mui 가 자기 `labels` 에서 이 모양으로 뽑아 넘긴다).

```ts
interface FilterDescribeLabels
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `empty` | `string` | 해당 없음 (필수) | 값이 비어 있음 — 기본 "(없음)" |
| `valueless` | `string` | 해당 없음 (필수) | 값 없는 연산자의 값 칸 — 기본 "-" |
| `yes` | `string` | 해당 없음 (필수) | 참 값의 표시 문구. |
| `no` | `string` | 해당 없음 (필수) | 거짓 값의 표시 문구. |
| `more` | `(count: number) => string` | 해당 없음 (필수) | "외 N개" |
| `relationGroups` | `(groups: number, conditions: number) => string` | 해당 없음 (필수) | "N개 그룹 · 조건 M개" |
| `matchAll` | `string` | 해당 없음 (필수) | 모든 조건 일치의 표시 문구. |
| `matchAny` | `string` | 해당 없음 (필수) | 하나 이상 조건 일치의 표시 문구. |
| `operators?` | `Partial<Record<string, string>>` | 미기재 | 연산자 라벨 (문구에 연산자를 섞는 kind 용) |
| `periods?` | `Partial<Record<string, string>>` | 미기재 | 상대 기간 토큰 라벨 (`period` kind) |

### `FilterField`

타입 · `packages/core/src/columnFilters/filter.ts`

필터 입력 하나가 그려지는 데 필요한 전부.

여기에 **table 도 column 인스턴스도 없다**. 그래서 이 계약으로 그린 필터는
사이드패널·상단바·모달·카드 화면 어디서든 같은 코드로 동작한다.

```ts
interface FilterField<V = unknown>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `id` | `string` | 해당 없음 (필수) | 컬럼 id (= 서버 요청의 필터 키) |
| `header` | `ReactNode` | 해당 없음 (필수) | 필터 라벨. 컬럼 헤더에서 옴 |
| `variant` | `FilterVariant` | 해당 없음 (필수) | 입력 UI 종류. kind 가 있으면 `filter.variant ?? kind.variant` (editor 폴백 선택용) |
| `kind?` | `AnyFilterKind` | 미기재 | 컬럼이 선언한 필터 kind (해석된 객체). 렌더러는 `kind.editor` 를 폴백으로 쓴다 |
| `meta?` | `ColumnMeta` | 미기재 | 열의 필터·표시·편집 메타데이터. |
| `value` | `V \| undefined` | 해당 없음 (필수) | 현재 필터 값. undefined이면 값 조건이 없다. |
| `onChange` | `(value: V \| undefined) => void` | 해당 없음 (필수) | 필터 값을 변경한다. undefined이면 값을 지운다. |
| `operator` | `FilterOperator` | 해당 없음 (필수) | 필터 값을 비교할 연산자. |
| `onOperatorChange` | `(operator: FilterOperator) => void` | 해당 없음 (필수) | 이 필드의 연산자를 바꾼다. |
| `operatorOptions` | `readonly FilterOperator[]` | 해당 없음 (필수) | 이 컬럼이 허용하는 연산자. 길이 1 이하면 연산자 선택 UI 를 숨긴다 |
| `apply?` | `() => void` | 미기재 | 값을 즉시 조회에 반영한다 (검색 버튼을 거치지 않는 필터용). 미지정이면 draft 에만 쌓이고 `TableSearch.apply()` 를 기다린다. |
| `applyOnEnter?` | `() => void` | 미기재 | 입력칸에서 Enter로 확정하면 검색 단추 방식에서도 전체 초안을 바로 조회한다. |
| `render?` | `FilterRender<V>` | 미기재 | 컬럼이 선언한 커스텀 렌더러 (`FilterSpec.render`) |
| `detail?` | `boolean` | 미기재 | "상세 조건" 접이식 그룹으로 내릴 필드인가 (`FilterSpec.detail`) |
| `layout?` | `FilterLayout` | 미기재 | 배치 (`FilterSpec.layout`) — 렌더러가 그리드에서 요약 한 줄 + 팝오버로 접을지 정한다 |
| `allowEmpty?` | `boolean` | 미기재 | "(비어 있음)" 선택지를 둘지 (`FilterSpec.allowEmpty`, 기본 false — 저장된 값이 빈 값이면 그 항목은 남는다) |
| `disabled?` | `boolean` | 미기재 | 필터 입력을 비활성화한다. |

관련: [`FilterVariant`](api-kokotable.md#filtervariant) · [`AnyFilterKind`](api-engine.md#anyfilterkind) · [`ColumnMeta`](api-engine.md#columnmeta) · [`FilterOperator`](api-kokotable.md#filteroperator) · [`FilterRender`](api-engine.md#filterrender) · [`FilterLayout`](api-engine.md#filterlayout)

### `FilterKind`

타입 · `packages/core/src/filters/filterKind.ts`

`defineFilterKind` 가 돌려주는 브랜드된 정의 객체 (`as const` 불필요)

```ts
interface FilterKind<Id extends string = string, TValue = unknown, TOp extends string = string, TRow = unknown> extends FilterKindDef<Id, TValue, TOp, TRow>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `__filterKind` | `true` | 해당 없음 (필수) | `defineFilterKind` 로 만든 것이라는 표식 — 늘 `true` |
| `operatorNames` | `readonly TOp[]` | 해당 없음 (필수) | `operators` 의 키 (선언 순서) |
| `id` | `Id` | 해당 없음 (필수) | kind 이름 — Provider `filterKinds` 는 이 이름을 키로 편집기 · 칩을 덮어쓴다 |
| `operators` | `Record<TOp, FilterOperatorDef<TValue, TRow>>` | 해당 없음 (필수) | 연산자 이름 → 연산자 정의(클라이언트 판정 · 설명 등) |
| `defaultOperator` | `TOp` | 해당 없음 (필수) | 처음 고른 연산자 |
| `offered?` | `readonly TOp[] \| undefined` | 미기재 | 드롭다운에 **노출**할 축약 목록 (`OFFERED_OPERATORS` 대응). 미지정 시 `operators` 전부. 첫 항목이 기본 연산자가 아니어도 된다 — 기본은 `defaultOperator` 다. |
| `codec?` | `FilterKindCodec<TValue> \| undefined` | 미기재 | URL·프리셋 직렬화 (JSON 안전 값으로). 미지정 시 그대로 |
| `isEmpty?` | `((value: TValue \| undefined) => boolean) \| undefined` | 미기재 | 비어 있음 판정 — 미입력 필터를 요청에서 뺄 때. 미지정 시 `isUnsetFilterValue` |
| `dataKind?` | `FilterDataKind \| undefined` | 미기재 | 서버 `column_type` 대응 — `resolveDataKind` 분기용 |
| `variant?` | `FilterVariant \| undefined` | 미기재 | 기본 입력 UI 힌트 — `editor` 가 없을 때 mui 가 variant 별 기본 입력을 고른다. 미지정 시 `dataKind` 에서 유추, 그것도 없으면 `"custom"`(입력을 그리지 않는다). |
| `editor?` | `FilterRender<TValue> \| undefined` | 미기재 | 값을 고르는 입력칸. Provider `filterKinds` 에 같은 id 로 적은 것이 먼저다 |
| `chip?` | `((value: TValue, operator: TOp) => ReactNode) \| undefined` | 미기재 | 적용된 필터 칩에 보일 글. Provider `filterKinds` 에 같은 id 로 적은 것이 먼저다. 메서드 문법이라 Provider 의 느슨한 `(value: unknown, operator: string)` 자리에 그대로 들어간다. |
| `split?` | `((value: TValue) => Array<{ id: string; value: unknown; }>) \| undefined` | 미기재 | 요청에 실을 때 이 열의 조건을 **다른 필터 id 여럿**으로 나눈다 — 나무 선택(`cascade({ levels, tree })`)이 경로 값을 단계 필드별 목록으로 펴는 자리. 나뉜 id 의 연산자는 `columnFilterFns` 에 이미 있어야 한다. |

관련: [`FilterKindDef`](api-engine.md#filterkinddef) · [`FilterOperatorDef`](api-engine.md#filteroperatordef) · [`FilterKindCodec`](api-engine.md#filterkindcodec) · [`FilterDataKind`](api-engine.md#filterdatakind) · [`FilterVariant`](api-kokotable.md#filtervariant) · [`FilterRender`](api-engine.md#filterrender)

### `FilterKindCodec`

타입 · `packages/core/src/filters/filterKind.ts`

필터 값을 URL · 프리셋에 담는 변환 — `encode` 는 JSON 안전 값으로, `decode` 는 되돌리고 못 읽으면 `undefined` 를 준다.

```ts
interface FilterKindCodec<TValue>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `encode` | `(value: TValue) => unknown` | 해당 없음 (필수) | 필터 값을 저장·전송 가능한 값으로 직렬화한다. |
| `decode` | `(raw: unknown) => TValue \| undefined` | 해당 없음 (필수) | 저장한 값을 복원한다. 해석할 수 없으면 undefined를 반환한다. |

### `FilterKindDef`

타입 · `packages/core/src/filters/filterKind.ts`

필터 kind 의 정의 — id, 연산자 정의, 기본 연산자, 직렬화 · 비어 있음 판정 · 입력 UI 힌트를 담는다.
만들 때는 `defineFilterKind` 를 쓰고, `editor` · `chip` 은 여기나 Provider `filterKinds` 에 적는다.

```ts
interface FilterKindDef<Id extends string, TValue, TOp extends string, TRow = unknown>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `id` | `Id` | 해당 없음 (필수) | kind 이름 — Provider `filterKinds` 는 이 이름을 키로 편집기 · 칩을 덮어쓴다 |
| `operators` | `Record<TOp, FilterOperatorDef<TValue, TRow>>` | 해당 없음 (필수) | 연산자 이름 → 연산자 정의(클라이언트 판정 · 설명 등) |
| `defaultOperator` | `TOp` | 해당 없음 (필수) | 처음 고른 연산자 |
| `offered?` | `readonly TOp[]` | 미기재 | 드롭다운에 **노출**할 축약 목록 (`OFFERED_OPERATORS` 대응). 미지정 시 `operators` 전부. 첫 항목이 기본 연산자가 아니어도 된다 — 기본은 `defaultOperator` 다. |
| `codec?` | `FilterKindCodec<TValue>` | 미기재 | URL·프리셋 직렬화 (JSON 안전 값으로). 미지정 시 그대로 |
| `isEmpty?` | `(value: TValue \| undefined) => boolean` | 미기재 | 비어 있음 판정 — 미입력 필터를 요청에서 뺄 때. 미지정 시 `isUnsetFilterValue` |
| `dataKind?` | `FilterDataKind` | 미기재 | 서버 `column_type` 대응 — `resolveDataKind` 분기용 |
| `variant?` | `FilterVariant` | 미기재 | 기본 입력 UI 힌트 — `editor` 가 없을 때 mui 가 variant 별 기본 입력을 고른다. 미지정 시 `dataKind` 에서 유추, 그것도 없으면 `"custom"`(입력을 그리지 않는다). |
| `editor?` | `FilterRender<TValue>` | 미기재 | 값을 고르는 입력칸. Provider `filterKinds` 에 같은 id 로 적은 것이 먼저다 |
| `chip?` | `(value: TValue, operator: TOp) => ReactNode` | 미기재 | 적용된 필터 칩에 보일 글. Provider `filterKinds` 에 같은 id 로 적은 것이 먼저다. 메서드 문법이라 Provider 의 느슨한 `(value: unknown, operator: string)` 자리에 그대로 들어간다. |
| `split?` | `(value: TValue) => Array<{ id: string; value: unknown }>` | 미기재 | 요청에 실을 때 이 열의 조건을 **다른 필터 id 여럿**으로 나눈다 — 나무 선택(`cascade({ levels, tree })`)이 경로 값을 단계 필드별 목록으로 펴는 자리. 나뉜 id 의 연산자는 `columnFilterFns` 에 이미 있어야 한다. |

관련: [`FilterOperatorDef`](api-engine.md#filteroperatordef) · [`FilterKindCodec`](api-engine.md#filterkindcodec) · [`FilterDataKind`](api-engine.md#filterdatakind) · [`FilterVariant`](api-kokotable.md#filtervariant) · [`FilterRender`](api-engine.md#filterrender)

### `FilterKindId`

타입 · `packages/core/src/filters/filterKind.ts`

kind 타입에서 id 리터럴을 꺼낸다.

```ts
type FilterKindId<K> = K extends FilterKind<infer Id, any, any, any> ? Id : never;
```

관련: [`FilterKind`](api-engine.md#filterkind)

### `FilterKindInput`

타입 · `packages/core/src/filters/filterKind.ts`

`defineFilterKind` 의 **입력** 모양 — `FilterKindDef` 와 같은 필드지만 추론 위치를 고정한다.
`TOp` 는 `operators` 의 키에서만, `TValue` 는 `operators[*].client/describe` 의 값 인자에서만 추론되고
나머지(`defaultOperator`·`offered`·`isEmpty`·`codec`·`editor`·`chip`)는 `NoInfer` 로 **검사만** 받는다.
(그렇지 않으면 `defaultOperator: "a"` 가 TOp 를 `"a"` 로, `isEmpty: isUnsetFilterValue` 가 TValue 를 `unknown` 으로 끌어내린다.)

```ts
interface FilterKindInput<Id extends string, TValue, TOp extends string, TRow = unknown>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `id` | `Id` | 해당 없음 (필수) | 필터 kind의 고유 ID. |
| `operators` | `Record<TOp, FilterOperatorDef<TValue, TRow>>` | 해당 없음 (필수) | 연산자 ID별 비교·직렬화·설명 정의. |
| `defaultOperator` | `NoInfer<TOp>` | 해당 없음 (필수) | 값을 지정하지 않았을 때 쓸 기본 연산자. |
| `offered?` | `readonly NoInfer<TOp>[]` | 미기재 | UI에서 선택하도록 제공할 연산자 목록. |
| `codec?` | `FilterKindCodec<NoInfer<TValue>>` | 미기재 | 저장·복원에 사용할 값 변환기. |
| `isEmpty?` | `(value: NoInfer<TValue> \| undefined) => boolean` | 미기재 | 조건을 적용하지 않을 빈 값인지 판정한다. |
| `dataKind?` | `FilterDataKind` | 미기재 | 필터가 다루는 값의 분류. |
| `variant?` | `FilterVariant` | 미기재 | 기본 입력 UI 종류. |
| `editor?` | `FilterRender<NoInfer<TValue>>` | 미기재 | 필터 값을 편집할 렌더러. |
| `chip?` | `(value: NoInfer<TValue>, operator: NoInfer<TOp>) => ReactNode` | 미기재 | 필터 값을 요약하는 칩 렌더러. |
| `split?` | `(value: NoInfer<TValue>) => Array<{ id: string; value: unknown }>` | 미기재 | 요청에 실을 때 조건을 다른 필터 id 여럿으로 나눈다. |

관련: [`FilterOperatorDef`](api-engine.md#filteroperatordef) · [`FilterKindCodec`](api-engine.md#filterkindcodec) · [`FilterDataKind`](api-engine.md#filterdatakind) · [`FilterVariant`](api-kokotable.md#filtervariant) · [`FilterRender`](api-engine.md#filterrender)

### `FilterKindOperator`

타입 · `packages/core/src/filters/filterKind.ts` · 안내: [확장 계약 설계 › 열에 연결하기](extension-design.md#열에-연결하기)

kind 타입에서 연산자 이름의 유니온을 꺼낸다.

```ts
type FilterKindOperator<K> = K extends FilterKind<any, any, infer O, any> ? O : never;
```

관련: [`FilterKind`](api-engine.md#filterkind)

### `FilterKindPatch`

타입 · `packages/core/src/filters/kind.ts`

`with()` 가 받는 덮어쓰기 — kind 전체 또는 표시 부분(editor/chip)만

```ts
type FilterKindPatch =
  | AnyFilterKind
  | Partial<Pick<FilterKindDef<string, any, string, any>, "editor" | "chip">>;
```

관련: [`AnyFilterKind`](api-engine.md#anyfilterkind) · [`FilterKindDef`](api-engine.md#filterkinddef)

### `FilterKindRef`

타입 · `packages/core/src/filters/filterKind.ts`

컬럼 `filter.kind` 자리에 올 수 있는 것 — kind 객체 또는 등록된 문자열 id

```ts
type FilterKindRef = AnyFilterKind | (keyof FilterKindRegistry & string);
```

관련: [`AnyFilterKind`](api-engine.md#anyfilterkind) · [`FilterKindRegistry`](api-kokotable.md#filterkindregistry)

### `FilterKindRegistry`

`kokotable`에서 내보내는 것과 같은 선언입니다. 설명은 [`FilterKindRegistry`](api-kokotable.md#filterkindregistry) 절에 있습니다.

### `FilterKindStore`

타입 · `packages/core/src/filters/kind.ts`

필터 kind 저장소 — id 로 kind 를 등록 · 조회하고 `with()` 로 덮어쓴 새 저장소를 만든다.
전역 기본은 `filterKinds`, 새로 만들 때는 `createFilterKindStore`.

```ts
interface FilterKindStore
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `register` | `(kind: AnyFilterKind) => void` | 해당 없음 (필수) | 같은 id 가 있으면 교체 |
| `get` | `(id: string) => AnyFilterKind \| undefined` | 해당 없음 (필수) | ID에 해당하는 필터 kind를 찾는다. |
| `has` | `(id: string) => boolean` | 해당 없음 (필수) | 필터 kind가 등록되어 있는지 확인한다. |
| `list` | `() => AnyFilterKind[]` | 해당 없음 (필수) | 등록한 모든 필터 kind를 반환한다. |
| `with` | `(overrides: Record<string, FilterKindPatch> \| AnyFilterKind[]) => FilterKindStore` | 해당 없음 (필수) | 불변 파생 — `{ [id]: kind \| { editor, chip } }` 또는 kind 배열을 얹은 새 저장소. 표시 부분만 주면 같은 id 의 기존 kind 위에 병합한다 (Provider 가 editor 를 끼우는 통로). |

관련: [`AnyFilterKind`](api-engine.md#anyfilterkind) · [`FilterKindPatch`](api-engine.md#filterkindpatch)

### `FilterKindValue`

타입 · `packages/core/src/filters/filterKind.ts` · 안내: [확장 계약 설계 › 열에 연결하기](extension-design.md#열에-연결하기)

kind 타입에서 필터 값 타입을 꺼낸다 — `FilterKindValue<typeof moneyKind>`.

```ts
type FilterKindValue<K> = K extends FilterKind<any, infer V, any, any> ? V : never;
```

관련: [`FilterKind`](api-engine.md#filterkind)

### `FilterLayout`

타입 · `packages/core/src/columnFilters/filter.ts`

필터 배치. `"compact"` 는 요약 한 줄(현재 조건 문구)만 자리에 두고 편집기는 팝오버로 연다 —
조건 여러 줄을 갖는 필터가 그리드 한 줄을 밀어내지 않게. `"inline"` 은 편집기를 그 자리에 펼친다.
미지정이면 렌더러 기본(내장 필터는 inline).

```ts
type FilterLayout = "inline" | "compact";
```

### `FilterOperatorDef`

타입 · `packages/core/src/filters/filterKind.ts` · 안내: [확장 계약 설계 › 연산자에 적는 항목](extension-design.md#연산자에-적는-항목)

필터 kind 의 연산자 하나의 정의 — 클라이언트 판정(`client`), 요청 값 직렬화, 사람이 읽는 문구를 정한다.
`client` 는 서버 QueryBuilder 와 같은 뜻이어야 한다.

```ts
interface FilterOperatorDef<TValue, TRow = unknown>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `client` | `(cell: unknown, value: TValue, ctx: FilterClientContext<TRow>) => boolean` | 해당 없음 (필수) | 클라이언트 모드 판정. 서버 QueryBuilder 와 같은 의미여야 한다 |
| `serialize?` | `(value: TValue) => unknown` | 미기재 | 요청(`columnFilters[].value`)에 실을 값. 미지정 시 그대로 |
| `describe` | `(value: TValue, ctx: FilterDescribeContext) => string` | 해당 없음 (필수) | 사람이 읽는 문구 — 필터 상태 모달·칩·AI 컨텍스트. 값이 비어 있거나(`isEmpty`) 값 없는 연산자면 `describeFilter` 가 먼저 처리하므로 여기는 **값이 있을 때만** 불린다. |
| `valueless?` | `boolean` | 미기재 | 값 없는 연산자(empty/hasChild 류) — 값은 `true` 로 실리고 입력창을 그리지 않는다 |
| `wire?` | `FilterOperator` | 미기재 | 서버 연산자 이름이 다르면 매핑 (기본 = 키) |

관련: [`FilterClientContext`](api-engine.md#filterclientcontext) · [`FilterDescribeContext`](api-engine.md#filterdescribecontext) · [`FilterOperator`](api-kokotable.md#filteroperator)

### `FilterProps`

타입 · `packages/core/src/columns/props.ts`

`filter` — `FilterSpec` 에서 다른 칸이 맡는 것을 뺀 것. 숨김은 `visibility.filter`, 선택지는 `options` 가 맡는다.
`allOption` 은 선택지 앞의 '전체' 항목(기본 켜짐), `dateMode` 는 날짜 열만.

```ts
type FilterProps<D extends ColumnDataKind = ColumnDataKind> =
  Omit<FilterSpec<any>, "kind" | "hidden" | "detail"> & {
    kind?: AnyFilterKind;
    allOption?: boolean;
  } & DateModeProp<D>;
```

관련: [`ColumnDataKind`](api-engine.md#columndatakind) · [`FilterSpec`](api-engine.md#filterspec) · [`AnyFilterKind`](api-engine.md#anyfilterkind)

### `FilterRender`

타입 · `packages/core/src/columnFilters/filter.ts`

필터 입력 렌더러 — 필드(`FilterField`: 값 · 연산자 · 바꾸는 함수)를 받아 입력 UI 를 그린다. `filter.render` 에 준다

```ts
type FilterRender<V = unknown> = (field: FilterField<V>) => ReactNode;
```

관련: [`FilterField`](api-engine.md#filterfield)

### `FilterSource`

타입 · `packages/core/src/types/sources.ts`

필터 구역

```ts
interface FilterSource
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `getFilterFields` | `() => FilterField[]` | 해당 없음 (필수) | 입력에 표시할 필터 필드 목록을 반환한다. |

관련: [`FilterField`](api-engine.md#filterfield)

### `FilterSpec`

타입 · `packages/core/src/columnFilters/filter.ts`

컬럼 정의에 붙는 필터 선언.

비교 규칙·연산자 후보·입력 렌더러·표시 여부를 함께 지정한다.

```ts
interface FilterSpec<V = unknown>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `kind?` | `FilterKindRef` | 미기재 | 필터 kind — 정의 객체(`defineFilterKind`) 또는 등록된 문자열 id. 있으면 연산자 후보·판정·직렬화·문구·codec 을 kind 가 결정하고, 없으면 `variant` 경로다. 이 타입은 **읽기용(느슨한)** 모양이다. 컬럼 정의(`TableColumnDef.filter`)는 `FilterSpecInput` 으로 kind 별로 좁혀진다. |
| `variant?` | `FilterVariant` | 미기재 | 표시할 모양. |
| `operators?` | `readonly FilterOperator[]` | 미기재 | 미지정 시 `OPERATORS_BY_VARIANT[variant]` |
| `defaultOperator?` | `FilterOperator` | 미기재 | 미지정 시 `operators[0]` |
| `render?` | `FilterRender<V>` | 미기재 | 커스텀 입력. 지정하면 variant 기본 렌더러 대신 이것이 쓰인다 |
| `hidden?` | `boolean` | 미기재 | 필터 UI 에서 완전히 제외 — 열의 `filter: false`. `hidden: "always"` 인 열은 false 로 남아 필터만 보인다 |
| `detail?` | `boolean` | 미기재 | **사용 비권장.** 입력해도 무시됨. 배치는 `layout` 을 쓴다. |
| `layout?` | `FilterLayout` | 미기재 | 배치 — `"compact"`(요약 한 줄 + 팝오버 편집) / `"inline"`. 미지정이면 렌더러 기본 |
| `allowEmpty?` | `boolean` | 미기재 | 선택·다중선택 입력에 **"(비어 있음)" 선택지**를 둘지 (기본 false — `true` 일 때만 나온다). NOT NULL 컬럼에는 뜻이 없는 선택지라 켜지 않는다. 컬럼이 nullable 인지는 코어가 알 수 없으므로 자동 판정하지 않는다. 센티널(`EMPTY_FILTER_VALUE`) 의 의미는 그대로다 — 이 값이 정하는 것은 **선택지 노출**뿐이라, URL·프리셋으로 복원된 EMPTY 값은 계속 동작한다. |
| `applyOnChange?` | `boolean` | 미기재 | 값 변경 즉시 조회 — 검색 버튼을 기다리지 않는다 |
| `debounceMs?` | `number` | 미기재 | `applyOnChange` 의 지연(ms). 마지막 입력 뒤 이 시간이 지나야 `apply()` 가 나간다. 컬럼 단위 값이 `TableSearchOptions.debounceMs` 보다 우선한다. 미지정·0 이면 즉시. |
| `defaultValue?` | `V` | 미기재 | 초기값 |

관련: [`FilterKindRef`](api-engine.md#filterkindref) · [`FilterVariant`](api-kokotable.md#filtervariant) · [`FilterOperator`](api-kokotable.md#filteroperator) · [`FilterRender`](api-engine.md#filterrender) · [`FilterLayout`](api-engine.md#filterlayout)

### `FilterSpecCommon`

타입 · `packages/core/src/filters/filterKind.ts`

kind 와 무관한 공통 항목

```ts
interface FilterSpecCommon<V = unknown>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `render?` | `FilterRender<V>` | 미기재 | 커스텀 입력. 지정하면 kind.editor·variant 기본 렌더러보다 우선한다 |
| `hidden?` | `boolean` | 미기재 | 필터 UI 에서 완전히 제외 |
| `detail?` | `boolean` | 미기재 | **사용 비권장.** 입력해도 무시됨. 배치는 `layout` 을 쓴다. |
| `layout?` | `FilterLayout` | 미기재 | 배치 — `"compact"`(요약 한 줄 + 팝오버 편집) / `"inline"`. 미지정이면 렌더러 기본 |
| `allowEmpty?` | `boolean` | 미기재 | 선택·다중선택 입력에 "(비어 있음)" 선택지를 둘지 (기본 false — nullable 컬럼에서 켠다) |
| `applyOnChange?` | `boolean` | 미기재 | 값 변경 즉시 조회 |
| `debounceMs?` | `number` | 미기재 | `applyOnChange` 의 지연(ms) |
| `variant?` | `FilterVariant` | 미기재 | 입력 UI 힌트. kind 가 있으면 **editor 선택에만** 쓰인다 (enum kind 의 select/multiSelect 구분 등). 없으면 지금의 variant 경로(연산자 후보·판정의 근거). |

관련: [`FilterRender`](api-engine.md#filterrender) · [`FilterLayout`](api-engine.md#filterlayout) · [`FilterVariant`](api-kokotable.md#filtervariant)

### `FilterSpecInput`

타입 · `packages/core/src/columnFilters/filter.ts`

컬럼 정의의 `filter` 자리 — **쓰기용(좁혀진)** 모양.

- kind 없음: 지금의 variant 경로(`FilterSpec<V>`, 연산자는 백엔드 목록 `FilterOperator`)
- 등록된 kind(내장·augmentation): `FilterSpecOf<K>` — 연산자·기본값이 kind 로 좁혀진다
- 등록되지 않은 kind 객체: 인라인이면 연산자·기본값 없이 kind 만 (`UnregisteredFilterSpec`),
  `filterSpec(kind, { … })` 를 거치면 제네릭 자리에서 검사된 뒤 들어간다 (`CheckedFilterSpec`)

필터 값 타입은 kind 가 정하고 셀 값 `V` 와 독립이다. `V` 는 variant 경로의 `render`/`defaultValue`
편의 타입으로만 남는다.

```ts
type FilterSpecInput<V = unknown> =
  | (FilterSpec<V> & { kind?: undefined })
  | RegisteredFilterSpec
  | UnregisteredFilterSpec
  | CheckedFilterSpec;
```

관련: [`FilterSpec`](api-engine.md#filterspec) · [`RegisteredFilterSpec`](api-engine.md#registeredfilterspec) · [`UnregisteredFilterSpec`](api-engine.md#unregisteredfilterspec) · [`CheckedFilterSpec`](api-engine.md#checkedfilterspec)

### `FilterSpecOf`

타입 · `packages/core/src/filters/filterKind.ts`

컬럼 정의의 filter 자리 — kind 객체를 넣으면 value/operator 가 좁혀진다

```ts
interface FilterSpecOf<K extends AnyFilterKind> extends FilterSpecCommon<FilterKindValue<K>>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `kind` | `K` | 해당 없음 (필수) | 이 필터의 비교·직렬화 의미를 정의하는 kind. |
| `operators?` | `readonly FilterKindOperator<K>[]` | 미기재 | 이 열에서 제공할 연산자 목록. |
| `defaultOperator?` | `FilterKindOperator<K>` | 미기재 | 이 열의 초기 연산자. |
| `defaultValue?` | `FilterKindValue<K>` | 미기재 | 이 열 필터의 초기 값. |
| `render?` | `FilterRender<FilterKindValue<K>> \| undefined` | 미기재 | 커스텀 입력. 지정하면 kind.editor·variant 기본 렌더러보다 우선한다 |
| `hidden?` | `boolean \| undefined` | 미기재 | 필터 UI 에서 완전히 제외 |
| `detail?` | `boolean \| undefined` | 미기재 | **사용 비권장.** 입력해도 무시됨. 배치는 `layout` 을 쓴다. |
| `layout?` | `FilterLayout \| undefined` | 미기재 | 배치 — `"compact"`(요약 한 줄 + 팝오버 편집) / `"inline"`. 미지정이면 렌더러 기본 |
| `allowEmpty?` | `boolean \| undefined` | 미기재 | 선택·다중선택 입력에 "(비어 있음)" 선택지를 둘지 (기본 false — nullable 컬럼에서 켠다) |
| `applyOnChange?` | `boolean \| undefined` | 미기재 | 값 변경 즉시 조회 |
| `debounceMs?` | `number \| undefined` | 미기재 | `applyOnChange` 의 지연(ms) |
| `variant?` | `FilterVariant \| undefined` | 미기재 | 입력 UI 힌트. kind 가 있으면 **editor 선택에만** 쓰인다 (enum kind 의 select/multiSelect 구분 등). 없으면 지금의 variant 경로(연산자 후보·판정의 근거). |

관련: [`AnyFilterKind`](api-engine.md#anyfilterkind) · [`FilterSpecCommon`](api-engine.md#filterspeccommon) · [`FilterKindValue`](api-engine.md#filterkindvalue) · [`FilterKindOperator`](api-engine.md#filterkindoperator) · [`FilterRender`](api-engine.md#filterrender) · [`FilterLayout`](api-engine.md#filterlayout) · [`FilterVariant`](api-kokotable.md#filtervariant)

### `FilterSpecOfId`

타입 · `packages/core/src/filters/filterKind.ts`

등록된 문자열 id 로 좁히는 버전 (`FilterKindRegistry` 병합 후)

```ts
type FilterSpecOfId<Id extends keyof FilterKindRegistry> =
  FilterKindRegistry[Id] extends AnyFilterKind ? FilterSpecOf<FilterKindRegistry[Id]> : never;
```

관련: [`FilterKindRegistry`](api-kokotable.md#filterkindregistry) · [`AnyFilterKind`](api-engine.md#anyfilterkind) · [`FilterSpecOf`](api-engine.md#filterspecof)

### `FilterStage`

`kokotable`에서 내보내는 것과 같은 선언입니다. 설명은 [`FilterStage`](api-kokotable.md#filterstage) 절에 있습니다.

### `FilterValueError`

클래스 · `packages/core/src/columnFilters/applyColumnFilters.ts`

필터 값을 해석할 수 없다 — 서버가 400 으로 거절하는 요청을 클라이언트 모드도 같은 자리에서 거절한다.

`status` 가 400 이라 `TableErrorState` 이 서버 400 과 같은 "필터를 해석할 수 없습니다" 로 그린다.
`useTableData` 는 이것을 던지지 않고 `isError` · `error` 로 싣는다. `runClientQuery` 를 직접 부르면 던진다.
텍스트 논리식 문법 위반(`TextLogicError`), 참거짓 열의 알 수 없는 값이고, 문구는 서버 400 의 `detail` 과 같다.

```ts
class FilterValueError
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `status` | `400` | 해당 없음 (필수) | HTTP 상태와 같은 뜻 — 늘 400. |
| `column` | `string` | 해당 없음 (필수) | 값을 해석하지 못한 필터의 경로. |

### `FilterVisibility`

타입 · `packages/core/src/columns/ColumnBuilder.ts`

필터 구역에서의 표시 — `"visible"`(보임) 또는 `"hidden"`(필터 구역에서 뺌). `VisibilitySpec.filter` 의 값이다

```ts
type FilterVisibility = "visible" | "hidden";
```

### `FlatItem`

타입 · `packages/core/src/grouping/grouping.ts`

가상화용 평탄화 항목.

`parentIndex` 는 직전 조상 그룹의 평탄 인덱스다 — sticky 헤더가 조상을
역추적할 때 O(depth) 로 끝내기 위해 평탄화 시점에 기록한다.

```ts
type FlatItem<T> =
  | { type: "group"; node: GroupTreeNode<T>; depth: number; index: number; parentIndex?: number }
  | { type: "leaf"; row: T; depth: number; index: number; parentIndex?: number; leafIndex: number }
  // 서버 그룹핑의 "더 보기" 행 — 하위를 페이지 단위로 받아 온다
  | {
      type: "loadMore"; path: GroupPath; depth: number; index: number;
      parentIndex?: number; loaded: number; total?: number; isPending?: boolean;
    }
  // 펼쳤는데 하위를 아직 받아 오는 중 — 렌더러가 스켈레톤 행을 그린다
  | { type: "pending"; path: GroupPath; depth: number; index: number; parentIndex?: number; count: number }
  // 서버 그룹핑에서 하위를 받지 못함 — 렌더러가 오류 문구와 '다시 시도'(`TableBundleGrouping.retry`)를 그린다
  | { type: "failed"; path: GroupPath; depth: number; index: number; parentIndex?: number };
```

관련: [`GroupTreeNode`](api-engine.md#grouptreenode) · [`GroupPath`](api-engine.md#grouppath)

### `FlattenOptions`

타입 · `packages/core/src/grouping/groupRows.ts`

`flattenGroups` 의 인자 — 펼친 그룹 경로 키와 말단 행까지 그릴지(`includeLeaves`, 기본 true)를 정한다.

```ts
interface FlattenOptions
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `expanded` | `Set<string>` | 해당 없음 (필수) | 펼쳐진 경로 키 집합 |
| `includeLeaves?` | `boolean` | 미기재 | 말단 행까지 그릴지 — 그룹 헤더만 필요한 화면은 false |
| `limitOf?` | `(key: string) => number \| undefined` | 미기재 | 클라이언트 그룹핑의 "더 보기" — 경로 키별로 보일 하위 수를 돌려준다. 그보다 많으면 잘라 내고 "더 보기" 행을 둔다. 서버 그룹핑은 받은 만큼만 들고 있으므로 쓰지 않는다 |

### `FooterPage`

타입 · `packages/core/src/grouping/footerTotal.ts`

바닥 줄(`footer`)이 받는 이 쪽의 모양 — 렌더러가 footer 문맥에 `page` 로 싣는다.
묶었으면 이 쪽의 맨 위 그룹 노드, 묶지 않았으면 `null`.

```ts
interface FooterPage<T = unknown>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `groups` | `Array<GroupTreeNode<T>> \| null` | 해당 없음 (필수) | 이 쪽의 맨 위 그룹 노드 — 묶지 않았으면 `null`. |

관련: [`GroupTreeNode`](api-engine.md#grouptreenode)

### `FooterTotalContext`

타입 · `packages/core/src/grouping/footerTotal.ts`

`footerTotal` · `pageTotal` 이 읽는 footer 문맥 — TanStack footer 문맥에 렌더러가 `page` 를 더한 것.

```ts
interface FooterTotalContext<T = unknown>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `table` | `{ getRowModel(): { rows: Array<{ getValue(columnId: string): unknown }> }; getColumn?(columnId: string): { columnDef: ColumnMetaSource } \| undefined; }` | 해당 없음 (필수) | TanStack 표 — 묶지 않았을 때 지금 쪽의 행을 읽고, 합계를 낼 열의 표기를 찾는다. |
| `page?` | `FooterPage<T>` | 미기재 | 렌더러가 실은 이 쪽의 모양. 없으면 묶지 않은 것으로 본다. |

관련: [`ColumnMetaSource`](api-engine.md#columnmetasource) · [`FooterPage`](api-engine.md#footerpage)

### `FooterTotalFn`

타입 · `packages/core/src/grouping/footerTotal.ts`

`footerTotal` 이 합치는 집계 — 그룹 노드의 값끼리 다시 합칠 수 있는 것만.

```ts
type FooterTotalFn = "sum" | "count" | "min" | "max" | "avg";
```

### `GroupExpansionRequest`

타입 · `packages/core/src/grouping/contract.ts`

백엔드 `GroupExpansion` 과 1:1

```ts
interface GroupExpansionRequest
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `path` | `GroupPathItem[]` | 해당 없음 (필수) | 펼칠 그룹까지의 열·값 경로. |
| `offset` | `number` | 해당 없음 (필수) | 이미 받은 행 다음의 시작 위치. |
| `limit` | `number` | 해당 없음 (필수) | 추가로 받을 행 수. |

관련: [`GroupPathItem`](api-engine.md#grouppathitem)

### `GroupNode`

타입 · `packages/core/src/grouping/contract.ts` · 안내: [Node 백엔드 API › 타입](guides/backend-node-api.md#타입)

백엔드 `GroupNode` 와 1:1 — 한 레벨의 그룹 하나

```ts
interface GroupNode
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `group_key` | `string` | 해당 없음 (필수) | 이 노드를 만든 그룹 컬럼 (요청 `grouping` 의 키) |
| `group_value` | `unknown` | 해당 없음 (필수) | 서버가 반환한 그룹 기준 값. |
| `count` | `number` | 해당 없음 (필수) | 하위 말단 행 수 |
| `aggregates?` | `Record<string, Record<string, unknown>>` | 미기재 | `{ 컬럼: { 함수: 값 } }` — 서버는 항상 싣는다(기본 `{}`) |

### `GroupOptions`

타입 · `packages/core/src/grouping/groupRows.ts`

`groupRows` 의 인자 — 그룹 컬럼 순서 · 컬럼 정의 · 집계 명세 · 라벨 해석기 · 정렬 · 점유율 분모를 담는다.

```ts
interface GroupOptions<T extends RowData>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `grouping` | `string[]` | 해당 없음 (필수) | 상위 → 하위 순서의 그룹 컬럼 |
| `columns?` | `TableColumnDefs<T>` | 미기재 | 표의 열 정의 목록. |
| `aggregation?` | `AggregationSpec` | 미기재 | 열 ID별 집계 함수 명세. |
| `labelOf?` | `LabelResolver` | 미기재 | 그룹 값 → 라벨. 미지정 시 컬럼의 `selectOptions` 에서 찾는다 |
| `aggregations?` | `Registry<AggregationDef>` | 미기재 | 집계 레지스트리 — 미지정 시 전역 `aggregations` (Provider 로 등록한 것은 여기로 넘긴다) |
| `sorting?` | `SortEntry[]` | 미기재 | 요청의 정렬 — 그룹 열이 여기서 내림차순이면 그 레벨의 그룹도 내림차순이다 |
| `totalCount?` | `number` | 미기재 | 점유율 같은 집계의 분모 — 미지정 시 `rows.length`. 쪽으로 자른 행을 묶을 때 거른 전체 건수를 넘긴다 |
| `transforms?` | `GroupingTransforms` | 미기재 | 열 id → 묶는 단위. 그 열은 변환한 값으로 묶인다(요청 `groupingTransforms` 와 같다) |

관련: [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) · [`AggregationSpec`](api-engine.md#aggregationspec) · [`LabelResolver`](api-engine.md#labelresolver) · [`Registry`](api-engine.md#registry) · [`AggregationDef`](api-kokotable.md#aggregationdef) · [`SortEntry`](api-engine.md#sortentry) · [`GroupingTransforms`](api-engine.md#groupingtransforms)

### `GroupPath`

타입 · `packages/core/src/grouping/grouping.ts`

그룹 경로 — `[{ key: "department", value: "영업부" }, ...]`

```ts
type GroupPath = Array<{ key: string; value: unknown }>;
```

### `GroupPathItem`

타입 · `packages/core/src/grouping/contract.ts` · 안내: [Python 백엔드 API › 요청](guides/backend-python-api.md#요청)

백엔드 `GroupPathItem` — 그룹 경로의 한 단계

```ts
interface GroupPathItem
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `key` | `string` | 해당 없음 (필수) | 그룹 컬럼명 (요청 `grouping` 의 키, dot-notation 가능) |
| `value` | `unknown` | 해당 없음 (필수) | 경로의 이 단계에서 일치시킬 그룹 값. |

### `GroupTreeNode`

타입 · `packages/core/src/grouping/grouping.ts` · 안내: [그룹핑 › 코드로 펼치기](guides/grouping.md#코드로-펼치기)

그룹 트리 노드 — **클라이언트 트리**다.
서버 응답의 `GroupNode`(`grouping/contract.ts`)는 평평한 한 레벨 요약이라 다른 타입이다.

```ts
interface GroupTreeNode<T>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `groupKey` | `string` | 해당 없음 (필수) | 이 노드를 만든 컬럼 |
| `groupValue` | `unknown` | 해당 없음 (필수) | 이 그룹을 구분하는 원본 값. |
| `label?` | `string` | 미기재 | 표시용 라벨 (선택지가 있는 컬럼) |
| `transform?` | `GroupingTransform` | 미기재 | 이 단계의 묶는 단위 — 화면이 구간 이름("2026년 11월")을 고른 언어로 바꿀 때 읽는다 |
| `count` | `number` | 해당 없음 (필수) | 하위 말단 행 총 개수 |
| `aggregates?` | `AggregateResult` | 미기재 | 이 그룹의 열별 집계 결과. |
| `children?` | `Array<GroupTreeNode<T>>` | 미기재 | 하위 그룹 (마지막 레벨이면 없음) |
| `rows?` | `T[]` | 미기재 | 마지막 레벨의 말단 행 |
| `path` | `GroupPath` | 해당 없음 (필수) | 루트부터 이 노드까지의 경로 |
| `depth` | `number` | 해당 없음 (필수) | 0부터 시작하는 그룹 깊이. |
| `hasMore?` | `boolean` | 미기재 | 하위를 더 받을 수 있는가. 클라이언트 그룹핑에서는 항상 undefined |
| `loadedCount?` | `number` | 미기재 | 지금까지 받은 하위 개수 |
| `totalCount?` | `number` | 미기재 | 하위 전체 개수 (서버 meta.total_count) |
| `isPending?` | `boolean` | 미기재 | 이 경로의 하위를 받는 중인가 — 행 단위 로딩 표시 |
| `isFailed?` | `boolean` | 미기재 | 이 경로의 하위를 받다가 실패했는가 — 펼쳤으면 그룹 아래에 오류 줄과 다시 시도가 나온다 |

관련: [`GroupingTransform`](api-engine.md#groupingtransform) · [`AggregateResult`](api-engine.md#aggregateresult) · [`GroupPath`](api-engine.md#grouppath)

### `GroupingResult`

타입 · `packages/core/src/grouping/useGrouping.ts`

`useGrouping` 이 돌려주는 클라이언트 그룹핑 결과다 — 그룹 트리, 화면 순서로 편 항목, 펼침 상태를 담는다.

```ts
interface GroupingResult<T extends RowData>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `tree` | `Array<GroupTreeNode<T>>` | 해당 없음 (필수) | 그룹 트리 — 그룹핑이 꺼져 있으면 빈 배열 |
| `items` | `Array<FlatItem<T>>` | 해당 없음 (필수) | 화면 순서대로 평탄화된 항목 |
| `expand` | `ExpandState` | 해당 없음 (필수) | 그룹 펼침 상태와 단계별 펼침 API. |
| `enabled` | `boolean` | 해당 없음 (필수) | 기능을 사용할지 여부. |
| `loadMore` | `(path: GroupPath) => void` | 해당 없음 (필수) | "더 보기" — 그 그룹에 `batchSize` 만큼 더 보인다 |

관련: [`GroupTreeNode`](api-engine.md#grouptreenode) · [`FlatItem`](api-engine.md#flatitem) · [`ExpandState`](api-engine.md#expandstate) · [`GroupPath`](api-engine.md#grouppath)

### `GroupingTransform`

타입 · `packages/core/src/grouping/transforms.ts` · 안내: [Rust 백엔드 API › 요청과 응답 타입](guides/backend-rust-api.md#요청과-응답-타입)

그룹 값을 묶는 단위 — 날짜는 일 · 월 · 분기 · 연, 금액은 만 · 10만 · 100만 · 1천만 · 1억 구간이나 직접 정한 구간(`range:5000`).
날짜 단위 이름에 `year_` 가 붙는 것은 해를 담은 달력 구간(2026년 11월)이라서다. 피벗 축 변환의 `month` · `quarter` 는
해를 넘어 같은 달을 합치는 다른 값(11월)이라 이름을 나눠 둔다.

```ts
type GroupingTransform =
  | "second" | "minute" | "hour" | "date" | "year_month" | "year_quarter" | "year"
  | "range_10k" | "range_100k" | "range_1m" | "range_10m" | "range_100m"
  | `range:${number}`;
```

### `GroupingTransforms`

타입 · `packages/core/src/grouping/transforms.ts`

열 id → 묶는 단위

```ts
type GroupingTransforms = Record<string, GroupingTransform>;
```

관련: [`GroupingTransform`](api-engine.md#groupingtransform)

### `GroupsResult`

타입 · `packages/core/src/grouping/contract.ts` · 안내: [Python 백엔드 API › 응답](guides/backend-python-api.md#응답)

백엔드 `servers/python/src/kokotable_server/serialize.py` 의 `GroupsResult` 와 1:1.

```ts
interface GroupsResult
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `nodes?` | `GroupNode[] \| null` | 미기재 | 요청한 경로의 다음 레벨 그룹 노드 (한 레벨, 페이지 단위) |

관련: [`GroupNode`](api-engine.md#groupnode)

### `HavingOperator`

타입 · `packages/core/src/pivot/runClientPivot.ts` · 안내: [Rust 백엔드 API › 피벗 타입](guides/backend-rust-api.md#피벗-타입)

HAVING 조건의 비교 연산자 — 같음 · 다름 · 초과 · 이상 · 미만 · 이하.

```ts
type HavingOperator = "eq" | "ne" | "gt" | "gte" | "lt" | "lte";
```

### `HeaderDefRef`

타입 · `packages/core/src/columns/headerMeta.ts`

헤더 정의 참조 — 렌더러 헤더 정의의 id 또는 정의 객체. 코어는 `id` 만 안다
(mui 의 `defineHeader` 결과가 그대로 들어온다).

```ts
type HeaderDefRef = string | { id: string };
```

### `HeaderMeta`

타입 · `packages/core/src/columns/headerMeta.ts`

열 meta 의 헤더 슬라이스 — 칸·머리글 정렬, 머리글 툴팁, 헤더 정의를 담는다. 읽기는 `headerMetaOf`.

```ts
interface HeaderMeta
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `align?` | `CellAlign` | 미기재 | 셀 내용 정렬 — 렌더러가 읽는다. 미지정 시 표 기본(`cellAlign`) |
| `headerAlign?` | `CellAlign` | 미기재 | 헤더 정렬 — 미지정 시 `align` 을 따른다 |
| `headerTooltip?` | `string` | 미기재 | 헤더에 마우스를 올리면 보이는 설명 |
| `header?` | `HeaderDefRef` | 미기재 | 헤더 정의 — Provider `headers[]` 또는 내장(`default` · `compact`) id, 혹은 정의 객체 |
| `headerText?` | `string` | 미기재 | 머리를 함수로 그리는 열의 이름 글자 — 열 메뉴 · 폭 손잡이의 접근명과 '헤더 복사' 가 쓴다 |
| `orderFixed?` | `boolean` | 미기재 | 자리를 옮기지 않는 열 — 끌기와 메뉴의 이동에서 빠지고, 다른 열도 이 열을 넘어가지 않는다 |

관련: [`CellAlign`](api-engine.md#cellalign) · [`HeaderDefRef`](api-engine.md#headerdefref)

### `HeaderProp`

타입 · `packages/core/src/columns/props.ts`

`header` — 글자, 또는 툴팁·헤더 정의까지. 글자가 아닌 머리글은 헤더 정의 `def` 로 그린다

```ts
type HeaderProp = string | { label: string; tooltip?: string; def?: HeaderDefRef };
```

관련: [`HeaderDefRef`](api-engine.md#headerdefref)

### `ISO_DATETIME`

값 · `packages/core/src/utils/dateText.ts`

`2026-06-30T15:00:00.000Z` / `2026-06-30T15:00:00+09:00` 같은 ISO 시각 문자열

```ts
const ISO_DATETIME: RegExp
```

### `KindFilterProps`

타입 · `packages/core/src/columns/props.ts`

kind 객체를 주는 `setFilter` — 연산자·기본값이 그 kind 로 좁혀진다

```ts
type KindFilterProps<K extends AnyFilterKind, D extends ColumnDataKind = ColumnDataKind> =
  Omit<FilterSpecOf<K>, "kind" | "hidden" | "detail"> & { kind: K; allOption?: boolean } & DateModeProp<D>;
```

관련: [`AnyFilterKind`](api-engine.md#anyfilterkind) · [`ColumnDataKind`](api-engine.md#columndatakind) · [`FilterSpecOf`](api-engine.md#filterspecof)

### `KokoAppContext`

컴포넌트 · 값 · `packages/core/src/options/appDefaults.ts`

`<KokoProvider>` 가 채운다. 없으면 null

```ts
const KokoAppContext: Context<KokoAppContextValue | null>
```

관련: [`KokoAppContextValue`](api-engine.md#kokoappcontextvalue)

### `KokoAppContextValue`

타입 · `packages/core/src/options/appDefaults.ts`

코어 컨텍스트에 실리는 값 — 기본값과 JSON 꼴 표 옵션의 주소가 쓰는 `fetch`

```ts
interface KokoAppContextValue
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `defaults?` | `KokoTableAppDefaults` | 미기재 | 모든 표의 기본값. |
| `fetch?` | `typeof fetch` | 미기재 | JSON 꼴 표 옵션의 주소를 부를 때 쓸 `fetch`. |
| `bucketLabel?` | `BucketLabel` | 미기재 | 피벗의 구간 · 빈 값 · 전체를 부르는 이름 — `labels` 를 준 Provider 가 채운다 |

관련: [`KokoTableAppDefaults`](api-engine.md#kokotableappdefaults) · [`BucketLabel`](api-engine.md#bucketlabel)

### `KokoTableAppDefaults`

타입 · `packages/core/src/options/appDefaults.ts`

`<KokoProvider defaults>` 의 표 쪽 값 — 모양 값(밀도 · 머리글 배치 …)은 화면 키트가 따로 읽는다

```ts
interface KokoTableAppDefaults
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `features?` | `Partial<Record<TableFeature, boolean>>` | 미기재 | 앱 전체의 기능 설정 — 표의 `features` 가 위에 덮인다 |
| `columnDefaults?` | `{ group?: boolean }` | 미기재 | 개별 열에서 group을 생략했을 때의 묶기 허용 여부. 내장값은 false |
| `apply?` | `ApplyMode` | 미기재 | 필터를 입력 즉시 걸지(`"instant"`), '검색' 버튼으로 걸지. 내장 `"button"` |
| `pageSize?` | `number` | 미기재 | 쪽 크기. 내장 30 |
| `debounceMs?` | `number` | 미기재 | `apply: "instant"` 에서 입력을 모으는 시간(ms). 내장 300 |
| `groupBatchSize?` | `number` | 미기재 | 서버 묶기 '더 보기' 한 번에 받는 묶음 수. 없으면 지금 쪽 크기 |
| `rowId?` | `(row: any, index: number) => string` | 미기재 | 행 id — 표의 `rowId` 가 위에 덮인다 |
| `remember?` | `TableRememberOption` | 미기재 | 열 폭 · 순서 기억 — 표의 `remember` 가 위에 덮인다 |
| `columnResizeMode?` | `"onChange" \| "onEnd" \| "guide"` | 미기재 | 열 폭 조절 방식 — `"guide"` 는 끄는 동안 안내선만 움직인다 |
| `editActivate?` | `EditActivate` | 미기재 | 셀 편집을 여는 동작 |
| `dateCloseOnSelect?` | `boolean` | 미기재 | 날짜 범위 달력에서 고르면 닫을지 |
| `locale?` | `string` | 미기재 | 숫자 · 날짜 서식 로캘(BCP 47, 예 `"ko-KR"`) — 문구 언어(`KokoProvider locale`)와 다른 값 |

관련: [`TableFeature`](api-kokotable.md#tablefeature) · [`ApplyMode`](api-kokotable.md#applymode) · [`TableRememberOption`](api-kokotable.md#tablerememberoption) · [`EditActivate`](api-engine.md#editactivate)

### `LINEAR_OPERATORS`

값 · `packages/core/src/filters/operators.ts`

선형 연산자 목록 — 백엔드 검증 순서다(UI 후보 순서는 `OPERATORS_BY_VARIANT.linear`).

```ts
const LINEAR_OPERATORS: readonly ["linearExact", "linearContains", "linearExists"]
```

### `LIST_OPERATORS`

값 · `packages/core/src/filters/operators.ts`

백엔드가 받는 목록 연산자 목록 — 검증용이다. 값이 목록인 것만은 `LIST_VALUE_OPERATORS`.

```ts
const LIST_OPERATORS: readonly ["in", "notIn", "between", "inArray", "inArrayFilter", "notInArray"]
```

### `LIST_VALUE_OPERATORS`

값 · `packages/core/src/filters/operators.ts`

값이 **목록**인 리스트 연산자 — `between` 은 `[lo, hi]` 쌍이라 제외한다.
이 연산자의 값이 스칼라로 실리면 서버가 문자열을 글자 단위로 쪼개므로
(`ListFilter.apply` 의 `if "" in value`), 요청 조립 시 `[value]` 로 감싼다.

```ts
const LIST_VALUE_OPERATORS: readonly ["in", "notIn", "inArray", "inArrayFilter", "notInArray"]
```

### `LabelResolver`

타입 · `packages/core/src/columns/labels.ts`

컬럼 값 → 표시 라벨. 못 찾으면 undefined

```ts
type LabelResolver = (columnId: string, value: unknown) => string | undefined;
```

### `LinearEditorMeta`

타입 · `packages/core/src/columns/presets/linear.ts`

선형결합 편집기 재료 — **값이 아니다**. 요청에는 실리지 않는다.

`searchFn` 이 있으면 대상 칸이 검색 Autocomplete 가 된다(DB PK 를 화면에 노출하지 않는다).
없으면 `options` 고정 목록, 둘 다 없을 때만 마지막 수단으로 idx 숫자 입력이다.

```ts
interface LinearEditorMeta
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `label?` | `string` | 미기재 | 대상 칸 라벨 (기본 "대상") |
| `enableQuantity?` | `boolean` | 미기재 | 수량 비교 칸을 쓸지 (기본 true) |
| `searchFn?` | `(keyword: string) => Promise<LinearTargetOption[]>` | 미기재 | 키워드로 대상을 찾는다 — 입력할 때마다 불린다 |
| `options?` | `LinearTargetOption[]` | 미기재 | 고정 후보 목록 — `searchFn` 이 없을 때 |

관련: [`LinearTargetOption`](api-engine.md#lineartargetoption)

### `LinearFilterTerm`

타입 · `packages/core/src/filters/linear.ts`

선형결합 필터의 항 하나 — 대상 엔티티(`target_idx`)와 선택적 수량 조건을 담는다.

```ts
interface LinearFilterTerm
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `target_idx` | `number` | 해당 없음 (필수) | 대상 엔티티 idx (SKU, Item 등) |
| `target_name?` | `string` | 미기재 | 대상 항목의 표시 이름. |
| `target_code?` | `string` | 미기재 | 대상 항목의 코드. |
| `quantity?` | `number` | 미기재 | 수량 조건. 없으면 수량 무관 |
| `quantity_op?` | `LinearQuantityOp` | 미기재 | 기본값 `"gte"` |

관련: [`LinearQuantityOp`](api-engine.md#linearquantityop)

### `LinearFilterValue`

타입 · `packages/core/src/filters/linear.ts`

선형결합 필터 값 — 1:N 관계(`relation`)에 "무엇을 몇 개" 조건(`terms`)을 거는 wire 모양이다.

```ts
interface LinearFilterValue
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `relation` | `string` | 해당 없음 (필수) | 관계 경로 (`"composition.items"`) |
| `mode` | `"exact" \| "contains" \| "exists"` | 해당 없음 (필수) | 전체 일치·부분 포함·존재 여부 중 비교 방식. |
| `terms` | `LinearFilterTerm[]` | 해당 없음 (필수) | 대상 ID와 수량 조건을 묶은 비교 항목. |
| `match_all` | `boolean` | 해당 없음 (필수) | true = 모든 term 충족(AND), false = 하나라도(OR) |
| `target_fk?` | `string` | 미기재 | 대상 FK 컬럼명. 기본 `"idx"` |
| `quantity_field?` | `string` | 미기재 | 수량 필드명. 기본 `"quantity"` |

관련: [`LinearFilterTerm`](api-engine.md#linearfilterterm)

### `LinearMeta`

타입 · `packages/core/src/columns/presets/linear.ts`

열 meta 의 선형결합 슬라이스 — 값에 실리는 기본 설정(`linearConfig`)과 화면 전용 편집기 재료(`linearEditor`)를 담는다.

```ts
interface LinearMeta
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `linearConfig?` | `Partial<LinearFilterValue>` | 미기재 | 선형결합 필터 기본 설정 — 값에 실려 wire 로 나간다 |
| `linearEditor?` | `LinearEditorMeta` | 미기재 | 편집기 재료 — 화면에서만 쓴다 |

관련: [`LinearFilterValue`](api-engine.md#linearfiltervalue) · [`LinearEditorMeta`](api-engine.md#lineareditormeta)

### `LinearOperator`

타입 · `packages/core/src/filters/operators.ts`

선형(수량 조건) 필터 연산자 — `linearExact` · `linearContains` · `linearExists`.

```ts
type LinearOperator = "linearExact" | "linearContains" | "linearExists";
```

### `LinearOperatorName`

타입 · `packages/core/src/filters/linear.ts`

선형결합 필터 연산자 — 정확히(`linearExact`) · 수량 조건 포함(`linearContains`) · 존재만(`linearExists`).

```ts
type LinearOperatorName = "linearExact" | "linearContains" | "linearExists";
```

### `LinearProps`

타입 · `packages/core/src/columns/props.ts`

선형 — 수량 조건 필터

```ts
interface LinearProps<T extends RowData, K extends string = string> extends ColumnProps<T, K, ValueOfKey<T, K>, "linear">
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `config` | `Partial<LinearFilterValue>` | 해당 없음 (필수) | 선형 필터의 테이블·대상·측정값 연결 설정. |
| `editor?` | `LinearEditorMeta` | 미기재 | 편집기 재료 — 대상 검색·후보·수량 사용 여부. 값에는 실리지 않는다 |
| `filter?` | `FilterProps<"linear"> & { operators?: readonly LinearOperatorName[] }` | 미기재 | 필터 — 입력 종류 · 연산자 · 거는 때 |
| `key` | `K` | 해당 없음 (필수) | 행의 키 · 점 경로(3단까지) — 셀 값을 읽는 곳이자 열 id |
| `header` | `HeaderProp` | 해당 없음 (필수) | 머리글 — 글자, 또는 툴팁 · 헤더 정의까지 적은 객체 |
| `visibility?` | `VisibilitySpec \| undefined` | 미기재 | 표와 필터 구역에서의 표시 |
| `sort?` | `boolean \| SortSpec \| undefined` | 미기재 | 정렬 — 켜고 끄기, 첫 클릭 방향, 서버에 대신 보낼 필드 |
| `group?` | `GroupProp \| undefined` | 미기재 | 이 열로 묶을 수 있는가(기본 꺼짐). 객체면 묶는 단위까지 정한다 |
| `agg?` | `AggProp \| undefined` | 미기재 | 묶은 그룹 줄의 집계 |
| `options?` | `Options<OptionValue<ValueOfKey<T, K>>> \| undefined` | 미기재 | 선택지 — 필터 입력을 고르기로, 칸에 라벨을, 편집을 고르기로 |
| `custom?` | `ColumnCustom \| undefined` | 미기재 | 앱의 칸 — 라이브러리는 읽지 않는다. 타입은 앱이 `ColumnCustom` 에 한 번 선언한다 |
| `cell?` | `CellProp<T, ValueOfKey<T, K>, "linear"> \| undefined` | 미기재 | 셀 — 렌더러 함수, 또는 표기 · 칩 · 링크 · 툴팁 등을 적은 객체 |
| `edit?` | `EditProp<T> \| undefined` | 미기재 | 셀 편집 — 켜고 끄기, 또는 편집 정의 객체 |
| `align?` | `AlignProp \| undefined` | 미기재 | 칸 정렬 — 글자, 또는 `{ cell, header }` |
| `size?` | `number \| undefined` | 미기재 | 열 폭(px) — TanStack `size`. 열 가상화 · `colgroup` 은 선언한 폭을 그대로 쓴다 |
| `minSize?` | `number \| undefined` | 미기재 | 사용자가 줄일 수 있는 가장 좁은 폭(px) — TanStack `minSize` |
| `maxSize?` | `number \| undefined` | 미기재 | 사용자가 늘릴 수 있는 가장 넓은 폭(px) — TanStack `maxSize` |

관련: [`ColumnProps`](api-engine.md#columnprops) · [`ValueOfKey`](api-engine.md#valueofkey) · [`LinearFilterValue`](api-engine.md#linearfiltervalue) · [`LinearEditorMeta`](api-engine.md#lineareditormeta) · [`FilterProps`](api-engine.md#filterprops) · [`LinearOperatorName`](api-engine.md#linearoperatorname) · [`HeaderProp`](api-engine.md#headerprop) · [`VisibilitySpec`](api-engine.md#visibilityspec) · [`SortSpec`](api-kokotable.md#sortspec) · [`AggProp`](api-engine.md#aggprop) · [`Options`](api-engine.md#options) · [`OptionValue`](api-engine.md#optionvalue)

### `LinearQuantityOp`

타입 · `packages/core/src/filters/linear.ts`

수량 비교 연산자 — 백엔드 `LINEAR_QUANTITY_OPERATORS` 와 같다

```ts
type LinearQuantityOp = "eq" | "gte" | "lte" | "gt" | "lt";
```

### `LinearTargetOption`

타입 · `packages/core/src/columns/presets/linear.ts`

선형결합 대상 후보 한 건 — 화면에는 `[코드] 이름`, 값에는 `idx` 가 실린다

```ts
interface LinearTargetOption
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `idx` | `number` | 해당 없음 (필수) | 대상 항목의 숫자 ID. |
| `name` | `string` | 해당 없음 (필수) | 대상 항목의 표시 이름. |
| `code?` | `string` | 미기재 | 대상 항목의 코드. |

### `LinkMeta`

타입 · `packages/core/src/columns/presets/link.ts`

열 meta 의 링크 슬라이스 — 링크 선언(`link`)을 담는다. 읽기는 `linkOf`.

```ts
interface LinkMeta
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `link?` | `LinkSpec` | 미기재 | 링크 컬럼 — `to` 는 "/" 로 시작하는 절대 경로를 반환해야 한다 |

관련: [`LinkSpec`](api-engine.md#linkspec)

### `LinkSpec`

타입 · `packages/core/src/columns/presets/link.ts`

링크 칸의 선언 — 행에서 앱 안 경로를 만드는 `to` 와 외부 URL 허용 여부 `external`. `setCell({ link })` 로 쓴다

```ts
interface LinkSpec
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `to` | `(props: unknown) => string` | 해당 없음 (필수) | 링크 대상 — "/" 로 시작하는 앱 안 절대 경로(또는 `?…`·`#…`)를 반환해야 한다. 렌더러는 `safeLinkHref` 로 검사해 통과하지 못하면 링크 없이 글자만 그린다 (`javascript:`·`//host` 등). |
| `external?` | `boolean` | 미기재 | `http:`/`https:` 절대 URL 도 허용한다 (기본 false). 행 값으로 외부 주소를 만들 때만 켠다 |

### `ListOperator`

타입 · `packages/core/src/filters/operators.ts`

목록 필터 연산자 — 선택지 고르기(`inArray` · `notInArray`)와 `in` · `notIn` · `between` 등.

```ts
type ListOperator =
  | "in" | "notIn" | "between"
  | "inArray" | "inArrayFilter" | "notInArray";
```

### `LocalStoragePresetStoreOptions`

타입 · `packages/core/src/addons/presetStore.ts`

`createLocalStoragePresetStore` 의 옵션이다 — 저장 키 접두어와 쓸 저장소(기본 `localStorage`)를 정한다.

```ts
interface LocalStoragePresetStoreOptions
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `namespace?` | `string` | 미기재 | 저장 키 접두어. 기본 `"koko-table:presets"` — 표마다 `${namespace}:${tableKey}` 에 저장 |
| `storage?` | `Pick<Storage, "getItem" \| "setItem" \| "removeItem">` | 미기재 | 기본 `globalThis.localStorage`. SSR 등에서 없으면 메모리로 동작한다 |

### `MAX_TEXT_LOGIC_TERMS`

값 · `packages/core/src/filters/text.ts`

항 수 상한 — 서버 파서와 같은 값. 초과하면 서버가 400 을 낸다

```ts
const MAX_TEXT_LOGIC_TERMS: 20
```

### `MatchContext`

타입 · `packages/core/src/filters/registry.ts`

필터 판정에 쓰는 바깥 문맥 — 지금은 상대 기간 기준 시각(`now`) 하나다.

```ts
interface MatchContext
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `now?` | `Date` | 미기재 | 상대 기간(`inPeriod`) 해석 기준 시각. 테스트에서 고정한다 |

### `MemoryPresetStoreOptions`

타입 · `packages/core/src/addons/presetStore.ts`

`createMemoryPresetStore` 의 옵션이다 — 처음 넣어 둘 프리셋과 호출마다 늦출 시간을 정한다.

```ts
interface MemoryPresetStoreOptions
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `seed?` | `TablePreset[]` | 미기재 | 초기 데이터 |
| `delayMs?` | `number` | 미기재 | 모든 호출을 이만큼 늦춘다 — 서버 왕복을 흉내 낼 때 (스토리·테스트) |

관련: [`TablePreset`](api-kokotable.md#tablepreset)

### `NUMBER_GROUPING_TRANSFORMS`

값 · `packages/core/src/grouping/transforms.ts`

숫자 열에 고를 수 있는 단위 — 작은 단위부터

```ts
const NUMBER_GROUPING_TRANSFORMS: readonly GroupingTransform[]
```

관련: [`GroupingTransform`](api-engine.md#groupingtransform)

### `NUMBER_OPERATORS`

값 · `packages/core/src/filters/operators.ts`

백엔드가 받는 숫자 연산자 목록 — 검증용이며 순서는 UI 노출 순서가 아니다.

```ts
const NUMBER_OPERATORS: readonly ["equals", "notEquals", "lessThan", "lessThanOrEqualTo", "greaterThan", "greaterThanOrEqualTo", "between", "betweenInclusive", "outsideRange", "isEmpty"]
```

### `NUMERIC_AGG_KEYS`

값 · `packages/core/src/grouping/aggregate.ts`

숫자 컬럼에 뜨는 집계 (내장 세트 기준 — 동적 조회는 `aggregationKeysFor("number", registry)`)

```ts
const NUMERIC_AGG_KEYS: AggFnKey[]
```

관련: [`AggFnKey`](api-engine.md#aggfnkey)

### `NumberBound`

타입 · `packages/core/src/filters/kinds/number.ts`

숫자 범위의 한쪽 끝 — `null` 이면 그쪽이 열린 범위다.

```ts
type NumberBound = number | null;
```

### `NumberFilterValue`

타입 · `packages/core/src/filters/kinds/number.ts`

단일 값 · 범위 `[lo, hi]`(빈 쪽 null) · `isEmpty` 방향 boolean.

```ts
type NumberFilterValue = number | [NumberBound, NumberBound] | boolean;
```

관련: [`NumberBound`](api-engine.md#numberbound)

### `NumberFormat`

타입 · `packages/core/src/columns/cellDecor.ts`

숫자 표기 — 숫자 열만

```ts
interface NumberFormat
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `decimals?` | `number` | 미기재 | 소수 자릿수 — 기본 포맷이 이 자릿수로 그린다 |
| `currency?` | `string` | 미기재 | 통화 코드(`KRW` 등) |
| `unit?` | `string` | 미기재 | 숫자 뒤에 붙는 단위 글자(`개`) — 칸과 내보내기가 같은 글자를 쓴다 |

### `NumberOperator`

타입 · `packages/core/src/filters/operators.ts`

숫자 필터 연산자 — 비교, 범위(`between` · `betweenInclusive` · `outsideRange`), 비어 있음(`isEmpty`).

```ts
type NumberOperator =
  | "equals" | "notEquals"
  | "lessThan" | "lessThanOrEqualTo" | "greaterThan" | "greaterThanOrEqualTo"
  | "between" | "betweenInclusive" | "outsideRange" | "isEmpty";
```

### `NumberProps`

타입 · `packages/core/src/columns/props.ts`

`number` 열의 props — 공통 칸(`ColumnProps`)을 숫자 열로 좁힌 것이다. `cell.format` 으로 숫자 표기를 정한다

```ts
type NumberProps<T extends RowData, K extends string = string> = ColumnProps<T, K, ValueOfKey<T, K>, "number">;
```

관련: [`ColumnProps`](api-engine.md#columnprops) · [`ValueOfKey`](api-engine.md#valueofkey)

### `OFFERED_OPERATORS`

값 · `packages/core/src/filters/operators.ts`

variant 별 **노출 연산자** — 컬럼을 만들 때 드롭다운에 실제로 띄우는 축약본.
`OPERATORS_BY_VARIANT` 는 그 variant 가 지원하는 전체 목록(첫 항목 = 기본값)이고,
이 목록은 입력 UI용 축약본이다. 없는 variant 는 전체 목록을 그대로 쓴다.

```ts
const OFFERED_OPERATORS: Partial<Record<FilterVariant, readonly FilterOperator[]>>
```

관련: [`FilterVariant`](api-kokotable.md#filtervariant) · [`FilterOperator`](api-kokotable.md#filteroperator)

### `OPERATORS_BY_VARIANT`

값 · `packages/core/src/filters/operators.ts`

variant → 연산자 후보. `FilterSpec.operators` 미지정 시의 기본값이다.

위의 `*_OPERATORS` 는 **백엔드 검증 목록**(`servers/python/src/kokotable_server/request.py` 와 같은 순서)이고,
이 표는 **UI 노출 순서**다. 둘을 같은 배열로 쓰면 안 된다 —
검증 목록의 첫 항목은 아무 의미가 없는데, 이 표는 **첫 항목이 기본 연산자**이기
때문이다. 텍스트의 기본 연산자는 공백을 무시하는 `fuzzy` 다.

```ts
const OPERATORS_BY_VARIANT: Record<FilterVariant, readonly FilterOperator[]>
```

관련: [`FilterVariant`](api-kokotable.md#filtervariant) · [`FilterOperator`](api-kokotable.md#filteroperator)

### `OP_SYMBOLS`

값 · `packages/core/src/filters/text.ts`

텍스트 논리식 — `배추 ∨ ¬김치` 처럼 글리프로 항을 잇는다.
백엔드 `TextLogicValue.parse` 와 문법이 같아야 한다 (어긋나면 서버가 400).

```ts
const OP_SYMBOLS: { readonly or: "∨"; readonly and: "∧"; readonly not: "¬"; }
```

### `OptionLabelKey`

타입 · `packages/core/src/types/column.ts`

코어가 열 정의에 써넣는 선택지 문구의 자리

```ts
type OptionLabelKey = "booleanTrue" | "booleanFalse" | "allOption";
```

### `OptionLabels`

타입 · `packages/core/src/columns/optionLabels.ts`

코어가 열 정의에 써넣는 선택지 문구 — 렌더러 문구 꾸러미(`KokoProvider labels`)가 덮어쓴다

```ts
type OptionLabels = Record<OptionLabelKey, string>;
```

관련: [`OptionLabelKey`](api-engine.md#optionlabelkey)

### `OptionList`

타입 · `packages/core/src/columns/props.ts`

고정 선택지 목록 — `OptionItem` 의 읽기 전용 배열. `options` 칸에 그대로 준다

```ts
type OptionList<V = unknown> = ReadonlyArray<OptionItem<V>>;
```

관련: [`OptionItem`](api-kokotable.md#optionitem)

### `OptionValue`

타입 · `packages/core/src/columns/props.ts`

열 값 타입 → 선택지 값 타입. 행에 없는 키라 값 타입을 모르면(`unknown`) 아무 값이나, 아니면 null 을 뺀 값 타입.
값이 배열인 열은 그 원소 타입이다(칸은 원소마다 라벨을 찾아 쉼표로 잇는다).
빈 값은 선택지가 아니라 필터의 `allowEmpty` 가 맡는다.

```ts
type OptionValue<V> = unknown extends V
  ? unknown
  : NonNullable<V> extends ReadonlyArray<infer E> ? NonNullable<E> : NonNullable<V>;
```

### `Options`

타입 · `packages/core/src/columns/props.ts` · 안내: [Java 백엔드 API › Options](guides/backend-java-api.md#options)

열의 `options` 칸 — 고정 목록, `load(fn)`, `cascade(...)`

```ts
type Options<V = unknown> = OptionList<V> | LoadedOptions<OptionItem<V>> | CascadeOptions<V, any>;
```

관련: [`OptionList`](api-engine.md#optionlist) · [`LoadedOptions`](api-kokotable.md#loadedoptions) · [`OptionItem`](api-kokotable.md#optionitem) · [`CascadeOptions`](api-engine.md#cascadeoptions)

### `OptionsMeta`

타입 · `packages/core/src/columns/options.ts`

`ColumnMeta` 슬라이스

```ts
interface OptionsMeta
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `optionsLoad?` | `LoadedOptions<OptionItem<unknown>>` | 미기재 | `load(fn)` 으로 준 선택지 — 표가 처음 그려질 때 부른다 |
| `optionsAll?` | `boolean` | 미기재 | 불러온 목록 앞에 '전체' 항목을 붙일지 (`filter.allOption`, 기본 true) |

관련: [`LoadedOptions`](api-kokotable.md#loadedoptions) · [`OptionItem`](api-kokotable.md#optionitem)

### `PERIODS`

값 · `packages/core/src/filters/date.ts`

상대 기간 토큰(`today`·`thisMonth`·`last30days` …) → 기준 시각에서 반열림 구간 `[start, end)` 을 내는 함수 — 백엔드 servers/python/src/kokotable_server/query/filters/date.py 와 같은 표다.

```ts
const PERIODS: Record<string, (now: Date) => [Date, Date]>
```

### `PERIOD_TOKENS`

값 · `packages/core/src/filters/date.ts`

`inPeriod` 연산자가 받는 상대 기간 토큰 목록 — `PERIODS` 의 키다.

```ts
const PERIOD_TOKENS: string[]
```

### `PIVOT_SEPARATOR`

값 · `packages/core/src/pivot/runClientPivot.ts`

피벗 축 노드 키에서 상위 값과 하위 값을 잇는 구분자(`|`) — 열 leaf 키가 `값1|값2` 꼴이 된다.

```ts
const PIVOT_SEPARATOR: "|"
```

### `Pagination`

타입 · `packages/core/src/pagination/types.ts` · 안내: [애드온 › 표에 넣기](guides/addons.md#표에-넣기)

요청의 페이지 — 0부터 세는 `pageIndex` 와 쪽당 행 수 `pageSize`(TanStack `PaginationState` 와 같은 모양)다.

```ts
interface Pagination
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `pageIndex` | `number` | 해당 없음 (필수) | 0부터 시작하는 쪽 번호. |
| `pageSize` | `number` | 해당 없음 (필수) | 쪽당 행 수. PAGE_SIZE_ALL이면 전체 행을 표시한다. |

### `PaginationInfo`

타입 · `packages/core/src/types/sources.ts`

페이지 구역이 읽는 페이지 상태 — 지금 쪽(`pageIndex`, 0부터), 쪽당 행 수, 전체 건수, 전체 쪽 수다.

```ts
interface PaginationInfo
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `pageIndex` | `number` | 해당 없음 (필수) | 0부터 시작하는 쪽 번호. |
| `pageSize` | `number` | 해당 없음 (필수) | 쪽당 행 수. PAGE_SIZE_ALL이면 전체 행을 표시한다. |
| `total` | `number` | 해당 없음 (필수) | 전체 행 수. |
| `pageCount` | `number` | 해당 없음 (필수) | 전체 쪽 수. |

### `PaginationSource`

타입 · `packages/core/src/types/sources.ts`

페이지네이션 구역

```ts
interface PaginationSource
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `getPagination` | `() => PaginationInfo` | 해당 없음 (필수) | 현재 쪽과 전체 행 수를 반환한다. |
| `setPageIndex` | `(pageIndex: number) => void` | 해당 없음 (필수) | 0부터 시작하는 쪽 번호를 바꾼다. |
| `setPageSize` | `(pageSize: number) => void` | 해당 없음 (필수) | 쪽당 행 수를 바꾼다. |

관련: [`PaginationInfo`](api-engine.md#paginationinfo)

### `ParsedDate`

타입 · `packages/core/src/filters/date.ts`

`parseDateValue` 의 결과 — 읽은 시각과 시각 표기 없이 날짜만 적혔는지(`dateOnly`)를 담는다.

```ts
interface ParsedDate
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `date` | `Date` | 해당 없음 (필수) | 파싱한 로컬 날짜·시각. |
| `dateOnly` | `boolean` | 해당 없음 (필수) | 시각 없이 날짜만 입력되었는지 여부. |

### `ParsedTextLogic`

타입 · `packages/core/src/filters/text.ts`

`parseTextLogic` 의 결과 — 항을 잇는 방식(`or` ∨ · `and` ∧)과 항 목록.

```ts
interface ParsedTextLogic
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `chain` | `"or" \| "and"` | 해당 없음 (필수) | 검색어를 OR 또는 AND로 결합하는 방식. |
| `terms` | `TextLogicTerm[]` | 해당 없음 (필수) | 파싱한 검색어와 부정 조건 목록. |

관련: [`TextLogicTerm`](api-engine.md#textlogicterm)

### `PassOperator`

타입 · `packages/core/src/filters/operators.ts`

서버가 필터를 건너뛰는 연산자 — 값 해석을 호출부가 전담한다

```ts
type PassOperator = "auto" | "custom";
```

### `PassThroughProps`

타입 · `packages/core/src/columns/props.ts`

열의 `props` — 이름 붙은 칸이 없는 TanStack 칸(`footer` · `accessorFn` · `enableHiding` · `enablePinning` …)을 그대로 넘기는 길.
`sortingFn` · `filterFn` 은 받아도 쓰지 않는다 — 정렬과 필터는 서버와 같은 규칙으로 표가 한다.

```ts
type PassThroughProps<T extends RowData> = DistributiveOmit<Partial<TableColumnDef<T, any>>, ManagedColumnKey>;
```

관련: [`TableColumnDef`](api-engine.md#tablecolumndef)

### `PeriodFilterValue`

타입 · `packages/core/src/filters/kinds/period.ts`

상대 기간 토큰 (`thisMonth` …) — 백엔드 `servers/python/src/kokotable_server/query/filters/date.py` 와 1:1

```ts
type PeriodFilterValue = string;
```

### `PivotAxisNode`

`kokotable`에서 내보내는 것과 같은 선언입니다. 설명은 [`PivotAxisNode`](api-kokotable.md#pivotaxisnode) 절에 있습니다.

### `PivotCsvOptions`

타입 · `packages/core/src/addons/pivotCsv.ts`

CSV에 표시할 값과 행 머리 · 소계 · 총계 · 접힘 설정.

```ts
interface PivotCsvOptions
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `valueKeys?` | `string[]` | 미기재 | 내보낼 값 키와 그 순서. 없으면 결과의 값 전부. |
| `valueLabels?` | `Record<string, string>` | 미기재 | 값 키 → 머리에 쓸 이름. 없으면 값 키 그대로. |
| `rowLabels?` | `readonly string[]` | 미기재 | 행 축 단계의 머리 이름. 없으면 원본 필드 경로. |
| `layout?` | `"compact" \| "tabular"` | `"compact"` | 행 이름을 한 칸에 모을지(`"compact"`) 단계마다 한 칸씩 나눌지(`"tabular"`). |
| `subtotalPosition?` | `"top" \| "bottom" \| "off"` | 미기재 | 소계 줄의 자리. `"off"` 면 소계를 뺀다. |
| `showRowTotal?` | `boolean` | `true` | 행마다 오른쪽 끝에 합계를 둘지. |
| `showColumnTotal?` | `boolean` | `true` | 맨 아래에 열마다의 합계 줄을 둘지. |
| `totalLabel?` | `string` | `"합계"` | 합계 칸의 이름. |
| `formatValue?` | `(value: unknown, context: { valueKey: string; leafKey?: string; row?: PivotRowNode; total: boolean }) => string \| number` | 미기재 | 전체 출력용 표시 서식. 생략하면 원래 숫자를 보존한다. |
| `collapsed?` | `ReadonlySet<string>` | 미기재 | 접은 행의 키 — 그 아래 단계는 내보내지 않는다. |

관련: [`PivotRowNode`](api-kokotable.md#pivotrownode)

### `PivotHaving`

타입 · `packages/core/src/pivot/runClientPivot.ts`

피벗 HAVING 조건 — 말단 행 묶음의 집계값(`agg(source)`)을 `value` 와 비교해 통과한 행만 남긴다.

```ts
interface PivotHaving
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `valueKey?` | `string` | 미기재 | 계산 값은 원본 집계 대신 이 키의 행 합계에 조건을 건다. |
| `agg` | `PivotAggFunc` | 해당 없음 (필수) | 그룹 결과에서 비교할 집계 함수. |
| `source` | `string` | 해당 없음 (필수) | 집계할 원본 필드 경로. |
| `operator` | `HavingOperator` | 해당 없음 (필수) | 집계 결과 비교 연산자. |
| `value` | `number` | 해당 없음 (필수) | 집계 결과와 비교할 숫자. |

관련: [`PivotAggFunc`](api-kokotable.md#pivotaggfunc) · [`HavingOperator`](api-engine.md#havingoperator)

### `PivotOptions`

타입 · `packages/core/src/pivot/runClientPivot.ts`

`runClientPivot` 의 선택 인자 — 축 라벨을 찾을 컬럼 정의 · 라벨 해석기 · 집계 레지스트리.

```ts
interface PivotOptions<T extends RowData>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `columns?` | `TableColumnDefs<T>` | 미기재 | 축 라벨을 찾을 컬럼 정의. 선택지 축은 셀에 idx 가 들어 있어서 그대로 쓰면 "완료" 대신 "3" 이 뜬다. 그룹핑(`groupRows`)과 **같은 해석기**를 쓴다 — 둘이 다르면 같은 컬럼이 그룹 헤더에서는 이름으로, 피벗 축에서는 숫자로 나온다. |
| `labelOf?` | `LabelResolver` | 미기재 | 직접 지정하는 라벨 해석기. 주면 `columns` 보다 우선한다 |
| `aggregations?` | `Registry<AggregationDef>` | 미기재 | 집계 레지스트리 — 미지정 시 전역 `aggregations`. 피벗 함수(`sum` 등)는 같은 id 의 정의로 계산한다 |
| `bucketLabel?` | `BucketLabel` | 미기재 | 구간 · 빈 값 · 전체의 이름. 없으면 한국어("5월" · "10만~20만" · "(비어 있음)") |

관련: [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) · [`LabelResolver`](api-engine.md#labelresolver) · [`Registry`](api-engine.md#registry) · [`AggregationDef`](api-kokotable.md#aggregationdef) · [`BucketLabel`](api-engine.md#bucketlabel)

### `PivotShowAs`

`kokotable`에서 내보내는 것과 같은 선언입니다. 설명은 [`PivotShowAs`](api-kokotable.md#pivotshowas) 절에 있습니다.

### `PivotValueFormat`

`kokotable`에서 내보내는 것과 같은 선언입니다. 설명은 [`PivotValueFormat`](api-kokotable.md#pivotvalueformat) 절에 있습니다.

### `PivotView`

타입 · `packages/core/src/pivot/viewUrl.ts` · 안내: [피벗 설정 패널 › 결과 화면 — PivotView](guides/pivot-panel.md#결과-화면--pivotview)

피벗 보기 — 축마다 깊이와 들어간 갈래(위 단계부터 값 · 이름). 링크에 싣는 단위

```ts
interface PivotView
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `depth` | `PivotDepth` | 해당 없음 (필수) | 설명 미기재 |
| `path` | `{ rows: Array<{ value: unknown; label: string }>; columns: Array<{ value: unknown; label: string }> }` | 해당 없음 (필수) | 설명 미기재 |
| `axes?` | `string` | 미기재 | 링크를 만든 축의 지문 — 읽는 쪽이 자기 축과 다르면 버린다 |
| `spec?` | `PivotSpec` | 미기재 | 편집 가능한 피벗만 공유하는 분석 설정. |

관련: [`PivotDepth`](api-kokotable.md#pivotdepth) · [`PivotSpec`](api-kokotable.md#pivotspec)

### `PresetDensity`

타입 · `packages/core/src/addons/preset.ts`

프리셋에 저장하는 표 밀도(행 간격) 값이다 — 세 값 중 하나만 받고 나머지는 적용 때 버린다.

```ts
type PresetDensity = "comfortable" | "compact" | "spacious";
```

### `PresetInput`

타입 · `packages/core/src/addons/presetStore.ts`

`save` 입력 — `id` 가 있으면 갱신, 없으면 생성

```ts
type PresetInput = Omit<TablePreset, "id"> & { id?: string };
```

관련: [`TablePreset`](api-kokotable.md#tablepreset)

### `PresetPatch`

타입 · `packages/core/src/addons/usePresets.ts`

`Presets.update` 로 바꿀 수 있는 프리셋 필드다 — 이름·범위·기본 여부·상태 중 일부만 넘긴다.

```ts
type PresetPatch = Partial<Pick<TablePreset, "name" | "scope" | "isDefault" | "state">>;
```

관련: [`TablePreset`](api-kokotable.md#tablepreset)

### `PresetScope`

타입 · `packages/core/src/addons/presetStore.ts`

`"user"` = 나만 · `"shared"` = 같은 표를 쓰는 모두

```ts
type PresetScope = "user" | "shared";
```

### `PresetSearchPart`

타입 · `packages/core/src/addons/preset.ts`

검색 부분만 — `usePresets` 없이 `useTableSearch({ initial })` 에 넘길 때

```ts
type PresetSearchPart = Pick<
  PresetState,
  "columnFilters" | "filterStages" | "columnFilterFns" | "globalFilter" | "sorting" | "grouping" | "groupingTransforms" | "groupingCascade" | "pagination"
>;
```

관련: [`PresetState`](api-engine.md#presetstate)

### `PresetState`

타입 · `packages/core/src/addons/preset.ts`

프리셋에 저장하는 열 배치·검색·표시 상태.

```ts
interface PresetState
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `columnVisibility?` | `Record<string, boolean>` | 미기재 | 열 ID별 표시 여부. |
| `columnOrder?` | `string[]` | 미기재 | 표시할 열 ID의 순서. |
| `columnSizing?` | `Record<string, number>` | 미기재 | 열 ID별 폭(px). |
| `columnPinning?` | `{ left?: string[]; right?: string[] }` | 미기재 | 왼쪽·오른쪽에 고정할 열 ID 목록. |
| `filterStages?` | `SearchState["filterStages"]` | 미기재 | 요청 형식으로 지정한 필터 단계. |
| `columnFilters?` | `Array<{ id: string; value: unknown }>` | 미기재 | 열 ID별 필터 값 목록. |
| `columnFilterFns?` | `Record<string, string>` | 미기재 | 열 ID별 필터 연산자 맵. |
| `globalFilter?` | `string` | 미기재 | 전체 검색 대상 열에서 찾을 검색어. |
| `sorting?` | `Array<{ id: string; desc: boolean; key?: string }>` | 미기재 | 우선순위 순서의 열 정렬 조건. |
| `grouping?` | `string[]` | 미기재 | 그룹을 묶는 열 ID 목록. 앞의 열부터 바깥 그룹이 된다. |
| `groupingTransforms?` | `SearchState["groupingTransforms"]` | 미기재 | 열마다 고른 묶는 단위 — `null` 은 그대로 |
| `groupingCascade?` | `SearchState["groupingCascade"]` | 미기재 | 통합 열의 그룹 방식(`levels` · `leaf`) |
| `density?` | `PresetDensity` | 미기재 | 행 높이와 셀 여백에 적용할 표 밀도. |
| `pagination?` | `{ pageIndex: number; pageSize: number }` | 미기재 | 현재 쪽 번호와 쪽당 행 수. |
| `pivot?` | `PivotSpec` | 미기재 | 교차표 보기 — 두 축 · 값 · 깊이. 같은 행으로 "선수별 선호 챔피언" · "챔피언 승률" 처럼 보기를 바꾼다 |

관련: [`SearchState`](api-engine.md#searchstate) · [`PresetDensity`](api-engine.md#presetdensity) · [`PivotSpec`](api-kokotable.md#pivotspec)

### `Presets`

타입 · `packages/core/src/addons/usePresets.ts`

`usePresets` 가 돌려주는 프리셋 도구다 — 목록·활성/기본 프리셋·진행 상태와 저장·수정·삭제·적용·기본 지정 함수를 담는다.

```ts
interface Presets
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `presets` | `TablePreset[]` | 해당 없음 (필수) | 현재 표에서 불러온 프리셋 목록. |
| `activeId` | `string \| null` | 해당 없음 (필수) | 현재 검색 상태와 내용이 같은 프리셋 id (없으면 null). 칩 적용뿐 아니라 손으로 같은 조건을 만들어도 켜진다 |
| `activePreset` | `TablePreset \| null` | 해당 없음 (필수) | 현재 적용한 프리셋. 없으면 null. |
| `defaultPreset` | `TablePreset \| null` | 해당 없음 (필수) | 자동 적용할 기본 프리셋. 없으면 null. |
| `loading` | `boolean` | 해당 없음 (필수) | 목록을 읽는 중 (첫 로드·refresh) |
| `busy` | `boolean` | 해당 없음 (필수) | 저장·삭제·기본 지정이 진행 중 — 버튼 비활성화용 |
| `error` | `unknown \| null` | 해당 없음 (필수) | 마지막 저장소 작업의 오류. 없으면 null. |
| `separateDefault` | `boolean` | 해당 없음 (필수) | 저장소가 기본 지정을 따로 받는가(`PresetStore.setDefault` 가 있음). 그러면 기본 지정이 프리셋 자체를 고치지 않으므로 고칠 수 없는 프리셋(남의 공유 프리셋)도 내 기본으로 고를 수 있다. 없으면 기본 지정이 프리셋의 `isDefault` 를 고쳐 저장한다 |
| `save` | `(name: string, options?: SavePresetOptions) => Promise<TablePreset>` | 해당 없음 (필수) | 현재 표 상태를 새 프리셋으로 저장하고 활성으로 표시한다 |
| `update` | `(id: string, patch: PresetPatch) => Promise<TablePreset>` | 해당 없음 (필수) | 이름·범위·기본·상태 일부를 바꾼다 |
| `overwrite` | `(id: string) => Promise<TablePreset>` | 해당 없음 (필수) | "현재 상태를 덮어쓰기" — `update(id, { state: extractCurrent() })` |
| `remove` | `(id: string) => Promise<void>` | 해당 없음 (필수) | 프리셋을 삭제하고 목록을 갱신한다. |
| `apply` | `(id: string) => void` | 해당 없음 (필수) | 표에 적용 (동기 — 이미 읽어 둔 목록에서 찾는다) |
| `setDefault` | `(id: string \| null) => Promise<void>` | 해당 없음 (필수) | 기본 프리셋을 지정한다. null이면 해제한다. |
| `refresh` | `() => Promise<void>` | 해당 없음 (필수) | 저장소에서 프리셋 목록을 다시 읽는다. |
| `extractCurrent` | `() => PresetState` | 해당 없음 (필수) | 현재 검색·열 배치 상태를 저장 가능한 형태로 추출한다. |
| `setActiveId` | `(id: string \| null) => void` | 해당 없음 (필수) | 활성 프리셋 ID만 바꾼다. 검색 상태는 적용하지 않는다. |

관련: [`TablePreset`](api-kokotable.md#tablepreset) · [`SavePresetOptions`](api-engine.md#savepresetoptions) · [`PresetPatch`](api-engine.md#presetpatch) · [`PresetState`](api-engine.md#presetstate)

### `RELATION_CONDITION_OPERATORS`

값 · `packages/core/src/columns/presets/relation.ts`

조건 연산자 전체 — `type` 을 모르는 하위 컬럼이 받는 목록

```ts
const RELATION_CONDITION_OPERATORS: readonly RelationConditionOperator[]
```

관련: [`RelationConditionOperator`](api-engine.md#relationconditionoperator)

### `RELATION_OPERATORS`

값 · `packages/core/src/filters/operators.ts`

관계 연산자 목록 — `hasAny` · `hasAll` · `hasChild` · `hasNotChild`. 관계 variant 의 연산자 후보이기도 하다.

```ts
const RELATION_OPERATORS: readonly ["hasAny", "hasAll", "hasChild", "hasNotChild"]
```

### `RELATION_OPERATORS_BY_TYPE`

값 · `packages/core/src/columns/presets/relation.ts`

하위 컬럼 타입별 조건 연산자 — **첫 번째가 기본값**이다.

```ts
const RELATION_OPERATORS_BY_TYPE: Readonly<Record<string, readonly RelationConditionOperator[]>>
```

관련: [`RelationConditionOperator`](api-engine.md#relationconditionoperator)

### `ReadUrlSearchStateOptions`

타입 · `packages/core/src/state/useUrlSync.ts`

`readUrlSearchState` 의 옵션이다 — 읽을 파라미터 이름·폴백 디코더·검사에 쓸 컬럼·정규화 옵션을 정한다.

```ts
interface ReadUrlSearchStateOptions
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `paramKey?` | `string` | 미기재 | 기본 `tp` |
| `fallback?` | `UrlSearchStateFallback` | 미기재 | 폴백 디코더 — 없으면 koko 인코딩만 읽는다 |
| `columns?` | `TableColumnDefs<any>` | 미기재 | 표의 컬럼 — 폴백 디코더의 날짜 정규화와 `sanitizeSearchState` 의 컬럼 검사에 쓴다. **주는 것을 권한다** — 없으면 모양만 고치고 정의에 없는 컬럼의 조건을 거르지 못하며, 식 열은 버린다. |
| `sanitize?` | `SanitizeSearchStateOptions` | 미기재 | 정규화 옵션 — `pageSize` 상한(`maxPageSize`)·`PAGE_SIZE_ALL` 허용(`allowAll`) 등. 정규화 자체는 끌 수 없다 |

관련: [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) · [`SanitizeSearchStateOptions`](api-engine.md#sanitizesearchstateoptions)

### `RefetchReason`

타입 · `packages/core/src/types/data.ts`

재조회 이유 — `TableData.refetchReason` · `ContentStatus.refetchReason`

```ts
type RefetchReason = "request" | "background";
```

### `RegisteredFilterSpec`

타입 · `packages/core/src/filters/filterKind.ts`

등록된 kind(내장 + augmentation) 하나하나에 대한 좁혀진 spec 의 유니온.
`kind` 는 객체(`numberKind`)로도 문자열(`"number"`)로도 쓸 수 있다.

```ts
type RegisteredFilterSpec = {
  [Id in keyof FilterKindRegistry & string]: FilterKindRegistry[Id] extends AnyFilterKind
    ? Omit<FilterSpecOf<FilterKindRegistry[Id]>, "kind"> & { kind: FilterKindRegistry[Id] | Id }
    : never;
}[keyof FilterKindRegistry & string];
```

관련: [`FilterKindRegistry`](api-kokotable.md#filterkindregistry) · [`AnyFilterKind`](api-engine.md#anyfilterkind) · [`FilterSpecOf`](api-engine.md#filterspecof)

### `Registry`

타입 · `packages/core/src/registry.ts` · 안내: [확장 계약 설계 › Registry 직접 쓰기](extension-design.md#registry-직접-쓰기)

확장점 공통 레지스트리 (설계 문서 4절).

- 모든 확장점(셀 렌더러·집계·export 포맷터·메뉴·헤더·필터 kind)은 `{ id, … }` 항목의 레지스트리다.
- `register()` 는 제자리 교체·추가(전역 기본 세트 조립용), `with()` 는 원본을 두고 새 레지스트리를 돌려준다.
- core 에 두는 이유: 집계·export 포맷터 레지스트리는 React 를 모르는 core 가 소비한다.

```ts
interface Registry<Def extends { id: string }>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `register` | `(def: Def) => void` | 해당 없음 (필수) | 같은 id 가 있으면 교체, 없으면 뒤에 추가 (mutable — 전역 기본 세트 조립용) |
| `unregister` | `(id: string) => boolean` | 해당 없음 (필수) | id 로 제거 (mutable). 있었으면 true — 전역 등록을 되돌릴 때(테스트·HMR) |
| `get` | `(id: string) => Def \| undefined` | 해당 없음 (필수) | ID로 등록 항목을 찾는다. 없으면 undefined를 반환한다. |
| `list` | `() => Def[]` | 해당 없음 (필수) | 등록 순서대로 모든 항목을 반환한다. |
| `has` | `(id: string) => boolean` | 해당 없음 (필수) | 해당 ID가 등록되어 있는지 확인한다. |
| `with` | `(overrides: RegistryPatch<Def>) => Registry<Def>` | 해당 없음 (필수) | 불변 파생 — add · remove · replace · order 를 적용한 새 레지스트리 |

관련: [`RegistryPatch`](api-engine.md#registrypatch)

### `RegistryPatch`

타입 · `packages/core/src/registry.ts`

레지스트리를 바꾸는 명세다 — `with()`·`applyPatch` 가 replace → add → remove → order 차례로 적용한다.

```ts
interface RegistryPatch<Def extends { id: string }>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `add?` | `Def[]` | 미기재 | 뒤에 추가 (같은 id 가 있으면 그 자리에서 교체) |
| `remove?` | `string[]` | 미기재 | id 로 제거 |
| `replace?` | `Def[]` | 미기재 | 같은 id 항목을 제자리에서 교체 (없으면 뒤에 추가) |
| `order?` | `string[]` | 미기재 | id 배열 순서로 정렬 — 없는 id 는 뒤에 원래 순서 |

### `RelationCondition`

타입 · `packages/core/src/filters/relation.ts`

관계 필터 조건 하나 — 자식 행의 컬럼 경로에 비교 연산자와 값을 건다.

```ts
interface RelationCondition
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column` | `string` | 해당 없음 (필수) | 자식 행의 컬럼 경로 (`"item.name"` 등) |
| `operator` | `\| "equals" \| "notEquals" \| "contains" \| "notContains" \| "greaterThan" \| "lessThan" \| "greaterThanOrEqualTo" \| "lessThanOrEqualTo" \| "greaterThanOrEqual" \| "lessThanOrEqual" \| "isNull" \| "isNotNull"` | 해당 없음 (필수) | 하위 필드 값에 적용할 비교 연산자 — 크기 비교는 열 필터와 같은 `greaterThanOrEqualTo` · `lessThanOrEqualTo` 다. 계약 이름 `greaterThanOrEqual` · `lessThanOrEqual` 도 받는다(요청에는 늘 계약 이름으로 실린다). |
| `value` | `string \| number \| boolean \| Array<string \| number>` | 해당 없음 (필수) | 비교에 사용할 값 또는 값 목록. |

### `RelationConditionGroup`

타입 · `packages/core/src/filters/relation.ts`

관계 필터 조건 묶음 — 같은 자식 행 하나가 묶음 안 조건을 모두(AND) 만족해야 한다.

```ts
interface RelationConditionGroup
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `conditions` | `RelationCondition[]` | 해당 없음 (필수) | 같은 자식 행에서 모두 만족해야 하는 조건들 (AND) |

관련: [`RelationCondition`](api-engine.md#relationcondition)

### `RelationConditionOperator`

타입 · `packages/core/src/columns/presets/relation.ts`

관계 조건 한 줄의 연산자 — `RelationCondition["operator"]` 와 같다

```ts
type RelationConditionOperator = RelationCondition["operator"];
```

관련: [`RelationCondition`](api-engine.md#relationcondition)

### `RelationFilterValue`

타입 · `packages/core/src/filters/relation.ts`

관계(1:N) 필터 값 — 조건 묶음 목록, 묶음끼리는 `hasAny` 면 OR · `hasAll` 이면 AND 로 묶인다.

```ts
interface RelationFilterValue
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `groups` | `RelationConditionGroup[]` | 해당 없음 (필수) | 관계 행에 적용할 조건 그룹 목록. |

관련: [`RelationConditionGroup`](api-engine.md#relationconditiongroup)

### `RelationInnerColumn`

타입 · `packages/core/src/columns/presets/relation.ts`

관계 열의 하위 컬럼 하나 — 조건 편집기에서 고를 필드와, 그 연산자 · 값 입력을 정하는 `type` · `operators` · `options`.

```ts
interface RelationInnerColumn
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `key` | `string` | 해당 없음 (필수) | 관계 행 안에서 비교할 필드 경로. |
| `label` | `string` | 해당 없음 (필수) | 관계 필드의 표시 이름. |
| `type?` | `string` | 미기재 | 하위 컬럼 타입 — 조건 편집기의 연산자 목록·기본값·값 입력 모양을 정한다. `string` · `number` · `boolean` · `select` · `tree`(단계 경로, `levels`) · `isNull`. 모르는 값이면 전체 연산자에 기본 `equals`. |
| `operators?` | `RelationConditionOperator[]` | 미기재 | 이 컬럼에만 허용할 연산자 (첫 번째가 기본) — 주면 `type` 표보다 우선한다 |
| `options?` | `RelationInnerOption[]` | 미기재 | `type: "select"` 값 입력의 선택지 · `type: "tree"` 의 나무 선택지(`parent` 로 잇는다) |
| `levels?` | `readonly string[]` | 미기재 | `type: "tree"` 의 단계 필드(자식 행 안의 경로, 위 → 아래) — 조건 값은 고른 경로 목록이고, 요청에는 경로마다 단계별 `equals` 조건 묶음으로 펴서 실린다(`expandRelationTrees`). `key` 는 조건 편집기의 이름일 뿐이다. |
| `loadOptions?` | `() => Promise<RelationInnerOption[]>` | 미기재 | `type: "tree"` 선택지를 편집기가 열릴 때 불러온다 — 주면 `options` 대신 쓴다(한 번 불러 기억한다) |

관련: [`RelationConditionOperator`](api-engine.md#relationconditionoperator) · [`RelationInnerOption`](api-engine.md#relationinneroption)

### `RelationInnerOption`

타입 · `packages/core/src/columns/presets/relation.ts`

`type: "select"` 하위 컬럼의 값 선택지

```ts
interface RelationInnerOption
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `string \| number` | 해당 없음 (필수) | 선택한 관계 값의 식별자. |
| `label` | `string` | 해당 없음 (필수) | 관계 값의 표시 이름. |
| `parent?` | `string \| number` | 미기재 | `type: "tree"` 선택지의 부모 값 — 없으면 맨 위 단계 |

### `RelationKindValue`

타입 · `packages/core/src/filters/kinds/relation.ts`

`{ groups }` · `hasChild`/`hasNotChild` 는 방향 boolean

```ts
type RelationKindValue = RelationFilterValue | boolean;
```

관련: [`RelationFilterValue`](api-engine.md#relationfiltervalue)

### `RelationMeta`

타입 · `packages/core/src/columns/presets/relation.ts`

열 meta 의 관계 슬라이스 — 하위 컬럼 목록(`relationColumns`)을 담는다. 읽기는 `relationColumnsOf`, 쓰기는 `setRelationColumns`.

```ts
interface RelationMeta
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `relationColumns?` | `RelationInnerColumn[]` | 미기재 | 1:N 관계 컬럼의 하위 필드 |

관련: [`RelationInnerColumn`](api-engine.md#relationinnercolumn)

### `RelationOperator`

타입 · `packages/core/src/filters/operators.ts`

관계(1:N 자식 행) 필터 연산자 — 조건에 맞는 자식이 하나라도 / 모두(`hasAny` · `hasAll`), 자식 있음 / 없음(`hasChild` · `hasNotChild`).

```ts
type RelationOperator = "hasAny" | "hasAll" | "hasChild" | "hasNotChild";
```

### `RelationOperatorName`

타입 · `packages/core/src/filters/relation.ts`

1:N 관계 필터 연산자

```ts
type RelationOperatorName = "hasAny" | "hasAll" | "hasChild" | "hasNotChild";
```

### `RelationProps`

타입 · `packages/core/src/columns/props.ts`

관계 — 1:N 자식 행에 조건을 거는 필터. 연산자는 `filter.operators` 로

```ts
interface RelationProps<T extends RowData, K extends string = string> extends ColumnProps<T, K, ValueOfKey<T, K>, "relation">
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `innerColumns` | `RelationInnerColumn[]` | 해당 없음 (필수) | 관계 필터에서 조건을 걸 수 있는 하위 필드. |
| `filter?` | `FilterProps<"relation"> & { operators?: readonly RelationOperatorName[] }` | 미기재 | 필터 — 입력 종류 · 연산자 · 거는 때 |
| `key` | `K` | 해당 없음 (필수) | 행의 키 · 점 경로(3단까지) — 셀 값을 읽는 곳이자 열 id |
| `header` | `HeaderProp` | 해당 없음 (필수) | 머리글 — 글자, 또는 툴팁 · 헤더 정의까지 적은 객체 |
| `visibility?` | `VisibilitySpec \| undefined` | 미기재 | 표와 필터 구역에서의 표시 |
| `sort?` | `boolean \| SortSpec \| undefined` | 미기재 | 정렬 — 켜고 끄기, 첫 클릭 방향, 서버에 대신 보낼 필드 |
| `group?` | `GroupProp \| undefined` | 미기재 | 이 열로 묶을 수 있는가(기본 꺼짐). 객체면 묶는 단위까지 정한다 |
| `agg?` | `AggProp \| undefined` | 미기재 | 묶은 그룹 줄의 집계 |
| `options?` | `Options<OptionValue<ValueOfKey<T, K>>> \| undefined` | 미기재 | 선택지 — 필터 입력을 고르기로, 칸에 라벨을, 편집을 고르기로 |
| `custom?` | `ColumnCustom \| undefined` | 미기재 | 앱의 칸 — 라이브러리는 읽지 않는다. 타입은 앱이 `ColumnCustom` 에 한 번 선언한다 |
| `cell?` | `CellProp<T, ValueOfKey<T, K>, "relation"> \| undefined` | 미기재 | 셀 — 렌더러 함수, 또는 표기 · 칩 · 링크 · 툴팁 등을 적은 객체 |
| `edit?` | `EditProp<T> \| undefined` | 미기재 | 셀 편집 — 켜고 끄기, 또는 편집 정의 객체 |
| `align?` | `AlignProp \| undefined` | 미기재 | 칸 정렬 — 글자, 또는 `{ cell, header }` |
| `size?` | `number \| undefined` | 미기재 | 열 폭(px) — TanStack `size`. 열 가상화 · `colgroup` 은 선언한 폭을 그대로 쓴다 |
| `minSize?` | `number \| undefined` | 미기재 | 사용자가 줄일 수 있는 가장 좁은 폭(px) — TanStack `minSize` |
| `maxSize?` | `number \| undefined` | 미기재 | 사용자가 늘릴 수 있는 가장 넓은 폭(px) — TanStack `maxSize` |

관련: [`ColumnProps`](api-engine.md#columnprops) · [`ValueOfKey`](api-engine.md#valueofkey) · [`RelationInnerColumn`](api-engine.md#relationinnercolumn) · [`FilterProps`](api-engine.md#filterprops) · [`RelationOperatorName`](api-engine.md#relationoperatorname) · [`HeaderProp`](api-engine.md#headerprop) · [`VisibilitySpec`](api-engine.md#visibilityspec) · [`SortSpec`](api-kokotable.md#sortspec) · [`AggProp`](api-engine.md#aggprop) · [`Options`](api-engine.md#options) · [`OptionValue`](api-engine.md#optionvalue) · [`ColumnCustom`](api-kokotable.md#columncustom)

### `RelationTreeLevels`

타입 · `packages/core/src/filters/kinds/relation.ts`

나무 하위 컬럼 key → 단계 필드.

```ts
type RelationTreeLevels = ReadonlyMap<string, readonly string[]>;
```

### `RowValueReader`

타입 · `packages/core/src/client/rowValue.ts`

행과 열 경로를 받아 값을 돌려준다 — 계산 열이면 그 accessor, 아니면 경로

```ts
type RowValueReader = (row: unknown, path: string) => unknown;
```

### `SERVER_AGG_KEYS`

값 · `packages/core/src/grouping/aggregate.ts`

백엔드가 실제로 계산할 수 있는 집계 (내장 세트 기준 — 동적 조회는 `serverAggregationKeys(registry)`)

```ts
const SERVER_AGG_KEYS: AggFnKey[]
```

관련: [`AggFnKey`](api-engine.md#aggfnkey)

### `SafeLinkHrefOptions`

타입 · `packages/core/src/columns/presets/link.ts`

`safeLinkHref` 의 옵션 — `allowExternal` 을 켜면 `http:` · `https:` 절대 URL 도 통과시킨다.

```ts
interface SafeLinkHrefOptions
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `allowExternal?` | `boolean` | 미기재 | `http:`/`https:` 절대 URL 도 허용한다 (기본 false — 앱 안 경로만) |

### `SanitizeSearchStateOptions`

타입 · `packages/core/src/state/sanitizeSearchState.ts`

`sanitizeSearchState` 의 옵션이다 — `pageSize` 상한·"전체" 허용·식 열이 참조할 필드·믿는 상태를 정한다.

```ts
interface SanitizeSearchStateOptions
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `maxPageSize?` | `number` | 미기재 | `pageSize` 상한. 넘으면 이 값으로 줄인다. 기본 `max(1000, pageSize)` |
| `pageSize?` | `number` | 미기재 | 앱 기본 쪽 크기 — 값에 쪽 크기가 없거나 틀리면 이것. 기본 내장값(30) |
| `allowAll?` | `boolean` | 미기재 | `PAGE_SIZE_ALL`("전체") 을 그대로 둔다. 기본 false — 상한으로 줄인다 |
| `virtualColumnFields?` | `readonly string[]` | 미기재 | 식 열 수식이 참조할 수 있는 필드. 기본은 `columns` 의 leaf 키(`visibility: "never"` 제외). `columns` 도 이것도 없으면 식 열은 통째로 버린다. |
| `knownVirtualColumns?` | `Record<string, VirtualColumnSpec>` | 미기재 | 이미 신뢰하는 식 열 — 그 슬롯을 알려진 id 로 본다(필터·연산자·정렬·집계). 프리셋을 현재 상태 위에 얹을 때 `current.virtualColumns` 를 넘긴다 — 프리셋에는 식 열 정의가 없다. |
| `trusted?` | `Partial<SearchState>` | 미기재 | 앱이 직접 쓴 믿는 상태 — 정의의 `initial`(URL 읽기) 또는 지금 걸린 상태(프리셋 적용). 여기 있는 필터 id(와 그 연산자)는 컬럼으로 선언되지 않았어도, 여기 있는 `pageSize` 는 상한을 넘어도 둔다. 없으면 `initial.columnFilters: [{ id: "warehouse_idx", … }]` 같은 범위 조건이 새로고침에서 조용히 빠지고, `initial.pagination.pageSize: PAGE_SIZE_ALL` 이 새로고침 뒤 1000 으로 줄었다. |
| `drop?` | `ReadonlyArray<keyof SearchState>` | 미기재 | 바깥 값을 받지 않는 칸 — 꺼진 기능의 상태(`features: { group: false }` 면 묶기 칸). 주소 · 기억에서 온 값으로 잠근 표를 풀거나, 묶기를 모르는 백엔드에 묶기 요청을 보내지 않게 한다. 그 칸은 `trusted`(앱이 직접 쓴 처음 상태)의 값이고, 없으면 뺀다. |

관련: [`VirtualColumnSpec`](api-engine.md#virtualcolumnspec) · [`SearchState`](api-engine.md#searchstate)

### `SavePresetOptions`

타입 · `packages/core/src/addons/usePresets.ts`

`Presets.save` 의 옵션이다 — 공유 범위·기본 여부와 저장할 상태(없으면 지금 표 상태)를 정한다.

```ts
interface SavePresetOptions
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `scope?` | `PresetScope` | 미기재 | 저장할 프리셋의 공개 범위. |
| `isDefault?` | `boolean` | 미기재 | 저장 후 기본 프리셋으로 지정할지 여부. |
| `state?` | `PresetState` | 미기재 | 미지정이면 `extractCurrent()` |

관련: [`PresetScope`](api-engine.md#presetscope) · [`PresetState`](api-engine.md#presetstate)

### `SearchHistory`

타입 · `packages/core/src/state/useSearchHistory.ts`

`useSearchHistory` 가 돌려주는 검색 이력 조작이다 — 적용했던 조건으로 뒤로/앞으로 가고, 갈 수 있는지와 쌓인 수를 알려 준다.

```ts
interface SearchHistory
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `back` | `() => void` | 해당 없음 (필수) | 이전 검색 상태로 돌아간다. |
| `forward` | `() => void` | 해당 없음 (필수) | 다음 검색 상태로 이동한다. |
| `canGoBack` | `boolean` | 해당 없음 (필수) | 돌아갈 이전 검색 상태가 있는지 여부. |
| `canGoForward` | `boolean` | 해당 없음 (필수) | 이동할 다음 검색 상태가 있는지 여부. |
| `size` | `number` | 해당 없음 (필수) | 보관한 검색 상태의 수. |

### `SearchState`

타입 · `packages/core/src/state/search.ts`

사용자가 편집/적용하는 검색 상태.

`columnFilterFns` 는 **여기 있어야 한다.** 연산자도 조회 조건의 일부라서,
상태 밖에 두면 `fuzzy -> equals` 로 바꾸는 순간 검색 버튼을 누르지 않았는데
결과가 바뀌고 `isDirty` 도 올라가지 않는다 (draft/params 계약 붕괴).

다만 **초기화는 effect 가 아니다.** `useState` 초기값에서
`deriveOperators(columns)` 로 동기 계산한다 — 원본의 `useFilterFnsInit` +
`filterFnsReady` 게이트가 사라지는 지점은 그대로다.

```ts
interface SearchState
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `filterStages?` | `TableRequest["filterStages"]` | 미기재 | 기존 검색 뒤에 적용할 단계. 값과 연산자는 요청 형식으로 직접 지정한다. |
| `columnFilters` | `ColumnFilterEntry[]` | 해당 없음 (필수) | 열 ID별 필터 값 목록. |
| `columnFilterFns` | `Record<string, FilterOperator>` | 해당 없음 (필수) | 컬럼별 연산자. 컬럼에서 파생된 기본값 위에 사용자 변경분이 얹힌 **완전한 맵** |
| `globalFilter` | `string` | 해당 없음 (필수) | 전체 검색 대상 열에서 찾을 검색어. |
| `pagination` | `Pagination` | 해당 없음 (필수) | 현재 쪽 번호와 쪽당 행 수. |
| `sorting` | `SortEntry[]` | 해당 없음 (필수) | 우선순위 순서의 열 정렬 조건. |
| `grouping?` | `string[]` | 미기재 | 그룹을 묶는 열 ID 목록. 앞의 열부터 바깥 그룹이 된다. |
| `virtualColumns?` | `Record<string, VirtualColumnSpec>` | 미기재 | 식 열 키별 계산식과 결과 타입. |
| `virtualColumnNames?` | `Record<string, string>` | 미기재 | 식 열 슬롯 → 사용자가 붙인 이름(헤더). 공유 링크·처음 상태로 되살려도 이름이 남게 검색 상태에 둔다. **서버 요청에는 싣지 않는다** — 요청 계약 `VirtualColumnSpec` 에 이름 자리가 없다. |
| `aggregation?` | `AggregationSpec` | 미기재 | 그룹 집계 명세. 미지정이면 컬럼 `meta.enableAgg`/`meta.aggregations` 에서 파생한 값(`deriveAggregation`)이 그룹핑 요청에 실린다. 명시하면 그쪽이 우선한다. |
| `groupingTransforms?` | `Record<string, GroupingTransform \| null>` | 미기재 | 사용자가 고른 묶는 단위 — 열 id → 단위, `null` 은 "원래 값으로". 없는 열은 열 정의의 `setGroup({ transform })` 기본값을 쓴다. 요청 `groupingTransforms` 에는 지금 묶은 열만 실린다. |
| `groupingCascade?` | `Record<string, CascadeGrouping>` | 미기재 | 단계 필드를 가진 통합 열(`cascade({ levels })`)의 그룹 방식 — 열 id → `"levels"`(단계마다 한 겹, 기본) · `"leaf"`(가장 깊은 단계 하나). 요청 `grouping` 에서 그 열이 단계 필드로 펴진다(`grouping/cascade`). |

관련: [`TableRequest`](api-kokotable.md#tablerequest) · [`ColumnFilterEntry`](api-engine.md#columnfilterentry) · [`FilterOperator`](api-kokotable.md#filteroperator) · [`Pagination`](api-engine.md#pagination) · [`SortEntry`](api-engine.md#sortentry) · [`VirtualColumnSpec`](api-engine.md#virtualcolumnspec) · [`AggregationSpec`](api-engine.md#aggregationspec) · [`GroupingTransform`](api-engine.md#groupingtransform) · [`CascadeGrouping`](api-engine.md#cascadegrouping)

### `SearchStatePatch`

타입 · `packages/core/src/state/search.ts`

`patchImmediate` 에 주는 부분 상태 — `columnFilterFns` 의 값이 `undefined` 인 키는 그 컬럼의 연산자를 지운다
(컬럼 기본 연산자로 돌아간다).

```ts
type SearchStatePatch = Omit<Partial<SearchState>, "columnFilterFns"> & {
  columnFilterFns?: Record<string, FilterOperator | undefined>;
};
```

관련: [`SearchState`](api-engine.md#searchstate) · [`FilterOperator`](api-kokotable.md#filteroperator)

### `SelectOption`

타입 · `packages/core/src/types/column.ts`

select/multiSelect 필터의 선택지

```ts
interface SelectOption
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `label` | `string` | 해당 없음 (필수) | 선택지의 표시 이름. |
| `value` | `string` | 해당 없음 (필수) | 선택지의 문자열 값. |
| `ancestorChain?` | `string` | 미기재 | 계층 옵션의 상위 체인 표시용 ("대분류 > 중분류") |
| `parent?` | `string` | 미기재 | 나무 선택지(`cascade({ levels, tree })`)의 부모 값 — 없으면 맨 위 단계 |
| `labelKey?` | `OptionLabelKey` | 미기재 | 코어가 써넣은 선택지("참"·"거짓"·"전체")의 문구 자리 — 렌더러가 Provider 문구로 `label` 을 바꿔 그린다. 앱이 준 선택지에는 없다. |
| `inactive?` | `boolean` | 미기재 | 쓰지 않는 선택지 — 칸 · 필터에는 남고, 편집 고르기에서는 그 칸의 지금 값일 때만 보인다 |

관련: [`OptionLabelKey`](api-engine.md#optionlabelkey)

### `SelectionSource`

타입 · `packages/core/src/types/sources.ts`

선택 액션바 — 콘텐츠 구역에 얹히는 부가 계약

```ts
interface SelectionSource<T>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `getSelectedRows` | `() => T[]` | 해당 없음 (필수) | 고른 행 — 표가 고를 때 본 행을 기억하면 다른 쪽에서 고른 행도 든다 |
| `countElsewhere?` | `() => number` | 미기재 | 고른 행 가운데 지금 쪽에 없는 것의 수. 모르면 없다 |
| `selectAll` | `() => void` | 해당 없음 (필수) | 전체 선택을 실행한다. |
| `deselectAll` | `() => void` | 해당 없음 (필수) | 모든 선택을 해제한다. |
| `isAllSelected` | `() => boolean` | 해당 없음 (필수) | 전체 선택 상태인지 확인한다. |
| `isSomeSelected` | `() => boolean` | 해당 없음 (필수) | 일부 행만 선택되어 있는지 확인한다. |

### `ServerPivotLongOptions`

타입 · `packages/core/src/server/serverPivot.ts`

`serverPivotResultFromLong` 의 옵션 — 축 값 라벨 바꾸기와 행 순서를 정한다.

```ts
interface ServerPivotLongOptions<T = unknown>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `columns?` | `import("../types/column").TableColumnDefs<T>` | 미기재 | 표의 열 정의 — 선택지가 있는 축의 값에 이름을 붙인다. |
| `labelOf?` | `LabelResolver` | 미기재 | 변환 없는 축의 값 → 라벨. `undefined` 면 서버가 준 라벨을 쓴다 |
| `bucketLabel?` | `BucketLabel` | 미기재 | 구간 · 빈 값 · 전체의 이름 — `runClientPivot` 의 것과 같다. 서버가 기본과 다르게 준 이름은 그대로 둔다 |
| `rowOrder?` | `"value" \| "response"` | `"value"` | 행 순서 — `ServerPivotOptions.rowOrder` 와 같다 |

관련: [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) · [`LabelResolver`](api-engine.md#labelresolver) · [`BucketLabel`](api-engine.md#bucketlabel)

### `ServerPivotLongResponse`

타입 · `packages/core/src/server/serverPivot.ts`

`kokotable-server` 의 `TableQuery.pivot` 이 주는 long 형식 응답(`PivotLongResult`).

행/열 구분이 없다 — 모든 축 값 조합마다 fact 하나다. 어느 축이 행인지는 요청한 `PivotSpec` 이 정한다.

```ts
interface ServerPivotLongResponse
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `dimensions` | `ServerPivotDimension[]` | 해당 없음 (필수) | 서버가 반환한 축 정의 목록. |
| `values_meta` | `ServerPivotValueMeta[]` | 해당 없음 (필수) | 집계 값의 키·함수·원본 필드 메타데이터. |
| `facts` | `ServerPivotFact[]` | 해당 없음 (필수) | 축 값과 집계 값을 담은 사실 레코드 목록. |
| `total_source_rows?` | `number \| null` | 미기재 | 피벗 집계 대상 원본 행 수. |
| `total_row_groups?` | `number \| null` | 미기재 | 서버가 계산한 전체 행 그룹 수. |

### `ServerPivotOptions`

타입 · `packages/core/src/server/serverPivot.ts`

`serverPivotResult` 의 옵션 — 축 값 라벨 바꾸기·값 키·행 순서를 정한다.

```ts
interface ServerPivotOptions
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `labelOf?` | `LabelResolver` | 미기재 | 축 값 → 라벨. 선택지 값 를 이름으로 바꿀 때 쓴다 |
| `valueKeys?` | `string[]` | 미기재 | 값 키. 미지정이면 응답의 `valueKeys`, 그것도 없으면 첫 leaf 에서 유추 |
| `rowOrder?` | `"value" \| "response"` | `"value"` | 행 순서. `"value"`(기본) 는 클라이언트 피벗과 같이 축 값 오름차순·NULL 맨 뒤, `"response"` 는 응답에 나온 순서 그대로 — 서버가 `sort` 로 집계값 순서를 정해 보냈을 때 쓴다. |

관련: [`LabelResolver`](api-engine.md#labelresolver)

### `ServerPivotResponse`

타입 · `packages/core/src/server/serverPivot.ts`

백엔드 `PivotBuilder` 응답.

서버는 **평평한 행**과 **컬럼 메타 트리**를 준다. 행에는 축 컬럼 값과
`채널|1월` 처럼 합쳐진 피벗 키가 한 객체에 섞여 있다.

```ts
interface ServerPivotResponse
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `data` | `Array<Record<string, unknown>>` | 해당 없음 (필수) | 평평한 결과 행 — 축 값 + 피벗 키가 한 객체에 섞여 있다 |
| `columns` | `ServerPivotColumn[]` | 해당 없음 (필수) | 열 축 메타 트리 |
| `rowKeys?` | `string[]` | 미기재 | 행 축 컬럼명 (상위 → 하위) |
| `valueKeys?` | `string[]` | 미기재 | 값 키 (`payment_amount_SUM` 등) |
| `meta?` | `{ total_count?: number \| null } \| null` | 미기재 | 전체 행 수 등 서버 응답 메타데이터. |

### `SizingProps`

타입 · `packages/core/src/columns/props.ts`

열 폭 셋

```ts
interface SizingProps
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `size?` | `number` | 미기재 | 열 폭(px) — TanStack `size`. 열 가상화 · `colgroup` 은 선언한 폭을 그대로 쓴다 |
| `minSize?` | `number` | 미기재 | 사용자가 줄일 수 있는 가장 좁은 폭(px) — TanStack `minSize` |
| `maxSize?` | `number` | 미기재 | 사용자가 늘릴 수 있는 가장 넓은 폭(px) — TanStack `maxSize` |

### `SortEntry`

타입 · `packages/core/src/sorting/types.ts`

정렬 항목 하나 — 열 id 와 방향(`desc`). 가상 · 통합 열은 `key` 에 실제 서버 필드를 싣는다

```ts
interface SortEntry
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `id` | `string` | 해당 없음 (필수) | 정렬 대상 열 ID. |
| `desc` | `boolean` | 해당 없음 (필수) | 내림차순 여부. |
| `key?` | `string` | 미기재 | 가상/통합 컬럼이 실제로 정렬할 서버 필드 |

### `SortMeta`

타입 · `packages/core/src/sorting/sortMeta.ts`

열 meta 의 정렬 슬라이스 — `sortExpandsTo`(정렬할 때 서버에 대신 보낼 필드)를 담는다. 읽기는 `sortExpandsToOf`.

```ts
interface SortMeta
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `sortExpandsTo?` | `string[]` | 미기재 | 이 컬럼으로 정렬할 때 서버에 대신 보낼 실제 필드 (상위 → 하위) |

### `SortSource`

타입 · `packages/core/src/sorting/types.ts`

정렬 — **구역이 아니라 계약이다.**

테이블에서는 정렬 UI 가 헤더에 붙으므로 콘텐츠 구역 안에 그려진다. 그렇다고
`ContentSource` 에 넣으면 안 된다. 두 축이 독립이기 때문이다:
카드 그리드는 콘텐츠는 있는데 정렬 UI 가 없고, "정렬: 금액↓" 단독 드롭다운은
정렬은 있는데 콘텐츠가 없다. 필터를 콘텐츠에서 뺀 것과 같은 이유다.

```ts
interface SortSource
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `multi?` | `boolean` | `true` | 여러 열로 정렬할 수 있는지 여부. false 면 `toggleSort` 의 `multi` 를 무시한다. |
| `getSort` | `() => SortEntry[]` | 해당 없음 (필수) | 현재 정렬 조건을 반환한다. |
| `getColumnSort` | `(columnId: string) => ColumnSortState \| null` | 해당 없음 (필수) | 이 컬럼의 정렬 상태. 정렬 중이 아니면 null |
| `toggleSort` | `(columnId: string, options?: ToggleSortOptions) => void` | 해당 없음 (필수) | 지정한 열의 정렬 방향을 순환한다. |
| `clearSort` | `(columnId?: string) => void` | 해당 없음 (필수) | columnId 를 주면 그 컬럼만, 안 주면 전체 해제 |

관련: [`SortEntry`](api-engine.md#sortentry) · [`ColumnSortState`](api-engine.md#columnsortstate) · [`ToggleSortOptions`](api-engine.md#togglesortoptions)

### `TEXT_OPERATORS`

값 · `packages/core/src/filters/operators.ts`

백엔드가 받는 글자 연산자 목록 — 검증용이며 순서는 UI 노출 순서가 아니다(그것은 `OPERATORS_BY_VARIANT`).

```ts
const TEXT_OPERATORS: readonly ["equals", "notEquals", "lessThan", "lessThanOrEqualTo", "greaterThan", "greaterThanOrEqualTo", "contains", "notContains", "startsWith", "endsWith", "fuzzy", "empty", "notEmpty"]
```

### `TRANSFORMS_BY_TYPE`

값 · `packages/core/src/pivot/transforms.ts`

컬럼 타입별 사용 가능한 변환 — 백엔드 `COLUMN_TYPE_TRANSFORMS` 와 같다

```ts
const TRANSFORMS_BY_TYPE: Record<string, ColumnTransform[]>
```

관련: [`ColumnTransform`](api-engine.md#columntransform)

### `TRANSFORM_LABELS`

값 · `packages/core/src/pivot/transforms.ts`

피벗 축 변환 → 화면 라벨(`month` → "월", `range_10k` → "1만 단위") — 변환 고르기 메뉴에 쓴다.

```ts
const TRANSFORM_LABELS: Record<ColumnTransform, string>
```

관련: [`ColumnTransform`](api-engine.md#columntransform)

### `TableBundle`

타입 · `packages/core/src/definition/types.ts`

조립 결과 — 클라이언트(`useClientTable`)·서버(`useServerTable`)·둘을 고르는 `useTable` 모두 이 모양이다.
렌더러(`KokoTableScreen`)는 어느 쪽에서 왔는지 몰라도 된다.

```ts
interface TableBundle<T extends RowData>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `definition` | `TableDefinition<T>` | 해당 없음 (필수) | 표를 만든 열·행·기능 정의. |
| `mode` | `TableMode` | 해당 없음 (필수) | 현재 클라이언트·서버 모드. |
| `search` | `TableSearch<T>` | 해당 없음 (필수) | 검색 상태와 조건 변경 API. |
| `data` | `TableData<T>` | 해당 없음 (필수) | 3층에 실린 데이터 — 서버 헤더 우선 그룹핑에서는 `rows` 가 펼쳐서 받은 말단 행이다 |
| `tanstack` | `DataTable<T>` | 해당 없음 (필수) | TanStack 표 인스턴스(검색 상태 · 자료를 얹은 것). 엔진이라 직접 그리거나 TanStack API 를 쓸 때만 꺼낸다 |
| `grouping?` | `TableBundleGrouping<T>` | 미기재 | `definition.grouping.enabled` 일 때만 |
| `more?` | `TableMore` | 미기재 | 무한 스크롤일 때만 — 묶은 동안에는 없다 |
| `urlSync?` | `UrlSync` | 미기재 | `definition.urlSync` 일 때만 |
| `history?` | `SearchHistory` | 미기재 | `definition.history` 일 때만 |
| `request` | `TableRequest` | 해당 없음 (필수) | = `search.request` |
| `tableColumns` | `TableColumnDefs<T>` | 해당 없음 (필수) | 3층(TanStack)에 실린 컬럼. 기본은 `definition.columns` 이고, 렌더러가 `setTableColumns` 로 표시 전용 열·식 열을 끼운 목록(또는 그 변환)을 등록하면 그것이 된다. |
| `setTableColumns` | `(columns: TableColumnDefs<T> \| TableColumnsTransform<T> \| null) => void` | 해당 없음 (필수) | 3층 컬럼 등록 — `null` 이면 `definition.columns` 로 되돌린다. - **목록**을 넣으면 그 목록이 그대로 3층 컬럼이 된다. - **변환 함수** `(base) => columns` 를 넣으면 렌더마다 `definition.columns` 에 적용한 결과가 3층 컬럼이 된다. 정의의 컬럼이 렌더마다 새로 만들어져도(인라인 정의) 상태를 다시 쓰지 않으므로 무한 렌더에 빠지지 않고, 셀 렌더러는 늘 최신 클로저를 쓴다. `KokoTableScreen` 이 이쪽을 쓴다. 함수 참조가 바뀔 때만 다시 등록된다. |
| `fetchAllRows` | `() => Promise<T[]>` | 해당 없음 (필수) | 현재 조건의 **전체 행**(페이지 무시). 내보내기용 — 클라이언트 모드는 필터·정렬 결과, 서버 모드는 첫 쪽·쪽 크기 `PAGE_SIZE_ALL`(999999)로, 묶음·집계를 빼고 한 번 더 조회한 응답이다. 50,000건이 넘거나 묶은 표면 50,000건씩 차례로 받아 잇고, 받는 사이 자료가 바뀌면 한 번에 다시 받는다. 서버가 알려 준 전체 건수보다 적게 오면 오류를 던진다. |

관련: [`TableMode`](api-engine.md#tablemode) · [`TableSearch`](api-engine.md#tablesearch) · [`TableData`](api-engine.md#tabledata) · [`DataTable`](api-engine.md#datatable) · [`TableMore`](api-kokotable.md#tablemore) · [`UrlSync`](api-engine.md#urlsync) · [`SearchHistory`](api-engine.md#searchhistory) · [`TableRequest`](api-kokotable.md#tablerequest) · [`TableColumnDefs`](api-kokotable.md#tablecolumndefs)

### `TableColumnDef`

타입 · `packages/core/src/types/column.ts`

이 패키지의 컬럼 정의 = TanStack `ColumnDef` + `meta` + `filter`.

교차 타입으로 얹는 이유: `ColumnDef` 는 유니온이라 `interface extends` 가 안 되고,
전역 module augmentation 은 이 패키지를 쓰지 않는 소비자에게까지 새어 나간다.

`V` 의 기본값이 `any` 인 이유: `ColumnDef<T, V>` 는 `cell` 콜백 때문에 `V` 에 반변이라
`TableColumnDef<T, number>` 가 `TableColumnDef<T, unknown>` 에 들어가지 않는다.
값 타입이 정해진 컬럼을 `TableColumnDef<T>` 파라미터가 그대로 받으려면

```ts
type TableColumnDef<T extends RowData, V = any, Ext = {}> = ColumnDef<T, V> & {
  meta?: ColumnMeta<Ext>;
  // 필터 선언 — kind 별로 좁혀진 유니온. 읽을 때는 `FilterSpec` 모양으로 보면 된다
  filter?: FilterSpecInput<V>;
  // 필터 라벨 전용 오버라이드 — 헤더가 ReactNode 일 때 사용
  filterLabel?: ReactNode;
};
```

관련: [`ColumnMeta`](api-engine.md#columnmeta) · [`FilterSpec`](api-engine.md#filterspec) · [`FilterSpecInput`](api-engine.md#filterspecinput)

### `TableData`

타입 · `packages/core/src/types/data.ts`

2층 데이터 — 지금 요청의 행 · 전체 건수 · 응답 meta · 그룹 노드와 조회 상태(불러오는 중 · 오류 · 재조회 이유), `refetch` 를 담는다.
테이블 인스턴스 없이도 쓸 수 있다.

```ts
interface TableData<T extends RowData>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `rows` | `T[]` | 해당 없음 (필수) | 지금 쪽에 그릴 행 — 클라이언트 모드는 필터 · 정렬 · 쪽 나누기를 거친 행, 서버 모드는 응답의 `data` |
| `total` | `number` | 해당 없음 (필수) | 서버 총 건수. 클라이언트 모드면 필터 적용 후 길이 |
| `meta?` | `TableResponseMeta \| null` | 미기재 | 서버 응답의 `meta`(`total_count` 등). 클라이언트 모드면 null |
| `groups?` | `GroupsResult \| null` | 미기재 | 서버 그룹 조회 응답의 `groups` (백엔드 `GroupsResult`). 클라이언트 모드면 null |
| `isLoading` | `boolean` | 해당 없음 (필수) | 조회 중인가 — 첫 조회와 재조회 모두. 클라이언트 모드는 원본 상태(`status`)를 주지 않으면 늘 false |
| `isInitialLoading` | `boolean` | 해당 없음 (필수) | 첫 로드 여부 — 이후 refetch 는 기존 행을 유지한 채 갱신된다 |
| `isRefetching` | `boolean` | 해당 없음 (필수) | 이미 행이 있는 상태의 재조회인가 (`isLoading && !isInitialLoading`) |
| `refetchReason?` | `RefetchReason` | 미기재 | 재조회 이유 — 재조회 중이 아니면 undefined. `"request"` 조회 조건(요청 키)이 바뀌어 새 결과를 기다린다 · `"background"` 같은 조건의 무효화·백그라운드 재조회. 서버 모드는 마지막으로 **정착한**(fetch 끝난) 요청 키와 지금 요청 키를 비교해 가른다. 클라이언트 모드는 늘 `"request"` 다. 콘텐츠 구역의 `dimWhileLoading: "request"` 가 이걸 본다. |
| `isError` | `boolean` | 해당 없음 (필수) | 마지막 조회가 실패했는가 — 실패는 렌더 중 throw 하지 않고 여기와 `error` 에 싣는다 |
| `error?` | `Error` | 미기재 | 마지막 조회의 오류. 실패가 아니면 undefined |
| `refetch` | `() => void` | 해당 없음 (필수) | 같은 조건으로 다시 조회한다 — 오류 UI 의 '다시 시도' 가 부른다. 클라이언트 모드에서 원본 상태를 주지 않으면 아무것도 하지 않는다. 조회 실패를 렌더 중 throw 하지 않는 이유: 상위 ErrorBoundary 가 테이블 트리를 파괴하면 리마운트가 캐시의 error 를 다시 읽어 즉시 재-throw 하므로 경계 리셋으로 복구가 안 된다. 에러는 `isError` · `error` 에 실어 보내고 레이아웃이 제자리에서 재시도 UI 를 그린다. |
| `mode` | `TableMode` | 해당 없음 (필수) | 어느 모드의 자료인가 — `"client"` 또는 `"server"` |

관련: [`TableResponseMeta`](api-kokotable.md#tableresponsemeta) · [`GroupsResult`](api-engine.md#groupsresult) · [`RefetchReason`](api-engine.md#refetchreason) · [`TableMode`](api-engine.md#tablemode)

### `TableDataOptions`

타입 · `packages/core/src/types/data.ts`

2층 데이터 훅의 기본 옵션 — 요청과, 서버 모드의 `queryFn` · `queryKey` 또는 클라이언트 모드의 원본 배열 `data` 를 받는다.

```ts
interface TableDataOptions<T extends RowData>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `request` | `TableRequest` | 해당 없음 (필수) | 데이터 조회에 사용할 요청. |
| `queryFn?` | `TableQueryFn<T>` | 미기재 | 서버 모드 |
| `queryKey?` | `readonly unknown[]` | 미기재 | 서버 어댑터의 조회 캐시 키. 코어 useTableData는 이 값을 읽지 않는다. |
| `data?` | `T[]` | 미기재 | 클라이언트 모드 원본 배열 |
| `mode?` | `TableMode` | 미기재 | 클라이언트·서버 데이터 처리 모드. |
| `enabled?` | `boolean` | 미기재 | 서버 어댑터의 자동 조회 여부. 코어 클라이언트 계산에는 적용되지 않는다. |
| `staleTime?` | `number` | 미기재 | 서버 어댑터의 캐시 신선도(ms). 코어 useTableData는 이 값을 읽지 않는다. |

관련: [`TableRequest`](api-kokotable.md#tablerequest) · [`TableMode`](api-engine.md#tablemode)

### `TableExport`

타입 · `packages/core/src/addons/exportData.ts`

`useTableExport` 가 돌려주는 내보내기 도구 묶음이다 — 데이터 추출·CSV 만들기·행 포맷·어댑터를 표에 묶어 준다.

```ts
interface TableExport<T extends RowData>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `getData` | `(options?: ExtractTableDataOptions<T>) => ExtractedTableData<T>` | 해당 없음 (필수) | 행·컬럼 추출 — 기본은 보이는 컬럼 + 현재 행 모델 |
| `getSelectedData` | `(options?: Omit<ExtractTableDataOptions<T>, "selectedRows">) => ExtractedTableData<T>` | 해당 없음 (필수) | 선택된 행만 — 다른 쪽에서 고른 행까지(선택 바의 수와 같은 행). 고른 행이 없으면 `getData()` 와 같다 |
| `toCsv` | `(data?: ExtractedTableData<T>, options?: CsvOptions) => string` | 해당 없음 (필수) | CSV 문자열. `data` 미지정이면 `getData()`. 훅의 `formatters` 가 기본으로 들어간다 |
| `formatRow` | `(row: T, data: ExtractedTableData<T>) => string[]` | 해당 없음 (필수) | 행 하나를 문자열 배열로 — 훅의 `formatters` 로 포맷한다 (XLSX/PDF 어댑터용) |
| `adapter` | `ExportAdapter<T>` | 해당 없음 (필수) | 주입된 어댑터 (없으면 빈 객체) |
| `formatters` | `Registry<ExportFormatterDef>` | 해당 없음 (필수) | 이 훅이 쓰는 포맷터 레지스트리 |

관련: [`ExtractTableDataOptions`](api-engine.md#extracttabledataoptions) · [`ExtractedTableData`](api-engine.md#extractedtabledata) · [`CsvOptions`](api-engine.md#csvoptions) · [`ExportAdapter`](api-engine.md#exportadapter) · [`Registry`](api-engine.md#registry) · [`ExportFormatterDef`](api-kokotable.md#exportformatterdef)

### `TableMode`

타입 · `packages/core/src/types/data.ts`

`"server"` — 요청을 그대로 서버에 보낸다 (필터/정렬/페이지 전부 서버 계산).
`"client"` — 메모리 배열에 같은 요청을 적용한다.
미지정이면 `queryFn` 유무로 판단한다.

```ts
type TableMode = "client" | "server";
```

### `TableSearch`

타입 · `packages/core/src/state/search.ts`

1층 — 검색 상태. **테이블 인스턴스가 없어도 동작한다.**

`FilterSource` 를 직접 만족하므로 `<FilterArea source={search} />` 가
테이블 없이 그대로 붙는다.

`PaginationSource` 는 **만족하지 않는다** — 총 건수는 2층(`TableData`)만 안다.
페이지네이션 UI 에는 `paginationSource(search, data)` 로 둘을 합쳐 넘긴다.

```ts
interface TableSearch<T extends RowData> extends FilterSource
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `columns` | `TableColumnDefs<T>` | 해당 없음 (필수) | 표의 열 정의 목록. |
| `searchMode` | `SearchMode` | 해당 없음 (필수) | 검색 방식 — 렌더러가 검색 버튼을 그릴지, 입력을 바로 조회에 잇는지 정한다 |
| `draft` | `SearchState` | 해당 없음 (필수) | 편집 중인 조건 (검색 버튼 누르기 전) |
| `params` | `SearchState` | 해당 없음 (필수) | 적용된 조건 — 실제 조회에 쓰이는 값 |
| `initialParams` | `SearchState` | 해당 없음 (필수) | 마운트 시점의 조건. `reset()` 의 목적지 |
| `operators` | `Readonly<Record<string, FilterOperator>>` | 해당 없음 (필수) | 적용된 연산자 맵 (= `params.columnFilterFns` 에 컬럼 기본값을 덧댄 것). 컬럼이 나중에 추가돼도 기본값이 비지 않도록 파생값을 밑에 깔아 둔다. |
| `draftOperators` | `Readonly<Record<string, FilterOperator>>` | 해당 없음 (필수) | 편집 중인 연산자 맵 — 필터 UI 는 이걸 본다 |
| `setFilter` | `<V = unknown>(id: string, value: V \| undefined) => void` | 해당 없음 (필수) | 편집 중인 열 필터 값을 바꾼다. |
| `setOperator` | `(id: string, operator: FilterOperator) => void` | 해당 없음 (필수) | 편집 중인 열의 필터 연산자를 바꾼다. |
| `setGlobalFilter` | `(value: string) => void` | 해당 없음 (필수) | 편집 중인 전체 검색어를 바꾼다. |
| `setSorting` | `(sorting: SortEntry[]) => void` | 해당 없음 (필수) | 정렬 조건을 바꾼다. |
| `setGrouping` | `(grouping: string[]) => void` | 해당 없음 (필수) | 그룹 기준 열을 바꾼다. |
| `setGroupingTransform` | `(id: string, transform: GroupingTransform \| null) => void` | 해당 없음 (필수) | 열의 묶는 단위를 바꾼다 — `null` 은 열의 기본으로 되돌리기(기본 단위가 없는 열은 원래 값으로 묶기) |
| `groupingTransforms` | `Readonly<Record<string, GroupingTransform>>` | 해당 없음 (필수) | 열마다 지금 쓰는 묶는 단위 — 사용자 선택 위에 열 기본값을 덧댄 것 |
| `setGroupingCascade?` | `(id: string, mode: CascadeGrouping) => void` | 미기재 | 통합 열의 그룹 방식을 바꾼다(`"levels"` · `"leaf"`). |
| `groupingCascade?` | `Readonly<Record<string, CascadeGrouping>>` | 미기재 | 통합 열마다 지금 쓰는 그룹 방식 — 열 기본값(`group: { cascade }`) 위에 사용자 선택을 덧댄 것. 없는 열은 `"levels"` |
| `groupLabelOf?` | `LabelResolver` | 미기재 | 그룹 값 → 라벨. 통합 열을 단계 필드로 펴 묶은 그룹도 선택지 라벨로("경상북도 / 안동시") 보인다. |
| `setPagination` | `(pagination: Pagination) => void` | 해당 없음 (필수) | 쪽 번호와 쪽당 행 수를 바꾼다. |
| `setPageIndex` | `(pageIndex: number) => void` | 해당 없음 (필수) | 페이지 이동 — 검색 버튼을 거치지 않고 즉시 반영된다 |
| `setPageSize` | `(pageSize: number) => void` | 해당 없음 (필수) | 페이지 크기 변경 — 첫 페이지로 되돌린다 |
| `setDraft` | `(updater: SearchState \| ((prev: SearchState) => SearchState)) => void` | 해당 없음 (필수) | 검색 초안을 새 상태 또는 갱신 함수로 바꾼다. |
| `setParams` | `(params: SearchState) => void` | 해당 없음 (필수) | draft 를 건너뛰고 즉시 적용 (정렬·페이지 이동처럼 버튼이 없는 조작). draft 도 같은 값이 된다 |
| `patchParams` | `(partial: Partial<SearchState>) => void` | 해당 없음 (필수) | 부분 상태를 **현재 params 와 병합**해 즉시 적용한다 (`setParams` 의 부분 버전). `columnFilterFns` 는 얕게 병합한다 — 한 컬럼의 연산자만 바꿔도 나머지 맵이 살아 있다. 표 트리 밖에서도 이 메서드로 적용 조건을 부분 변경할 수 있다. |
| `patchImmediate` | `(partial: SearchStatePatch \| ((state: SearchState) => SearchStatePatch)) => void` | 해당 없음 (필수) | 준 칸만 **바로 적용**하고 나머지 draft(아직 검색하지 않은 필터 입력·전역 검색 글자)는 둔다 — 정렬·페이지처럼 버튼 없는 조작(식 열 카드·집계)이 쓴다. `patchParams` 는 draft 까지 params 로 맞춘다. 준 칸은 params 와 draft 에 같이 들어간다(그래서 그 칸 때문에 `isDirty` 가 튀지 않는다). `columnFilterFns` 는 얕게 병합하고 값이 `undefined` 인 키는 지운다. 함수를 주면 params 와 draft 에 **따로** 불러 각자의 값을 받는다 — 한 컬럼의 필터만 지우는 것처럼, 미적용 입력을 그대로 두고 한 칸만 고칠 때 쓴다. |
| `patchDraft` | `(partial: Partial<SearchState>) => void` | 해당 없음 (필수) | 부분 상태를 현재 draft 와 병합한다 (`setDraft` 의 부분 버전). 적용은 `apply()` 가 한다 |
| `apply` | `() => void` | 해당 없음 (필수) | draft → params. 대기 중인 debounce 타이머가 있으면 취소하고 **즉시** 적용한다. |
| `pendingApply` | `boolean` | 해당 없음 (필수) | debounce 대기 중 (`applyOnChange` + `debounceMs`) — 입력 끝에 스피너를 그리는 용도. `apply()` · `reset()` · 언마운트가 대기를 취소한다. |
| `reset` | `() => void` | 해당 없음 (필수) | initialParams 로 복원. 연산자 오버라이드도 함께 비운다 |
| `isDirty` | `boolean` | 해당 없음 (필수) | draft ≠ params (미적용 변경 존재) |
| `request` | `TableRequest` | 해당 없음 (필수) | `params` + `operators` → 서버 요청 본문 |
| `getFilterFields` | `() => FilterField[]` | 해당 없음 (필수) | 입력에 표시할 필터 필드 목록을 반환한다. |

관련: [`FilterSource`](api-engine.md#filtersource) · [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) · [`SearchState`](api-engine.md#searchstate) · [`FilterOperator`](api-kokotable.md#filteroperator) · [`SortEntry`](api-engine.md#sortentry) · [`GroupingTransform`](api-engine.md#groupingtransform) · [`CascadeGrouping`](api-engine.md#cascadegrouping) · [`LabelResolver`](api-engine.md#labelresolver) · [`Pagination`](api-engine.md#pagination) · [`SearchStatePatch`](api-engine.md#searchstatepatch) · [`TableRequest`](api-kokotable.md#tablerequest) · [`FilterField`](api-engine.md#filterfield)

### `TableSearchOptions`

타입 · `packages/core/src/state/search.ts`

`useTableSearch` 의 옵션 — 열 정의, 초기 검색 상태 · 연산자, 검색 방식(버튼 · 자동)과 지연, 적용 직후 콜백을 받는다.

```ts
interface TableSearchOptions<T extends RowData>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `columns` | `TableColumnDefs<T>` | 해당 없음 (필수) | 표의 열 정의 목록. |
| `initial?` | `Partial<SearchState>` | 미기재 | 처음 적용할 검색 상태의 부분 값. |
| `initialOperators?` | `Record<string, FilterOperator>` | 미기재 | 컬럼 기본 연산자를 덮어쓸 초기값 |
| `onApply?` | `(params: SearchState) => void` | 미기재 | `apply()` 직후 호출 — URL 히스토리 push 등 |
| `searchMode?` | `SearchMode` | 미기재 | 검색 방식. `"button"`(기본, 앱은 `<KokoProvider defaults={{ apply }}>` 로 바꾼다) 은 필터·전역검색이 draft 에만 쌓이고 `apply()`(검색 버튼·Enter) 를 눌러야 조회한다. `"auto"` 는 값이 바뀔 때마다 `debounceMs` 뒤 자동으로 조회한다. 컬럼 단위 `filter.applyOnChange` 는 button 모드에서 특정 컬럼만 자동으로 두는 예외이며 보통 필요 없다. |
| `debounceMs?` | `number` | 미기재 | 즉시 조회(auto 모드 · `applyOnChange` 컬럼 · `globalFilterApplyOnChange`) 의 기본 지연(ms). 미지정이면 auto 모드는 내장 300(앱은 `<KokoProvider defaults={{ debounceMs }}>`), button 모드의 `applyOnChange` 컬럼은 0(즉시). 마지막 입력 뒤 이 시간이 지나야 `apply()` 가 나간다. 컬럼의 `filter.debounceMs` 가 우선한다. 기본 0 = 즉시. 대기 중에는 `TableSearch.pendingApply` 가 true 다. |
| `globalFilterApplyOnChange?` | `boolean` | 미기재 | `setGlobalFilter` 도 값 변경 즉시(`debounceMs` 뒤) 조회한다. 기본은 `searchMode === "auto"` — 전역검색은 Enter/검색 버튼으로 적용하는 것이 기본이다. |
| `alwaysSendAggregation?` | `boolean` | 미기재 | 그룹핑이 없을 때도 `request.aggregation` 을 싣는다 (기본 false). 코어 기본은 "그룹핑할 때만" 이다 — 서버 `aggregation` 은 그룹 노드의 `aggregates` 를 만드는 값이라 그룹이 없으면 쓸 곳이 없다. 그룹핑 없이도 집계 명세를 요구하는 서버에 연결할 때 사용한다. |
| `infinite?` | `boolean` | 미기재 | 무한 스크롤 표인가 — 묶지 않은 동안 쪽 번호를 0 으로 둔다. |
| `globalFilterFields?` | `string[]` | 미기재 | 전역 검색 대상 열. 검색어가 있을 때만 `request.globalFilterFields` 로 싣는다. 미지정이면 선언한 글자 열(`defaultGlobalFilterFields`) — 클라이언트 엔진의 기본값과 같은 규칙. |

관련: [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) · [`SearchState`](api-engine.md#searchstate) · [`FilterOperator`](api-kokotable.md#filteroperator)

### `TextFilterValue`

타입 · `packages/core/src/filters/kinds/text.ts`

문자열 하나(논리식 포함). `empty` 계열은 방향 boolean

```ts
type TextFilterValue = string | boolean;
```

### `TextLogicError`

클래스 · `packages/core/src/filters/text.ts`

텍스트 논리식 문법 위반 — 서버 `TextLogicValue.parse` 의 `ValueError` 와 같은 자리 · 같은 문구다.
`message` 는 사유만 담는다. 열 이름을 붙인 화면용 오류는 `runClientQuery` 가 `FilterValueError` 로 감싼다.

```ts
class TextLogicError
```

### `TextLogicTerm`

타입 · `packages/core/src/filters/text.ts`

텍스트 논리식의 항 하나 — 찾을 글(`text`)과 부정(`¬`) 여부.

```ts
interface TextLogicTerm
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `text` | `string` | 해당 없음 (필수) | 비교에 사용할 검색 문자열. |
| `not` | `boolean` | 해당 없음 (필수) | 검색 결과를 부정할지 여부. |

### `TextOperator`

타입 · `packages/core/src/filters/operators.ts`

필터 연산자 — 백엔드 `servers/python/src/kokotable_server/request.py` 와 1:1 대응한다.

새 연산자는 프론트와 서버에 함께 추가한다.

```ts
type TextOperator =
  | "equals" | "notEquals"
  | "lessThan" | "lessThanOrEqualTo" | "greaterThan" | "greaterThanOrEqualTo"
  | "contains" | "notContains" | "startsWith" | "endsWith"
  | "fuzzy" | "empty" | "notEmpty";
```

### `TextProps`

타입 · `packages/core/src/columns/props.ts`

`text` 열의 props — 공통 칸(`ColumnProps`)을 글자 열로 좁힌 것이다.

```ts
type TextProps<T extends RowData, K extends string = string> = ColumnProps<T, K, ValueOfKey<T, K>, "text">;
```

관련: [`ColumnProps`](api-engine.md#columnprops) · [`ValueOfKey`](api-engine.md#valueofkey)

### `ToggleSortOptions`

타입 · `packages/core/src/sorting/types.ts`

`SortSource.toggleSort` 의 옵션 — 방향 고정(`desc`)과 다중 정렬(`multi`)을 정한다.

```ts
interface ToggleSortOptions
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `desc?` | `boolean` | 미기재 | 명시하면 그 방향으로 고정, 없으면 asc -> desc -> 해제 순환 |
| `multi?` | `boolean` | 미기재 | 기존 정렬을 유지한 채 추가한다. 이미 정렬 중인 열이면 순서를 지키고 방향만 바꾼다 |

### `TransformedValue`

타입 · `packages/core/src/pivot/transforms.ts`

`applyTransform` 의 결과 — 묶음 키가 되는 변환 값과 축 헤더에 보일 라벨.

```ts
interface TransformedValue
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `unknown` | 해당 없음 (필수) | 그룹 키가 되는 값 |
| `label` | `string` | 해당 없음 (필수) | 변환한 축 값의 표시 문자열. |

### `UnregisteredFilterSpec`

타입 · `packages/core/src/filters/filterKind.ts`

등록되지 않은 kind 객체를 **인라인**으로 쓸 때 — 좁힐 근거가 없으므로 연산자·기본값을 여기서 줄 수 없다.
연산자·기본값을 주려면 (1) `FilterKindRegistry` 를 병합하거나 (2) `filterSpec(kind, spec)` /
`ColumnBuilder.setFilter({ kind, … })` 처럼 kind 가 제네릭 인자로 잡히는 자리를 쓴다(`CheckedFilterSpec`).
(TS 는 객체 리터럴 안에서 한 속성의 타입을 다른 속성의 값으로 좁히지 못한다 — 등록이 그 대체다.)

```ts
interface UnregisteredFilterSpec extends FilterSpecCommon<any>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `kind` | `AnyFilterKind` | 해당 없음 (필수) | 등록 없이 직접 전달한 필터 kind. |
| `operators?` | `never` | 미기재 | 직접 전달한 kind에서 이 속성은 허용되지 않는다. |
| `defaultOperator?` | `never` | 미기재 | 직접 전달한 kind에서 이 속성은 허용되지 않는다. |
| `defaultValue?` | `never` | 미기재 | 직접 전달한 kind에서 이 속성은 허용되지 않는다. |
| `render?` | `FilterRender<any> \| undefined` | 미기재 | 커스텀 입력. 지정하면 kind.editor·variant 기본 렌더러보다 우선한다 |
| `hidden?` | `boolean \| undefined` | 미기재 | 필터 UI 에서 완전히 제외 |
| `detail?` | `boolean \| undefined` | 미기재 | **사용 비권장.** 입력해도 무시됨. 배치는 `layout` 을 쓴다. |
| `layout?` | `FilterLayout \| undefined` | 미기재 | 배치 — `"compact"`(요약 한 줄 + 팝오버 편집) / `"inline"`. 미지정이면 렌더러 기본 |
| `allowEmpty?` | `boolean \| undefined` | 미기재 | 선택·다중선택 입력에 "(비어 있음)" 선택지를 둘지 (기본 false — nullable 컬럼에서 켠다) |
| `applyOnChange?` | `boolean \| undefined` | 미기재 | 값 변경 즉시 조회 |
| `debounceMs?` | `number \| undefined` | 미기재 | `applyOnChange` 의 지연(ms) |
| `variant?` | `FilterVariant \| undefined` | 미기재 | 입력 UI 힌트. kind 가 있으면 **editor 선택에만** 쓰인다 (enum kind 의 select/multiSelect 구분 등). 없으면 지금의 variant 경로(연산자 후보·판정의 근거). |

관련: [`FilterSpecCommon`](api-engine.md#filterspeccommon) · [`AnyFilterKind`](api-engine.md#anyfilterkind) · [`FilterRender`](api-engine.md#filterrender) · [`FilterLayout`](api-engine.md#filterlayout) · [`FilterVariant`](api-kokotable.md#filtervariant)

### `UrlSync`

타입 · `packages/core/src/state/useUrlSync.ts`

`useUrlSync` 가 돌려주는 값이다 — 지금 조건이 담긴 공유 URL 과 그것을 클립보드에 복사하는 함수.

```ts
interface UrlSync
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `shareUrl` | `string` | 해당 없음 (필수) | 현재 조건이 담긴 공유용 URL |
| `copyShareUrl` | `() => Promise<boolean>` | 해당 없음 (필수) | 클립보드 복사 — 실패하면 false |

### `UseGroupingOptions`

타입 · `packages/core/src/grouping/useGrouping.ts`

`useGrouping` 의 옵션이다 — 묶을 행·그룹 컬럼·집계 명세·정렬과 처음 펼침 여부를 정한다.

```ts
interface UseGroupingOptions<T extends RowData>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `rows` | `T[]` | 해당 없음 (필수) | 처리할 원본 행 목록. |
| `columns?` | `TableColumnDefs<T>` | 미기재 | 표의 열 정의 목록. |
| `grouping` | `string[]` | 해당 없음 (필수) | 상위 → 하위 순서의 그룹 컬럼. 비어 있으면 그룹핑을 하지 않는다 |
| `aggregation?` | `AggregationSpec` | 미기재 | 열 ID별 집계 함수 명세. |
| `aggregations?` | `Registry<AggregationDef>` | 미기재 | 집계 레지스트리 — 미지정 시 전역 `aggregations`. mui 는 `useAggregations()`(Provider) 결과를 넘긴다 |
| `labelOf?` | `(columnId: string, value: unknown) => string \| undefined` | 미기재 | 그룹 열 ID와 값으로 표시 이름을 구한다. |
| `sorting?` | `SortEntry[]` | 미기재 | 요청의 정렬 — 그룹 열을 내림차순 정렬하면 그 레벨의 그룹도 내림차순 |
| `totalCount?` | `number` | 미기재 | 점유율 집계의 분모 — 쪽으로 자른 행을 묶을 때 거른 전체 건수. 미지정 시 `rows.length` |
| `transforms?` | `GroupingTransforms` | 미기재 | 열 id → 묶는 단위 (요청 `groupingTransforms`) |
| `initialExpanded?` | `boolean` | 미기재 | 마운트 시 전부 펼침 |
| `initialExpandDepth?` | `number` | 미기재 | 마운트 시 이 깊이까지 펼침(1 = 맨 위 묶음만) — 주면 `initialExpanded` 보다 우선한다. 서버 묶기와 같은 뜻 |
| `includeLeaves?` | `boolean` | `true` | 평탄화 결과에 말단 데이터 행을 포함할지 여부. |
| `batchSize?` | `number` | 미기재 | 펼친 그룹에 한 번에 보일 하위(하위 그룹이나 행) 수 — 넘으면 "더 보기"로 이만큼씩 더 보인다. 서버 그룹핑의 배치와 같은 뜻이다. 미지정이면 모두 보인다 |

관련: [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) · [`AggregationSpec`](api-engine.md#aggregationspec) · [`Registry`](api-engine.md#registry) · [`AggregationDef`](api-kokotable.md#aggregationdef) · [`SortEntry`](api-engine.md#sortentry) · [`GroupingTransforms`](api-engine.md#groupingtransforms)

### `UsePresetsOptions`

타입 · `packages/core/src/addons/usePresets.ts`

`usePresets` 의 옵션이다 — 표 식별자·저장소·적용할 표와 density, 기본 프리셋 자동 적용 여부를 정한다.

```ts
interface UsePresetsOptions<T extends RowData>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `table?` | `KokoTableInstance<T> \| DataTable<T>` | 미기재 | `useKokoTable` 이 준 표 — `extractCurrent` / `apply` 가 이 표의 상태를 읽고 쓰고, 프리셋은 표의 `key` 로 묶여 저장된다 |
| `store` | `PresetStore` | 해당 없음 (필수) | 프리셋을 읽고 쓰는 저장소. |
| `density?` | `PresetDensity` | 미기재 | 표에 없는 density 상태 — 저장 시 실리고 적용 시 `setDensity` 로 돌아온다 |
| `pivot?` | `PivotSpec` | 미기재 | 지금 `usePivot` 에 준 명세 — 저장 시 실리고, 피벗이 든 프리셋을 적용하면 `setPivot` 으로 돌아온다 |
| `pivotOnly?` | `boolean` | 미기재 | 검색 조건과 열 설정을 건드리지 않고 피벗만 저장 · 적용 · 비교한다. |
| `setPivot?` | `(spec: PivotSpec) => void` | 미기재 | 프리셋의 피벗 명세를 받을 곳(보통 `usePivot` 에 넘기는 상태의 setter) |
| `setDensity?` | `(density: PresetDensity) => void` | 미기재 | 프리셋의 밀도를 화면에 적용할 콜백. |
| `autoApplyDefault?` | `boolean` | 미기재 | 첫 목록 로드 때 기본 프리셋을 자동 적용한다 (마운트 이후라 첫 조회가 한 번 더 나간다) |
| `onApply?` | `(preset: TablePreset) => void` | 미기재 | `table` 없이 쓰거나 적용 뒤 추가 작업이 필요할 때 — `apply(id)` 직후 불린다 |
| `onError?` | `(error: unknown) => void` | 미기재 | 저장소 작업이 실패했을 때 호출한다. |

관련: [`KokoTableInstance`](api-kokotable.md#kokotableinstance) · [`DataTable`](api-engine.md#datatable) · [`PresetStore`](api-kokotable.md#presetstore) · [`PresetDensity`](api-engine.md#presetdensity) · [`PivotSpec`](api-kokotable.md#pivotspec) · [`TablePreset`](api-kokotable.md#tablepreset)

### `UseSearchHistoryOptions`

타입 · `packages/core/src/state/useSearchHistory.ts`

`useSearchHistory` 의 옵션이다 — 보관할 이력의 최대 수를 정한다.

```ts
interface UseSearchHistoryOptions
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `limit?` | `number` | `50` | 보관할 최대 항목 수 |
| `enabled?` | `boolean` | `true` | 끄면 아무것도 기록하지 않는다 — 훅은 조건 없이 불러야 하므로 정의에서 이력을 끈 표가 쓴다 |

### `UseTableDataOptions`

타입 · `packages/core/src/hooks/useTableData.ts`

`useTableData` 의 옵션이다 — 요청·원본 행과 함께 클라이언트 모드 필터링에 쓸 컬럼·조회 상태·묶은 열을 받는다.

```ts
interface UseTableDataOptions<T extends RowData> extends TableDataOptions<T>, ClientQueryOptions<T>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `columns` | `TableColumnDefs<T>` | 해당 없음 (필수) | 클라이언트 모드 필터링에 쓸 컬럼 정의 |
| `status?` | `ClientTableStatus` | 미기재 | 원본 배열의 조회 상태 — `ClientTableStatus` 참고 |
| `grouping?` | `string[]` | 미기재 | 묶은 열(상위 → 하위). 비어 있지 않으면 서버처럼 **맨 위 그룹**으로 쪽을 나눈다 — `rows` 는 이 쪽에 든 그룹들의 행 전부, `total` 은 맨 위 그룹 수, `meta.row_count` 는 거른 행 수. |
| `request` | `TableRequest` | 해당 없음 (필수) | 데이터 조회에 사용할 요청. |
| `queryFn?` | `TableQueryFn<T> \| undefined` | 미기재 | 서버 모드 |
| `queryKey?` | `readonly unknown[] \| undefined` | 미기재 | 서버 어댑터의 조회 캐시 키. 코어 useTableData는 이 값을 읽지 않는다. |
| `data?` | `T[] \| undefined` | 미기재 | 클라이언트 모드 원본 배열 |
| `mode?` | `TableMode \| undefined` | 미기재 | 클라이언트·서버 데이터 처리 모드. |
| `enabled?` | `boolean \| undefined` | 미기재 | 서버 어댑터의 자동 조회 여부. 코어 클라이언트 계산에는 적용되지 않는다. |
| `staleTime?` | `number \| undefined` | 미기재 | 서버 어댑터의 캐시 신선도(ms). 코어 useTableData는 이 값을 읽지 않는다. |
| `globalFilterFields?` | `string[] \| undefined` | 미기재 | globalFilter 대상 필드. 미지정이면 **선언된 텍스트 계열 컬럼**의 경로를 쓴다 (`defaultGlobalFilterFields` — enum/select 포함, number/date/boolean/ 관계·선형 제외). 서버는 모델의 varchar/text/enum 컬럼과 FK 대상 테이블의 텍스트 컬럼을 자동 탐색하므로(`GlobalFilterMixin._collect_auto_columns`), 화면에 선언하지 않은 컬럼까지 훑는다. 클라이언트는 선언된 컬럼만 볼 수 있어 이 지점만은 완전한 동치가 불가능하다 — 필요하면 여기에 명시적으로 넘긴다. |
| `now?` | `Date \| undefined` | 미기재 | 상대 기간(`inPeriod`) 해석 기준 시각. 테스트에서 고정한다 |

관련: [`TableDataOptions`](api-engine.md#tabledataoptions) · [`ClientQueryOptions`](api-engine.md#clientqueryoptions) · [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) · [`TableRequest`](api-kokotable.md#tablerequest) · [`TableMode`](api-engine.md#tablemode)

### `UseTableExportOptions`

타입 · `packages/core/src/addons/exportData.ts`

`useTableExport` 의 세 번째 인자다 — 값 포맷터를 바꿀 때 쓴다(없으면 전역 `exportFormatters`).

```ts
interface UseTableExportOptions
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `formatters?` | `ExportFormatters` | 미기재 | 포맷터 레지스트리 또는 정의 배열. mui 는 `useExportFormatters()` 결과를 넣는다 |

관련: [`ExportFormatters`](api-engine.md#exportformatters)

### `UseUrlSyncOptions`

타입 · `packages/core/src/state/useUrlSync.ts`

`useUrlSync` 의 옵션이다 — 켜고 끄기·파라미터 이름·popstate 복원의 폴백 디코더와 정규화 옵션을 정한다.

```ts
interface UseUrlSyncOptions
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `enabled?` | `boolean` | `true` | URL 동기화를 켠다 — false 면 URL 을 쓰지도 읽지도 않는다 |
| `paramKey?` | `string` | `"tp"` | 검색 조건을 싣는 URL 파라미터 이름 |
| `fallback?` | `UrlSearchStateFallback` | 미기재 | popstate 복원 시 koko 인코딩으로 안 읽히면 쓰는 폴백 디코더. 쓰기는 항상 `paramKey` 로만 |
| `sanitize?` | `SanitizeSearchStateOptions` | 미기재 | popstate 복원 값의 정규화 옵션 (`readUrlSearchState({ sanitize })` 와 같다). 컬럼은 `search.columns` 를 쓴다 |

관련: [`SanitizeSearchStateOptions`](api-engine.md#sanitizesearchstateoptions)

### `VALUELESS_OPERATORS`

값 · `packages/core/src/filters/operators.ts`

값을 소비하지 않는 연산자 — 입력창을 그리지 않는다 (백엔드 VALUELESS_OPERATORS 대응).

`hasChild`/`hasNotChild` 도 여기 든다. 서버는 `value None` 인 필터를 통째로
건너뛰므로 항목은 있어야 하고 값은 `true` 로 실린다 — 목록에서 빠져 있으면
`useTableSearch.normalizeFilters` 가 "미입력" 으로 지워 훅 경로에서 걸리지 않았다.

```ts
const VALUELESS_OPERATORS: readonly ["empty", "notEmpty", "isEmpty", "hasChild", "hasNotChild"]
```

### `ValueOfKey`

타입 · `packages/core/src/types/column.ts`

행 타입 `T` 에서 키 `K` 의 값 타입. **점 경로도 푼다**. 어느 쪽도 아니면 `unknown`.
`defineColumns` 가 `key` 로 셀 값 타입을 정하는 데 쓴다.

```ts
type ValueOfKey<T, K extends string> =
  K extends keyof T ? T[K]
    : K extends `${infer Head}.${infer Rest}`
      ? Head extends keyof T ? ValueOfKey<NonNullable<T[Head]>, Rest> : unknown
      : unknown;
```

### `ValuelessOperator`

타입 · `packages/core/src/filters/operators.ts`

값을 받지 않는 연산자 — `empty` · `notEmpty` · `isEmpty` · `hasChild` · `hasNotChild`. 값은 `true` 로 실린다

```ts
type ValuelessOperator = (typeof VALUELESS_OPERATORS)[number];
```

### `VirtualColumnSpec`

타입 · `packages/core/src/formulaColumns/types.ts`

식 열 하나의 정의 — 서버(클라이언트 모드는 표 엔진)가 평가할 식 `expr`(필드는 `{key}` 꼴)과 값 타입. 요청 `virtualColumns` 에 슬롯 이름을 키로 실린다.
`type` 을 빼면 `"number"` 로 본다.

```ts
interface VirtualColumnSpec
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `expr` | `string` | 해당 없음 (필수) | 식 열의 계산식 또는 문자열 템플릿. |
| `type?` | `"number" \| "string" \| "boolean"` | 미기재 | 식 열 결과의 값 타입. |

### `VisibilitySpec`

타입 · `packages/core/src/columns/ColumnBuilder.ts`

열의 `visibility` 칸(= `setVisibility`) — 표(`column`)와 필터 구역(`filter`)에서의 표시를 따로 정한다.
부를 때마다 통째로 정하고, `column: "never"` 면 필터도 기본으로 숨는다.

```ts
interface VisibilitySpec
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column?` | `ColumnVisibility` | 미기재 | 표에서의 표시. `"hidden"` 은 기본 숨김(토글로 켤 수 있다), `"never"` 는 영구 숨김. 기본 `"visible"` |
| `filter?` | `FilterVisibility` | 미기재 | 필터 구역에서의 표시. 기본 `"visible"` — 단 `column: "never"` 면 기본이 `"hidden"` 이다(고스트 필터 방지). `never` 인데 필터만 남기려면 `filter: "visible"` 을 명시한다 |

관련: [`ColumnVisibility`](api-engine.md#columnvisibility) · [`FilterVisibility`](api-engine.md#filtervisibility)

### `WireRequestOptions`

타입 · `packages/core/src/server/wire.ts`

`toWireRequest` 의 옵션 — 서버로 보낼 본문을 만들 때 서버 집계를 가려낼 레지스트리.

```ts
interface WireRequestOptions
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `aggregations?` | `Registry<AggregationDef>` | 미기재 | 집계 레지스트리 — Provider 로 등록한 서버 집계(`server: true`)도 알아보게 넘긴다. 미지정 시 전역 `aggregations`. |
| `pageSize?` | `number` | 미기재 | 요청에 쪽이 없을 때의 쪽 크기 — 앱 기본값(`<KokoProvider defaults={{ pageSize }}>`)을 풀어 넘긴다. 기본 내장값 |

관련: [`Registry`](api-engine.md#registry) · [`AggregationDef`](api-kokotable.md#aggregationdef)

### `aggRenderOf`

함수 · `packages/core/src/columns/presets/composite.ts`

합성 집계 렌더러 읽기 — 없으면 `undefined`

```ts
function aggRenderOf(column: ColumnMetaSource): AggRenderFn | undefined
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column` | `ColumnMetaSource` | 해당 없음 (필수) | 속성은 [`ColumnMetaSource`](api-engine.md#columnmetasource) |

반환: `AggRenderFn \| undefined`

관련: [`ColumnMetaSource`](api-engine.md#columnmetasource) · [`AggRenderFn`](api-engine.md#aggrenderfn)

### `aggregateRows`

함수 · `packages/core/src/grouping/aggregate.ts`

행 묶음에 집계 명세를 적용한다

```ts
function aggregateRows<T>(rows: T[], spec: AggregationSpec, ctx?: AggregateContext, registry?: Registry<AggregationDef>, read?: (row: unknown, path: string) => unknown): AggregateResult
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `rows` | `T[]` | 해당 없음 (필수) | 처리할 원본 행 목록. |
| `spec` | `AggregationSpec` | 해당 없음 (필수) | 속성은 [`AggregationSpec`](api-engine.md#aggregationspec) |
| `ctx?` | `AggregateContext` | `{}` | 속성은 [`AggregateContext`](api-engine.md#aggregatecontext) |
| `registry?` | `Registry<AggregationDef>` | `aggregations` | 속성은 [`Registry`](api-engine.md#registry) |
| `read?` | `(row: unknown, path: string) => unknown` | `getValue` | 행에서 열 값을 읽는 함수. 계산 열을 집계하려면 `createRowValueReader(columns)`. 기본은 경로 읽기. |

반환: `AggregateResult`

관련: [`AggregationSpec`](api-engine.md#aggregationspec) · [`AggregateContext`](api-engine.md#aggregatecontext) · [`Registry`](api-engine.md#registry) · [`AggregationDef`](api-kokotable.md#aggregationdef) · [`AggregateResult`](api-engine.md#aggregateresult)

### `aggregateValues`

함수 · `packages/core/src/grouping/aggregate.ts`

값 배열 하나에 집계 함수 하나를 적용한다. 레지스트리에 없는 함수는 `null`

```ts
function aggregateValues(values: unknown[], fn: AggregationId, ctx?: AggregateContext, registry?: Registry<AggregationDef>): unknown
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `values` | `unknown[]` | 해당 없음 (필수) | 집계할 셀 값 목록. |
| `fn` | `AggregationId` | 해당 없음 (필수) | 속성은 [`AggregationId`](api-kokotable.md#aggregationid) |
| `ctx?` | `AggregateContext` | `{}` | 속성은 [`AggregateContext`](api-engine.md#aggregatecontext) |
| `registry?` | `Registry<AggregationDef>` | `aggregations` | 속성은 [`Registry`](api-engine.md#registry) |

반환: `unknown`

관련: [`AggregationId`](api-kokotable.md#aggregationid) · [`AggregateContext`](api-engine.md#aggregatecontext) · [`Registry`](api-engine.md#registry) · [`AggregationDef`](api-kokotable.md#aggregationdef)

### `aggregationKeysFor`

함수 · `packages/core/src/grouping/aggregate.ts`

`dataType` 에 뜨는 집계 키. `serverOnly` 면 서버가 계산할 수 있는 것만

```ts
function aggregationKeysFor(dataType: ColumnDataType | undefined, registry?: Registry<AggregationDef>, options?: { serverOnly?: boolean }): AggregationId[]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `dataType` | `ColumnDataType \| undefined` | 해당 없음 (필수) | 속성은 [`ColumnDataType`](api-engine.md#columndatatype) |
| `registry?` | `Registry<AggregationDef>` | `aggregations` | 속성은 [`Registry`](api-engine.md#registry) |
| `options?` | `{ serverOnly?: boolean }` | `{}` | serverOnly=true이면 서버 지원 집계만 반환한다. |

반환: `AggregationId[]`

관련: [`ColumnDataType`](api-engine.md#columndatatype) · [`Registry`](api-engine.md#registry) · [`AggregationDef`](api-kokotable.md#aggregationdef) · [`AggregationId`](api-kokotable.md#aggregationid)

### `aggregationLabel`

함수 · `packages/core/src/grouping/aggregate.ts`

라벨 하나 — 레지스트리에 없으면 id 그대로

```ts
function aggregationLabel(id: AggregationId, registry?: Registry<AggregationDef>, kind?: "label" | "shortLabel"): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `id` | `AggregationId` | 해당 없음 (필수) | 속성은 [`AggregationId`](api-kokotable.md#aggregationid) |
| `registry?` | `Registry<AggregationDef>` | `aggregations` | 속성은 [`Registry`](api-engine.md#registry) |
| `kind?` | `"label" \| "shortLabel"` | `"label"` | 일반 이름(label)과 짧은 이름(shortLabel) 중 선택. |

반환: `string`

관련: [`AggregationId`](api-kokotable.md#aggregationid) · [`Registry`](api-engine.md#registry) · [`AggregationDef`](api-kokotable.md#aggregationdef)

### `aggregationLabels`

함수 · `packages/core/src/grouping/aggregate.ts`

`{ id: label }` — `kind` 로 짧은 라벨을 고른다

```ts
function aggregationLabels(registry?: Registry<AggregationDef>, kind?: "label" | "shortLabel"): Record<AggregationId, string>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `registry?` | `Registry<AggregationDef>` | `aggregations` | 속성은 [`Registry`](api-engine.md#registry) |
| `kind?` | `"label" \| "shortLabel"` | `"label"` | 일반 이름(label)과 짧은 이름(shortLabel) 중 선택. |

반환: `Record<AggregationId, string>`

관련: [`Registry`](api-engine.md#registry) · [`AggregationDef`](api-kokotable.md#aggregationdef) · [`AggregationId`](api-kokotable.md#aggregationid)

### `aggregationOf`

함수 · `packages/core/src/columns/read.ts`

집계 선언 읽기 — `enableAgg` 의 세 상태(true / false / 미지정)와 함수 목록

```ts
function aggregationOf(column: ColumnMetaSource): ColumnAggregation
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column` | `ColumnMetaSource` | 해당 없음 (필수) | 속성은 [`ColumnMetaSource`](api-engine.md#columnmetasource) |

반환: `ColumnAggregation`

관련: [`ColumnMetaSource`](api-engine.md#columnmetasource) · [`ColumnAggregation`](api-engine.md#columnaggregation)

### `aggregations`

값 · `packages/core/src/grouping/aggregate.ts` · 안내: [집계와 합계 줄 › 서버 모드에서 쓰기](guides/aggregation.md#서버-모드에서-쓰기)

전역 기본 레지스트리. 내장 세트가 들어 있고, `aggregations.register(def)` 로 앱 전체에 추가한다.
화면 단위로 바꾸려면 `aggregations.with({ add: [...] })` 결과를 `groupRows`/`useGrouping`/칩에 넘긴다
(mui 는 `KokoProvider aggregations` 로 같은 일을 한다).

```ts
const aggregations: Registry<AggregationDef>
```

관련: [`Registry`](api-engine.md#registry) · [`AggregationDef`](api-kokotable.md#aggregationdef)

### `allGroupPaths`

함수 · `packages/core/src/grouping/groupRows.ts`

트리 전체의 경로 키 — expandAll 용

```ts
function allGroupPaths<T>(nodes: Array<GroupTreeNode<T>>): string[]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `nodes` | `Array<GroupTreeNode<T>>` | 해당 없음 (필수) | 그룹 트리의 노드 목록. |

반환: `string[]`

관련: [`GroupTreeNode`](api-engine.md#grouptreenode)

### `applyColumnFilters`

함수 · `packages/core/src/columnFilters/applyColumnFilters.ts`

컬럼 필터 적용 — 미입력 필터와 "전체" 선택은 건너뛴다. id `a|b` 는 두 경로 중 하나라도 맞으면 남긴다.
서버가 400 을 내는 값(텍스트 논리식 문법 위반)은 `FilterValueError` 를 던진다 — 행이 없어도 같다.

```ts
function applyColumnFilters<T extends RowData>(rows: T[], columns: TableColumnDefs<T>, request: TableRequest, ctx?: MatchContext): T[]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `rows` | `T[]` | 해당 없음 (필수) | 처리할 원본 행 목록. |
| `columns` | `TableColumnDefs<T>` | 해당 없음 (필수) | 속성은 [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) |
| `request` | `TableRequest` | 해당 없음 (필수) | 속성은 [`TableRequest`](api-kokotable.md#tablerequest) |
| `ctx?` | `MatchContext` | `{}` | 속성은 [`MatchContext`](api-engine.md#matchcontext) |

반환: `T[]`

관련: [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) · [`TableRequest`](api-kokotable.md#tablerequest) · [`MatchContext`](api-engine.md#matchcontext)

### `applyColumnProps`

함수 · `packages/core/src/columns/applyProps.ts`

공통 칸을 같은 이름 메서드에 정해진 순서로 넘긴다(④): `header` → 폭 → `visibility` → `options` → `filter` → `sort` →
`group` → `agg` → `custom` → `cell` → `edit` → `align`. 준 칸만 부른다.

`options` 가 `filter` 보다 먼저인 것은 선택지가 필터를 고르기로 바꾼 뒤 앱이 준 `filter.variant` 가 이기게 하려는 것이다.
팩을 만드는 사람은 기본값을 먼저 걸고 이것으로 앱의 props 를 얹는다.

```ts
function applyColumnProps<B extends ColumnBuilder<any, any, any>>(builder: B, props: CommonProps): B
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `builder` | `B` | 해당 없음 (필수) | 설정을 적용할 열 빌더. |
| `props` | `CommonProps` | 해당 없음 (필수) | 부품에 전달할 속성. |

반환: `B`

### `applyGlobalFilter`

함수 · `packages/core/src/globalFilter/applyGlobalFilter.ts`

globalFilter 적용 — 백엔드 fuzzy 와 같은 규칙(양쪽 공백 제거 + 소문자 부분일치).

```ts
function applyGlobalFilter<T extends RowData>(rows: T[], columns: TableColumnDefs<T>, request: TableRequest, options?: ClientQueryOptions<T>): T[]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `rows` | `T[]` | 해당 없음 (필수) | 처리할 원본 행 목록. |
| `columns` | `TableColumnDefs<T>` | 해당 없음 (필수) | 속성은 [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) |
| `request` | `TableRequest` | 해당 없음 (필수) | 속성은 [`TableRequest`](api-kokotable.md#tablerequest) |
| `options?` | `ClientQueryOptions<T>` | `{}` | 속성은 [`ClientQueryOptions`](api-engine.md#clientqueryoptions) |

반환: `T[]`

관련: [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) · [`TableRequest`](api-kokotable.md#tablerequest) · [`ClientQueryOptions`](api-engine.md#clientqueryoptions)

### `applyGroupingTransform`

함수 · `packages/core/src/grouping/transforms.ts`

원래 값에 묶는 단위를 씌운다 — 비었거나 읽을 수 없으면 `null`(빈 그룹).

```ts
function applyGroupingTransform(raw: unknown, transform: GroupingTransform): unknown
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `raw` | `unknown` | 해당 없음 (필수) | 원래 값. |
| `transform` | `GroupingTransform` | 해당 없음 (필수) | 묶는 단위. |

반환: `unknown`

관련: [`GroupingTransform`](api-engine.md#groupingtransform)

### `applyPagination`

함수 · `packages/core/src/pagination/paginateRows.ts`

요청의 `pagination` 으로 행을 자른다 — `paginateRows(rows, request.pagination)` 와 같다.

```ts
function applyPagination<T>(rows: T[], request: TableRequest): T[]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `rows` | `T[]` | 해당 없음 (필수) | 처리할 원본 행 목록. |
| `request` | `TableRequest` | 해당 없음 (필수) | 속성은 [`TableRequest`](api-kokotable.md#tablerequest) |

반환: `T[]`

관련: [`TableRequest`](api-kokotable.md#tablerequest)

### `applyPatch`

함수 · `packages/core/src/registry.ts`

항목 배열에 `RegistryPatch` 를 적용한 새 배열을 돌려준다 — 원본은 건드리지 않고, patch 가 없으면 원본 그대로다.

```ts
function applyPatch<Def extends { id: string }>(items: Def[], patch: RegistryPatch<Def> | undefined): Def[]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `items` | `Def[]` | 해당 없음 (필수) | 패치를 적용할 등록 항목 목록. |
| `patch` | `RegistryPatch<Def> \| undefined` | 해당 없음 (필수) | 속성은 [`RegistryPatch`](api-engine.md#registrypatch) |

반환: `Def[]`

관련: [`RegistryPatch`](api-engine.md#registrypatch)

### `applyPresetState`

함수 · `packages/core/src/addons/preset.ts`

프리셋 상태를 `DataTable` 에 적용한다.

- 검색 부분은 `table.search.setParams(완전한 상태)` 로 즉시 적용 (조회 트리거)
- 컬럼 UI 부분은 TanStack setter 로 즉시 적용 (시각 변경만)
- density 는 `handlers.setDensity` 가 있을 때만
- 피벗 명세는 `handlers.setPivot` 이 있고 `sanitizePivotSpec` 을 통과했을 때만

저장소에서 온 값이라 모양을 검사한다 — 검색 부분은 `sanitizeSearchState`, 컬럼 UI 는 맵·배열 모양이 맞는 것만
(표시는 boolean, 폭은 0 이상의 숫자, 순서·고정은 문자열), density 는 세 값 중 하나만. 틀린 부분은 건너뛴다.

```ts
function applyPresetState<T extends RowData>(table: DataTable<T>, preset: PresetState, handlers?: ApplyPresetHandlers): void
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `table` | `DataTable<T>` | 해당 없음 (필수) | 속성은 [`DataTable`](api-engine.md#datatable) |
| `preset` | `PresetState` | 해당 없음 (필수) | 속성은 [`PresetState`](api-engine.md#presetstate) |
| `handlers?` | `ApplyPresetHandlers` | `{}` | 속성은 [`ApplyPresetHandlers`](api-engine.md#applypresethandlers) |

관련: [`DataTable`](api-engine.md#datatable) · [`PresetState`](api-engine.md#presetstate) · [`ApplyPresetHandlers`](api-engine.md#applypresethandlers)

### `applySorting`

함수 · `packages/core/src/sorting/applySorting.ts`

정렬 — 빈 값은 방향과 상관없이 맨 뒤다. 서버(`sorting.py`)가 같은 규칙을 쓴다:
내림차순에서 빈 값이 앞이면 '최신순' 첫 쪽이 빈 행으로 찬다.
`sorting[].key` 가 있으면 그 필드로 정렬한다 (가상/통합 컬럼).
계산 열(앱이 `accessorFn` 으로 값을 만드는 열)은 `read` 가 그 함수로 값을 얻는다 — `createRowValueReader(columns)`.

```ts
function applySorting<T extends RowData>(rows: T[], request: TableRequest, read?: RowValueReader): T[]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `rows` | `T[]` | 해당 없음 (필수) | 처리할 원본 행 목록. |
| `request` | `TableRequest` | 해당 없음 (필수) | 속성은 [`TableRequest`](api-kokotable.md#tablerequest) |
| `read?` | `RowValueReader` | `getValue` | 행에서 열 값을 읽는 함수. 기본은 경로 읽기(`getValue`). |

반환: `T[]`

관련: [`TableRequest`](api-kokotable.md#tablerequest) · [`RowValueReader`](api-engine.md#rowvaluereader)

### `applyTransform`

함수 · `packages/core/src/pivot/transforms.ts`

값 하나에 변환을 적용한다

```ts
function applyTransform(raw: unknown, transform: ColumnTransform): TransformedValue
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `raw` | `unknown` | 해당 없음 (필수) | 변환 전의 원본 축 값. |
| `transform` | `ColumnTransform` | 해당 없음 (필수) | 속성은 [`ColumnTransform`](api-engine.md#columntransform) |

반환: `TransformedValue`

관련: [`ColumnTransform`](api-engine.md#columntransform) · [`TransformedValue`](api-engine.md#transformedvalue)

### `axisKeyOf`

함수 · `packages/core/src/pivot/runClientPivot.ts`

축 명세의 키 — `alias` 가 있으면 그것, 변환이 없으면 `source`, 있으면 `source_transform`.

```ts
function axisKeyOf(spec: PivotColumnSpec): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `spec` | `PivotColumnSpec` | 해당 없음 (필수) | 속성은 [`PivotColumnSpec`](api-kokotable.md#pivotcolumnspec) |

반환: `string`

관련: [`PivotColumnSpec`](api-kokotable.md#pivotcolumnspec)

### `booleanKind`

값 · `packages/core/src/filters/kinds/boolean.ts`

백엔드는 `equals` 만 — 값은 참거짓으로 읽는다(`"true"`·`"1"`·`1` 은 참). 목록이면 하나라도 맞으면

```ts
const booleanKind: FilterKind<"boolean", BooleanFilterValue | BooleanFilterValue[], "equals", unknown>
```

관련: [`FilterKind`](api-engine.md#filterkind) · [`BooleanFilterValue`](api-engine.md#booleanfiltervalue)

### `builtinKindForVariant`

함수 · `packages/core/src/filters/kinds/index.ts`

필터 variant 에 맞는 내장 kind 를 돌려준다 — `custom` 처럼 표에 없는 variant 는 undefined.

```ts
function builtinKindForVariant(variant: FilterVariant): AnyFilterKind | undefined
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `variant` | `FilterVariant` | 해당 없음 (필수) | 속성은 [`FilterVariant`](api-kokotable.md#filtervariant) |

반환: `AnyFilterKind \| undefined`

관련: [`FilterVariant`](api-kokotable.md#filtervariant) · [`AnyFilterKind`](api-engine.md#anyfilterkind)

### `bundleOf`

함수 · `packages/core/src/options/instance.ts`

표 객체에서 안쪽 묶음을 꺼낸다. 옛 묶음을 그대로 받으면 그대로 돌려준다

```ts
function bundleOf<T extends RowData>(table: KokoTableInstance<T> | TableBundle<T>): TableBundle<T>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `table` | `KokoTableInstance<T> \| TableBundle<T>` | 해당 없음 (필수) | 속성은 [`KokoTableInstance`](api-kokotable.md#kokotableinstance) |

반환: `TableBundle<T>`

관련: [`KokoTableInstance`](api-kokotable.md#kokotableinstance) · [`TableBundle`](api-engine.md#tablebundle)

### `cascadeGroupLabels`

함수 · `packages/core/src/grouping/cascade.ts`

단계 필드 그룹 값의 라벨 — 통합 열 선택지(`parent` 로 이어진 것)에서 찾는다.
`leaf` 로 묶은 깊은 단계는 조상 라벨을 이어 "경상북도 / 안동시" 로 보인다.

```ts
function cascadeGroupLabels<T extends RowData>(base: LabelResolver, columns: TableColumnDefs<T> | undefined, grouping: readonly string[], modes?: Readonly<Record<string, CascadeGrouping>>): LabelResolver
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `base` | `LabelResolver` | 해당 없음 (필수) | 열 선택지 해석기(단계 필드가 아닌 키는 이쪽). |
| `columns` | `TableColumnDefs<T> \| undefined` | 해당 없음 (필수) | 열 정의. |
| `grouping` | `readonly string[]` | 해당 없음 (필수) | 화면의 그룹 기준(열 id). |
| `modes?` | `Readonly<Record<string, CascadeGrouping>>` | 미기재 | 열 id → 방식. |

반환: `LabelResolver`

관련: [`LabelResolver`](api-engine.md#labelresolver) · [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) · [`CascadeGrouping`](api-engine.md#cascadegrouping)

### `cascadeGroupLevels`

함수 · `packages/core/src/grouping/cascade.ts`

열 id → 단계 필드(두 단계 이상인 통합 열만).

```ts
function cascadeGroupLevels<T extends RowData>(columns: TableColumnDefs<T> | undefined): Map<string, string[]>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `columns` | `TableColumnDefs<T> \| undefined` | 해당 없음 (필수) | 속성은 [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) |

반환: `Map<string, string[]>`

관련: [`TableColumnDefs`](api-kokotable.md#tablecolumndefs)

### `cascadeKind`

값 · `packages/core/src/filters/kinds/cascade.ts`

통합 cascade — enum 과 같은 판정에 `meta.cascadeFilterLevels`(레벨별 실제 필드)가 붙는다.
레벨 연산자는 `deriveOperators` 가 메타를 펼쳐 채운다.

```ts
const cascadeKind: FilterKind<"cascade", EnumFilterValue, EnumOperator, unknown>
```

관련: [`FilterKind`](api-engine.md#filterkind) · [`EnumFilterValue`](api-engine.md#enumfiltervalue) · [`EnumOperator`](api-engine.md#enumoperator)

### `cascadeLevelsOf`

함수 · `packages/core/src/columns/presets/cascade.ts`

단계 필드 읽기 — 없으면 `undefined`

```ts
function cascadeLevelsOf(column: ColumnMetaSource): CascadeFilterLevel[] | undefined
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column` | `ColumnMetaSource` | 해당 없음 (필수) | 속성은 [`ColumnMetaSource`](api-engine.md#columnmetasource) |

반환: `CascadeFilterLevel[] \| undefined`

관련: [`ColumnMetaSource`](api-engine.md#columnmetasource) · [`CascadeFilterLevel`](api-engine.md#cascadefilterlevel)

### `cascadeTreeKind`

함수 · `packages/core/src/filters/kinds/cascade.ts`

나무 선택 cascade — 값은 경로 목록, 요청에는 단계 필드마다 `inArray` 로 나뉘어 실린다(`split`).
클라이언트 판정도 같은 단계별 AND 라 서버와 답이 같다. 열마다 단계가 달라 열마다 만든다(`cascade({ levels, tree: true })`).

```ts
function cascadeTreeKind(levels: readonly string[]): FilterKind<"cascade", EnumFilterValue, "inArray", unknown>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `levels` | `readonly string[]` | 해당 없음 (필수) | 단계 필드(위 → 아래). |

반환: `FilterKind<"cascade", EnumFilterValue, "inArray", unknown>`

관련: [`FilterKind`](api-engine.md#filterkind) · [`EnumFilterValue`](api-engine.md#enumfiltervalue)

### `cellDecorOf`

함수 · `packages/core/src/columns/cellDecor.ts`

셀 장식 읽기 — 없으면 빈 객체

```ts
function cellDecorOf(column: ColumnMetaSource): CellDecorMeta
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column` | `ColumnMetaSource` | 해당 없음 (필수) | 속성은 [`ColumnMetaSource`](api-engine.md#columnmetasource) |

반환: `CellDecorMeta`

관련: [`ColumnMetaSource`](api-engine.md#columnmetasource) · [`CellDecorMeta`](api-engine.md#celldecormeta)

### `cellText`

함수 · `packages/core/src/columns/cellDecor.ts`

칸의 글자 — 값 → 라벨(선택지가 있으면, 배열 값은 쉼표로 이음) → 포맷(종류 · 소수 자릿수).

칸의 기본 그림, 앱 렌더러의 `renderedValue`, 칸 툴팁(`tooltip: true`), 행 복사, 내보내기가 모두 이것을 쓴다 —
같은 값이 칸에서는 "완료", 복사한 글에서는 "done" 으로 갈라지지 않게.

```ts
function cellText(column: ColumnMetaSource, value: unknown, labels?: Partial<OptionLabels>, locale?: string): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column` | `ColumnMetaSource` | 해당 없음 (필수) | 속성은 [`ColumnMetaSource`](api-engine.md#columnmetasource) |
| `value` | `unknown` | 해당 없음 (필수) | 표시 라벨과 서식을 적용할 셀 값. |
| `labels?` | `Partial<OptionLabels>` | 미기재 | 표시 문구를 재정의하는 라벨 묶음. |
| `locale?` | `string` | 미기재 | 숫자 로캘(표에 실린 Provider `defaults.locale`). 안 주면 앱 기본. |

반환: `string`

관련: [`ColumnMetaSource`](api-engine.md#columnmetasource) · [`OptionLabels`](api-engine.md#optionlabels)

### `columnDataType`

함수 · `packages/core/src/columns/read.ts`

데이터 타입 — 미지정이면 `"text"`. `defineColumns` 는 항상 채우므로 손으로 쓴 정의만 기본값을 탄다.
"선언됐는가" 자체가 판정 기준인 곳(`resolveDataKind` 의 variant 폴백, `isDataColumnDef`)은 이걸 쓰지 않는다.

```ts
function columnDataType(column: ColumnMetaSource): ColumnDataType
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column` | `ColumnMetaSource` | 해당 없음 (필수) | 속성은 [`ColumnMetaSource`](api-engine.md#columnmetasource) |

반환: `ColumnDataType`

관련: [`ColumnMetaSource`](api-engine.md#columnmetasource) · [`ColumnDataType`](api-engine.md#columndatatype)

### `columnKey`

함수 · `packages/core/src/columnFilters/deriveOperators.ts`

컬럼 id — `id` 우선, 없으면 `accessorKey`

```ts
function columnKey<T extends RowData>(column: TableColumnDef<T>): string | undefined
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column` | `TableColumnDef<T>` | 해당 없음 (필수) | 속성은 [`TableColumnDef`](api-engine.md#tablecolumndef) |

반환: `string \| undefined`

관련: [`TableColumnDef`](api-engine.md#tablecolumndef)

### `columnMetaOf`

함수 · `packages/core/src/columnFilters/deriveOperators.ts`

테이블 인스턴스에서 우리 `ColumnMeta` **전체**를 꺼낸다 — meta 를 통째로 넘겨야 하는 자리
(셀 렌더러 `ctx.meta`, export `ExportColumn.meta`) 전용이다. 특정 키를 읽을 때는 그 키의 모듈 접근자
(`headerMetaOf` · `cellDecorOf` · `linkOf` · `editOf` …) 를 쓴다.

`ColumnDef.meta` 의 타입은 TanStack 의 `ColumnMeta` 인터페이스다. 우리는 전역
module augmentation 대신 `TableColumnDef` 교차 타입으로 meta 를 얹었기 때문에
(augmentation 은 이 패키지를 안 쓰는 소비자에게까지 새어 나간다), 인스턴스
경유로 읽을 때는 이 헬퍼로 한 번만 좁힌다.

```ts
function columnMetaOf<Ext = {}>(columnDef: { meta?: unknown } | undefined): ColumnMeta<Ext> | undefined
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `columnDef` | `{ meta?: unknown } \| undefined` | 해당 없음 (필수) | 메타를 읽을 열 정의. |

반환: `ColumnMeta<Ext> \| undefined`

관련: [`ColumnMeta`](api-engine.md#columnmeta)

### `columnValueKind`

함수 · `packages/core/src/columns/read.ts`

선택지까지 본 데이터 종류 — `enum`(별칭 `select`)이거나 **선택지가 있는 글자 열**이면 `"enum"`, 그 밖은 선언 그대로.
`defineColumns` 는 `enum` 열을 만들지 않고 글자 열에 선택지를 얹으므로, enum 을 보던 곳(즉석 집계 후보 · 내보내기 포맷 id ·
Provider 셀 렌더러 id · 그룹 행)은 이것으로 읽는다. 숫자 · 날짜 · 참거짓 열은 선택지가 있어도 그 종류다.

```ts
function columnValueKind(column: ColumnMetaSource): ColumnDataType
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column` | `ColumnMetaSource` | 해당 없음 (필수) | 속성은 [`ColumnMetaSource`](api-engine.md#columnmetasource) |

반환: `ColumnDataType`

관련: [`ColumnMetaSource`](api-engine.md#columnmetasource) · [`ColumnDataType`](api-engine.md#columndatatype)

### `columnVisibility`

함수 · `packages/core/src/columns/read.ts` · 안내: [애드온 › 컴포넌트 목록](guides/addons.md#컴포넌트-목록)

컬럼 표시 — 미지정이면 `"visible"`

```ts
function columnVisibility<T extends RowData>(column: TableColumnDef<T, any>): ColumnVisibility
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column` | `TableColumnDef<T, any>` | 해당 없음 (필수) | 속성은 [`TableColumnDef`](api-engine.md#tablecolumndef) |

반환: `ColumnVisibility`

관련: [`TableColumnDef`](api-engine.md#tablecolumndef) · [`ColumnVisibility`](api-engine.md#columnvisibility)

### `compareValues`

함수 · `packages/core/src/utils/compare.ts`

두 값의 앞뒤 — 정렬 · 그룹 · 피벗 축의 순서다. 숫자는 크기로 견주고, 숫자로 시작하는 글자는 그 숫자로 먼저 견준다(9 · 10 · 10A · 11).
그 밖의 글자는 소문자로 바꾸고 앞뒤 공백을 지워 견준다.

`Date` 와 ISO 날짜 글자는 **시각**으로 비교한다 — `String(Date)` 는
`"Sat Mar 01 2025 …"` 라 ISO 문자열 셀과 섞이면 문자열 순서로 밀려났다.

```ts
function compareValues(a: unknown, b: unknown): number
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `a` | `unknown` | 해당 없음 (필수) | 비교할 왼쪽 값. |
| `b` | `unknown` | 해당 없음 (필수) | 비교할 오른쪽 값. |

반환: `number`

### `computedAccessorOf`

함수 · `packages/core/src/filters/registry.ts`

열의 계산 accessor — 앱이 넣은 `accessorFn` 이면 그것, key 경로를 읽기만 하는 기본 accessor 면 `undefined`.

관계 · 선형 열은 자기 경로(품목 배열)를 따로 읽으므로 계산 열로 보지 않는다.
조회 단계에는 행 번호가 없어 accessor 의 두 번째 인자는 `-1` 이다.

```ts
function computedAccessorOf<T extends RowData>(column: TableColumnDef<T> | undefined): ((row: unknown) => unknown) | undefined
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column` | `TableColumnDef<T> \| undefined` | 해당 없음 (필수) | 검사할 열 정의. |

반환: `((row: unknown) => unknown) \| undefined`

관련: [`TableColumnDef`](api-engine.md#tablecolumndef)

### `contentSource`

함수 · `packages/core/src/adapters/sources.ts`

콘텐츠 구역 — 데이터에서 직접.
카드 그리드·차트처럼 테이블 인스턴스가 없는 화면이 쓰는 경로다.

```ts
function contentSource<T extends RowData>(data: TableData<T>): ContentSource<T>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `data` | `TableData<T>` | 해당 없음 (필수) | 속성은 [`TableData`](api-engine.md#tabledata) |

반환: `ContentSource<T>`

관련: [`TableData`](api-engine.md#tabledata) · [`ContentSource`](api-engine.md#contentsource)

### `contentSourceFromTable`

함수 · `packages/core/src/adapters/sources.ts`

콘텐츠 구역 — 테이블 인스턴스에서.
`useDataTable` 로 만든 인스턴스는 `data` 를 들고 있으므로 상태를 그대로 쓴다.

```ts
function contentSourceFromTable<T extends RowData>(table: Table<T>): ContentSource<T>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `table` | `Table<T>` | 해당 없음 (필수) | 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스. |

반환: `ContentSource<T>`

관련: [`ContentSource`](api-engine.md#contentsource)

### `createFilterKindStore`

함수 · `packages/core/src/filters/kind.ts`

필터 kind 저장소를 새로 만든다 — `base` 의 kind 로 시작하고, 같은 id 를 다시 등록하면 교체한다.

```ts
function createFilterKindStore(base?: AnyFilterKind[]): FilterKindStore
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `base?` | `AnyFilterKind[]` | `[]` | 속성은 [`AnyFilterKind`](api-engine.md#anyfilterkind) |

반환: `FilterKindStore`

관련: [`AnyFilterKind`](api-engine.md#anyfilterkind) · [`FilterKindStore`](api-engine.md#filterkindstore)

### `createLabelResolver`

함수 · `packages/core/src/columns/labels.ts`

컬럼의 `selectOptions` 에서 라벨을 찾는 해석기.

선택지 열은 셀에 idx 를 담고 화면에는 이름을 보여준다. 그룹 헤더나
피벗 축이 이걸 해석하지 않으면 "완료" 대신 "3" 이 뜬다.
**그룹핑과 피벗이 같은 해석기를 쓰도록** 여기 한 곳에 둔다.

```ts
function createLabelResolver<T extends RowData>(columns: TableColumnDefs<T> | undefined, override?: LabelResolver): LabelResolver
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `columns` | `TableColumnDefs<T> \| undefined` | 해당 없음 (필수) | 속성은 [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) |
| `override?` | `LabelResolver` | 미기재 | 속성은 [`LabelResolver`](api-engine.md#labelresolver) |

반환: `LabelResolver`

관련: [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) · [`LabelResolver`](api-engine.md#labelresolver)

### `createRegistry`

함수 · `packages/core/src/registry.ts`

`{ id, … }` 항목의 레지스트리를 만든다 — 셀 렌더러·집계·export 포맷터 같은 확장점이 모두 이것을 쓴다.
`base` 는 복사해 두므로 원본 배열은 바뀌지 않는다.

```ts
function createRegistry<Def extends { id: string }>(base?: Def[]): Registry<Def>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `base?` | `Def[]` | `[]` | 초기에 등록할 항목 목록. |

반환: `Registry<Def>`

관련: [`Registry`](api-engine.md#registry)

### `createRowValueReader`

함수 · `packages/core/src/client/rowValue.ts`

열 정의에서 `RowValueReader` 를 만든다. 계산 열이 하나도 없으면 `getValue` 그대로다.

```ts
function createRowValueReader<T extends RowData>(columns: TableColumnDefs<T> | undefined): RowValueReader
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `columns` | `TableColumnDefs<T> \| undefined` | 해당 없음 (필수) | 표의 열 정의 목록. |

반환: `RowValueReader`

관련: [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) · [`RowValueReader`](api-engine.md#rowvaluereader)

### `dateFilterModeOf`

함수 · `packages/core/src/columns/dateMeta.ts`

날짜 범위 입력 방식 읽기 — 없으면 `undefined`

```ts
function dateFilterModeOf(column: ColumnMetaSource): DateFilterMode | undefined
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column` | `ColumnMetaSource` | 해당 없음 (필수) | 속성은 [`ColumnMetaSource`](api-engine.md#columnmetasource) |

반환: `DateFilterMode \| undefined`

관련: [`ColumnMetaSource`](api-engine.md#columnmetasource) · [`DateFilterMode`](api-engine.md#datefiltermode)

### `dateKind`

값 · `packages/core/src/filters/kinds/date.ts`

date · datetime 공용. `inPeriod` 도 백엔드 `DateFilter` 의 연산자라 여기 포함한다
(`period` kind 는 기간 토큰만 쓰는 컬럼용 축약본).

```ts
const dateKind: FilterKind<"date", DateFilterValue, DateOperator, unknown>
```

관련: [`FilterKind`](api-engine.md#filterkind) · [`DateFilterValue`](api-engine.md#datefiltervalue) · [`DateOperator`](api-engine.md#dateoperator)

### `dayAfter`

함수 · `packages/core/src/filters/date.ts`

그 날 00:00 의 다음 날 00:00

```ts
function dayAfter(date: Date): Date
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `date` | `Date` | 해당 없음 (필수) | 계산에 사용할 날짜. |

반환: `Date`

### `decodeFilterValues`

함수 · `packages/core/src/filters/codec.ts`

저장된 값 → 필터 값 — `kind.codec.decode`. decode 가 `undefined` 를 돌려주면(읽을 수 없는 값)
그 항목을 뺀다 — 잘못된 값이 조건으로 남아 조용히 0건이 되는 것보다 낫다.

```ts
function decodeFilterValues<T extends RowData>(columns: TableColumnDefs<T> | undefined, filters: ColumnFilterEntry[], store?: FilterKindStore): ColumnFilterEntry[]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `columns` | `TableColumnDefs<T> \| undefined` | 해당 없음 (필수) | 속성은 [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) |
| `filters` | `ColumnFilterEntry[]` | 해당 없음 (필수) | 속성은 [`ColumnFilterEntry`](api-engine.md#columnfilterentry) |
| `store?` | `FilterKindStore` | 미기재 | 속성은 [`FilterKindStore`](api-engine.md#filterkindstore) |

반환: `ColumnFilterEntry[]`

관련: [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) · [`ColumnFilterEntry`](api-engine.md#columnfilterentry) · [`FilterKindStore`](api-engine.md#filterkindstore)

### `decodePivotView`

함수 · `packages/core/src/pivot/viewUrl.ts` · 안내: [피벗 페이지 나누기 › 저장한 설정 불러오기](guides/pivot-pages.md#저장한-설정-불러오기)

`encodePivotView` 의 역. 남이 만든 링크다 — 모양이 틀린 부분은 버리고(깊이는 1 이상 정수, 갈래 값은
글자 · 수 · 참거짓 · null 만, 16단계까지), 못 읽으면 `undefined`. 축 길이에 맞춰 자르는 일은 `pivotSpecAtDepth` 몫.

```ts
function decodePivotView(text: string): PivotView | undefined
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `text` | `string` | 해당 없음 (필수) | `pv=` 값. |

반환: `PivotView \| undefined`

관련: [`PivotView`](api-engine.md#pivotview)

### `decodeUrlSearchState`

함수 · `packages/core/src/state/useUrlSync.ts`

`encodeUrlSearchState` 의 역 — koko 인코딩만 읽는다. 구 포맷 폴백은 `readUrlSearchState` 가 한다.
`columns` 를 주면 kind codec 으로 만든 링크의 필터 값을 `codec.decode` 로 되돌린다(codec 표시가 없는 링크는 값 그대로).

읽은 값은 남이 만든 링크일 수 있으므로 `sanitizeSearchState(값, columns, options)` 를 거친다 —
모양이 틀린 부분·정의에 없는 컬럼·허용하지 않는 연산자를 버린다. `columns` 가 없으면 모양만 고치고
**식 열은 버린다**(무엇을 참조해도 되는지 모른다). JSON 객체가 아니면 undefined.

```ts
function decodeUrlSearchState(text: string, columns?: TableColumnDefs<any>, options?: SanitizeSearchStateOptions): Partial<SearchState> | undefined
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `text` | `string` | 해당 없음 (필수) | URL에서 읽은 인코딩된 검색 상태 문자열. |
| `columns?` | `TableColumnDefs<any>` | 미기재 | 속성은 [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) |
| `options?` | `SanitizeSearchStateOptions` | 미기재 | 속성은 [`SanitizeSearchStateOptions`](api-engine.md#sanitizesearchstateoptions) |

반환: `Partial<SearchState> \| undefined`

관련: [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) · [`SanitizeSearchStateOptions`](api-engine.md#sanitizesearchstateoptions) · [`SearchState`](api-engine.md#searchstate)

### `defaultAggregationsFor`

함수 · `packages/core/src/columns/read.ts`

`setAgg(true)` 가 함수 목록 없이 불렸을 때 채우는 기본 — 숫자는 합계, 그 외는 고유 개수

```ts
function defaultAggregationsFor(dataType: ColumnDataType): AggregationId[]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `dataType` | `ColumnDataType` | 해당 없음 (필수) | 속성은 [`ColumnDataType`](api-engine.md#columndatatype) |

반환: `AggregationId[]`

관련: [`ColumnDataType`](api-engine.md#columndatatype) · [`AggregationId`](api-kokotable.md#aggregationid)

### `defaultGlobalFilterFields`

함수 · `packages/core/src/globalFilter/applyGlobalFilter.ts`

globalFilter 기본 대상 — 선언된 컬럼 중 **텍스트 계열**(`resolveDataKind === "text"`).

서버 자동 탐색이 varchar/text/enum 만 보는 것과 맞춘 것이다. 숫자·날짜·boolean 을
문자열화해 검색하면 `"12"` 가 idx 나 `2024-12-31` 에 걸려 서버와 결과가 갈렸다.
관계·선형 같은 가상 열도 뺀다 (서버는 relationship 을 탐색하지 않는다). 식 열도 서버 자동 탐색에 없어 뺀다.

```ts
function defaultGlobalFilterFields<T extends RowData>(columns: TableColumnDefs<T>): string[]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `columns` | `TableColumnDefs<T>` | 해당 없음 (필수) | 속성은 [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) |

반환: `string[]`

관련: [`TableColumnDefs`](api-kokotable.md#tablecolumndefs)

### `dependentFilterOf`

함수 · `packages/core/src/columnFilters/dependentFilter.ts`

상위 열에 매인 선택지 읽기 — 없으면 `undefined`

```ts
function dependentFilterOf(column: ColumnMetaSource): DependentFilterMeta | undefined
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column` | `ColumnMetaSource` | 해당 없음 (필수) | 속성은 [`ColumnMetaSource`](api-engine.md#columnmetasource) |

반환: `DependentFilterMeta \| undefined`

관련: [`ColumnMetaSource`](api-engine.md#columnmetasource) · [`DependentFilterMeta`](api-engine.md#dependentfiltermeta)

### `deriveAggregation`

함수 · `packages/core/src/grouping/aggregate.ts`

컬럼 선언(`meta.enableAgg` + `meta.aggregations`)에서 집계 명세를 만든다.

집계 명세는 `{ 컬럼: [함수, …] }` 모양이다. `useTableSearch.request` 가
`grouping` 이 있을 때 이 값을 싣고, `SearchState.aggregation` 이 명시돼 있으면
그쪽을 우선한다. 빈 명세면 `undefined` (요청에 키가 실리지 않는다).

```ts
function deriveAggregation<T extends RowData>(columns: TableColumnDefs<T>): AggregationSpec | undefined
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `columns` | `TableColumnDefs<T>` | 해당 없음 (필수) | 속성은 [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) |

반환: `AggregationSpec \| undefined`

관련: [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) · [`AggregationSpec`](api-engine.md#aggregationspec)

### `deriveOperators`

함수 · `packages/core/src/columnFilters/deriveOperators.ts`

컬럼 정의에서 기본 연산자 맵을 만든다.

결과는 열 정의의 파생값이다. `useMemo(() => deriveOperators(columns), [columns])` 로 재사용할 수 있다.

```ts
function deriveOperators<T extends RowData>(columns: TableColumnDefs<T>): Record<string, FilterOperator>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `columns` | `TableColumnDefs<T>` | 해당 없음 (필수) | 속성은 [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) |

반환: `Record<string, FilterOperator>`

관련: [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) · [`FilterOperator`](api-kokotable.md#filteroperator)

### `describeFilter`

함수 · `packages/core/src/filters/describe.ts`

kind 경로의 문구 — 값 없는 연산자·빈 값을 먼저 처리하고 `operators[op].describe` 를 부른다.
연산자가 kind 에 없으면 `describeFilterValue` 의 일반 규칙으로 떨어진다.

```ts
function describeFilter(kind: AnyFilterKind | undefined, operator: string | undefined, value: unknown, options?: DescribeFilterValueOptions): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `kind` | `AnyFilterKind \| undefined` | 해당 없음 (필수) | 속성은 [`AnyFilterKind`](api-engine.md#anyfilterkind) |
| `operator` | `string \| undefined` | 해당 없음 (필수) | 필터 값을 비교할 연산자. |
| `value` | `unknown` | 해당 없음 (필수) | 사용자에게 설명할 필터 값. |
| `options?` | `DescribeFilterValueOptions` | `{}` | 속성은 [`DescribeFilterValueOptions`](api-engine.md#describefiltervalueoptions) |

반환: `string`

관련: [`AnyFilterKind`](api-engine.md#anyfilterkind) · [`DescribeFilterValueOptions`](api-engine.md#describefiltervalueoptions)

### `describeFilterValue`

함수 · `packages/core/src/filters/describe.ts`

kind 가 없는 컬럼의 일반 규칙 — 값 모양으로 추정한다.

- 값 없는 연산자(`empty`/`hasChild` …) → `labels.valueless`
- 선택지가 있으면 값 대신 라벨
- 두 원소 범위(숫자·날짜) → `a ~ b`, 그 외 배열은 쉼표
- 관계(`groups`)/선형(`terms`) 은 요약 문구

```ts
function describeFilterValue(value: unknown, options?: DescribeFilterValueOptions): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `unknown` | 해당 없음 (필수) | kind와 연산자에 맞춰 요약할 필터 값. |
| `options?` | `DescribeFilterValueOptions` | `{}` | 속성은 [`DescribeFilterValueOptions`](api-engine.md#describefiltervalueoptions) |

반환: `string`

관련: [`DescribeFilterValueOptions`](api-engine.md#describefiltervalueoptions)

### `describeLinear`

함수 · `packages/core/src/filters/describe.ts`

선형결합 필터 — "볼트 ≥2, 너트 (모두 충족)"

```ts
function describeLinear(value: LinearFilterValue, options?: DescribeOptions): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `LinearFilterValue` | 해당 없음 (필수) | 속성은 [`LinearFilterValue`](api-engine.md#linearfiltervalue) |
| `options?` | `DescribeOptions` | `{}` | 속성은 [`DescribeOptions`](api-engine.md#describeoptions) |

반환: `string`

관련: [`LinearFilterValue`](api-engine.md#linearfiltervalue) · [`DescribeOptions`](api-engine.md#describeoptions)

### `describeList`

함수 · `packages/core/src/filters/describe.ts`

목록 — 쉼표, 길면 "외 N개"

```ts
function describeList(value: unknown, options?: DescribeOptions): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `unknown` | 해당 없음 (필수) | 목록 조건을 요약할 필터 값. |
| `options?` | `DescribeOptions` | `{}` | 속성은 [`DescribeOptions`](api-engine.md#describeoptions) |

반환: `string`

관련: [`DescribeOptions`](api-engine.md#describeoptions)

### `describeRange`

함수 · `packages/core/src/filters/describe.ts`

두 경계 — `a ~ b`, 빈 쪽은 `…`, 둘 다 비면 empty

```ts
function describeRange(value: unknown, options?: DescribeOptions): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `unknown` | 해당 없음 (필수) | 범위 조건을 요약할 필터 값. |
| `options?` | `DescribeOptions` | `{}` | 속성은 [`DescribeOptions`](api-engine.md#describeoptions) |

반환: `string`

관련: [`DescribeOptions`](api-engine.md#describeoptions)

### `describeRelation`

함수 · `packages/core/src/filters/describe.ts`

관계 필터 — 그룹이 전부 "equals 하나" 면 컬럼별 값 묶음, 아니면 그룹 수

```ts
function describeRelation(value: RelationFilterValue, options?: DescribeOptions): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `RelationFilterValue` | 해당 없음 (필수) | 속성은 [`RelationFilterValue`](api-engine.md#relationfiltervalue) |
| `options?` | `DescribeOptions` | `{}` | 속성은 [`DescribeOptions`](api-engine.md#describeoptions) |

반환: `string`

관련: [`RelationFilterValue`](api-engine.md#relationfiltervalue) · [`DescribeOptions`](api-engine.md#describeoptions)

### `describeScalar`

함수 · `packages/core/src/filters/describe.ts`

스칼라 하나 — 선택지 라벨 · 예/아니오 · 날짜(`YYYY-MM-DD`) · 객체는 JSON

```ts
function describeScalar(value: unknown, options?: DescribeOptions): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `unknown` | 해당 없음 (필수) | 라벨을 찾아 표시할 단일 필터 값. |
| `options?` | `DescribeOptions` | `{}` | 속성은 [`DescribeOptions`](api-engine.md#describeoptions) |

반환: `string`

관련: [`DescribeOptions`](api-engine.md#describeoptions)

### `editKindOf`

함수 · `packages/core/src/columns/editMeta.ts`

편집 입력의 종류 — 준 `kind`, 없으면 데이터 종류와 선택지에서:
참거짓 → `boolean`, 선택지가 있으면 `select`, 숫자 → `number`, 날짜 → `date` · `datetime`, 그 밖 → `text`.
편집이 꺼졌거나 없으면 `undefined`.

```ts
function editKindOf(column: ColumnMetaSource): EditKind | undefined
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column` | `ColumnMetaSource` | 해당 없음 (필수) | 속성은 [`ColumnMetaSource`](api-engine.md#columnmetasource) |

반환: `EditKind \| undefined`

관련: [`ColumnMetaSource`](api-engine.md#columnmetasource) · [`EditKind`](api-engine.md#editkind)

### `editOf`

함수 · `packages/core/src/columns/editMeta.ts`

편집 선언 읽기 — 없으면 `undefined`

```ts
function editOf<T = any>(column: ColumnMetaSource): EditSpec<T> | undefined
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column` | `ColumnMetaSource` | 해당 없음 (필수) | 속성은 [`ColumnMetaSource`](api-engine.md#columnmetasource) |

반환: `EditSpec<T> \| undefined`

관련: [`ColumnMetaSource`](api-engine.md#columnmetasource) · [`EditSpec`](api-engine.md#editspec)

### `editOptionsOf`

함수 · `packages/core/src/columns/editMeta.ts`

고르기 편집의 목록 — 열의 선택지("전체" 항목은 뺌, 문구는 `labels` 로 바꿈).
`edit.options` 가 함수면 그 목록을 행마다 좁힌다. 배열을 주면 열의 선택지 대신 그 목록을 쓴다.

쓰지 않는 선택지(`inactive`)는 빼되, 그 칸이 이미 가진 값(`current`)이면 남긴다 — 옛 행을 열었을 때 값이 비어 보이지 않게.

```ts
function editOptionsOf<T = any>(column: ColumnMetaSource, row: T, labels?: Partial<OptionLabels>, current?: unknown): SelectOption[]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column` | `ColumnMetaSource` | 해당 없음 (필수) | 속성은 [`ColumnMetaSource`](api-engine.md#columnmetasource) |
| `row` | `T` | 해당 없음 (필수) | 대상 행. |
| `labels?` | `Partial<OptionLabels>` | 미기재 | 표시 문구를 재정의하는 라벨 묶음. |
| `current?` | `unknown` | 미기재 | 그 칸의 지금 값. |

반환: `SelectOption[]`

관련: [`ColumnMetaSource`](api-engine.md#columnmetasource) · [`OptionLabels`](api-engine.md#optionlabels) · [`SelectOption`](api-engine.md#selectoption)

### `encodeFilterValues`

함수 · `packages/core/src/filters/codec.ts`

저장용(JSON 안전) 값으로 — `kind.codec.encode`

```ts
function encodeFilterValues<T extends RowData>(columns: TableColumnDefs<T> | undefined, filters: ColumnFilterEntry[], store?: FilterKindStore): ColumnFilterEntry[]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `columns` | `TableColumnDefs<T> \| undefined` | 해당 없음 (필수) | 속성은 [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) |
| `filters` | `ColumnFilterEntry[]` | 해당 없음 (필수) | 속성은 [`ColumnFilterEntry`](api-engine.md#columnfilterentry) |
| `store?` | `FilterKindStore` | 미기재 | 속성은 [`FilterKindStore`](api-engine.md#filterkindstore) |

반환: `ColumnFilterEntry[]`

관련: [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) · [`ColumnFilterEntry`](api-engine.md#columnfilterentry) · [`FilterKindStore`](api-engine.md#filterkindstore)

### `encodePivotView`

함수 · `packages/core/src/pivot/viewUrl.ts` · 안내: [피벗 페이지 나누기 › 저장한 설정 불러오기](guides/pivot-pages.md#저장한-설정-불러오기)

피벗 보기 → URL-safe base64(`pv=` 값). 표 `urlSync` 가 켜진 `usePivot` 이 주소창에 쓰는 것과 같다 —
다른 경로의 공유 링크(알림 · 서버 렌더)를 만들 때 쓴다. 기본값(명세 그대로 · 경로 없음)이면 빈 문자열.

```ts
function encodePivotView(view: PivotView): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `view` | `PivotView` | 해당 없음 (필수) | 깊이와 갈래. |

반환: `string`

관련: [`PivotView`](api-engine.md#pivotview)

### `encodeUrlSearchState`

함수 · `packages/core/src/state/useUrlSync.ts` · 안내: [프리셋 · URL · 기억 › 코드로 링크 만들기](guides/presets-url.md#코드로-링크-만들기)

검색 상태 → URL-safe base64 (`tp=` 값).

`useUrlSync` 가 URL 에 쓰는 것과 같은 인코딩이다. 공개하는 이유: 공유 링크를
현재 창의 URL 이 아니라 **다른 경로**로 만들어야 하는 호출부(알림 공유, 서버
렌더 링크 등)가 `window.location` 을 거치지 않고 값을 만들 수 있어야 한다.
`columns` 를 주면 필터 값이 컬럼 kind 의 `codec.encode` 를 거친다(`useUrlSync` 가 쓰는 꼴) — 읽는 쪽도 `columns` 를 줘야 되돌린다.
실패(순환 참조 등)하면 빈 문자열.

```ts
function encodeUrlSearchState(state: Partial<SearchState>, columns?: TableColumnDefs<any>): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `state` | `Partial<SearchState>` | 해당 없음 (필수) | URL에 인코딩할 검색 상태. |
| `columns?` | `TableColumnDefs<any>` | 미기재 | 속성은 [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) |

반환: `string`

관련: [`SearchState`](api-engine.md#searchstate) · [`TableColumnDefs`](api-kokotable.md#tablecolumndefs)

### `enumKind`

값 · `packages/core/src/filters/kinds/enum.ts`

select / multiSelect — 선택지는 `meta.selectOptions`, 구분은 `filter.variant`

```ts
const enumKind: FilterKind<"enum", EnumFilterValue, EnumOperator, unknown>
```

관련: [`FilterKind`](api-engine.md#filterkind) · [`EnumFilterValue`](api-engine.md#enumfiltervalue) · [`EnumOperator`](api-engine.md#enumoperator)

### `escapeSpreadsheetFormula`

함수 · `packages/core/src/addons/exportData.ts`

CSV·스프레드시트 수식 주입 방어 — 글자가 `=` `+` `-` `@` 탭·CR 로 시작하면 앞에 `'` 를 붙여
Excel·LibreOffice·Google Sheets 가 수식(`=HYPERLINK(…)`, DDE `=cmd|' /C calc'!A0`)으로 실행하지 않게 한다.
숫자처럼 생긴 글자(`-1,234`·`+3.5`·`-12%`)와 부호 한 글자(`-`·`+`)는 수식이 될 수 없어 그대로 둔다.

`toCsv` 는 기본으로 거친다(`escapeFormulas: false` 로 끈다). XLSX 라이브러리(exceljs·SheetJS)는 문자열을
글자 셀로 쓰므로 `formatRow` 결과를 그대로 넣어도 수식이 되지 않지만, 어댑터가 CSV·TSV 를 직접 만들거나
셀 타입을 추측하게 하면 이것을 거친다.

```ts
function escapeSpreadsheetFormula(text: string): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `text` | `string` | 해당 없음 (필수) | 스프레드시트 수식으로 실행되지 않게 보호할 셀 문자열. |

반환: `string`

### `expandCascadeGrouping`

함수 · `packages/core/src/grouping/cascade.ts`

요청에 싣는 그룹 키 — 통합 열은 방식에 따라 단계 필드로 편다. 펼 것이 없으면 같은 참조.

```ts
function expandCascadeGrouping(grouping: string[], levels: ReadonlyMap<string, readonly string[]>, modes?: Readonly<Record<string, CascadeGrouping>>): string[]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `grouping` | `string[]` | 해당 없음 (필수) | 화면의 그룹 기준(열 id). |
| `levels` | `ReadonlyMap<string, readonly string[]>` | 해당 없음 (필수) | `cascadeGroupLevels` 결과. |
| `modes?` | `Readonly<Record<string, CascadeGrouping>>` | 미기재 | 열 id → 방식(없으면 `levels`). |

반환: `string[]`

관련: [`CascadeGrouping`](api-engine.md#cascadegrouping)

### `expandPivotSpec`

함수 · `packages/core/src/pivot/runClientPivot.ts`

계산 직전에 달력 변환의 위 단계를 채운다. 저장된 축과 직접 지정한 단계는 그대로 둔다.

```ts
function expandPivotSpec(spec: PivotSpec): PivotSpec
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `spec` | `PivotSpec` | 해당 없음 (필수) | 속성은 [`PivotSpec`](api-kokotable.md#pivotspec) |

반환: `PivotSpec`

관련: [`PivotSpec`](api-kokotable.md#pivotspec)

### `expandRelationTrees`

함수 · `packages/core/src/filters/kinds/relation.ts`

나무 조건을 평범한 조건 묶음으로 편다 — 경로 하나가 단계별 `equals` 조건이 되고, 한 묶음 안의 나무 조건은
경로마다 묶음을 나눈다(곱). 묶음끼리는 `hasAny` 면 OR("이 중 하나라도 있는 주문"), `hasAll` 이면 AND("모두 있는 주문")라
얕은 선택("식품 전체")도 자손으로 펴지 않고 그 단계까지만 건다. 나무 조건이 없으면 같은 참조를 돌려준다.

```ts
function expandRelationTrees(value: RelationKindValue, trees: RelationTreeLevels): RelationKindValue
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `RelationKindValue` | 해당 없음 (필수) | 관계 필터 값. |
| `trees` | `RelationTreeLevels` | 해당 없음 (필수) | 나무 하위 컬럼 key → 단계 필드. |

반환: `RelationKindValue`

관련: [`RelationKindValue`](api-engine.md#relationkindvalue) · [`RelationTreeLevels`](api-engine.md#relationtreelevels)

### `expandSorting`

함수 · `packages/core/src/sorting/expandSorting.ts`

통합 컬럼의 정렬을 실제 필드로 펼친다.

cascade 통합 컬럼은 행에 없는 가상 열이라 그 id 를 그대로
서버에 보내면 정렬이 먹지 않거나 400 이 난다. `setSort({ expandsTo })`(`sortExpandsToOf`) 에 적힌
실제 필드 순서(상위 → 하위)로, 원래 항목과 **같은 방향**의 정렬 항목들로 바꾼다.

- UI 상태(`SearchState.sorting`)는 통합 컬럼 id 를 유지한다 — 헤더의 정렬 화살표는
  통합 컬럼에 그려져야 한다. 펼치는 곳은 요청(`TableSearch.request`) 조립부다.
- 같은 id 가 두 번 나오면 앞의 것만 남긴다 (두 통합 컬럼이 같은 필드를 공유할 때
  뒤쪽은 어차피 순서에 영향이 없다).
- 펼친 항목은 `key` 를 갖지 않는다 — 통합 컬럼의 `key` 는 통합 컬럼용이다.

클라이언트 `applySorting` 은 `key ?? id` 를 읽으므로 펼친 요청이 그대로 동작한다.

```ts
function expandSorting<T extends RowData>(sorting: SortEntry[] | undefined, columns: TableColumnDefs<T>): SortEntry[]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `sorting` | `SortEntry[] \| undefined` | 해당 없음 (필수) | 속성은 [`SortEntry`](api-engine.md#sortentry) |
| `columns` | `TableColumnDefs<T>` | 해당 없음 (필수) | 속성은 [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) |

반환: `SortEntry[]`

관련: [`SortEntry`](api-engine.md#sortentry) · [`TableColumnDefs`](api-kokotable.md#tablecolumndefs)

### `exportColumnsOf`

함수 · `packages/core/src/addons/exportData.ts`

`data.columns` 가 없으면 키만 있는 컬럼으로 (dataType 없음 → 기본 규칙)

```ts
function exportColumnsOf<T>(data: ExtractedTableData<T>): ExportColumn[]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `data` | `ExtractedTableData<T>` | 해당 없음 (필수) | 속성은 [`ExtractedTableData`](api-engine.md#extractedtabledata) |

반환: `ExportColumn[]`

관련: [`ExtractedTableData`](api-engine.md#extractedtabledata) · [`ExportColumn`](api-engine.md#exportcolumn)

### `exportFormatters`

값 · `packages/core/src/addons/exportData.ts` · 안내: [내보내기 › 열마다 값 바꾸기 — defineExportFormatter](guides/export.md#열마다-값-바꾸기--defineexportformatter)

전역 기본 레지스트리. `exportFormatters.register(def)` 로 앱 전체에 추가하고,
화면 단위는 `exportFormatters.with({ add })` 나 mui `KokoProvider exportFormatters` 로.

```ts
const exportFormatters: Registry<ExportFormatterDef>
```

관련: [`Registry`](api-engine.md#registry) · [`ExportFormatterDef`](api-kokotable.md#exportformatterdef)

### `extractColumnMeta`

함수 · `packages/core/src/addons/aiColumnMeta.ts`

koko 컬럼 정의에서 AI 용 메타데이터를 추출한다.

다음 규칙으로 추출한다:
- 키가 없는 컬럼(display 등)은 건너뛴다
- `visibility: "never"` 는 값 보관 전용이라 AI 컨텍스트에 올리지 않는다
- 통합 cascade 는 가상 열 대신 `cascadeFilterLevels` 의 실제 레벨 키를 올린다
  (연산자가 equals/notEquals 면 select, 아니면 multiSelect)
- `relationColumnsOf(column)` 이 있으면 relation + inner
- 그 외는 `filter.variant`/`meta.dataType` 으로 타입, select/multiSelect 는 옵션 동봉

```ts
function extractColumnMeta<T extends RowData>(columns: TableColumnDefs<T>, options?: ExtractColumnMetaOptions): AiColumnMeta[]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `columns` | `TableColumnDefs<T>` | 해당 없음 (필수) | 속성은 [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) |
| `options?` | `ExtractColumnMetaOptions` | `{}` | 속성은 [`ExtractColumnMetaOptions`](api-engine.md#extractcolumnmetaoptions) |

반환: `AiColumnMeta[]`

관련: [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) · [`ExtractColumnMetaOptions`](api-engine.md#extractcolumnmetaoptions) · [`AiColumnMeta`](api-engine.md#aicolumnmeta)

### `extractPresetState`

함수 · `packages/core/src/addons/preset.ts`

`DataTable` 에서 저장할 상태를 추출한다.

- 컬럼 UI(columnVisibility/Order/Sizing/Pinning)는 `table.getState()`
- 검색(columnFilters/columnFilterFns/globalFilter/sorting/grouping/pagination)은
  `table.search.params`. 연산자는 `search.operators`(컬럼 기본값 + 사용자 변경분의
  완전한 맵)를 싣는다.
- density 는 `extras.density`
- 필터 값은 컬럼 kind 의 `codec.encode` 를 거친다 (내장 date kind: Date/ISO → `YYYY-MM-DD`)

```ts
function extractPresetState<T extends RowData>(table: DataTable<T>, extras?: ExtractPresetExtras): PresetState
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `table` | `DataTable<T>` | 해당 없음 (필수) | 속성은 [`DataTable`](api-engine.md#datatable) |
| `extras?` | `ExtractPresetExtras` | `{}` | 속성은 [`ExtractPresetExtras`](api-engine.md#extractpresetextras) |

반환: `PresetState`

관련: [`DataTable`](api-engine.md#datatable) · [`ExtractPresetExtras`](api-engine.md#extractpresetextras) · [`PresetState`](api-engine.md#presetstate)

### `extractRowValues`

함수 · `packages/core/src/addons/exportData.ts` · 안내: [내보내기 › 엑셀과 PDF — ExportAdapter](guides/export.md#엑셀과-pdf--exportadapter)

행에서 컬럼 키 순서대로 값을 뽑는다 — 점 경로(`item.name`) 지원

```ts
function extractRowValues<T>(row: T, columnKeys: string[], read?: (row: unknown, key: string) => unknown): unknown[]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `row` | `T` | 해당 없음 (필수) | 대상 행. |
| `columnKeys` | `string[]` | 해당 없음 (필수) | 값을 읽을 열 키의 순서. |
| `read?` | `(row: unknown, key: string) => unknown` | `getValue` | 값을 읽는 함수. 계산 열까지 읽으려면 `ExtractedTableData.readValue` 를 넘긴다. 기본은 경로 읽기. |

반환: `unknown[]`

### `filterAndSortRows`

함수 · `packages/core/src/client/runClientQuery.ts`

페이지 **앞** 단계 — 식 열 값 → 컬럼 필터 → 전역 필터 → 명시한 단계 → 정렬.
식 열(`virtualColumns`)이 있으면 행마다 값을 얹은 **새 행**을 돌려준다 — 서버 응답 행처럼 슬롯 값을 싣는다.

`runClientQuery` 에서 떼어 낸 이유: 훅이 이 결과를 따로 메모이즈해 두면 페이지
이동에는 슬라이스만 다시 하고, 50k 행 정렬을 매 페이지마다 반복하지 않는다.

```ts
function filterAndSortRows<T extends RowData>(rows: T[], columns: TableColumnDefs<T>, request: TableRequest, options?: ClientQueryOptions<T>): T[]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `rows` | `T[]` | 해당 없음 (필수) | 처리할 원본 행 목록. |
| `columns` | `TableColumnDefs<T>` | 해당 없음 (필수) | 속성은 [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) |
| `request` | `TableRequest` | 해당 없음 (필수) | 속성은 [`TableRequest`](api-kokotable.md#tablerequest) |
| `options?` | `ClientQueryOptions<T>` | `{}` | 속성은 [`ClientQueryOptions`](api-engine.md#clientqueryoptions) |

반환: `T[]`

관련: [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) · [`TableRequest`](api-kokotable.md#tablerequest) · [`ClientQueryOptions`](api-engine.md#clientqueryoptions)

### `filterKindMap`

함수 · `packages/core/src/filters/codec.ts`

컬럼 id → 해석된 kind (kind 없는 컬럼은 빠진다)

```ts
function filterKindMap<T extends RowData>(columns: TableColumnDefs<T> | undefined, store?: FilterKindStore): Map<string, AnyFilterKind>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `columns` | `TableColumnDefs<T> \| undefined` | 해당 없음 (필수) | 속성은 [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) |
| `store?` | `FilterKindStore` | 미기재 | 속성은 [`FilterKindStore`](api-engine.md#filterkindstore) |

반환: `Map<string, AnyFilterKind>`

관련: [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) · [`FilterKindStore`](api-engine.md#filterkindstore) · [`AnyFilterKind`](api-engine.md#anyfilterkind)

### `filterKindVariant`

함수 · `packages/core/src/filters/kind.ts`

kind 의 기본 입력 UI 힌트 — `variant` > `dataKind` 유추 > `"custom"`

```ts
function filterKindVariant(kind: AnyFilterKind): FilterVariant
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `kind` | `AnyFilterKind` | 해당 없음 (필수) | 속성은 [`AnyFilterKind`](api-engine.md#anyfilterkind) |

반환: `FilterVariant`

관련: [`AnyFilterKind`](api-engine.md#anyfilterkind) · [`FilterVariant`](api-kokotable.md#filtervariant)

### `filterKinds`

값 · `packages/core/src/filters/kind.ts` · 안내: [KokoTable props › props](guides/table-screen.md#props)

전역 기본 레지스트리 — 내장 kind 는 `filters/kinds/index.ts` 가 여기 등록한다

```ts
const filterKinds: FilterKindStore
```

관련: [`FilterKindStore`](api-engine.md#filterkindstore)

### `filterSourceFromTable`

함수 · `packages/core/src/adapters/sources.ts` · 안내: [코어 폴더 지도 › 조회 처리 찾기](source-map.md#조회-처리-찾기)

TanStack 인스턴스에서 필터 필드를 뽑는다.

대상 컬럼은 `getAllLeafColumns()` 기준이다 — 숨김·그룹핑으로
`getLeafHeaders()` 에서 빠진 컬럼도 필터는 살아 있어야 하기 때문.

`useDataTable` 로 만든 인스턴스는 `search` 를 들고 있으므로 그쪽에 위임한다.
그래야 값이 draft 한 곳에서만 관리된다 (이중 소스 방지).

```ts
function filterSourceFromTable<T extends RowData>(table: Table<T>): FilterSource
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `table` | `Table<T>` | 해당 없음 (필수) | 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스. |

반환: `FilterSource`

관련: [`FilterSource`](api-engine.md#filtersource)

### `filterSpec`

함수 · `packages/core/src/filters/kind.ts` · 안내: [확장 계약 설계 › 열에 연결하기](extension-design.md#열에-연결하기)

컬럼에 kind 를 주는 타입 안전한 spec — `filter: filterSpec(moneyKind, { defaultOperator: "gte" })`.
레지스트리에 등록하지 않은 kind 객체에 연산자·기본값을 주는 통로다 — 제네릭 `K` 자리에서
연산자·값이 검사되고, 결과는 `CheckedFilterSpec`(브랜드만, 런타임 속성 없음) 으로 `filter` 에 들어간다.

```ts
function filterSpec<K extends AnyFilterKind>(kind: K, spec?: Omit<FilterSpecOf<K>, "kind">): CheckedFilterSpec
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `kind` | `K` | 해당 없음 (필수) | 필터의 비교·직렬화 규칙을 제공하는 kind. |
| `spec?` | `Omit<FilterSpecOf<K>, "kind">` | `{}` | 이 kind에 적용할 열별 필터 설정. |

반환: `CheckedFilterSpec`

관련: [`AnyFilterKind`](api-engine.md#anyfilterkind) · [`FilterSpecOf`](api-engine.md#filterspecof) · [`CheckedFilterSpec`](api-engine.md#checkedfilterspec)

### `flattenColumnDefs`

함수 · `packages/core/src/columns/read.ts`

컬럼 **선언 배열**을 leaf 까지 평탄화한다 — 중첩 `columns`(다단 헤더)를 타고 내려간다.

선언 배열을 직접 읽는 쪽(연산자 파생 · 필터 값 해석 · AI 메타)은 전부 이걸 거친다.
한 겹만 돌면 그룹 안 컬럼이 **타입 오류 없이 조용히 빠진다** — TanStack `ColumnDef` 유니온에
`GroupColumnDef` 가 있어 중첩 선언이 타입을 그냥 통과하고, 렌더는 `getAllFlatColumns()` 를 쓰니
멀쩡해서 더 늦게 드러난다.

그룹 노드 자체는 돌려주지 않는다 — 필터·메타의 대상이 아니고 `id` 가 없을 수도 있다
(TanStack 이 `header` 문자열로 만든다).

중첩이 없으면 **입력 배열을 그대로** 돌려준다(참조 동일) — 그룹 없는 표에서 메모가 깨지지 않는다.

```ts
function flattenColumnDefs<T extends RowData>(columns: TableColumnDefs<T>): TableColumnDefs<T>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `columns` | `TableColumnDefs<T>` | 해당 없음 (필수) | 속성은 [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) |

반환: `TableColumnDefs<T>`

관련: [`TableColumnDefs`](api-kokotable.md#tablecolumndefs)

### `flattenGroups`

함수 · `packages/core/src/grouping/groupRows.ts`

트리를 화면 순서대로 평탄화한다. 접힌 그룹의 하위는 건너뛴다.
가상화 리스트가 그대로 소비할 수 있는 형태다.

```ts
function flattenGroups<T extends RowData>(nodes: Array<GroupTreeNode<T>>, options: FlattenOptions): Array<FlatItem<T>>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `nodes` | `Array<GroupTreeNode<T>>` | 해당 없음 (필수) | 그룹 트리의 노드 목록. |
| `options` | `FlattenOptions` | 해당 없음 (필수) | 속성은 [`FlattenOptions`](api-engine.md#flattenoptions) |

반환: `Array<FlatItem<T>>`

관련: [`GroupTreeNode`](api-engine.md#grouptreenode) · [`FlattenOptions`](api-engine.md#flattenoptions) · [`FlatItem`](api-engine.md#flatitem)

### `footerTotal`

함수 · `packages/core/src/grouping/footerTotal.ts`

바닥 줄 칸 — 열의 `footer` 에 그대로 넣는다. `pageTotal` 을 글자로 낸다(셀 수 없으면 빈 칸).
합계 · 최소 · 최대 · 평균은 그 열의 표기(통화 · 단위 · 소수 자릿수)를 따른다. 자릿수가 없으면 소수는 2자리까지.

```ts
{ type: "number", key: "amount", header: "금액", agg: "sum", props: { footer: footerTotal("amount") } }
```

```ts
function footerTotal<T = unknown>(columnId: string, fn?: FooterTotalFn, format?: (value: number) => string): (ctx: FooterTotalContext<T>) => string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `columnId` | `string` | 해당 없음 (필수) | 열 id. |
| `fn?` | `FooterTotalFn` | `"sum"` | 집계 함수. 기본 `"sum"`. |
| `format?` | `(value: number) => string` | 미기재 | 값 → 글자. 기본은 열의 표기와 표의 로캘(`<KokoProvider defaults={{ locale }}>`)로 쓴 숫자. |

반환: `(ctx: FooterTotalContext<T>) => string`

관련: [`FooterTotalFn`](api-engine.md#footertotalfn) · [`FooterTotalContext`](api-engine.md#footertotalcontext)

### `formatByDataType`

함수 · `packages/core/src/columns/cellDecor.ts`

기본 포맷터 — 순수 함수라 렌더러가 없어도 동작한다 (CSV·PDF 내보내기 공용)

```ts
function formatByDataType(value: unknown, dataType: ColumnDataType, locale?: string): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `unknown` | 해당 없음 (필수) | 데이터 타입에 맞게 문자열로 바꿀 셀 값. |
| `dataType` | `ColumnDataType` | 해당 없음 (필수) | 속성은 [`ColumnDataType`](api-engine.md#columndatatype) |
| `locale?` | `string` | 미기재 | 숫자 로캘. 안 주면 앱 기본. |

반환: `string`

관련: [`ColumnDataType`](api-engine.md#columndatatype)

### `formatExportValue`

함수 · `packages/core/src/addons/exportData.ts`

값 하나를 포맷한다 — 포맷터가 없으면 `formatValueForExport`

```ts
function formatExportValue(value: unknown, column: ExportColumn, registry?: Registry<ExportFormatterDef>): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `unknown` | 해당 없음 (필수) | 열별 포맷터로 변환할 셀 값. |
| `column` | `ExportColumn` | 해당 없음 (필수) | 속성은 [`ExportColumn`](api-engine.md#exportcolumn) |
| `registry?` | `Registry<ExportFormatterDef>` | `exportFormatters` | 속성은 [`Registry`](api-engine.md#registry) |

반환: `string`

관련: [`ExportColumn`](api-engine.md#exportcolumn) · [`Registry`](api-engine.md#registry) · [`ExportFormatterDef`](api-kokotable.md#exportformatterdef)

### `formatKoreanAmount`

함수 · `packages/core/src/pivot/transforms.ts`

한국식 금액 표기 — 백엔드 `_format_korean` 과 같은 규칙

```ts
function formatKoreanAmount(value: number): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `number` | 해당 없음 (필수) | 억·만 단위로 표시할 금액. |

반환: `string`

### `formatLocalDate`

함수 · `packages/core/src/utils/dateText.ts`

로컬 `YYYY-MM-DD`. 유효하지 않은 Date 면 undefined

```ts
function formatLocalDate(date: Date): string | undefined
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `date` | `Date` | 해당 없음 (필수) | 계산에 사용할 날짜. |

반환: `string \| undefined`

### `formatLocaleDate`

함수 · `packages/core/src/defaults.ts`

`Date` → 로캘 날짜(·시각) 문자열

```ts
function formatLocaleDate(value: Date, withTime?: boolean, locale?: string): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `Date` | 해당 없음 (필수) | 표시할 날짜. |
| `withTime?` | `boolean` | `false` | 날짜에 시각도 포함할지 여부. |
| `locale?` | `string` | 미기재 | BCP 47 로캘. 안 주면 앱 기본. |

반환: `string`

### `formatLocaleNumber`

함수 · `packages/core/src/defaults.ts`

숫자 → 로캘 문자열. 로캘을 안 주면 내장 기본(ko-KR) — 앱 값은 `<KokoProvider defaults={{ locale }}>`

```ts
function formatLocaleNumber(value: number, options?: Intl.NumberFormatOptions, locale?: string): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `number` | 해당 없음 (필수) | 표시할 숫자. |
| `options?` | `Intl.NumberFormatOptions` | 미기재 | Intl.NumberFormat에 전달할 숫자 표시 옵션. |
| `locale?` | `string` | 미기재 | BCP 47 로캘(보통 Provider `defaults.locale`). |

반환: `string`

### `formatRowForExport`

함수 · `packages/core/src/addons/exportData.ts` · 안내: [내보내기 › 버튼을 직접 만들어 전체를 엑셀로 받기](guides/export.md#버튼을-직접-만들어-전체를-엑셀로-받기)

행 하나를 컬럼 순서의 문자열 배열로 — XLSX/PDF 어댑터가 셀 값을 만들 때 쓴다

```ts
function formatRowForExport<T>(row: T, data: ExtractedTableData<T>, formatters?: ExportFormatters): string[]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `row` | `T` | 해당 없음 (필수) | 대상 행. |
| `data` | `ExtractedTableData<T>` | 해당 없음 (필수) | 속성은 [`ExtractedTableData`](api-engine.md#extractedtabledata) |
| `formatters?` | `ExportFormatters` | 미기재 | 속성은 [`ExportFormatters`](api-engine.md#exportformatters) |

반환: `string[]`

관련: [`ExtractedTableData`](api-engine.md#extractedtabledata) · [`ExportFormatters`](api-engine.md#exportformatters)

### `formatValueForExport`

함수 · `packages/core/src/addons/exportData.ts`

값을 내보내기용 문자열로 — 포맷터가 없을 때의 기본

```ts
function formatValueForExport(value: unknown, locale?: string): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `unknown` | 해당 없음 (필수) | 내보내기 문자열로 바꿀 셀 값. |
| `locale?` | `string` | 미기재 | 날짜 로캘. 안 주면 앱 기본. |

반환: `string`

### `getValue`

함수 · `packages/core/src/utils/getValue.ts` · 안내: [코어 폴더 지도 › 열과 행 정의 찾기](source-map.md#열과-행-정의-찾기)

dot-path 값 추출 (lodash `get` 대체 — 코어는 의존성 0 을 유지한다).
`"supplier.name"` 처럼 중첩 경로를 지원한다.

```ts
function getValue(obj: unknown, path: string): unknown
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `obj` | `unknown` | 해당 없음 (필수) | 점 경로를 따라 읽을 원본 객체. |
| `path` | `string` | 해당 없음 (필수) | 값을 읽을 점 구분 필드 경로. |

반환: `unknown`

### `groupDepth`

함수 · `packages/core/src/grouping/groupRows.ts`

트리의 최대 깊이 (그룹 레벨 수)

```ts
function groupDepth<T>(nodes: Array<GroupTreeNode<T>>): number
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `nodes` | `Array<GroupTreeNode<T>>` | 해당 없음 (필수) | 그룹 트리의 노드 목록. |

반환: `number`

관련: [`GroupTreeNode`](api-engine.md#grouptreenode)

### `groupRows`

함수 · `packages/core/src/grouping/groupRows.ts`

행을 그룹 트리로 묶는다.

그룹 순서는 그 그룹 열의 정렬 방향을 따르고(정렬이 없으면 오름차순), NULL 은 늘 뒤로 간다 —
서버 그룹 쿼리와 같은 규칙이라 두 모드가 같은 순서로 보인다.

노드의 `aggregates` 에는 그 단계에서 묶은 열과 `idx`·`deleted` 가 없다 — 그룹 행의 그 열 칸은
집계가 아니라 그룹 값이다(서버 `AggMixin` 과 같은 규칙). 윗 단계에서 묶은 열은 하위 노드에서 집계된다.

```ts
function groupRows<T extends RowData>(rows: T[], options: GroupOptions<T>): Array<GroupTreeNode<T>>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `rows` | `T[]` | 해당 없음 (필수) | 처리할 원본 행 목록. |
| `options` | `GroupOptions<T>` | 해당 없음 (필수) | 속성은 [`GroupOptions`](api-engine.md#groupoptions) |

반환: `Array<GroupTreeNode<T>>`

관련: [`GroupOptions`](api-engine.md#groupoptions) · [`GroupTreeNode`](api-engine.md#grouptreenode)

### `groupingRangeUnit`

함수 · `packages/core/src/grouping/transforms.ts`

구간 단위 — 날짜 단위 · 모르는 이름이면 `undefined`

```ts
function groupingRangeUnit(transform: string): number | undefined
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `transform` | `string` | 해당 없음 (필수) | 설명 미기재 |

반환: `number \| undefined`

### `groupingTransformLabel`

함수 · `packages/core/src/grouping/transforms.ts`

변환한 그룹 값의 라벨 — `202611` → "2026년 11월", `100000`(10만 단위) → "10만~20만"

```ts
function groupingTransformLabel(value: unknown, transform: GroupingTransform): string | undefined
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `unknown` | 해당 없음 (필수) | 설명 미기재 |
| `transform` | `GroupingTransform` | 해당 없음 (필수) | 속성은 [`GroupingTransform`](api-engine.md#groupingtransform) |

반환: `string \| undefined`

관련: [`GroupingTransform`](api-engine.md#groupingtransform)

### `groupingTransformName`

함수 · `packages/core/src/grouping/transforms.ts`

단위 이름 — 화면 문구(`names`)에 있으면 그것, 직접 정한 구간은 `format` 의 문구(없으면 금액 표기 "5만").

```ts
function groupingTransformName(transform: GroupingTransform, names?: Partial<Record<string, string>>, format?: { range?: (unit: number) => string }): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `transform` | `GroupingTransform` | 해당 없음 (필수) | 단위. |
| `names?` | `Partial<Record<string, string>>` | 미기재 | 정해 둔 단위의 화면 문구. |
| `format?` | `{ range?: (unit: number) => string }` | 미기재 | 구간 크기의 문구(화면 문구 `groupRangeName`). |

반환: `string`

관련: [`GroupingTransform`](api-engine.md#groupingtransform)

### `groupingTransformsFor`

함수 · `packages/core/src/grouping/transforms.ts`

열 데이터 종류에 맞는 단위 목록 — 날짜도 숫자도 아니면 빈 목록

```ts
function groupingTransformsFor(dataKind: string | undefined): readonly GroupingTransform[]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `dataKind` | `string \| undefined` | 해당 없음 (필수) | 설명 미기재 |

반환: `readonly GroupingTransform[]`

관련: [`GroupingTransform`](api-engine.md#groupingtransform)

### `hasLogicGlyph`

함수 · `packages/core/src/filters/text.ts`

문자열에 논리식 글리프(∨ · ∧ · ¬)가 하나라도 있는지 본다.

```ts
function hasLogicGlyph(value: string): boolean
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `string` | 해당 없음 (필수) | 논리 검색 기호가 있는지 확인할 문자열. |

반환: `boolean`

### `hasSelectOptions`

함수 · `packages/core/src/columns/read.ts`

선택지가 선언돼 있는가 — 빈 배열도, 아직 불러오는 중인 `load(fn)` 도 "선언됨"이다
(값→라벨 해석기가 빈 표를 갖고, 편집 입력은 처음부터 고르기다).

```ts
function hasSelectOptions(column: ColumnMetaSource): boolean
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column` | `ColumnMetaSource` | 해당 없음 (필수) | 속성은 [`ColumnMetaSource`](api-engine.md#columnmetasource) |

반환: `boolean`

관련: [`ColumnMetaSource`](api-engine.md#columnmetasource)

### `headerMetaOf`

함수 · `packages/core/src/columns/headerMeta.ts`

헤더 슬라이스 읽기 — 없으면 빈 객체

```ts
function headerMetaOf(column: ColumnMetaSource): HeaderMeta
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column` | `ColumnMetaSource` | 해당 없음 (필수) | 속성은 [`ColumnMetaSource`](api-engine.md#columnmetasource) |

반환: `HeaderMeta`

관련: [`ColumnMetaSource`](api-engine.md#columnmetasource) · [`HeaderMeta`](api-engine.md#headermeta)

### `inferFilterVariant`

값 · `packages/core/src/columns/ColumnBuilder.ts`

`dataType` → 기본 필터 UI 종류 (`deriveOperators.inferVariant` 와 같은 표)

```ts
function inferFilterVariant(dataType: ColumnDataType): FilterVariant
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `dataType` | `ColumnDataType` | 해당 없음 (필수) | 속성은 [`ColumnDataType`](api-engine.md#columndatatype) |

반환: `FilterVariant`

관련: [`ColumnDataType`](api-engine.md#columndatatype) · [`FilterVariant`](api-kokotable.md#filtervariant)

### `inferVariant`

함수 · `packages/core/src/columnFilters/deriveOperators.ts`

`filter.variant` 미지정 시 데이터 타입에서 유추

```ts
function inferVariant(meta?: ColumnMeta): FilterVariant
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `meta?` | `ColumnMeta` | 미기재 | 속성은 [`ColumnMeta`](api-engine.md#columnmeta) |

반환: `FilterVariant`

관련: [`ColumnMeta`](api-engine.md#columnmeta) · [`FilterVariant`](api-kokotable.md#filtervariant)

### `isBlank`

함수 · `packages/core/src/utils/getValue.ts`

값이 "비어 있음"인가 — NULL/undefined/빈 문자열/공백만

```ts
function isBlank(value: unknown): boolean
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `unknown` | 해당 없음 (필수) | null·undefined·빈 문자열인지 검사할 값. |

반환: `boolean`

### `isBuiltinAggregation`

함수 · `packages/core/src/grouping/aggregate.ts`

내장 키인가

```ts
function isBuiltinAggregation(id: string): id is AggFnKey
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `id` | `string` | 해당 없음 (필수) | 항목을 구분하는 ID. |

반환: `id is AggFnKey`

관련: [`AggFnKey`](api-engine.md#aggfnkey)

### `isColumnGroupDef`

함수 · `packages/core/src/columns/read.ts`

이 선언이 컬럼 그룹(다단 헤더의 묶음 노드)인가

```ts
function isColumnGroupDef(column: unknown): boolean
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column` | `unknown` | 해당 없음 (필수) | 대상 열. |

반환: `boolean`

### `isContentSource`

함수 · `packages/core/src/adapters/sources.ts`

값이 이미 `ContentSource` 계약(`getRows` 가 있음)인지 본다 — 아니면 테이블 인스턴스로 다룬다.

```ts
function isContentSource<T>(value: unknown): value is ContentSource<T>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `unknown` | 해당 없음 (필수) | 콘텐츠 소스 계약을 만족하는지 검사할 값. |

반환: `value is ContentSource<T>`

관련: [`ContentSource`](api-engine.md#contentsource)

### `isDisplayColumn`

함수 · `packages/core/src/addons/exportData.ts`

display 컬럼인가 — id 가 `koko-` 로 시작하거나 accessor 가 없는 컬럼.
값이 없으니 내보내기에서 뺀다.

```ts
function isDisplayColumn<T extends RowData>(column: Column<T, unknown>): boolean
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column` | `Column<T, unknown>` | 해당 없음 (필수) | 대상 열. |

반환: `boolean`

### `isEmptyBound`

함수 · `packages/core/src/utils/compare.ts`

between 경계가 비어 있는가 — 비어 있으면 그쪽은 무한대로 본다

```ts
function isEmptyBound(value: unknown): boolean
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `unknown` | 해당 없음 (필수) | 범위의 빈 경계인지 확인할 값. |

반환: `boolean`

### `isFilterHidden`

함수 · `packages/core/src/columns/read.ts`

필터 구역에서 빠지는가 — `filter.hidden` 이 **명시돼 있으면 그 값**, 없으면 `never` 여부.
`defineColumns` 는 `hidden: "always"` 열에 `filter.hidden: false` 를 적으므로 그 열은 표에는 없어도 필터에는 남는다.
손으로 쓴 `meta.visibility: "never"` 정의(filter 미지정)는 지금처럼 필터도 없다.

```ts
function isFilterHidden<T extends RowData>(column: TableColumnDef<T, any>): boolean
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column` | `TableColumnDef<T, any>` | 해당 없음 (필수) | 속성은 [`TableColumnDef`](api-engine.md#tablecolumndef) |

반환: `boolean`

관련: [`TableColumnDef`](api-engine.md#tablecolumndef)

### `isFilterKind`

함수 · `packages/core/src/filters/kind.ts`

값이 `defineFilterKind` 로 만든 kind 객체인지 본다 — 브랜드(`__filterKind`)와 문자열 `id` 를 확인한다.

```ts
function isFilterKind(value: unknown): value is AnyFilterKind
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `unknown` | 해당 없음 (필수) | 필터 kind 계약을 만족하는지 검사할 값. |

반환: `value is AnyFilterKind`

관련: [`AnyFilterKind`](api-engine.md#anyfilterkind)

### `isFilterSource`

함수 · `packages/core/src/adapters/sources.ts`

어댑터 — 테이블 인스턴스를 좁은 계약으로 좁힌다.

MRT 를 걷어내면 `MRT_TableHeadCellFilterContainer` 가 하던
"헤더 -> { value, onChange, operator }" 변환을 어차피 직접 짜야 한다.
그 변환의 결과 타입을 `FilterSource` 로 고정한 것이 이 어댑터고,
그래서 `TableSearch` 도 같은 자리에 꽂힌다 — 추가 비용이 거의 없다.

```ts
function isFilterSource(value: unknown): value is FilterSource
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `unknown` | 해당 없음 (필수) | 필터 소스 계약을 만족하는지 검사할 값. |

반환: `value is FilterSource`

관련: [`FilterSource`](api-engine.md#filtersource)

### `isFilterValueEmpty`

함수 · `packages/core/src/filters/kind.ts`

미입력 판정 — kind 의 `isEmpty`, 없으면 공통 규칙

```ts
function isFilterValueEmpty(kind: AnyFilterKind | undefined, value: unknown): boolean
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `kind` | `AnyFilterKind \| undefined` | 해당 없음 (필수) | 속성은 [`AnyFilterKind`](api-engine.md#anyfilterkind) |
| `value` | `unknown` | 해당 없음 (필수) | 해당 kind에서 빈 조건인지 검사할 값. |

반환: `boolean`

관련: [`AnyFilterKind`](api-engine.md#anyfilterkind)

### `isGroupableColumn`

함수 · `packages/core/src/columns/read.ts`

그룹 기준이 될 수 있는가 — **`enableGrouping: true`로 결정된 열만.** 기본은 false.

열 머리 메뉴 "그룹 기준에 추가" · 그룹 바 "+" 목록 · 머리 끌어 놓기가 **모두 이것 하나**로 판정한다.
dataType·집계 선언으로 추측하지 않는다 — 숫자여도 참조 번호는 범주고, 날짜로 묶는 것도 자연스럽다.
추측을 고칠 때마다 누군가의 열이 틀리게 갈려서, 열 선언과 앱·표의 기본값을 따른다.

정의(`TableColumnDef`)든 TanStack `column.columnDef` 든 받는다.

```ts
function isGroupableColumn(column: { enableGrouping?: boolean } | undefined): boolean
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column` | `{ enableGrouping?: boolean } \| undefined` | 해당 없음 (필수) | 대상 열. |

반환: `boolean`

### `isGroupingTransform`

함수 · `packages/core/src/grouping/transforms.ts`

아는 단위인가 — 정해 둔 이름, `range:<정수>`

```ts
function isGroupingTransform(value: unknown): value is GroupingTransform
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `unknown` | 해당 없음 (필수) | 설명 미기재 |

반환: `value is GroupingTransform`

관련: [`GroupingTransform`](api-engine.md#groupingtransform)

### `isListValueOperator`

함수 · `packages/core/src/filters/operators.ts`

값이 목록인 연산자(`LIST_VALUE_OPERATORS`)인지 알려 준다 — 참이면 요청을 조립할 때 스칼라 값을 `[value]` 로 감싼다.

```ts
function isListValueOperator(op: FilterOperator): boolean
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `op` | `FilterOperator` | 해당 없음 (필수) | 속성은 [`FilterOperator`](api-kokotable.md#filteroperator) |

반환: `boolean`

관련: [`FilterOperator`](api-kokotable.md#filteroperator)

### `isNeverVisible`

함수 · `packages/core/src/columns/read.ts`

영구 숨김(`"never"`) — 표시·토글·집계·정렬 후보·내보내기에서 뺀다.
필터 축은 여기 없다 — `isFilterHidden` 이 `filter.hidden` 을 먼저 본다.

```ts
function isNeverVisible<T extends RowData>(column: TableColumnDef<T, any>): boolean
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column` | `TableColumnDef<T, any>` | 해당 없음 (필수) | 속성은 [`TableColumnDef`](api-engine.md#tablecolumndef) |

반환: `boolean`

관련: [`TableColumnDef`](api-engine.md#tablecolumndef)

### `isPaginationSource`

함수 · `packages/core/src/adapters/sources.ts`

값이 이미 `PaginationSource` 계약(`getPagination` 이 있음)인지 본다 — 아니면 테이블 인스턴스로 다룬다.

```ts
function isPaginationSource(value: unknown): value is PaginationSource
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `unknown` | 해당 없음 (필수) | 쪽 이동 소스 계약을 만족하는지 검사할 값. |

반환: `value is PaginationSource`

관련: [`PaginationSource`](api-engine.md#paginationsource)

### `isPathWithin`

함수 · `packages/core/src/grouping/grouping.ts`

`path` 가 `scope` 노드 자신이거나 그 아래인가 — 노드 범위 단계 펼치기(`expandNodeToDepth`)가 쓴다.
비교는 `pathKey` 와 같은 규칙이다.

```ts
function isPathWithin(path: GroupPath, scope: GroupPath): boolean
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `path` | `GroupPath` | 해당 없음 (필수) | 속성은 [`GroupPath`](api-engine.md#grouppath) |
| `scope` | `GroupPath` | 해당 없음 (필수) | 속성은 [`GroupPath`](api-engine.md#grouppath) |

반환: `boolean`

관련: [`GroupPath`](api-engine.md#grouppath)

### `isRegistry`

함수 · `packages/core/src/registry.ts`

값이 레지스트리인지 본다 — `list`·`with` 메서드가 있으면 참이다(배열과 레지스트리를 함께 받는 옵션을 가를 때 쓴다).

```ts
function isRegistry<Def extends { id: string }>(value: unknown): value is Registry<Def>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `unknown` | 해당 없음 (필수) | 레지스트리 API를 갖췄는지 확인할 값. |

반환: `value is Registry<Def>`

관련: [`Registry`](api-engine.md#registry)

### `isSelectionSource`

함수 · `packages/core/src/adapters/sources.ts`

값이 이미 `SelectionSource` 계약(`getSelectedRows` 가 있음)인지 본다 — 아니면 테이블 인스턴스로 다룬다.

```ts
function isSelectionSource<T>(value: unknown): value is SelectionSource<T>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `unknown` | 해당 없음 (필수) | 행 선택 소스 계약을 만족하는지 검사할 값. |

반환: `value is SelectionSource<T>`

관련: [`SelectionSource`](api-engine.md#selectionsource)

### `isServerAggregation`

함수 · `packages/core/src/grouping/aggregate.ts`

집계 id 를 백엔드가 계산할 수 있는지(`server: true`) 알려 준다 — 레지스트리에 없는 id 는 false.

```ts
function isServerAggregation(id: AggregationId, registry?: Registry<AggregationDef>): boolean
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `id` | `AggregationId` | 해당 없음 (필수) | 속성은 [`AggregationId`](api-kokotable.md#aggregationid) |
| `registry?` | `Registry<AggregationDef>` | `aggregations` | 속성은 [`Registry`](api-engine.md#registry) |

반환: `boolean`

관련: [`AggregationId`](api-kokotable.md#aggregationid) · [`Registry`](api-engine.md#registry) · [`AggregationDef`](api-kokotable.md#aggregationdef)

### `isSortSource`

함수 · `packages/core/src/sorting/source.ts`

값이 이미 `SortSource` 계약(`toggleSort` 가 있음)인지 본다 — 아니면 테이블 인스턴스로 다룬다.

```ts
function isSortSource(value: unknown): value is SortSource
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `unknown` | 해당 없음 (필수) | 정렬 소스 계약을 만족하는지 검사할 값. |

반환: `value is SortSource`

관련: [`SortSource`](api-engine.md#sortsource)

### `isUnsetFilterValue`

함수 · `packages/core/src/utils/getValue.ts`

필터 값이 미입력인가 — 미입력 필터는 적용하지 않는다

```ts
function isUnsetFilterValue(value: unknown): boolean
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `unknown` | 해당 없음 (필수) | 미설정 필터 값인지 검사할 값. |

반환: `boolean`

### `isValuelessConditionOperator`

함수 · `packages/core/src/columns/presets/relation.ts`

값을 안 쓰는 조건 연산자 — 값 입력을 그리지 않는다

```ts
function isValuelessConditionOperator(operator: RelationConditionOperator): boolean
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `operator` | `RelationConditionOperator` | 해당 없음 (필수) | 속성은 [`RelationConditionOperator`](api-engine.md#relationconditionoperator) |

반환: `boolean`

관련: [`RelationConditionOperator`](api-engine.md#relationconditionoperator)

### `isValuelessOperator`

함수 · `packages/core/src/filters/operators.ts`

값을 받지 않는 연산자(`VALUELESS_OPERATORS`)인지 알려 준다 — 참이면 입력창을 그리지 않는다.

```ts
function isValuelessOperator(op: FilterOperator): op is ValuelessOperator
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `op` | `FilterOperator` | 해당 없음 (필수) | 속성은 [`FilterOperator`](api-kokotable.md#filteroperator) |

반환: `op is ValuelessOperator`

관련: [`FilterOperator`](api-kokotable.md#filteroperator) · [`ValuelessOperator`](api-engine.md#valuelessoperator)

### `isVirtualColumn`

함수 · `packages/core/src/filters/registry.ts`

컬럼이 가상 경로(관계 · 선형 필터)로 해석되는지 본다 — 이런 컬럼은 데이터 타입과 무관하게 판정된다.

```ts
function isVirtualColumn<T extends RowData>(column?: TableColumnDef<T>): boolean
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column?` | `TableColumnDef<T>` | 미기재 | 속성은 [`TableColumnDef`](api-engine.md#tablecolumndef) |

반환: `boolean`

관련: [`TableColumnDef`](api-engine.md#tablecolumndef)

### `isoWeek`

함수 · `packages/core/src/pivot/transforms.ts`

ISO 주차 (월요일 시작)

```ts
function isoWeek(date: Date): number
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `date` | `Date` | 해당 없음 (필수) | 계산에 사용할 날짜. |

반환: `number`

### `joinCascadePath`

함수 · `packages/core/src/filters/kinds/cascade.ts`

경로 값(위 단계 → 아래 단계)을 하나의 필터 값으로 잇는다.

```ts
function joinCascadePath(segments: readonly unknown[]): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `segments` | `readonly unknown[]` | 해당 없음 (필수) | 설명 미기재 |

반환: `string`

### `linearConfigOf`

함수 · `packages/core/src/columns/presets/linear.ts`

선형결합 기본 설정 읽기 — 없으면 `undefined`

```ts
function linearConfigOf(column: ColumnMetaSource): Partial<LinearFilterValue> | undefined
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column` | `ColumnMetaSource` | 해당 없음 (필수) | 속성은 [`ColumnMetaSource`](api-engine.md#columnmetasource) |

반환: `Partial<LinearFilterValue> \| undefined`

관련: [`ColumnMetaSource`](api-engine.md#columnmetasource) · [`LinearFilterValue`](api-engine.md#linearfiltervalue)

### `linearEditorOf`

함수 · `packages/core/src/columns/presets/linear.ts`

선형결합 편집기 재료 읽기 — 없으면 `undefined`

```ts
function linearEditorOf(column: ColumnMetaSource): LinearEditorMeta | undefined
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column` | `ColumnMetaSource` | 해당 없음 (필수) | 속성은 [`ColumnMetaSource`](api-engine.md#columnmetasource) |

반환: `LinearEditorMeta \| undefined`

관련: [`ColumnMetaSource`](api-engine.md#columnmetasource) · [`LinearEditorMeta`](api-engine.md#lineareditormeta)

### `linearKind`

값 · `packages/core/src/filters/kinds/linear.ts`

선형결합(수량 조건) — `terms` 가 비면 미입력

```ts
const linearKind: FilterKind<"linear", LinearFilterValue, LinearOperator, unknown>
```

관련: [`FilterKind`](api-engine.md#filterkind) · [`LinearFilterValue`](api-engine.md#linearfiltervalue) · [`LinearOperator`](api-engine.md#linearoperator)

### `linkOf`

함수 · `packages/core/src/columns/presets/link.ts`

링크 선언 읽기 — 없으면 `undefined`

```ts
function linkOf(column: ColumnMetaSource): LinkSpec | undefined
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column` | `ColumnMetaSource` | 해당 없음 (필수) | 속성은 [`ColumnMetaSource`](api-engine.md#columnmetasource) |

반환: `LinkSpec \| undefined`

관련: [`ColumnMetaSource`](api-engine.md#columnmetasource) · [`LinkSpec`](api-engine.md#linkspec)

### `loadDefaultPreset`

함수 · `packages/core/src/addons/presetStore.ts`

기본 프리셋 하나를 미리 읽는다 — 마운트 시점에 `useTableSearch({ initial })` 의 초기값으로
쓰려면 훅보다 먼저(라우트 loader·상위 컴포넌트) 불러 `presetToSearchInitial(preset.state)` 를
넘긴다. 이미 마운트된 표에는 `usePresets({ autoApplyDefault: true })` 가 같은 일을 한다.

```ts
function loadDefaultPreset(store: PresetStore, tableKey: string): Promise<TablePreset | null>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `store` | `PresetStore` | 해당 없음 (필수) | 속성은 [`PresetStore`](api-kokotable.md#presetstore) |
| `tableKey` | `string` | 해당 없음 (필수) | 기본 프리셋을 찾을 표 키. |

반환: `Promise<TablePreset \| null>`

관련: [`PresetStore`](api-kokotable.md#presetstore) · [`TablePreset`](api-kokotable.md#tablepreset)

### `localizeOptions`

함수 · `packages/core/src/columns/optionLabels.ts`

`labelKey` 가 붙은 선택지의 라벨을 주어진 문구로 바꾼다. 바꿀 것이 없으면 같은 배열을 돌려준다.

열 정의는 Provider 밖(모듈 첫 줄)에서 만들어지므로 정의에는 기본 문구를 쓰고, 그릴 때 이것으로 바꾼다.

```ts
function localizeOptions<A extends readonly SelectOption[] | undefined>(options: A, labels: Partial<OptionLabels> | undefined): A
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `options` | `A` | 해당 없음 (필수) | 센티널 표시 문구를 바꿀 선택지 배열. |
| `labels` | `Partial<OptionLabels> \| undefined` | 해당 없음 (필수) | 표시 문구를 재정의하는 라벨 묶음. |

반환: `A`

관련: [`SelectOption`](api-engine.md#selectoption) · [`OptionLabels`](api-engine.md#optionlabels)

### `looseEquals`

함수 · `packages/core/src/filters/relation.ts`

느슨한 동등 — 서버는 `inner_column == value` 를 컬럼 타입으로 바인딩하므로
정수 컬럼에 문자열 `'2'` 를 주면 PG 가 캐스팅해 `2` 와 일치한다.
양쪽이 숫자로 읽히면 숫자로, 아니면 문자열로 비교한다.

```ts
function looseEquals(a: unknown, b: unknown): boolean
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `a` | `unknown` | 해당 없음 (필수) | 타입을 느슨하게 비교할 왼쪽 값. |
| `b` | `unknown` | 해당 없음 (필수) | 타입을 느슨하게 비교할 오른쪽 값. |

반환: `boolean`

### `matchColumnFilter`

함수 · `packages/core/src/filters/registry.ts`

컬럼 필터 하나를 행에 적용한다.

분기 순서는 백엔드 `_apply_filter_by_type` 을 그대로 따른다 —
순서가 어긋나면 같은 요청이 client/server 에서 다른 결과를 낸다.
(예: `between` 은 숫자·날짜·리스트 셋 다 지원하므로 컬럼 종류가 먼저 결정돼야 한다)

```ts
function matchColumnFilter<T extends RowData>(row: unknown, columnId: string, filterValue: unknown, operator: FilterOperator, column?: TableColumnDef<T>, ctx?: MatchContext): boolean
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `row` | `unknown` | 해당 없음 (필수) | 대상 행. |
| `columnId` | `string` | 해당 없음 (필수) | 대상 열의 ID. |
| `filterValue` | `unknown` | 해당 없음 (필수) | 필터 입력으로 받은 조건 값. |
| `operator` | `FilterOperator` | 해당 없음 (필수) | 속성은 [`FilterOperator`](api-kokotable.md#filteroperator) |
| `column?` | `TableColumnDef<T>` | 미기재 | 속성은 [`TableColumnDef`](api-engine.md#tablecolumndef) |
| `ctx?` | `MatchContext` | `{}` | 속성은 [`MatchContext`](api-engine.md#matchcontext) |

반환: `boolean`

관련: [`FilterOperator`](api-kokotable.md#filteroperator) · [`TableColumnDef`](api-engine.md#tablecolumndef) · [`MatchContext`](api-engine.md#matchcontext)

### `matchDate`

함수 · `packages/core/src/filters/date.ts`

날짜 필터 하나를 셀 값에 적용한다 — `inPeriod` · 범위 연산자 · 단일 비교로 나눠 백엔드 `DateFilter` 와 같은 경계 규칙을 쓴다.

```ts
function matchDate(cellValue: unknown, filterValue: unknown, operator: string, now?: Date): boolean
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `cellValue` | `unknown` | 해당 없음 (필수) | 조건과 비교할 셀 값. |
| `filterValue` | `unknown` | 해당 없음 (필수) | 필터 입력으로 받은 조건 값. |
| `operator` | `string` | 해당 없음 (필수) | 필터 값을 비교할 연산자. |
| `now?` | `Date` | 미기재 | 상대 기간을 계산할 기준 시각. |

반환: `boolean`

### `matchDateBetween`

함수 · `packages/core/src/filters/date.ts`

구간 비교 — 백엔드 `DateFilter._between`.
끝값이 날짜만이면 경계가 하루 단위로 움직이고, 하한과 상한이 **대칭**으로 움직인다.

```ts
function matchDateBetween(cellValue: unknown, filterValue: unknown, operator: "between" | "betweenInclusive" | "dateBetween"): boolean
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `cellValue` | `unknown` | 해당 없음 (필수) | 조건과 비교할 셀 값. |
| `filterValue` | `unknown` | 해당 없음 (필수) | 필터 입력으로 받은 조건 값. |
| `operator` | `"between" \| "betweenInclusive" \| "dateBetween"` | 해당 없음 (필수) | 필터 값을 비교할 연산자. |

반환: `boolean`

### `matchDateSingle`

함수 · `packages/core/src/filters/date.ts`

단일 비교 — 백엔드 `DateFilter._single`

```ts
function matchDateSingle(cellValue: unknown, filterValue: unknown, operator: string): boolean
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `cellValue` | `unknown` | 해당 없음 (필수) | 조건과 비교할 셀 값. |
| `filterValue` | `unknown` | 해당 없음 (필수) | 필터 입력으로 받은 조건 값. |
| `operator` | `string` | 해당 없음 (필수) | 필터 값을 비교할 연산자. |

반환: `boolean`

### `matchInPeriod`

함수 · `packages/core/src/filters/date.ts`

셀 날짜가 기간 토큰의 구간 `[start, end)` 안에 있는지 본다 — 모르는 토큰이면 필터를 무시해 true.

```ts
function matchInPeriod(cellValue: unknown, filterValue: unknown, now?: Date): boolean
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `cellValue` | `unknown` | 해당 없음 (필수) | 조건과 비교할 셀 값. |
| `filterValue` | `unknown` | 해당 없음 (필수) | 필터 입력으로 받은 조건 값. |
| `now?` | `Date` | 미기재 | 상대 기간을 계산할 기준 시각. |

반환: `boolean`

### `matchIsEmpty`

함수 · `packages/core/src/filters/number.ts`

숫자 NULL 필터. 값이 `false` 면 방향이 뒤집힌다
(텍스트 `empty` 와 같은 boolean 방향 규약).

```ts
function matchIsEmpty(cellValue: unknown, filterValue: unknown): boolean
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `cellValue` | `unknown` | 해당 없음 (필수) | 조건과 비교할 셀 값. |
| `filterValue` | `unknown` | 해당 없음 (필수) | 필터 입력으로 받은 조건 값. |

반환: `boolean`

### `matchLinear`

함수 · `packages/core/src/filters/linear.ts`

선형결합 필터 — 1:N 관계에 "무엇을 몇 개 이상" 조건을 건다.

- `linearExists`: 수량 무관, 항목 존재만
- `linearContains`: 수량 조건 포함
- `linearExact`: 지정 항목만 정확히 (여분 항목 없음)

```ts
function matchLinear(row: unknown, columnId: string, filterValue: unknown, operator: LinearOperatorName): boolean
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `row` | `unknown` | 해당 없음 (필수) | 대상 행. |
| `columnId` | `string` | 해당 없음 (필수) | 대상 열의 ID. |
| `filterValue` | `unknown` | 해당 없음 (필수) | 필터 입력으로 받은 조건 값. |
| `operator` | `LinearOperatorName` | 해당 없음 (필수) | 속성은 [`LinearOperatorName`](api-engine.md#linearoperatorname) |

반환: `boolean`

관련: [`LinearOperatorName`](api-engine.md#linearoperatorname)

### `matchList`

함수 · `packages/core/src/filters/list.ts`

리스트 필터 — `inArray` / `notInArray` / `in` / `notIn` 계열.

백엔드 `ListFilter._build_condition_with_empty` 규칙:
- 빈 문자열 값은 목록에서 제거한다 (EMPTY 센티널은 유지)
- EMPTY 가 선택되면 NULL/빈 문자열도 대상에 포함 (negate 면 반대)
- EMPTY 만 선택된 경우, 비어 있지 않은 값은 포함 모드에서 탈락 / 제외 모드에서 통과
- 제외 모드(`~column.in_()`)는 SQL 3값 논리라 **NULL 행을 제외**한다 —
  NULL 은 "목록에 없음" 이 아니라 "알 수 없음" 이다

```ts
function matchList(cellValue: unknown, filterValue: unknown, negate: boolean): boolean
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `cellValue` | `unknown` | 해당 없음 (필수) | 조건과 비교할 셀 값. |
| `filterValue` | `unknown` | 해당 없음 (필수) | 필터 입력으로 받은 조건 값. |
| `negate` | `boolean` | 해당 없음 (필수) | true이면 포함 여부의 결과를 부정한다. |

반환: `boolean`

### `matchListBetween`

함수 · `packages/core/src/filters/list.ts`

리스트 `between` — 백엔드는 닫힌 구간(`>= lo && <= hi`)

```ts
function matchListBetween(cellValue: unknown, filterValue: unknown): boolean
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `cellValue` | `unknown` | 해당 없음 (필수) | 조건과 비교할 셀 값. |
| `filterValue` | `unknown` | 해당 없음 (필수) | 필터 입력으로 받은 조건 값. |

반환: `boolean`

### `matchListOperator`

함수 · `packages/core/src/filters/kinds/_list.ts`

리스트 연산자 하나로 셀 값을 판정한다 — `between` 은 닫힌 구간, `notIn`/`notInArray` 는 제외, 나머지는 포함 판정이다.

```ts
function matchListOperator(cellValue: unknown, filterValue: unknown, operator: ListOperator): boolean
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `cellValue` | `unknown` | 해당 없음 (필수) | 조건과 비교할 셀 값. |
| `filterValue` | `unknown` | 해당 없음 (필수) | 필터 입력으로 받은 조건 값. |
| `operator` | `ListOperator` | 해당 없음 (필수) | 속성은 [`ListOperator`](api-engine.md#listoperator) |

반환: `boolean`

관련: [`ListOperator`](api-engine.md#listoperator)

### `matchNumber`

함수 · `packages/core/src/filters/number.ts`

단일 값 비교 — 백엔드 `NumberFilter` 의 스칼라 분기.

```ts
function matchNumber(cellValue: unknown, filterValue: unknown, operator: string): boolean
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `cellValue` | `unknown` | 해당 없음 (필수) | 조건과 비교할 셀 값. |
| `filterValue` | `unknown` | 해당 없음 (필수) | 필터 입력으로 받은 조건 값. |
| `operator` | `string` | 해당 없음 (필수) | 필터 값을 비교할 연산자. |

반환: `boolean`

### `matchRange`

함수 · `packages/core/src/filters/number.ts`

범위 필터 — `between`(열림) / `betweenInclusive`(닫힘) / `outsideRange`.

백엔드 `NumberFilter.apply` 의 한쪽-경계 규칙을 따른다:
하한만 있으면 `>= lo`, 상한만 있으면 `<= hi` (열림/닫힘 무관).
`outsideRange` 는 그 여집합이다 — 두 경계면 `< lo` 또는 `> hi`, 하한만 있으면 `< lo`, 상한만 있으면 `> hi`.
두 경계가 다 비면 조건이 없어 전행 통과(NULL 셀 포함). 경계가 하나라도 있으면 NULL 셀은 걸리지 않는다.

```ts
function matchRange(cellValue: unknown, filterValue: unknown, operator: "between" | "betweenInclusive" | "outsideRange"): boolean
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `cellValue` | `unknown` | 해당 없음 (필수) | 조건과 비교할 셀 값. |
| `filterValue` | `unknown` | 해당 없음 (필수) | 필터 입력으로 받은 조건 값. |
| `operator` | `"between" \| "betweenInclusive" \| "outsideRange"` | 해당 없음 (필수) | 필터 값을 비교할 연산자. |

반환: `boolean`

### `matchRelation`

함수 · `packages/core/src/filters/relation.ts`

관계 필터 — 그룹 내 조건은 AND, 그룹 간은 연산자에 따라 OR(`hasAny`) / AND(`hasAll`).
`hasChild` / `hasNotChild` 는 자식 존재 여부만 본다.

```ts
function matchRelation(row: unknown, columnId: string, filterValue: unknown, operator: RelationOperatorName): boolean
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `row` | `unknown` | 해당 없음 (필수) | 대상 행. |
| `columnId` | `string` | 해당 없음 (필수) | 대상 열의 ID. |
| `filterValue` | `unknown` | 해당 없음 (필수) | 필터 입력으로 받은 조건 값. |
| `operator` | `RelationOperatorName` | 해당 없음 (필수) | 속성은 [`RelationOperatorName`](api-engine.md#relationoperatorname) |

반환: `boolean`

관련: [`RelationOperatorName`](api-engine.md#relationoperatorname)

### `matchText`

함수 · `packages/core/src/filters/text.ts`

텍스트 필터 전체 — 논리식이면 항별로 매칭 후 결합한다.
서버 `TextFilter.apply` 와 같은 순서: 글리프 파싱 -> 항별 조건 -> or/and 결합.
논리식 문법이 어긋나면 `TextLogicError` 를 던진다 — 서버가 400 을 내는 입력을 평문으로 읽지 않는다.

```ts
function matchText(cellValue: unknown, filterValue: unknown, operator: string): boolean
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `cellValue` | `unknown` | 해당 없음 (필수) | 조건과 비교할 셀 값. |
| `filterValue` | `unknown` | 해당 없음 (필수) | 필터 입력으로 받은 조건 값. |
| `operator` | `string` | 해당 없음 (필수) | 필터 값을 비교할 연산자. |

반환: `boolean`

### `matchTextEmpty`

함수 · `packages/core/src/filters/text.ts`

`empty` 판정 — 백엔드는 NULL, 빈 문자열, 공백만 셋 다 "비어 있음"으로 본다.
값이 false(문자열 "false"/"False"/"0" 포함)면 방향이 뒤집힌다.

```ts
function matchTextEmpty(cellValue: unknown, filterValue: unknown): boolean
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `cellValue` | `unknown` | 해당 없음 (필수) | 조건과 비교할 셀 값. |
| `filterValue` | `unknown` | 해당 없음 (필수) | 필터 입력으로 받은 조건 값. |

반환: `boolean`

### `matchTextTerm`

함수 · `packages/core/src/filters/text.ts`

항 하나의 매칭 — 백엔드 `TextFilter._apply_term` 과 의미를 맞춘다.

- `fuzzy` 는 검색어와 셀 **양쪽 공백을 제거**하고 대소문자 무시 (DB "한 빛" ↔ 검색 "한빛")
- `equals`/`notEquals` 는 대소문자를 **구분한다** (SQL `column_str == value`)
- 나머지 부분일치 계열은 소문자 비교

```ts
function matchTextTerm(cellValue: unknown, term: string, operator: string): boolean
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `cellValue` | `unknown` | 해당 없음 (필수) | 조건과 비교할 셀 값. |
| `term` | `string` | 해당 없음 (필수) | 논리 기호를 분리한 검색어 하나. |
| `operator` | `string` | 해당 없음 (필수) | 필터 값을 비교할 연산자. |

반환: `boolean`

### `mergeOperators`

함수 · `packages/core/src/columnFilters/deriveOperators.ts`

파생 → 초기 오버라이드 → 사용자 변경분 순으로 겹친다.
사용자 변경분을 비우면 파생·초기 연산자로 돌아간다.

```ts
function mergeOperators(derived: Record<string, FilterOperator>, initial?: Record<string, FilterOperator>, overrides?: Record<string, FilterOperator>): Record<string, FilterOperator>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `derived` | `Record<string, FilterOperator>` | 해당 없음 (필수) | 열 정의에서 도출한 연산자 맵. |
| `initial?` | `Record<string, FilterOperator>` | 미기재 | 초기 검색 상태의 연산자 맵. |
| `overrides?` | `Record<string, FilterOperator>` | 미기재 | 가장 높은 우선순위로 덮어쓸 연산자 맵. |

반환: `Record<string, FilterOperator>`

관련: [`FilterOperator`](api-kokotable.md#filteroperator)

### `newPresetId`

함수 · `packages/core/src/addons/presetStore.ts`

새 프리셋 id 를 만든다 — `crypto.randomUUID` 가 있으면 그것, 없으면 시각과 난수로 만든 문자열이다.

```ts
function newPresetId(): string
```

반환: `string`

### `newRelationCondition`

함수 · `packages/core/src/columns/presets/relation.ts`

하위 컬럼 하나로 새 조건 한 줄 — 연산자는 그 타입의 첫 번째, 값은 그 타입의 기본값

```ts
function newRelationCondition(column?: RelationInnerColumn): RelationCondition
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column?` | `RelationInnerColumn` | 미기재 | 속성은 [`RelationInnerColumn`](api-engine.md#relationinnercolumn) |

반환: `RelationCondition`

관련: [`RelationInnerColumn`](api-engine.md#relationinnercolumn) · [`RelationCondition`](api-engine.md#relationcondition)

### `normalizeSearchText`

함수 · `packages/core/src/utils/compare.ts`

검색 정규화 — 공백 전부 제거 + 소문자. 백엔드 `normalize_search_text` 와 같다

```ts
function normalizeSearchText(text: string): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `text` | `string` | 해당 없음 (필수) | 모든 공백을 제거하고 소문자로 바꿀 검색 문자열. |

반환: `string`

### `numberFormatOf`

함수 · `packages/core/src/columns/cellDecor.ts`

숫자 표기 읽기 — 없으면 빈 객체

```ts
function numberFormatOf(column: ColumnMetaSource): NumberFormat
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column` | `ColumnMetaSource` | 해당 없음 (필수) | 속성은 [`ColumnMetaSource`](api-engine.md#columnmetasource) |

반환: `NumberFormat`

관련: [`ColumnMetaSource`](api-engine.md#columnmetasource) · [`NumberFormat`](api-engine.md#numberformat)

### `numberKind`

값 · `packages/core/src/filters/kinds/number.ts`

내장 숫자 필터 kind — 백엔드 숫자 연산자 전부를 받고, 기본 연산자는 닫힌 범위 `betweenInclusive` 다.

```ts
const numberKind: FilterKind<"number", NumberFilterValue, NumberOperator, unknown>
```

관련: [`FilterKind`](api-engine.md#filterkind) · [`NumberFilterValue`](api-engine.md#numberfiltervalue) · [`NumberOperator`](api-engine.md#numberoperator)

### `offeredOperators`

함수 · `packages/core/src/filters/operators.ts`

variant 의 드롭다운에 띄울 연산자 후보를 돌려준다 — `OFFERED_OPERATORS` 에 없으면 `OPERATORS_BY_VARIANT` 전체다.

```ts
function offeredOperators(variant: FilterVariant): readonly FilterOperator[]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `variant` | `FilterVariant` | 해당 없음 (필수) | 속성은 [`FilterVariant`](api-kokotable.md#filtervariant) |

반환: `readonly FilterOperator[]`

관련: [`FilterVariant`](api-kokotable.md#filtervariant) · [`FilterOperator`](api-kokotable.md#filteroperator)

### `operatorTable`

함수 · `packages/core/src/filters/kind.ts`

`operators` 표를 이름 목록에서 만든다 — 내장 kind 가 백엔드 연산자 목록(`*_OPERATORS`)을
그대로 키로 써서 1:1 을 유지하는 통로다.

```ts
function operatorTable<TOp extends string, TValue, TRow = unknown>(names: readonly TOp[], build: (op: TOp) => FilterOperatorDef<TValue, TRow>): Record<TOp, FilterOperatorDef<TValue, TRow>>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `names` | `readonly TOp[]` | 해당 없음 (필수) | 연산자 정의를 만들 이름 목록. |
| `build` | `(op: TOp) => FilterOperatorDef<TValue, TRow>` | 해당 없음 (필수) | 각 이름에 해당하는 연산자 정의를 만드는 함수. |

반환: `Record<TOp, FilterOperatorDef<TValue, TRow>>`

관련: [`FilterOperatorDef`](api-engine.md#filteroperatordef)

### `optionsLoadingOf`

함수 · `packages/core/src/columns/options.ts`

이 열의 `load(fn)` 선택지가 아직 불러오는 중인가

```ts
function optionsLoadingOf(column: { meta?: unknown } | undefined): boolean
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column` | `{ meta?: unknown } \| undefined` | 해당 없음 (필수) | 대상 열. |

반환: `boolean`

### `pageTotal`

함수 · `packages/core/src/grouping/footerTotal.ts`

이 쪽의 합계(또는 개수 · 최소 · 최대 · 평균) — 두 모드에서 같은 뜻이다.

- 묶지 않았으면: 지금 쪽에 실린 행의 그 열 값(계산 열이면 셀 값)을 모은다.
- 묶었으면: 쪽은 맨 위 그룹 단위라, 이 쪽의 맨 위 그룹 노드 집계를 합친다. 서버 모드는 접힌 그룹의 행을 받지 않아
  행을 더하면 펼친 행만 세게 되므로 노드 집계를 쓴다 — 그래서 그 열의 집계 명세(`agg`)에 이 함수(평균이면 `sum`·`count`
  또는 `avg`)가 있어야 한다. 없으면 `null`.

```ts
function pageTotal<T>(ctx: FooterTotalContext<T>, columnId: string, fn?: FooterTotalFn): number | null
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `ctx` | `FooterTotalContext<T>` | 해당 없음 (필수) | footer 문맥(`({ table, page }) => …` 의 인자). |
| `columnId` | `string` | 해당 없음 (필수) | 열 id. |
| `fn?` | `FooterTotalFn` | `"sum"` | 집계 함수. 기본 `"sum"`. |

반환: `number \| null` — 값, 셀 수 없으면 `null`.

관련: [`FooterTotalContext`](api-engine.md#footertotalcontext) · [`FooterTotalFn`](api-engine.md#footertotalfn)

### `paginateRows`

함수 · `packages/core/src/pagination/paginateRows.ts`

페이지 슬라이스 — 서버 `OFFSET/LIMIT` 과 같은 의미.

"전체" 는 `pagination` 미지정 또는 `PAGE_SIZE_ALL` 로만 표현한다.
`pageSize 0` 은 서버 `LIMIT 0` 처럼 **0건**이다.

```ts
function paginateRows<T>(rows: T[], pagination: Pagination | undefined): T[]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `rows` | `T[]` | 해당 없음 (필수) | 처리할 원본 행 목록. |
| `pagination` | `Pagination \| undefined` | 해당 없음 (필수) | 속성은 [`Pagination`](api-engine.md#pagination) |

반환: `T[]`

관련: [`Pagination`](api-engine.md#pagination)

### `paginationSource`

함수 · `packages/core/src/adapters/sources.ts`

페이지네이션 계약 — 현재 페이지는 검색 상태가, 총 건수는 데이터가 안다.
둘을 합쳐야 비로소 `PaginationSource` 가 성립한다.

```ts
function paginationSource<T extends RowData>(search: TableSearch<T>, data: TableData<T>): PaginationSource
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `search` | `TableSearch<T>` | 해당 없음 (필수) | 속성은 [`TableSearch`](api-engine.md#tablesearch) |
| `data` | `TableData<T>` | 해당 없음 (필수) | 속성은 [`TableData`](api-engine.md#tabledata) |

반환: `PaginationSource`

관련: [`TableSearch`](api-engine.md#tablesearch) · [`TableData`](api-engine.md#tabledata) · [`PaginationSource`](api-engine.md#paginationsource)

### `paginationSourceFromTable`

함수 · `packages/core/src/adapters/sources.ts`

TanStack 테이블 인스턴스에서 `PaginationSource` 를 만든다 — 쪽 상태와 행 수(`getRowCount`)를 읽고, 쪽 이동은 인스턴스에 맡긴다.

```ts
function paginationSourceFromTable<T extends RowData>(table: Table<T>): PaginationSource
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `table` | `Table<T>` | 해당 없음 (필수) | 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스. |

반환: `PaginationSource`

관련: [`PaginationSource`](api-engine.md#paginationsource)

### `parseDateValue`

함수 · `packages/core/src/filters/date.ts`

필터·셀 값(문자열 · Date · 숫자)을 날짜로 읽는다 — 못 읽으면 `null`.
시각 표기(`T`·공백·`:`)가 없는 `YYYY-MM-DD` 는 로컬 자정으로 읽고 `dateOnly: true` 로 표시한다.

```ts
function parseDateValue(value: unknown): ParsedDate | null
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `unknown` | 해당 없음 (필수) | 날짜·시각으로 파싱할 값. |

반환: `ParsedDate \| null`

관련: [`ParsedDate`](api-engine.md#parseddate)

### `parseTextLogic`

함수 · `packages/core/src/filters/text.ts`

전송 문자열 → 논리식. 글리프가 없거나 문법이 어긋나면 `null` — 입력창처럼 사용자 텍스트를 잃지 않아야 하는 곳의 관대한 판.
필터 판정(`matchText`)은 문법 위반을 평문으로 보지 않는다 — `readTextLogic` 을 쓴다.

```ts
function parseTextLogic(value: string): ParsedTextLogic | null
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `string` | 해당 없음 (필수) | 논리 검색어와 부정 조건으로 나눌 문자열. |

반환: `ParsedTextLogic \| null`

관련: [`ParsedTextLogic`](api-engine.md#parsedtextlogic)

### `pathKey`

함수 · `packages/core/src/grouping/grouping.ts`

경로를 문자열 키로 — 확장 상태의 Set 키. 열 id 안의 `=` 도 가려, 묶는 열을 바꿔도 다른 그룹의 키와 겹치지 않는다

```ts
function pathKey(path: GroupPath): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `path` | `GroupPath` | 해당 없음 (필수) | 속성은 [`GroupPath`](api-engine.md#grouppath) |

반환: `string`

관련: [`GroupPath`](api-engine.md#grouppath)

### `pathsToDepth`

함수 · `packages/core/src/grouping/groupRows.ts`

특정 깊이까지의 경로 키 — 단계 펼치기 용

```ts
function pathsToDepth<T>(nodes: Array<GroupTreeNode<T>>, depth: number): string[]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `nodes` | `Array<GroupTreeNode<T>>` | 해당 없음 (필수) | 그룹 트리의 노드 목록. |
| `depth` | `number` | 해당 없음 (필수) | 0부터 시작하는 그룹 깊이. |

반환: `string[]`

관련: [`GroupTreeNode`](api-engine.md#grouptreenode)

### `periodKind`

값 · `packages/core/src/filters/kinds/period.ts`

기간 토큰만 고르는 날짜 컬럼 — `date` kind 의 `inPeriod` 하나를 떼어 낸 것

```ts
const periodKind: FilterKind<"period", string, "inPeriod", unknown>
```

관련: [`FilterKind`](api-engine.md#filterkind)

### `pivotCellStages`

함수 · `packages/core/src/pivot/cellFilter.ts` · 안내: [피벗 색칠 · 차트 › 셀을 눌렀을 때 할 일을 직접 정하기](guides/pivot-visuals.md#셀을-눌렀을-때-할-일을-직접-정하기)

피벗 칸 하나의 원본 행 조건 — 행 · 열 축의 맨 위 단계부터의 값으로 요청 꼴 `filterStages` 를 만든다.
표의 지금 조건 **뒤에** 거는 단계라 두 모드 같은 행이 남는다(계약 그대로).
연도 · 연-월 · 날짜 · 금액 구간은 "이상 · 미만" 범위로 적는다. 조건으로 못 적는 값이 끼거나 8단계를 넘으면 `null`.

```ts
function pivotCellStages(axes: readonly [readonly PivotColumnSpec[], readonly PivotColumnSpec[]], rowValues: readonly unknown[], columnValues: readonly unknown[]): FilterStage[] | null
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `axes` | `readonly [readonly PivotColumnSpec[], readonly PivotColumnSpec[]]` | 해당 없음 (필수) | 깊이를 자르기 전의 축(경로 단계 포함). |
| `rowValues` | `readonly unknown[]` | 해당 없음 (필수) | 행 축 맨 위부터의 값(합계 칸이면 빈 배열). |
| `columnValues` | `readonly unknown[]` | 해당 없음 (필수) | 열 축 맨 위부터의 값(행 합계 칸이면 빈 배열). |

반환: `FilterStage[] \| null`

관련: [`PivotColumnSpec`](api-kokotable.md#pivotcolumnspec) · [`FilterStage`](api-kokotable.md#filterstage)

### `pivotMatrix`

함수 · `packages/core/src/addons/pivotCsv.ts`

표의 머리와 표시 행을 같은 순서로 추출한다. 파일 작성기와 인쇄가 공유한다.

```ts
function pivotMatrix(result: PivotResult, options?: PivotCsvOptions): (number | string | null)[][]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `result` | `PivotResult` | 해당 없음 (필수) | 속성은 [`PivotResult`](api-kokotable.md#pivotresult) |
| `options?` | `PivotCsvOptions` | `{}` | 속성은 [`PivotCsvOptions`](api-engine.md#pivotcsvoptions) |

반환: `(number \| string \| null)[][]`

관련: [`PivotResult`](api-kokotable.md#pivotresult) · [`PivotCsvOptions`](api-engine.md#pivotcsvoptions)

### `pivotParamKey`

값 · `packages/core/src/pivot/viewUrl.ts`

표 `urlSync` 의 파라미터 이름 → 피벗 보기 파라미터 이름(`tp` 면 `pv`)

```ts
function pivotParamKey(tableParamKey?: string): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `tableParamKey?` | `string` | `"tp"` | 설명 미기재 |

반환: `string`

### `pivotToCsv`

함수 · `packages/core/src/addons/pivotCsv.ts` · 안내: [피벗 설정 패널 › CSV와 복사](guides/pivot-panel.md#csv와-복사)

피벗의 머리 단계와 표시 행을 CSV로 내보낸다. 값 보기 계산은 반영하고, 단위와 반올림을 붙이지 않는다.

```ts
function pivotToCsv(result: PivotResult, options?: PivotCsvOptions): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `result` | `PivotResult` | 해당 없음 (필수) | 속성은 [`PivotResult`](api-kokotable.md#pivotresult) |
| `options?` | `PivotCsvOptions` | `{}` | 속성은 [`PivotCsvOptions`](api-engine.md#pivotcsvoptions) |

반환: `string`

관련: [`PivotResult`](api-kokotable.md#pivotresult) · [`PivotCsvOptions`](api-engine.md#pivotcsvoptions)

### `postRequest`

함수 · `packages/core/src/server/transport.ts`

JSON 꼴 `<KokoTable options={{ endpoint: "/api/…" }}>` 의 전송 — 함수를 못 싣는 직렬화 옵션만 주소를 받는다.
계약대로 `POST` 에 `TableRequest` 를 싣는다.

```ts
function postRequest<T>(url: string, fetchImpl: typeof fetch): GetRows<T>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `url` | `string` | 해당 없음 (필수) | 설명 미기재 |
| `fetchImpl` | `typeof fetch` | 해당 없음 (필수) | 설명 미기재 |

반환: `GetRows<T>`

관련: [`GetRows`](api-kokotable.md#getrows)

### `presetToSearchInitial`

함수 · `packages/core/src/addons/preset.ts`

`useTableSearch({ initial })` 에 넘길 검색 초기값 — 마운트 시점에 기본 프리셋을
적용할 때 쓴다. 연산자는 `initialState` 가 `deriveOperators(columns)` 위에 얹는다.
`presetToSearchState` 와 같이 `sanitizeSearchState(preset, columns)` 를 먼저 거친다 — `columns` 를 주는 것을 권한다.
`trusted` 에는 앱이 직접 쓴 초기값(정의의 `initial`)을 준다 — 거기 있는 선언 안 된 조건·`PAGE_SIZE_ALL` 은 지우지 않는다.

```ts
function presetToSearchInitial(preset: PresetSearchPart, columns?: TableColumnDefs<any>, trusted?: Partial<SearchState>): Partial<SearchState>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `preset` | `PresetSearchPart` | 해당 없음 (필수) | 속성은 [`PresetSearchPart`](api-engine.md#presetsearchpart) |
| `columns?` | `TableColumnDefs<any>` | 미기재 | 속성은 [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) |
| `trusted?` | `Partial<SearchState>` | 미기재 | 허용 목록을 정하는 신뢰할 수 있는 검색 초기 설정. |

반환: `Partial<SearchState>`

관련: [`PresetSearchPart`](api-engine.md#presetsearchpart) · [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) · [`SearchState`](api-engine.md#searchstate)

### `presetToSearchState`

함수 · `packages/core/src/addons/preset.ts`

프리셋의 검색 부분을 **완전한 SearchState** 로 만든다.

`table.search.setParams` 는 부분 상태를 받지 않으므로 현재 params 위에 얹는다.
연산자는 컬럼 기본값
(`baseOperators`, 보통 `search.operators`)이 새 컬럼을 보완하고, 프리셋 값이 덮어쓴다.
`columns` 를 주면 필터 값이 컬럼 kind 의 `codec.decode` 를 거친다.

프리셋은 저장소에서 온 값이라 먼저 `sanitizeSearchState(preset, columns)` 를 거친다 — 모양이 틀린 부분,
(`columns` 를 주면) 정의에 없는 컬럼·허용하지 않는 연산자는 버린다. 현재 식 열 슬롯의 조건은 살린다.

```ts
function presetToSearchState(preset: PresetSearchPart, current: SearchState, baseOperators?: Record<string, FilterOperator>, columns?: TableColumnDefs<any>): SearchState
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `preset` | `PresetSearchPart` | 해당 없음 (필수) | 속성은 [`PresetSearchPart`](api-engine.md#presetsearchpart) |
| `current` | `SearchState` | 해당 없음 (필수) | 속성은 [`SearchState`](api-engine.md#searchstate) |
| `baseOperators?` | `Record<string, FilterOperator>` | `current.columnFilterFns` | 저장된 연산자보다 먼저 적용할 기본 연산자 맵. |
| `columns?` | `TableColumnDefs<any>` | 미기재 | 속성은 [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) |

반환: `SearchState`

관련: [`PresetSearchPart`](api-engine.md#presetsearchpart) · [`SearchState`](api-engine.md#searchstate) · [`FilterOperator`](api-kokotable.md#filteroperator) · [`TableColumnDefs`](api-kokotable.md#tablecolumndefs)

### `pruneCascadeValues`

함수 · `packages/core/src/columnFilters/cascade.ts`

상위가 바뀌어 더 이상 고를 수 없게 된 하위 **값**을 걷어낸다.

안 걷어내면 화면에는 없는 값이 조건으로 남아 조용히 0건이 된다.
값 단위로 거른다 — 고른 둘 중 하나만 무효가 됐다고 조건을 통째로 버리면 결과가 조용히
**넓어져서**, 막으려던 것과 같은 크기의 사고가 반대 방향으로 난다.
남는 값이 없을 때만 그 필터를 버린다(빈 목록은 뜻이 모호하다).
선택지가 **비어 있으면 건너뛴다** — 선택지가 아직 안 실린 상태일 수 있어서,
그때 지우면 사용자가 고른 조건이 로딩 타이밍 때문에 날아간다.

```ts
function pruneCascadeValues(filters: ColumnFilterEntry[], options: CascadeOptionMap): ColumnFilterEntry[]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `filters` | `ColumnFilterEntry[]` | 해당 없음 (필수) | 속성은 [`ColumnFilterEntry`](api-engine.md#columnfilterentry) |
| `options` | `CascadeOptionMap` | 해당 없음 (필수) | 속성은 [`CascadeOptionMap`](api-engine.md#cascadeoptionmap) |

반환: `ColumnFilterEntry[]`

관련: [`ColumnFilterEntry`](api-engine.md#columnfilterentry) · [`CascadeOptionMap`](api-engine.md#cascadeoptionmap)

### `readTextLogic`

함수 · `packages/core/src/filters/text.ts`

전송 문자열 → 논리식. 글리프가 없으면 `null`(평문), 문법이 어긋나면 `TextLogicError` 를 던진다.

백엔드 `TextLogicValue.parse` 와 검사 순서 · 사유 문구가 같다 — 서버는 같은 입력을 400 으로 거절하고,
클라이언트 모드도 같은 사유로 조회 오류를 낸다(`runClientQuery`).

```ts
function readTextLogic(value: string): ParsedTextLogic | null
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `string` | 해당 없음 (필수) | 논리 검색어와 부정 조건으로 나눌 문자열. |

반환: `ParsedTextLogic \| null`

관련: [`ParsedTextLogic`](api-engine.md#parsedtextlogic)

### `readUrlSearchState`

함수 · `packages/core/src/state/useUrlSync.ts`

URL 에서 검색 조건을 읽는다 — `useTableSearch({ initial })` 에 그대로 넘긴다.

순수 함수이므로 훅을 호출하기 전에 검색 초기값을 읽을 수 있다.

다른 포맷: koko 인코딩(UTF-8 base64) 으로 읽히지 않으면 `fallback.decode` 를 부르고,
`paramKey` 가 없으면 `fallback.paramKeys` 를 차례로 읽는다. 첫 인자는 문자열(paramKey) 도 받는다.

주소창은 남이 만든 링크다 — 읽은 값(폴백 결과 포함)은 항상 `sanitizeSearchState(값, columns, sanitize)` 를
거친다. 모양이 틀린 링크도 throw 하지 않고, 못 쓰는 부분만 버린다.

```ts
function readUrlSearchState(paramKeyOrOptions?: string | ReadUrlSearchStateOptions): Partial<SearchState> | undefined
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `paramKeyOrOptions?` | `string \| ReadUrlSearchStateOptions` | `DEFAULT_URL_PARAM_KEY` | URL 검색 매개변수 키 또는 디코더·정제 옵션. |

반환: `Partial<SearchState> \| undefined`

관련: [`ReadUrlSearchStateOptions`](api-engine.md#readurlsearchstateoptions) · [`SearchState`](api-engine.md#searchstate)

### `reconcileColumnOrder`

함수 · `packages/core/src/addons/preset.ts`

저장된 columnOrder 를 현재 컬럼 정의와 맞춘다.

TanStack 은 order 배열에 없는 컬럼을 맨 뒤에 append 하므로, 프리셋 저장 이후
추가된 컬럼이 표 오른쪽 끝으로 밀려난다. 정의 순서상 바로 앞 컬럼 뒤에 끼워넣어
원래 자리에 가깝게 복원한다. 사라진 컬럼 id 는 제거.

```ts
function reconcileColumnOrder(currentIds: string[], storedOrder: string[]): string[]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `currentIds` | `string[]` | 해당 없음 (필수) | 현재 정의에 존재하는 열 ID 목록. |
| `storedOrder` | `string[]` | 해당 없음 (필수) | 프리셋에 저장된 열 ID 순서. |

반환: `string[]`

### `relationColumnsOf`

함수 · `packages/core/src/columns/presets/relation.ts`

관계 하위 컬럼 읽기 — 없으면 `undefined`

```ts
function relationColumnsOf(column: ColumnMetaSource): RelationInnerColumn[] | undefined
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column` | `ColumnMetaSource` | 해당 없음 (필수) | 속성은 [`ColumnMetaSource`](api-engine.md#columnmetasource) |

반환: `RelationInnerColumn[] \| undefined`

관련: [`ColumnMetaSource`](api-engine.md#columnmetasource) · [`RelationInnerColumn`](api-engine.md#relationinnercolumn)

### `relationConditionDefaultValue`

함수 · `packages/core/src/columns/presets/relation.ts`

하위 컬럼·연산자에 맞는 기본값 —
string `""` · number `0` · boolean `true` · select 첫 선택지 · isNull 계열 `true`.

```ts
function relationConditionDefaultValue(column?: RelationInnerColumn, operator?: RelationConditionOperator): RelationCondition["value"]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column?` | `RelationInnerColumn` | 미기재 | 속성은 [`RelationInnerColumn`](api-engine.md#relationinnercolumn) |
| `operator?` | `RelationConditionOperator` | 미기재 | 속성은 [`RelationConditionOperator`](api-engine.md#relationconditionoperator) |

반환: `RelationCondition["value"]`

관련: [`RelationInnerColumn`](api-engine.md#relationinnercolumn) · [`RelationConditionOperator`](api-engine.md#relationconditionoperator) · [`RelationCondition`](api-engine.md#relationcondition)

### `relationConditionOperators`

함수 · `packages/core/src/columns/presets/relation.ts`

이 하위 컬럼에 보일 연산자 — 컬럼 `operators` > `type` 표 > 전체

```ts
function relationConditionOperators(column?: RelationInnerColumn): readonly RelationConditionOperator[]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column?` | `RelationInnerColumn` | 미기재 | 속성은 [`RelationInnerColumn`](api-engine.md#relationinnercolumn) |

반환: `readonly RelationConditionOperator[]`

관련: [`RelationInnerColumn`](api-engine.md#relationinnercolumn) · [`RelationConditionOperator`](api-engine.md#relationconditionoperator)

### `relationKind`

값 · `packages/core/src/filters/kinds/relation.ts`

내장 관계(1:N) 필터 kind — 자식 행 조건 묶음(`hasAny`·`hasAll`)과 자식 유무(`hasChild`·`hasNotChild`)를 판정하고, 기본 연산자는 `hasAny` 다.

```ts
const relationKind: FilterKind<"relation", RelationKindValue, RelationOperator, unknown>
```

관련: [`FilterKind`](api-engine.md#filterkind) · [`RelationKindValue`](api-engine.md#relationkindvalue) · [`RelationOperator`](api-engine.md#relationoperator)

### `relationTreeKind`

함수 · `packages/core/src/filters/kinds/relation.ts`

나무 하위 컬럼이 있는 관계 열의 kind — 판정 · 요청 · 문구 모두 `expandRelationTrees` 를 거친 값으로 한다(클라이언트 · 서버가 같다).

```ts
function relationTreeKind(trees: RelationTreeLevels): FilterKind<"relation", RelationKindValue, RelationOperator, unknown>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `trees` | `RelationTreeLevels` | 해당 없음 (필수) | 나무 하위 컬럼 key → 단계 필드. |

반환: `FilterKind<"relation", RelationKindValue, RelationOperator, unknown>`

관련: [`RelationTreeLevels`](api-engine.md#relationtreelevels) · [`FilterKind`](api-engine.md#filterkind) · [`RelationKindValue`](api-engine.md#relationkindvalue) · [`RelationOperator`](api-engine.md#relationoperator)

### `relationTreeLevels`

함수 · `packages/core/src/filters/kinds/relation.ts`

하위 컬럼 목록에서 나무(`type: "tree"`)만 골라 key → 단계 필드로.

```ts
function relationTreeLevels(columns: ReadonlyArray<{ key: string; type?: string; levels?: readonly string[] }> | undefined): Map<string, readonly string[]>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `columns` | `ReadonlyArray<{ key: string; type?: string; levels?: readonly string[] }> \| undefined` | 해당 없음 (필수) | 설명 미기재 |

반환: `Map<string, readonly string[]>`

### `resolveCascadeOptions`

함수 · `packages/core/src/columnFilters/cascade.ts`

상위 필터 값에 따라 하위 컬럼의 선택지를 좁힌다 — `options: cascade({ dependsOn, items })` 열.
항목의 `parent` 가 상위 열에서 고른 값(글자로 비교 — 필터 값은 글자로 실린다)인 것만 남긴다.

**상위가 안 골라졌으면 빈 목록**이다. 전체를 보여 주면 상위와 무관한 값을 고를 수
있게 되고, 그렇게 만들어진 조합은 서버에서 0건이 된다. 항목을 아직 불러오는 중이면 건너뛴다.

```ts
function resolveCascadeOptions<T extends RowData>(columns: TableColumnDefs<T>, filters: ColumnFilterEntry[]): CascadeOptionMap
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `columns` | `TableColumnDefs<T>` | 해당 없음 (필수) | 속성은 [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) |
| `filters` | `ColumnFilterEntry[]` | 해당 없음 (필수) | 속성은 [`ColumnFilterEntry`](api-engine.md#columnfilterentry) |

반환: `CascadeOptionMap`

관련: [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) · [`ColumnFilterEntry`](api-engine.md#columnfilterentry) · [`CascadeOptionMap`](api-engine.md#cascadeoptionmap)

### `resolveDataKind`

함수 · `packages/core/src/filters/registry.ts`

컬럼 필터를 고를 데이터 종류(`DataKind`)를 정한다 — 백엔드 `column_type` 의 클라이언트 대응물이다.
kind 의 `dataKind` → 관계 variant → `meta.dataType` → `filter.variant` 순으로 보고, 모르면 `"text"`.

```ts
function resolveDataKind<T extends RowData>(column?: TableColumnDef<T>): DataKind
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column?` | `TableColumnDef<T>` | 미기재 | 속성은 [`TableColumnDef`](api-engine.md#tablecolumndef) |

반환: `DataKind`

관련: [`TableColumnDef`](api-engine.md#tablecolumndef) · [`DataKind`](api-engine.md#datakind)

### `resolveDefinitionMode`

함수 · `packages/core/src/definition/types.ts`

`mode` 미지정 시의 판정 — `server` 가 있으면 서버 모드

```ts
function resolveDefinitionMode<T extends RowData>(definition: TableDefinition<T>): TableMode
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `definition` | `TableDefinition<T>` | 해당 없음 (필수) | 설명 미기재 |

반환: `TableMode`

관련: [`TableMode`](api-engine.md#tablemode)

### `resolveExportFormatter`

함수 · `packages/core/src/addons/exportData.ts`

컬럼에 쓸 포맷터. `when` 이 참인 정의(등록 순서) → `id === dataType` → 없음(`undefined`).
`id` 가 dataType 과 같아도 `when` 이 있으면 조건으로만 판단한다.

```ts
function resolveExportFormatter(column: ExportColumn, registry?: Registry<ExportFormatterDef>): ExportFormatterDef | undefined
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column` | `ExportColumn` | 해당 없음 (필수) | 속성은 [`ExportColumn`](api-engine.md#exportcolumn) |
| `registry?` | `Registry<ExportFormatterDef>` | `exportFormatters` | 속성은 [`Registry`](api-engine.md#registry) |

반환: `ExportFormatterDef \| undefined`

관련: [`ExportColumn`](api-engine.md#exportcolumn) · [`Registry`](api-engine.md#registry) · [`ExportFormatterDef`](api-kokotable.md#exportformatterdef)

### `resolveFilterKind`

함수 · `packages/core/src/filters/kind.ts`

컬럼의 `filter.kind`(객체 또는 등록 id)를 kind 객체로 푼다 — kind 가 없거나 id 가 미등록이면 undefined.

```ts
function resolveFilterKind<T extends RowData>(column: TableColumnDef<T> | undefined, store?: FilterKindStore): AnyFilterKind | undefined
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column` | `TableColumnDef<T> \| undefined` | 해당 없음 (필수) | 속성은 [`TableColumnDef`](api-engine.md#tablecolumndef) |
| `store?` | `FilterKindStore` | `filterKinds` | 속성은 [`FilterKindStore`](api-engine.md#filterkindstore) |

반환: `AnyFilterKind \| undefined`

관련: [`TableColumnDef`](api-engine.md#tablecolumndef) · [`FilterKindStore`](api-engine.md#filterkindstore) · [`AnyFilterKind`](api-engine.md#anyfilterkind)

### `resolveFilterKindRef`

함수 · `packages/core/src/filters/kind.ts`

`filter.kind` (객체 또는 id) → kind 객체. id 가 미등록이면 undefined (variant 경로로 폴백)

```ts
function resolveFilterKindRef(ref: FilterKindRef | undefined, store?: FilterKindStore): AnyFilterKind | undefined
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `ref` | `FilterKindRef \| undefined` | 해당 없음 (필수) | 속성은 [`FilterKindRef`](api-engine.md#filterkindref) |
| `store?` | `FilterKindStore` | `filterKinds` | 속성은 [`FilterKindStore`](api-engine.md#filterkindstore) |

반환: `AnyFilterKind \| undefined`

관련: [`FilterKindRef`](api-engine.md#filterkindref) · [`FilterKindStore`](api-engine.md#filterkindstore) · [`AnyFilterKind`](api-engine.md#anyfilterkind)

### `resolveMode`

함수 · `packages/core/src/hooks/useTableData.ts`

`mode` 가 없으면 `queryFn` 유무로 서버·클라이언트 모드를 판정한다.

```ts
function resolveMode<T extends RowData>(options: TableDataOptions<T>): TableMode
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `options` | `TableDataOptions<T>` | 해당 없음 (필수) | 속성은 [`TableDataOptions`](api-engine.md#tabledataoptions) |

반환: `TableMode`

관련: [`TableDataOptions`](api-engine.md#tabledataoptions) · [`TableMode`](api-engine.md#tablemode)

### `resolveOperatorOptions`

함수 · `packages/core/src/columnFilters/deriveOperators.ts`

`filter.operators` > kind 의 `offered`(없으면 전체) > `OPERATORS_BY_VARIANT[variant]`

```ts
function resolveOperatorOptions<T extends RowData>(column: TableColumnDef<T>): readonly FilterOperator[]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column` | `TableColumnDef<T>` | 해당 없음 (필수) | 속성은 [`TableColumnDef`](api-engine.md#tablecolumndef) |

반환: `readonly FilterOperator[]`

관련: [`TableColumnDef`](api-engine.md#tablecolumndef) · [`FilterOperator`](api-kokotable.md#filteroperator)

### `resolvePeriod`

함수 · `packages/core/src/filters/date.ts`

토큰 → 반열림 [start, end). 모르는 토큰이면 null

```ts
function resolvePeriod(token: string, now?: Date): [Date, Date] | null
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `token` | `string` | 해당 없음 (필수) | today·thisMonth 등 상대 기간 토큰. |
| `now?` | `Date` | `new Date()` | 상대 기간을 계산할 기준 시각. |

반환: `[Date, Date] \| null`

### `resolveVariant`

함수 · `packages/core/src/columnFilters/deriveOperators.ts`

`filter.variant` > kind 의 힌트(`variant`/`dataKind`) > `meta.dataType` 유추

```ts
function resolveVariant<T extends RowData>(column: TableColumnDef<T>): FilterVariant
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column` | `TableColumnDef<T>` | 해당 없음 (필수) | 속성은 [`TableColumnDef`](api-engine.md#tablecolumndef) |

반환: `FilterVariant`

관련: [`TableColumnDef`](api-engine.md#tablecolumndef) · [`FilterVariant`](api-kokotable.md#filtervariant)

### `rowContextOf`

함수 · `packages/core/src/rows/rowId.ts`

TanStack 행 → 정의의 행 콜백이 받는 문맥

```ts
function rowContextOf<T extends RowData>(row: Row<T>): TableRowContext
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `row` | `Row<T>` | 해당 없음 (필수) | 대상 행. |

반환: `TableRowContext`

관련: [`TableRowContext`](api-kokotable.md#tablerowcontext)

### `runClientPivot`

함수 · `packages/core/src/pivot/runClientPivot.ts` · 안내: [피벗 페이지 나누기 › 서버가 돌려줄 것](guides/pivot-pages.md#서버가-돌려줄-것)

클라이언트 피벗 — 백엔드 `PivotBuilder` 와 같은 계약으로 계산한다.

두 축은 **동등**하다. 행/열 전환은 `axes` 를 뒤집으면 되고 별도 경로가 없다.

```ts
function runClientPivot<T extends RowData>(rows: T[], spec: PivotSpec, options?: PivotOptions<T>): PivotResult
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `rows` | `T[]` | 해당 없음 (필수) | 처리할 원본 행 목록. |
| `spec` | `PivotSpec` | 해당 없음 (필수) | 속성은 [`PivotSpec`](api-kokotable.md#pivotspec) |
| `options?` | `PivotOptions<T>` | `{}` | 속성은 [`PivotOptions`](api-engine.md#pivotoptions) |

반환: `PivotResult`

관련: [`PivotSpec`](api-kokotable.md#pivotspec) · [`PivotOptions`](api-engine.md#pivotoptions) · [`PivotResult`](api-kokotable.md#pivotresult)

### `runClientQuery`

함수 · `packages/core/src/client/runClientQuery.ts` · 안내: [클라이언트 모드 › 화면 없이 계산하기](guides/client-mode.md#화면-없이-계산하기)

클라이언트 모드의 전체 파이프라인 — 서버 QueryBuilder 와 같은 순서로 적용한다.
(기존 필터 → 명시한 단계 → 정렬 → 페이지)
서버가 400 을 내는 필터 값이면 `FilterValueError`(`status` 400)를 던진다.

```ts
function runClientQuery<T extends RowData>(rows: T[], columns: TableColumnDefs<T>, request: TableRequest, options?: ClientQueryOptions<T>): ClientQueryResult<T>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `rows` | `T[]` | 해당 없음 (필수) | 처리할 원본 행 목록. |
| `columns` | `TableColumnDefs<T>` | 해당 없음 (필수) | 속성은 [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) |
| `request` | `TableRequest` | 해당 없음 (필수) | 속성은 [`TableRequest`](api-kokotable.md#tablerequest) |
| `options?` | `ClientQueryOptions<T>` | `{}` | 속성은 [`ClientQueryOptions`](api-engine.md#clientqueryoptions) |

반환: `ClientQueryResult<T>`

관련: [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) · [`TableRequest`](api-kokotable.md#tablerequest) · [`ClientQueryOptions`](api-engine.md#clientqueryoptions) · [`ClientQueryResult`](api-engine.md#clientqueryresult)

### `sanitizePivotSpec`

함수 · `packages/core/src/addons/preset.ts`

저장소에서 온 피벗 명세의 모양 검사 — 축 배열 둘(빈 축 허용) · 값 1개 이상이 아니면 통째로 버린다(`undefined`).
축 · 값 항목 중 틀린 것은 빼고, 깊이 · 열 상한 · having 도 틀리면 그 칸만 버린다. 갈래(`path`)는 싣지 않는다 —
프리셋은 "어떤 보기" 이고, 들어간 갈래는 그때의 자료에 묶인 값이라서.
열 이름이 정의에 있는지는 보지 않는다 — 서버 모드에서는 백엔드가 모르는 열을 거절하고, 클라이언트 모드에서는 빈 칸이 된다.

```ts
function sanitizePivotSpec(raw: unknown): PivotSpec | undefined
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `raw` | `unknown` | 해당 없음 (필수) | 설명 미기재 |

반환: `PivotSpec \| undefined`

관련: [`PivotSpec`](api-kokotable.md#pivotspec)

### `sanitizeSearchState`

함수 · `packages/core/src/state/sanitizeSearchState.ts`

신뢰할 수 없는 값(URL·popstate·프리셋 저장소) → 안전한 `Partial<SearchState>`. **throw 하지 않는다.**

`columns` 를 주면 그 정의에 없는 id·허용하지 않는 연산자·검증을 못 넘는 식 열을 버린다. 없으면 모양만 고치고
식 열은 버린다. 규칙 전체는 파일 머리 주석.

```ts
const initial = sanitizeSearchState(JSON.parse(untrusted), definition.columns);
```

```ts
function sanitizeSearchState<T extends RowData = RowData>(raw: unknown, columns?: TableColumnDefs<T>, options?: SanitizeSearchStateOptions): Partial<SearchState>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `raw` | `unknown` | 해당 없음 (필수) | 외부에서 읽은 검증되지 않은 검색 상태. |
| `columns?` | `TableColumnDefs<T>` | 미기재 | 속성은 [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) |
| `options?` | `SanitizeSearchStateOptions` | `{}` | 속성은 [`SanitizeSearchStateOptions`](api-engine.md#sanitizesearchstateoptions) |

반환: `Partial<SearchState>`

관련: [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) · [`SanitizeSearchStateOptions`](api-engine.md#sanitizesearchstateoptions) · [`SearchState`](api-engine.md#searchstate)

### `selectOptionLabel`

함수 · `packages/core/src/columns/labels.ts`

컬럼 하나의 저장값 → 선택지 라벨. 선택지가 없거나 값이 목록에 없으면 undefined.

셀·그룹 행·피벗 축이 **같은 규칙**을 쓰도록 여기 하나만 둔다 — 한쪽만 해석하면
같은 값이 그룹 헤더에서는 "완료", 셀에서는 "3" 으로 보인다.

```ts
function selectOptionLabel(column: ColumnMetaSource, value: unknown): string | undefined
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column` | `ColumnMetaSource` | 해당 없음 (필수) | 속성은 [`ColumnMetaSource`](api-engine.md#columnmetasource) |
| `value` | `unknown` | 해당 없음 (필수) | 표시 이름을 구할 선택지 값. |

반환: `string \| undefined`

관련: [`ColumnMetaSource`](api-engine.md#columnmetasource)

### `selectOptionsOf`

함수 · `packages/core/src/columns/read.ts`

열의 선택지(저장 모양, 값은 글자) — `options` 의 고정 목록, 또는 `load(fn)` 으로 불러온 것. 없거나 아직 못 불렀으면 `undefined`.
'전체' 항목이 앞에 붙어 있을 수 있다(`filter.allOption`).

```ts
function selectOptionsOf(column: ColumnMetaSource): SelectOption[] | undefined
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column` | `ColumnMetaSource` | 해당 없음 (필수) | 속성은 [`ColumnMetaSource`](api-engine.md#columnmetasource) |

반환: `SelectOption[] \| undefined`

관련: [`ColumnMetaSource`](api-engine.md#columnmetasource) · [`SelectOption`](api-engine.md#selectoption)

### `selectionSourceFromTable`

함수 · `packages/core/src/adapters/sources.ts`

TanStack 테이블 인스턴스에서 `SelectionSource` 를 만든다 — 지금 쪽의 고른 행에 다른 쪽에서 고른 행까지 더해 낸다.
전체 선택 · 판정은 보이는 쪽 기준이고, `deselectAll` 은 다른 쪽 선택까지 지운다.

```ts
function selectionSourceFromTable<T extends RowData>(table: Table<T>): SelectionSource<T>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `table` | `Table<T>` | 해당 없음 (필수) | 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스. |

반환: `SelectionSource<T>`

관련: [`SelectionSource`](api-engine.md#selectionsource)

### `serializeFilterValue`

함수 · `packages/core/src/filters/kind.ts`

요청에 실을 값 — `operators[op].serialize`, 없으면 그대로

```ts
function serializeFilterValue(kind: AnyFilterKind | undefined, operator: string | undefined, value: unknown): unknown
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `kind` | `AnyFilterKind \| undefined` | 해당 없음 (필수) | 속성은 [`AnyFilterKind`](api-engine.md#anyfilterkind) |
| `operator` | `string \| undefined` | 해당 없음 (필수) | 필터 값을 비교할 연산자. |
| `value` | `unknown` | 해당 없음 (필수) | 전송 형식으로 직렬화할 필터 값. |

반환: `unknown`

관련: [`AnyFilterKind`](api-engine.md#anyfilterkind)

### `serverAggregationKeys`

함수 · `packages/core/src/grouping/aggregate.ts`

백엔드가 계산할 수 있는 집계 키

```ts
function serverAggregationKeys(registry?: Registry<AggregationDef>): AggregationId[]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `registry?` | `Registry<AggregationDef>` | `aggregations` | 속성은 [`Registry`](api-engine.md#registry) |

반환: `AggregationId[]`

관련: [`Registry`](api-engine.md#registry) · [`AggregationDef`](api-kokotable.md#aggregationdef) · [`AggregationId`](api-kokotable.md#aggregationid)

### `serverPivotResult`

함수 · `packages/core/src/server/serverPivot.ts`

서버 피벗 응답 → 렌더러가 쓰는 `PivotResult`.

클라이언트 계산(`runClientPivot`)과 **같은 타입**을 내므로 `PivotTable` 은
어느 쪽에서 왔는지 몰라도 된다. 데이터 규모에 따라 계산 위치만 갈아끼운다.

서버는 평평한 행을 주므로 행 축 컬럼값을 따라 트리로 되접는다.

```ts
function serverPivotResult(response: ServerPivotResponse, options?: ServerPivotOptions): PivotResult
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `response` | `ServerPivotResponse` | 해당 없음 (필수) | 속성은 [`ServerPivotResponse`](api-engine.md#serverpivotresponse) |
| `options?` | `ServerPivotOptions` | `{}` | 속성은 [`ServerPivotOptions`](api-engine.md#serverpivotoptions) |

반환: `PivotResult`

관련: [`ServerPivotResponse`](api-engine.md#serverpivotresponse) · [`ServerPivotOptions`](api-engine.md#serverpivotoptions) · [`PivotResult`](api-kokotable.md#pivotresult)

### `serverPivotResultFromLong`

함수 · `packages/core/src/server/serverPivot.ts` · 안내: [서버 피벗 › usePivot 없이 요청하기](guides/pivot-server.md#usepivot-없이-요청하기)

long 형식 서버 피벗 응답 → `PivotResult`.

`spec` 은 그 응답을 받으려고 보낸 피벗 스펙이다 — 응답에는 행/열 구분이 없어서 축 순서·값 키를 거기서 읽는다.
같은 원본에 `runClientPivot(rows, spec)` 을 돌린 결과와 같은 모양·같은 뜻을 낸다:
축 값 오름차순(NULL 뒤), 열 상한 `maxPivotValues`, 말단 행 `having`, 합계는 덮는 fact 전체의 집계.
응답에 꼭짓점 fact(`rolled_up`, 명세의 `subtotals: true`)가 있으면 상위 행 · 행 합계 · 열 합계 · 총계는 그 값(원본에서 다시 센 값)이다.
다른 점은 `count` 가 원본 행 수가 아니라 그 행이 덮는 fact 수라는 것 하나다.

```ts
function serverPivotResultFromLong<T = unknown>(response: ServerPivotLongResponse, spec: PivotSpec, options?: ServerPivotLongOptions<T>): PivotResult
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `response` | `ServerPivotLongResponse` | 해당 없음 (필수) | 속성은 [`ServerPivotLongResponse`](api-engine.md#serverpivotlongresponse) |
| `spec` | `PivotSpec` | 해당 없음 (필수) | 속성은 [`PivotSpec`](api-kokotable.md#pivotspec) |
| `options?` | `ServerPivotLongOptions<T>` | `{}` | 속성은 [`ServerPivotLongOptions`](api-engine.md#serverpivotlongoptions) |

반환: `PivotResult`

관련: [`ServerPivotLongResponse`](api-engine.md#serverpivotlongresponse) · [`PivotSpec`](api-kokotable.md#pivotspec) · [`ServerPivotLongOptions`](api-engine.md#serverpivotlongoptions) · [`PivotResult`](api-kokotable.md#pivotresult)

### `setAggRender`

함수 · `packages/core/src/columns/presets/composite.ts`

합성 집계 렌더러 쓰기 — `aggRenderOf` 의 짝.

프리셋을 소비 앱에서 다시 정의할 때 쓰는 공개 통로다 — 렌더러가 그룹 행 집계 셀에서 읽는다.
이 슬라이스를 쓰는 유일한 공식 방법이라, 임의 meta 키를 쓸 길은 여전히 열지 않는다.

```ts
function setAggRender<B extends ColumnBuilder<any, any, any>>(builder: B, aggRender: AggRenderFn): B
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `builder` | `B` | 해당 없음 (필수) | 설정을 적용할 열 빌더. |
| `aggRender` | `AggRenderFn` | 해당 없음 (필수) | 속성은 [`AggRenderFn`](api-engine.md#aggrenderfn) |

반환: `B`

관련: [`AggRenderFn`](api-engine.md#aggrenderfn)

### `setLinearConfig`

함수 · `packages/core/src/columns/presets/linear.ts`

선형결합 기본 설정 쓰기 — `linearConfigOf` 의 짝. 값에 실려 wire 로 나가는 쪽이다.

프리셋을 소비 앱에서 다시 정의할 때 쓰는 공개 통로다 — 렌더러가 읽어 필터 값의 초기 모양(relation·target_fk·quantity_field)을 만든다.
이 슬라이스를 쓰는 유일한 공식 방법이라, 임의 meta 키를 쓸 길은 여전히 열지 않는다.

```ts
function setLinearConfig<B extends ColumnBuilder<any, any, any>>(builder: B, config: Partial<LinearFilterValue>): B
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `builder` | `B` | 해당 없음 (필수) | 설정을 적용할 열 빌더. |
| `config` | `Partial<LinearFilterValue>` | 해당 없음 (필수) | 선형 필터의 테이블·대상·측정값 연결 설정. |

반환: `B`

관련: [`LinearFilterValue`](api-engine.md#linearfiltervalue)

### `setLinearEditor`

함수 · `packages/core/src/columns/presets/linear.ts`

선형결합 편집기 재료 쓰기 — `linearEditorOf` 의 짝. 값이 아니라 화면 재료다.

프리셋을 소비 앱에서 다시 정의할 때 쓰는 공개 통로다 — 렌더러가 읽어 대상 검색(`searchFn`)·후보·수량 사용 여부를 정한다.
이 슬라이스를 쓰는 유일한 공식 방법이라, 임의 meta 키를 쓸 길은 여전히 열지 않는다.

```ts
function setLinearEditor<B extends ColumnBuilder<any, any, any>>(builder: B, editor: LinearEditorMeta): B
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `builder` | `B` | 해당 없음 (필수) | 설정을 적용할 열 빌더. |
| `editor` | `LinearEditorMeta` | 해당 없음 (필수) | 속성은 [`LinearEditorMeta`](api-engine.md#lineareditormeta) |

반환: `B`

관련: [`LinearEditorMeta`](api-engine.md#lineareditormeta)

### `setRelationColumns`

함수 · `packages/core/src/columns/presets/relation.ts`

관계 하위 컬럼 쓰기 — `relationColumnsOf` 의 짝.

프리셋을 소비 앱에서 다시 정의할 때 쓰는 공개 통로다 — 렌더러의 조건 편집기가 읽는다.
이 슬라이스를 쓰는 유일한 공식 방법이라, 임의 meta 키를 쓸 길은 여전히 열지 않는다.

```ts
function setRelationColumns<B extends ColumnBuilder<any, any, any>>(builder: B, columns: RelationInnerColumn[]): B
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `builder` | `B` | 해당 없음 (필수) | 설정을 적용할 열 빌더. |
| `columns` | `RelationInnerColumn[]` | 해당 없음 (필수) | 속성은 [`RelationInnerColumn`](api-engine.md#relationinnercolumn) |

반환: `B`

관련: [`RelationInnerColumn`](api-engine.md#relationinnercolumn)

### `sortExpandsToOf`

함수 · `packages/core/src/sorting/sortMeta.ts`

정렬 대체 필드 읽기 — 없으면 `undefined`

```ts
function sortExpandsToOf(column: ColumnMetaSource): string[] | undefined
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column` | `ColumnMetaSource` | 해당 없음 (필수) | 속성은 [`ColumnMetaSource`](api-engine.md#columnmetasource) |

반환: `string[] \| undefined`

관련: [`ColumnMetaSource`](api-engine.md#columnmetasource)

### `sortSource`

함수 · `packages/core/src/sorting/source.ts`

정렬 계약 — 검색 상태에서.

토글 순환은 TanStack 기본과 같다: 해제 -> 오름차순 -> 내림차순 -> 해제.
컬럼이 `setSort({ descFirst: true })` 면 그 컬럼만 **내림차순부터** 돈다
(해제 -> 내림 -> 오름 -> 해제). 선언하지 않은 컬럼은 지금 그대로다.
`multi` 를 주면 기존 정렬을 유지한 채 뒤에 붙이고, 이미 정렬 중인 열은 제자리에서 바꾼다.

```ts
function sortSource<T extends RowData>(search: TableSearch<T>, props?: Pick<SortSource, "multi">): SortSource
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `search` | `TableSearch<T>` | 해당 없음 (필수) | 정렬을 읽고 쓸 검색 상태. |
| `props` | `Pick<SortSource, "multi">` | 해당 없음 (필수) | 설명 미기재 |
| `props.multi?` | `boolean \| undefined` | `true` | 여러 열로 정렬할 수 있는지 여부. false 면 `toggleSort` 의 `multi` 를 무시한다. |

반환: `SortSource`

관련: [`TableSearch`](api-engine.md#tablesearch) · [`SortSource`](api-engine.md#sortsource)

### `sortSourceFromTable`

함수 · `packages/core/src/sorting/source.ts`

TanStack 테이블 인스턴스에서 `SortSource` 를 만든다 — `useDataTable` 인스턴스면 붙은 검색 상태의 `sortSource` 를 쓰고,
아니면 인스턴스의 정렬 상태와 컬럼 토글에 맡긴다.

```ts
function sortSourceFromTable<T extends RowData>(table: Table<T>): SortSource
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `table` | `Table<T>` | 해당 없음 (필수) | 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스. |

반환: `SortSource`

관련: [`SortSource`](api-engine.md#sortsource)

### `splitCascadePath`

함수 · `packages/core/src/filters/kinds/cascade.ts`

필터 값 하나를 단계별 값으로 가른다.

```ts
function splitCascadePath(value: unknown): string[]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `unknown` | 해당 없음 (필수) | 설명 미기재 |

반환: `string[]`

### `splitCascadePaths`

함수 · `packages/core/src/filters/kinds/cascade.ts`

경로 값 목록 → 단계 필드별 목록. 단계 필터끼리는 AND 라서, 얕은 선택("경기 전체")과 깊은 선택("서울 › 강남구")을
섞으려면 입력이 얕은 선택을 아래 단계 자손으로 미리 펴서 넣는다(나무 입력이 그렇게 한다 — 연결(cascade) 필터와 같은 규칙).

```ts
function splitCascadePaths(value: unknown, levels: readonly string[]): Array<{ id: string; value: string[] }>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `unknown` | 해당 없음 (필수) | 경로 값 목록. |
| `levels` | `readonly string[]` | 해당 없음 (필수) | 단계 필드(위 → 아래). |

반환: `Array<{ id: string; value: string[] }>`

### `textKind`

값 · `packages/core/src/filters/kinds/text.ts`

내장 텍스트 필터 kind — 백엔드 텍스트 연산자 전부를 받고, 기본 연산자는 `fuzzy` 다.

```ts
const textKind: FilterKind<"text", TextFilterValue, TextOperator, unknown>
```

관련: [`FilterKind`](api-engine.md#filterkind) · [`TextFilterValue`](api-engine.md#textfiltervalue) · [`TextOperator`](api-engine.md#textoperator)

### `textLogicError`

함수 · `packages/core/src/filters/text.ts`

논리식 문법 위반의 사유 — 글리프가 없거나 문법이 맞으면 `undefined`. 입력창이 경고 문구로 쓴다.

```ts
function textLogicError(value: string): string | undefined
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `string` | 해당 없음 (필수) | 검사할 입력 문자열. |

반환: `string \| undefined`

### `toAiColumnType`

함수 · `packages/core/src/addons/aiColumnMeta.ts`

`filter.variant`(없으면 dataType 유추) → AI 계약 타입

```ts
function toAiColumnType<T extends RowData>(column: TableColumnDef<T, any>): AiColumnType
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column` | `TableColumnDef<T, any>` | 해당 없음 (필수) | 속성은 [`TableColumnDef`](api-engine.md#tablecolumndef) |

반환: `AiColumnType`

관련: [`TableColumnDef`](api-engine.md#tablecolumndef) · [`AiColumnType`](api-engine.md#aicolumntype)

### `toContentSource`

함수 · `packages/core/src/adapters/sources.ts`

테이블 인스턴스나 `ContentSource` 를 받아 `ContentSource` 로 맞춘다 — 컴포넌트 진입점에서 한 번 부른다.

```ts
function toContentSource<T extends RowData>(src: AnyContentSource<T>): ContentSource<T>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `src` | `AnyContentSource<T>` | 해당 없음 (필수) | 속성은 [`AnyContentSource`](api-engine.md#anycontentsource) |

반환: `ContentSource<T>`

관련: [`AnyContentSource`](api-engine.md#anycontentsource) · [`ContentSource`](api-engine.md#contentsource)

### `toDateOnly`

함수 · `packages/core/src/utils/dateText.ts`

`Date` 인스턴스·ISO 시각 문자열을 `YYYY-MM-DD` 로. 그 외는 원값 (배열은 원소별).
바뀐 원소가 없으면 **같은 배열 참조**를 돌려준다 — codec 이 "변경 없음" 을 참조로 판단한다.

```ts
function toDateOnly(value: unknown): unknown
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `unknown` | 해당 없음 (필수) | 날짜만 남길 원본 날짜 값. |

반환: `unknown`

### `toFilterSource`

함수 · `packages/core/src/adapters/sources.ts`

컴포넌트 진입점에서 한 번 정규화한다

```ts
function toFilterSource<T extends RowData>(src: AnyFilterSource<T>): FilterSource
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `src` | `AnyFilterSource<T>` | 해당 없음 (필수) | 속성은 [`AnyFilterSource`](api-engine.md#anyfiltersource) |

반환: `FilterSource`

관련: [`AnyFilterSource`](api-engine.md#anyfiltersource) · [`FilterSource`](api-engine.md#filtersource)

### `toListFilterValue`

함수 · `packages/core/src/filters/list.ts`

리스트 연산자의 값은 **항상 배열**이어야 한다.

서버 `ListFilter.apply` 는 `if "" in value` 를 문자열에도 그대로 돌려 스칼라
`"NORMAL"` 을 글자 단위 리스트 `['N','O',…]` 로 쪼갠다 — enum 컬럼에서 500 이
났던 원인이다. 요청을 만드는 쪽(`TableSearch.request`)과 클라이언트 매칭이
같은 규칙으로 감싼다. 센티널(`EMPTY`, `_ALL_SELECTED`)도 배열 원소가 되어
의미가 보존된다.

```ts
function toListFilterValue(value: unknown): unknown[]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `unknown` | 해당 없음 (필수) | 선택 값 배열로 정규화할 필터 값. |

반환: `unknown[]`

### `toNumber`

함수 · `packages/core/src/filters/number.ts`

문자열 값을 숫자로 (실패 시 원본 유지 — 백엔드 `_to_number` 와 같다)

```ts
function toNumber(value: unknown): unknown
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `unknown` | 해당 없음 (필수) | 숫자로 변환할 값. |

반환: `unknown`

### `toPaginationSource`

함수 · `packages/core/src/adapters/sources.ts`

테이블 인스턴스나 `PaginationSource` 를 받아 `PaginationSource` 로 맞춘다 — 컴포넌트 진입점에서 한 번 부른다.

```ts
function toPaginationSource<T extends RowData>(src: AnyPaginationSource<T>): PaginationSource
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `src` | `AnyPaginationSource<T>` | 해당 없음 (필수) | 속성은 [`AnyPaginationSource`](api-engine.md#anypaginationsource) |

반환: `PaginationSource`

관련: [`AnyPaginationSource`](api-engine.md#anypaginationsource) · [`PaginationSource`](api-engine.md#paginationsource)

### `toRegistry`

함수 · `packages/core/src/registry.ts`

배열 · 레지스트리 · undefined 를 모두 레지스트리로 (배열은 `base` 위에 add)

```ts
function toRegistry<Def extends { id: string }>(value: Def[] | Registry<Def> | undefined, base?: Def[]): Registry<Def>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `Def[] \| Registry<Def> \| undefined` | 해당 없음 (필수) | 등록 항목 배열·레지스트리 또는 미지정 값. |
| `base?` | `Def[]` | `[]` | 입력이 배열일 때 그 앞에 합칠 기본 항목 목록. |

반환: `Registry<Def>`

관련: [`Registry`](api-engine.md#registry)

### `toSelectionSource`

함수 · `packages/core/src/adapters/sources.ts`

테이블 인스턴스나 `SelectionSource` 를 받아 `SelectionSource` 로 맞춘다 — 컴포넌트 진입점에서 한 번 부른다.

```ts
function toSelectionSource<T extends RowData>(src: AnySelectionSource<T>): SelectionSource<T>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `src` | `AnySelectionSource<T>` | 해당 없음 (필수) | 속성은 [`AnySelectionSource`](api-engine.md#anyselectionsource) |

반환: `SelectionSource<T>`

관련: [`AnySelectionSource`](api-engine.md#anyselectionsource) · [`SelectionSource`](api-engine.md#selectionsource)

### `toServerSpec`

함수 · `packages/core/src/server/usePivot.ts` · 안내: [서버 피벗 › usePivot 없이 요청하기](guides/pivot-server.md#usepivot-없이-요청하기)

서버 계약의 피벗 명세 — 백엔드 넷은 `max_pivot_values` 로 열 상한을 읽고(프론트 이름 그대로면 무시돼 상한이 50 으로 돌아갔다),
집계는 대문자 계약 이름(`"SUM"`)만 받는다. 명세의 `agg: "sum"` 은 여기서 바꾼다.
값 · having 에 고유 개수가 있으면 `subtotals: true` 를 실어 소계 · 총계 꼭짓점 fact 도 받는다. having 만 쓰는 원본은 값으로 함께 묻는다.

```ts
function toServerSpec(spec: PivotSpec): PivotSpec
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `spec` | `PivotSpec` | 해당 없음 (필수) | 속성은 [`PivotSpec`](api-kokotable.md#pivotspec) |

반환: `PivotSpec`

관련: [`PivotSpec`](api-kokotable.md#pivotspec)

### `toSortSource`

함수 · `packages/core/src/sorting/source.ts`

테이블 인스턴스나 `SortSource` 를 받아 `SortSource` 로 맞춘다 — 컴포넌트 진입점에서 한 번 부른다.

```ts
function toSortSource<T extends RowData>(src: AnySortSource<T>): SortSource
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `src` | `AnySortSource<T>` | 해당 없음 (필수) | 속성은 [`AnySortSource`](api-engine.md#anysortsource) |

반환: `SortSource`

관련: [`AnySortSource`](api-engine.md#anysortsource) · [`SortSource`](api-engine.md#sortsource)

### `toWireRequest`

함수 · `packages/core/src/server/wire.ts`

서버에 실제로 보내는 본문 — 백엔드 `servers/python/src/kokotable_server/request.py` 의 `TableRequest` 모양으로 맞춘다.

다음 규칙으로 요청을 만든다:
- `grouping` 이 있으면 최상위에 `groupExpansion: { path: [], offset: pageIndex*pageSize, limit: pageSize }`
  를 싣는다 (`pageSize` = 페이지당 최상위 그룹 수). 서버는 이 값으로 최상위 그룹 노드
  (`groups.nodes`)를 돌려준다. 하위 확장(`useServerGrouping`)은 이미 `groupExpansion` 을
  들고 오므로 그대로 둔다.
- `aggregation` 에서 서버가 계산하지 않는 함수를 뺀다(묶지 않은 요청도 같다).

바꿀 것이 없으면 요청 객체를 **그대로**(참조 동일) 돌려준다 — 요청 키를 매 렌더 다시 만들지 않게 하려는 것이다.

```ts
function toWireRequest(request: TableRequest, options?: WireRequestOptions): TableRequest
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `request` | `TableRequest` | 해당 없음 (필수) | 속성은 [`TableRequest`](api-kokotable.md#tablerequest) |
| `options?` | `WireRequestOptions` | `{}` | 속성은 [`WireRequestOptions`](api-engine.md#wirerequestoptions) |

반환: `TableRequest`

관련: [`TableRequest`](api-kokotable.md#tablerequest) · [`WireRequestOptions`](api-engine.md#wirerequestoptions)

### `transposePivot`

함수 · `packages/core/src/pivot/runClientPivot.ts` · 안내: [피벗 › 행 · 열 · 값 정하기 — PivotSpec](guides/pivot.md#행--열--값-정하기--pivotspec)

행/열 축 전환 — 두 축이 동등하므로 swap 이면 끝난다

```ts
function transposePivot(spec: PivotSpec): PivotSpec
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `spec` | `PivotSpec` | 해당 없음 (필수) | 속성은 [`PivotSpec`](api-kokotable.md#pivotspec) |

반환: `PivotSpec`

관련: [`PivotSpec`](api-kokotable.md#pivotspec)

### `trimTerm`

함수 · `packages/core/src/filters/text.ts`

논리식 항의 양끝 공백을 지운다 — 백엔드 `strip(TEXT_LOGIC_TRIM)` 과 같은 결과가 나오도록 U+FEFF · U+0085 · U+001C–U+001F 도 지운다.

```ts
function trimTerm(text: string): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `text` | `string` | 해당 없음 (필수) | 양끝 공백과 감싼 따옴표를 제거할 검색어. |

반환: `string`

### `useAggregationRegistry`

훅 · `packages/core/src/grouping/aggregationRegistry.ts`

가장 가까운 렌더러 Provider 의 집계 레지스트리 — 없으면 undefined(전역 `aggregations` 를 쓴다)

```ts
function useAggregationRegistry(): Registry<AggregationDef> | undefined
```

반환: `Registry<AggregationDef> \| undefined`

관련: [`Registry`](api-engine.md#registry) · [`AggregationDef`](api-kokotable.md#aggregationdef)

### `useDataTable`

훅 · `packages/core/src/hooks/useDataTable.ts`

3층 — 1·2층을 TanStack 인스턴스에 연결한다. **선택 사항이다.**

필터·정렬·페이지는 이미 2층이 계산했으므로 TanStack 에는 `manual*` 을 켜서
다시 계산하지 않게 한다. 두 번 거르면 client 모드에서 결과가 달라진다
(2층은 서버 의미, TanStack 은 자체 filterFn 의미로 걸기 때문).

`search` / `data` 는 프로퍼티로 얹기만 하고 `getState()` 는 감싸지 않는다.

```ts
function useDataTable<T extends RowData>(options: DataTableOptions<T>): DataTable<T>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `options` | `DataTableOptions<T>` | 해당 없음 (필수) | 속성은 [`DataTableOptions`](api-engine.md#datatableoptions) |

반환: `DataTable<T>`

관련: [`DataTableOptions`](api-engine.md#datatableoptions) · [`DataTable`](api-engine.md#datatable)

### `useGrouping`

훅 · `packages/core/src/grouping/useGrouping.ts` · 안내: [확장 계약 설계 › Registry 직접 쓰기](extension-design.md#registry-직접-쓰기)

클라이언트 그룹핑 — 이미 필터·정렬이 끝난 행을 트리로 묶는다.

서버 그룹핑(`groupExpansion` — 최상위 `path: []` / 경로 확장)과 결과 모양을 맞춰 두었기
때문에, 나중에 서버 모드를 붙여도 렌더러는 그대로 쓸 수 있다.

```ts
function useGrouping<T extends RowData>(options: UseGroupingOptions<T>): GroupingResult<T>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `options` | `UseGroupingOptions<T>` | 해당 없음 (필수) | 속성은 [`UseGroupingOptions`](api-engine.md#usegroupingoptions) |

반환: `GroupingResult<T>`

관련: [`UseGroupingOptions`](api-engine.md#usegroupingoptions) · [`GroupingResult`](api-engine.md#groupingresult)

### `useSearchHistory`

훅 · `packages/core/src/state/useSearchHistory.ts`

검색 조건 히스토리 애드온 — 적용된 조건(`params`)만 기록한다.

뒤로/앞으로 이동해서 생긴 변경은 기록하지 않는다. 기록하면 되돌아간 지점이
다시 스택 맨 위로 쌓여 앞으로 가기가 영영 살아나지 않는다.

```ts
function useSearchHistory<T extends RowData>(search: TableSearch<T>, options?: UseSearchHistoryOptions): SearchHistory
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `search` | `TableSearch<T>` | 해당 없음 (필수) | 속성은 [`TableSearch`](api-engine.md#tablesearch) |
| `options?` | `UseSearchHistoryOptions` | `{}` | 속성은 [`UseSearchHistoryOptions`](api-engine.md#usesearchhistoryoptions) |

반환: `SearchHistory`

관련: [`TableSearch`](api-engine.md#tablesearch) · [`UseSearchHistoryOptions`](api-engine.md#usesearchhistoryoptions) · [`SearchHistory`](api-engine.md#searchhistory)

### `useTableData`

훅 · `packages/core/src/hooks/useTableData.ts` · 안내: [기본 HTML과 직접 조립하기 › 표 없이 데이터 조회하기](guides/headless.md#표-없이-데이터-조회하기)

2층 — 데이터. **테이블 인스턴스를 만들지 않는다.**

클라이언트 모드만 맡는다. 서버 모드는 요청 캐싱 · 취소가 필요해 `useServerTableData`(표의 요청 관리자)가 맡는다.

파이프라인은 두 단계로 메모이즈한다. `request` 는 페이지만 넘겨도 새 객체가 되므로
통째로 의존하면 페이지 이동마다 필터·정렬(50k 행이면 수십 ms)을 다시 돌린다.
필터·전역검색·정렬에 관여하는 필드만 1단계의 의존성으로 두고, 2단계는 슬라이스만 한다.
(`useTableSearch` 는 페이지 이동 시 `columnFilters`/`sorting` 의 참조를 유지한다.)

`now` 는 `inPeriod` 의 기준 시각이다. 서버는 서버 시각(KST)으로 계산하므로
브라우저 시간대가 다르면 경계가 어긋날 수 있다 — 맞춰야 하면 주입한다.

```ts
function useTableData<T extends RowData>(options: UseTableDataOptions<T>): TableData<T>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `options` | `UseTableDataOptions<T>` | 해당 없음 (필수) | 속성은 [`UseTableDataOptions`](api-engine.md#usetabledataoptions) |

반환: `TableData<T>`

관련: [`UseTableDataOptions`](api-engine.md#usetabledataoptions) · [`TableData`](api-engine.md#tabledata)

### `useTableExport`

훅 · `packages/core/src/addons/exportData.ts` · 안내: [확장 계약 설계 › 내보내기 형식](extension-design.md#내보내기-형식)

내보내기 훅 — 계약을 테이블 인스턴스에 묶어 준다.

```ts
const exp = useTableExport(table, { toXlsx: (d) => import("./xlsx").then(m => m.write(d)) });
download("a.csv", exp.toCsv());
exp.adapter.toXlsx?.(exp.getSelectedData());
```

```ts
function useTableExport<T extends RowData>(source: KokoTableInstance<T> | Table<T> | DataTable<T>, adapter?: ExportAdapter<T>, options?: UseTableExportOptions): TableExport<T>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `source` | `KokoTableInstance<T> \| Table<T> \| DataTable<T>` | 해당 없음 (필수) | `useKokoTable` 이 준 표(또는 TanStack 표). |
| `adapter?` | `ExportAdapter<T>` | `{}` | 속성은 [`ExportAdapter`](api-engine.md#exportadapter) |
| `options?` | `UseTableExportOptions` | `{}` | 속성은 [`UseTableExportOptions`](api-engine.md#usetableexportoptions) |

반환: `TableExport<T>`

관련: [`KokoTableInstance`](api-kokotable.md#kokotableinstance) · [`DataTable`](api-engine.md#datatable) · [`ExportAdapter`](api-engine.md#exportadapter) · [`UseTableExportOptions`](api-engine.md#usetableexportoptions) · [`TableExport`](api-engine.md#tableexport)

### `useTableInstance`

훅 · `packages/core/src/options/instance.ts`

묶음을 표 객체로 감싼다

```ts
function useTableInstance<T extends RowData>(bundle: TableBundle<T>): KokoTableInstance<T>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `bundle` | `TableBundle<T>` | 해당 없음 (필수) | 속성은 [`TableBundle`](api-engine.md#tablebundle) |

반환: `KokoTableInstance<T>`

관련: [`TableBundle`](api-engine.md#tablebundle) · [`KokoTableInstance`](api-kokotable.md#kokotableinstance)

### `useTableSearch`

훅 · `packages/core/src/state/useTableSearch.ts` · 안내: [기본 HTML과 직접 조립하기 › 표 없이 데이터 조회하기](guides/headless.md#표-없이-데이터-조회하기)

1층 — 검색 상태. **테이블 인스턴스를 만들지 않는다.**

반환값이 `FilterSource` 를 만족하므로 필터 패널이 테이블 없이 바로 붙는다.
페이지네이션 UI 는 총 건수가 필요하므로 `paginationSource(search, data)` 로
2층과 합쳐 넘긴다.

```ts
function useTableSearch<T extends RowData>(options: TableSearchOptions<T>): TableSearch<T>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `options` | `TableSearchOptions<T>` | 해당 없음 (필수) | 속성은 [`TableSearchOptions`](api-engine.md#tablesearchoptions) |

반환: `TableSearch<T>`

관련: [`TableSearchOptions`](api-engine.md#tablesearchoptions) · [`TableSearch`](api-engine.md#tablesearch)

### `useUrlSync`

훅 · `packages/core/src/state/useUrlSync.ts` · 안내: [프리셋 · URL · 기억 › URL 동기화 — urlSync](guides/presets-url.md#url-동기화--urlsync)

URL 동기화 애드온 — 1층이 독립했으므로 바깥에서 얹는 훅이 된다.

- `params` 가 바뀌면 URL 을 갱신한다 (`replaceState`)
- 뒤로/앞으로 가면 URL 을 읽어 `setParams` 한다

```ts
function useUrlSync<T extends RowData>(search: TableSearch<T>, options?: UseUrlSyncOptions): UrlSync
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `search` | `TableSearch<T>` | 해당 없음 (필수) | 속성은 [`TableSearch`](api-engine.md#tablesearch) |
| `options?` | `UseUrlSyncOptions` | `{}` | 속성은 [`UseUrlSyncOptions`](api-engine.md#useurlsyncoptions) |

반환: `UrlSync`

관련: [`TableSearch`](api-engine.md#tablesearch) · [`UseUrlSyncOptions`](api-engine.md#useurlsyncoptions) · [`UrlSync`](api-engine.md#urlsync)

### `valueKeyOf`

함수 · `packages/core/src/pivot/runClientPivot.ts`

값 명세의 키 — `alias` 가 있으면 그것, 없으면 `source_AGG`(`amount_SUM`). `agg: "sum"` 이어도 `amount_SUM` 이다.

```ts
function valueKeyOf(spec: PivotValueSpec): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `spec` | `PivotValueSpec` | 해당 없음 (필수) | 속성은 [`PivotValueSpec`](api-kokotable.md#pivotvaluespec) |

반환: `string`

관련: [`PivotValueSpec`](api-kokotable.md#pivotvaluespec)

### `wireOperator`

함수 · `packages/core/src/filters/kind.ts`

서버 연산자 이름 — `wire`, 없으면 키 그대로

```ts
function wireOperator(kind: AnyFilterKind | undefined, operator: string): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `kind` | `AnyFilterKind \| undefined` | 해당 없음 (필수) | 속성은 [`AnyFilterKind`](api-engine.md#anyfilterkind) |
| `operator` | `string` | 해당 없음 (필수) | 필터 값을 비교할 연산자. |

반환: `string`

관련: [`AnyFilterKind`](api-engine.md#anyfilterkind)
