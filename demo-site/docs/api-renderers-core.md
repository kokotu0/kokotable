# API 참조 — `kokotable/renderers/core`

`kokotable/renderers/core`에서 가져오는 이름 364개를 이름마다 한 절씩 적었습니다. 절마다 시그니처, 인자, 반환값, 속성이 있습니다. 이름과 한 줄 설명만 훑으려면 [API 목록](api.md#kokotablerendererscore)을 보세요.

기본 HTML 표(`HtmlTable`)와 HTML·MUI·shadcn·Tailwind·Mantine이 공유하는 React 훅과 부품 규약입니다. 안내: [기본 HTML과 직접 조립하기](guides/headless.md) · [shadcn/ui 화면](guides/shadcn.md).

**읽는 법.** 타입은 소스에 적힌 그대로 옮겨 제네릭과 overload가 남아 있고, 상속한 속성은 이 타입에 적용된 타입 인자로 보입니다. 기본값 칸에 값이 있으면 JSDoc `@default`나 인자 초깃값입니다. `없음`은 기본값이 없다고 적힌 것, `미기재`는 기본 동작이 문서에 없는 것, `해당 없음 (필수)`는 꼭 넘겨야 하는 속성·인자입니다. Provider나 앱 기본값을 주면 여기 적힌 내장값보다 그 값이 먼저입니다.

하려는 일에서 출발하려면 [작업별 핵심 API](api.md#작업별-핵심-api)를 보세요. 다른 진입점에서 먼저 내보낸 이름은 그 진입점의 절로 연결합니다. 이 글은 `npm run api:surface`가 코드의 타입과 JSDoc에서 만들므로, 고칠 내용은 소스의 JSDoc에 적습니다.

## 전체 참조

### `AGG_CHIP_COLORS`

값 · `packages/renderers/core/src/grouping/aggregateChip.ts`

집계 함수별 칩 색 — 집계 성격으로 구분한다.
합계는 주 집계(primary), 평균·중간값은 대표값(info), 최소/최대는 하한/상한(success/warning),
표준편차·점유율은 산포/비율(secondary), 개수·고유·최빈값은 default.

```ts
const AGG_CHIP_COLORS: Record<AggFnKey, AggChipColor>
```

관련: [`AggFnKey`](api-engine.md#aggfnkey) · [`AggChipColor`](api-renderers-core.md#aggchipcolor)

### `AggChipColor`

타입 · `packages/renderers/core/src/grouping/aggregateChip.ts`

집계 칩의 색 키 — MUI `Chip` 의 `color` 와 같은 이름이라 다른 키트는 이것을 제 색으로 옮긴다

```ts
type AggChipColor = "default" | "primary" | "secondary" | "error" | "info" | "success" | "warning";
```

### `BuiltinHeaders`

타입 · `packages/renderers/core/src/columns/menuItems.ts`

헤더 정의를 id 로 찾을 내장 레지스트리와 아무것도 맞지 않을 때의 정의 — 화면 키트가 자기 내장 정의를 넘긴다.

```ts
interface BuiltinHeaders
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `registry` | `Registry<HeaderDef<any>>` | 해당 없음 (필수) | id 로 찾을 내장 헤더 정의. |
| `fallback` | `HeaderDef<any>` | 해당 없음 (필수) | 아무것도 맞지 않을 때의 정의. |

관련: [`Registry`](api-engine.md#registry) · [`HeaderDef`](api-table-props.md#headerdef)

### `COLUMN_DRAG_TYPE`

값 · `packages/renderers/core/src/columns/useHeaderCell.ts`

헤더 드래그의 dataTransfer 키 — 그룹 바도 같은 키를 받아 그룹 기준으로 쓴다

```ts
const COLUMN_DRAG_TYPE: "text/koko-column"
```

### `CellAlign`

타입 · `packages/renderers/core/src/cellAlign.ts`

셀 가로 정렬 값 — 헤더·본문 셀·그룹 행 집계 셀이 같이 쓴다. 표 기본은 `"center"` 다.

```ts
type CellAlign = "left" | "center" | "right";
```

### `CellContentOptions`

타입 · `packages/renderers/core/src/body/cellValue.ts`

`renderCellContent` 의 선택 사항 — 링크 클릭 처리(`onNavigate`), 추가 셀 렌더러·레지스트리, 선택지 문구를 준다.

```ts
interface CellContentOptions<T extends RowData>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `onNavigate?` | `(href: string, row: T, event: MouseEvent<HTMLAnchorElement>) => void` | 미기재 | 링크 셀 클릭. 주면 `<a href>` 기본 이동을 막고 이 콜백을 부른다(SPA 라우터 연결 자리). 없으면 일반 `<a href>` 로 동작한다 — 렌더러는 라우터를 모른다. |
| `renderers?` | `CellRendererDef[] \| Registry<CellRendererDef>` | 미기재 | 추가 셀 렌더러 정의 배열 또는 레지스트리 — 배열은 `registry` 위에 같은 id 로 얹힌다 |
| `registry?` | `Registry<CellRendererDef>` | 미기재 | 셀 렌더러 레지스트리 — 미지정 시 키트의 기본 세트(`renderCellContent` 의 `base`) |
| `optionLabels?` | `Partial<OptionLabels>` | 미기재 | 선택지 문구(Provider `labels.ui` 의 "참"·"거짓") — 칸의 라벨과 앱 렌더러의 `renderedValue` 가 이 문구를 쓴다 |

관련: [`CellRendererDef`](api-table-props.md#cellrendererdef) · [`Registry`](api-engine.md#registry) · [`OptionLabels`](api-engine.md#optionlabels)

### `CellContext`

`kokotable/table`에서 내보내는 것과 같은 선언입니다. 설명은 [`CellContext`](api-table-props.md#cellcontext) 절에 있습니다.

### `CellEditorProps`

타입 · `packages/renderers/core/src/body/useCell.ts`

편집기(`EditCell`)에 넘길 것 — 편집기가 열린 칸에서만 있다.

```ts
interface CellEditorProps<T extends RowData>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `spec` | `EditSpec<T>` | 해당 없음 (필수) | 이 칸의 편집 명세 — 종류(`kind`)와 고르기 목록(`options`)이 풀려 있다. |
| `value` | `unknown` | 해당 없음 (필수) | 편집할 값 — 기다리는 확정 중이면 고친 값. |
| `row` | `T` | 해당 없음 (필수) | 원본 행. |
| `persistent` | `boolean` | 해당 없음 (필수) | 늘 떠 있는 입력(`activate: "always"` 또는 참거짓 칸) — 값이 그대로면 확정하지 않는다. |
| `autoFocus` | `boolean` | 해당 없음 (필수) | 열릴 때 입력에 초점을 맞출지. 치던 글이 남은 칸이면 늘 떠 있는 입력도 참이다. |
| `cancelOnClickAway` | `boolean` | 해당 없음 (필수) | 편집기 바깥을 누르면 취소할지(칸 편집의 칩·단추 고르기, 바뀌지 않은 채 나간 날짜 칸). 줄 편집은 `false`. |
| `onCommit` | `(value: unknown) => void` | 해당 없음 (필수) | 값 확정 — 숫자 열의 고르기 값은 숫자로 되돌린 뒤 표의 확정으로 간다. |
| `onCancel` | `() => void` | 해당 없음 (필수) | 편집 취소. |
| `draft?` | `EditDraftSlot` | 미기재 | 치던 글을 두는 자리 — `useEditInput` · `useDateEditInput` 에 넘기면, 가상화로 칸이 사라졌다 다시 그려져도 글이 남는다. |

관련: [`EditSpec`](api-engine.md#editspec)

### `CellRendererDef`

`kokotable/table`에서 내보내는 것과 같은 선언입니다. 설명은 [`CellRendererDef`](api-table-props.md#cellrendererdef) 절에 있습니다.

### `CellRendererId`

타입 · `packages/renderers/core/src/cells.ts`

셀 렌더러 레지스트리 — 설계 문서 4절.

해석 순서(`renderCellContent`):
1. 컬럼 `cell`(코어 포맷터 · 앱의 렌더러) 결과가 `ctx.renderedValue` 로 들어온다 — 항상 먼저.
2. 값이 비었고 `meta.placeholder` 가 있으면 `placeholder` 정의 → 끝.
3. `when(ctx)` 가 참인 정의 중 `order` 오름차순(같으면 등록 순) 첫 것 → 없으면 `id === meta.dataType` 이고 `when` 이 없는 정의
   → 없으면 `renderedValue` 그대로.
4. `meta.chip` 이면 `chip` 정의가, `meta.link` 면 `link` 정의가 3 의 결과를 `renderedValue` 로 받아 감싼다.

`link`·`chip`·`placeholder` 는 **장식 슬롯**이다 — 컬럼 meta 플래그가 있을 때 id 로 찾으므로 `when` 없이 등록한다.
내장 세트도 같은 API 로 정의돼 있다(dogfooding).

```ts
type CellRendererId = ColumnDataType | "link" | "chip" | "placeholder" | (string & {});
```

관련: [`ColumnDataType`](api-engine.md#columndatatype)

### `CellValueOverride`

타입 · `packages/renderers/core/src/body/cellValue.ts`

칸 값을 잠시 바꿔 그릴 때 — 기다리는 확정 동안 고친 값을 먼저 보인다

```ts
interface CellValueOverride
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `unknown` | 해당 없음 (필수) | 칸 값 대신 그릴 값. |

### `ColumnDropTarget`

타입 · `packages/renderers/core/src/columns/useHeaderCell.ts`

끌고 있는 열을 놓을 자리 — 놓을 대상 열 id 와 그 앞 · 뒤.

```ts
interface ColumnDropTarget
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `id` | `string` | 해당 없음 (필수) | 놓을 대상 열(또는 묶음) id. |
| `side` | `DropSide` | 해당 없음 (필수) | 대상의 앞 · 뒤. |

### `ColumnMenuCtx`

타입 · `packages/renderers/core/src/menus/columnMenu.ts`

컬럼 메뉴 항목이 받는 컨텍스트.
`HeaderContext` + 그룹핑 상태 + 필터 열기(소비자가 `onOpenFilter` 를 줄 때만) + 클립보드.
`can` 은 헤더 `rules` 와 TanStack 옵션을 합친 결과 — 기본 항목의 `when` 이 본다.

```ts
interface ColumnMenuCtx<T extends RowData = any> extends HeaderContext<T>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `kind` | `"column"` | 해당 없음 (필수) | 판별자 — 행 메뉴 항목을 컬럼 레지스트리에 넣으면 컴파일 오류가 나게 |
| `can` | `HeaderCapabilities` | 해당 없음 (필수) | 메뉴 항목을 표시할 때 사용할 헤더 기능 허용 상태. |
| `isGroup` | `boolean` | 해당 없음 (필수) | 이 헤더가 **컬럼 그룹**(다단 헤더의 묶음 노드)인가. 참이면 leaf 전용 항목은 전부 빠지고 `columnGroup.*` 만 남는다 — 그룹 노드에는 정렬·필터가 없다. |
| `grouping` | `string[]` | 해당 없음 (필수) | 그룹을 묶는 열 ID 목록. 앞의 열부터 바깥 그룹이 된다. |
| `setGrouping?` | `(grouping: string[]) => void` | 미기재 | 있을 때만 `group.add` / `group.remove` 가 보인다 |
| `openFilter?` | `() => void` | 미기재 | 있을 때만 `filter.open` 이 보인다 — `TableContent`/Provider `onOpenFilter` |
| `aggregation?` | `AggregationSpec` | 미기재 | 현재 집계 명세 — `setAggregation` 과 함께 있을 때만 "집계" 항목이 보인다(그룹핑 중, 집계 가능 컬럼) |
| `setAggregation?` | `(next: AggregationSpec) => void` | 미기재 | 변경한 열별 집계 명세를 적용한다. |
| `aggregations?` | `Registry<AggregationDef>` | 미기재 | 집계 레지스트리 — Provider 집계를 얹은 것(`useAggregations()`). 없으면 전역 `aggregations` |
| `copy` | `(text: string) => void` | 해당 없음 (필수) | 문자열을 클립보드로 복사한다. |
| `header` | `Header<T, unknown>` | 해당 없음 (필수) | 현재 TanStack 헤더. |
| `column` | `Column<T, unknown>` | 해당 없음 (필수) | 헤더에 해당하는 TanStack 열. |
| `table` | `Table<T>` | 해당 없음 (필수) | 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스. |
| `sort` | `SortSource \| undefined` | 해당 없음 (필수) | 정렬 소스. 없으면 정렬 조작을 제공하지 않는다. |
| `labels` | `KokoTableLabels` | 해당 없음 (필수) | 헤더와 메뉴에 사용할 문구. |
| `sortState` | `ColumnSortState \| null` | 해당 없음 (필수) | 이 컬럼의 정렬 상태. 정렬 중이 아니거나 `sort` 가 없으면 null |
| `multiSortIndex` | `number \| null` | 해당 없음 (필수) | 다중 정렬일 때 1부터 시작하는 순번. 단일 정렬이면 null |

관련: [`AggregationSpec`](api-engine.md#aggregationspec) · [`Registry`](api-engine.md#registry) · [`AggregationDef`](api-kokotable.md#aggregationdef) · [`SortSource`](api-engine.md#sortsource) · [`ColumnSortState`](api-engine.md#columnsortstate)

### `ColumnMenuItem`

타입 · `packages/renderers/core/src/columns/menuItems.ts`

해석된 컬럼 메뉴 항목 하나 — `ColumnMenuContext` 를 받는 `MenuItemSpec` 이다. `columnMenuItems` prop 이 이 배열을 손본다.

```ts
type ColumnMenuItem<T extends RowData = any> = MenuItemSpec<ColumnMenuContext<T>>;
```

관련: [`MenuItemSpec`](api-renderers-core.md#menuitemspec)

### `ColumnMenuItemDef`

`kokotable/table`에서 내보내는 것과 같은 선언입니다. 설명은 [`ColumnMenuItemDef`](api-table-props.md#columnmenuitemdef) 절에 있습니다.

### `ColumnMenuItemsFn`

타입 · `packages/renderers/core/src/columns/menuItems.ts`

`columnMenuItems`(`ColumnMenu items`) prop 의 꼴 — 기본 항목(`ctx.defaultItems`)을 받아 추가·제거·재배열한 배열을 돌려준다.

```ts
type ColumnMenuItemsFn<T extends RowData = any> = (ctx: ColumnMenuItemsContext<T>) => Array<ColumnMenuItem<T>>;
```

관련: [`ColumnMenuItem`](api-renderers-core.md#columnmenuitem)

### `ColumnMenuPatch`

타입 · `packages/renderers/core/src/menus/columnMenu.ts`

기본 컬럼 메뉴를 고치는 패치 — add · remove · replace · order 로 Provider `menus.column` 에 준다.

```ts
type ColumnMenuPatch<T extends RowData = any> = MenuPatch<ColumnMenuCtx<T>>;
```

관련: [`MenuPatch`](api-renderers-core.md#menupatch) · [`ColumnMenuCtx`](api-renderers-core.md#columnmenuctx)

### `ConditionStatus`

타입 · `packages/renderers/core/src/searchSummary.ts`

조건 한 줄의 적용 상태 — 적용된 값(params)과 고치는 중인 값(draft)을 견준 결과다.

```ts
type ConditionStatus =
  // params 와 draft 가 같다
  | "applied"
  // 적용됐지만 draft 에서 값·연산자가 바뀌었다
  | "changed"
  // draft 에만 있다 (아직 적용 안 됨)
  | "added"
  // params 에는 있는데 draft 에서 지워졌다
  | "removed";
```

### `ConditionSummary`

타입 · `packages/renderers/core/src/searchSummary.ts`

검색 조건 한 줄의 요약 — 컬럼 헤더·연산자 문구·값 문구와 draft 와의 차이를 담는다.

```ts
interface ConditionSummary
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `id` | `string` | 해당 없음 (필수) | 조건에 해당하는 열 ID. |
| `header` | `string` | 해당 없음 (필수) | 조건의 열 표시 이름. |
| `operator` | `FilterOperator` | 해당 없음 (필수) | 적용된 연산자 (draft 에만 있는 항목은 draft 연산자) |
| `operatorLabel` | `string` | 해당 없음 (필수) | 적용된 연산자의 표시 이름. |
| `value` | `string` | 해당 없음 (필수) | 적용된 값의 표시 문자열 |
| `status` | `ConditionStatus` | 해당 없음 (필수) | 초안과 비교한 조건의 추가·변경·삭제 상태. |
| `draftOperator?` | `FilterOperator` | 미기재 | status 가 applied 가 아닐 때 draft 쪽 연산자·값 |
| `draftOperatorLabel?` | `string` | 미기재 | 초안 연산자의 표시 이름. |
| `draftValue?` | `string` | 미기재 | 초안 값의 요약 문자열. |

관련: [`FilterOperator`](api-kokotable.md#filteroperator) · [`ConditionStatus`](api-renderers-core.md#conditionstatus)

### `DEFAULT_HEADLESS_CONFIG`

값 · `packages/renderers/core/src/provider.tsx`

Provider 가 없을 때의 설정 — 한국어 문구 · 내장 기본값 · 빈 레지스트리.

```ts
const DEFAULT_HEADLESS_CONFIG: KokoHeadlessConfig
```

관련: [`KokoHeadlessConfig`](api-renderers-core.md#kokoheadlessconfig)

### `DEFAULT_LABELS`

값 · `packages/renderers/core/src/labels.ts`

기본 한국어 라벨 묶음 — 연산자·집계(긴·짧은 이름)·UI 문구다. Provider 가 없을 때 쓰이고 `labels` 입력이 이 위에 병합된다.

```ts
const DEFAULT_LABELS: KokoTableLabels
```

### `DEFAULT_UI_LABELS`

값 · `packages/renderers/core/src/labels.ts` · 안내: [덮어쓰기와 확장 › 문구](customization.md#문구)

기본 한국어 UI 문구 — 검색 바·본문 상태·메뉴·그룹핑·페이지네이션 같은 화면 글자다. Provider `labels.ui` 로 키마다 덮는다.

```ts
const DEFAULT_UI_LABELS: KokoUiLabels
```

### `DISPLAY_COLUMN_CONTENT_WIDTH`

값 · `packages/renderers/core/src/columns/displayColumnIds.ts`

표시 전용 열의 내용 폭 — 아이콘 버튼 하나(34px) + 본문 셀 좌우 패딩(기본 밀도 12px×2).

이보다 좁게 잡으면 남는 폭이 있을 때는 비례 배분으로 가려지다가, 다른 열을 끌어 남는 폭이
0 이 되는 순간 선언 폭으로 튀면서 버튼이 잘린다.

```ts
const DISPLAY_COLUMN_CONTENT_WIDTH: 58
```

### `Density`

타입 · `packages/renderers/core/src/density.ts`

행 밀도 — 단계 이름 또는 숫자 묶음

```ts
type Density = DensityLevel | DensityValues;
```

관련: [`DensityLevel`](api-renderers-core.md#densitylevel)

### `DensityLevel`

타입 · `packages/renderers/core/src/density.ts`

행 밀도 단계 — 프리셋의 `density` 값이 그대로 들어온다

```ts
type DensityLevel = "compact" | "comfortable" | "spacious";
```

### `DensitySpec`

타입 · `packages/renderers/core/src/density.ts`

밀도를 해석한 본문 셀 치수 — MUI 표 `size` 와 셀 세로·가로 여백(theme spacing 단위)이다. `resolveDensity` 가 돌려준다.

```ts
interface DensitySpec
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `size` | `"small" \| "medium"` | 해당 없음 (필수) | MUI 표에 적용할 small·medium 크기. |
| `cellPy?` | `number` | 미기재 | 본문 셀 세로 여백(theme spacing 단위). undefined 면 MUI 기본 |
| `cellPx?` | `number` | 미기재 | 밀도에 따라 덮어쓸 셀 좌우 여백(theme spacing 단위). |

### `DisplayColumnOptions`

타입 · `packages/renderers/core/src/screen/tableScreen.ts`

정의의 `row` 가 정하는 표시 전용 열(번호 · 선택 · 펼침 · 작업)의 옵션 — 렌더러의 `withDisplayColumns` 가 받는 꼴.

```ts
interface DisplayColumnOptions<T extends RowData>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `rowNumber?` | `boolean \| { header?: ReactNode; size?: number; id?: string }` | 미기재 | 행 번호 열. |
| `selection?` | `boolean \| { selectAll?: boolean; size?: number; id?: string }` | 미기재 | 행 선택 열. |
| `expand?` | `boolean \| { expandAll?: boolean; size?: number; iconSize?: number; id?: string }` | 미기재 | 행 펼침 열. |
| `rowActions?` | ``{ actions?: ReadonlyArray<TableRowAction<T>>; render?: (row: Row<T>, table: Table<T>) => ReactNode; position?: "first" \| "last"; header?: ReactNode; size?: number; id?: string; /** 행 끝 글자 단추(편집 '수정' · '삭제' · '저장' · '취소')를 작업 앞에 놓는다 — 표 옵션 `edit` 가 정한다. */ editButtons?: boolean; }`` | 미기재 | 행 작업 열 — 작업 목록 또는 그리기. |

관련: [`TableRowAction`](api-kokotable.md#tablerowaction)

### `EN_LABELS`

값 · `packages/renderers/core/src/labels.en.ts` · 안내: [기본 HTML과 직접 조립하기 › 문구 · 기본값 — KokoHeadlessProvider](guides/headless.md#문구--기본값--kokoheadlessprovider)

`<KokoProvider labels={EN_LABELS}>` — 영문 문구 한 벌

```ts
const EN_LABELS: KokoTableLabelsInput
```

관련: [`KokoTableLabelsInput`](api-table-props.md#kokotablelabelsinput)

### `EN_UI_LABELS`

값 · `packages/renderers/core/src/labels.en.ts`

영문 UI 문구 — `DEFAULT_UI_LABELS` 와 키가 같고 `labels.ui` 에 쓴다(`EN_LABELS` 에 들어 있다).

```ts
const EN_UI_LABELS: KokoUiLabels
```

### `EditFormField`

타입 · `packages/renderers/core/src/body/useEditForm.ts`

편집 창의 칸 하나 — 라벨 위, 입력 아래로 그린다.

```ts
interface EditFormField<T extends RowData>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `id` | `string` | 해당 없음 (필수) | 열 id(점 경로일 수 있다). |
| `label` | `string` | 해당 없음 (필수) | 라벨 — 열 머리글(글자가 아니면 열 id). |
| `spec` | `EditSpec<T>` | 해당 없음 (필수) | 편집 명세 — 종류(`kind`)와 고르기 목록(`options`)이 지금 입력한 값으로 풀려 있다. |
| `value` | `unknown` | 해당 없음 (필수) | 지금 값. |
| `changed` | `boolean` | 해당 없음 (필수) | 처음 값과 다른가. |
| `setValue` | `(value: unknown) => void` | 해당 없음 (필수) | 값을 바꾼다 — 칸 편집기(`EditCell`)의 `onCommit` 에 그대로 단다. |

관련: [`EditSpec`](api-engine.md#editspec)

### `EditingCellRef`

타입 · `packages/renderers/core/src/body/useTableEditing.ts`

편집기가 열린 칸 — 행 id 와 열 id

```ts
interface EditingCellRef
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `rowId` | `string` | 해당 없음 (필수) | 편집 중인 행 id. |
| `columnId` | `string` | 해당 없음 (필수) | 편집 중인 열 id. |

### `EditingOptions`

타입 · `packages/renderers/core/src/body/useTableEditing.ts`

편집 설정 — 표 옵션 `edit` 와 같은 꼴(`TableEdit`). 열에 `edit` 가 있으면 빈 설정(`{}`)으로도 칸 편집이 켜진다.
콜백의 행은 원본 행(`T`)이다.

```ts
type EditingOptions<T extends RowData> = TableEdit<T>;
```

관련: [`TableEdit`](api-kokotable.md#tableedit)

### `ExportFormat`

타입 · `packages/renderers/core/src/screen/export.ts`

내보낼 형식 — CSV 말고는 어댑터에 변환 함수가 있어야 한다.

```ts
type ExportFormat = "csv" | "xlsx" | "pdf" | "print";
```

### `ExpressionValidation`

타입 · `packages/core/src/formulaColumns/expression.ts`

`validateExpression` 의 결과다 — 통과하면 `{ ok: true }`, 아니면 `{ ok: false, message }` 로 이유를 준다.
수식 검사에서 난 오류는 `code` · `params` 도 실어, 렌더러가 그 언어의 문구로 바꿀 수 있다.

```ts
type ExpressionValidation =
  | { ok: true }
  | { ok: false; message: string; code?: ExpressionErrorCode; params?: ExpressionErrorParams };
```

### `FilterInputKind`

타입 · `packages/renderers/core/src/filters/filterInput.ts`

날짜와 시각은 같은 입력을 쓰고, custom은 앱이 그린다.

```ts
type FilterInputKind = Exclude<FilterVariant, "datetime" | "custom">;
```

관련: [`FilterVariant`](api-kokotable.md#filtervariant)

### `FilterModalSearch`

타입 · `packages/renderers/core/src/screen/filterStatus.ts`

모달이 요구하는 최소 검색 상태 — 검색·취소·초기화가 각각 부르는 메서드

```ts
type FilterModalSearch<T extends RowData> = Pick<
  TableSearch<T>, "params" | "operators" | "isDirty" | "apply" | "reset" | "setDraft" | "getFilterFields"
>;
```

관련: [`TableSearch`](api-engine.md#tablesearch)

### `FilterStatusSearch`

타입 · `packages/renderers/core/src/screen/filterStatus.ts`

모달·버튼·내용이 공통으로 요구하는 최소 검색 상태

```ts
type FilterStatusSearch<T extends RowData> = Pick<
  TableSearch<T>, "columns" | "params" | "draft" | "operators" | "draftOperators" | "isDirty"
>;
```

관련: [`TableSearch`](api-engine.md#tablesearch)

### `GROUP_BATCH_SIZE_OPTIONS`

값 · `packages/renderers/core/src/grouping/useGroupingSettings.ts`

"더 보기" 배치 선택지

```ts
const GROUP_BATCH_SIZE_OPTIONS: readonly [20, 50, 100, 200, 500]
```

### `GROUP_DRAG_COLUMN_TYPE`

값 · `packages/renderers/core/src/grouping/useGroupingBar.ts`

헤더 셀·그룹 칩이 드래그할 때 `dataTransfer` 에 싣는 MIME 키.

`HeaderCell` 의 `draggableGroup` 이 같은 키로 컬럼 id 를 싣는다 — 바는 이 키만
보고 "그룹으로 추가할 컬럼" 인지 판단하므로, 다른 드래그(텍스트·파일)는 무시된다.

```ts
const GROUP_DRAG_COLUMN_TYPE: "text/koko-column"
```

### `GROUP_DRAG_INDEX_TYPE`

값 · `packages/renderers/core/src/grouping/useGroupingBar.ts`

바 안의 칩을 끌 때 함께 싣는 출발 인덱스 — 있으면 "순서 변경" 이다

```ts
const GROUP_DRAG_INDEX_TYPE: "text/koko-group-index"
```

### `GROUP_REJECTED_MESSAGE`

값 · `packages/renderers/core/src/grouping/useGroupingBar.ts`

그룹 불가 컬럼을 놓았을 때의 기본(한국어) 문구 — 화면에는 Provider 의 `labels.ui.groupRejected` 가 나간다

```ts
const GROUP_REJECTED_MESSAGE: string
```

### `GridColCount`

타입 · `packages/renderers/core/src/filters/area.ts`

필터 격자 한 줄에 놓을 칸 수 — 12분할 격자에 나누어떨어지는 값만 받는다.

```ts
type GridColCount = 1 | 2 | 3 | 4 | 6 | 12;
```

### `GridColsConfig`

타입 · `packages/renderers/core/src/filters/area.ts`

필터 구역 너비별 필터 칸 수 — 창이 아니라 필터가 놓인 자리의 너비로 고른다(sm 640 · md 768 · lg 1024 · xl 1280px). 기본은 xs 1 · sm 2 · md 3 · lg 4 · xl 6 이다.

```ts
interface GridColsConfig
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `xs` | `GridColCount` | 해당 없음 (필수) | xs 너비에서 한 줄에 놓을 필터 수. |
| `sm` | `GridColCount` | 해당 없음 (필수) | sm 너비에서 한 줄에 놓을 필터 수. |
| `md` | `GridColCount` | 해당 없음 (필수) | md 너비에서 한 줄에 놓을 필터 수. |
| `lg` | `GridColCount` | 해당 없음 (필수) | lg 너비에서 한 줄에 놓을 필터 수. |
| `xl` | `GridColCount` | 해당 없음 (필수) | xl 너비에서 한 줄에 놓을 필터 수. |

관련: [`GridColCount`](api-renderers-core.md#gridcolcount)

### `GroupCountDisplay`

타입 · `packages/renderers/core/src/config.ts`

그룹 줄 건수 `(n)` 표시 — `KokoTableDefaults.groupCount` · `TableContent groupCount`

```ts
type GroupCountDisplay = "always" | "multiple" | "never";
```

### `GroupRowLayout`

타입 · `packages/renderers/core/src/config.ts`

그룹 행 배치 — `"columns"`(기본)는 컬럼별 셀에 그룹값·집계 칩을, `"inline"` 은 한 셀에 그룹값과 집계를 줄줄이 붙인다.

```ts
type GroupRowLayout = "columns" | "inline";
```

### `GroupedColumnMode`

타입 · `packages/renderers/core/src/config.ts`

그룹 기준 컬럼의 배치 — `"remove"`(기본)는 표에서 빼고(그룹 줄이 값을 보인다), `"reorder"` 는 앞으로 당기고, `false` 는 선언 순서 그대로 둔다.

```ts
type GroupedColumnMode = "reorder" | "remove" | false;
```

### `HeaderAlign`

타입 · `packages/renderers/core/src/columns/headerTypes.ts`

헤더 내용의 가로 정렬 값 — `meta.headerAlign` 이 없으면 셀 정렬을 따른다.

```ts
type HeaderAlign = "left" | "center" | "right";
```

### `HeaderDef`

`kokotable/table`에서 내보내는 것과 같은 선언입니다. 설명은 [`HeaderDef`](api-table-props.md#headerdef) 절에 있습니다.

### `HeaderRenderContext`

타입 · `packages/renderers/core/src/columns/headerTypes.ts` · 안내: [확장 계약 설계 › 2. 헤더](extension-design.md#2-헤더)

슬롯·`render` 가 받는 컨텍스트 — 규칙 해석 결과와 기본 내용·메뉴 열기가 더해진다

```ts
interface HeaderRenderContext<T extends RowData = any> extends HeaderContext<T>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `can` | `HeaderCapabilities` | 해당 없음 (필수) | 이 헤더에서 사용할 수 있는 기능. |
| `defaultContent` | `ReactNode` | 해당 없음 (필수) | `columnDef.header` 렌더 결과 (`TableContent renderHeader` prop 적용 후). placeholder 헤더면 null |
| `align` | `HeaderAlign \| undefined` | 해당 없음 (필수) | 헤더 정렬 (`meta.headerAlign` → 셀 정렬 → 표시 전용은 center) |
| `menuEnabled` | `boolean` | 해당 없음 (필수) | 컬럼 메뉴를 쓸 수 있는가 (테이블 있음 · `enableColumnMenu` · 표시 전용/placeholder 아님) |
| `openMenu` | `(anchor: MenuAnchor) => void` | 해당 없음 (필수) | 컬럼 메뉴 열기 — 앵커 요소(버튼) 또는 커서 좌표. `menuEnabled` 가 아니면 아무 일도 없다 |
| `size?` | `"small" \| "medium"` | 미기재 | 입력이나 버튼의 크기. |
| `handleLiftTop?` | `number` | 미기재 | 폭 조절 손잡이를 위로 늘릴 px (기본 0) — 다단 헤더에서 그룹 칸의 오른쪽 끝과 그 아래 맨 오른쪽 잎의 오른쪽 끝은 같은 자리다. 잎의 손잡이를 위 줄 높이만큼 늘려 두 줄에 걸친 막대 하나로 만든다. |
| `header` | `Header<T, unknown>` | 해당 없음 (필수) | 현재 TanStack 헤더. |
| `column` | `Column<T, unknown>` | 해당 없음 (필수) | 헤더에 해당하는 TanStack 열. |
| `table` | `Table<T>` | 해당 없음 (필수) | 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스. |
| `sort` | `SortSource \| undefined` | 해당 없음 (필수) | 정렬 소스. 없으면 정렬 조작을 제공하지 않는다. |
| `labels` | `KokoTableLabels` | 해당 없음 (필수) | 헤더와 메뉴에 사용할 문구. |
| `sortState` | `ColumnSortState \| null` | 해당 없음 (필수) | 이 컬럼의 정렬 상태. 정렬 중이 아니거나 `sort` 가 없으면 null |
| `multiSortIndex` | `number \| null` | 해당 없음 (필수) | 다중 정렬일 때 1부터 시작하는 순번. 단일 정렬이면 null |

관련: [`HeaderAlign`](api-renderers-core.md#headeralign) · [`MenuAnchor`](api-renderers-core.md#menuanchor) · [`SortSource`](api-engine.md#sortsource) · [`ColumnSortState`](api-engine.md#columnsortstate)

### `HeaderSlots`

타입 · `packages/renderers/core/src/columns/headerTypes.ts` · 안내: [확장 계약 설계 › 2. 헤더](extension-design.md#2-헤더)

헤더 셀을 이루는 다섯 자리 — 각각 `(ctx) => ReactNode`

```ts
interface HeaderSlots<T extends RowData = any>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `content` | `HeaderSlot<T>` | 해당 없음 (필수) | 머리글 내용 — 기본은 `ctx.defaultContent`(열의 `header`), `headerTooltip` 이 있으면 점선 밑줄과 툴팁 |
| `sortIndicator` | `HeaderSlot<T>` | 해당 없음 (필수) | 정렬 화살표 — 기본은 정렬할 수 있고 정렬 중일 때만 |
| `resizeHandle` | `HeaderSlot<T>` | 해당 없음 (필수) | 오른쪽 가장자리 폭 조절 손잡이 — 기본은 폭을 바꿀 수 있을 때만, 두 번 누르면 폭을 되돌린다 |
| `menuTrigger` | `HeaderSlot<T>` | 해당 없음 (필수) | 열 메뉴(⋮) 버튼 — 기본은 메뉴가 켜졌을 때만 |
| `pinIndicator` | `HeaderSlot<T>` | 해당 없음 (필수) | 고정(pin) 표시 — 기본은 고정된 열에만 |

### `HtmlPivot`

컴포넌트 · `packages/renderers/core/src/html/Pivot.tsx` · 안내: [기본 HTML과 직접 조립하기 › 피벗 결과 표시하기](guides/headless.md#피벗-결과-표시하기)

피벗 집계 결과를 여러 줄의 열 머리와 접을 수 있는 행으로 표시한다.

```ts
function HtmlPivot(props: HtmlPivotProps): JSX.Element
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `HtmlPivotProps` | 해당 없음 (필수) | 설명 미기재 |
| `props.components?` | `Partial<Pick<RendererComponents, "Button" \| "Cell" \| "Table" \| "HeaderCell" \| "Row">> \| undefined` | 미기재 | 이 피벗에서만 바꿀 표, 행, 칸, 열 머리, 접기 단추. |

반환: `JSX.Element`

### `HtmlTable`

`kokotable/table`에서 내보내는 것과 같은 선언입니다. 설명은 [`HtmlTable`](api-table-components.md#htmltable) 절에 있습니다.

### `HtmlTableProps`

`kokotable/table`에서 내보내는 것과 같은 선언입니다. 설명은 [`HtmlTableProps`](api-table-props.md#htmltableprops) 절에 있습니다.

### `KOKO_PIVOT_SLOTS`

값 · `packages/renderers/core/src/slots.ts`

피벗 표의 자리 — 표 본체와 같은 이름에 합계 줄(`totalRow`)이 더해진다

```ts
const KOKO_PIVOT_SLOTS: readonly ["headerCell", "row", "cell", "totalRow"]
```

### `KOKO_SLOT_CLASSES`

값 · `packages/renderers/core/src/slots.ts` · 안내: [테마 › 상태 class](theming.md#상태-class)

자리마다 늘 붙는 class — `koko-` + 자리 이름의 kebab-case

```ts
const KOKO_SLOT_CLASSES: { readonly root: "koko-root"; readonly toolbar: "koko-toolbar"; readonly title: "koko-title"; readonly globalSearch: "koko-global-search"; readonly filter: "koko-filter"; readonly filterLabel: "koko-filter-label"; ... 20 more ...; readonly totalRow: "koko-total-row"; }
```

### `KOKO_STATE_CLASSES`

값 · `packages/renderers/core/src/slots.ts` · 안내: [테마 › 상태 class](theming.md#상태-class)

행·칸의 상태 class — 자리 class 와 함께 붙는다. 상태가 겹치면 CSS 처럼 나중에 적은 규칙이 이긴다

```ts
const KOKO_STATE_CLASSES: { readonly selected: "koko-selected"; readonly editing: "koko-editing"; readonly error: "koko-error"; readonly pinned: "koko-pinned"; }
```

### `KOKO_TABLE_SLOTS`

값 · `packages/renderers/core/src/slots.ts`

표(`KokoTableScreen`·`TableContent`)와 둘레의 자리 — 그리는 순서(바깥 → 둘레 → 표 본체 → 아래)대로

```ts
const KOKO_TABLE_SLOTS: readonly ["root", "toolbar", "title", "globalSearch", "filter", "filterLabel", "filterInput", "filterTrigger", "filterPopover", "searchBar", "searchHint", "groupingBar", "table", ... 12 more ..., "paginationTotal"]
```

### `KokoFilterInputDefaults`

타입 · `packages/renderers/core/src/config.ts`

내장 필터 입력의 모양·크기 기본값 — `KokoTableDefaults.filterInput`

```ts
interface KokoFilterInputDefaults
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `variant?` | `"standard" \| "outlined" \| "filled"` | `키트 기본 모양` | 내장 필터 입력의 MUI 모양. |
| `size?` | `"small" \| "medium"` | `"small"` | 내장 필터 입력의 MUI 크기. |

### `KokoHeadlessConfig`

타입 · `packages/renderers/core/src/provider.tsx`

화면 키트가 함께 읽는 설정 — 문구 · 기본값 · 레지스트리.
그리는 부품(`components`)이나 자리 스타일(`slotProps`)처럼 키트마다 다른 것은 여기 두지 않는다.

```ts
interface KokoHeadlessConfig
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `labels` | `ResolvedTableLabels` | 해당 없음 (필수) | 표시 문구 묶음(한국어 기본, `EN_LABELS` 로 영어). |
| `defaults` | `KokoTableDefaults` | 해당 없음 (필수) | 표 전체 기본값 — 쪽 크기 후보 · 검색 debounce · 열 끌기 같은 것. |
| `registries` | `KokoTableRegistries` | 해당 없음 (필수) | 셀 렌더러 · 집계 · 내보내기 포맷터 레지스트리. |
| `onOpenFilter?` | `OpenFilterHandler` | 미기재 | 열 메뉴의 "필터 열기" 동작 — 있을 때만 그 항목이 보인다. |
| `menus` | `KokoHeadlessMenus` | 해당 없음 (필수) | 열 · 행 메뉴 레지스트리 — 기본은 아이콘 없는 내장 세트, `KokoProvider` 는 아이콘을 붙인 세트를 내린다. |
| `headers` | `Array<HeaderDef<any>>` | 해당 없음 (필수) | 헤더 정의 — 안쪽 Provider 것이 앞에 온다(`when` 이 참인 첫 정의가 이긴다). |

관련: [`KokoTableRegistries`](api-renderers-core.md#kokotableregistries) · [`HeaderDef`](api-table-props.md#headerdef)

### `KokoHeadlessProvider`

컴포넌트 · `packages/renderers/core/src/provider.tsx` · 안내: [기본 HTML과 직접 조립하기 › 문구 · 기본값 — KokoHeadlessProvider](guides/headless.md#문구--기본값--kokoheadlessprovider)

화면 계약의 Provider — MUI 가 아닌 화면 키트(shadcn …)가 문구 · 기본값 · 레지스트리를 정할 때 쓴다.
중첩하면 안쪽이 바깥 위에 덮인다. MUI 화면은 `KokoProvider` 가 이 일을 함께 한다.

```ts
function KokoHeadlessProvider(props: KokoHeadlessProviderProps): JSX.Element
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `KokoHeadlessProviderProps` | 해당 없음 (필수) | 덮을 설정과 그 안에 그릴 것. |
| `props.children?` | `ReactNode` | 미기재 | 이 구역 안에 그릴 것. |
| `props.fetch?` | `{ (input: RequestInfo \| URL, init?: RequestInit): Promise<Response>; (input: string \| URL \| Request, init?: RequestInit): Promise<Response>; } \| undefined` | 미기재 | JSON 꼴 `<KokoTable options={{ endpoint: "/api/…", columns }}>` 가 부르는 `fetch` — 헤더 · 인증을 앱에서 한 번 정한다. 없으면 바깥 Provider, 그것도 없으면 전역 `fetch` |

반환: `JSX.Element`

관련: [`KokoHeadlessProviderProps`](api-renderers-core.md#kokoheadlessproviderprops)

### `KokoHeadlessProviderProps`

타입 · `packages/renderers/core/src/provider.tsx`

`KokoHeadlessProvider` 가 받는 것 — 준 것만 바깥 설정 위에 덮인다.

```ts
interface KokoHeadlessProviderProps
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `labels?` | `KokoTableLabelsInput` | 미기재 | 표시 문구 — 준 키만 바뀐다(`EN_LABELS` 를 주면 영어). |
| `defaults?` | `KokoProviderDefaults` | 미기재 | 앱 기본값 — 준 키만 바뀐다. 모양(밀도 · 쪽 크기 후보 …)과 표 기본값(`features` · `apply` · `pageSize` · `debounceMs` · `groupBatchSize` · `rowId` · `remember` …)을 함께 받는다. 표 기본값은 `useKokoTable` 도 읽는다. |
| `fetch?` | `typeof fetch` | 미기재 | JSON 꼴 `<KokoTable options={{ endpoint: "/api/…", columns }}>` 가 부르는 `fetch` — 헤더 · 인증을 앱에서 한 번 정한다. 없으면 바깥 Provider, 그것도 없으면 전역 `fetch` |
| `cellRenderers?` | `CellRendererDef[] \| Registry<CellRendererDef>` | 미기재 | 셀 렌더러 정의 배열(바깥 위에 더함) 또는 레지스트리(통째로 바꿈). |
| `aggregations?` | `AggregationDef[] \| Registry<AggregationDef>` | 미기재 | 집계 정의 배열(바깥 위에 더함) 또는 레지스트리(통째로 바꿈). |
| `exportFormatters?` | `ExportFormatterDef[] \| Registry<ExportFormatterDef>` | 미기재 | 내보내기 포맷터 정의 배열(바깥 위에 더함) 또는 레지스트리(통째로 바꿈). |
| `onOpenFilter?` | `OpenFilterHandler` | 미기재 | 열 메뉴 "필터 열기" 동작. |
| `menus?` | `KokoHeadlessMenusInput` | 미기재 | 열 · 행 메뉴 패치 — 바깥 레지스트리 위에 쌓인다. |
| `headers?` | `Array<HeaderDef<any>>` | 미기재 | 헤더 정의 — 바깥 정의보다 앞에 놓인다. |
| `children?` | `ReactNode` | 미기재 | 이 구역 안에 그릴 것. |

관련: [`KokoTableLabelsInput`](api-table-props.md#kokotablelabelsinput) · [`KokoProviderDefaults`](api-table-props.md#kokoproviderdefaults) · [`CellRendererDef`](api-table-props.md#cellrendererdef) · [`Registry`](api-engine.md#registry) · [`AggregationDef`](api-kokotable.md#aggregationdef) · [`ExportFormatterDef`](api-kokotable.md#exportformatterdef) · [`HeaderDef`](api-table-props.md#headerdef)

### `KokoPivotDefaults`

타입 · `packages/renderers/core/src/config.ts`

피벗 표에만 있는 설정의 앱 기본값 — `KokoTableDefaults.pivot`. 키마다 같은 이름의 `PivotTable` prop 이 이긴다.

```ts
interface KokoPivotDefaults
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `layout?` | `"compact" \| "tabular"` | `"compact"` | 행 단계를 한 열에 들여 쓸지(`"compact"`), 단계마다 열로 나눌지(`"tabular"`). |
| `subtotalPosition?` | `"top" \| "bottom" \| "off"` | `"top"` | 소계를 그룹의 위 · 아래에 둘지, 숨길지. |
| `showRowTotal?` | `boolean` | `true` | 오른쪽 행 합계 열. |
| `showColumnTotal?` | `boolean` | `true` | 아래 열 합계 줄. |
| `stickyTotals?` | `boolean` | `false` | 합계 열과 합계 줄을 스크롤해도 보이게 붙인다. |
| `defaultCollapsed?` | `"none" \| "all" \| number` | `"none"` | 시작할 때 접을 행. |
| `cellAlign?` | `CellAlign` | `"right"` | 값 칸과 값 열 헤더의 정렬. |
| `heatmap?` | `boolean` | `false` | 값이 클수록 칸을 진하게 칠한다. |
| `totalBars?` | `boolean` | `false` | 합계 칸에 길이 막대를 그린다. |
| `criteria?` | `boolean` | `true` | 열 메뉴에 집계 조건 항목을 둔다. |
| `rowBatchSize?` | `number` | `200` | 처음 그리고 「더 보기」로 이어 그릴 행 수. 계산과 합계, 내보내기는 늘 전체다. `VirtualPivotTable` 은 보이는 줄만 그려 쓰지 않는다. |

관련: [`CellAlign`](api-engine.md#cellalign)

### `KokoPivotSlot`

타입 · `packages/renderers/core/src/slots.ts`

피벗 표의 자리 이름

```ts
type KokoPivotSlot = (typeof KOKO_PIVOT_SLOTS)[number];
```

### `KokoProviderDefaults`

`kokotable/table`에서 내보내는 것과 같은 선언입니다. 설명은 [`KokoProviderDefaults`](api-table-props.md#kokoproviderdefaults) 절에 있습니다.

### `KokoSlot`

타입 · `packages/renderers/core/src/slots.ts`

표와 피벗을 합친 모든 자리 이름

```ts
type KokoSlot = KokoTableSlot | KokoPivotSlot;
```

관련: [`KokoTableSlot`](api-renderers-core.md#kokotableslot) · [`KokoPivotSlot`](api-renderers-core.md#kokopivotslot)

### `KokoSlotState`

타입 · `packages/renderers/core/src/slots.ts`

상태 이름

```ts
type KokoSlotState = keyof typeof KOKO_STATE_CLASSES;
```

### `KokoTableLabelsInput`

`kokotable/table`에서 내보내는 것과 같은 선언입니다. 설명은 [`KokoTableLabelsInput`](api-table-props.md#kokotablelabelsinput) 절에 있습니다.

### `KokoTableRegistries`

타입 · `packages/renderers/core/src/config.ts`

셀 렌더러 · 집계 · export 포맷터 레지스트리 — 항목 타입은 각 담당 파일이 채운다

```ts
interface KokoTableRegistries
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `cells` | `Registry<CellRendererDef>` | 해당 없음 (필수) | 셀 렌더러 레지스트리. |
| `aggregations` | `Registry<AggregationDef>` | 해당 없음 (필수) | 집계 함수 레지스트리. |
| `exportFormatters` | `Registry<ExportFormatterDef>` | 해당 없음 (필수) | 내보내기 포맷터 레지스트리. |

관련: [`Registry`](api-engine.md#registry) · [`CellRendererDef`](api-table-props.md#cellrendererdef) · [`AggregationDef`](api-kokotable.md#aggregationdef) · [`ExportFormatterDef`](api-kokotable.md#exportformatterdef)

### `KokoTableSlot`

타입 · `packages/renderers/core/src/slots.ts`

표의 자리 이름

```ts
type KokoTableSlot = (typeof KOKO_TABLE_SLOTS)[number];
```

### `MenuAnchor`

타입 · `packages/renderers/core/src/columns/headerTypes.ts`

메뉴를 열 자리 — 요소(버튼)면 그 아래, 좌표면 그 자리.

```ts
type MenuAnchor = HTMLElement | MenuPosition;
```

관련: [`MenuPosition`](api-renderers-core.md#menuposition)

### `MenuEntry`

타입 · `packages/renderers/core/src/columns/menuItems.ts`

그릴 준비가 끝난 메뉴 한 줄 — 구분선이거나, 값으로 굳힌 라벨·아이콘·비활성과 누를 때의 동작을 가진 항목.

```ts
type MenuEntry =
  | {
    // 구분선의 키.
    key: string;
    // 구분선이다.
    divider: true;
  }
  | {
    // 항목의 키 — DOM `data-menu-key` 로 쓴다.
    key: string;
    // 항목이다.
    divider?: false;
    // 표시 내용.
    label: ReactNode;
    // 아이콘 — 화면 키트의 레지스트리가 붙인 것. 없으면 undefined.
    icon?: ReactNode;
    // 누를 수 없는가.
    disabled: boolean;
    // 누를 때 — 항목 동작을 부르고 메뉴를 닫는다(`onPick`). 화면 키트가 사건 전파를 끊은 뒤 부른다.
    onSelect: () => void;
  };
```

### `MenuItemDef`

타입 · `packages/renderers/core/src/registry.ts` · 안내: [확장 계약 설계 › 3. 메뉴](extension-design.md#3-메뉴)

메뉴 항목 하나의 정의 — 열 머리·행 메뉴 레지스트리에 넣는다. 라벨·아이콘·노출 조건(`when`)·실행(`run`)을 담는다.

```ts
interface MenuItemDef<Ctx>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `id` | `string` | 해당 없음 (필수) | 레지스트리에서 항목을 구분하는 ID. |
| `label` | `string \| ((ctx: Ctx) => string)` | 해당 없음 (필수) | 항목의 표시 문자열 또는 문맥별 표시 함수. |
| `icon?` | `ReactNode \| ((ctx: Ctx) => ReactNode)` | 미기재 | 항목의 아이콘 또는 문맥별 아이콘 함수. |
| `when?` | `(ctx: Ctx) => boolean` | 미기재 | 노출 조건 — 거짓이면 항목이 빠진다 |
| `run` | `(ctx: Ctx) => void` | 해당 없음 (필수) | 문맥을 받아 메뉴 작업을 실행한다. |
| `disabled?` | `(ctx: Ctx) => boolean` | 미기재 | 문맥에 따라 항목 비활성 여부를 결정한다. |
| `group?` | `string` | 미기재 | 같은 group 끼리 묶이고 group 사이에 구분선 |
| `order?` | `number` | 미기재 | 숫자 작을수록 앞. 미지정이면 레지스트리 위치(바로 앞 `order` 항목 뒤)를 지킨다 |
| `divider?` | `boolean` | 미기재 | 이 항목 앞에 구분선 |
| `items?` | `(ctx: Ctx) => Array<MenuItemDef<Ctx>>` | 미기재 | 하나의 정의가 여러 항목으로 펼쳐질 때 (예: "N단계까지 펼치기" 를 단계마다). 있으면 이 정의 자리에 돌려준 항목들이 들어가고 자신의 `run` 은 쓰이지 않는다. |

### `MenuItemSpec`

타입 · `packages/renderers/core/src/menus/menuSpec.ts`

메뉴 항목 하나 — 데이터다. 컬럼 메뉴·행 컨텍스트 메뉴가 같은 모양을 쓴다.
`divider: true` 면 항목이 아니라 구분선이다 (연속·앞뒤 구분선은 그릴 때 합쳐진다).

레지스트리(`MenuItemDef`)가 해석된 결과가 이 모양이다 — `columnMenuItems`/`rowMenuItems` prop 은
이 배열(`defaultItems`)을 받아 마지막으로 손본다.

```ts
interface MenuItemSpec<Ctx>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `key` | `string` | 해당 없음 (필수) | 메뉴 항목을 구분하는 키. |
| `label?` | `ReactNode \| ((ctx: Ctx) => ReactNode)` | 미기재 | 항목의 표시 내용 또는 문맥별 표시 함수. |
| `icon?` | `ReactNode` | 미기재 | 이름 옆에 표시할 아이콘. |
| `onClick?` | `(ctx: Ctx) => void` | 미기재 | 메뉴 문맥을 받아 항목을 실행한다. |
| `disabled?` | `boolean \| ((ctx: Ctx) => boolean)` | 미기재 | 항목의 비활성 여부 또는 이를 계산하는 함수. |
| `hidden?` | `boolean \| ((ctx: Ctx) => boolean)` | 미기재 | 항목을 숨길지 여부 또는 이를 계산하는 함수. |
| `divider?` | `boolean` | 미기재 | 항목 대신 구분선을 표시할지 여부. |

### `MenuPatch`

타입 · `packages/renderers/core/src/registry.ts` · 안내: [확장 계약 설계 › 3. 메뉴](extension-design.md#3-메뉴)

메뉴 레지스트리를 바꾸는 명세 — 메뉴 항목에 대한 `RegistryPatch`(add · remove · replace · order)다.

```ts
type MenuPatch<Ctx> = RegistryPatch<MenuItemDef<Ctx>>;
```

관련: [`RegistryPatch`](api-engine.md#registrypatch) · [`MenuItemDef`](api-renderers-core.md#menuitemdef)

### `MenuPosition`

타입 · `packages/renderers/core/src/columns/headerTypes.ts`

화면 위 좌표(px) — 우클릭 자리에 메뉴를 열 때 쓴다. MUI `PopoverPosition` 과 같은 꼴이다.

```ts
interface MenuPosition
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `top` | `number` | 해당 없음 (필수) | 화면 위쪽에서의 거리(px). |
| `left` | `number` | 해당 없음 (필수) | 화면 왼쪽에서의 거리(px). |

### `OPERATOR_LABELS`

값 · `packages/renderers/core/src/labels.ts`

연산자 한국어 라벨 — 없는 것은 키를 그대로 보여준다.
`KokoProvider({ labels: { operators } })` 로 덮어쓴다 (다국어 통로).

```ts
const OPERATOR_LABELS: Partial<Record<FilterOperator, string>>
```

관련: [`FilterOperator`](api-kokotable.md#filteroperator)

### `PeriodMode`

타입 · `packages/renderers/core/src/filters/date.ts`

월/분기/년 선택 모드 — 컬럼 `meta.dateFilterMode`.

```ts
type PeriodMode = "month" | "quarter" | "year";
```

### `PinOffset`

타입 · `packages/renderers/core/src/columns/pinning.ts`

고정 열 칸의 sticky 자리 — 어느 쪽에 몇 px 떨어져 붙는지와 고정 묶음의 경계 칸인지.

```ts
interface PinOffset
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `side` | `"left" \| "right"` | 해당 없음 (필수) | 붙는 쪽. |
| `offset` | `number` | 해당 없음 (필수) | `left`(왼쪽 고정) 또는 `right`(오른쪽 고정) 값(px). |
| `boundary` | `boolean` | 해당 없음 (필수) | 고정 묶음의 마지막(왼쪽) · 첫(오른쪽) 열인가 — 경계선을 긋는 칸이다. |

### `PinOffsets`

타입 · `packages/renderers/core/src/columns/pinning.ts`

붙여 둘 열과 그 자리 — 열 id → `PinOffset`. 없는 열은 고정했어도 붙이지 않는다.

```ts
type PinOffsets = ReadonlyMap<string, PinOffset>;
```

관련: [`PinOffset`](api-renderers-core.md#pinoffset)

### `PivotAxisItem`

타입 · `packages/renderers/core/src/grouping/usePivotConfig.ts`

축의 한 단계 — 화면이 그릴 값과 선택지

```ts
interface PivotAxisItem
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `key` | `string` | 해당 없음 (필수) | 목록 안의 키 — 필드와 변환 |
| `spec` | `PivotColumnSpec` | 해당 없음 (필수) | 이 단계의 명세(필드 · 변환 · 거르기). |
| `field` | `PivotField \| undefined` | 해당 없음 (필수) | 고른 필드. 목록에 없는 필드면 `undefined`. |
| `label` | `string` | 해당 없음 (필수) | "주문일(연-월)" |
| `fieldOptions` | `PivotConfigOption[]` | 해당 없음 (필수) | 고를 수 있는 필드(같은 필드 · 같은 변환이 이미 있으면 막힘) |
| `transformOptions` | `PivotConfigOption<ColumnTransform>[]` | 해당 없음 (필수) | 고를 수 있는 변환 — 변환이 없는 필드는 `"none"` 하나 |

관련: [`PivotColumnSpec`](api-kokotable.md#pivotcolumnspec) · [`PivotField`](api-table-props.md#pivotfield) · [`PivotConfigOption`](api-renderers-core.md#pivotconfigoption) · [`ColumnTransform`](api-engine.md#columntransform)

### `PivotAxisName`

타입 · `packages/renderers/core/src/grouping/usePivotConfig.ts`

피벗 축 — 행(`axes[0]`) · 열(`axes[1]`). `PivotState` 의 깊이 · 경로와 같은 이름이다.

```ts
type PivotAxisName = "rows" | "columns";
```

### `PivotBodyRow`

타입 · `packages/renderers/core/src/grouping/pivot.ts`

본문 줄 하나 — 보이는 행 목록에서의 위치와 행 노드, 접기 상태.

```ts
interface PivotBodyRow extends PivotDisplayRow
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `index` | `number` | 해당 없음 (필수) | 보이는 행 목록 안의 인덱스 (`data-index`) |
| `hasChildren` | `boolean` | 해당 없음 (필수) | 자식이 있는가 (접기 단추·굵은 글) |
| `collapsed` | `boolean` | 해당 없음 (필수) | 접혀 있는가 |
| `toggleLabel` | `string` | 해당 없음 (필수) | 접기 단추 접근명 — 접혀 있으면 `labels.ui.expand`, 아니면 `collapse` |
| `toggle` | `() => void` | 해당 없음 (필수) | 접고 편다 |
| `row` | `PivotRowNode` | 해당 없음 (필수) | 설명 미기재 |
| `path` | `PivotRowNode[]` | 해당 없음 (필수) | 설명 미기재 |
| `role` | `"header" \| "data" \| "subtotal"` | 해당 없음 (필수) | 설명 미기재 |

관련: [`PivotRowNode`](api-kokotable.md#pivotrownode)

### `PivotChartModel`

타입 · `packages/renderers/core/src/grouping/pivotChart.ts`

`usePivotChartModel` 의 결과 — 그리는 부품이 읽을 값

```ts
interface PivotChartModel
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `mark` | `PivotChartMark \| "empty"` | 해당 없음 (필수) | 그릴 모양 — `"empty"` 는 그릴 값이 없음 |
| `series` | `PivotChartSeries[]` | 해당 없음 (필수) | 색으로 나뉜 계열. |
| `ticks` | `PivotChartTick[]` | 해당 없음 (필수) | 가로축의 눈금과 계열별 값. |
| `domain` | `[number, number]` | 해당 없음 (필수) | 값 축의 범위 — 0 을 늘 포함한다. 쌓는 모양은 눈금마다의 합 기준 |
| `axisTicks` | `number[]` | 해당 없음 (필수) | 값 축의 깔끔한 눈금(0 · 1만 · 2만 …) |
| `legend` | `boolean` | 해당 없음 (필수) | 범례가 필요한가 — 계열이 둘 이상 |
| `notes` | `string[]` | 해당 없음 (필수) | 쌓지 않은 까닭 · 접은 갈래 · 히트맵 안내 — 화면 문구 |
| `format` | `(value: number \| null \| undefined) => string` | 해당 없음 (필수) | 값을 화면 글로 — 없는 값은 `—`. |
| `formatAxis` | `(value: number) => string` | 해당 없음 (필수) | 값 축 눈금 글 — 1만 이상은 줄여 쓴다 |
| `span` | `(value: number) => [number, number]` | 해당 없음 (필수) | 0 에서 값까지의 가로 위치(0–1) — `[시작, 끝]` |

관련: [`PivotChartMark`](api-kokotable.md#pivotchartmark) · [`PivotChartSeries`](api-renderers-core.md#pivotchartseries) · [`PivotChartTick`](api-renderers-core.md#pivotcharttick)

### `PivotChartSeries`

타입 · `packages/renderers/core/src/grouping/pivotChart.ts`

차트의 계열 하나

```ts
interface PivotChartSeries
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `key` | `string` | 해당 없음 (필수) | 계열의 키. |
| `label` | `string` | 해당 없음 (필수) | 범례에 보일 이름. |
| `color` | `string` | 해당 없음 (필수) | 계열의 CSS 색. |
| `other` | `boolean` | 해당 없음 (필수) | 색 수를 넘은 갈래를 모은 '기타' 인가. |

### `PivotChartTick`

타입 · `packages/renderers/core/src/grouping/pivotChart.ts`

차트의 눈금(가로축) 하나와 계열별 값

```ts
interface PivotChartTick
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `key` | `string` | 해당 없음 (필수) | 눈금의 키. |
| `label` | `string` | 해당 없음 (필수) | 위 단계 이름까지 붙인 이름("2026년 4분기") |
| `short` | `string` | 해당 없음 (필수) | 짧은 이름(마지막 단계) |
| `values` | `Array<number \| null>` | 해당 없음 (필수) | 계열 순서대로 — 값이 없으면 `null` |
| `total` | `number` | 해당 없음 (필수) | 계열 값의 합(없는 값은 빼고) |

### `PivotCollapseMode`

타입 · `packages/renderers/core/src/grouping/pivot.ts`

피벗 시작 접힘 모드 — `"none"` 전부 펼침 · `"all"` 전부 접힘 · 숫자면 그 깊이까지만 펼친다

```ts
type PivotCollapseMode = "none" | "all" | number;
```

### `PivotConfigOption`

타입 · `packages/renderers/core/src/grouping/usePivotConfig.ts`

선택지 하나

```ts
interface PivotConfigOption<V extends string = string>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `V` | 해당 없음 (필수) | 고르면 넘길 값. |
| `label` | `string` | 해당 없음 (필수) | 화면에 보일 이름. |
| `disabled?` | `boolean` | 미기재 | 다른 항목이 이미 써서 고를 수 없음 |

### `PivotExecutionMode`

타입 · `packages/renderers/core/src/grouping/usePivotExecution.ts`

피벗을 직접 실행할지(`manual`), 입력이 바뀌면 자동 실행할지(`auto`) 정한다.

```ts
type PivotExecutionMode = "manual" | "auto";
```

### `PivotField`

`kokotable/table`에서 내보내는 것과 같은 선언입니다. 설명은 [`PivotField`](api-table-props.md#pivotfield) 절에 있습니다.

### `PivotFieldType`

타입 · `packages/renderers/core/src/grouping/usePivotConfig.ts`

피벗 필드의 값 종류 — 집계 함수 · 축 변환 선택지를 이것으로 고른다(`AGG_FUNCS_BY_TYPE` · `TRANSFORMS_BY_TYPE`).

```ts
type PivotFieldType = "text" | "number" | "date" | "datetime" | "boolean" | "enum";
```

### `PivotFormatContext`

타입 · `packages/renderers/core/src/grouping/pivot.ts`

`formatValue` 가 받는 맥락 — 금액·수량·개수를 다르게 쓰려면 어느 칸인지 알아야 한다

```ts
interface PivotFormatContext
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `valueKey` | `string` | 해당 없음 (필수) | 서식을 적용할 피벗 집계 값의 키. |
| `leafKey?` | `string` | 미기재 | 열 leaf 키. **없으면 행 합계 칸**이다 |
| `row?` | `PivotRowNode` | 미기재 | 행 노드. **없으면 열 합계·총계 칸**이다 |
| `total` | `boolean` | 해당 없음 (필수) | 합계 칸인가 (행 합계·열 합계·총계) |

관련: [`PivotRowNode`](api-kokotable.md#pivotrownode)

### `PivotHavingItem`

타입 · `packages/renderers/core/src/grouping/usePivotConfig.ts`

집계 조건 하나

```ts
interface PivotHavingItem
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `spec` | `PivotHaving` | 해당 없음 (필수) | 집계 조건의 명세. |
| `valueKey` | `string` | 해당 없음 (필수) | 비교할 값의 키 |
| `valueOptions` | `PivotConfigOption[]` | 해당 없음 (필수) | 조건을 걸 수 있는 값. |
| `operatorOptions` | `PivotConfigOption<HavingOperator>[]` | 해당 없음 (필수) | 고를 수 있는 비교 연산자. |

관련: [`PivotHaving`](api-engine.md#pivothaving) · [`PivotConfigOption`](api-renderers-core.md#pivotconfigoption) · [`HavingOperator`](api-engine.md#havingoperator)

### `PivotSeriesColor`

`kokotable/table`에서 내보내는 것과 같은 선언입니다. 설명은 [`PivotSeriesColor`](api-table-props.md#pivotseriescolor) 절에 있습니다.

### `PivotValueItem`

타입 · `packages/renderers/core/src/grouping/usePivotConfig.ts`

값 하나 — 화면이 그릴 값과 선택지

```ts
interface PivotValueItem
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `key` | `string` | 해당 없음 (필수) | 값 키(`amount_SUM`) — 결과의 `valueKeys` 와 같다 |
| `spec` | `PivotValueSpec` | 해당 없음 (필수) | 이 값의 명세(필드 · 집계 · 형식). |
| `field` | `PivotField \| undefined` | 해당 없음 (필수) | 고른 필드. 목록에 없는 필드면 `undefined`. |
| `label` | `string` | 해당 없음 (필수) | "금액 합계" |
| `fieldOptions` | `PivotConfigOption[]` | 해당 없음 (필수) | 고를 수 있는 필드. |
| `aggOptions` | `PivotConfigOption<Lowercase<PivotAggFunc>>[]` | 해당 없음 (필수) | 이 필드에 쓸 수 있는 집계. |

관련: [`PivotValueSpec`](api-kokotable.md#pivotvaluespec) · [`PivotField`](api-table-props.md#pivotfield) · [`PivotConfigOption`](api-renderers-core.md#pivotconfigoption) · [`PivotAggFunc`](api-kokotable.md#pivotaggfunc)

### `PresetBarMessages`

타입 · `packages/renderers/core/src/screen/presets.ts`

`PresetBar` 의 문구 묶음 — 저장·관리 다이얼로그와 칩 메뉴의 문구다. 주지 않은 칸은 Provider `labels.ui` 에서 온다.

```ts
interface PresetBarMessages
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `empty` | `string` | 해당 없음 (필수) | 프리셋 UI의 「저장된 프리셋 없음」 문구. |
| `save` | `string` | 해당 없음 (필수) | 프리셋 UI의 「프리셋 저장」 문구. |
| `saveTitle` | `string` | 해당 없음 (필수) | 프리셋 UI의 「현재 상태 저장」 문구. |
| `name` | `string` | 해당 없음 (필수) | 프리셋 UI의 「이름」 문구. |
| `scope` | `string` | 해당 없음 (필수) | 프리셋 UI의 「범위」 문구. |
| `scopeUser` | `string` | 해당 없음 (필수) | 프리셋 UI의 「나만」 문구. |
| `scopeShared` | `string` | 해당 없음 (필수) | 프리셋 UI의 「공유」 문구. |
| `makeDefault` | `string` | 해당 없음 (필수) | 프리셋 UI의 「기본 프리셋으로 지정」 문구. |
| `clearDefault` | `string` | 해당 없음 (필수) | 프리셋 UI의 「기본 지정 해제」 문구. |
| `apply` | `string` | 해당 없음 (필수) | 프리셋 UI의 「적용」 문구. |
| `overwrite` | `string` | 해당 없음 (필수) | 프리셋 UI의 「현재 상태를 덮어쓰기」 문구. |
| `rename` | `string` | 해당 없음 (필수) | 프리셋 UI의 「이름 변경」 문구. |
| `renameTitle` | `string` | 해당 없음 (필수) | 프리셋 UI의 「프리셋 이름 변경」 문구. |
| `remove` | `string` | 해당 없음 (필수) | 프리셋 UI의 「삭제」 문구. |
| `removeTitle` | `string` | 해당 없음 (필수) | 프리셋 UI의 「프리셋 삭제」 문구. |
| `removeConfirm` | `(name: string) => string` | 해당 없음 (필수) | 프리셋 이름을 넣어 삭제 확인 문구를 만든다. |
| `cancel` | `string` | 해당 없음 (필수) | 프리셋 UI의 「취소」 문구. |
| `confirm` | `string` | 해당 없음 (필수) | 프리셋 UI의 「확인」 문구. |
| `defaultBadge` | `string` | 해당 없음 (필수) | 프리셋 UI의 「기본」 문구. |
| `sharedBadge` | `string` | 해당 없음 (필수) | 프리셋 UI의 「공유」 문구. |
| `manage` | `(name: string) => string` | 해당 없음 (필수) | 프리셋 이름을 넣어 관리 버튼 이름을 만든다. |
| `loadFailed` | `string` | 해당 없음 (필수) | 프리셋 UI의 「프리셋을 불러오지 못했습니다」 문구. |

### `PresetMenuItemModel`

타입 · `packages/renderers/core/src/screen/presets.ts`

칩 관리 메뉴의 항목 하나.

```ts
interface PresetMenuItemModel
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `key` | `"apply" \| "overwrite" \| "rename" \| "default" \| "remove"` | 해당 없음 (필수) | 항목 키 — 적용 · 덮어쓰기 · 이름 변경 · 기본 지정 · 삭제. |
| `label` | `string` | 해당 없음 (필수) | 문구. |
| `disabled` | `boolean` | 해당 없음 (필수) | 누를 수 없나. |
| `danger` | `boolean` | 해당 없음 (필수) | 위험한 항목(삭제)인가. |
| `checked?` | `boolean` | 미기재 | 기본 지정 항목이 지금 기본인가 — 아이콘(별 채움)을 고를 때. |
| `onSelect` | `() => void` | 해당 없음 (필수) | 누르면 — 메뉴를 닫고 작업한다. |

### `ROW_ACTIONS_COLUMN_ID`

값 · `packages/renderers/core/src/columns/displayColumnIds.ts`

행 작업 표시 열의 기본 id — `koko-row-actions` 다.

```ts
const ROW_ACTIONS_COLUMN_ID: "koko-row-actions"
```

### `ROW_EXPAND_COLUMN_ID`

값 · `packages/renderers/core/src/columns/displayColumnIds.ts`

행 확장(상세 패널 토글) 표시 열의 기본 id — `koko-row-expand` 다.

```ts
const ROW_EXPAND_COLUMN_ID: "koko-row-expand"
```

### `ROW_NUMBER_COLUMN_ID`

값 · `packages/renderers/core/src/columns/displayColumnIds.ts`

행 번호 표시 열의 기본 id — `koko-row-number` 다.

```ts
const ROW_NUMBER_COLUMN_ID: "koko-row-number"
```

### `ROW_SELECT_COLUMN_ID`

값 · `packages/renderers/core/src/columns/displayColumnIds.ts`

행 선택(체크박스) 표시 열의 기본 id — `koko-row-select` 다.

```ts
const ROW_SELECT_COLUMN_ID: "koko-row-select"
```

### `RangeCalendarBlock`

타입 · `packages/renderers/core/src/filters/rangeCalendar.ts`

이어 붙인 블록 하나 — 날짜 보기면 한 달, 월 보기면 한 해, 연 보기면 한 연대.

```ts
type RangeCalendarBlock =
  | { kind: "days"; key: string; label: string; /** 1일 앞의 빈 칸 수(일요일 0). */ lead: number; cells: RangeDayCell[] }
  | { kind: "months" | "years"; key: string; label: string; cells: RangePeriodCell[] };
```

관련: [`RangePeriodCell`](api-renderers-core.md#rangeperiodcell)

### `RangePeriodCell`

타입 · `packages/renderers/core/src/filters/rangeCalendar.ts`

월 · 연 보기의 한 칸 — 범위에 꼭 맞으면 채우고, 걸치기만 하면 옅게.

```ts
interface RangePeriodCell
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `key` | `number` | 해당 없음 (필수) | 열쇠. |
| `label` | `string` | 해당 없음 (필수) | 보이는 글자(짧다). |
| `ariaLabel` | `string` | 해당 없음 (필수) | 접근성 이름 — "2026년 3월" 처럼 어느 해인지까지. |
| `height` | `number` | 해당 없음 (필수) | 칸 높이(px) — 월 40, 연 38. |
| `covered` | `boolean` | 해당 없음 (필수) | 칸 전체가 닫힌 범위 안인가. |
| `touches` | `boolean` | 해당 없음 (필수) | 닫힌 범위에 걸치는가. |
| `on` | `boolean` | 해당 없음 (필수) | 채울 것인가 — 범위 안이거나 열린 범위의 끝점이 든 칸. |
| `hasToday` | `boolean` | 해당 없음 (필수) | 오늘이 든 칸인가. |
| `pick` | `() => void` | 해당 없음 (필수) | 이 칸을 누른다. |

### `ReachEnd`

컴포넌트 · `packages/renderers/core/src/screen/ReachEnd.tsx`

목록의 끝 — 화면에 들어오면 다음 행을 받는다. 스크롤 상자가 표인지 페이지인지 몰라도 된다(보이는지만 본다).
받은 뒤에도 끝이 보이면 이어서 받아, 첫 행들이 화면보다 짧아도 채워진다.
`position: relative` 인 자리 안에 둔다.

```ts
function ReachEnd(props: { more: TableMore }): JSX.Element
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `{ more: TableMore }` | 해당 없음 (필수) | 설명 미기재 |
| `props.more` | `TableMore` | 해당 없음 (필수) | 설명 미기재 |

반환: `JSX.Element`

관련: [`TableMore`](api-kokotable.md#tablemore)

### `Registry`

`kokotable/engine`에서 내보내는 것과 같은 선언입니다. 설명은 [`Registry`](api-engine.md#registry) 절에 있습니다.

### `RegistryPatch`

`kokotable/engine`에서 내보내는 것과 같은 선언입니다. 설명은 [`RegistryPatch`](api-engine.md#registrypatch) 절에 있습니다.

### `RelationValueInput`

타입 · `packages/renderers/core/src/filters/relation.ts`

관계 조건 값 칸의 모양 — 하위 컬럼 `type` 이 정한다. 값 없는 연산자면 `none`.

```ts
interface RelationValueInput
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `type` | `"none" \| "number" \| "boolean" \| "select" \| "text" \| "tree"` | 해당 없음 (필수) | 칸 모양. |
| `value` | `string` | 해당 없음 (필수) | 칸에 보일 값(글자). 불리언은 `"true"` / `"false"`. |
| `options` | `Array<{ value: string; label: string; parent?: string }>` | 해당 없음 (필수) | 선택지 — `boolean` 은 예/아니오, `select` 는 하위 컬럼 선택지, `tree` 는 `parent` 로 이어진 나무 선택지. |
| `paths?` | `string[]` | 미기재 | `tree` 칸의 고른 경로 목록. |
| `load?` | `() => Promise<Array<{ value: string \| number; label: string; parent?: string \| number }>>` | 미기재 | `tree` 칸의 선택지를 불러오는 함수(하위 컬럼의 `load(fn)`) — 있으면 `options` 대신. |
| `parse` | `(raw: string) => RelationCondition["value"]` | 해당 없음 (필수) | 칸 글자 → 조건 값. |
| `placeholder` | `string` | 해당 없음 (필수) | 글자 칸의 자리표시. |

관련: [`RelationCondition`](api-engine.md#relationcondition)

### `RenderHeaderContext`

타입 · `packages/renderers/core/src/columns/useHeaderCell.ts`

`TableContent renderHeader` 가 받는 것 — 헤더 인스턴스·표와 기본 헤더 내용(`defaultContent`)이다. 돌려준 것이 헤더 내용이 된다.

```ts
interface RenderHeaderContext<T extends RowData>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `header` | `Header<T, unknown>` | 해당 없음 (필수) | 열 머리글. |
| `table?` | `Table<T>` | 미기재 | 헤더 렌더링에 사용할 표 인스턴스. |
| `defaultContent` | `ReactNode` | 해당 없음 (필수) | 기본 규칙으로 만든 헤더 내용 (`columnDef.header` 렌더 결과) |

### `Renderer`

타입 · `packages/renderers/core/src/renderer.tsx` · 안내: [화면 고르기 › 키트를 바꿔도 그대로인 것](guides/screens.md#키트를-바꿔도-그대로인-것)

렌더러 — 표를 어떤 부품 · 모양 · 기본값으로 그릴지 한 객체에 담는다. `KokoProvider` · `KokoTable` 의 `renderer` 로 넘긴다.
`muiRenderer` · `shadcnRenderer` 같은 키트도 이 객체이고, `defineRenderer` 로 일부만 바꾼다.

```ts
interface Renderer
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `parts?` | `Partial<RendererParts>` | 미기재 | 부품. 주지 않은 것은 기본 HTML 부품과 공통 구현을 쓴다. |
| `styles?` | `RendererStyles` | 미기재 | 표가 직접 그리는 구역의 모양 — 앱의 `styles` 보다 먼저 깔린다. |
| `pivotStyles?` | `RendererPivotStyles` | 미기재 | 피벗 구역의 모양. |
| `defaults?` | `Partial<KokoTableDefaults>` | 미기재 | 밀도 · 입력칸 모양 같은 기본값 — 앱의 `defaults` 가 덮는다. |
| `Boundary?` | `ComponentType<{ children: ReactNode }>` | 미기재 | 렌더러가 테마 변수 등을 까는 감싸개. |

관련: [`RendererParts`](api-renderers-core.md#rendererparts) · [`RendererStyles`](api-table-props.md#rendererstyles) · [`RendererPivotStyles`](api-renderers-core.md#rendererpivotstyles)

### `RendererAppearance`

타입 · `packages/renderers/core/src/renderer.tsx`

동작과 접근성 속성을 건드리지 않고 덧붙이는 모양.

```ts
interface RendererAppearance
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `className?` | `string` | 미기재 | 기존 클래스 뒤에 붙인다. |
| `style?` | `CSSProperties` | 미기재 | 지정한 속성만 덮어쓴다. |

### `RendererBadgeProps`

타입 · `packages/renderers/core/src/renderer.tsx`

상태 배지에 연결할 속성과 공통 모양 옵션.

```ts
type RendererBadgeProps = ComponentPropsWithRef<"span"> & {
  variant?: "default" | "secondary" | "outline";
};
```

### `RendererBoundary`

컴포넌트 · `packages/renderers/core/src/renderer.tsx`

렌더러의 경계(키트 색 변수 등)를 표 하나에만 두른다 — Provider 에 두르면 앱 뿌리를 감쌀 때
앱 전체에 `--muted` 같은 변수가 번지고, 렌더러를 바꿀 때 앱 트리가 통째로 다시 마운트된다.

```ts
function RendererBoundary(props: { children: ReactNode }): string | number | bigint | boolean | Iterable<ReactNode> | Promise<AwaitedReactNode> | Element | null | undefined
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `{ children: ReactNode }` | 해당 없음 (필수) | 설명 미기재 |
| `props.children` | `ReactNode` | 해당 없음 (필수) | 설명 미기재 |

반환: `string \| number \| bigint \| boolean \| Iterable<ReactNode> \| Promise<AwaitedReactNode> \| Element \| null \| undefined`

### `RendererButtonProps`

타입 · `packages/renderers/core/src/renderer.tsx` · 안내: [덮어쓰기와 확장 › 컴포넌트 하나 바꾸기](customization.md#컴포넌트-하나-바꾸기)

키트가 실제 버튼에 연결할 속성과 공통 모양 옵션.

```ts
type RendererButtonProps = ComponentPropsWithRef<"button"> & {
  size?: "sm" | "icon" | "default";
  variant?: "default" | "ghost" | "outline" | "destructive";
};
```

### `RendererComponents`

타입 · `packages/renderers/core/src/renderer.tsx` · 안내: [화면 고르기 › 키트를 바꿔도 그대로인 것](guides/screens.md#키트를-바꿔도-그대로인-것)

기본 표를 새로 그릴 때 제공할 부품. DOM 속성, 이벤트와 ref를 실제 요소에 전달한다.

```ts
interface RendererComponents
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `TextInput` | `ComponentType<RendererTextInputProps>` | 해당 없음 (필수) | 필터 문자열 입력. |
| `EditInput` | `<T>(props: CellEditorProps<T> & RendererAppearance) => ReactNode` | 해당 없음 (필수) | 셀 값 편집과 확정·취소. |
| `ColumnMenu` | `ComponentType<RendererColumnMenuProps>` | 해당 없음 (필수) | 열 작업 메뉴. |
| `Cell` | `ComponentType<ComponentPropsWithRef<"td"> & { state: RendererState }>` | 해당 없음 (필수) | 본문 칸. state는 DOM에 전달하지 않는다. |
| `Table` | `ComponentType<ComponentPropsWithRef<"table">>` | 해당 없음 (필수) | 표를 담는 table. |
| `HeaderCell` | `ComponentType<ComponentPropsWithRef<"th">>` | 해당 없음 (필수) | 머리 칸. |
| `Row` | `ComponentType<ComponentPropsWithRef<"tr">>` | 해당 없음 (필수) | 행. |
| `Button` | `ComponentType<ComponentPropsWithRef<"button">>` | 해당 없음 (필수) | 정렬·검색·메뉴·쪽 이동 단추. |

관련: [`RendererTextInputProps`](api-renderers-core.md#renderertextinputprops) · [`CellEditorProps`](api-renderers-core.md#celleditorprops) · [`RendererAppearance`](api-renderers-core.md#rendererappearance) · [`RendererState`](api-renderers-core.md#rendererstate)

### `RendererFilters`

타입 · `packages/renderers/core/src/renderer.tsx`

입력기 설정. 같은 종류에 대한 설정은 안쪽에서 우선한다.

```ts
interface RendererFilters
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `filterInputs?` | `Partial<Record<FilterVariant, FilterRender>>` | 미기재 | 입력 방식별 앱 편집기. |
| `filterKinds?` | `Readonly<Record<string, { editor?: FilterRender; chip?(value: unknown, operator: string): ReactNode }>>` | 미기재 | 종류 id별 앱 편집기. |

관련: [`FilterVariant`](api-kokotable.md#filtervariant) · [`FilterRender`](api-engine.md#filterrender)

### `RendererParts`

타입 · `packages/renderers/core/src/renderer.tsx` · 안내: [덮어쓰기와 확장 › 컴포넌트 하나 바꾸기](customization.md#컴포넌트-하나-바꾸기)

렌더러가 줄 수 있는 부품 전체 — 기본 부품(단추 · 입력칸 · 표 뼈대 …), 자리 부품(행 · 칸 · 열 메뉴 · 입력기 …),
공통 화면의 구역 부품(도구 띠 · 쪽 넘김 · 필터 입력기 …). 이름마다 하나다.

```ts
type RendererParts = RendererPrimitives & Omit<RendererComponents, keyof RendererPrimitives>
  & Omit<ViewParts, keyof RendererPrimitives | keyof RendererComponents | keyof KokoTableRegionComponents>
  & KokoTableRegionComponents;
```

관련: [`RendererPrimitives`](api-renderers-core.md#rendererprimitives) · [`RendererComponents`](api-renderers-core.md#renderercomponents)

### `RendererPivotStyles`

타입 · `packages/renderers/core/src/renderer.tsx`

피벗 자리별 모양. 일반 표와 따로 지정한다.

```ts
type RendererPivotStyles = Partial<Record<KokoPivotSlot, RendererStyleRule>>;
```

관련: [`KokoPivotSlot`](api-renderers-core.md#kokopivotslot)

### `RendererPrimitives`

타입 · `packages/renderers/core/src/renderer.tsx` · 안내: [덮어쓰기와 확장 › 렌더러 만들기](customization.md#렌더러-만들기)

렌더러를 처음부터 만들 때 꼭 줄 기본 부품 12개. `satisfies RendererPrimitives` 로 빠진 부품과 props 를 확인한다.
나머지 부품(`RendererParts`)은 주지 않으면 이 12개로 그린 공통 구현을 쓴다.

```tsx
import { defineRenderer, htmlRenderer } from "kokotable/renderers/core";
export const myRenderer = defineRenderer(htmlRenderer, {
  parts: { Button, Badge, Input, Label, Skeleton, Separator, TableHeader, TableBody, TableFooter, TableRow, TableHead, TableCell },
});
```

```ts
interface RendererPrimitives
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `Button` | `ComponentType<RendererButtonProps>` | 해당 없음 (필수) | variant와 size를 키트 속성으로 바꾸고 클릭, disabled, ref를 전달한다. |
| `Badge` | `ComponentType<RendererBadgeProps>` | 해당 없음 (필수) | 상태와 조건의 요약을 표시한다. |
| `Input` | `ComponentType<ComponentPropsWithRef<"input">>` | 해당 없음 (필수) | value, onChange, 키보드·한글 조합 이벤트와 ref를 실제 입력칸에 연결한다. |
| `Label` | `ComponentType<ComponentPropsWithRef<"label">>` | 해당 없음 (필수) | htmlFor가 가리키는 입력칸으로 초점을 옮긴다. |
| `Skeleton` | `ComponentType<ComponentPropsWithRef<"div">>` | 해당 없음 (필수) | 로딩 중에도 요청한 크기를 유지한다. |
| `Separator` | `ComponentType` | 해당 없음 (필수) | 필터 영역을 나누는 구분선. |
| `TableHeader` | `ComponentType<ComponentPropsWithRef<"thead">>` | 해당 없음 (필수) | 머리글 행을 담는 영역. 개별 머리 칸은 TableHead가 담당한다. |
| `TableBody` | `ComponentType<ComponentPropsWithRef<"tbody">>` | 해당 없음 (필수) | 데이터 행을 담는 영역. |
| `TableFooter` | `ComponentType<ComponentPropsWithRef<"tfoot">>` | 해당 없음 (필수) | 합계 행을 담는 영역. |
| `TableRow` | `ComponentType<ComponentPropsWithRef<"tr">>` | 해당 없음 (필수) | 선택 상태와 행 이벤트를 전달한다. |
| `TableHead` | `ComponentType<ComponentPropsWithRef<"th">>` | 해당 없음 (필수) | 머리 칸의 정렬 상태, 열 너비와 ref를 전달한다. |
| `TableCell` | `ComponentType<ComponentPropsWithRef<"td">>` | 해당 없음 (필수) | 본문 칸의 colSpan, 스타일과 편집 이벤트를 전달한다. |
| `KitBoundary?` | `ComponentType<{ children: ReactNode }>` | 미기재 | 키트에 테마 Provider가 필요할 때만 사용한다. |

관련: [`RendererButtonProps`](api-renderers-core.md#rendererbuttonprops) · [`RendererBadgeProps`](api-renderers-core.md#rendererbadgeprops)

### `RendererProvider`

컴포넌트 · `packages/renderers/core/src/renderer.tsx` · 안내: [모양 바꾸기 › 앱의 모든 표에 적용하기](guides/shapes.md#앱의-모든-표에-적용하기)

중첩 설정은 바깥 클래스와 스타일을 유지한다. 포털에도 같은 React 문맥이 이어진다.

```ts
function RendererProvider(props: RendererProviderProps): JSX.Element
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `RendererProviderProps` | 해당 없음 (필수) | 속성은 [`RendererProviderProps`](api-renderers-core.md#rendererproviderprops) |
| `props.children?` | `ReactNode` | 미기재 | 설정을 적용할 영역. |
| `props.renderer?` | `Renderer \| undefined` | 미기재 | 렌더러 — 부품 · 구역 모양 · 감싸개. 안쪽 Provider 의 렌더러가 이긴다. |
| `props.styles?` | `Partial<Record<RendererSlot, RendererStyleRule<unknown>>> \| undefined` | 미기재 | 일반 표 스타일. |
| `props.pivotStyles?` | `Partial<Record<"cell" \| "row" \| "headerCell" \| "totalRow", RendererStyleRule<unknown>>> \| undefined` | 미기재 | 피벗 전용 스타일. |
| `props.components?` | `Partial<RendererParts> \| undefined` | 미기재 | 렌더러 위에 덮을 부품. |
| `props.filterInputs?` | `Partial<Record<FilterVariant, FilterRender>> \| undefined` | 미기재 | 입력 방식별 앱 편집기. |
| `props.filterKinds?` | `Readonly<Record<string, { editor?: FilterRender; chip?(value: unknown, operator: string): ReactNode; }>> \| undefined` | 미기재 | 종류 id별 앱 편집기. |

반환: `JSX.Element`

관련: [`RendererProviderProps`](api-renderers-core.md#rendererproviderprops)

### `RendererProviderProps`

타입 · `packages/renderers/core/src/renderer.tsx`

렌더러 설정. 바깥에서 지정한 값 중 전달한 것만 바꾼다.

```ts
interface RendererProviderProps extends RendererFilters
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `renderer?` | `Renderer` | 미기재 | 렌더러 — 부품 · 구역 모양 · 감싸개. 안쪽 Provider 의 렌더러가 이긴다. |
| `components?` | `Partial<RendererParts>` | 미기재 | 렌더러 위에 덮을 부품. |
| `styles?` | `RendererStyles` | 미기재 | 일반 표 스타일. |
| `pivotStyles?` | `RendererPivotStyles` | 미기재 | 피벗 전용 스타일. |
| `children?` | `ReactNode` | 미기재 | 설정을 적용할 영역. |
| `filterInputs?` | `Partial<Record<FilterVariant, FilterRender>> \| undefined` | 미기재 | 입력 방식별 앱 편집기. |
| `filterKinds?` | `Readonly<Record<string, { editor?: FilterRender; chip?(value: unknown, operator: string): ReactNode; }>> \| undefined` | 미기재 | 종류 id별 앱 편집기. |

관련: [`RendererFilters`](api-renderers-core.md#rendererfilters) · [`Renderer`](api-renderers-core.md#renderer) · [`RendererParts`](api-renderers-core.md#rendererparts) · [`RendererStyles`](api-table-props.md#rendererstyles) · [`RendererPivotStyles`](api-renderers-core.md#rendererpivotstyles) · [`FilterVariant`](api-kokotable.md#filtervariant) · [`FilterRender`](api-engine.md#filterrender)

### `RendererScreenOptions`

타입 · `packages/renderers/core/src/screen/options.tsx`

표 묶음을 그리는 화면끼리 공유하는 옵션. 키트별 설정을 섞지 않고 전달할 수 있다.

```ts
interface RendererScreenOptions<T extends RowData> extends Omit<RendererProviderProps, "children" | "pivotStyles" | "styles">
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `styles?` | `RendererStyles<T>` | 미기재 | 이 표의 자리별 모양 — `styles.row` 의 `original` 이 이 표의 행(`T`)이다. Provider 의 `styles` 위에 얹힌다 |
| `density?` | `Density` | 미기재 | 화면 밀도 — 본문 · 필터 구역 · 툴바 · 쪽 막대의 간격이 함께 따른다. 없으면 Provider 기본값 |
| `searchPlacement?` | `"searchBar" \| "toolbar"` | 미기재 | 위쪽 검색창 자리 — 검색 막대 왼쪽(기본) 또는 표 위 툴바. 끄기는 표 옵션 `features: { search: false }` |
| `groupedColumnMode?` | `GroupedColumnMode` | 미기재 | 묶은 열의 처음 배치 — 앞으로 당김(`"reorder"`) · 뺌(`"remove"`) · 그대로(`false`). 없으면 Provider 기본값 |
| `showEmptyGroupingBar?` | `boolean` | 미기재 | 묶기 기능을 켠 표에서 첫 기준을 고르기 전에도 그룹 표시줄을 보인다. 기본값은 false. |
| `layout?` | `"top" \| "side"` | 미기재 | 필터 위치. 기본값은 위쪽이다. |
| `title?` | `ReactNode` | 미기재 | 툴바 제목. |
| `toolbarLeft?` | `ReactNode` | 미기재 | 툴바 왼쪽에 넣을 내용. |
| `toolbarRight?` | `ReactNode` | 미기재 | 툴바 오른쪽에 넣을 내용. |
| `filterProps?` | `{ direction?: "column" \| "grid"; gridCols?: GridColCount \| Partial<GridColsConfig>; collapseDetail?: boolean }` | 미기재 | 필터의 방향과 한 줄의 칸 수. collapseDetail로 격자의 상세 입력 요약을 끌 수 있다. |
| `layoutProps?` | `Omit<UseCollapsibleFilterOptions, "isNarrow"> & UseFilterPanelWidthOptions & { spacing?: number; toolbarPlacement?: ToolbarLayoutInput["placement"]; toolbarGutter?: number; header?: ReactNode; fillHeight?: boolean; filterPosition?: "left" \| "right"; collapsedWidth?: number; }` | 미기재 | 접기·너비·툴바와 높이 배치. |
| `contentProps?` | `Partial<Omit<TableScreenContentWiring<T>, "renderDetailPanel" \| "density">> & { renderDetailPanel?: UseRowOptions<T>["renderDetailPanel"]; detailPanelBackground?: string; emptyMessage?: ReactNode; stickyHeader?: boolean; maxHeight?: number \| string; colgroup?: boolean; cellOverflow?: "visible" \| "hidden"; resizeHandleVisibility?: "hover" \| "always"; groupBoundary?: boolean \| string; dimWhileLoading?: boolean \| "request"; skeletonRows?: number; columnMenuItems?: ColumnMenuItemsFn<T>; rowMenuItems?: RowMenuItemsFn<T>; }` | 미기재 | 정의에서 파생한 본문 동작과 메뉴·표시를 개별 화면에서 바꾼다. |
| `paginationProps?` | `Omit<UsePaginationOptions<T>, "source"> & { showTotal?: boolean; showEdges?: boolean; pageSizeWidth?: number; }` | 미기재 | 쪽 이동 단추와 전체 건수 표시. |
| `selectionBarProps?` | `Omit<UseSelectionBarOptions<T>, "source"> & { actionsAlign?: "start" \| "end"; keepMounted?: boolean; }` | 미기재 | 선택 막대의 해제 동작과 작업 배치. |
| `components?` | `Partial<RendererParts> \| undefined` | 미기재 | 렌더러 위에 덮을 부품. |
| `renderer?` | `Renderer \| undefined` | 미기재 | 렌더러 — 부품 · 구역 모양 · 감싸개. 안쪽 Provider 의 렌더러가 이긴다. |
| `filterInputs?` | `Partial<Record<FilterVariant, FilterRender>> \| undefined` | 미기재 | 입력 방식별 앱 편집기. |
| `filterKinds?` | `Readonly<Record<string, { editor?: FilterRender; chip?(value: unknown, operator: string): ReactNode; }>> \| undefined` | 미기재 | 종류 id별 앱 편집기. |

관련: [`RendererProviderProps`](api-renderers-core.md#rendererproviderprops) · [`RendererStyles`](api-table-props.md#rendererstyles) · [`Density`](api-renderers-core.md#density) · [`GroupedColumnMode`](api-renderers-core.md#groupedcolumnmode) · [`GridColCount`](api-renderers-core.md#gridcolcount) · [`GridColsConfig`](api-renderers-core.md#gridcolsconfig) · [`TableScreenContentWiring`](api-renderers-core.md#tablescreencontentwiring) · [`UseRowOptions`](api-renderers-core.md#userowoptions) · [`ColumnMenuItemsFn`](api-renderers-core.md#columnmenuitemsfn) · [`RowMenuItemsFn`](api-renderers-core.md#rowmenuitemsfn) · [`UsePaginationOptions`](api-renderers-core.md#usepaginationoptions) · [`UseSelectionBarOptions`](api-renderers-core.md#useselectionbaroptions)

### `RendererScreenProvider`

컴포넌트 · `packages/renderers/core/src/screen/options.tsx`

바깥 Provider, 표, 개별 자리 순서로 같은 문맥에 설정을 쌓는다.

```ts
function RendererScreenProvider<T extends RowData>(props: {
  options: RendererScreenOptions<T>;
  children: ReactNode;
}): JSX.Element
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `{ options: RendererScreenOptions<T>; children: ReactNode; }` | 해당 없음 (필수) | 설명 미기재 |
| `props.options` | `RendererScreenOptions<T>` | 해당 없음 (필수) | 설명 미기재 |
| `props.children` | `ReactNode` | 해당 없음 (필수) | 설명 미기재 |

반환: `JSX.Element`

관련: [`RendererScreenOptions`](api-renderers-core.md#rendererscreenoptions)

### `RendererState`

타입 · `packages/renderers/core/src/renderer.tsx`

스타일과 부품에 전달하는 현재 자리의 상태. `T` 는 원본 행 — 표 하나의 `styles` 면 그 표의 행 타입, 앱 전체(Provider)면 `unknown`.

```ts
interface RendererState<T = unknown>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `columnId?` | `string` | 미기재 | 열 식별자. |
| `rowId?` | `string` | 미기재 | 행 식별자. |
| `original?` | `T` | 미기재 | 원본 행. |
| `value?` | `unknown` | 미기재 | 현재 값. |
| `selected?` | `boolean` | 미기재 | 행 선택 여부. |
| `pinned?` | `boolean` | 미기재 | 고정 여부. |
| `editing?` | `boolean` | 미기재 | 편집 여부. |
| `error?` | `boolean` | 미기재 | 입력 오류 여부. |
| `disabled?` | `boolean` | 미기재 | 조작 금지 여부. |
| `expanded?` | `boolean` | 미기재 | 펼침 여부. |
| `sorted?` | `boolean` | 미기재 | 정렬 여부. |
| `narrow?` | `boolean` | 미기재 | 좁은 화면(모바일 폭)에서 그리는 중인지. |

### `RendererStyles`

`kokotable/table`에서 내보내는 것과 같은 선언입니다. 설명은 [`RendererStyles`](api-table-props.md#rendererstyles) 절에 있습니다.

### `RendererTextInputProps`

타입 · `packages/renderers/core/src/renderer.tsx` · 안내: [Mantine 화면 › 텍스트 필터 입력기 교체하기](guides/mantine.md#텍스트-필터-입력기-교체하기)

입력 요소에 ref와 이벤트를 잇고 새 문자열을 onValueChange로 전달한다.

```ts
type RendererTextInputProps = ComponentPropsWithRef<"input"> & {
  columnId: string;
  value: string;
  onValueChange: (value: string) => void;
};
```

### `ResizeHandleBinding`

타입 · `packages/renderers/core/src/columns/resize.ts`

`useResizeWidth` 의 결과 — 끌기 상태와 손잡이에 붙일 포인터·키 처리기, 지금 폭·범위를 담는다. `ResizeHandle` 에 그대로 펼쳐 넘긴다.

```ts
interface ResizeHandleBinding
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `isDragging` | `boolean` | 해당 없음 (필수) | 폭 조절 손잡이를 끌고 있는지 여부. |
| `onPointerDown?` | `(event: ReactPointerEvent<HTMLElement>) => void` | 미기재 | 마우스·터치·펜을 한 길로 받는 끌기 시작 |
| `onMouseDown` | `(event: ReactMouseEvent<HTMLElement>) => void` | 해당 없음 (필수) | 마우스로 폭 조절을 시작하는 핸들러. `onPointerDown` 이 있으면 `ResizeHandle` 은 이것을 붙이지 않는다(한 번 누름에 두 번 시작하지 않게). |
| `onKeyDown?` | `(event: ReactKeyboardEvent<HTMLElement>) => void` | 미기재 | 왼쪽·오른쪽 화살표로 폭을 조금씩 바꾼다 |
| `width?` | `number` | 미기재 | 지금 폭과 범위 — 손잡이의 `aria-valuenow`·`aria-valuemin`·`aria-valuemax` |
| `min?` | `number` | 미기재 | 손잡이 접근성 정보에 표시할 최소 폭(px). |
| `max?` | `number` | 미기재 | 손잡이 접근성 정보에 표시할 최대 폭(px). |

### `RowDetailPanelState`

타입 · `packages/renderers/core/src/body/useRow.ts`

상세 패널(펼친 행 아래 전체 폭 줄)의 상태.

```ts
interface RowDetailPanelState
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `open` | `boolean` | 해당 없음 (필수) | 지금 패널을 그리는가 — `renderDetailPanel` 이 있고 펼칠 수 있는 행이 펼쳐졌을 때. |
| `className` | `string` | 해당 없음 (필수) | 패널 칸의 class — `koko-detail-panel`. |
| `rowClassName` | `string` | 해당 없음 (필수) | 패널 줄의 class — `koko-detail-row` (바깥 CSS·시험이 이것과 `data-row-id` 로 줄을 찾는다). |
| `render` | `() => ReactNode` | 해당 없음 (필수) | 패널 내용 — `renderDetailPanel(row, table)`. 열리지 않으면 부르지 말 것. |

### `RowMenuContext`

타입 · `packages/renderers/core/src/columns/menuItems.ts`

`rowMenuItems` prop 이 받는 것 — 레지스트리 ctx 에 기본 항목을 더한 것

```ts
interface RowMenuContext<T extends RowData = any> extends RowMenuCtx<T>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `defaultItems` | `Array<RowMenuItem<T>>` | 해당 없음 (필수) | 레지스트리를 해석한 기본 항목 (말단: 행 복사 / 그룹: 펼치기·접기·N단계까지 펼치기) |
| `kind` | `"row"` | 해당 없음 (필수) | 판별자 — 컬럼 메뉴 항목을 행 레지스트리에 넣으면 컴파일 오류가 나게 |
| `row?` | `Row<T> \| undefined` | 미기재 | 말단 행. 그룹 행이면 없다 |
| `table` | `Table<T>` | 해당 없음 (필수) | 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스. |
| `group?` | `GroupRowCtx<T> \| undefined` | 미기재 | 그룹 행일 때 |
| `copy` | `(text: string) => void` | 해당 없음 (필수) | 문자열을 클립보드로 복사한다. |
| `labels` | `KokoTableLabels` | 해당 없음 (필수) | 표시 문구를 재정의하는 라벨 묶음. |

관련: [`RowMenuCtx`](api-renderers-core.md#rowmenuctx) · [`RowMenuItem`](api-renderers-core.md#rowmenuitem)

### `RowMenuCtx`

타입 · `packages/renderers/core/src/menus/rowMenu.ts`

행 메뉴 항목이 받는 컨텍스트.
설계와 다른 점: `row` 는 선택 — 그룹 행에는 TanStack `Row` 가 없다(`group` 만 있다). `labels` 를 더했다.

```ts
interface RowMenuCtx<T extends RowData = any>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `kind` | `"row"` | 해당 없음 (필수) | 판별자 — 컬럼 메뉴 항목을 행 레지스트리에 넣으면 컴파일 오류가 나게 |
| `row?` | `Row<T>` | 미기재 | 말단 행. 그룹 행이면 없다 |
| `table` | `Table<T>` | 해당 없음 (필수) | 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스. |
| `group?` | `GroupRowCtx<T>` | 미기재 | 그룹 행일 때 |
| `copy` | `(text: string) => void` | 해당 없음 (필수) | 문자열을 클립보드로 복사한다. |
| `labels` | `KokoTableLabels` | 해당 없음 (필수) | 표시 문구를 재정의하는 라벨 묶음. |

### `RowMenuItem`

타입 · `packages/renderers/core/src/columns/menuItems.ts`

해석된 행 메뉴 항목 하나 — `RowMenuContext` 를 받는 `MenuItemSpec` 이다. `rowMenuItems` prop 이 이 배열을 손본다.

```ts
type RowMenuItem<T extends RowData = any> = MenuItemSpec<RowMenuContext<T>>;
```

관련: [`MenuItemSpec`](api-renderers-core.md#menuitemspec) · [`RowMenuContext`](api-renderers-core.md#rowmenucontext)

### `RowMenuItemDef`

`kokotable/table`에서 내보내는 것과 같은 선언입니다. 설명은 [`RowMenuItemDef`](api-table-props.md#rowmenuitemdef) 절에 있습니다.

### `RowMenuItemsFn`

타입 · `packages/renderers/core/src/columns/menuItems.ts`

`rowMenuItems` prop 의 꼴 — 기본 항목(`ctx.defaultItems`)을 받아 추가·제거·재배열한 배열을 돌려준다.

```ts
type RowMenuItemsFn<T extends RowData = any> = (ctx: RowMenuContext<T>) => Array<RowMenuItem<T>>;
```

관련: [`RowMenuContext`](api-renderers-core.md#rowmenucontext) · [`RowMenuItem`](api-renderers-core.md#rowmenuitem)

### `RowMenuPatch`

타입 · `packages/renderers/core/src/menus/rowMenu.ts`

기본 행 메뉴를 고치는 패치 — add · remove · replace · order 로 Provider `menus.row` 에 준다.

```ts
type RowMenuPatch<T extends RowData = any> = MenuPatch<RowMenuCtx<T>>;
```

관련: [`MenuPatch`](api-renderers-core.md#menupatch) · [`RowMenuCtx`](api-renderers-core.md#rowmenuctx)

### `SearchStore`

타입 · `packages/renderers/core/src/searchStore.ts`

검색 상태 스토어 — 표 트리 밖 컴포넌트가 검색 상태를 구독하고(`useSearchStore`) 조작 메서드로 표의 검색을 바꾼다.
`createSearchStore` 로 만들고 표 화면의 브리지(`useSearchStoreBridge`)가 상태를 싣는다.

```ts
interface SearchStore extends SearchStoreActions
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `subscribe` | `(listener: () => void) => () => void` | 해당 없음 (필수) | 상태 변경을 구독하고 구독 해제 함수를 반환한다. |
| `getSnapshot` | `() => SearchStoreSnapshot` | 해당 없음 (필수) | 외부 스토어의 현재 검색 상태 스냅샷을 반환한다. |
| `getState` | `() => SearchStoreSnapshot` | 해당 없음 (필수) | `getSnapshot` 의 별칭 |
| `patchParams` | `(partial: Partial<SearchState>) => void` | 해당 없음 (필수) | 적용된 조건을 부분 병합한다. 연산자 맵은 키별로 병합한다. |
| `patchImmediate` | `(partial: SearchStatePatch \| ((state: SearchState) => SearchStatePatch)) => void` | 해당 없음 (필수) | `TableSearch.patchImmediate` — 준 칸만 바로 적용하고 미적용 입력은 둔다 |
| `patchDraft` | `(partial: Partial<SearchState>) => void` | 해당 없음 (필수) | 검색 초안을 부분 병합한다. |
| `setParams` | `(params: SearchState) => void` | 해당 없음 (필수) | 적용된 검색 조건 전체를 교체한다. |
| `setDraft` | `(draft: SearchState) => void` | 해당 없음 (필수) | 검색 초안 전체를 교체한다. |
| `apply` | `() => void` | 해당 없음 (필수) | 초안을 적용된 조건으로 반영한다. |
| `reset` | `() => void` | 해당 없음 (필수) | 검색 조건을 초기 상태로 되돌린다. |

관련: [`SearchState`](api-engine.md#searchstate) · [`SearchStatePatch`](api-engine.md#searchstatepatch)

### `TableMemory`

타입 · `packages/renderers/core/src/tableMemory.ts`

기억하는 항목 — 전부 사용자가 화면에서 직접 바꾸는 것들이다

```ts
interface TableMemory
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `columnSizing?` | `ColumnSizingState` | 미기재 | 열 ID별 폭(px). |
| `columnOrder?` | `ColumnOrderState` | 미기재 | 표시할 열 ID의 순서. |
| `columnVisibility?` | `VisibilityState` | 미기재 | 열 ID별 표시 여부. |
| `columnPinning?` | `ColumnPinningState` | 미기재 | 왼쪽·오른쪽에 고정할 열 ID 목록. |
| `pageSize?` | `number` | 미기재 | 쪽당 행 수. PAGE_SIZE_ALL이면 전체 행을 표시한다. |
| `groupedColumnMode?` | `GroupedColumnMode` | 미기재 | 그룹 기준 열의 재배치·숨김 방식. |
| `aggregation?` | `AggregationSpec` | 미기재 | 그룹 행 집계 명세 — 그룹핑 설정(톱니)에서 바꾼 값 |

관련: [`GroupedColumnMode`](api-renderers-core.md#groupedcolumnmode) · [`AggregationSpec`](api-engine.md#aggregationspec)

### `TableMemoryStorage`

타입 · `packages/renderers/core/src/tableMemory.ts`

저장소 — `localStorage`·`sessionStorage` 와 같은 모양. `getItem` 은 Promise 를 돌려줘도 된다(비동기 저장소)

```ts
interface TableMemoryStorage
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `getItem` | `(name: string) => string \| null \| Promise<string \| null>` | 해당 없음 (필수) | 이름에 해당하는 저장 문자열을 읽는다. |
| `setItem` | `(name: string, value: string) => unknown` | 해당 없음 (필수) | 이름에 해당하는 문자열을 저장한다. |
| `removeItem` | `(name: string) => unknown` | 해당 없음 (필수) | 이름에 해당하는 저장 값을 지운다. |

### `TableMemoryStore`

타입 · `packages/renderers/core/src/tableMemory.ts`

기억 스토어 — zustand `StoreApi` 와 같은 모양(`getState · getInitialState · setState · subscribe`)이다.
그래서 zustand 를 쓰는 앱은 `useStore(tableMemoryStore, selector)` 를 그대로 쓸 수 있다.

```ts
interface TableMemoryStore
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `getState` | `() => TableMemoryState` | 해당 없음 (필수) | 현재 기억 상태와 변경 API를 반환한다. |
| `getInitialState` | `() => TableMemoryState` | 해당 없음 (필수) | 스토어의 초기 상태를 반환한다. |
| `setState` | `(partial: Partial<TableMemoryState> \| ((state: TableMemoryState) => Partial<TableMemoryState>), replace?: boolean) => void` | 해당 없음 (필수) | 현재 상태를 부분 병합하거나 replace=true로 교체한다. |
| `subscribe` | `(listener: (state: TableMemoryState, previous: TableMemoryState) => void) => () => void` | 해당 없음 (필수) | 상태 변경을 구독하고 구독 해제 함수를 반환한다. |

### `TableScreenContentWiring`

타입 · `packages/renderers/core/src/screen/tableScreen.ts`

표 본문에 잇는 것 — 번들 · 정의에서 파생한 본문 props (렌더러의 `TableContent` 가 받는 이름 그대로).

```ts
interface TableScreenContentWiring<T extends RowData>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `content` | `ContentSource<T>` | 해당 없음 (필수) | 행 · 상태 출처. |
| `sort` | `SortSource` | 해당 없음 (필수) | 정렬 출처. |
| `groupItems?` | `Array<FlatItem<T>>` | 미기재 | 그룹이 걸렸을 때의 펼친 목록. |
| `onToggleGroup?` | `(node: GroupTreeNode<T>) => void` | 미기재 | 그룹 줄 펼치기 · 접기. |
| `isGroupExpanded?` | `(node: GroupTreeNode<T>) => boolean` | 미기재 | 그룹 줄이 펼쳐졌나. |
| `onExpandGroupToDepth?` | `(depth: number, node: GroupTreeNode<T>) => void` | 미기재 | 그룹 줄 메뉴 "N단계까지 펼치기" — 그 노드 아래만. |
| `onLoadMore?` | `(path: GroupPath) => void` | 미기재 | 그룹 더 불러오기. |
| `onRetryGroup?` | `(path: GroupPath) => void` | 미기재 | 그룹 다시 불러오기. |
| `renderDetailPanel?` | `(row: Row<T>) => ReactNode` | 미기재 | 상세 패널 그리기 (정의의 `row.detail`). |
| `selectOnRowClick?` | `boolean` | 미기재 | 행 클릭으로 선택. |
| `onResetFilters` | `() => void` | 해당 없음 (필수) | 빈 상태의 "조건 초기화". |
| `groupedColumnMode` | `GroupedColumnMode` | 해당 없음 (필수) | 그룹 열 배치. |
| `groupExpand?` | `ExpandState` | 미기재 | 그룹 펼침 상태 (그룹이 걸렸을 때). |
| `aggregation?` | `AggregationSpec` | 미기재 | 집계 (그룹이 걸렸을 때). |
| `onAggregationChange?` | `(next: AggregationSpec) => void` | 미기재 | 집계 바꾸기 — 단추 없는 조작이라 바로 적용한다. |
| `onGroupingChange?` | `(grouping: string[]) => void` | 미기재 | 열 머리 메뉴 "그룹 기준에 추가/제거" — 그룹핑 기능이 있으면 늘 있다. |
| `density?` | `Density` | 미기재 | 정의의 밀도. |
| `cellAlign?` | `CellAlign` | 미기재 | 정의의 칸 정렬. |
| `enableColumnMenu?` | `boolean` | 미기재 | 열 머리 메뉴. |
| `enableColumnDrag?` | `boolean` | 미기재 | 열 끌어 옮기기. |
| `columnResizeSpill?` | `ColumnResizeSpill` | 미기재 | 열 폭 넘침. |
| `columnResizeMode?` | `"onChange" \| "onEnd" \| "guide"` | 미기재 | 열 폭 바꾸는 방식. |
| `more?` | `TableMore` | 미기재 | 무한 스크롤 — 본문 끝이 보이면 `load()` 를 부른다. |
| `editing?` | `EditingOptions<T>` | 미기재 | 편집 설정 — 표 옵션 `edit`, 없으면 편집 열이 있을 때 칸 편집. 편집이 없는 표면 없다. |

관련: [`ContentSource`](api-engine.md#contentsource) · [`SortSource`](api-engine.md#sortsource) · [`FlatItem`](api-engine.md#flatitem) · [`GroupTreeNode`](api-engine.md#grouptreenode) · [`GroupPath`](api-engine.md#grouppath) · [`GroupedColumnMode`](api-renderers-core.md#groupedcolumnmode) · [`ExpandState`](api-engine.md#expandstate) · [`AggregationSpec`](api-engine.md#aggregationspec) · [`Density`](api-renderers-core.md#density) · [`CellAlign`](api-engine.md#cellalign) · [`TableMore`](api-kokotable.md#tablemore) · [`EditingOptions`](api-renderers-core.md#editingoptions)

### `TreeCheckState`

타입 · `packages/renderers/core/src/filters/tree.ts`

마디의 선택 상태 — 골랐다 · 일부 자손만 골랐다 · 안 골랐다.

```ts
type TreeCheckState = "checked" | "partial" | "none";
```

### `UseContextMenuReturn`

타입 · `packages/renderers/core/src/columns/useContextMenu.ts`

`useContextMenu` 의 결과 — 열림 · 위치 · 그릴 줄 · 자리 class.

```ts
interface UseContextMenuReturn
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `open` | `boolean` | 해당 없음 (필수) | 열려 있는가. |
| `position` | `MenuPosition \| null` | 해당 없음 (필수) | 메뉴를 띄울 화면 좌표 — 닫혀 있으면 null. |
| `entries` | `MenuEntry[]` | 해당 없음 (필수) | 그릴 줄 — 구분선 또는 항목(누르면 동작 뒤 닫힘). |
| `close` | `() => void` | 해당 없음 (필수) | 닫기. |
| `className` | `string` | 해당 없음 (필수) | 자리 class `koko-context-menu`. |

관련: [`MenuPosition`](api-renderers-core.md#menuposition) · [`MenuEntry`](api-renderers-core.md#menuentry)

### `UseEditFormOptions`

타입 · `packages/renderers/core/src/body/useEditForm.ts`

`useEditForm` 의 입력.

```ts
interface UseEditFormOptions<T extends RowData>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `table` | `Table<T>` | 해당 없음 (필수) | 열을 읽을 표. |
| `row?` | `Row<T> \| null` | 미기재 | 고칠 행 — 없으면 새 행(빈 값). |
| `onSubmit` | `(changes: ReadonlyArray<readonly [columnId: string, value: unknown]>) => void \| Promise<unknown>` | 해당 없음 (필수) | 저장 — 고칠 때는 바뀐 칸만, 새 행이면 입력한 칸만 `[열 id, 값]` 으로 받는다. Promise 면 기다리는 동안 `saving`, 거부되면 창을 닫지 않고 `error`. |
| `onClose` | `() => void` | 해당 없음 (필수) | 저장이 끝나면 부른다(창 닫기). |
| `optionLabels?` | `Partial<OptionLabels>` | 미기재 | 선택지 문구(Provider `labels.ui`). |

관련: [`OptionLabels`](api-engine.md#optionlabels)

### `UseEditFormReturn`

타입 · `packages/renderers/core/src/body/useEditForm.ts`

`useEditForm` 이 돌려주는 것.

```ts
interface UseEditFormReturn<T extends RowData>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `fields` | `ReadonlyArray<EditFormField<T>>` | 해당 없음 (필수) | 편집 칸 — 열 순서대로, 편집(`edit`)이 켜진 열만. |
| `creating` | `boolean` | 해당 없음 (필수) | 새 행 창인가. |
| `dirty` | `boolean` | 해당 없음 (필수) | 바꾼 칸이 있나(새 행이면 입력한 칸이 있나). |
| `saving` | `boolean` | 해당 없음 (필수) | 저장을 기다리는 중. |
| `error` | `string \| undefined` | 해당 없음 (필수) | 거부된 저장의 문구. |
| `submit` | `() => void` | 해당 없음 (필수) | 저장 — 바뀐 것이 없으면 그냥 닫는다. |

관련: [`EditFormField`](api-renderers-core.md#editformfield)

### `UseEditInputOptions`

타입 · `packages/renderers/core/src/body/useEditInput.ts`

`useEditInput` 의 입력 — 편집기(`EditCell`)가 받는 것과 같다.

```ts
interface UseEditInputOptions<T>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `spec` | `EditSpec<T>` | 해당 없음 (필수) | 이 칸의 편집 명세(종류 · 선택지). |
| `value` | `unknown` | 해당 없음 (필수) | 편집할 값. |
| `row` | `T` | 해당 없음 (필수) | 원본 행 — 함수 꼴 선택지를 좁힐 때 쓴다. |
| `onCommit` | `(value: unknown) => void` | 해당 없음 (필수) | 값 확정. |
| `onCancel?` | `() => void` | 미기재 | 편집 취소(Escape). |
| `persistent?` | `boolean` | 미기재 | 늘 떠 있는 입력 — 값이 그대로면 취소하지 않는다. |
| `cancelOnClickAway?` | `boolean` | 미기재 | 칸 편집(`CellEditorProps.cancelOnClickAway`) — 바뀌지 않은 채 확정(포커스 이탈·Enter)하면 취소해 칸을 닫는다. 줄 편집은 끈다 — 칸 사이로 초점이 옮겨 갈 때 줄이 닫히면 안 된다. |
| `draft?` | `EditDraftSlot` | 미기재 | 치던 글을 둘 자리(`CellEditorProps.draft`) — 없으면 입력이 사라질 때 치던 글도 사라진다. |

관련: [`EditSpec`](api-engine.md#editspec)

### `UseExportOptions`

타입 · `packages/renderers/core/src/screen/export.ts`

`useExport` 의 입력.

```ts
interface UseExportOptions<T extends RowData>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `table` | `Table<T> \| DataTable<T>` | 해당 없음 (필수) | 내보낼 표 — TanStack 인스턴스 또는 `useDataTable` 결과. |
| `adapter?` | `ExportAdapter<T>` | 미기재 | XLSX · PDF · 인쇄 어댑터 — 변환은 앱 몫이다. 렌더마다 새로 만들지 않게 메모해 둔다. |
| `fileName?` | `string` | `"export"` | 내려받을 파일 이름(확장자 제외). |
| `csvOptions?` | `CsvOptions` | 미기재 | CSV 옵션 — 구분자 · BOM 등. 포맷터는 Provider 것이 기본이다. |
| `fetchAll?` | `() => Promise<T[]>` | 미기재 | 조건에 맞는 전체 행을 받는 함수 — 표의 `fetchAll`. 있어야 `exportAll` 이 동작한다. |

관련: [`DataTable`](api-engine.md#datatable) · [`ExportAdapter`](api-engine.md#exportadapter) · [`CsvOptions`](api-engine.md#csvoptions)

### `UseFilterAreaOptions`

타입 · `packages/renderers/core/src/filters/area.ts`

`useFilterArea` 가 받는 것.

```ts
interface UseFilterAreaOptions<T extends RowData>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `table?` | `KokoTableInstance<T>` | 미기재 | `useKokoTable` 이 준 표. |
| `direction?` | `"column" \| "grid"` | 미기재 | `column` = 세로 일렬(사이드 패널 · 모달), `grid` = 반응형 다열(상단 필터). 기본 `column`. |
| `gridCols?` | `Partial<GridColsConfig> \| GridColCount` | 미기재 | grid 배치에서 필터 구역 너비별 필터 열 수. 숫자 하나면 모든 너비에서 같다. |
| `density?` | `Density` | 미기재 | 필터 칸 사이 간격을 정하는 밀도 — 없으면 Provider `defaults.density`. |

관련: [`KokoTableInstance`](api-kokotable.md#kokotableinstance) · [`GridColsConfig`](api-renderers-core.md#gridcolsconfig) · [`GridColCount`](api-renderers-core.md#gridcolcount) · [`Density`](api-renderers-core.md#density)

### `UseFilterInputReturn`

타입 · `packages/renderers/core/src/filters/filterInput.ts`

`useFilterInput` 의 결과 — 필드 하나를 그리는 데 드는 공통 값과 동작.

```ts
interface UseFilterInputReturn<V = unknown>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `id` | `string` | 해당 없음 (필수) | 컬럼 id. |
| `header` | `ReactNode` | 해당 없음 (필수) | 필터 이름표(컬럼 머리글). |
| `name` | `string` | 해당 없음 (필수) | 접근성 이름 — 머리글이 글자면 그것, 아니면 컬럼 id. |
| `inputKind` | `FilterInputKind \| undefined` | 해당 없음 (필수) | 그릴 내장 입력 종류 — 앱이 준 입력(`render`·`kindEditor`)이 있으면 그것을 먼저 쓴다. `custom` variant 면 undefined. |
| `variant` | `FilterVariant` | 해당 없음 (필수) | 입력 variant. |
| `kindId` | `string \| undefined` | 해당 없음 (필수) | 필터 kind id (variant 경로면 undefined). |
| `render` | `FilterRender<V> \| undefined` | 해당 없음 (필수) | 컬럼 `filter.render` — 있으면 렌더러가 무엇보다 먼저 쓴다. |
| `kindEditor` | `FilterRender<V> \| undefined` | 해당 없음 (필수) | 필터 종류에 적은 입력(`editor`) — 있으면 내장 입력보다 먼저 쓴다. |
| `operator` | `FilterOperator` | 해당 없음 (필수) | 지금 연산자. |
| `operators` | `readonly FilterOperator[]` | 해당 없음 (필수) | 고를 수 있는 연산자. |
| `setOperator` | `(operator: FilterOperator) => void` | 해당 없음 (필수) | 연산자를 바꾼다. |
| `value` | `V \| undefined` | 해당 없음 (필수) | 지금 값(없으면 undefined). |
| `setValue` | `(value: V \| undefined) => void` | 해당 없음 (필수) | 값을 바꾼다 — undefined 면 조건을 지운다. 조회 시점은 검색 상태가 정한다. |
| `apply` | `() => void` | 해당 없음 (필수) | 바로 조회에 반영한다(필드가 `apply` 를 줄 때만 뜻이 있다). |
| `clear` | `() => void` | 해당 없음 (필수) | 조건을 지우고 바로 반영한다. |
| `isActive` | `boolean` | 해당 없음 (필수) | 값이 걸려 있는가. |
| `valueless` | `boolean` | 해당 없음 (필수) | 값을 쓰지 않는 연산자(비어 있음 등)인가 — 그때는 값 칸을 그리지 않는다. |
| `disabled` | `boolean` | 해당 없음 (필수) | 입력을 막았는가. |
| `className` | `string` | 해당 없음 (필수) | 입력 자리 class (`koko-filter-input`). |

관련: [`FilterInputKind`](api-renderers-core.md#filterinputkind) · [`FilterVariant`](api-kokotable.md#filtervariant) · [`FilterRender`](api-engine.md#filterrender) · [`FilterOperator`](api-kokotable.md#filteroperator)

### `UseGlobalSearchOptions`

타입 · `packages/renderers/core/src/filters/globalSearch.ts`

`useGlobalSearch` 가 받는 것.

```ts
interface UseGlobalSearchOptions<T extends RowData>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `table?` | `KokoTableInstance<T>` | 미기재 | `useKokoTable` 이 준 표 — 그 표의 위쪽 검색창 값을 읽고 쓴다. |
| `applyOnEnter?` | `boolean` | 미기재 | Enter 로 바로 조회한다. 끄면 Enter · blur 는 draft 만 바꾸고 검색 단추가 적용한다. 기본 true. |
| `applyOnChange?` | `boolean` | 미기재 | 타이핑만으로 조회한다 — 마지막 입력 뒤 `debounceMs` 가 지나면 적용. 기본은 검색 상태가 `auto` 모드인지. |
| `debounceMs?` | `number` | 미기재 | `applyOnChange` 의 지연(ms) — 없으면 Provider `defaults.debounceMs`. |
| `label?` | `string` | 미기재 | 입력 이름표 — 없으면 `labels.ui.globalFilterLabel`. |
| `placeholder?` | `string` | 미기재 | 자리표시 — 없으면 `labels.ui.globalFilterPlaceholder`. |

관련: [`KokoTableInstance`](api-kokotable.md#kokotableinstance)

### `UseLinearFilterReturn`

타입 · `packages/renderers/core/src/filters/linear.ts`

`useLinearFilter` 의 결과 — 요약 한 줄 + 팝오버 편집기(항목 목록)의 상태와 동작.

```ts
interface UseLinearFilterReturn
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `editor` | `LinearEditorMeta` | 해당 없음 (필수) | 대상 고르기 설정(검색 함수 · 고정 목록 · 수량 칸 여부 · 이름표). |
| `enableQuantity` | `boolean` | 해당 없음 (필수) | 수량 칸을 그릴 것인가. |
| `ignoresQuantity` | `boolean` | 해당 없음 (필수) | 수량을 무시하는 연산자(`linearExists`)인가 — 수량 칸을 막는다. |
| `showQuantity` | `boolean` | 해당 없음 (필수) | 요약에 수량을 붙일 것인가. |
| `targetLabel` | `string` | 해당 없음 (필수) | 대상 칸의 이름표. |
| `value` | `LinearFilterValue` | 해당 없음 (필수) | 화면에 그릴 값 — 편집 중이면 편집 상태(대상 없는 줄 포함), 아니면 커밋된 값. |
| `terms` | `LinearFilterTerm[]` | 해당 없음 (필수) | 실제로 걸린(완성된) 항목. |
| `summary` | `string` | 해당 없음 (필수) | 요약 한 줄 — 첫 항목 + "외 N개". |
| `placeholder` | `string` | 해당 없음 (필수) | 요약 칸 자리표시. |
| `editLabel` | `string` | 해당 없음 (필수) | 요약 칸 · 편집 단추의 접근성 이름. |
| `clearLabel` | `string` | 해당 없음 (필수) | 지우기 단추의 접근성 이름. |
| `matchLabel` | `string` | 해당 없음 (필수) | "모두 만족" 스위치 문구 — 지금 상태에 따라 모두 · 하나라도. |
| `matchAllAriaLabel` | `string` | 해당 없음 (필수) | "모두 만족" 스위치의 접근성 이름. |
| `ignoresQuantityHint` | `string \| undefined` | 해당 없음 (필수) | 수량 무시 안내 — 수량 칸이 있고 무시하는 연산자이고 항목이 있을 때만. |
| `quantityOps` | `ReadonlyArray<{ value: LinearQuantityOp; label: string }>` | 해당 없음 (필수) | 수량 비교 선택지. |
| `texts` | `{ quantity: string; quantityOp: string; removeTerm: string; addTerm: string; done: string }` | 해당 없음 (필수) | 편집기 안 문구 — 수량 칸 · 비교 칸 · 줄 빼기 · 줄 더하기 · 완료. |
| `anchor` | `HTMLElement \| null` | 해당 없음 (필수) | 편집기 팝오버의 기준 요소 — 닫혀 있으면 null. |
| `isOpen` | `boolean` | 해당 없음 (필수) | 편집기가 열려 있는가. |
| `openEditor` | `(anchor: HTMLElement \| null) => void` | 해당 없음 (필수) | 편집기를 연다. |
| `closeEditor` | `() => void` | 해당 없음 (필수) | 편집기를 닫는다 — 편집 상태를 버린다. |
| `clear` | `() => void` | 해당 없음 (필수) | 항목을 모두 지우고 바로 조회한다. |
| `commit` | `(next: LinearFilterValue) => void` | 해당 없음 (필수) | 편집 상태를 바꾸고 완성된 줄만 값으로 넘긴다. |
| `patchTerm` | `(index: number, patch: Partial<LinearFilterTerm>) => void` | 해당 없음 (필수) | 항목 하나를 고친다. |
| `pickTarget` | `(index: number, target: LinearTargetOption) => void` | 해당 없음 (필수) | 대상을 고른다. |
| `removeTerm` | `(index: number) => void` | 해당 없음 (필수) | 항목을 뺀다. |
| `addTerm` | `() => void` | 해당 없음 (필수) | 대상 없는 새 항목을 더한다(값에는 대상을 고른 뒤에 실린다). |
| `setMatchAll` | `(matchAll: boolean) => void` | 해당 없음 (필수) | 모두 만족(AND) · 하나라도(OR)를 바꾼다. |
| `className` | `string` | 해당 없음 (필수) | 입력 자리 class (`koko-filter-input`). |
| `popoverClassName` | `string` | 해당 없음 (필수) | 편집기 팝오버 자리 class (`koko-filter-popover`). |

관련: [`LinearEditorMeta`](api-engine.md#lineareditormeta) · [`LinearFilterValue`](api-engine.md#linearfiltervalue) · [`LinearFilterTerm`](api-engine.md#linearfilterterm) · [`LinearQuantityOp`](api-engine.md#linearquantityop) · [`LinearTargetOption`](api-engine.md#lineartargetoption)

### `UseMultiSelectFilterReturn`

타입 · `packages/renderers/core/src/filters/select.ts`

`useMultiSelectFilter` 의 결과 — 다중 선택의 선택지 · 고른 값 · 넣고 빼기.

```ts
interface UseMultiSelectFilterReturn
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `options` | `SelectOption[]` | 해당 없음 (필수) | 고를 수 있는 선택지 — "전체" 는 빼고 "(비어 있음)" 은 더한 것. |
| `selected` | `string[]` | 해당 없음 (필수) | 고른 값. |
| `selectedOptions` | `SelectOption[]` | 해당 없음 (필수) | 고른 값 가운데 선택지에 있는 것 — 칩으로 그린다. |
| `placeholder` | `string` | 해당 없음 (필수) | 자리표시 — 고른 것이 있으면 빈 글자. |
| `loading` | `boolean` | 해당 없음 (필수) | 선택지를 불러오는 중인가. |
| `loadingText` | `string \| undefined` | 해당 없음 (필수) | 불러오는 중 문구 — 아니면 undefined. |
| `isSelected` | `(value: string) => boolean` | 해당 없음 (필수) | 이 값을 골랐는가. |
| `setValues` | `(values: readonly string[]) => void` | 해당 없음 (필수) | 고른 값을 통째로 바꾸고 바로 조회한다 — 비면 조건을 지운다. |
| `toggle` | `(value: string) => void` | 해당 없음 (필수) | 값 하나를 넣거나 뺀다. |
| `selectAll` | `() => void` | 해당 없음 (필수) | 선택지를 모두 고른다. |
| `allSelected` | `boolean` | 해당 없음 (필수) | 모두 고른 상태인가. |
| `clear` | `() => void` | 해당 없음 (필수) | 조건을 지우고 바로 조회한다. |
| `className` | `string` | 해당 없음 (필수) | 입력 자리 class (`koko-filter-input`). |

관련: [`SelectOption`](api-engine.md#selectoption)

### `UsePaginationOptions`

타입 · `packages/renderers/core/src/screen/pagination.ts`

`usePagination` 의 입력 — `Pagination` 의 props 중 그리는 모양과 무관한 것.

```ts
interface UsePaginationOptions<T extends RowData>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `table?` | `KokoTableInstance<T>` | 미기재 | `useKokoTable` 이 준 표 — 쪽 상태와, 묶였으면 그룹 단위 세기를 그 표에서 읽는다. |
| `pageSizeOptions?` | `number[]` | 미기재 | 쪽 크기 후보. 없으면 Provider `defaults.pageSizeOptions`. |
| `total?` | `"range" \| "count"` | 미기재 | 왼쪽 문구 모양 — 범위+건수(`"range"`) · 건수만(`"count"`). 없으면 Provider `defaults.paginationTotal`. |
| `pageTooltip?` | `boolean` | 미기재 | 번호 칸에 행 범위 툴팁. 없으면 Provider `defaults.paginationPageTooltip`. |
| `jumpTo?` | `boolean` | 미기재 | "페이지로 이동" 입력을 둔다. 없으면 Provider `defaults.paginationJumpTo`. |
| `unit?` | `"rows" \| "groups"` | 미기재 | 세는 것 — 행(`"rows"`) 또는 맨 위 그룹(`"groups"`). 없으면 묶은 표는 `"groups"`, 아니면 `"rows"`. |
| `siblingCount?` | `number` | 미기재 | 지금 쪽 양옆에 둘 번호 수. 없으면 1, 좁은 화면에서는 0. |
| `boundaryCount?` | `number` | `1` | 처음 · 끝에 늘 둘 번호 수. |

관련: [`KokoTableInstance`](api-kokotable.md#kokotableinstance)

### `UsePivotChartModelOptions`

타입 · `packages/renderers/core/src/grouping/pivotChart.ts`

`usePivotChartModel` 의 옵션

```ts
interface UsePivotChartModelOptions
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `plan` | `PivotChartPlan \| undefined` | 해당 없음 (필수) | `pivot.chart(valueKey)` 의 결과 |
| `result?` | `PivotResult` | 미기재 | 값의 표시 형식을 읽을 피벗 결과 |
| `valueKey?` | `string` | 미기재 | 그릴 값의 키. 없으면 결과의 첫 값. |
| `formatValue?` | `(value: number) => string` | 미기재 | 값 글 — 없으면 앱 로캘의 천 단위(100 미만은 소수 둘째 자리까지). |
| `seriesColor?` | `PivotSeriesColor` | 미기재 | 계열마다 색을 정한다. 없으면 `--koko-chart-1`…`8`. |

관련: [`PivotChartPlan`](api-kokotable.md#pivotchartplan) · [`PivotResult`](api-kokotable.md#pivotresult) · [`PivotSeriesColor`](api-table-props.md#pivotseriescolor)

### `UsePivotConfigOptions`

타입 · `packages/renderers/core/src/grouping/usePivotConfig.ts`

`usePivotConfig` 의 옵션

```ts
interface UsePivotConfigOptions<T extends RowData = unknown>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `spec` | `PivotSpec` | 해당 없음 (필수) | 지금 명세 — 훅은 상태를 들지 않는다(바꾼 명세는 `onChange` 로) |
| `onChange` | `(spec: PivotSpec) => void` | 해당 없음 (필수) | 바꾼 명세를 받는다. |
| `table?` | `KokoTableInstance<T>` | 미기재 | 고를 거리를 만들 표 — 열 정의에서 필드를 뽑는다. `fields` 를 주면 그것이 이긴다 |
| `columns?` | `TableColumnDefs<T>` | 미기재 | 고를 거리를 만들 열 정의 — `table` 없이 쓸 때 |
| `fields?` | `readonly PivotField[]` | 미기재 | 고를 거리를 직접 — 표에 없는 원본(조인 필드)을 쓰거나 고를 열을 줄일 때 |
| `initialSpec?` | `PivotSpec` | 미기재 | `reset()` 의 목적지 — 없으면 처음 받은 `spec` |

관련: [`PivotSpec`](api-kokotable.md#pivotspec) · [`KokoTableInstance`](api-kokotable.md#kokotableinstance) · [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) · [`PivotField`](api-table-props.md#pivotfield)

### `UsePivotConfigReturn`

타입 · `packages/renderers/core/src/grouping/usePivotConfig.ts`

`usePivotConfig` 의 결과 — 그릴 목록과 바꾸는 함수

```ts
interface UsePivotConfigReturn
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `spec` | `PivotSpec` | 해당 없음 (필수) | 지금 명세. |
| `fields` | `readonly PivotField[]` | 해당 없음 (필수) | 고를 수 있는 필드 전부. |
| `field` | `(id: string) => PivotField \| undefined` | 해당 없음 (필수) | 필드를 id 로 찾는다. |
| `fieldLabel` | `(id: string) => string` | 해당 없음 (필수) | 필드 이름 — 없으면 id |
| `rows` | `PivotAxisItem[]` | 해당 없음 (필수) | 행 축의 단계 — 위에서 아래로. |
| `columns` | `PivotAxisItem[]` | 해당 없음 (필수) | 열 축의 단계 — 위에서 아래로. |
| `values` | `PivotValueItem[]` | 해당 없음 (필수) | 집계 값 목록. |
| `having` | `PivotHavingItem[]` | 해당 없음 (필수) | 집계 조건 목록. |
| `canAdd` | `(axis: PivotAxisName) => boolean` | 해당 없음 (필수) | 축에 더 넣을 거리가 있는가 |
| `canRemove` | `(axis: PivotAxisName) => boolean` | 해당 없음 (필수) | 축에서 뺄 수 있는가 — 빈 축은 전체로 센다 |
| `addOptions` | `PivotConfigOption[]` | 해당 없음 (필수) | 축에 더 놓을 수 있는 필드 — 두 축을 통틀어 아직 남은 것 |
| `add` | `(axis: PivotAxisName, source?: string) => void` | 해당 없음 (필수) | `source` 를 주지 않으면 아직 안 쓴 필드부터 고른다 |
| `remove` | `(axis: PivotAxisName, index: number) => void` | 해당 없음 (필수) | 축에서 단계 하나를 뺀다. |
| `move` | `(axis: PivotAxisName, from: number, to: number) => void` | 해당 없음 (필수) | 축 안에서 단계의 순서를 바꾼다. |
| `setField` | `(axis: PivotAxisName, index: number, source: string) => void` | 해당 없음 (필수) | 단계의 필드를 바꾼다. |
| `setAxisDisplay` | `(axis: PivotAxisName, index: number, display: PivotColumnSpec["display"]) => void` | 해당 없음 (필수) | 단계의 표시 형식만 바꾼다. `undefined`면 필드 기본값으로 돌아간다. |
| `setAxisFilter` | `(axis: PivotAxisName, index: number, filter: PivotColumnSpec["filter"]) => void` | 해당 없음 (필수) | 단계의 값 거르기를 바꾼다. `undefined` 면 지운다. |
| `canMoveField` | `(from: PivotAxisName \| "values", index: number, to: PivotAxisName \| "values") => boolean` | 해당 없음 (필수) | `moveField` 로 그 구역에 놓을 수 있는가 — 마지막 값, 계산 값, 이미 쓴 필드는 옮기지 못한다 |
| `moveField` | `(from: PivotAxisName \| "values", index: number, to: PivotAxisName \| "values", position?: number) => void` | 해당 없음 (필수) | 행 · 열 · 값 사이로 옮긴다. `position` 이 없으면 맨 뒤. |
| `setTransform` | `(axis: PivotAxisName, index: number, transform: ColumnTransform) => void` | 해당 없음 (필수) | 단계의 변환을 바꾼다(날짜의 연 · 월, 숫자의 구간 …). |
| `swap` | `() => void` | 해당 없음 (필수) | 행과 열을 맞바꾼다(깊이도 함께) |
| `canAddValue` | `boolean` | 해당 없음 (필수) | 값을 더 넣을 거리가 있는가. |
| `canRemoveValue` | `boolean` | 해당 없음 (필수) | 값은 하나는 남는다 |
| `addValueOptions` | `PivotConfigOption[]` | 해당 없음 (필수) | 값으로 더할 수 있는 필드 |
| `addValue` | `(source?: string) => void` | 해당 없음 (필수) | `source` 를 주지 않으면 숫자 필드의 합계부터 고른다 |
| `addRatio` | `() => void` | 해당 없음 (필수) | 두 값으로 계산하는 비율 값을 더한다. |
| `setRatio` | `(index: number, patch: Partial<NonNullable<PivotValueSpec["ratio"]>>) => void` | 해당 없음 (필수) | 비율 값의 분자 · 분모 · 기준을 바꾼다. |
| `removeValue` | `(index: number) => void` | 해당 없음 (필수) | 값 하나를 뺀다. |
| `moveValue` | `(from: number, to: number) => void` | 해당 없음 (필수) | 값의 순서를 바꾼다. |
| `setValueField` | `(index: number, source: string) => void` | 해당 없음 (필수) | 값이 집계할 필드를 바꾼다. |
| `setRowSort` | `(sort: PivotSpec["rowSort"]) => void` | 해당 없음 (필수) | 행 정렬을 바꾼다. `undefined` 면 푼다. |
| `setTopN` | `(limit: PivotSpec["topN"]) => void` | 해당 없음 (필수) | 맨 위 단계에서 남길 행 수를 정한다. `undefined` 면 모두 남긴다. |
| `setFormat` | `(index: number, format: PivotValueSpec["format"]) => void` | 해당 없음 (필수) | 값의 단위 · 소수 자리 · 백분율 표시를 바꾼다. |
| `setShowAs` | `(index: number, mode: NonNullable<PivotValueSpec["showAs"]>) => void` | 해당 없음 (필수) | 값 보기 방식을 바꾼다. |
| `setValueAgg` | `(index: number, agg: PivotAggFunc) => void` | 해당 없음 (필수) | 값의 집계 함수를 바꾼다. |
| `addHaving` | `(valueKey?: string) => void` | 해당 없음 (필수) | `valueKey` 를 주지 않으면 첫 값에 건다 |
| `removeHaving` | `(index: number) => void` | 해당 없음 (필수) | 집계 조건 하나를 지운다. |
| `setHaving` | `(index: number, patch: Partial<Pick<PivotHaving, "operator" \| "value">> & { valueKey?: string }) => void` | 해당 없음 (필수) | 집계 조건의 연산자 · 숫자 · 값을 바꾼다. |
| `reset` | `() => void` | 해당 없음 (필수) | 처음 명세(`initialSpec`)로 |
| `pristine` | `boolean` | 해당 없음 (필수) | 지금 명세가 처음 명세와 같은가 |

관련: [`PivotSpec`](api-kokotable.md#pivotspec) · [`PivotField`](api-table-props.md#pivotfield) · [`PivotAxisItem`](api-renderers-core.md#pivotaxisitem) · [`PivotValueItem`](api-renderers-core.md#pivotvalueitem) · [`PivotHavingItem`](api-renderers-core.md#pivothavingitem) · [`PivotAxisName`](api-renderers-core.md#pivotaxisname) · [`PivotConfigOption`](api-renderers-core.md#pivotconfigoption) · [`PivotColumnSpec`](api-kokotable.md#pivotcolumnspec) · [`ColumnTransform`](api-engine.md#columntransform) · [`PivotValueSpec`](api-kokotable.md#pivotvaluespec) · [`PivotAggFunc`](api-kokotable.md#pivotaggfunc) · [`PivotHaving`](api-engine.md#pivothaving)

### `UsePivotOptions`

타입 · `packages/renderers/core/src/grouping/pivot.ts`

`usePivot` 의 입력 — `PivotTable` 의 props 중 상태에 닿는 것.

```ts
interface UsePivotOptions
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `result` | `PivotResult` | 해당 없음 (필수) | 그릴 피벗 결과 — 클라이언트 `runClientPivot` 과 서버 `serverPivotResult` 가 같은 모양을 낸다 |
| `valueKey?` | `string` | 미기재 | 보여줄 값 키. 미지정이면 첫 번째 하나만 |
| `showAllValues?` | `boolean` | 미기재 | 설명 미기재 |
| `formatValue?` | `(value: unknown, ctx: PivotFormatContext) => string` | `defaultPivotFormat` | 값 서식. 둘째 인자로 어느 칸인지가 온다 — 기본 `defaultPivotFormat`(Provider `defaults.locale` 로) |
| `showTotal?` | `boolean` | 미기재 | 총계 열·합계 줄 표시 (기본 true) |
| `showRowTotal?` | `boolean` | 미기재 | 설명 미기재 |
| `showColumnTotal?` | `boolean` | 미기재 | 설명 미기재 |
| `subtotalPosition?` | `"top" \| "bottom" \| "off"` | 미기재 | 설명 미기재 |
| `layout?` | `"compact" \| "tabular"` | 미기재 | 설명 미기재 |
| `collapsed?` | `ReadonlySet<string>` | 미기재 | 행 접힘 (제어형) — 접힌 행 키 집합 |
| `onCollapsedChange?` | `(next: ReadonlySet<string>) => void` | 미기재 | 사용자가 행을 접거나 펼칠 때 새 접힌 키 집합을 받는다 — 제어하지 않아도 불린다 |
| `defaultCollapsed?` | `PivotCollapseMode` | 미기재 | 제어하지 않을 때의 시작 상태 (기본 `"none"`) — `result.rows` 가 바뀌면 이 값으로 다시 시작한다 |
| `totalLabel?` | `string` | 미기재 | 합계 열 머리·합계 줄 이름 — 기본 `labels.ui.pivotTotal` |
| `onVisibleRowsChange?` | `(count: number) => void` | 미기재 | 보이는 행 수를 밖(가상화기)에 알린다 |
| `virtual?` | `PivotVirtualRange` | 미기재 | 가상화 범위 — 주면 `bodyRows` 가 그 범위만 담고 위·아래 패딩 높이를 준다 |

관련: [`PivotResult`](api-kokotable.md#pivotresult) · [`PivotFormatContext`](api-renderers-core.md#pivotformatcontext) · [`PivotCollapseMode`](api-renderers-core.md#pivotcollapsemode)

### `UsePivotReturn`

타입 · `packages/renderers/core/src/grouping/pivot.ts`

`usePivot` 이 돌려주는 것.

```ts
interface UsePivotReturn
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `result` | `PivotResult` | 해당 없음 (필수) | 받은 결과 — 구간 · 빈 값 · 전체의 이름을 지금 문구로 바꾼 것 |
| `valueKey` | `string \| undefined` | 해당 없음 (필수) | 그릴 값 키 — 없으면 `noValueText` 경고만 그린다 |
| `noValueText` | `string` | 해당 없음 (필수) | 값 키가 없을 때의 문구 (`labels.ui.pivotNoValue`) |
| `droppedText` | `string \| null` | 해당 없음 (필수) | 잘려 나간 열 안내 — 잘린 열이 없으면 `null` |
| `emptyText` | `string` | 해당 없음 (필수) | 결과 행이 없을 때의 문구 (`labels.ui.empty`) |
| `empty` | `boolean` | 해당 없음 (필수) | 결과 행이 없는가 |
| `totalLabel` | `string` | 해당 없음 (필수) | 합계 열 머리·합계 줄 이름 |
| `showTotal` | `boolean` | 해당 없음 (필수) | 오른쪽 합계 열을 그리는가 |
| `showTotalRow` | `boolean` | 해당 없음 (필수) | 아래 합계 줄을 그리는가 |
| `rowLevels` | `PivotAxisNode[][]` | 해당 없음 (필수) | 행 축의 단계마다 그 단계의 노드. |
| `levels` | `PivotAxisNode[][]` | 해당 없음 (필수) | 열 헤더 단계 — 머리 줄마다 그 단계의 노드 |
| `leafSpan` | `(node: PivotAxisNode) => number` | 해당 없음 (필수) | 노드의 `colSpan` |
| `leafKeys` | `string[]` | 해당 없음 (필수) | 열 leaf 키 (왼 → 오) |
| `theadRef` | `RefObject<HTMLTableSectionElement \| null>` | 해당 없음 (필수) | `<thead>` ref — 둘째 머리 줄부터 내려 붙일 높이를 잰다 |
| `headOffsets` | `number[]` | 해당 없음 (필수) | 머리 줄마다의 sticky `top` (px) |
| `columnCount` | `number` | 해당 없음 (필수) | 한 줄의 칸 수 — 행 라벨 + leaf 열 + (총계) |
| `emptyColSpan` | `number` | 해당 없음 (필수) | 빈 결과 칸의 `colSpan` |
| `collapsed` | `ReadonlySet<string>` | 해당 없음 (필수) | 지금 접힌 행 키 |
| `toggle` | `(rowKey: string) => void` | 해당 없음 (필수) | 행 하나를 접고 편다 |
| `visibleRows` | `PivotRowNode[]` | 해당 없음 (필수) | 접힘을 반영한 보이는 행 전체 |
| `bodyRows` | `PivotBodyRow[]` | 해당 없음 (필수) | 그릴 본문 줄 — 가상화면 보이는 범위만 |
| `paddingTop` | `number` | 해당 없음 (필수) | 가상화 위쪽 패딩 높이(px) — 가상화가 아니면 0 |
| `paddingBottom` | `number` | 해당 없음 (필수) | 가상화 아래쪽 패딩 높이(px) — 가상화가 아니면 0 |
| `cellText` | `(row: PivotRowNode, leafKey: string, valueKey?: string) => string` | 해당 없음 (필수) | 값 칸 글 |
| `rowTotalText` | `(row: PivotRowNode, valueKey?: string) => string` | 해당 없음 (필수) | 행 합계 칸 글 |
| `columnTotal` | `(leafKey: string, valueKey?: string) => unknown` | 해당 없음 (필수) | 열 합계 값 — 코어 `colTotals` 가 있으면 그것, 없으면 행 값 합산 |
| `columnTotalText` | `(leafKey: string, valueKey?: string) => string` | 해당 없음 (필수) | 열 합계 칸 글 |
| `grandTotalText` | `(valueKey?: string) => string` | 해당 없음 (필수) | 총계 칸 글 |
| `classNames` | `PivotClassNames` | 해당 없음 (필수) | 자리 class |

관련: [`PivotResult`](api-kokotable.md#pivotresult) · [`PivotAxisNode`](api-kokotable.md#pivotaxisnode) · [`PivotRowNode`](api-kokotable.md#pivotrownode) · [`PivotBodyRow`](api-renderers-core.md#pivotbodyrow)

### `UseRowOptions`

타입 · `packages/renderers/core/src/body/useRow.ts`

`useRow` 의 입력 — 행의 상태(메모 키)와 표의 행 동작 설정.

```ts
interface UseRowOptions<T extends RowData, E extends Element = HTMLTableRowElement>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `table` | `TableInput<T>` | 해당 없음 (필수) | `useKokoTable` 이 준 표(또는 TanStack 표). |
| `selected?` | `boolean` | 미기재 | 선택됐나 — 없으면 `row.getIsSelected()`. 메모된 행은 값으로 받아 비교 키로 쓴다. |
| `expanded?` | `boolean` | 미기재 | 펼쳐졌나 — 없으면 `row.getIsExpanded()`. |
| `rowEditing?` | `boolean` | 미기재 | 이 행이 row 모드로 편집 중인가(`useTableEditing().isRowEditing(row.id)`). |
| `editing?` | `ActiveEditing<T>` | 미기재 | 편집 설정 — row/modal 모드면 행 두 번 누름이 편집에 들어간다. |
| `selectOnRowClick?` | `boolean` | 미기재 | 행 클릭으로 선택 토글 (`tableOptions.enableRowSelection` 이 허용하는 행만). |
| `renderDetailPanel?` | `(row: Row<T>, table: Table<T>) => ReactNode` | 미기재 | 펼친 행 아래 전체 폭 패널 — 있으면 펼친 행에 상세 패널이 열린다. |
| `enterRowEdit?` | `(row: Row<T>) => void` | 미기재 | 행 편집 진입(`useTableEditing().enterRowEdit`). |
| `onContextMenu?` | `(event: MouseEvent<E>, row: Row<T>) => void` | 미기재 | 행 오른쪽 클릭 — 행 메뉴를 연다. |
| `virtualIndex?` | `number` | 미기재 | 가상화 중이면 그 항목 번호 — `data-index` 로 붙는다(측정용). |

### `UseSearchBarOptions`

타입 · `packages/renderers/core/src/screen/layout.ts`

`useSearchBar` 의 입력 — 검색 상태를 통째로 주거나(`search`), 콜백을 하나씩 준다. 하나씩 준 것이 이긴다.

```ts
interface UseSearchBarOptions<T extends RowData = RowData>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `search?` | `Pick<TableSearch<T>, "apply" \| "reset" \| "isDirty" \| "searchMode">` | 미기재 | 검색 상태 — 주면 `apply` · `reset` · `isDirty` · `searchMode` 를 여기서 읽는다. |
| `onSearch?` | `() => void` | 미기재 | 지금 초안으로 검색한다. |
| `onReset?` | `() => void` | 미기재 | 검색 조건을 비운다. |
| `isDirty?` | `boolean` | 미기재 | 아직 검색하지 않은 변경이 있나 — 있으면 검색 단추를 강조한다. |
| `disabled?` | `boolean` | 미기재 | 단추를 끈다. |
| `autoApply?` | `boolean` | 미기재 | 입력하면 바로 조회하는 방식인가(`searchMode === "auto"`) — 검색 단추 대신 '자동 조회' 안내를 둔다. |
| `searchButton?` | `boolean` | 미기재 | auto 방식이어도 검색 단추를 둔다 — 즉시 반영을 끈 칸(`filter.apply: "button"`)이 있을 때. |

관련: [`TableSearch`](api-engine.md#tablesearch)

### `UseSelectionBarOptions`

타입 · `packages/renderers/core/src/body/selection.ts`

`useSelectionBar` 의 입력 — `SelectionBar` 의 동작 props 와 같다.

```ts
interface UseSelectionBarOptions<T extends RowData>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `source` | `AnySelectionSource<T>` | 해당 없음 (필수) | 테이블 인스턴스 또는 `SelectionSource`. |
| `showDeselect?` | `boolean` | 미기재 | 오른쪽 끝 "해제" 단추를 그릴지 (기본 `true`) — 끄면 부분 선택의 체크 상자가 해제로 바뀐다. |
| `partialAction?` | `"selectAll" \| "deselectAll"` | 미기재 | 부분 선택에서 체크 상자를 눌렀을 때 — 기본은 `showDeselect` 면 `"selectAll"`, 아니면 `"deselectAll"`. |

관련: [`AnySelectionSource`](api-engine.md#anyselectionsource)

### `UseShareDropdownOptions`

타입 · `packages/renderers/core/src/screen/share.ts`

`useShareDropdown` 의 입력 — `ShareMenu` 의 props 중 그리는 모양과 무관한 것.

```ts
interface UseShareDropdownOptions
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `urlSync` | `Pick<UrlSync, "shareUrl" \| "copyShareUrl">` | 해당 없음 (필수) | `useUrlSync(search)` 결과 — `shareUrl` 과 `copyShareUrl` 만 쓴다. |
| `extraActions?` | `ShareAction[]` | 미기재 | URL 복사 아래에 놓일 앱 액션. |
| `tooltip?` | `string` | 미기재 | 단추 툴팁 — 없으면 "공유". |
| `copyLabel?` | `ReactNode` | 미기재 | URL 복사 항목 문구 — 없으면 "URL 복사". |
| `messages?` | `Partial<ShareDropdownMessages>` | 미기재 | 복사 성공 · 실패 문구 재정의. |
| `onCopy?` | `(ok: boolean, shareUrl: string) => void` | 미기재 | 복사 뒤 — 성공 여부와 URL. |
| `showSnackbar?` | `boolean` | `true` | 복사 성공 알림을 띄우나. |

관련: [`UrlSync`](api-engine.md#urlsync)

### `UseSortControlOptions`

타입 · `packages/renderers/core/src/columns/useSortControl.ts`

`useSortControl` 의 입력 — 정렬 원천 · 후보 열 · 정렬이 없을 때의 문구.

```ts
interface UseSortControlOptions<T extends RowData>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `source` | `AnySortSource<T>` | 해당 없음 (필수) | 정렬 상태 조회와 방향 전환을 제공하는 소스. |
| `columns` | `TableColumnDefs<T>` | 해당 없음 (필수) | 정렬 후보 열 — `search.columns` 를 그대로 넘긴다. |
| `placeholder?` | `string` | 미기재 | 정렬이 없을 때의 문구 — 없으면 `labels.ui.sortNone`. |

관련: [`AnySortSource`](api-engine.md#anysortsource) · [`TableColumnDefs`](api-kokotable.md#tablecolumndefs)

### `UseTableBodyReturn`

타입 · `packages/renderers/core/src/body/useTableBody.ts`

`useTableBody` 가 돌려주는 것 — `TableContent` 가 그리기 전에 계산하는 모든 것.

```ts
interface UseTableBodyReturn<T extends RowData>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `resolved` | `{ skeletonRows: number; emptyMessage: ReactNode; stickyHeader: boolean; maxHeight: number \| string \| undefined; cellOverflow: "visible" \| "hidden"; detailPanelBackground: string; resizeHandleVisibility: "hover" \| "always"; columnResizeSpill: "right" \| "none"; enableColumnMenu: boolean; enableColumnDrag: boolean; cellAlign: CellAlign; groupCount: GroupCountDisplay; groupedLeafCells: "show" \| "hide"; groupedColumnMode: GroupedColumnMode; groupRowLayout: GroupRowLayout; dimWhileLoading: boolean \| "request"; colgroup: boolean; }` | 해당 없음 (필수) | Provider 기본값까지 푼 설정값. |
| `labels` | `KokoTableLabels` | 해당 없음 (필수) | 문구 묶음. |
| `status` | `TableBodyStatus` | 해당 없음 (필수) | 상태 — 무엇을 그릴지 · 재조회 · 흐림. |
| `spec` | `DensitySpec` | 해당 없음 (필수) | 밀도 — 크기와 칸 여백(spacing 단위). |
| `visibleLeafColumns` | `Array<Column<T, unknown>>` | 해당 없음 (필수) | 보이는 잎 열 — 고정을 반영한 그려지는 순서(그룹 배치 전). |
| `leafColumns` | `Array<Column<T, unknown>>` | 해당 없음 (필수) | 그룹 배치까지 반영한 잎 열 — `<colgroup>` · 머리 · 본문이 같은 순서다. |
| `renderedColumns` | `Array<Column<T, unknown>>` | 해당 없음 (필수) | 실제로 그리는 열 — 열 가상화면 고정 + 보이는 가운데. |
| `columnLayout` | `ColumnWindowLayout<T> \| null` | 해당 없음 (필수) | 열 가상화 배치 — 열 가상화가 아니면 `null`. |
| `columnSlots` | `Array<ColumnSlot<T>>` | 해당 없음 (필수) | 그룹 행 · 채움 칸까지 포함한 열 자리 순서. |
| `columnCount` | `number` | 해당 없음 (필수) | 실제로 그려지는 열 수 — 줄 전체 칸의 `colSpan`. |
| `grouped` | `boolean` | 해당 없음 (필수) | 그룹핑 중인가(`groupItems` 가 있다). |
| `groupingIds` | `string[]` | 해당 없음 (필수) | 그룹 기준 열 id. |
| `activeGroupedMode` | `GroupedColumnMode \| null` | 해당 없음 (필수) | 실제로 걸린 그룹 열 배치 — 열 가상화 · 다단 머리면 `null`(선언 순서). |
| `declaredRank` | `ReadonlyMap<string, number> \| undefined` | 해당 없음 (필수) | 선언 순위(그룹 배치가 걸릴 때만). |
| `headerGroupCount` | `number` | 해당 없음 (필수) | 머리 줄 수. |
| `groupLayout` | `HeaderGroupLayout \| null` | 해당 없음 (필수) | 다단 머리 배치 — 한 줄이면 `null`. |
| `boundaryLeaf` | `ReadonlySet<string>` | 해당 없음 (필수) | 본문 칸이 경계선을 그을 열 — `groupBoundary` 가 꺼져 있으면 빈 집합. |
| `resizingEnabled` | `boolean` | 해당 없음 (필수) | 열 폭 조절이 켜졌나. |
| `widthsFromColgroup` | `boolean` | 해당 없음 (필수) | 폭을 `<colgroup>` 이 드는가 — 칸은 폭을 들지 않는다. |
| `fixedLayout` | `boolean` | 해당 없음 (필수) | 고정 레이아웃(`table-layout: fixed`)인가. |
| `resizeMode` | `"onChange" \| "onEnd" \| "guide" \| undefined` | 해당 없음 (필수) | 열 폭 조절 방식(`columnResizeMode` → 앱 기본값). |
| `guiding` | `boolean` | 해당 없음 (필수) | 안내선 폭 조절인가. |
| `fieldErrors` | `FieldErrors \| undefined` | 해당 없음 (필수) | 셀 단위 에러. |
| `pinLayoutKey` | `string` | 해당 없음 (필수) | 고정 열이 있을 때만 채워지는 열 폭 지문 — 고정 칸의 sticky 오프셋이 바뀔 때만 칸을 다시 그리게. |
| `blankLeafCells` | `ReadonlySet<string>` | 해당 없음 (필수) | 그룹 모드에서 값을 비울 열. |
| `rows` | `Array<Row<T>>` | 해당 없음 (필수) | TanStack 행 모델의 행. |
| `itemCount` | `number` | 해당 없음 (필수) | 그릴 줄 수(그룹 항목 또는 행). |
| `getItem` | `(index: number) => BodyItem<T>` | 해당 없음 (필수) | 번호의 줄. |
| `virtualWindow` | `VirtualWindow \| null` | 해당 없음 (필수) | 행 가상화 창 — 행 가상화가 아니면 `null`. |
| `hasFooter` | `boolean` | 해당 없음 (필수) | 바닥 줄(열 `footer`)이 있나. |
| `footerContext` | `(header: Header<T, unknown>) => ReturnType<Header<T, unknown>["getContext"]> & { page: FooterPage<T> }` | 해당 없음 (필수) | 바닥 칸의 `footer` 에 넘길 문맥 — TanStack 문맥에 이 쪽의 맨 위 그룹(`page.groups`)을 더한다. 서버 모드는 접힌 그룹의 행을 받지 않으므로, 묶은 쪽의 합계는 이 노드의 집계로 낸다(`footerTotal`). |
| `expandHeaderId` | `string \| undefined` | 해당 없음 (필수) | 단계 펼치기 자리를 둘 머리의 열 id. |
| `groupLevelLabels` | `string[] \| undefined` | 해당 없음 (필수) | 단계 펼치기의 단계 이름(그룹 열 머리). |
| `arrangeHeaders` | `<H extends { column: { id: string; getIsPinned: () => false \| "left" \| "right" } }>(headers: H[]) => H[]` | 해당 없음 (필수) | 머리 · 바닥 줄의 칸을 그룹 배치 순서로(열 가상화가 아닐 때). |
| `headerSlots` | `(headers: Array<Header<T, unknown>>) => Array<HeaderCellSlot<T>>` | 해당 없음 (필수) | 머리 · 바닥 줄의 칸 자리 — 열 가상화면 채움 칸이 끼고 그리지 않는 열은 빠진다. |
| `getRowCells` | `(row: Row<T>, rowIndent: number) => Array<RowCellSlot<T>>` | 해당 없음 (필수) | 말단 행의 칸 자리 — 그룹 들여쓰기는 첫 자료 칸만 받는다. 정체성은 배치가 바뀔 때만 바뀐다. |
| `editing` | `UseTableEditingReturn<T>` | 해당 없음 (필수) | 표의 편집 상태. |
| `aggregateSelection` | `Record<string, AggFnKey>` | 해당 없음 (필수) | 칸마다 보일 집계 함수. |
| `selectAggregate` | `(columnId: string, fn: AggFnKey) => void` | 해당 없음 (필수) | 집계 함수를 바꾼다(제어형이 아니면 내부 상태도). |
| `classNames` | `TableBodyClassNames` | 해당 없음 (필수) | 자리 class. |

관련: [`CellAlign`](api-engine.md#cellalign) · [`GroupCountDisplay`](api-renderers-core.md#groupcountdisplay) · [`GroupedColumnMode`](api-renderers-core.md#groupedcolumnmode) · [`GroupRowLayout`](api-renderers-core.md#grouprowlayout) · [`DensitySpec`](api-renderers-core.md#densityspec) · [`FieldErrors`](api-engine.md#fielderrors) · [`FooterPage`](api-engine.md#footerpage) · [`UseTableEditingReturn`](api-renderers-core.md#usetableeditingreturn) · [`AggFnKey`](api-engine.md#aggfnkey)

### `UseTableEditingReturn`

타입 · `packages/renderers/core/src/body/useTableEditing.ts`

`useTableEditing` 이 돌려주는 것 — 표 하나의 편집 상태와 확정 함수.

```ts
interface UseTableEditingReturn<T extends RowData>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `editing` | `ActiveEditing<T> \| undefined` | 해당 없음 (필수) | 방식 · 몸짓을 앱 기본값까지 풀어 둔 편집 설정(정체성은 방식 · 몸짓 · 제어 행이 바뀔 때만 바뀐다). 없으면 `undefined`. |
| `editingCell` | `EditingCellRef \| null` | 해당 없음 (필수) | cell 모드에서 편집기가 열린 칸. |
| `setEditingCell` | `(next: EditingCellRef \| null) => void` | 해당 없음 (필수) | 편집기를 열 칸을 정한다(`null` 이면 닫는다). |
| `editingRowId` | `string \| null` | 해당 없음 (필수) | row 모드에서 편집 중인 행 id — 제어형이면 `editing.rowId`, 아니면 내부 상태. |
| `setInternalEditingRowId` | `(next: string \| null) => void` | 해당 없음 (필수) | 내부(비제어) 편집 행 id 를 정한다. |
| `modalRow` | `Row<T> \| null` | 해당 없음 (필수) | modal 모드에서 편집 창이 열린 행 — 없으면 `null`. |
| `closeModal` | `() => void` | 해당 없음 (필수) | 편집 창을 닫는다. |
| `cancelModal` | `() => void` | 해당 없음 (필수) | 저장하지 않고 편집 창을 닫는다 — `onCancel` 을 부른다. |
| `commit` | `(value: unknown, row: Row<T>, columnId: string) => void` | 해당 없음 (필수) | 값 확정 — 열의 `edit.onCommit` → 표의 `edit.onCommit` → (칸 편집) 표의 `edit.onSave` → 원본에 직접 쓰기 순. Promise 면 기다리는 칸·오류를 기록한다. |
| `enterRowEdit` | `(row: Row<T>) => void` | 해당 없음 (필수) | 행 편집 진입(row/modal 모드의 행 두 번 누름). 저장하지 않은 값이 모인 다른 행이 있으면(다른 쪽이어도) 열지 않는다. |
| `pendingCells` | `ReadonlyMap<string, unknown>` | 해당 없음 (필수) | 기다리는 확정 중인 칸 → 고친 값. 키는 `cellStateKey(rowId, columnId)`. |
| `commitErrors` | `ReadonlyMap<string, string>` | 해당 없음 (필수) | 거부된 확정의 칸 → 오류 문구. 키는 `cellStateKey(rowId, columnId)`. |
| `isRowEditing` | `(rowId: string) => boolean` | 해당 없음 (필수) | 이 행이 row 모드로 편집 중인가. |
| `draftCells` | `ReadonlyMap<string, unknown>` | 해당 없음 (필수) | row 방식에서 `onSave` 가 있을 때 모아 둔 값 — 키는 `cellStateKey(rowId, columnId)`. 칸은 이 값을 그리고, '저장'이 바뀐 것만 넘긴다. |
| `rowButtons` | `{ edit: boolean; delete: boolean } \| undefined` | 해당 없음 (필수) | 행 끝 글자 단추 — 켜졌으면 무엇을 보일지. 꺼졌으면 `undefined` |
| `saveRow` | `(row: Row<T>) => void` | 해당 없음 (필수) | row 방식 '저장' — 모은 값을 `onSave(patch, row)` 로 넘기고 닫는다(`onSave` 가 없으면 이미 칸마다 확정했으니 닫기만). |
| `cancelRow` | `(row: Row<T>) => void` | 해당 없음 (필수) | row 방식 '취소' — 모은 값을 버리고 닫는다(`onCancel`). |
| `saveValues` | `(row: Row<T>, changes: ReadonlyArray<readonly [columnId: string, value: unknown]>) => void \| Promise<unknown>` | 해당 없음 (필수) | 바뀐 칸 묶음 저장 — 편집 창이 부른다. `onSave` 가 있으면 그것을 한 번, 없으면 칸마다 `commit`. Promise 를 돌려주면 창이 기다린다. |
| `deleteRow` | `(row: Row<T>) => void \| Promise<unknown>` | 해당 없음 (필수) | 삭제 — `onDelete(row)` 의 결과(Promise 면 확인 창이 기다린다). 지우고 나면 그 행을 선택에서 뺀다. |
| `savingRowId` | `string \| null` | 해당 없음 (필수) | row 방식 저장을 기다리는 행 id. |
| `rowErrors` | `ReadonlyMap<string, string>` | 해당 없음 (필수) | row 방식 저장이 거부된 행 → 오류 문구. |

관련: [`EditingCellRef`](api-renderers-core.md#editingcellref)

### `UseTreeFilterReturn`

타입 · `packages/renderers/core/src/filters/tree.ts`

`useTreeFilter` 가 돌려주는 것.

```ts
interface UseTreeFilterReturn
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `nodes` | `ReadonlyMap<string, TreeNode>` | 해당 없음 (필수) | 마디 표. |
| `visible` | `TreeNode[]` | 해당 없음 (필수) | 지금 보일 마디(펼침 · 찾기 반영, 화면 순서). |
| `picked` | `TreeNode[]` | 해당 없음 (필수) | 고른 마디(접힌 꼴) — 배지로 보인다. |
| `stateOf` | `(key: string) => TreeCheckState` | 해당 없음 (필수) | 마디의 선택 상태. |
| `toggle` | `(key: string) => void` | 해당 없음 (필수) | 마디를 켜고 끈다(바로 조회). |
| `isExpanded` | `(key: string) => boolean` | 해당 없음 (필수) | 펼쳐져 있는가. |
| `toggleExpanded` | `(key: string) => void` | 해당 없음 (필수) | 펼치고 접는다. |
| `query` | `string` | 해당 없음 (필수) | 찾는 글자. |
| `setQuery` | `(query: string) => void` | 해당 없음 (필수) | 찾는 글자를 바꾼다 — 맞는 마디와 그 조상만 펼쳐 보인다. |
| `clear` | `() => void` | 해당 없음 (필수) | 모두 지운다. |
| `pathLabel` | `(key: string) => string` | 해당 없음 (필수) | 고른 마디의 경로 이름("경기도 › 포천시"). |
| `placeholder` | `string` | 해당 없음 (필수) | 자리표시. |
| `loading` | `boolean` | 해당 없음 (필수) | 불러오는 중인가. |

관련: [`TreeCheckState`](api-renderers-core.md#treecheckstate)

### `UseVirtualColumnsReturn`

타입 · `packages/renderers/core/src/formulaColumns/useFormulaColumns.ts`

`useVirtualColumns` 의 결과 — 지금 식 열 목록과 추가·수정·삭제·검증, 요청에 실리는 값, 슬롯별 이름을 담는다.

```ts
interface UseVirtualColumnsReturn<T extends RowData = RowData>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `search` | `TableSearch<T>` | 해당 없음 (필수) | 검색 상태와 조건 변경 API. |
| `columns` | `VirtualColumn[]` | 해당 없음 (필수) | 현재 식 열 목록 (즉시 모드면 params, draft 모드면 draft 기준) |
| `add` | `(column: VirtualColumnInput) => VirtualColumnResult` | 해당 없음 (필수) | 추가 — 슬롯은 빈 것 중 가장 앞 번호. 검증 실패면 상태를 바꾸지 않고 이유를 돌려준다 |
| `update` | `(slotKey: string, patch: Partial<VirtualColumnInput>) => VirtualColumnResult` | 해당 없음 (필수) | 슬롯 키에 해당하는 식 열을 부분 변경하고 검증 결과를 반환한다. |
| `remove` | `(slotKey: string) => void` | 해당 없음 (필수) | 슬롯 키에 해당하는 식 열을 삭제한다. |
| `validate` | `(column: VirtualColumnInput, slotKey?: string) => ExpressionValidation` | 해당 없음 (필수) | 저장 전 검증 — 다이얼로그가 같은 규칙으로 미리 보여 준다 |
| `request` | `Record<string, VirtualColumnSpec>` | 해당 없음 (필수) | 요청에 실리는 값 (`search.request.virtualColumns` 와 같다 — 즉시 모드 기준) |
| `isMaxReached` | `boolean` | 해당 없음 (필수) | 식 열 슬롯을 모두 사용했는지 여부. |
| `nextSlot` | `string \| null` | 해당 없음 (필수) | 다음에 배정될 슬롯. 꽉 찼으면 null |
| `applyImmediately` | `boolean` | 해당 없음 (필수) | 식 열 변경을 검색 조건에 즉시 반영할지 여부. |
| `names` | `Record<string, string>` | 해당 없음 (필수) | 슬롯별 표시 이름 — `virtualColumnDefs(spec, { names })` 에 넘긴다 |
| `fields` | `ReadonlyArray<VirtualColumnField>` | 해당 없음 (필수) | 표현식에서 참조할 수 있는 열 목록. |

관련: [`TableSearch`](api-engine.md#tablesearch) · [`VirtualColumn`](api-renderers-core.md#virtualcolumn) · [`VirtualColumnInput`](api-renderers-core.md#virtualcolumninput) · [`ExpressionValidation`](api-renderers-core.md#expressionvalidation) · [`VirtualColumnSpec`](api-engine.md#virtualcolumnspec) · [`VirtualColumnField`](api-renderers-core.md#virtualcolumnfield)

### `VirtualColumn`

타입 · `packages/renderers/core/src/formulaColumns/useFormulaColumns.ts`

식 열의 슬롯 키·이름·표현식·결과 타입.

```ts
interface VirtualColumn
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `slotKey` | `string` | 해당 없음 (필수) | vc 슬롯 키 (`vc_1` …) — 요청 `virtualColumns` 의 키이자 응답 행의 필드명 |
| `name` | `string` | 해당 없음 (필수) | 사용자 지정 이름 (예: "할인액"). 검색 상태(`virtualColumnNames`)에 살고 요청에는 실리지 않는다 — 헤더 표시용 |
| `expr` | `string` | 해당 없음 (필수) | 계산 수식 (예: `{amount} * {quantity}`) |
| `type` | `VirtualColumnType` | 해당 없음 (필수) | 표현식 결과의 값 타입. |

관련: [`VirtualColumnType`](api-renderers-core.md#virtualcolumntype)

### `VirtualColumnField`

타입 · `packages/core/src/formulaColumns/expression.ts`

식 열 수식이 참조할 수 있는 필드 하나다 — 서버 필드명(`key`)과 사용자에게 보이는 이름(`header`).

```ts
interface VirtualColumnField
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `key` | `string` | 해당 없음 (필수) | 컬럼 id — 서버 필드명 |
| `header` | `string` | 해당 없음 (필수) | 사용자에게 보이는 이름 |

### `VirtualColumnInput`

타입 · `packages/renderers/core/src/formulaColumns/useFormulaColumns.ts`

식 열을 추가·수정할 때 넘기는 값 — 슬롯 키 없이 이름·수식·타입만 담는다(슬롯은 훅이 배정한다).

```ts
type VirtualColumnInput = Omit<VirtualColumn, "slotKey">;
```

관련: [`VirtualColumn`](api-renderers-core.md#virtualcolumn)

### `VirtualColumnType`

타입 · `packages/core/src/formulaColumns/expression.ts`

식 열 수식 문법 — 토큰화·검증 (평가는 `formulaColumns/evaluate.ts`).

서버 `servers/python/src/kokotable_server/query/expression.py` 의 문법을 그대로 옮겼다. 서버가 400 을
줄 식은 **여기서 먼저 거른다** — 다이얼로그가 저장을 막고 이유를 보여 줄 수 있어야 하고,
URL·프리셋에서 들어온 식(`sanitizeSearchState`)도 같은 규칙으로 걸러야 한다.
그래서 문법은 core 에 하나만 두고 mui 는 이것을 다시 내보낸다.

1. 산술 수식 (`number` / `boolean`): 식별자 · 숫자 · `+ - * /` · 괄호 ·
   함수 `DATE_TRUNC('month', col)` / `EXTRACT('year', col)`.
   컬럼 참조는 `{column}` 으로 통일한다 (서버가 `{x}` → `x` 로 정규화한다).
2. 문자열 템플릿 (`string`): `"{product} / {option}"` — `{field}` 참조가 하나 이상 있어야 한다.

```ts
type VirtualColumnType = "number" | "string" | "boolean";
```

### `VirtualColumns`

타입 · `packages/renderers/core/src/body/virtual.ts`

열 가상화 어댑터 — **가운데(고정되지 않은) 보이는 리프 컬럼** 의 인덱스 범위다.
고정 컬럼은 항상 그린다.

```ts
interface VirtualColumns
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `items` | `Array<{ index: number; start: number; end: number }>` | 해당 없음 (필수) | 화면에 그릴 가상 항목의 인덱스·시작·끝 위치(px). |
| `totalSize` | `number` | 해당 없음 (필수) | 전체 가상 영역의 크기(px). |

### `VirtualRows`

타입 · `packages/renderers/core/src/body/virtual.ts`

행 가상화 어댑터 — 가상화 라이브러리(`@tanstack/react-virtual` 등)가 채운다. 표 본문은 그 라이브러리를 모른다

```ts
interface VirtualRows
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `items` | `Array<{ index: number; start: number; end: number }>` | 해당 없음 (필수) | 화면에 그릴 가상 항목의 인덱스·시작·끝 위치(px). |
| `totalSize` | `number` | 해당 없음 (필수) | 전체 가상 영역의 크기(px). |
| `measureElement?` | `(element: Element \| null) => void` | 미기재 | 가상 행의 실제 높이를 측정할 요소 ref 콜백. |

### `aggIconKey`

함수 · `packages/renderers/core/src/grouping/aggregateChip.ts`

집계 함수의 아이콘 키 — 내장 키는 그대로, 모르는 키(사용자 집계)는 합계(`"sum"`) 아이콘

```ts
function aggIconKey(fn: AggregationId): AggIconKey
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `fn` | `AggregationId` | 해당 없음 (필수) | 집계 함수 id. |

반환: `AggIconKey`

관련: [`AggregationId`](api-kokotable.md#aggregationid)

### `aggregatableColumns`

함수 · `packages/renderers/core/src/grouping/aggregation.ts`

집계를 걸 수 있는 컬럼과 그 컬럼에 허용되는 함수 목록.

함수 후보는 레지스트리 정의의 `applies(dataType)` 로 정한다 (내장: 숫자 → sum·avg·median·min·max·stddev·고유·개수·점유율,
boolean → 고유·개수·점유율, 나머지 → 고유·개수·점유율·최빈값). 사용자 집계(`p90` 등)도 `applies` 가 참이면 뜬다.
`enableAgg` 가 꺼져 있어도 숫자/enum/boolean 은 후보에 올린다 — 칩은 "켤 수 있는 것"
을 보여 주는 UI 라서, 선언에 없는 컬럼을 사용자가 즉석에서 집계할 수 있어야 한다.

```ts
function aggregatableColumns<T extends RowData>(columns: TableColumnDefs<T>, options?: AggregatableColumnsOptions): AggregatableColumn[]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `columns` | `TableColumnDefs<T>` | 해당 없음 (필수) | 속성은 [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) |
| `options?` | `AggregatableColumnsOptions` | `{}` | 서버 지원 여부·대상 열 ID·집계 레지스트리 제한. |

반환: `AggregatableColumn[]`

관련: [`TableColumnDefs`](api-kokotable.md#tablecolumndefs)

### `applyPatch`

`kokotable/engine`에서 내보내는 것과 같은 선언입니다. 설명은 [`applyPatch`](api-engine.md#applypatch) 절에 있습니다.

### `applyVirtualColumns`

함수 · `packages/core/src/formulaColumns/evaluate.ts`

응답 행마다 식 열 값을 얹는다 — 스토리의 로컬 서버가 쓴다. 슬롯 이름이 식별자 모양이 아니면 건너뛴다

```ts
function applyVirtualColumns<T>(rows: T[], spec: Record<string, { expr: string; type?: VirtualColumnType }> | undefined): T[]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `rows` | `T[]` | 해당 없음 (필수) | 처리할 원본 행 목록. |
| `spec` | `Record<string, { expr: string; type?: VirtualColumnType }> \| undefined` | 해당 없음 (필수) | 식 열 키별 계산식과 결과 타입. |

반환: `T[]`

관련: [`VirtualColumnType`](api-renderers-core.md#virtualcolumntype)

### `arrangeGroupedColumns`

함수 · `packages/renderers/core/src/body/columns.ts`

그룹 컬럼 배치 — 렌더 순서만 바꾼다.
`reorder`: 왼쪽 고정 → **표시 열** → 그룹 컬럼(grouping 순) → 나머지 → 행 액션 → 오른쪽 고정.
  선택 체크박스 등 표시 열은 그룹 열 바로 뒤(행 데이터 바로 앞)에 놓는다.
`remove`: 그룹 컬럼 제외.
`false`: 선언 순서. `declaredRank`(선언 순서 + `columnOrder`, 그룹핑 무시)를 주면 그 순서로 되돌린다 —
  TanStack 은 `grouping` 상태가 있으면 자체 `groupedColumnMode`(기본 `reorder`)로 이미 그룹 컬럼을
  앞으로 당겨 놓기 때문에, "그대로" 를 그리려면 되돌려야 한다.
고정 컬럼은 sticky 오프셋(`getStart`)이 TanStack 순서 기준이므로 자리를 옮기지 않는다.

```ts
function arrangeGroupedColumns<C extends { id: string; getIsPinned: () => false | "left" | "right" }>(columns: C[], grouping: readonly string[], mode: GroupedColumnMode, declaredRank?: ReadonlyMap<string, number>): C[]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `columns` | `C[]` | 해당 없음 (필수) | 표의 열 정의 목록. |
| `grouping` | `readonly string[]` | 해당 없음 (필수) | 그룹을 묶는 열 ID 목록. 앞의 열부터 바깥 그룹이 된다. |
| `mode` | `GroupedColumnMode` | 해당 없음 (필수) | 그룹 기준 열의 배치 방식. |
| `declaredRank?` | `ReadonlyMap<string, number>` | 미기재 | 정의에 적힌 열 ID별 원래 순위. |

반환: `C[]`

관련: [`GroupedColumnMode`](api-renderers-core.md#groupedcolumnmode)

### `canDropColumn`

함수 · `packages/renderers/core/src/columns/columnOrder.ts`

헤더 드래그로 `columnId` 를 `targetId` 곁에 놓을 수 있는지 본다 — 표시 전용 열·자기 자신·고정 상태가 다른 열·그룹핑 중인 열·부모가 다른 열이면 거짓이다.

```ts
function canDropColumn<T extends RowData>(table: Table<T>, columnId: string, targetId: string): boolean
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `table` | `Table<T>` | 해당 없음 (필수) | 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스. |
| `columnId` | `string` | 해당 없음 (필수) | 대상 열의 ID. |
| `targetId` | `string` | 해당 없음 (필수) | 끌어 놓을 위치의 대상 열 ID. |

반환: `boolean`

### `canExpandRow`

함수 · `packages/renderers/core/src/body/columns.ts`

이 행이 펼쳐질 수 있는가 — `tableOptions.getRowCanExpand` 가 있으면 그 판단을 따른다

```ts
function canExpandRow<T extends RowData>(row: Row<T>, table: Table<T>): boolean
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `row` | `Row<T>` | 해당 없음 (필수) | 대상 행. |
| `table` | `Table<T>` | 해당 없음 (필수) | 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스. |

반환: `boolean`

### `canMoveColumn`

함수 · `packages/renderers/core/src/columns/columnOrder.ts`

그 방향으로 옮길 자리가 있나 — 메뉴 항목을 보일지 정한다.

```ts
function canMoveColumn<T extends RowData>(table: Table<T>, columnId: string, direction: "left" | "right"): boolean
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `table` | `Table<T>` | 해당 없음 (필수) | 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스. |
| `columnId` | `string` | 해당 없음 (필수) | 옮길 열이나 열 그룹의 ID. |
| `direction` | `"left" \| "right"` | 해당 없음 (필수) | 옮길 방향. |

반환: `boolean`

### `clampWidth`

함수 · `packages/renderers/core/src/columns/resize.ts` · 안내: [필터 구역 배치 › 옆 패널 폭](guides/filter-layout.md#옆-패널-폭)

폭을 정수로 반올림해 `min`~`max` 범위 안으로 자른다.

```ts
function clampWidth(width: number, min: number, max: number): number
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `width` | `number` | 해당 없음 (필수) | 현재 폭(px). |
| `min` | `number` | 해당 없음 (필수) | 허용할 최소 폭(px). |
| `max` | `number` | 해당 없음 (필수) | 허용할 최대 폭(px). |

반환: `number`

### `columnHeaderText`

함수 · `packages/renderers/core/src/menus/columnMenu.ts`

헤더 문자열 — 헤더가 문자열이면 그것, 아니면 id

```ts
function columnHeaderText<T extends RowData>(ctx: Pick<ColumnMenuCtx<T>, "column">): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `ctx` | `Pick<ColumnMenuCtx<T>, "column">` | 해당 없음 (필수) | 실행이나 렌더링에 사용할 문맥. |

반환: `string`

관련: [`ColumnMenuCtx`](api-renderers-core.md#columnmenuctx)

### `columnPinOffset`

함수 · `packages/renderers/core/src/columns/pinning.ts`

고정 열 칸의 sticky 자리 — 왼쪽은 `getStart("left")`, 오른쪽은 `getAfter("right")`. 고정이 아니면 undefined.
화면 키트는 `position: sticky` 와 이 값으로 칸을 붙이고, `boundary` 면 경계선을 긋는다.

```ts
function columnPinOffset<T extends RowData>(column: Column<T, unknown>): PinOffset | undefined
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column` | `Column<T, unknown>` | 해당 없음 (필수) | 대상 열. |

반환: `PinOffset \| undefined`

관련: [`PinOffset`](api-renderers-core.md#pinoffset)

### `columnResizeHandlers`

함수 · `packages/renderers/core/src/columns/resize.ts`

헤더 폭 조절 손잡이의 처리기 — 렌더 함수(헤더 슬롯) 안에서도 부를 수 있게 훅이 아닌 순수 함수다.

```ts
function columnResizeHandlers<T extends RowData>(header: Header<T, unknown>): ColumnResizeHandlers
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `header` | `Header<T, unknown>` | 해당 없음 (필수) | 손잡이가 붙는 TanStack 헤더. |

반환: `ColumnResizeHandlers`

### `columnSizeKey`

함수 · `packages/renderers/core/src/body/virtual.ts`

열 폭 지문 — 열 가상화가 캐시한 폭을 버릴 때를 안다. 폭은 재지 않고 열 정의(리사이즈 상태 포함)를 그대로 믿는다.

```ts
function columnSizeKey(columns: ReadonlyArray<{ id: string; getSize: () => number }>): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `columns` | `ReadonlyArray<{ id: string; getSize: () => number }>` | 해당 없음 (필수) | 가운데(고정되지 않은) 보이는 잎 열. |

반환: `string`

### `copyToClipboard`

`kokotable/table`에서 내보내는 것과 같은 선언입니다. 설명은 [`copyToClipboard`](api-table-helpers.md#copytoclipboard) 절에 있습니다.

### `countActiveConditions`

함수 · `packages/renderers/core/src/searchSummary.ts`

적용 중인 조건 수 — 값이 있는 컬럼 필터 + 전역검색.
트리거 버튼 배지와 접힌 패널 요약이 같은 수를 보여야 하므로 한 곳에 둔다.

```ts
function countActiveConditions(state: Pick<SearchState, "columnFilters" | "globalFilter" | "columnFilterFns">, operators?: Readonly<Record<string, FilterOperator>>): number
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `state` | `Pick<SearchState, "columnFilters" \| "globalFilter" \| "columnFilterFns">` | 해당 없음 (필수) | 활성 열 필터와 전체 검색어를 셀 검색 상태. |
| `operators?` | `Readonly<Record<string, FilterOperator>>` | 미기재 | 사용할 필터 연산자 목록 또는 연산자 정의. |

반환: `number`

관련: [`SearchState`](api-engine.md#searchstate) · [`FilterOperator`](api-kokotable.md#filteroperator)

### `createRegistry`

`kokotable/engine`에서 내보내는 것과 같은 선언입니다. 설명은 [`createRegistry`](api-engine.md#createregistry) 절에 있습니다.

### `createRowMenuCtx`

함수 · `packages/renderers/core/src/columns/menuItems.ts`

행 메뉴 문맥에 기본 `copy`·`labels` 를 채워 레지스트리용 `RowMenuCtx` 를 만든다.

```ts
function createRowMenuCtx<T extends RowData>(ctx: RowMenuTarget<T>, labels: KokoTableLabels): RowMenuCtx<T>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `ctx` | `RowMenuTarget<T>` | 해당 없음 (필수) | 실행이나 렌더링에 사용할 문맥. |
| `labels` | `KokoTableLabels` | 해당 없음 (필수) | 표시 문구. |

반환: `RowMenuCtx<T>`

관련: [`RowMenuCtx`](api-renderers-core.md#rowmenuctx)

### `createSearchStore`

함수 · `packages/renderers/core/src/searchStore.ts`

스토어 생성 — 모듈 스코프나 `useMemo` 안에서 만든다

```ts
function createSearchStore(options?: CreateSearchStoreOptions): SearchStore
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `options?` | `CreateSearchStoreOptions` | `{}` | 설명 미기재 |

반환: `SearchStore`

관련: [`SearchStore`](api-renderers-core.md#searchstore)

### `createTableMemoryStore`

함수 · `packages/renderers/core/src/tableMemory.ts`

사용자 설정 기억 스토어를 새로 만든다 — 기본은 localStorage 의 `koko-table-memory` key 에 저장한다.
sessionStorage·커스텀 저장소를 쓰거나 기억을 앱 기본 스토어와 나누고 싶을 때 쓰고, `useTableMemory({ store })` 로 넘긴다.
만들 때 저장소에서 기억을 읽어 오고(비동기 저장소면 끝나는 대로), 모양이 틀린 저장값은 버린다.

```ts
function createTableMemoryStore(options?: CreateTableMemoryStoreOptions): TableMemoryStore
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `options?` | `CreateTableMemoryStoreOptions` | `{}` | 설명 미기재 |

반환: `TableMemoryStore`

관련: [`TableMemoryStore`](api-renderers-core.md#tablememorystore)

### `defaultColumnMenuItems`

함수 · `packages/renderers/core/src/columns/menuItems.ts`

기본 컬럼 메뉴 항목 — 레지스트리(`registry` 미지정 시 아이콘 없는 내장 세트)를 해석한 결과.
정렬 / 고정 / 이동 / 숨기기 / 그룹 기준(콜백 있을 때) / 필터 열기(콜백 있을 때) / 너비 초기화(리사이즈 켜져 있을 때) / 헤더 복사.
조건에 맞지 않는 항목은 아예 넣지 않는다 (`hidden` 이 아니라).

```ts
function defaultColumnMenuItems<T extends RowData>(ctx: ColumnMenuContext<T>, labels: KokoTableLabels, registry?: Registry<ColumnMenuItemDef<any>>, headers?: ReadonlyArray<HeaderDef<T>>, builtin?: BuiltinHeaders): Array<ColumnMenuItem<T>>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `ctx` | `ColumnMenuContext<T>` | 해당 없음 (필수) | 열 메뉴의 최소 문맥. |
| `labels` | `KokoTableLabels` | 해당 없음 (필수) | 표시 문구. |
| `registry?` | `Registry<ColumnMenuItemDef<any>>` | `headlessColumnMenuRegistry` | 항목을 꺼낼 컬럼 메뉴 레지스트리. |
| `headers?` | `ReadonlyArray<HeaderDef<T>>` | `[]` | 열 메뉴에서 사용할 헤더 정의 목록. |
| `builtin?` | `BuiltinHeaders` | `HEADLESS_BUILTIN_HEADERS` | 화면 키트의 내장 헤더 정의 — 없으면 아이콘·슬롯 없는 내장 정의. |

반환: `Array<ColumnMenuItem<T>>`

관련: [`Registry`](api-engine.md#registry) · [`ColumnMenuItemDef`](api-table-props.md#columnmenuitemdef) · [`HeaderDef`](api-table-props.md#headerdef) · [`BuiltinHeaders`](api-renderers-core.md#builtinheaders) · [`ColumnMenuItem`](api-renderers-core.md#columnmenuitem)

### `defaultRowMenuItems`

함수 · `packages/renderers/core/src/columns/menuItems.ts`

기본 행 메뉴 항목 — 레지스트리(`registry` 미지정 시 아이콘 없는 내장 세트)를 해석한 결과

```ts
function defaultRowMenuItems<T extends RowData>(ctx: RowMenuTarget<T>, labels: KokoTableLabels, registry?: Registry<RowMenuItemDef<any>>): Array<RowMenuItem<T>>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `ctx` | `RowMenuTarget<T>` | 해당 없음 (필수) | 실행이나 렌더링에 사용할 문맥. |
| `labels` | `KokoTableLabels` | 해당 없음 (필수) | 표시 문구. |
| `registry?` | `Registry<RowMenuItemDef<any>>` | `headlessRowMenuRegistry` | 항목을 꺼낼 행 메뉴 레지스트리. |

반환: `Array<RowMenuItem<T>>`

관련: [`Registry`](api-engine.md#registry) · [`RowMenuItemDef`](api-table-props.md#rowmenuitemdef) · [`RowMenuItem`](api-renderers-core.md#rowmenuitem)

### `defineCellRenderer`

`kokotable/table`에서 내보내는 것과 같은 선언입니다. 설명은 [`defineCellRenderer`](api-table-helpers.md#definecellrenderer) 절에 있습니다.

### `defineHeader`

`kokotable/table`에서 내보내는 것과 같은 선언입니다. 설명은 [`defineHeader`](api-table-helpers.md#defineheader) 절에 있습니다.

### `defineRenderer`

함수 · `packages/renderers/core/src/renderer.tsx` · 안내: [모양 바꾸기 › 앱의 모든 표에 적용하기](guides/shapes.md#앱의-모든-표에-적용하기)

렌더러 위에 바꿀 것만 얹는다 — 부품은 이름마다 바꾸고, 모양은 자리마다 이어 붙이고, 기본값은 키마다 덮는다.

```ts
function defineRenderer(base: Renderer, extra?: Renderer): Renderer
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `base` | `Renderer` | 해당 없음 (필수) | 속성은 [`Renderer`](api-renderers-core.md#renderer) |
| `extra?` | `Renderer` | `{}` | 속성은 [`Renderer`](api-renderers-core.md#renderer) |

반환: `Renderer`

관련: [`Renderer`](api-renderers-core.md#renderer)

### `describeExpression`

함수 · `packages/renderers/core/src/formulaColumns/expression.ts`

수식의 `{key}` / `key` 를 컬럼 헤더로 바꿔 사람이 읽을 형태로 만든다 (카드·미리보기용)

```ts
function describeExpression(expr: string, fields: ReadonlyArray<VirtualColumnField>): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `expr` | `string` | 해당 없음 (필수) | 값을 계산할 식 열 표현식. |
| `fields` | `ReadonlyArray<VirtualColumnField>` | 해당 없음 (필수) | 표현식에서 참조할 수 있는 필드 목록. |

반환: `string`

관련: [`VirtualColumnField`](api-renderers-core.md#virtualcolumnfield)

### `displayColumnId`

함수 · `packages/renderers/core/src/columns/displayColumnIds.ts`

앱이 준 표시 열 id — 접두가 없으면 붙인다(`"no"` → `"koko-row-no"`). 접두가 있어야 열 메뉴 · 정렬 · 필터에서 빠진다

```ts
function displayColumnId(id: string): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `id` | `string` | 해당 없음 (필수) | 설명 미기재 |

반환: `string`

### `downloadCsvText`

함수 · `packages/renderers/core/src/screen/export.ts`

일반 표와 피벗 표의 CSV 내려받기

```ts
function downloadCsvText(text: string, name: string): void
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `text` | `string` | 해당 없음 (필수) | 설명 미기재 |
| `name` | `string` | 해당 없음 (필수) | 설명 미기재 |

### `editFormColumns`

함수 · `packages/renderers/core/src/body/useEditForm.ts`

편집 창에 놓을 열 — 표시 전용 열을 빼고 `edit` 가 켜진 말단 열

```ts
function editFormColumns<T extends RowData>(table: Table<T>): Array<Column<T, unknown>>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `table` | `Table<T>` | 해당 없음 (필수) | 설명 미기재 |

반환: `Array<Column<T, unknown>>`

### `editingOf`

함수 · `packages/renderers/core/src/body/useTableEditing.ts`

정의의 편집 설정 — 임베드면 없음. 표 옵션 `edit`, 없으면 편집 열(`edit` 가 있는 열)이 하나라도 있을 때 빈 설정(칸 편집). 둘 다 없으면 `undefined`.

```ts
function editingOf<T extends RowData>(definition: Pick<TableDefinition<T>, "columns" | "edit" | "embed">): EditingOptions<T> | undefined
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `definition` | `Pick<TableDefinition<T>, "columns" \| "edit" \| "embed">` | 해당 없음 (필수) | 표 정의(열 · `edit`). |

반환: `EditingOptions<T> \| undefined`

관련: [`EditingOptions`](api-renderers-core.md#editingoptions)

### `errorStatus`

함수 · `packages/core/src/server/transport.ts`

axios(`response.status`)·fetch 래퍼(`status`) 양쪽에서 HTTP 상태를 읽는다

```ts
function errorStatus(error: unknown): number | undefined
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `error` | `unknown` | 해당 없음 (필수) | 실패 원인을 담은 오류. |

반환: `number \| undefined`

### `evaluateExpression`

함수 · `packages/core/src/formulaColumns/evaluate.ts`

산술 수식을 행 값으로 평가한다. 열 값 NULL 은 0, 0 으로 나누면 `null`(뒤 산술까지 `null`).
검증을 통과한 식만 넣는다 — 문법 오류는 throw 한다.

```ts
function evaluateExpression(row: unknown, expr: string): unknown
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `row` | `unknown` | 해당 없음 (필수) | 대상 행. |
| `expr` | `string` | 해당 없음 (필수) | 값을 계산할 식 열 표현식. |

반환: `unknown`

### `evaluateTemplate`

함수 · `packages/core/src/formulaColumns/evaluate.ts`

문자열 템플릿 평가 — `{field}` 를 행 값으로 치환한다. NULL·안전하지 않은 경로는 빈 문자열

```ts
function evaluateTemplate(row: unknown, template: string): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `row` | `unknown` | 해당 없음 (필수) | 대상 행. |
| `template` | `string` | 해당 없음 (필수) | {필드} 자리를 행 값으로 치환할 문자열 템플릿. |

반환: `string`

### `explicitWidth`

함수 · `packages/renderers/core/src/columns/pinning.ts`

셀 너비를 고정해야 하는가 — 고정하면 그 값, 아니면 `undefined`(내용에 맞게 자동).

TanStack 은 미지정 컬럼에도 기본 size 150 을 채워 `column.getSize()` 가 항상 숫자다.
그 값을 그대로 셀에 박으면 참조번호 같은 짧은 컬럼이 150px 을 차지한다. 그래서
**컬럼 정의에 size 를 적었거나, 사용자가 드래그해 columnSizing 상태가 생겼거나,
고정(pinned) 컬럼**일 때만 너비를 고정하고 나머지는 브라우저 표 레이아웃에 맡긴다.

```ts
function explicitWidth<T extends RowData>(column: Column<T, unknown>, table: Table<T>): number | undefined
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `column` | `Column<T, unknown>` | 해당 없음 (필수) | 대상 열. |
| `table` | `Table<T>` | 해당 없음 (필수) | 표 인스턴스. |

반환: `number \| undefined`

### `filterFieldName`

함수 · `packages/renderers/core/src/filters/filterInput.ts`

필드 머리글을 접근성 이름으로 — 글자가 아니면 컬럼 id 를 쓴다

```ts
function filterFieldName(field: Pick<FilterField, "header" | "id">): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `field` | `Pick<FilterField, "header" \| "id">` | 해당 없음 (필수) | 필터 필드. |

반환: `string`

관련: [`FilterField`](api-engine.md#filterfield)

### `filterInputKindOfVariant`

함수 · `packages/renderers/core/src/filters/filterInput.ts`

variant 의 기본 입력 종류 — kind 가 없는 컬럼과 editor 없는 kind 의 마지막 폴백.
`custom` 은 그릴 방법이 없어 `undefined` 다(텍스트로 떨어뜨리면 값 모양이 안 맞아 조용히 0건이 된다).

```ts
function filterInputKindOfVariant<V extends FilterVariant>(variant: V): (typeof VARIANT_INPUTS)[V]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `variant` | `V` | 해당 없음 (필수) | 필드의 입력 variant. |

반환: `(typeof VARIANT_INPUTS)[V]`

관련: [`FilterVariant`](api-kokotable.md#filtervariant)

### `filterStatusLabel`

함수 · `packages/renderers/core/src/screen/filterStatus.ts`

미적용 상태의 문구 — "변경" · "추가" · "제거".

```ts
function filterStatusLabel(ui: KokoUiLabels, status: Exclude<ConditionStatus, "applied">): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `ui` | `KokoUiLabels` | 해당 없음 (필수) | Provider `labels.ui`. |
| `status` | `Exclude<ConditionStatus, "applied">` | 해당 없음 (필수) | 적용되지 않은 항목의 상태. |

반환: `string`

관련: [`ConditionStatus`](api-renderers-core.md#conditionstatus)

### `forgetDisplayColumns`

함수 · `packages/renderers/core/src/tableMemory.ts`

저장용 순서 — 표시 전용 열은 구조라 기억하지 않는다

```ts
function forgetDisplayColumns(order: readonly string[] | undefined): string[] | undefined
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `order` | `readonly string[] \| undefined` | 해당 없음 (필수) | 표시 전용 열 ID를 제거할 열 순서. |

반환: `string[] \| undefined`

### `formatAggValue`

함수 · `packages/core/src/grouping/aggregateText.ts`

집계 값의 글자 — 그룹 줄의 칩 · 한 줄 그룹 · 합계 줄이 모두 이것을 쓴다.

1. 정의에 `format` 이 있으면 그것(내장 `ratio` 는 퍼센트).
2. 결과가 열의 값과 같은 단위인 함수(`inheritFormat` — 합계 · 평균 · 최소 · 최대 …)는 열의 표기를 따른다.
   금액 열의 합계는 `₩46,000`, 날짜 열의 최대는 `2026-11-30`.
3. 그 밖(개수 등)은 숫자 규칙 — 정수는 천 단위 구분, 소수는 최대 2자리. 숫자가 아니면 글자 그대로.

```ts
function formatAggValue(value: unknown, fn?: AggregationId, registry?: Registry<AggregationDef>, locale?: string, column?: ColumnMetaSource): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `unknown` | 해당 없음 (필수) | 화면에 표시할 집계 결과 값. 없으면 빈 글자. |
| `fn?` | `AggregationId` | 미기재 | 집계 함수 id. |
| `registry?` | `Registry<AggregationDef>` | `aggregations` | 집계 레지스트리. 안 주면 앱 전체 기본(`aggregations`). |
| `locale?` | `string` | 미기재 | 숫자 로캘. 안 주면 앱 기본. |
| `column?` | `ColumnMetaSource` | 미기재 | 집계한 열의 정의(`column.columnDef`). 안 주면 열의 표기를 쓰지 않는다. |

반환: `string`

관련: [`AggregationId`](api-kokotable.md#aggregationid) · [`Registry`](api-engine.md#registry) · [`AggregationDef`](api-kokotable.md#aggregationdef) · [`ColumnMetaSource`](api-engine.md#columnmetasource)

### `formatConditionValue`

함수 · `packages/renderers/core/src/searchSummary.ts`

필터 값 하나를 사람이 읽는 문자열로.

kind 가 있으면 kind 의 `describe`(값 없는 연산자·빈 값은 공통 처리), 없으면 값 모양으로
추정하는 core `describeFilterValue` 의 일반 규칙:
- 값 없는 연산자(`empty`/`hasChild` …) → `-`
- 선택지가 있으면 값 대신 라벨
- 두 원소 범위(숫자·날짜) → `a ~ b`, 그 외 배열은 쉼표
- 관계(`groups`)/선형(`terms`) 은 요약 문구

```ts
function formatConditionValue(value: unknown, options?: FormatConditionValueOptions): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `unknown` | 해당 없음 (필수) | 조건 요약에 표시할 필터 값. |
| `options?` | `FormatConditionValueOptions` | `{}` | 설명 미기재 |

반환: `string`

### `formatDateDigits`

함수 · `packages/renderers/core/src/filters/date.ts`

숫자만 남겨 `YYYY-MM-DD` 모양으로 — 입력 중간 상태도 `2026-0` 처럼 보여 준다

```ts
function formatDateDigits(raw: string): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `raw` | `string` | 해당 없음 (필수) | 숫자만 추출해 날짜 형식으로 배치할 입력 문자열. |

반환: `string`

### `groupRowState`

함수 · `packages/renderers/core/src/body/useGroupRow.ts`

`useGroupRow` 와 같은 계산을 훅 없이 — 그룹 행을 반복문 안에서 그리는 렌더러용(`ctx.labels` 를 준다).

```ts
function groupRowState<T extends RowData>(item: Extract<FlatItem<T>, { type: "group" }>, ctx: GroupRowContext<T>, virtualIndex?: number): UseGroupRowReturn<T>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `item` | `Extract<FlatItem<T>, { type: "group" }>` | 해당 없음 (필수) | 그룹 항목. |
| `ctx` | `GroupRowContext<T>` | 해당 없음 (필수) | 표에서 읽는 것. |
| `virtualIndex?` | `number` | 미기재 | 가상화 중이면 그 항목 번호. |

반환: `UseGroupRowReturn<T>`

관련: [`FlatItem`](api-engine.md#flatitem)

### `headerGroupPinOffset`

함수 · `packages/renderers/core/src/columns/pinning.ts`

묶음 머리 칸(다단 헤더 윗줄)의 sticky 자리 — **아래 잎이 전부 같은 쪽에 고정됐을 때만** 따라간다.

고정은 잎에 걸린다. 그대로 두면 아랫줄만 sticky 가 되어
가로 스크롤 때 묶음 머리가 떨어진다. 오프셋은 **첫 잎**(오른쪽이면 마지막 잎)의 값을 그대로 쓴다.

```ts
function headerGroupPinOffset<T extends RowData>(header: PinnableHeader<T> | undefined): { side: "left" | "right"; offset: number } | undefined
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `header` | `PinnableHeader<T> \| undefined` | 해당 없음 (필수) | 묶음 머리 헤더 — 잎이면 undefined 를 돌려준다. |

반환: `{ side: "left" \| "right"; offset: number } \| undefined`

### `headerSortHandlers`

함수 · `packages/renderers/core/src/columns/useHeaderCell.ts`

헤더 정렬 버튼의 처리기 — 렌더 함수(헤더 슬롯) 안에서도 부를 수 있게 순수 함수다.

```ts
function headerSortHandlers(sort: SortSource | undefined, columnId: string): HeaderSortHandlers
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `sort` | `SortSource \| undefined` | 해당 없음 (필수) | 정렬 소스. |
| `columnId` | `string` | 해당 없음 (필수) | 대상 열 id. |

반환: `HeaderSortHandlers`

관련: [`SortSource`](api-engine.md#sortsource)

### `headlessColumnMenuDefs`

값 · `packages/renderers/core/src/menus/columnMenu.ts`

아이콘 없는 기본 컬럼 메뉴 — 정렬 / 고정 / 이동 / 숨기기 / 그룹 기준 / 필터 열기 / 너비 초기화 / 헤더 복사.
각 항목의 `when` 이 규칙(`ctx.can`)·상태를 본다. 라벨은 `ctx.labels.ui` 에서 온다.
화면 키트는 같은 id 에 아이콘을 붙여 쓴다.

```ts
const headlessColumnMenuDefs: Array<ColumnMenuItemDef<any>>
```

관련: [`ColumnMenuItemDef`](api-table-props.md#columnmenuitemdef)

### `headlessRowMenuDefs`

값 · `packages/renderers/core/src/menus/rowMenu.ts`

아이콘 없는 기본 행 메뉴 — 말단 행: 행 복사 / 그룹 행: 이 그룹 펼치기·접기, N단계까지 펼치기(단계마다), 하위 펼치기.
화면 키트는 같은 id(펼친 항목은 `expandToDepth.<단계>`·`expandToDepth.all`)에 자기 아이콘을 붙여 쓴다.

```ts
const headlessRowMenuDefs: Array<RowMenuItemDef<any>>
```

관련: [`RowMenuItemDef`](api-table-props.md#rowmenuitemdef)

### `htmlComponents`

값 · `packages/renderers/core/src/html/components.tsx` · 안내: [기본 HTML과 직접 조립하기 › 컴포넌트 바꾸기](guides/headless.md#컴포넌트-바꾸기)

UI 패키지 없이 쓰는 표의 자리 부품 — 행 · 칸 · 단추 · 입력기 · 열 메뉴를 HTML 요소로 그린다.

```ts
const htmlComponents: RendererComponents
```

관련: [`RendererComponents`](api-renderers-core.md#renderercomponents)

### `htmlRenderer`

값 · `packages/renderers/core/src/html/components.tsx` · 안내: [모양 바꾸기 › 앱의 모든 표에 적용하기](guides/shapes.md#앱의-모든-표에-적용하기)

기본 HTML 렌더러 — 렌더러 선언의 예시다. 기본 부품 12개를 클래스 없는 맨 HTML 요소로 적었다(모양은 꾸미지 않았다).
나머지 자리(팝오버 · 메뉴 · 필터 입력기 …)는 이 12개로 그린 공통 구현을 쓴다.
자기 렌더러는 같은 모양으로 적거나 `defineRenderer(htmlRenderer, { parts: { Button: MyButton } })` 처럼 필요한 것만 바꾼다.

```ts
const htmlRenderer: { parts: { Button: ({ variant: _variant, size: _size, ...props }: RendererButtonProps) => Element; Badge: ({ variant: _variant, ...props }: RendererBadgeProps) => Element; Input: (props: DetailedHTMLProps<InputHTMLAttributes<HTMLInputElement>, HTMLInputElement>) => Element; ... 8 more ...; TableCell: (props: Detaile...
```

관련: [`RendererButtonProps`](api-renderers-core.md#rendererbuttonprops) · [`RendererBadgeProps`](api-renderers-core.md#rendererbadgeprops)

### `initialCollapsedKeys`

함수 · `packages/renderers/core/src/grouping/pivot.ts`

시작 접힘 상태 — `"all"` 은 자식이 있는 모든 행, 숫자는 그 깊이 이상의 행을 접는다.
`"none"` 은 빈 집합이다.

```ts
function initialCollapsedKeys(rows: PivotRowNode[], mode: PivotCollapseMode): Set<string>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `rows` | `PivotRowNode[]` | 해당 없음 (필수) | 피벗 행 트리. |
| `mode` | `PivotCollapseMode` | 해당 없음 (필수) | 속성은 [`PivotCollapseMode`](api-renderers-core.md#pivotcollapsemode) |

반환: `Set<string>`

관련: [`PivotRowNode`](api-kokotable.md#pivotrownode) · [`PivotCollapseMode`](api-renderers-core.md#pivotcollapsemode)

### `isBadRequestError`

함수 · `packages/renderers/core/src/body/status.ts`

오류가 HTTP 400(서버가 필터·요청을 해석하지 못함)인지 본다 — `errorStatus` 로 상태를 읽는다.

```ts
function isBadRequestError(error: unknown): boolean
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `error` | `unknown` | 해당 없음 (필수) | 실패 원인을 담은 오류. |

반환: `boolean`

### `isDisplayColumnId`

함수 · `packages/renderers/core/src/columns/displayColumnIds.ts`

표시 전용 열의 id 인지 본다 — `koko-row-` 접두로 판정하며, 컬럼 표시 토글·컬럼 메뉴·드래그가 이것으로 걸러낸다.

```ts
function isDisplayColumnId(id: string): boolean
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `id` | `string` | 해당 없음 (필수) | 항목을 구분하는 ID. |

반환: `boolean`

### `isModifiedClick`

함수 · `packages/renderers/core/src/cells.ts`

브라우저에 맡겨야 하는 클릭인가 — 수정키(Ctrl/Cmd/Shift/Alt)나 왼쪽 버튼이 아닌 클릭.

새 탭·새 창·다운로드는 **SPA 라우터가 흉내 낼 수 없다.** 링크 셀이 이런 클릭까지
`preventDefault()` 하면 사용자는 Ctrl+클릭으로 새 탭을 열 길을 잃는다.
커스텀 링크 렌더러를 등록할 때도 같은 규칙을 쓰라고 내보낸다.

```ts
function isModifiedClick(event: Pick<MouseEvent, "button" | "metaKey" | "ctrlKey" | "shiftKey" | "altKey">): boolean
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `event` | `Pick<MouseEvent, "button" \| "metaKey" \| "ctrlKey" \| "shiftKey" \| "altKey">` | 해당 없음 (필수) | 기본 링크 동작을 유지할 보조 키·마우스 버튼 이벤트. |

반환: `boolean`

### `isRegistry`

`kokotable/engine`에서 내보내는 것과 같은 선언입니다. 설명은 [`isRegistry`](api-engine.md#isregistry) 절에 있습니다.

### `layerRegistry`

함수 · `packages/renderers/core/src/cells.ts`

Provider 레지스트리(덮어쓴 항목만 들어 있다)를 내장 기본 세트 위에 얹는다 — 같은 id 는 Provider 가 이긴다.
Provider 가 비어 있으면 기본 세트 그대로. 같은 (기본, Provider) 조합은 같은 객체를 돌려줘 `useMemo` 의존성으로 쓸 수 있다.
내장 항목을 **빼려면** 전역 레지스트리에서 `with({ remove })` 한 것을 컴포넌트 `registry` prop / `useGrouping({ aggregations })` 에 직접 넘긴다.

```ts
function layerRegistry<Def extends { id: string }>(defaults: Registry<Def>, overlay: Registry<Def> | undefined): Registry<Def>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `defaults` | `Registry<Def>` | 해당 없음 (필수) | 속성은 [`Registry`](api-engine.md#registry) |
| `overlay` | `Registry<Def> \| undefined` | 해당 없음 (필수) | 속성은 [`Registry`](api-engine.md#registry) |

반환: `Registry<Def>`

관련: [`Registry`](api-engine.md#registry)

### `mergeHeadlessConfig`

함수 · `packages/renderers/core/src/provider.tsx`

바깥 설정 위에 입력을 덮는다 — 문구는 키마다, 기본값은 준 키만, 레지스트리는 배열이면 더하고 레지스트리면 바꾼다.

```ts
function mergeHeadlessConfig(base: KokoHeadlessConfig, input: Omit<KokoHeadlessProviderProps, "children">): KokoHeadlessConfig
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `base` | `KokoHeadlessConfig` | 해당 없음 (필수) | 바깥 설정. |
| `input` | `Omit<KokoHeadlessProviderProps, "children">` | 해당 없음 (필수) | 덮을 입력. |

반환: `KokoHeadlessConfig`

관련: [`KokoHeadlessConfig`](api-renderers-core.md#kokoheadlessconfig) · [`KokoHeadlessProviderProps`](api-renderers-core.md#kokoheadlessproviderprops)

### `mergeLabels`

함수 · `packages/renderers/core/src/labels.ts`

라벨 묶음 위에 부분 덮어쓰기를 병합한다 — `operators`·`aggregations`·`aggregationsShort`·`ui` 마다 준 키만 바뀐다. 묶음에 빠진 새 문구는 기본 문구로 채운다.

```ts
function mergeLabels(base: KokoTableLabels, input?: KokoTableLabelsInput): ResolvedTableLabels
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `base` | `KokoTableLabels` | 해당 없음 (필수) | 설명 미기재 |
| `input?` | `KokoTableLabelsInput` | 미기재 | 속성은 [`KokoTableLabelsInput`](api-table-props.md#kokotablelabelsinput) |

반환: `ResolvedTableLabels`

관련: [`KokoTableLabelsInput`](api-table-props.md#kokotablelabelsinput)

### `monthGridDays`

함수 · `packages/renderers/core/src/filters/calendar.ts`

한 달 격자의 칸 목록 — 일요일부터. 이어 그리면 필요한 주만, 아니면 6주(42칸) 고정.
시작만 고른 상태에서 `hover` 가 시작 뒤면 `[start, hover]` 를 미리 칠한다.

```ts
function monthGridDays(props: MonthGridOptions): MonthGridDay[]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `MonthGridOptions` | 해당 없음 (필수) | 설명 미기재 |
| `props.month` | `Date` | 해당 없음 (필수) | 그릴 달(1일). |
| `props.start` | `Date \| null` | 해당 없음 (필수) | 범위 시작(단일 날짜면 고른 날). |
| `props.end` | `Date \| null` | 해당 없음 (필수) | 범위 끝. |
| `props.hover?` | `Date \| null \| undefined` | 미기재 | 범위를 고르는 중 마우스가 올라간 날 — 끝으로 미리 칠한다. |
| `props.blankOutside?` | `boolean \| undefined` | `false` | 앞뒤 달 날짜를 빈 칸으로 둘지 — 달을 이어 그릴 때는 켠다(같은 날이 두 번 나오지 않게). |
| `props.today?` | `Date \| undefined` | `startOfDay(new Date())` | 오늘(기본: 지금). |

반환: `MonthGridDay[]`

### `moveColumn`

함수 · `packages/renderers/core/src/columns/columnOrder.ts`

열이나 열 그룹을 한 칸 왼쪽 또는 오른쪽으로 옮긴다. 그룹에 속한 열은 그 그룹 안에서만 움직인다.

```ts
function moveColumn<T extends RowData>(table: Table<T>, columnId: string, direction: "left" | "right"): void
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `table` | `Table<T>` | 해당 없음 (필수) | 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스. |
| `columnId` | `string` | 해당 없음 (필수) | 옮길 열이나 열 그룹의 ID. |
| `direction` | `"left" \| "right"` | 해당 없음 (필수) | 옮길 방향. |

### `moveColumnTo`

함수 · `packages/renderers/core/src/columns/columnOrder.ts`

`columnId` 를 `targetId` 의 앞/뒤로 옮긴다 (고정한 열이면 `columnPinning`, 아니면 `columnOrder` 상태). 불가하면 아무것도 안 한다.

둘 다 **블록 단위**다 — 그룹 헤더를 끌면 그 그룹의 leaf 가 통째로 움직이고, 그룹 헤더에 놓으면
그 그룹 블록의 앞/뒤에 들어간다. leaf 는 자기 하나를 블록으로 옮긴다.

```ts
function moveColumnTo<T extends RowData>(table: Table<T>, columnId: string, targetId: string, side: DropSide): boolean
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `table` | `Table<T>` | 해당 없음 (필수) | 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스. |
| `columnId` | `string` | 해당 없음 (필수) | 대상 열의 ID. |
| `targetId` | `string` | 해당 없음 (필수) | 열을 끌어 놓을 대상 열 ID. |
| `side` | `DropSide` | 해당 없음 (필수) | 설명 미기재 |

반환: `boolean`

### `niceTicks`

함수 · `packages/renderers/core/src/grouping/pivotChart.ts`

0 을 포함한 범위의 깔끔한 눈금 — 4~6개

```ts
function niceTicks(lo: number, hi: number, count?: number): number[]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `lo` | `number` | 해당 없음 (필수) | 설명 미기재 |
| `hi` | `number` | 해당 없음 (필수) | 설명 미기재 |
| `count?` | `number` | `5` | 설명 미기재 |

반환: `number[]`

### `numberFilterMode`

함수 · `packages/renderers/core/src/filters/number.ts`

연산자가 정하는 숫자 입력 모양.

```ts
function numberFilterMode(operator: FilterField["operator"]): NumberFilterMode
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `operator` | `FilterField["operator"]` | 해당 없음 (필수) | 필드의 지금 연산자. |

반환: `NumberFilterMode`

관련: [`FilterField`](api-engine.md#filterfield)

### `pageRangeText`

함수 · `packages/renderers/core/src/screen/pagination.ts`

`pageIndex` 페이지의 행 범위 문구 — "31–60". 빈 표면 "0"

```ts
function pageRangeText(pageIndex: number, pageSize: number, total: number, locale?: string): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `pageIndex` | `number` | 해당 없음 (필수) | 0부터 시작하는 쪽 번호. |
| `pageSize` | `number` | 해당 없음 (필수) | 쪽당 행 수. PAGE_SIZE_ALL이면 전체 행을 표시한다. |
| `total` | `number` | 해당 없음 (필수) | 전체 행 수. |
| `locale?` | `string` | 미기재 | 숫자 로캘. 안 주면 앱 기본. |

반환: `string`

### `paginationItems`

함수 · `packages/renderers/core/src/screen/pagination.ts`

쪽 단추 줄의 칸 목록 — MUI `Pagination` 과 **같은 칸**을 같은 순서로 낸다. 다른 렌더러가 같은 모양(‹ 1 … 4 5 6 … 20 ›)을 그리게.

```ts
function paginationItems(props: PaginationItemsOptions): PaginationItemModel[]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `PaginationItemsOptions` | 해당 없음 (필수) | 설명 미기재 |
| `props.count` | `number` | 해당 없음 (필수) | 전체 쪽 수 (1 이상). |
| `props.page` | `number` | 해당 없음 (필수) | 지금 쪽 (1부터). |
| `props.siblingCount?` | `number \| undefined` | `1` | 지금 쪽 양옆에 둘 번호 수. |
| `props.boundaryCount?` | `number \| undefined` | `1` | 처음 · 끝에 늘 둘 번호 수. |
| `props.disabled?` | `boolean \| undefined` | `false` | 줄 전체를 끈다. |

반환: `PaginationItemModel[]`

### `parseDateString`

함수 · `packages/renderers/core/src/filters/date.ts`

`YYYY-MM-DD`(앞 10자) 를 로컬 Date 로. 달력에 없는 날(2026-13-40)은 null

```ts
function parseDateString(value: string | null | undefined): Date | null
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `string \| null \| undefined` | 해당 없음 (필수) | 앞 10자를 YYYY-MM-DD로 파싱할 문자열. |

반환: `Date \| null`

### `patchOf`

함수 · `packages/renderers/core/src/body/useTableEditing.ts`

바뀐 칸 → `patch` 객체. 열 id 가 점 경로(`customer.name`)면 그 모양대로 중첩한다.

```ts
function patchOf<T>(changes: ReadonlyArray<readonly [string, unknown]>): Partial<T>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `changes` | `ReadonlyArray<readonly [string, unknown]>` | 해당 없음 (필수) | 열 id 와 새 값. |

반환: `Partial<T>`

### `periodRange`

함수 · `packages/renderers/core/src/filters/date.ts`

연/월(또는 분기) 선택 → `[start, end]` 날짜 문자열 (서버가 종료일을 그 날 전체로 해석하므로 날짜만)

```ts
function periodRange(mode: PeriodMode, year: number, unit: number): [string, string]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `mode` | `PeriodMode` | 해당 없음 (필수) | 월·분기·반기·연도 중 기간 단위. |
| `year` | `number` | 해당 없음 (필수) | 기간의 기준 연도. |
| `unit` | `number` | 해당 없음 (필수) | 월·분기·반기의 1부터 시작하는 번호. |

반환: `[string, string]`

관련: [`PeriodMode`](api-renderers-core.md#periodmode)

### `pinColumnGroup`

함수 · `packages/renderers/core/src/columns/columnOrder.ts`

고정(pin)을 **그룹 전체**에 건다 — 한 그룹의 leaf 중 일부만 고정하면 leaf 가 고정 구역과
가운데 구역으로 갈려 그룹 헤더가 두 조각이 된다. 그룹이 없으면 그 컬럼 하나다.

`column.pin()` 을 leaf 마다 부르지 않고 한 번에 쓴다 — 중간 상태가 렌더되지 않게.

```ts
function pinColumnGroup<T extends RowData>(table: Table<T>, columnId: string, side: "left" | "right" | false): void
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `table` | `Table<T>` | 해당 없음 (필수) | 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스. |
| `columnId` | `string` | 해당 없음 (필수) | 대상 열의 ID. |
| `side` | `"left" \| "right" \| false` | 해당 없음 (필수) | 고정할 왼쪽·오른쪽 위치. false이면 고정을 해제한다. |

### `pivotAggOptions`

함수 · `packages/renderers/core/src/grouping/usePivotConfig.ts`

필드에 허용할 집계 — 날짜의 최솟값 · 최댓값은 숫자로 견줄 수 없어(차트 · 집계 조건) 뺀다

```ts
function pivotAggOptions(field: PivotField): Array<Lowercase<PivotAggFunc>>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `field` | `PivotField` | 해당 없음 (필수) | 피벗 필드. |

반환: `Array<Lowercase<PivotAggFunc>>`

관련: [`PivotField`](api-table-props.md#pivotfield) · [`PivotAggFunc`](api-kokotable.md#pivotaggfunc)

### `pivotChartColor`

함수 · `packages/renderers/core/src/grouping/pivotChart.ts` · 안내: [피벗 색칠 · 차트 › 차트 라이브러리로 직접 그리기 — pivot.chart()](guides/pivot-visuals.md#차트-라이브러리로-직접-그리기--pivotchart)

계열 순서의 기본 색 — `--koko-chart-1`…`8` 을 먼저 보고, 없으면 밝은 · 어두운 화면에 맞춘 기본 색.
여덟을 넘는 계열은 돌려 쓰지 않고 회색이다(차트 추천이 열 개 넘는 계열을 '기타'로 접는다).

```ts
function pivotChartColor(index: number): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `index` | `number` | 해당 없음 (필수) | 계열 순서(0 부터). |

반환: `string`

### `pivotFieldsFromColumns`

함수 · `packages/renderers/core/src/grouping/usePivotConfig.ts` · 안내: [피벗 설정 패널 › 고를 수 있는 열](guides/pivot-panel.md#고를-수-있는-열)

표의 열 정의 → 피벗 필드. 값을 읽는 열(접근자가 있는 열)만 — 선택 · 행 번호 같은 표시 열은 뺀다.
숫자 열이 `group` 에 적은 단위는 피벗에서도 고를 수 있다. 직접 정한 간격(`range:5000`)은 피벗에 없는 단위라 뺀다.

```ts
function pivotFieldsFromColumns<T extends RowData>(columns: TableColumnDefs<T>): PivotField[]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `columns` | `TableColumnDefs<T>` | 해당 없음 (필수) | 표의 열 정의. |

반환: `PivotField[]`

관련: [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) · [`PivotField`](api-table-props.md#pivotfield)

### `pivotSpecKey`

함수 · `packages/renderers/core/src/grouping/usePivotConfig.ts`

명세 비교용 글 — 축 · 값 · 조건 · 깊이 · 상한

```ts
function pivotSpecKey(spec: PivotSpec): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `spec` | `PivotSpec` | 해당 없음 (필수) | 속성은 [`PivotSpec`](api-kokotable.md#pivotspec) |

반환: `string`

관련: [`PivotSpec`](api-kokotable.md#pivotspec)

### `pivotTransformOptions`

함수 · `packages/renderers/core/src/grouping/usePivotConfig.ts`

필드에 허용할 축 변환 — 적은 것이 없으면 날짜 · 시각은 날짜 단위(`date` 가 하루라 `"none"` 은 없다), 그 외는 `"none"` 뿐

```ts
function pivotTransformOptions(field: PivotField): ColumnTransform[]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `field` | `PivotField` | 해당 없음 (필수) | 피벗 필드. |

반환: `ColumnTransform[]`

관련: [`PivotField`](api-table-props.md#pivotfield) · [`ColumnTransform`](api-engine.md#columntransform)

### `quickRanges`

함수 · `packages/renderers/core/src/filters/date.ts`

빠른 기간 — 범위 달력 위의 칩. 서버 토큰(inPeriod)이 아니라 구체 날짜를 채운다. `id` 는 같은 뜻의 기간 토큰이고 범위도 그것과 같다(이번 주는 월요일부터)

```ts
function quickRanges(now?: Date, ui?: KokoUiLabels): Array<{ id: string; label: string; range: [Date, Date] }>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `now?` | `Date` | `new Date()` | 상대 기간을 계산할 기준 시각. |
| `ui?` | `KokoUiLabels` | `DEFAULT_UI_LABELS` | 칩 문구를 읽을 UI 라벨 (`period*`). 주지 않으면 기본 한국어. |

반환: `Array<{ id: string; label: string; range: [Date, Date] }>`

### `reconcileTableMemory`

함수 · `packages/renderers/core/src/tableMemory.ts`

기억을 **지금 컬럼 구성에 맞춘다** — 같은 key 로 컬럼이 바뀌는 화면(컬럼 정의가 사용자 데이터라 수시로 바뀌는 경우)에서
저장된 기억이 새 열의 설정을 덮어쓰지 않게 한다.

지금 없는 id 는 순서·표시·폭·고정에서 **버리고**, 지금 있는데 기억에 없는 id 는 **손대지 않는다** —
순서에 없는 컬럼은 TanStack 이 기본 자리(뒤)로 흘리고, 표시·폭·고정은 값이 없으면 정의 기본값이다.
기억 전체를 버리지 않으므로 **남아 있는 열의 폭·순서는 지켜진다**(지문을 key 에 섞는 방식은 그것까지 잃는다).

표시 전용 열(`koko-row-*`)은 사용자가 정한 순서가 아니라 **구조**다. 순서를 복원할 때 지금 표의 자리에
그대로 끼워 넣는다 — 기억된 순서에 없다고 걸러 내면 TanStack 이 뒤로 흘려 "모두 펼치기" 열이 마지막 칸으로
간다. 저장할 때도 빼 두므로, 소비 앱이 표시 열을 켜고 끄더라도 기억이 깨지지 않는다.

```ts
function reconcileTableMemory(memory: TableMemory, columnIds: readonly string[]): TableMemory
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `memory` | `TableMemory` | 해당 없음 (필수) | 속성은 [`TableMemory`](api-renderers-core.md#tablememory) |
| `columnIds` | `readonly string[]` | 해당 없음 (필수) | 현재 열 ID 목록. |

반환: `TableMemory`

관련: [`TableMemory`](api-renderers-core.md#tablememory)

### `renderCellContent`

함수 · `packages/renderers/core/src/body/cellValue.ts`

셀 값 렌더 — 칸이 값을 그리는 차례 하나(`demo-site/docs/cell-definition.md`):
빈 값(`null` · `undefined` · `""`)이고 빈 값 글자(`cellPlaceholderOf` — 준 것, 링크 열이면 "-")가 있으면 `placeholder` 슬롯 → 끝
(앱의 렌더러를 부르지 않는다) → 컬럼 `cell`(라벨 → 포맷, 앱의 렌더러는 그 글자를 `renderedValue` 로 받음) →
`when` 이 참인 정의(order 순) → `id === dataType` 정의 → 그대로 → `chip` 이면 `chip` 슬롯, `linkOf` 가 있으면 `link` 슬롯이 감싼다.
화면 키트는 자기 장식 슬롯(`placeholder`·`chip`·`link`) 세트를 `base` 로 준다 — 없으면 장식 없이 글자만 그린다.

```ts
function renderCellContent<T extends RowData>(cell: Cell<T, unknown>, options?: CellContentOptions<T>, override?: CellValueOverride, base?: Registry<CellRendererDef>): ReactNode
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `cell` | `Cell<T, unknown>` | 해당 없음 (필수) | 대상 TanStack 셀. |
| `options?` | `CellContentOptions<T>` | `{}` | 링크 클릭 · 레지스트리 · 선택지 문구. |
| `override?` | `CellValueOverride` | 미기재 | 기본 셀 표시를 덮어쓸 값. |
| `base?` | `Registry<CellRendererDef>` | `EMPTY_CELL_REGISTRY` | `options.registry` 가 없을 때 쓸 키트의 기본 레지스트리. |

반환: `ReactNode`

관련: [`CellContentOptions`](api-renderers-core.md#cellcontentoptions) · [`CellValueOverride`](api-renderers-core.md#cellvalueoverride) · [`Registry`](api-engine.md#registry) · [`CellRendererDef`](api-table-props.md#cellrendererdef)

### `rendererTextInputProps`

함수 · `packages/renderers/core/src/filters/text.ts`

교체 입력기도 기본 입력기와 같은 값·접근성 이름·한글 조합·확정 동작을 받는다.

```ts
function rendererTextInputProps(field: FilterField, text: UseTextFilterReturn): RendererTextInputProps
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `field` | `FilterField` | 해당 없음 (필수) | 속성은 [`FilterField`](api-engine.md#filterfield) |
| `text` | `UseTextFilterReturn` | 해당 없음 (필수) | 설명 미기재 |

반환: `RendererTextInputProps`

관련: [`FilterField`](api-engine.md#filterfield) · [`RendererTextInputProps`](api-renderers-core.md#renderertextinputprops)

### `reorderList`

함수 · `packages/renderers/core/src/grouping/useGroupingBar.ts`

`from` 의 항목을 빼서 `to` 위치에 넣은 새 배열

```ts
function reorderList<T>(list: readonly T[], from: number, to: number): T[]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `list` | `readonly T[]` | 해당 없음 (필수) | 원래 배열. |
| `from` | `number` | 해당 없음 (필수) | 뺄 위치. |
| `to` | `number` | 해당 없음 (필수) | 넣을 위치. |

반환: `T[]`

### `resolveAggregateCell`

함수 · `packages/renderers/core/src/body/groupValue.ts`

집계 셀 내용 모델. 그릴 것이 없으면 `null`.

우선순위: `aggRenderOf(column)` → 카테고리형과 boolean 은 `applies(열 종류)` 인 것만(집계 메뉴가 내놓는 후보와 같다.
내장: 카테고리형 `count`·`count_distinct`·`ratio`·`mode`, boolean `count_true`·`count`·`count_distinct`·`ratio`) → 칩
(선택된 함수 = `selection[columnId]`, 없으면 첫 값. 함수가 둘 이상이면 칩을 눌러 바꾼다).
대상은 `aggregationOf(column).enabled` / `aggRenderOf(column)` 이 있거나 `node.aggregates[columnId]` 가 있는 컬럼뿐이다.

```ts
function resolveAggregateCell<T extends RowData>(props: ResolveAggregateCellOptions<T>): AggregateCellModel | null
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `ResolveAggregateCellOptions<T>` | 해당 없음 (필수) | 설명 미기재 |
| `props.column` | `Column<T, unknown>` | 해당 없음 (필수) | 대상 열. |
| `props.node` | `GroupTreeNode<T>` | 해당 없음 (필수) | 대상 그룹 노드. |
| `props.selection` | `Record<string, AggregationId>` | 해당 없음 (필수) | 컬럼별 선택된 함수 |
| `props.onSelect?` | `((columnId: string, fn: AggregationId) => void) \| undefined` | 미기재 | 없으면 칩은 읽기 전용 (메서드 시그니처 — `(id, fn: AggFnKey) => void` 처럼 좁은 콜백도 받는다) |
| `props.registry?` | `Registry<AggregationDef> \| undefined` | 미기재 | 집계 레지스트리 — boolean/카테고리형 컬럼에서 뜻 있는 함수를 고를 때 본다. 미지정 시 전역 `aggregations`. |

반환: `AggregateCellModel \| null`

### `resolveCellAlign`

함수 · `packages/renderers/core/src/cellAlign.ts`

컬럼 정렬 — **헤더·본문 셀·그룹 행 집계 셀이 같은 값**을 쓴다.
우선순위: 컬럼 `align`(`headerMetaOf(column).align`) > 표 옵션(`TableContent cellAlign` /
`features.cellAlign` / Provider `defaults.cellAlign`) > `DEFAULT_CELL_ALIGN`(center).
dataType 으로 자동 판정하지 않는다 — 숫자만 오른쪽, 나머지 왼쪽 식으로 갈라 놓으면 그룹 집계와
어긋나 보였고, 화면마다 기준이 달라졌다. 타입별 정렬이 필요하면 컬럼 정의에서 명시한다.

```ts
function resolveCellAlign(columnDef: { meta?: unknown } | undefined, fallback?: CellAlign): CellAlign
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `columnDef` | `{ meta?: unknown } \| undefined` | 해당 없음 (필수) | 메타를 읽을 열 정의. |
| `fallback?` | `CellAlign` | `DEFAULT_CELL_ALIGN` | 속성은 [`CellAlign`](api-engine.md#cellalign) |

반환: `CellAlign`

관련: [`CellAlign`](api-engine.md#cellalign)

### `resolveFilterGridSize`

함수 · `packages/renderers/core/src/filters/area.ts`

반응형 열 수 → 12분할 격자의 칸 폭. 식 열 섹션 등과 공유한다

```ts
function resolveFilterGridSize(gridCols?: Partial<GridColsConfig> | GridColCount): FilterGridSize
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `gridCols?` | `Partial<GridColsConfig> \| GridColCount` | 미기재 | 한 줄의 필터 수 또는 필터 구역 너비별 필터 수. |

반환: `FilterGridSize`

관련: [`GridColsConfig`](api-renderers-core.md#gridcolsconfig) · [`GridColCount`](api-renderers-core.md#gridcolcount)

### `resolveFilterInputKind`

함수 · `packages/renderers/core/src/filters/filterInput.ts`

필드가 쓸 내장 입력 종류 — 컬럼 `filter.render` · `kind.editor` 같은 앱 정의 입력은 보지 않는다(렌더러가 먼저 본다).
내장 kind 면 그 kind 의 입력, 아니면 variant 의 기본 입력이다.

```ts
function resolveFilterInputKind(field: Pick<FilterField, "kind" | "variant">): FilterInputKind | undefined
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `field` | `Pick<FilterField, "kind" \| "variant">` | 해당 없음 (필수) | 필터 필드. |

반환: `FilterInputKind \| undefined`

관련: [`FilterField`](api-engine.md#filterfield) · [`FilterInputKind`](api-renderers-core.md#filterinputkind)

### `resolveMenuDefs`

함수 · `packages/renderers/core/src/menus/resolve.ts`

레지스트리 항목 → 실제로 보일 항목.
1. `when` 이 거짓인 항목 제거
2. 숫자 `order` 로 정렬 — `order` 가 없는 항목은 레지스트리 위치를 지킨다
   (바로 앞의 `order` 있는 항목 뒤에 붙는다. 그래서 `with({ order: [...] })` 로 정한 자리도 살아 있다)
3. `items` 가 있으면 그 자리에 펼침 (펼쳐진 항목에도 `when` 적용)

```ts
function resolveMenuDefs<Ctx>(defs: ReadonlyArray<MenuItemDef<Ctx>>, ctx: Ctx): Array<MenuItemDef<Ctx>>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `defs` | `ReadonlyArray<MenuItemDef<Ctx>>` | 해당 없음 (필수) | 문맥에 따라 숨김·순서를 해석할 메뉴 정의. |
| `ctx` | `Ctx` | 해당 없음 (필수) | 실행이나 렌더링에 사용할 문맥. |

반환: `Array<MenuItemDef<Ctx>>`

관련: [`MenuItemDef`](api-renderers-core.md#menuitemdef)

### `resolveMenuEntries`

함수 · `packages/renderers/core/src/columns/menuItems.ts`

메뉴 항목 배열을 그릴 줄 목록으로 — 숨김·구분선을 정리하고(`visibleMenuItems`) 라벨·비활성을 값으로 굳힌다.
렌더러는 `divider` 면 구분선, 아니면 항목 하나를 그리고 누를 때 `onSelect` 를 부른다.

```ts
function resolveMenuEntries<Ctx>(items: Array<MenuItemSpec<Ctx>>, ctx: Ctx, onPick?: () => void): MenuEntry[]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `items` | `Array<MenuItemSpec<Ctx>>` | 해당 없음 (필수) | 메뉴 항목 목록. |
| `ctx` | `Ctx` | 해당 없음 (필수) | 항목 콜백에 넘길 문맥. |
| `onPick?` | `() => void` | 미기재 | 항목을 누른 뒤(메뉴 닫기). |

반환: `MenuEntry[]`

관련: [`MenuItemSpec`](api-renderers-core.md#menuitemspec) · [`MenuEntry`](api-renderers-core.md#menuentry)

### `resolvePivotProps`

함수 · `packages/renderers/core/src/config.ts`

표마다 준 값 위에 앱의 피벗 기본값을 깐다.

```ts
function resolvePivotProps<P extends KokoPivotDefaults & { showTotal?: boolean }>(props: P, defaults: KokoTableDefaults): P & Required<KokoPivotDefaults>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `P` | 해당 없음 (필수) | `PivotTable` 에 준 설정. |
| `defaults` | `KokoTableDefaults` | 해당 없음 (필수) | Provider 의 표 기본값. |

반환: `P & Required<KokoPivotDefaults>`

관련: [`KokoPivotDefaults`](api-renderers-core.md#kokopivotdefaults)

### `resolveRendererFilter`

함수 · `packages/renderers/core/src/renderer.tsx`

열, 앱의 종류·입력 방식, 종류 자체 순서로 찾는다. 없으면 각 화면의 기본 입력기를 쓴다.

```ts
function resolveRendererFilter(field: FilterField, config?: RendererFilters, kit?: RendererFilters): FilterRender | undefined
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `field` | `FilterField` | 해당 없음 (필수) | 속성은 [`FilterField`](api-engine.md#filterfield) |
| `config?` | `RendererFilters` | `{}` | 속성은 [`RendererFilters`](api-renderers-core.md#rendererfilters) |
| `kit?` | `RendererFilters` | `{}` | 속성은 [`RendererFilters`](api-renderers-core.md#rendererfilters) |

반환: `FilterRender \| undefined`

관련: [`FilterField`](api-engine.md#filterfield) · [`RendererFilters`](api-renderers-core.md#rendererfilters) · [`FilterRender`](api-engine.md#filterrender)

### `resolveRowActionMenuItems`

함수 · `packages/renderers/core/src/menus/rowMenu.ts`

작업 열과 같은 조건과 행 문맥으로 오른쪽 클릭 메뉴를 만든다.

```ts
function resolveRowActionMenuItems<T extends RowData, Ctx>(actions: ReadonlyArray<TableRowAction<T>>, row: Row<T>, dangerLabel: (label: string) => ReactNode): Array<MenuItemSpec<Ctx>>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `actions` | `ReadonlyArray<TableRowAction<T>>` | 해당 없음 (필수) | 정의의 행 작업 목록. |
| `row` | `Row<T>` | 해당 없음 (필수) | 메뉴를 연 행. |
| `dangerLabel` | `(label: string) => ReactNode` | 해당 없음 (필수) | 위험한 작업의 문구에 화면 키트의 경고 색을 입힌다. |

반환: `Array<MenuItemSpec<Ctx>>`

관련: [`TableRowAction`](api-kokotable.md#tablerowaction) · [`MenuItemSpec`](api-renderers-core.md#menuitemspec)

### `resolveSurroundDensity`

함수 · `packages/renderers/core/src/density.ts`

밀도가 표 밖(필터 · 툴바 · 페이지네이션)까지 정하는 간격. 밀도가 없거나 spacious 면 내장 간격 그대로라,
밀도를 주지 않은 화면은 모양이 바뀌지 않는다.

```ts
function resolveSurroundDensity(density: Density | undefined): SurroundDensitySpec
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `density` | `Density \| undefined` | 해당 없음 (필수) | 속성은 [`Density`](api-renderers-core.md#density) |

반환: `SurroundDensitySpec`

관련: [`Density`](api-renderers-core.md#density)

### `resolveTableProps`

함수 · `packages/renderers/core/src/config.ts`

`props ?? defaults` — `TableContent`/`Pagination` 가 미지정 prop 을 Provider 기본값으로 채울 때 쓴다.
명시한 prop(undefined 가 아닌 것)은 그대로다.

```ts
function resolveTableProps<P extends {
  density?: Density;
  skeletonRows?: number;
  groupRowLayout?: GroupRowLayout;
  groupedColumnMode?: GroupedColumnMode;
  enableColumnMenu?: boolean;
  enableColumnDrag?: boolean;
  stickyHeader?: boolean;
  dimWhileLoading?: boolean | "request";
  columnResizeSpill?: "right" | "none";
  cellOverflow?: "visible" | "hidden";
  detailPanelBackground?: string;
  resizeHandleVisibility?: "hover" | "always";
  maxHeight?: number | string;
  cellAlign?: CellAlign;
  groupCount?: GroupCountDisplay;
  groupedLeafCells?: "show" | "hide";
}>(props: P, defaults: KokoTableDefaults): P
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `P` | 해당 없음 (필수) | 부품에 전달할 속성. |
| `defaults` | `KokoTableDefaults` | 해당 없음 (필수) | 설명 미기재 |

반환: `P`

관련: [`Density`](api-renderers-core.md#density) · [`GroupRowLayout`](api-renderers-core.md#grouprowlayout) · [`GroupedColumnMode`](api-renderers-core.md#groupedcolumnmode) · [`CellAlign`](api-engine.md#cellalign) · [`GroupCountDisplay`](api-renderers-core.md#groupcountdisplay)

### `resolveToolbarLayout`

함수 · `packages/renderers/core/src/screen/layout.ts`

툴바 줄의 배치 — 보일지, 어디에 둘지, 위 여백을 얼마나 둘지.

```ts
function resolveToolbarLayout(input: ToolbarLayoutInput): ToolbarLayout
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `input` | `ToolbarLayoutInput` | 해당 없음 (필수) | 슬롯 유무 · 배치 · 간격. |

반환: `ToolbarLayout`

### `restoreColumnOrder`

함수 · `packages/renderers/core/src/tableMemory.ts`

저장된 순서 + 지금 컬럼 = 쓸 수 있는 순서.

표시 전용 열은 **지금 표에서의 자리**를 그대로 쓰고, 그 사이를 기억된 순서(지금 없는 id 제외)로 채운다.
기억에 없는 새 데이터 열은 자연 순서 그대로 뒤에 남는다.

```ts
function restoreColumnOrder(saved: readonly string[], columnIds: readonly string[]): string[]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `saved` | `readonly string[]` | 해당 없음 (필수) | 복원할 저장 열 순서. |
| `columnIds` | `readonly string[]` | 해당 없음 (필수) | 현재 열 ID 목록. |

반환: `string[]`

### `rowButtonsOf`

함수 · `packages/renderers/core/src/body/useTableEditing.ts`

행 끝 글자 단추를 켤지 — `edit.actions`, 없으면 `onSave` · `onCreate` · `onDelete` 가운데 하나라도 있을 때

```ts
function rowButtonsOf<T>(edit: TableEdit<T> | undefined): { edit: boolean; delete: boolean } | undefined
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `edit` | `TableEdit<T> \| undefined` | 해당 없음 (필수) | 속성은 [`TableEdit`](api-kokotable.md#tableedit) |

반환: `{ edit: boolean; delete: boolean } \| undefined`

관련: [`TableEdit`](api-kokotable.md#tableedit)

### `rowCopyText`

함수 · `packages/renderers/core/src/menus/rowMenu.ts`

행 복사 텍스트 — 보이는 셀 값을 탭으로 잇는다 (스프레드시트에 붙여 넣기 좋게).
선택지가 있는 열(참거짓 포함)은 칸과 같은 **라벨**을 복사한다 — `labels` 는 Provider `labels.ui` 의 "참"·"거짓".
그 밖의 값은 날값 그대로다(숫자에 자릿점을 넣지 않아 붙여 넣은 쪽에서 셈이 된다). 날짜는 내보내기(`formatValueForExport`)와 같은 글

```ts
function rowCopyText<T extends RowData>(row: Row<T>, labels?: Partial<OptionLabels>): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `row` | `Row<T>` | 해당 없음 (필수) | 대상 행. |
| `labels?` | `Partial<OptionLabels>` | 미기재 | 표시 문구를 재정의하는 라벨 묶음. |

반환: `string`

관련: [`OptionLabels`](api-engine.md#optionlabels)

### `rowNumberOf`

함수 · `packages/renderers/core/src/body/columns.ts`

행 번호 — 페이지 오프셋을 반영한다(`pagination.pageIndex * pageSize + row.index + 1`).
`useDataTable` 은 페이지가 잘린 행만 TanStack 에 넣으므로 `row.index` 는 페이지 내 순번이다.

```ts
function rowNumberOf<T extends RowData>(row: Row<T>, table: Table<T>): number
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `row` | `Row<T>` | 해당 없음 (필수) | 대상 행. |
| `table` | `Table<T>` | 해당 없음 (필수) | 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스. |

반환: `number`

### `rowNumberText`

함수 · `packages/renderers/core/src/body/columns.ts`

행 번호 글자 — `rowNumberOf` 를 지역 숫자 꼴로 (`1,234`)

```ts
function rowNumberText<T extends RowData>(row: Row<T>, table: Table<T>): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `row` | `Row<T>` | 해당 없음 (필수) | 대상 행. |
| `table` | `Table<T>` | 해당 없음 (필수) | 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스. |

반환: `string`

### `sameEditValue`

함수 · `packages/renderers/core/src/body/useTableEditing.ts`

두 편집 값이 같은 뜻인가 — 빈 값(`null` · `undefined` · `""`)끼리 같고, 날짜는 시각으로 본다

```ts
function sameEditValue(a: unknown, b: unknown): boolean
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `a` | `unknown` | 해당 없음 (필수) | 설명 미기재 |
| `b` | `unknown` | 해당 없음 (필수) | 설명 미기재 |

반환: `boolean`

### `setColumnGroupVisibility`

함수 · `packages/renderers/core/src/columns/columnOrder.ts`

지정한 그룹에서 표시를 바꿀 수 있는 열만 숨기거나 되살린다.
말단 열의 id를 주면 기존처럼 가장 바깥 그룹에 적용한다.

```ts
function setColumnGroupVisibility<T extends RowData>(table: Table<T>, target: string | Column<T, unknown>, visible: boolean): void
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `table` | `Table<T>` | 해당 없음 (필수) | 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스. |
| `target` | `string \| Column<T, unknown>` | 해당 없음 (필수) | 대상 열 또는 ID. 같은 이름에서 자동으로 만든 ID가 겹치면 열을 직접 넘긴다. |
| `visible` | `boolean` | 해당 없음 (필수) | 묶음 안 열을 표시할지 여부. |

### `slotClass`

함수 · `packages/renderers/core/src/slots.ts`

자리 class 와 상태 class 를 한 문자열로 — 렌더러가 `className` 에 그대로 쓴다.
상태는 참인 것만 붙고, `extra` 는 앱이 준 class 를 뒤에 잇는다.

```ts
function slotClass(slot: KokoSlot, states?: Partial<Record<KokoSlotState, boolean | undefined>> | null, ...extra: Array<string | false | null | undefined>): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `slot` | `KokoSlot` | 해당 없음 (필수) | 자리 이름. |
| `states?` | `Partial<Record<KokoSlotState, boolean \| undefined>> \| null` | 미기재 | 상태 이름 → 참이면 그 상태 class 를 붙인다. |
| `...extra` | `Array<string \| false \| null \| undefined>` | 해당 없음 (필수) | 뒤에 이어 붙일 class (빈 값은 건너뜀). |

반환: `string`

관련: [`KokoSlot`](api-renderers-core.md#kokoslot) · [`KokoSlotState`](api-renderers-core.md#kokoslotstate)

### `slotClassName`

함수 · `packages/renderers/core/src/slots.ts`

자리 이름 → 늘 붙는 class (`"headerCell"` → `"koko-header-cell"`)

```ts
function slotClassName<S extends KokoSlot>(slot: S): (typeof KOKO_SLOT_CLASSES)[S]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `slot` | `S` | 해당 없음 (필수) | koko- 접두사 CSS 클래스 이름을 구할 자리. |

반환: `(typeof KOKO_SLOT_CLASSES)[S]`

관련: [`KokoSlot`](api-renderers-core.md#kokoslot)

### `summarizeSearch`

함수 · `packages/renderers/core/src/searchSummary.ts`

`search.params`(+`draft`) 를 표 데이터로 요약한다

```ts
function summarizeSearch<T extends RowData>(options: SummarizeSearchOptions<T>): SearchSummary
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `options` | `SummarizeSearchOptions<T>` | 해당 없음 (필수) | 설명 미기재 |

반환: `SearchSummary`

### `tableMemoryStore`

값 · `packages/renderers/core/src/tableMemory.ts`

앱 전체 기본 스토어 — `useTableMemory` 가 `store` 를 안 받으면 이것을 쓴다

```ts
const tableMemoryStore: TableMemoryStore
```

관련: [`TableMemoryStore`](api-renderers-core.md#tablememorystore)

### `toDateString`

값 · `packages/renderers/core/src/filters/date.ts`

Date 를 로컬 시간 기준 `YYYY-MM-DD` 문자열로 바꾼다 — `parseDateString` 의 반대다.

```ts
function toDateString(d: Date): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `d` | `Date` | 해당 없음 (필수) | 로컬 연·월·일로 표시할 날짜. |

반환: `string`

### `toRegistry`

`kokotable/engine`에서 내보내는 것과 같은 선언입니다. 설명은 [`toRegistry`](api-engine.md#toregistry) 절에 있습니다.

### `toggleAggregation`

함수 · `packages/renderers/core/src/grouping/aggregation.ts`

명세에서 함수 하나를 켜거나 끈다. 컬럼의 함수가 모두 꺼지면 키 자체를 지운다

```ts
function toggleAggregation(spec: AggregationSpec, columnId: string, fn: AggregationId): AggregationSpec
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `spec` | `AggregationSpec` | 해당 없음 (필수) | 속성은 [`AggregationSpec`](api-engine.md#aggregationspec) |
| `columnId` | `string` | 해당 없음 (필수) | 대상 열의 ID. |
| `fn` | `AggregationId` | 해당 없음 (필수) | 속성은 [`AggregationId`](api-kokotable.md#aggregationid) |

반환: `AggregationSpec`

관련: [`AggregationSpec`](api-engine.md#aggregationspec) · [`AggregationId`](api-kokotable.md#aggregationid)

### `useAggregateChip`

훅 · `packages/renderers/core/src/grouping/aggregateChip.ts` · 안내: [집계와 합계 줄 › 칩 대신 숫자만 보이기](guides/aggregation.md#칩-대신-숫자만-보이기)

집계 칩 하나의 상태 — `"합계: 1,234"` 의 글·접근명·색과 함수 바꾸기 메뉴.

그룹 행 안에 놓이므로 클릭·키보드 이벤트가 행(펼치기 토글)으로 번지지 않게 막는다 —
메뉴가 포털이어도 React 이벤트는 트리를 따라 올라오기 때문에 메뉴에도 `stopPropagation` 을 단다.

```ts
function useAggregateChip(props: UseAggregateChipOptions): UseAggregateChipReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `UseAggregateChipOptions` | 해당 없음 (필수) | 설명 미기재 |
| `props.aggFn` | `AggregationId` | 해당 없음 (필수) | 현재 집계 함수 (내장 키 또는 사용자 집계 id) |
| `props.value` | `unknown` | 해당 없음 (필수) | 표시할 집계 값. 글자·숫자·빈 값은 `formatAggValue` 로 찍고, 그 밖(요소 등)은 키트가 그대로 그린다 |
| `props.onChangeAggFn?` | `((fn: AggregationId) => void) \| undefined` | 미기재 | 함수 변경 콜백. 없으면 읽기 전용 |
| `props.options?` | `AggregationId[] \| undefined` | 미기재 | 메뉴에 올릴 함수. 미지정 시 레지스트리 전체 |
| `props.columnLabel?` | `string \| undefined` | 미기재 | 접근성 라벨 접두 — "금액 합계: 1,234" 처럼 컬럼 이름을 앞에 붙인다 |
| `props.registry?` | `Registry<AggregationDef> \| undefined` | 미기재 | 집계 레지스트리 — 미지정 시 Provider(`useAggregations()`) |
| `props.column?` | `ColumnMetaSource` | 미기재 | 집계한 열의 정의(`column.columnDef`) — 합계 · 최대처럼 열과 단위가 같은 값을 열의 표기(통화 · 단위 · 날짜)로 찍는다 |

반환: `UseAggregateChipReturn`

### `useAggregationChips`

훅 · `packages/renderers/core/src/grouping/useAggregationChips.ts`

집계 함수 선택 칩의 상태 — 컬럼별로 어떤 집계를 그룹 헤더에 띄울지 토글한다.

결과는 `AggregationSpec` 그대로라 `useGrouping({ aggregation })` 에도, 서버 요청의 `aggregation` 에도
같은 값으로 들어간다 — 화면이 모드를 바꿔도 이 상태는 그대로다.

```ts
function useAggregationChips<T extends RowData>(props: UseAggregationChipsOptions<T>): UseAggregationChipsReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `UseAggregationChipsOptions<T>` | 해당 없음 (필수) | 설명 미기재 |
| `props.value` | `AggregationSpec` | 해당 없음 (필수) | 현재 집계 명세 `{ 컬럼: [함수, …] }` |
| `props.onChange` | `(value: AggregationSpec) => void` | 해당 없음 (필수) | 바뀐 집계 명세를 받는다 |
| `props.columns` | `TableColumnDefs<T>` | 해당 없음 (필수) | 집계 후보를 고를 컬럼 정의 — `meta.enableAgg` 이거나 숫자/enum/boolean 컬럼 |
| `props.serverOnly?` | `boolean \| undefined` | `false` | 서버가 계산할 수 있는 함수만 보인다 (정의의 `server: true`) |
| `props.columnIds?` | `string[] \| undefined` | 미기재 | 특정 컬럼만 보이게 좁힌다 |
| `props.registry?` | `Registry<AggregationDef> \| undefined` | 미기재 | 집계 레지스트리 — 미지정 시 Provider(`useAggregations()`) |

반환: `UseAggregationChipsReturn`

### `useAggregations`

훅 · `packages/renderers/core/src/grouping/aggregateChip.ts` · 안내: [확장 계약 설계 › Registry 직접 쓰기](extension-design.md#registry-직접-쓰기)

현재 Provider 의 집계 레지스트리 — core 전역 `aggregations`(내장 세트) 위에 `registries.aggregations`(Provider `aggregations`) 를 얹은 것.
`useGrouping({ aggregations })`·`AggregationChips`·그룹 행 칩이 같은 것을 보게 이 결과를 넘긴다.

```ts
function useAggregations(): Registry<AggregationDef>
```

반환: `Registry<AggregationDef>`

관련: [`Registry`](api-engine.md#registry) · [`AggregationDef`](api-kokotable.md#aggregationdef)

### `useCell`

훅 · `packages/renderers/core/src/body/useCell.ts` · 안내: [기본 HTML과 직접 조립하기 › 영역마다 쓰는 훅](guides/headless.md#영역마다-쓰는-훅)

본문 칸 하나의 상태 — 정렬 · 고정 · 편집(열림 · 늘 입력 · 기다리는 확정) · 오류 · 툴팁과 `koko-cell` class.

편집 진입은 기본 두 번 누름, `editing.activate: "singleClick"` 이면 한 번 클릭(두 번 누름도 같이 둔다),
`"always"` 와 참거짓 칸은 처음부터 입력이다. 칸 안의 입력을 누른 것이 아니면 클릭이 입력에 초점을 옮긴다.

```ts
function useCell<T extends RowData>(cell: Cell<T, unknown>, options?: UseCellOptions<T>): UseCellReturn<T>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `cell` | `Cell<T, unknown>` | 해당 없음 (필수) | 대상 TanStack 셀. |
| `options?` | `UseCellOptions<T>` | `{}` | 편집 상태와 그리기 설정. |

반환: `UseCellReturn<T>`

### `useCollapsibleFilter`

훅 · `packages/renderers/core/src/screen/layout.ts`

필터 구역 접기의 상태 — 제어 / 비제어 겸용에 localStorage 기억, 좁은 화면 자동 접힘, 늦은 마운트 래치까지.

```ts
function useCollapsibleFilter(options: UseCollapsibleFilterOptions): UseCollapsibleFilterReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `options` | `UseCollapsibleFilterOptions` | 해당 없음 (필수) | 접기 옵션 · 좁은 화면 여부 · 제목 · 조건 수. |

반환: `UseCollapsibleFilterReturn`

### `useColumnMenu`

훅 · `packages/renderers/core/src/columns/useColumnMenu.ts` · 안내: [기본 HTML과 직접 조립하기 › 영역마다 쓰는 훅](guides/headless.md#영역마다-쓰는-훅)

헤더 컬럼 메뉴의 상태 — 정렬 / 고정 / 이동 / 숨기기 / 그룹 기준 / 필터 열기 / 너비 초기화 / 헤더 복사.
항목은 Provider `menus.column` 레지스트리에서 오고(`when` 으로 조건부), `items` 가 마지막으로 손본다.
상태(정렬 · 고정 · 순서)가 바뀌면 비활성이 다시 계산되게 매 렌더 새로 만든다.

```ts
function useColumnMenu<T extends RowData>(props: UseColumnMenuOptions<T>): UseColumnMenuReturn<T>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `UseColumnMenuOptions<T>` | 해당 없음 (필수) | 설명 미기재 |
| `props.table` | `Table<T>` | 해당 없음 (필수) | 표 인스턴스. |
| `props.column` | `Column<T, unknown>` | 해당 없음 (필수) | 대상 열. |
| `props.header?` | `Header<T, unknown> \| undefined` | 미기재 | 헤더 인스턴스 — 없으면 표에서 찾는다. |
| `props.sort?` | `SortSource \| undefined` | 미기재 | 정렬 소스 — 없으면 정렬 항목이 빠진다. |
| `props.grouping?` | `string[] \| undefined` | 미기재 | 현재 그룹 기준 — 없으면 `table.getState().grouping`. |
| `props.onGroupingChange?` | `((grouping: string[]) => void) \| undefined` | 미기재 | 있으면 "그룹 기준 추가/제거" 항목이 생긴다. |
| `props.aggregation?` | `AggregationSpec \| undefined` | 미기재 | 열별 집계 명세. |
| `props.onAggregationChange?` | `((next: AggregationSpec) => void) \| undefined` | 미기재 | 있으면(그룹핑 중) "집계" 항목이 생긴다. |
| `props.onOpenFilter?` | `((column: Column<T, unknown>, table: Table<T>) => void) \| undefined` | 미기재 | 있으면 "필터 열기" 항목이 생긴다 — 없으면 Provider `onOpenFilter`. |
| `props.items?` | `ColumnMenuItemsFn<T> \| undefined` | 미기재 | 기본 항목을 받아 손본 항목을 돌려준다. |
| `props.anchor?` | `MenuAnchor \| null \| undefined` | 미기재 | 바깥 앵커 — 요소면 그 아래, 좌표면 그 자리. 있으면 안쪽 버튼 앵커보다 우선한다. |
| `props.onAnchorClose?` | `(() => void) \| undefined` | 미기재 | 바깥 앵커로 연 메뉴를 닫을 때. |
| `props.registry?` | `Registry<ColumnMenuItemDef<any>> \| undefined` | 미기재 | 컬럼 메뉴 레지스트리 — 없으면 Provider `menus.column`. |
| `props.headers?` | `readonly HeaderDef<T>[] \| undefined` | 미기재 | 헤더 정의 목록 — 없으면 Provider `headers`. |
| `props.builtinHeaders?` | `BuiltinHeaders \| undefined` | 미기재 | 화면 키트의 내장 헤더 정의 — 없으면 아이콘 · 슬롯 없는 내장 정의. |

반환: `UseColumnMenuReturn<T>`

### `useColumnPinning`

훅 · `packages/renderers/core/src/columns/pinning.ts`

열 하나의 고정 — 상태 · sticky 자리 · 고정/풀기. 열 메뉴 "왼쪽/오른쪽 고정" 과 같은 동작(`pinColumnGroup`)이다.

```ts
function useColumnPinning<T extends RowData>(table: Table<T>, column: Column<T, unknown>): UseColumnPinningReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `table` | `Table<T>` | 해당 없음 (필수) | 표 인스턴스. |
| `column` | `Column<T, unknown>` | 해당 없음 (필수) | 대상 열. |

반환: `UseColumnPinningReturn`

### `useColumnResizeGuide`

훅 · `packages/renderers/core/src/columns/resizeGuide.ts`

`columnResizeMode: "guide"` — 폭 조절을 **React 밖에서** 끈다.

TanStack 의 `onChange` 는 mousemove 마다 `columnSizingInfo` 를 바꾸므로 표 전체가 다시 그려진다.
여기서는 끄는 동안 **안내선 DOM 하나의 `left` 만** 바꾸고(렌더 0회), 놓는 순간 끄는 열과 바로 오른쪽
이웃을 **한 번의 `setColumnSizing`** 으로 쓴다(렌더 1회).

손잡이의 `mousedown` 을 **캡처 단계에서** 가로채므로 TanStack 의 리사이즈 핸들러도, 헤더의 컬럼 순서
드래그(HTML5 drag)도 시작되지 않는다 — 네이티브 드래그를 끊는 것은 `mousedown` 의 `preventDefault()`
하나뿐이다.

터치는 그대로 TanStack 이 받는다 — 안내선은 마우스 위치를 따라가는 조작이라 touch 로 옮길 이유가 없다.

```ts
function useColumnResizeGuide<T extends RowData>(table: Table<T>, containerRef: RefObject<HTMLElement | null>, guideRef: RefObject<HTMLElement | null>, enabled: boolean): (event: { target: EventTarget | null; button: number; clientX: number; preventDefault: () => void; stopPropagation: () => void }) => void
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `table` | `Table<T>` | 해당 없음 (필수) | 설명 미기재 |
| `containerRef` | `RefObject<HTMLElement \| null>` | 해당 없음 (필수) | 설명 미기재 |
| `guideRef` | `RefObject<HTMLElement \| null>` | 해당 없음 (필수) | 설명 미기재 |
| `enabled` | `boolean` | 해당 없음 (필수) | 설명 미기재 |

반환: `(event: { target: EventTarget \| null; button: number; clientX: number; preventDefault: () => void; stopPropagation: () => void }) => void`

### `useColumnResizeSafety`

훅 · `packages/renderers/core/src/columns/resizeSpill.ts`

폭 조절이 **끝났는데 끝난 줄 모르는** 경우를 끊는다.

TanStack 은 `document` 의 `mouseup` 으로 끝을 안다. 그런데 두 경우에 그 이벤트가 오지 않는다 —
**창 밖에서 손을 뗀 경우**와 **창이 포커스를 잃은 경우**(다른 앱으로 전환·탭 전환). 그러면
`columnSizingInfo.isResizingColumn` 이 그대로 남아 손잡이가 눌린 모양으로 굳고, 오른쪽 열 폭 조절이 끝나지 않아
다음 마우스 움직임에 폭이 따라 움직인다.

그래서 끄는 동안만 둘을 지켜본다.
- `mousemove` 에 **왼쪽 버튼이 눌려 있지 않으면**(`buttons & 1` 이 0) 이미 뗀 것이다
- `blur` 가 오면 더 볼 수 없으니 끝으로 본다

끝낼 때는 TanStack 이 `mouseup` 에서 하는 것과 같은 모양으로 상태를 되돌린다 — 폭(`columnSizing`)은
그대로 두고 **진행 상태만** 비운다. 그래서 그때까지 끈 폭은 지켜진다.

```ts
function useColumnResizeSafety<T extends RowData>(table: Table<T>, enabled: boolean): void
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `table` | `Table<T>` | 해당 없음 (필수) | 설명 미기재 |
| `enabled` | `boolean` | 해당 없음 (필수) | 설명 미기재 |

### `useColumnResizeSpill`

훅 · `packages/renderers/core/src/columns/resizeSpill.ts`

`columnResizeSpill: "right"` — 폭 조절 중 오른쪽 열만 움직이게 한다.

`tableLayout: fixed; width: 100%` 에서 한 열만 바꾸면 열 폭 합이 표 폭과 달라져 브라우저가 **모든** 열을 비례로 다시 나눈다 —
손대지 않은 왼쪽 열까지 움직여 "어디를 끌었는지" 가 눈에서 사라진다. 그래서 끌기 시작에
① 자동 폭이던 열을 지금 그려진 폭으로 `columnSizing` 에 못 박고(합이 표 폭과 같아진다) ② 오른쪽 이웃(표시 전용 열 제외)의 시작 폭·minSize 를 기억한 뒤,
끄는 동안 `columnSizingInfo.deltaOffset` 만큼 이웃이 내주게 `columnSizing` 을 같이 쓴다. 끄는 열 자체는 TanStack 이 움직인다.
`columnResizeMode: "onChange"` 와 함께 쓰는 것을 전제한다 — `onEnd` 면 끄는 열은 끝에, 이웃은 끄는 동안 움직여 잠깐 어긋난다.

```ts
function useColumnResizeSpill<T extends RowData>(table: Table<T>, containerRef: RefObject<HTMLElement | null>, spill: ColumnResizeSpill): void
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `table` | `Table<T>` | 해당 없음 (필수) | 설명 미기재 |
| `containerRef` | `RefObject<HTMLElement \| null>` | 해당 없음 (필수) | 설명 미기재 |
| `spill` | `ColumnResizeSpill` | 해당 없음 (필수) | 설명 미기재 |

### `useColumnVisibility`

훅 · `packages/renderers/core/src/columns/useColumnVisibility.ts`

열 표시 토글 — `visibility: "never"`(값 보관 전용) 과 표시 전용 열은 목록에서 뺀다.
표시 상태는 `useDataTable` 이 제어형으로 들고 있어 토글이 다음 렌더에 되돌아가지 않는다.

```ts
function useColumnVisibility<T extends RowData>(table: Table<T>, options?: UseColumnVisibilityOptions): UseColumnVisibilityReturn<T>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `table` | `Table<T>` | 해당 없음 (필수) | 표 인스턴스. |
| `options?` | `UseColumnVisibilityOptions` | `{}` | 초기화 동작. |

반환: `UseColumnVisibilityReturn<T>`

### `useCompactFilter`

훅 · `packages/renderers/core/src/filters/compact.ts` · 안내: [기본 HTML과 직접 조립하기 › 영역마다 쓰는 훅](guides/headless.md#영역마다-쓰는-훅)

요약 필터의 상태 — 그리드 한 칸에 **현재 조건 문구 한 줄**만 두고, 누르면 팝오버에 원래 편집기를 연다.
조건 줄이 쌓이는 필터가 옆 필터와 다음 줄을 밀어내지 않게 하는 배치다.

```ts
function useCompactFilter(field: FilterField): UseCompactFilterReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `field` | `FilterField` | 해당 없음 (필수) | 필터 필드. |

반환: `UseCompactFilterReturn`

관련: [`FilterField`](api-engine.md#filterfield)

### `useContentState`

훅 · `packages/renderers/core/src/body/status.ts`

콘텐츠 구역(카드 그리드처럼 표 인스턴스가 없는 화면)의 상태 — 오류 · 첫 로딩 · 0건 · 행과 그 문구.

```ts
function useContentState<T extends RowData>(source: AnyContentSource<T>, emptyMessage?: ReactNode): UseContentStateReturn<T>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `source` | `AnyContentSource<T>` | 해당 없음 (필수) | 콘텐츠 소스 또는 테이블 인스턴스. |
| `emptyMessage?` | `ReactNode` | 미기재 | 0건 문구(기본 `labels.ui.empty`). |

반환: `UseContentStateReturn<T>`

관련: [`AnyContentSource`](api-engine.md#anycontentsource)

### `useContextMenu`

훅 · `packages/renderers/core/src/columns/useContextMenu.ts`

커서 위치에 뜨는 우클릭 메뉴의 상태 — 항목을 그릴 줄로 굳히고 누르면 닫는다.
화면 키트는 `position` 에 판을 띄우고 `entries` 를 그린다.

```ts
function useContextMenu<Ctx>(props: UseContextMenuOptions<Ctx>): UseContextMenuReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `UseContextMenuOptions<Ctx>` | 해당 없음 (필수) | 설명 미기재 |
| `props.position` | `MenuPosition \| null` | 해당 없음 (필수) | 커서 위치. null 이면 닫힘. |
| `props.items` | `MenuItemSpec<Ctx>[]` | 해당 없음 (필수) | 메뉴 항목 목록. |
| `props.ctx` | `Ctx` | 해당 없음 (필수) | 항목 콜백에 넘길 문맥. |
| `props.onClose` | `() => void` | 해당 없음 (필수) | 메뉴를 닫는다 — 항목을 누른 뒤에도 부른다. |

반환: `UseContextMenuReturn`

관련: [`UseContextMenuReturn`](api-renderers-core.md#usecontextmenureturn)

### `useDateEditInput`

훅 · `packages/renderers/core/src/body/useEditInput.ts`

날짜 · 날짜시각 편집 입력의 상태 — 값을 날짜와 시각 글로 나눠 들고, 확정할 때 원래 값의 꼴(`Date` · ms · ISO · 글자)로 되돌린다.
포커스 이탈 확정(`commit()`)은 키트가 자기 달력 팝오버로 가는 포커스를 걸러 부른다.

```ts
function useDateEditInput(props: UseDateEditInputOptions): UseDateEditInputReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `UseDateEditInputOptions` | 해당 없음 (필수) | 설명 미기재 |
| `props.value` | `unknown` | 해당 없음 (필수) | 편집할 값. |
| `props.withTime` | `boolean` | 해당 없음 (필수) | 시각까지 고치는 칸(`datetime`)인가. |
| `props.onCommit` | `(value: unknown) => void` | 해당 없음 (필수) | 값 확정. |
| `props.onCancel?` | `(() => void) \| undefined` | 미기재 | 편집 취소. |
| `props.autoFocus` | `boolean` | 해당 없음 (필수) | 열릴 때 첫 입력에 초점을 맞출지. |
| `props.persistent` | `boolean` | 해당 없음 (필수) | 늘 떠 있는 입력 — 값이 그대로면 취소하지 않는다. |
| `props.cancelUnchanged?` | `boolean \| undefined` | `true` | 바뀌지 않은 채 확정(포커스 이탈)하면 편집을 취소할지. 기본 `true`(칸 편집). 줄 편집은 `false` — 칸 사이로 초점이 옮겨 갈 때마다 줄 전체가 닫히면 안 된다. |
| `props.draft?` | `EditDraftSlot \| undefined` | 미기재 | 치던 글을 둘 자리(`CellEditorProps.draft`) — 없으면 입력이 사라질 때 치던 글도 사라진다. |

반환: `UseDateEditInputReturn`

### `useDateField`

훅 · `packages/renderers/core/src/filters/date.ts`

날짜 한 칸(`DateField`)의 달력 상태.

```ts
function useDateField(props: { value: string; onChange: (next: string) => void }): UseDateFieldReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `{ value: string; onChange: (next: string) => void }` | 해당 없음 (필수) | 설명 미기재 |
| `props.value` | `string` | 해당 없음 (필수) | 설명 미기재 |
| `props.onChange` | `(next: string) => void` | 해당 없음 (필수) | 설명 미기재 |

반환: `UseDateFieldReturn`

### `useDateFilter`

훅 · `packages/renderers/core/src/filters/date.ts`

날짜 필터의 상태 — 범위 두 칸 · 날짜 한 칸 · 상대 기간 토큰 · 월/분기/년 선택 가운데 연산자와 컬럼이 정한 모양.

값은 `"2025-01-31"` 처럼 **날짜만** 보낸다. 서버가 이를 그 날 전체(반열림)로 해석하므로,
시각을 붙여 보내면 마지막 날이 통째로 빠진다.

```ts
function useDateFilter(field: FilterField): UseDateFilterReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `field` | `FilterField` | 해당 없음 (필수) | 필터 필드. |

반환: `UseDateFilterReturn`

관련: [`FilterField`](api-engine.md#filterfield)

### `useDateText`

훅 · `packages/renderers/core/src/filters/date.ts`

숫자 8자리 → `YYYY-MM-DD` 자동 포맷 날짜 칸의 상태. 완성된(달력에 있는) 날짜만 확정하고, 지우면 빈 글자를 확정한다.

```ts
function useDateText(props: UseDateTextOptions): UseDateTextReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `UseDateTextOptions` | 해당 없음 (필수) | 설명 미기재 |
| `props.value` | `string` | 해당 없음 (필수) | 확정된 날짜(`YYYY-MM-DD` 또는 빈 글자). |
| `props.onCommit` | `(next: string) => void` | 해당 없음 (필수) | 완성된 날짜(또는 지운 빈 글자)를 받는다. |

반환: `UseDateTextReturn`

### `useEditForm`

훅 · `packages/renderers/core/src/body/useEditForm.ts`

열 선언으로 만든 기본 편집 창의 상태 — 칸 목록 · 값 · 저장. 그리기는 키트가 칸 편집기(`EditCell`)로 한다.

고칠 때는 처음 값과 다른 칸만, 새 행이면 입력한 칸만 `onSubmit` 에 넘긴다. 고르기 목록이 행으로 좁혀지는 열(`edit.options` 함수)은
입력 중인 값으로 다시 좁히고, 지금 값이 목록에서 빠지면 비운다(상위를 바꾸면 하위를 비운다).

```ts
function useEditForm<T extends RowData>(props: UseEditFormOptions<T>): UseEditFormReturn<T>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `UseEditFormOptions<T>` | 해당 없음 (필수) | 속성은 [`UseEditFormOptions`](api-renderers-core.md#useeditformoptions) |
| `props.table` | `Table<T>` | 해당 없음 (필수) | 열을 읽을 표. |
| `props.row?` | `Row<T> \| null \| undefined` | 미기재 | 고칠 행 — 없으면 새 행(빈 값). |
| `props.onSubmit` | `(changes: ReadonlyArray<readonly [columnId: string, value: unknown]>) => void \| Promise<unknown>` | 해당 없음 (필수) | 저장 — 고칠 때는 바뀐 칸만, 새 행이면 입력한 칸만 `[열 id, 값]` 으로 받는다. Promise 면 기다리는 동안 `saving`, 거부되면 창을 닫지 않고 `error`. |
| `props.onClose` | `() => void` | 해당 없음 (필수) | 저장이 끝나면 부른다(창 닫기). |
| `props.optionLabels?` | `Partial<OptionLabels> \| undefined` | 미기재 | 선택지 문구(Provider `labels.ui`). |

반환: `UseEditFormReturn<T>`

관련: [`UseEditFormOptions`](api-renderers-core.md#useeditformoptions) · [`UseEditFormReturn`](api-renderers-core.md#useeditformreturn)

### `useEditInput`

훅 · `packages/renderers/core/src/body/useEditInput.ts`

인라인 편집 입력 하나의 상태 — 입력 글자를 들고 Enter/blur 확정 · Escape 취소 · 고르기 즉시 확정 · 스위치를 다룬다.
날짜 칸은 `useDateEditInput` 을 쓴다.

```ts
function useEditInput<T>(props: UseEditInputOptions<T>): UseEditInputReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `UseEditInputOptions<T>` | 해당 없음 (필수) | 속성은 [`UseEditInputOptions`](api-renderers-core.md#useeditinputoptions) |
| `props.spec` | `EditSpec<T>` | 해당 없음 (필수) | 이 칸의 편집 명세(종류 · 선택지). |
| `props.value` | `unknown` | 해당 없음 (필수) | 편집할 값. |
| `props.row` | `T` | 해당 없음 (필수) | 원본 행 — 함수 꼴 선택지를 좁힐 때 쓴다. |
| `props.onCommit` | `(value: unknown) => void` | 해당 없음 (필수) | 값 확정. |
| `props.onCancel?` | `(() => void) \| undefined` | 미기재 | 편집 취소(Escape). |
| `props.persistent?` | `boolean \| undefined` | `false` | 늘 떠 있는 입력 — 값이 그대로면 취소하지 않는다. |
| `props.cancelOnClickAway?` | `boolean \| undefined` | `false` | 칸 편집(`CellEditorProps.cancelOnClickAway`) — 바뀌지 않은 채 확정(포커스 이탈·Enter)하면 취소해 칸을 닫는다. 줄 편집은 끈다 — 칸 사이로 초점이 옮겨 갈 때 줄이 닫히면 안 된다. |
| `props.draft?` | `EditDraftSlot \| undefined` | 미기재 | 치던 글을 둘 자리(`CellEditorProps.draft`) — 없으면 입력이 사라질 때 치던 글도 사라진다. |

반환: `UseEditInputReturn`

관련: [`UseEditInputOptions`](api-renderers-core.md#useeditinputoptions)

### `useErrorState`

훅 · `packages/renderers/core/src/body/status.ts` · 안내: [기본 HTML과 직접 조립하기 › 영역마다 쓰는 훅](guides/headless.md#영역마다-쓰는-훅)

조회 실패 UI 의 상태 — 400 이면 "필터를 해석할 수 없습니다" 로 가르고, 단추 문구를 준다.

```ts
function useErrorState(error: unknown, title?: ReactNode): UseErrorStateReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `error` | `unknown` | 해당 없음 (필수) | 실패 원인을 담은 오류. |
| `title?` | `ReactNode` | 미기재 | 400 이 아닐 때의 제목(기본 `labels.ui.loadFailed`). |

반환: `UseErrorStateReturn`

### `useExpandAllControl`

훅 · `packages/renderers/core/src/body/selection.ts`

머리의 전체 펼침 칸 — 좌클릭은 모두 펼치기/접기, 오른쪽 클릭은 메뉴(모두 펼치기 / 현재 페이지만 펼치기 / 모두 접기).
"현재 페이지만" 은 지금 페이지의 펼칠 수 있는 행 id 만 기록에 넣어 다음 페이지를 건드리지 않는다.

```ts
function useExpandAllControl<T extends RowData>(table: Table<T>): UseExpandAllControlReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `table` | `Table<T>` | 해당 없음 (필수) | 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스. |

반환: `UseExpandAllControlReturn`

### `useExpandRowControl`

훅 · `packages/renderers/core/src/body/selection.ts`

행 펼침 칸(`expandColumn`)의 상태 — 상세 패널(`renderDetailPanel`)과 짝.

```ts
function useExpandRowControl<T extends RowData>(row: Row<T>, table: Table<T>): UseExpandRowControlReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `row` | `Row<T>` | 해당 없음 (필수) | 대상 행. |
| `table` | `Table<T>` | 해당 없음 (필수) | 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스. |

반환: `UseExpandRowControlReturn`

### `useExport`

훅 · `packages/renderers/core/src/screen/export.ts`

내보내기 단추들의 상태 — 코어 `useTableExport` 에 Provider 포맷터(`useExportFormatters`)를 물리고,
CSV 내려받기와 어댑터(XLSX · PDF · 인쇄) 호출의 진행 상태를 더한다.

```ts
function useExport<T extends RowData>(options: UseExportOptions<T>): UseExportReturn<T>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `options` | `UseExportOptions<T>` | 해당 없음 (필수) | 표 · 어댑터 · 파일 이름 · CSV 옵션. |

반환: `UseExportReturn<T>`

관련: [`UseExportOptions`](api-renderers-core.md#useexportoptions)

### `useExportFormatters`

훅 · `packages/renderers/core/src/useExportFormatters.ts` · 안내: [확장 계약 설계 › Registry 직접 쓰기](extension-design.md#registry-직접-쓰기)

현재 Provider 의 export 포맷터 레지스트리 — core 전역 `exportFormatters`(내장 세트) 위에
`registries.exportFormatters`(Provider `exportFormatters`) 를 얹은 것. 선택지 문구("참"·"거짓")는 Provider `labels.ui` 를 따라
칸과 같은 글로 내보낸다. core 는 Provider 를 모르므로 소비처가 이것을 넘긴다:

```ts
const formatters = useExportFormatters();
const exp = useTableExport(table, adapter, { formatters });
exp.toCsv();                      // Provider 포맷터 · 문구로 찍힌다
toCsv(data, { formatters });      // 훅 없이도 같다
```

```ts
function useExportFormatters(): Registry<ExportFormatterDef>
```

반환: `Registry<ExportFormatterDef>`

관련: [`Registry`](api-engine.md#registry) · [`ExportFormatterDef`](api-kokotable.md#exportformatterdef)

### `useFilterArea`

훅 · `packages/renderers/core/src/filters/area.ts` · 안내: [필터 구역 배치 › 화면의 다른 곳에 놓기 — TableRoot](guides/filter-layout.md#화면의-다른-곳에-놓기--tableroot)

필터 구역의 배치 — 그릴 필드, 격자 칸 폭, 간격, 요약 배치 여부.
`getFilterFields()` 만 요구하므로 표 인스턴스 없이 검색 상태만으로도 그린다(카드 · 차트 화면).

```ts
function useFilterArea<T extends RowData>(props: UseFilterAreaOptions<T>): UseFilterAreaReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `UseFilterAreaOptions<T>` | 해당 없음 (필수) | 속성은 [`UseFilterAreaOptions`](api-renderers-core.md#usefilterareaoptions) |
| `props.table?` | `KokoTableInstance<T> \| undefined` | 미기재 | `useKokoTable` 이 준 표. |
| `props.source?` | `AnyFilterSource<T> \| undefined` | 미기재 | 설명 미기재 |
| `props.direction?` | `"column" \| "grid" \| undefined` | `"column"` | `column` = 세로 일렬(사이드 패널 · 모달), `grid` = 반응형 다열(상단 필터). 기본 `column`. |
| `props.gridCols?` | `Partial<GridColsConfig> \| GridColCount \| undefined` | 미기재 | grid 배치에서 필터 구역 너비별 필터 열 수. 숫자 하나면 모든 너비에서 같다. |
| `props.density?` | `Density \| undefined` | 미기재 | 필터 칸 사이 간격을 정하는 밀도 — 없으면 Provider `defaults.density`. |

반환: `UseFilterAreaReturn`

관련: [`UseFilterAreaOptions`](api-renderers-core.md#usefilterareaoptions)

### `useFilterInput`

훅 · `packages/renderers/core/src/filters/filterInput.ts` · 안내: [기본 HTML과 직접 조립하기 › 영역마다 쓰는 훅](guides/headless.md#영역마다-쓰는-훅)

필터 필드 하나의 공통 상태 — 어떤 입력을 그릴지, 지금 값 · 연산자, 바꾸고 지우는 동작.
필드(`FilterField`)는 `useFilterArea` 나 `toFilterSource(source).getFilterFields()` 가 검색 상태에서 만든다.

```ts
function useFilterInput<V = unknown>(field: FilterField<V>): UseFilterInputReturn<V>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `field` | `FilterField<V>` | 해당 없음 (필수) | 필터 필드. |

반환: `UseFilterInputReturn<V>`

관련: [`FilterField`](api-engine.md#filterfield) · [`UseFilterInputReturn`](api-renderers-core.md#usefilterinputreturn)

### `useFilterModal`

훅 · `packages/renderers/core/src/screen/filterStatus.ts`

필터 모달의 동작 — 검색은 적용 뒤 닫고, 취소는 초안을 적용된 값으로 되돌리고, 초기화는 바로 적용한다.

```ts
function useFilterModal<T extends RowData>(options: UseFilterModalOptions<T>): UseFilterModalReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `options` | `UseFilterModalOptions<T>` | 해당 없음 (필수) | 검색 상태 · 닫기 · 문구. |

반환: `UseFilterModalReturn`

### `useFilterModalTrigger`

훅 · `packages/renderers/core/src/screen/filterStatus.ts`

필터 모달을 여는 단추의 상태 — 열림과 배지 수.

```ts
function useFilterModalTrigger<T extends RowData>(props: UseFilterModalTriggerOptions<T>): UseFilterModalTriggerReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `UseFilterModalTriggerOptions<T>` | 해당 없음 (필수) | 설명 미기재 |
| `props.search` | `Pick<TableSearch<T>, "operators" \| "params">` | 해당 없음 (필수) | 검색 상태 — 배지의 조건 수를 센다. |
| `props.tooltip?` | `string \| undefined` | 미기재 | 단추 툴팁 — 없으면 "필터 설정". |

반환: `UseFilterModalTriggerReturn`

### `useFilterPanelWidth`

훅 · `packages/renderers/core/src/screen/layout.ts`

사이드 필터 패널의 폭 — 기억한 폭 → prop 순으로 시작하고, prop 이 바뀌면 따라가며, 끌기를 마치면 기억한다.

```ts
function useFilterPanelWidth(options: UseFilterPanelWidthOptions): UseFilterPanelWidthReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `options` | `UseFilterPanelWidthOptions` | 해당 없음 (필수) | 폭 · 범위 · 기억 키 · 콜백. |

반환: `UseFilterPanelWidthReturn`

### `useFilterStatus`

훅 · `packages/renderers/core/src/screen/filterStatus.ts`

적용 조건 단추와 창의 상태 — 요약 · 배지 수 · 미적용 강조 · 열림 · 초안 적용.

```ts
function useFilterStatus<T extends RowData>(options: UseFilterStatusOptions<T>): UseFilterStatusReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `options` | `UseFilterStatusOptions<T>` | 해당 없음 (필수) | 검색 상태 · 컬럼 · 강조 · 적용 콜백. |

반환: `UseFilterStatusReturn`

### `useFilterStatusSummary`

훅 · `packages/renderers/core/src/screen/filterStatus.ts`

`summarizeSearch` 의 메모 버전 — 버튼 배지와 내용이 같은 요약을 본다

```ts
function useFilterStatusSummary<T extends RowData>(search: FilterStatusSearch<T>, columns?: TableColumnDefs<T>, compareDraft?: boolean): SearchSummary
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `search` | `FilterStatusSearch<T>` | 해당 없음 (필수) | 적용된 조건과 초안을 제공하는 검색 상태. |
| `columns?` | `TableColumnDefs<T>` | 미기재 | 헤더·선택지를 읽을 컬럼. 없으면 `search.columns`. |
| `compareDraft?` | `boolean` | `true` | 적용된 조건과 초안을 비교해 변경 상태를 표시할지 여부. |

반환: `SearchSummary`

관련: [`FilterStatusSearch`](api-renderers-core.md#filterstatussearch) · [`TableColumnDefs`](api-kokotable.md#tablecolumndefs)

### `useGlobalSearch`

훅 · `packages/renderers/core/src/filters/globalSearch.ts` · 안내: [기본 HTML과 직접 조립하기 › 훅으로 그린 주문 표](guides/headless.md#훅으로-그린-주문-표)

전역 검색 입력의 상태 — 로컬 글자, debounce 적용(Provider `defaults.debounceMs`), Enter 즉시 적용, 대기 표시.
검색 상태가 `auto` 모드면 그쪽이 debounce 하므로 칸의 타이머를 겹치지 않는다.

```ts
function useGlobalSearch<T extends RowData>(props: UseGlobalSearchOptions<T>): UseGlobalSearchReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `UseGlobalSearchOptions<T>` | 해당 없음 (필수) | 속성은 [`UseGlobalSearchOptions`](api-renderers-core.md#useglobalsearchoptions) |
| `props.table?` | `KokoTableInstance<T> \| undefined` | 미기재 | `useKokoTable` 이 준 표 — 그 표의 위쪽 검색창 값을 읽고 쓴다. |
| `props.search?` | `GlobalSearchSource<T> \| undefined` | 미기재 | 설명 미기재 |
| `props.applyOnEnter?` | `boolean \| undefined` | `true` | Enter 로 바로 조회한다. 끄면 Enter · blur 는 draft 만 바꾸고 검색 단추가 적용한다. 기본 true. |
| `props.applyOnChange?` | `boolean \| undefined` | 미기재 | 타이핑만으로 조회한다 — 마지막 입력 뒤 `debounceMs` 가 지나면 적용. 기본은 검색 상태가 `auto` 모드인지. |
| `props.debounceMs?` | `number \| undefined` | 미기재 | `applyOnChange` 의 지연(ms) — 없으면 Provider `defaults.debounceMs`. |
| `props.label?` | `string \| undefined` | 미기재 | 입력 이름표 — 없으면 `labels.ui.globalFilterLabel`. |
| `props.placeholder?` | `string \| undefined` | 미기재 | 자리표시 — 없으면 `labels.ui.globalFilterPlaceholder`. |

반환: `UseGlobalSearchReturn`

관련: [`UseGlobalSearchOptions`](api-renderers-core.md#useglobalsearchoptions)

### `useGroupingBar`

훅 · `packages/renderers/core/src/grouping/useGroupingBar.ts` · 안내: [기본 HTML과 직접 조립하기 › 영역마다 쓰는 훅](guides/headless.md#영역마다-쓰는-훅)

그룹 기준 바의 상태 — 그룹 컬럼 추가·제거·**순서 변경**과 HTML5 끌어 놓기.

순서가 곧 계층이라 제거보다 순서 이동이 더 중요한 조작이다. 끌기는 세 가지다:
1. 칩 → 바 안 다른 틈: 순서 변경
2. 헤더(`GROUP_DRAG_COLUMN_TYPE`) → 바: 그룹 추가 — 그룹 불가 컬럼이면 거부 상태
3. 칩 → 바 밖: 해제 (`dragend` 의 `dropEffect === "none"` 판정)

```ts
function useGroupingBar<T extends RowData>(props: UseGroupingBarOptions<T>): UseGroupingBarReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `UseGroupingBarOptions<T>` | 해당 없음 (필수) | 설명 미기재 |
| `props.grouping` | `string[]` | 해당 없음 (필수) | 상위 → 하위 순서의 그룹 컬럼 |
| `props.onChange` | `(grouping: string[]) => void` | 해당 없음 (필수) | 바뀐 그룹 열 ID 목록을 받는다 |
| `props.columns` | `TableColumnDefs<T>` | 해당 없음 (필수) | 그룹 후보 컬럼 |
| `props.placeholder?` | `string \| undefined` | 미기재 | 그룹핑이 꺼져 있을 때 힌트 문구 — 기본은 `labels.ui.groupingPlaceholder` |
| `props.enableDrag?` | `boolean \| undefined` | `true` | 드래그 조작 (기본 true). 키보드 조작(좌우·제거·추가)은 이 값과 무관하게 늘 된다 |
| `props.transforms?` | `Readonly<Record<string, GroupingTransform>> \| undefined` | 미기재 | 열마다 지금 쓰는 묶는 단위 — 칩에 `주문일 · 월` 처럼 붙인다 |

반환: `UseGroupingBarReturn`

### `useGroupingSettings`

훅 · `packages/renderers/core/src/grouping/useGroupingSettings.ts`

그룹핑 상세 설정(톱니 하나)의 상태 — **집계 함수**·**그룹 컬럼 배치**·서버 "더 보기" 배치 크기 칸을 보일지와 그 값.

셋 다 일반 사용자가 알 필요 없는 설정이라 바에 늘어놓지 않고 팝오버 하나에 모은다.
집계 칸 자체는 `useAggregationChips` 가 그린다.

```ts
function useGroupingSettings<T extends RowData>(props: UseGroupingSettingsOptions<T>): UseGroupingSettingsReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `UseGroupingSettingsOptions<T>` | 해당 없음 (필수) | 설명 미기재 |
| `props.columns` | `TableColumnDefs<T>` | 해당 없음 (필수) | 집계 후보를 고를 컬럼 정의 |
| `props.onChange?` | `((value: AggregationSpec) => void) \| undefined` | 미기재 | 집계 명세 변경 — 없으면 집계 칸이 안 보인다 |
| `props.serverOnly?` | `boolean \| undefined` | 미기재 | 서버가 계산할 수 있는 함수만 |
| `props.registry?` | `Registry<AggregationDef> \| undefined` | 미기재 | 집계 레지스트리 |
| `props.groupedColumnMode?` | `GroupedColumnMode \| undefined` | 미기재 | 그룹 컬럼 배치 |
| `props.onGroupedColumnModeChange?` | `((mode: GroupedColumnMode) => void) \| undefined` | 미기재 | 그룹 컬럼 배치 변경 — 없으면 배치 칸이 안 보인다 |
| `props.batchSize?` | `number \| undefined` | 미기재 | 서버 그룹핑 "더 보기" 배치(기본 100) |
| `props.onBatchSizeChange?` | `((size: number) => void) \| undefined` | 미기재 | 배치 크기 변경 — 없으면 배치 크기 칸이 안 보인다 |
| `props.tooltip?` | `string \| undefined` | 미기재 | 버튼 안내 — 기본 `labels.ui.groupingSettings` |
| `props.transforms?` | `Readonly<Record<string, GroupingTransform>> \| undefined` | 미기재 | 열마다 지금 쓰는 묶는 단위 |
| `props.onTransformChange?` | `((columnId: string, transform: GroupingTransform \| null) => void) \| undefined` | 미기재 | 묶는 단위 변경(`null` = 그대로) — 없으면 묶는 단위 칸이 안 보인다 |
| `props.cascade?` | `Readonly<Record<string, CascadeGrouping>> \| undefined` | 미기재 | 통합 열마다 지금 쓰는 묶는 방식 |
| `props.onCascadeChange?` | `((columnId: string, mode: CascadeGrouping) => void) \| undefined` | 미기재 | 묶는 방식 변경 — 없으면 묶는 방식 칸이 안 보인다 |

반환: `UseGroupingSettingsReturn`

### `useHeaderCell`

훅 · `packages/renderers/core/src/columns/useHeaderCell.ts` · 안내: [기본 HTML과 직접 조립하기 › 영역마다 쓰는 훅](guides/headless.md#영역마다-쓰는-훅)

헤더 칸 하나의 상태 — 헤더 정의 해석 · 규칙(`rules`) · 정렬 · 정렬 위치 · 폭 · 고정 · 끌기(열 순서 · 그룹 바) ·
열 메뉴 · 우클릭을 한곳에서 계산한다. 화면 키트는 `<th>` 에 `className` · `dragHandlers` · `onContextMenu` 를 붙이고
`renderContext(기본 내용)` 으로 헤더 정의의 `render`/`slots` 를 부른다.

정의 적용 순서: `headerDef` → 열의 `header: { label, def }`(id 또는 정의) → Provider `headers[]` 중 `when` 이 참인 첫 정의 → 기본.

```ts
function useHeaderCell<T extends RowData>(header: Header<T, unknown>, options?: UseHeaderCellOptions<T>): UseHeaderCellReturn<T>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `header` | `Header<T, unknown>` | 해당 없음 (필수) | 대상 TanStack 헤더. |
| `options?` | `UseHeaderCellOptions<T>` | `{}` | 그리기 설정. |

반환: `UseHeaderCellReturn<T>`

### `useKokoHeadlessConfig`

훅 · `packages/renderers/core/src/provider.tsx`

가장 가까운 Provider(`KokoHeadlessProvider` 또는 MUI `KokoProvider`)의 설정. 없으면 기본값.

```ts
function useKokoHeadlessConfig(): KokoHeadlessConfig
```

반환: `KokoHeadlessConfig`

관련: [`KokoHeadlessConfig`](api-renderers-core.md#kokoheadlessconfig)

### `useLinearFilter`

훅 · `packages/renderers/core/src/filters/linear.ts`

선형결합 필터("무엇을 몇 개 이상")의 상태.
편집 상태와 값을 가른다 — "항목 추가" 로 막 만든 줄은 대상이 없는 중간 상태라 값에 실리면 표가 통째로 빈다.

```ts
function useLinearFilter(field: FilterField): UseLinearFilterReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `field` | `FilterField` | 해당 없음 (필수) | 필터 필드. |

반환: `UseLinearFilterReturn`

관련: [`FilterField`](api-engine.md#filterfield) · [`UseLinearFilterReturn`](api-renderers-core.md#uselinearfilterreturn)

### `useLinearTargetPicker`

훅 · `packages/renderers/core/src/filters/linear.ts`

선형결합 항목의 대상 고르기 — `searchFn` 이 있으면 입력이 멎은 뒤(`defaults.debounceMs`) 키워드 검색, 없으면 `options` 고정 목록.
둘 다 없을 때만 idx 숫자 칸으로 떨어진다(화면에 PK 를 보이지 않는 것이 원칙이라 마지막 수단이다).

```ts
function useLinearTargetPicker(props: UseLinearTargetPickerOptions): UseLinearTargetPickerReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `UseLinearTargetPickerOptions` | 해당 없음 (필수) | 설명 미기재 |
| `props.term` | `LinearFilterTerm` | 해당 없음 (필수) | 고르는 항목. |
| `props.editor` | `LinearEditorMeta` | 해당 없음 (필수) | 대상 고르기 설정. |

반환: `UseLinearTargetPickerReturn`

### `useLoadedText`

훅 · `packages/renderers/core/src/screen/pagination.ts`

무한 스크롤의 건수 글 — "90 / 전체 1,332건". 전체 건수를 모르면 "90건", 아직 아무것도 못 받았으면 빈 글.

```ts
function useLoadedText<T extends RowData>(more: TableMore, source: AnyPaginationSource<T>): string
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `more` | `TableMore` | 해당 없음 (필수) | `table.more`. |
| `source` | `AnyPaginationSource<T>` | 해당 없음 (필수) | 전체 건수를 읽을 쪽 소스 또는 표. |

반환: `string`

관련: [`TableMore`](api-kokotable.md#tablemore) · [`AnyPaginationSource`](api-engine.md#anypaginationsource)

### `useMonthCalendar`

훅 · `packages/renderers/core/src/filters/calendar.ts`

한 달 달력(앞뒤 화살표가 달린 한 장)의 상태 — 머리를 누르면 달 고르기, 한 번 더 누르면 연 고르기로 올라가고,
고르면 그만큼 내려온다. 화살표는 보고 있는 단계를 따라간다.

```ts
function useMonthCalendar(props: UseMonthCalendarOptions): UseMonthCalendarReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `UseMonthCalendarOptions` | 해당 없음 (필수) | 설명 미기재 |
| `props.month` | `Date` | 해당 없음 (필수) | 보이는 달(1일). |
| `props.onMonthChange` | `(next: Date) => void` | 해당 없음 (필수) | 보이는 달을 바꾼다. |
| `props.picked` | `Date \| null` | 해당 없음 (필수) | 고른 날 — 칠하는 칸은 보고 있는 달이 아니라 이 값이다. |

반환: `UseMonthCalendarReturn`

### `useMultiSelectFilter`

훅 · `packages/renderers/core/src/filters/select.ts`

다중 선택 필터의 상태. 값은 **문자열 배열**로 나간다(서버 `ListFilter` 가 읽는 모양) — 다 빼면 `undefined` 로 "조건 없음".

```ts
function useMultiSelectFilter(field: FilterField): UseMultiSelectFilterReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `field` | `FilterField` | 해당 없음 (필수) | 필터 필드. |

반환: `UseMultiSelectFilterReturn`

관련: [`FilterField`](api-engine.md#filterfield) · [`UseMultiSelectFilterReturn`](api-renderers-core.md#usemultiselectfilterreturn)

### `useNarrowPins`

훅 · `packages/renderers/core/src/columns/pinning.ts`

스크롤 상자의 너비를 재어 `narrowPinOffsets` 를 돌려준다. 고정한 열이 없으면 재지 않는다.

```ts
function useNarrowPins<T extends RowData>(table: Table<T>, ref: RefObject<HTMLElement | null>): PinOffsets | undefined
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `table` | `Table<T>` | 해당 없음 (필수) | 표 인스턴스. |
| `ref` | `RefObject<HTMLElement \| null>` | 해당 없음 (필수) | 표를 담은 스크롤 상자. |

반환: `PinOffsets \| undefined`

관련: [`PinOffsets`](api-renderers-core.md#pinoffsets)

### `useNumberFilter`

훅 · `packages/renderers/core/src/filters/number.ts`

숫자 필터(한 칸 · 범위 · 값 없음)의 상태. 목록 연산자는 `useNumberListFilter` 를 쓴다.
바깥 값이 바뀌면(초기화 · 프리셋 · URL 복원) 칸을 다시 맞추되, 치는 중인 `1.` · `-` 은 지우지 않는다.

```ts
function useNumberFilter(field: FilterField): UseNumberFilterReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `field` | `FilterField` | 해당 없음 (필수) | 필터 필드. |

반환: `UseNumberFilterReturn`

관련: [`FilterField`](api-engine.md#filterfield)

### `useNumberListFilter`

훅 · `packages/renderers/core/src/filters/number.ts`

여러 번호 필터(`inArray` · `notInArray` …)의 상태 — 붙여 넣은 목록은 쉼표 · 줄바꿈으로 쪼개 칩으로 만든다.

```ts
function useNumberListFilter(field: FilterField): UseNumberListFilterReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `field` | `FilterField` | 해당 없음 (필수) | 필터 필드. |

반환: `UseNumberListFilterReturn`

관련: [`FilterField`](api-engine.md#filterfield)

### `useOperatorMenu`

훅 · `packages/renderers/core/src/filters/operatorMenu.ts`

필터 연산자 전환 메뉴의 상태 — 열림 · 줄 목록 · 고르기 · 문구.
후보가 하나 이하면 `canChange` 가 false 라 렌더러는 같은 크기의 자리표시만 그린다(빈 메뉴가 열리면 오히려 혼란스럽다).

```ts
function useOperatorMenu(props: UseOperatorMenuOptions): UseOperatorMenuReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `UseOperatorMenuOptions` | 해당 없음 (필수) | 설명 미기재 |
| `props.operator` | `FilterOperator` | 해당 없음 (필수) | 필터 값을 비교할 지금 연산자. |
| `props.options` | `readonly FilterOperator[]` | 해당 없음 (필수) | 사용자가 고를 수 있는 연산자 목록. |
| `props.onChange` | `(operator: FilterOperator) => void` | 해당 없음 (필수) | 고른 연산자를 받는다. |
| `props.variant?` | `FilterVariant \| undefined` | 미기재 | 필드의 입력 종류 — 같은 연산자라도 종류에 따라 뜻이 다른 이름(목록의 `between`)을 고르는 데 쓴다. |

반환: `UseOperatorMenuReturn`

### `usePagination`

훅 · `packages/renderers/core/src/screen/pagination.ts` · 안내: [기본 HTML과 직접 조립하기 › 훅으로 그린 주문 표](guides/headless.md#훅으로-그린-주문-표)

페이지네이션 구역의 상태 — 문구 · 쪽 크기 후보 · 단추 줄 칸 · "페이지로 이동" 입력.

소스(`PaginationSource` · 표)만 요구하므로 카드 화면에서도 쓴다. 렌더러는 이 값으로 그리기만 한다.

```ts
function usePagination<T extends RowData>(options: UsePaginationOptions<T>): UsePaginationReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `options` | `UsePaginationOptions<T>` | 해당 없음 (필수) | 소스와 문구 · 툴팁 · 이동 입력 설정. |

반환: `UsePaginationReturn`

관련: [`UsePaginationOptions`](api-renderers-core.md#usepaginationoptions)

### `usePeriodFilter`

훅 · `packages/renderers/core/src/filters/date.ts`

월/분기/년 선택 필터의 상태 — 고르면 그 기간의 `[start, end]` 를 값으로 넣는다.

```ts
function usePeriodFilter(field: FilterField, mode: PeriodMode): UsePeriodFilterReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `field` | `FilterField` | 해당 없음 (필수) | 필터 필드. |
| `mode` | `PeriodMode` | 해당 없음 (필수) | 기간 단위. |

반환: `UsePeriodFilterReturn`

관련: [`FilterField`](api-engine.md#filterfield) · [`PeriodMode`](api-renderers-core.md#periodmode)

### `usePivot`

훅 · `packages/renderers/core/src/grouping/pivot.ts` · 안내: [피벗 › usePivot이 돌려주는 값](guides/pivot.md#usepivot이-돌려주는-값)

피벗 표의 상태 — 중첩 열 헤더 단계, 접힘을 반영한 보이는 행, 행·열 합계와 총계, 칸 글.

행 축은 트리라 접고 펼 수 있고(제어형 `collapsed` 또는 `defaultCollapsed` 로 시작), 열 축은 중첩 헤더다.
두 축의 뜻은 모른다 — 전환은 데이터 쪽 `transposePivot(spec)` 이 한다.

```ts
function usePivot(props: UsePivotOptions): UsePivotReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `UsePivotOptions` | 해당 없음 (필수) | 속성은 [`UsePivotOptions`](api-kokotable.md#usepivotoptions) |
| `props.result` | `PivotResult` | 해당 없음 (필수) | 그릴 피벗 결과 — 클라이언트 `runClientPivot` 과 서버 `serverPivotResult` 가 같은 모양을 낸다 |
| `props.valueKey?` | `string \| undefined` | 미기재 | 보여줄 값 키. 미지정이면 첫 번째 하나만 |
| `props.showAllValues?` | `boolean \| undefined` | 미기재 | 설명 미기재 |
| `props.formatValue?` | `((value: unknown, ctx: PivotFormatContext) => string) \| undefined` | `defaultPivotFormat` | 값 서식. 둘째 인자로 어느 칸인지가 온다 — 기본 `defaultPivotFormat`(Provider `defaults.locale` 로) |
| `props.collapsed?` | `ReadonlySet<string> \| undefined` | 미기재 | 행 접힘 (제어형) — 접힌 행 키 집합 |
| `props.onCollapsedChange?` | `((next: ReadonlySet<string>) => void) \| undefined` | 미기재 | 사용자가 행을 접거나 펼칠 때 새 접힌 키 집합을 받는다 — 제어하지 않아도 불린다 |
| `props.defaultCollapsed?` | `PivotCollapseMode \| undefined` | `"none"` | 제어하지 않을 때의 시작 상태 (기본 `"none"`) — `result.rows` 가 바뀌면 이 값으로 다시 시작한다 |
| `props.totalLabel?` | `string \| undefined` | 미기재 | 합계 열 머리·합계 줄 이름 — 기본 `labels.ui.pivotTotal` |
| `props.showTotal?` | `boolean \| undefined` | `true` | 총계 열·합계 줄 표시 (기본 true) |
| `props.showRowTotal?` | `boolean \| undefined` | `totals` | 설명 미기재 |
| `props.showColumnTotal?` | `boolean \| undefined` | `totals` | 설명 미기재 |
| `props.subtotalPosition?` | `"top" \| "bottom" \| "off" \| undefined` | 미기재 | 설명 미기재 |
| `props.layout?` | `"compact" \| "tabular" \| undefined` | 미기재 | 설명 미기재 |
| `props.onVisibleRowsChange?` | `((count: number) => void) \| undefined` | 미기재 | 보이는 행 수를 밖(가상화기)에 알린다 |
| `props.virtual?` | `PivotVirtualRange \| undefined` | 미기재 | 가상화 범위 — 주면 `bodyRows` 가 그 범위만 담고 위·아래 패딩 높이를 준다 |

반환: `UsePivotReturn`

관련: [`UsePivotOptions`](api-kokotable.md#usepivotoptions) · [`UsePivotReturn`](api-renderers-core.md#usepivotreturn)

### `usePivotChartModel`

훅 · `packages/renderers/core/src/grouping/pivotChart.ts` · 안내: [피벗 색칠 · 차트 › 차트 라이브러리로 직접 그리기 — pivot.chart()](guides/pivot-visuals.md#차트-라이브러리로-직접-그리기--pivotchart)

피벗 차트 추천(`pivot.chart()`)을 그리기 좋은 꼴로 — 눈금마다 계열 값, 색, 범위, 눈금 글, 안내 문구.
그리는 부품(`PivotChart`)은 이 값만 읽고 모양을 정한다. 앱 차트 라이브러리로 그릴 때도 이것을 쓸 수 있다.

```ts
function usePivotChartModel(props: UsePivotChartModelOptions): PivotChartModel
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `UsePivotChartModelOptions` | 해당 없음 (필수) | 속성은 [`UsePivotChartModelOptions`](api-renderers-core.md#usepivotchartmodeloptions) |
| `props.plan` | `PivotChartPlan \| undefined` | 해당 없음 (필수) | `pivot.chart(valueKey)` 의 결과 |
| `props.result?` | `PivotResult \| undefined` | 미기재 | 값의 표시 형식을 읽을 피벗 결과 |
| `props.valueKey?` | `string \| undefined` | 미기재 | 그릴 값의 키. 없으면 결과의 첫 값. |
| `props.formatValue?` | `((value: number) => string) \| undefined` | 미기재 | 값 글 — 없으면 앱 로캘의 천 단위(100 미만은 소수 둘째 자리까지). |
| `props.seriesColor?` | `PivotSeriesColor \| undefined` | 미기재 | 계열마다 색을 정한다. 없으면 `--koko-chart-1`…`8`. |

반환: `PivotChartModel`

관련: [`UsePivotChartModelOptions`](api-renderers-core.md#usepivotchartmodeloptions) · [`PivotChartModel`](api-renderers-core.md#pivotchartmodel)

### `usePivotConfig`

훅 · `packages/renderers/core/src/grouping/usePivotConfig.ts` · 안내: [피벗 설정 패널 › 패널을 직접 만들기](guides/pivot-panel.md#패널을-직접-만들기)

피벗 설정 — 표의 열(또는 `fields`)에서 고를 거리를 만들고, 행 · 열 · 값 · 집계 조건을 바꾼다. 상태는 들지 않는다.

규칙: 축은 비울 수 있고 값 하나는 남는다. 같은 필드를 다른 변환으로 두 번 둘 수 있다(주문일(연도) › 주문일(월)) —
같은 필드 · 같은 변환은 두 축을 통틀어 한 번. 값은 (필드, 집계)마다 하나이고, 값을 빼면 그 값의 집계 조건도 빠진다.
축을 바꾸면 들어간 갈래(`path`)와 깊이는 지운다(맞바꾸기는 깊이도 맞바꾼다).

```tsx
const config = usePivotConfig({ table, spec, onChange: setSpec });
config.rows.map((item, i) => <select value={item.spec.source} onChange={(e) => config.setField("rows", i, e.target.value)} />);
```

```ts
function usePivotConfig<T extends RowData>(options: UsePivotConfigOptions<T>): UsePivotConfigReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `options` | `UsePivotConfigOptions<T>` | 해당 없음 (필수) | 속성은 [`UsePivotConfigOptions`](api-renderers-core.md#usepivotconfigoptions) |

반환: `UsePivotConfigReturn`

관련: [`UsePivotConfigOptions`](api-renderers-core.md#usepivotconfigoptions) · [`UsePivotConfigReturn`](api-renderers-core.md#usepivotconfigreturn)

### `usePivotExecution`

훅 · `packages/renderers/core/src/grouping/usePivotExecution.ts`

표에 넘길 결과를 만들기 전에, 실제로 계산하거나 요청할 입력을 고른다.

```ts
function usePivotExecution<T>(props: PivotExecutionOptions<T>): { mode: "auto" | "manual"; setMode: Dispatch<SetStateAction<"auto" | "manual">>; executed: T | undefined; dirty: boolean; run: () => void; }
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `PivotExecutionOptions<T>` | 해당 없음 (필수) | 설명 미기재 |
| `props.executionMode` | `PivotExecutionMode` | 해당 없음 (필수) | 이 피벗의 처음 실행 방식. 이후에는 사용자가 setMode로 바꾼다. |
| `props.input` | `T` | 해당 없음 (필수) | 입력이 바뀔 때마다 새 객체로 교체한다. |
| `props.key` | `string` | 해당 없음 (필수) | 자료 버전·검색 조건·집계 명세를 구분한다. 표시할 값이나 합계 표시 여부는 제외한다. |
| `props.enabled?` | `boolean \| undefined` | `true` | 입력이 불완전하거나 실행할 수 없을 때는 예약과 수동 실행을 모두 막는다. |
| `props.autoEnabled?` | `boolean \| undefined` | `true` | 결과를 숨긴 동안에도 직접 실행할 수 있게 자동 실행만 잠시 멈춘다. |

반환: `{ mode: "auto" \| "manual"; setMode: Dispatch<SetStateAction<"auto" \| "manual">>; executed: T \| undefined; dirty: boolean; run: () => void; }`

### `usePopoverAnchor`

훅 · `packages/renderers/core/src/filters/date.ts`

팝오버 · 메뉴 하나의 열림 상태 — 기준 요소를 쥐고 있으면 열린 것이다.

```ts
function usePopoverAnchor(): UsePopoverAnchorReturn
```

반환: `UsePopoverAnchorReturn`

### `usePresetBar`

훅 · `packages/renderers/core/src/screen/presets.ts`

프리셋 바의 상태 — `usePresets` 위에 칩 · 관리 메뉴 · 저장/이름 변경/삭제 다이얼로그의 열림과 동작을 얹는다.

```ts
function usePresetBar(props: UsePresetBarOptions): UsePresetBarReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `UsePresetBarOptions` | 해당 없음 (필수) | 설명 미기재 |
| `props.presets` | `Presets` | 해당 없음 (필수) | `usePresets(...)` 결과. |
| `props.canModify?` | `((preset: TablePreset) => boolean) \| undefined` | 미기재 | 수정 · 삭제할 수 있는 프리셋인가 — 없으면 모두 허용. |
| `props.messages?` | `Partial<PresetBarMessages> \| undefined` | 미기재 | 문구 재정의 — 준 칸만 바뀐다. |

반환: `UsePresetBarReturn`

### `usePresetNameForm`

훅 · `packages/renderers/core/src/screen/presets.ts`

프리셋 이름 변경 폼 — 열릴 때마다 처음 이름으로 시작하려면 렌더러가 `key` 로 갈아 끼운다.

```ts
function usePresetNameForm(props: UsePresetNameFormOptions): UsePresetNameFormReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `UsePresetNameFormOptions` | 해당 없음 (필수) | 설명 미기재 |
| `props.initial` | `string` | 해당 없음 (필수) | 처음 이름. |
| `props.onSubmit` | `(name: string) => Promise<unknown>` | 해당 없음 (필수) | 저장 — 실패하면 던진다. |
| `props.onClose` | `() => void` | 해당 없음 (필수) | 닫기. |

반환: `UsePresetNameFormReturn`

### `useRangeCalendar`

훅 · `packages/renderers/core/src/filters/rangeCalendar.ts`

범위 달력(`RangeCalendar`)의 상태 — 두 번 눌러 범위 · 한쪽만 다시 잡기 · 열린 범위 · 끝없는 스크롤 · 지름길.
렌더러는 데이터를 그리기만 하고, 스크롤 영역에 `scrollerRef` · `onScroll`, 블록마다 `data-block` 을 단다.

```ts
function useRangeCalendar(props: UseRangeCalendarOptions): UseRangeCalendarReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `UseRangeCalendarOptions` | 해당 없음 (필수) | 설명 미기재 |
| `props.from` | `string` | 해당 없음 (필수) | `YYYY-MM-DD` 또는 빈 문자열. |
| `props.to` | `string` | 해당 없음 (필수) | `YYYY-MM-DD` 또는 빈 문자열. |
| `props.onChange` | `(from: string, to: string) => void` | 해당 없음 (필수) | 바뀐 범위를 받는다 — 한쪽이 빈 열린 범위도 온다. |
| `props.onDone?` | `(() => void) \| undefined` | 미기재 | 범위를 다 고쳤을 때 — 닫을지는 `closeOnSelect` 가 정한다. |
| `props.closeOnSelect?` | `boolean \| undefined` | 미기재 | 다 고르면 닫을 것인가 — 미지정이면 앱 기본값(`dateCloseOnSelect`), 그것도 없으면 false. |

반환: `UseRangeCalendarReturn`

### `useRelationFilter`

훅 · `packages/renderers/core/src/filters/relation.ts`

관계(1:N) 필터의 상태 — 자식 행 조건을 그룹으로 쌓는다(그룹 안은 AND, 그룹 사이는 `hasAny` OR · `hasAll` AND).

필터 값(서버로 나갈 것)과 편집 상태(그룹 틀만 만들어 둔 것)를 갈라, **조건이 없는 그룹**이라는 중간 상태가
편집 중에 존재할 수 있게 한다 — 값만 쓰면 마지막 조건을 지우는 순간 그룹이 빠져 편집을 이어갈 수 없다.

```ts
function useRelationFilter(field: FilterField): UseRelationFilterReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `field` | `FilterField` | 해당 없음 (필수) | 필터 필드. |

반환: `UseRelationFilterReturn`

관련: [`FilterField`](api-engine.md#filterfield)

### `useRenderer`

훅 · `packages/renderers/core/src/renderer.tsx`

가장 가까운 렌더러의 부품과 자리별 스타일 해석기를 읽는다.

```ts
function useRenderer(): RendererContextValue
```

반환: `RendererContextValue`

### `useResizeWidth`

훅 · `packages/renderers/core/src/columns/resize.ts` · 안내: [필터 구역 배치 › 옆 패널 폭](guides/filter-layout.md#옆-패널-폭)

끌어서·화살표 키로 폭을 바꾸는 훅.
폭 상태는 호출부가 가진다(`width` + `onChange`) — 제어/비제어를 호출부가 고른다.

```ts
function useResizeWidth(props: UseResizeWidthOptions): ResizeHandleBinding
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `UseResizeWidthOptions` | 해당 없음 (필수) | 설명 미기재 |
| `props.width` | `number` | 해당 없음 (필수) | 현재 패널 폭(px). |
| `props.min?` | `number \| undefined` | `200` | 가장 좁은 폭(px) |
| `props.max?` | `number \| undefined` | `800` | 가장 넓은 폭(px) |
| `props.reversed?` | `boolean \| undefined` | `false` | true 면 포인터가 왼쪽으로 갈 때 넓어진다 (패널이 오른쪽에 있을 때) |
| `props.onChange?` | `((width: number) => void) \| undefined` | 미기재 | 드래그 중 매 이동마다 · 화살표 키로 바꿀 때마다 호출 |
| `props.onDragEnd?` | `((width: number) => void) \| undefined` | 미기재 | 드래그가 끝날 때 · 화살표 키로 바꾼 직후 호출 — 바뀐 폭을 기억하는 자리 |
| `props.keyboardStep?` | `number \| undefined` | `KEYBOARD_STEP` | 화살표 키 한 번에 바뀌는 폭 (px, 기본 16) |

반환: `ResizeHandleBinding`

관련: [`ResizeHandleBinding`](api-renderers-core.md#resizehandlebinding)

### `useRow`

훅 · `packages/renderers/core/src/body/useRow.ts` · 안내: [기본 HTML과 직접 조립하기 › 영역마다 쓰는 훅](guides/headless.md#영역마다-쓰는-훅)

말단 행 하나 — 선택 · 펼침 · 행 편집 상태와 `koko-row` class, 행 클릭 선택(`selectOnRowClick`) ·
두 번 누름 편집(row/modal 모드) · 오른쪽 클릭 메뉴 핸들러, 상세 패널 열림.
앱 핸들러가 먼저 `event.preventDefault()` 하면 기본 동작(선택 · 편집 진입)을 하지 않는다.

```ts
function useRow<T extends RowData, E extends Element = HTMLTableRowElement>(row: Row<T>, options: UseRowOptions<T, E>): UseRowReturn<E>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `row` | `Row<T>` | 해당 없음 (필수) | 대상 행. |
| `options` | `UseRowOptions<T, E>` | 해당 없음 (필수) | 표 · 상태 · 행 동작 설정. |

반환: `UseRowReturn<E>`

관련: [`UseRowOptions`](api-renderers-core.md#userowoptions)

### `useRowActions`

훅 · `packages/renderers/core/src/body/selection.ts`

작업 열(`rowActionsColumn`) 한 칸 — 이 행에 보이는 작업과, 둘을 넘으면 '⋮' 메뉴로 접는 판단 · 메뉴 상태.

```ts
function useRowActions<T extends RowData>(row: Row<T>, actions: ReadonlyArray<TableRowAction<T>>): UseRowActionsReturn<T>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `row` | `Row<T>` | 해당 없음 (필수) | 대상 행. |
| `actions` | `ReadonlyArray<TableRowAction<T>>` | 해당 없음 (필수) | 작업 목록. |

반환: `UseRowActionsReturn<T>`

관련: [`TableRowAction`](api-kokotable.md#tablerowaction)

### `useRowContextMenu`

훅 · `packages/renderers/core/src/columns/useContextMenu.ts` · 안내: [기본 HTML과 직접 조립하기 › 영역마다 쓰는 훅](guides/headless.md#영역마다-쓰는-훅)

행 우클릭 메뉴 — 말단 행은 행 복사, 그룹 행은 펼치기 · 접기 · 단계 펼치기. 레지스트리를 해석하고
`rowMenuItems` 가 마지막으로 손본다. 항목이 없으면 브라우저 메뉴를 막지 않는다.

```ts
function useRowContextMenu<T extends RowData>(props: UseRowContextMenuOptions<T>): UseRowContextMenuReturn<T>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `UseRowContextMenuOptions<T>` | 해당 없음 (필수) | 설명 미기재 |
| `props.table` | `Table<T>` | 해당 없음 (필수) | 표 인스턴스 — 닫혀 있을 때의 빈 문맥에 쓴다. |
| `props.rowMenuItems?` | `RowMenuItemsFn<T> \| undefined` | 미기재 | 기본 항목을 받아 손본 항목을 돌려준다 (`TableContent rowMenuItems`). |
| `props.registry?` | `Registry<RowMenuItemDef<any>> \| undefined` | 미기재 | 행 메뉴 레지스트리 — 없으면 Provider `menus.row`. |

반환: `UseRowContextMenuReturn<T>`

### `useSavePresetForm`

훅 · `packages/renderers/core/src/screen/presets.ts`

프리셋 저장 다이얼로그의 폼 — 이름 · 범위 · 기본 지정과 저장.

```ts
function useSavePresetForm(props: UseSavePresetFormOptions): UseSavePresetFormReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `UseSavePresetFormOptions` | 해당 없음 (필수) | 설명 미기재 |
| `props.scopes` | `PresetScope[]` | 해당 없음 (필수) | 고를 수 있는 범위 — 첫 것이 처음 값. |
| `props.onSave` | `(name: string, options: { scope: PresetScope; isDefault: boolean; }) => Promise<unknown>` | 해당 없음 (필수) | 저장 — 실패하면 던진다(폼은 열어 둔다). |
| `props.onClose` | `() => void` | 해당 없음 (필수) | 닫기. |

반환: `UseSavePresetFormReturn`

### `useSearchBar`

훅 · `packages/renderers/core/src/screen/layout.ts` · 안내: [기본 HTML과 직접 조립하기 › 영역마다 쓰는 훅](guides/headless.md#영역마다-쓰는-훅)

검색 바(초기화 · 검색 단추 줄)의 상태 — 언제 조회가 나가는지(즉시 / 단추)에 따라 무엇을 그릴지 정한다.

button 방식은 초기화 + 검색 단추, auto 방식은 '자동 조회' 안내 + 초기화(+ 즉시 반영을 끈 칸이 있으면 검색 단추).

```ts
function useSearchBar<T extends RowData = RowData>(options: UseSearchBarOptions<T>): UseSearchBarReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `options` | `UseSearchBarOptions<T>` | 해당 없음 (필수) | 검색 상태 또는 콜백 · 방식. |

반환: `UseSearchBarReturn`

관련: [`UseSearchBarOptions`](api-renderers-core.md#usesearchbaroptions)

### `useSearchStore`

훅 · `packages/renderers/core/src/searchStore.ts`

스토어 구독 — `selector` 결과가 `equalityFn`(기본 `Object.is`) 으로 같으면 리렌더하지 않는다.
배열·객체를 새로 만드는 selector 는 `equalityFn` 을 주거나 원시값으로 좁힌다.

```ts
function useSearchStore<S = SearchStoreSnapshot>(store: SearchStore, selector?: (snapshot: SearchStoreSnapshot) => S, equalityFn?: (a: S, b: S) => boolean): S
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `store` | `SearchStore` | 해당 없음 (필수) | 속성은 [`SearchStore`](api-renderers-core.md#searchstore) |
| `selector?` | `(snapshot: SearchStoreSnapshot) => S` | `identity<S>` | 스냅샷에서 구독할 값을 고르는 함수. |
| `equalityFn?` | `(a: S, b: S) => boolean` | `Object.is` | 선택한 값이 같은지 비교해 재렌더링을 줄이는 함수. |

반환: `S`

관련: [`SearchStore`](api-renderers-core.md#searchstore)

### `useSearchStoreBridge`

훅 · `packages/renderers/core/src/searchStore.ts`

표 화면 안에서 `search` 를 스토어에 연결한다.
언마운트하면 연결을 끊는다 — 스냅샷은 마지막 값으로 남아 있고 `bound` 만 false 가 된다.

```ts
function useSearchStoreBridge<T extends RowData>(store: SearchStore, search: TableSearch<T>): void
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `store` | `SearchStore` | 해당 없음 (필수) | 속성은 [`SearchStore`](api-renderers-core.md#searchstore) |
| `search` | `TableSearch<T>` | 해당 없음 (필수) | 속성은 [`TableSearch`](api-engine.md#tablesearch) |

관련: [`SearchStore`](api-renderers-core.md#searchstore) · [`TableSearch`](api-engine.md#tablesearch)

### `useSelectAllControl`

훅 · `packages/renderers/core/src/body/selection.ts`

머리의 전체 선택 칸 — 보이는 쪽(현재 페이지)만 본다. 다른 쪽에서 고른 행까지 세면 이 쪽의 체크 상태가 어긋난다.

```ts
function useSelectAllControl<T extends RowData>(table: Table<T>, selectAll?: boolean): UseSelectAllControlReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `table` | `Table<T>` | 해당 없음 (필수) | 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스. |
| `selectAll?` | `boolean` | `true` | 전체 선택 체크 상자를 둘지 (기본 true). |

반환: `UseSelectAllControlReturn`

### `useSelectFilter`

훅 · `packages/renderers/core/src/filters/select.ts`

단일 선택 · 불리언 필터의 상태. "전체"(`ALL_FILTER_VALUE`) 는 고르는 것과 지우는 것이 같은 뜻이라 목록에 넣지 않는다.

```ts
function useSelectFilter(field: FilterField): UseSelectFilterReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `field` | `FilterField` | 해당 없음 (필수) | 필터 필드. |

반환: `UseSelectFilterReturn`

관련: [`FilterField`](api-engine.md#filterfield)

### `useSelectRowControl`

훅 · `packages/renderers/core/src/body/selection.ts`

행 선택 칸(`selectionColumn`)의 상태.

```ts
function useSelectRowControl<T extends RowData>(row: Row<T>, table: Table<T>): UseSelectRowControlReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `row` | `Row<T>` | 해당 없음 (필수) | 대상 행. |
| `table` | `Table<T>` | 해당 없음 (필수) | 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스. |

반환: `UseSelectRowControlReturn`

### `useSelectionBar`

훅 · `packages/renderers/core/src/body/selection.ts` · 안내: [기본 HTML과 직접 조립하기 › 영역마다 쓰는 훅](guides/headless.md#영역마다-쓰는-훅)

선택 행 액션 바의 상태 — 고른 행이 하나라도 있으면 보이고, 왼쪽 체크 상자 · 고른 수 · "해제" 단추의 문구와 동작을 준다.

```ts
function useSelectionBar<T extends RowData>(props: UseSelectionBarOptions<T>): UseSelectionBarReturn<T>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `UseSelectionBarOptions<T>` | 해당 없음 (필수) | 속성은 [`UseSelectionBarOptions`](api-renderers-core.md#useselectionbaroptions) |
| `props.source` | `AnySelectionSource<T>` | 해당 없음 (필수) | 테이블 인스턴스 또는 `SelectionSource`. |
| `props.showDeselect?` | `boolean \| undefined` | `true` | 오른쪽 끝 "해제" 단추를 그릴지 (기본 `true`) — 끄면 부분 선택의 체크 상자가 해제로 바뀐다. |
| `props.partialAction?` | `"selectAll" \| "deselectAll" \| undefined` | 미기재 | 부분 선택에서 체크 상자를 눌렀을 때 — 기본은 `showDeselect` 면 `"selectAll"`, 아니면 `"deselectAll"`. |

반환: `UseSelectionBarReturn<T>`

관련: [`UseSelectionBarOptions`](api-renderers-core.md#useselectionbaroptions)

### `useShareDropdown`

훅 · `packages/renderers/core/src/screen/share.ts`

공유 드롭다운의 상태 — URL 복사(`copyShareUrl`)와 실패 시 URL 을 보여 주는 창, 앱 액션.

```ts
function useShareDropdown(options: UseShareDropdownOptions): UseShareDropdownReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `options` | `UseShareDropdownOptions` | 해당 없음 (필수) | `useUrlSync` 결과 · 앱 액션 · 문구 · 복사 콜백. |

반환: `UseShareDropdownReturn`

관련: [`UseShareDropdownOptions`](api-renderers-core.md#usesharedropdownoptions)

### `useSortControl`

훅 · `packages/renderers/core/src/columns/useSortControl.ts`

단독 정렬 컨트롤 — **표 헤더 없이** 정렬을 조작한다. 카드 · 차트처럼 헤더가 없는 화면에서도 같은 정렬 상태를 쓴다.
헤더(`useHeaderCell`)가 같은 정렬 소스를 쓰므로 둘이 늘 일치한다.

```ts
function useSortControl<T extends RowData>(props: UseSortControlOptions<T>): UseSortControlReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `UseSortControlOptions<T>` | 해당 없음 (필수) | 속성은 [`UseSortControlOptions`](api-renderers-core.md#usesortcontroloptions) |
| `props.source` | `AnySortSource<T>` | 해당 없음 (필수) | 정렬 상태 조회와 방향 전환을 제공하는 소스. |
| `props.columns` | `TableColumnDefs<T>` | 해당 없음 (필수) | 정렬 후보 열 — `search.columns` 를 그대로 넘긴다. |
| `props.placeholder?` | `string \| undefined` | 미기재 | 정렬이 없을 때의 문구 — 없으면 `labels.ui.sortNone`. |

반환: `UseSortControlReturn`

관련: [`UseSortControlOptions`](api-renderers-core.md#usesortcontroloptions)

### `useStableProps`

훅 · `packages/renderers/core/src/stableProps.ts`

내용이 같은 설정 객체면 앞의 객체를 돌려준다. `classNames={{ cell: "x" }}` 처럼 렌더링 때 새로 만든 것도 같다.
일부만 달라지면 그대로인 칸은 앞의 값을 둔다.
문맥으로 내리는 설정에 쓴다 — 새 객체가 내려가면 그것을 읽는 칸이 모두 다시 그려진다. 함수와 부품은 참조가 같아야 같다.

```ts
function useStableProps<V>(value: V): V
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `value` | `V` | 해당 없음 (필수) | 앱이 준 설정. |

반환: `V`

### `useStepExpand`

훅 · `packages/renderers/core/src/grouping/useStepExpand.ts`

단계 펼치기의 상태 — 한 번에 한 계층씩 여닫는다.

3단 그룹에서 "전부 펼치기"는 말단 행까지 쏟아져 오히려 안 보인다. 계층을 하나씩 여는 쪽이
실제로 쓰는 조작이라 기본 동작(`cycle`)으로 두고, 단계 지정·모두 펼치기·모두 접기는 메뉴에 둔다.

```ts
function useStepExpand(props: UseStepExpandOptions): UseStepExpandReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `UseStepExpandOptions` | 해당 없음 (필수) | 설명 미기재 |
| `props.expand` | `ExpandState` | 해당 없음 (필수) | 그룹 펼침 상태와 단계별 펼침 API (`useGrouping().expand` · 서버 그룹핑의 것) |
| `props.levelLabels?` | `string[] \| undefined` | 미기재 | 단계 라벨(그룹 컬럼 헤더 이름) — 메뉴 문구 "1단계(채널)까지 펼치기" 용 |

반환: `UseStepExpandReturn`

### `useStickyHeadOffsets`

훅 · `packages/renderers/core/src/columns/stickyHeadOffsets.ts`

다단 헤더의 sticky `top` — 줄마다 **위 줄 높이의 누적합**을 준다.

MUI `stickyHeader` 는 모든 `th` 를 `top: 0` 에 붙이므로 열 축이 두 단이면 둘째 줄이 첫째 줄을 덮는다.
`thead` 의 각 `tr` 높이를 재서(`getBoundingClientRect`) 누적하고, `ResizeObserver` 가 있으면 줄 높이가 바뀔 때 다시 잰다.
줄이 하나면 잴 것이 없어 `[0]` 이다. 레이아웃이 없는 환경(jsdom)에서는 전부 0 이라 지금과 같다.

```ts
function useStickyHeadOffsets(theadRef: RefObject<HTMLTableSectionElement | null>, rowCount: number, enabled: boolean): number[]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `theadRef` | `RefObject<HTMLTableSectionElement \| null>` | 해당 없음 (필수) | 행 높이를 측정할 thead의 ref. |
| `rowCount` | `number` | 해당 없음 (필수) | 고정 머리글의 행 수. |
| `enabled` | `boolean` | 해당 없음 (필수) | 고정 머리글 오프셋 측정을 사용할지 여부. |

반환: `number[]`

### `useTableBody`

훅 · `packages/renderers/core/src/body/useTableBody.ts` · 안내: [기본 HTML과 직접 조립하기 › 훅으로 그린 주문 표](guides/headless.md#훅으로-그린-주문-표)

표 본문 계산 — `TableContent` 가 그리기 전에 하는 모든 일.

Provider 기본값 풀기, 고정 · 그룹 배치 · 열 가상화를 반영한 열 순서, 그릴 줄(말단 · 그룹 · 더 보기 · 받는 중 · 실패)과
그 `kind`, 상태(오류 · 첫 로딩 · 0건 · 재조회 · 흐림), 밀도, 다단 머리 경계, 편집 상태, 집계 선택을 돌려준다.
열을 고정하면 앞쪽 표시 열(#·선택·펼침)도 같이 고정 구역에 넣는다 — 그 상태 쓰기도 여기서 한다.

```ts
function useTableBody<T extends RowData>(input: UseTableBodyOptions<T>): UseTableBodyReturn<T>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `input` | `UseTableBodyOptions<T>` | 해당 없음 (필수) | 설명 미기재 |

반환: `UseTableBodyReturn<T>`

관련: [`UseTableBodyReturn`](api-renderers-core.md#usetablebodyreturn)

### `useTableDefaults`

훅 · `packages/renderers/core/src/provider.tsx`

지금 표 기본값 — Provider `defaults` 를 내장 값 위에 덮은 것.

```ts
function useTableDefaults(): KokoTableDefaults
```

반환: `KokoTableDefaults`

### `useTableLabels`

훅 · `packages/renderers/core/src/provider.tsx`

지금 문구 묶음 — 연산자 · UI · 집계 이름. Provider 가 없으면 한국어 기본.

```ts
function useTableLabels(): ResolvedTableLabels
```

반환: `ResolvedTableLabels`

### `useTableMemory`

훅 · `packages/renderers/core/src/tableMemory.ts`

표 하나의 화면 설정을 기억·복원한다.
- 마운트 때 저장된 값을 TanStack 상태(`setColumnSizing` 등)와 `search.setPageSize` 에 넣는다
- 이후 그 상태가 바뀌면(사용자 조작) debounce 뒤 스토어에 쓴다
반환 `clear()` 는 이 표의 기억을 지우고 상태를 정의 기본값(`initialState`)으로 되돌린다 — 기본 숨김 컬럼은 숨김으로 남는다.

복원은 **key(·store) 당 한 번**이다. `table` 은 ref 로 읽고 의존성에 두지 않는다 — 소비 앱이 렌더마다
새 `table` 래퍼·`columns`·`data` 를 넘겨도 복원이 다시 돌지 않는다(복원 → 리렌더 → 새 table → 복원 … 의 무한 루프).

```ts
function useTableMemory<T extends RowData>(options: UseTableMemoryOptions<T>): { memory: TableMemory | undefined; clear: () => void; }
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `options` | `UseTableMemoryOptions<T>` | 해당 없음 (필수) | 설명 미기재 |

반환: `{ memory: TableMemory \| undefined; clear: () => void; }`

관련: [`TableMemory`](api-renderers-core.md#tablememory)

### `useTableScreen`

훅 · `packages/renderers/core/src/screen/tableScreen.ts` · 안내: [기본 HTML과 직접 조립하기 › 영역마다 쓰는 훅](guides/headless.md#영역마다-쓰는-훅)

정의 한 장으로 그리는 화면(`KokoTableScreen`)이 그리기 전에 정하는 것 — 어떤 기능을 켤지, 표시 전용 열 등록, 식 열,
표 기억(초기화), 본문 · 그룹핑 바 · 페이지네이션 연결. 렌더러는 이 값으로 자기 부품을 배치만 한다.

```ts
function useTableScreen<T extends RowData>(options: UseTableScreenOptions<T>): UseTableScreenReturn<T>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `options` | `UseTableScreenOptions<T>` | 해당 없음 (필수) | 번들 · 레이아웃 · 밀도 · 표시 전용 열 끼우기. |

반환: `UseTableScreenReturn<T>`

### `useTextFilter`

훅 · `packages/renderers/core/src/filters/text.ts`

텍스트 필터의 상태 — 논리식(`배추 ∨ ¬김치`) 입력 · 검사 · 결합 메뉴.

치는 동안 값을 넘기되(조회는 검색 상태의 debounce), 덜 친 논리식(끝에 `∨` 하나 등)은 서버가 400 을 내므로
넘기지 않는다. Enter 를 눌러도 조회하지 않고, 칸을 벗어나면 앞의 조건으로 되돌린다(날짜 칸과 같다).

```ts
function useTextFilter(field: FilterField): UseTextFilterReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `field` | `FilterField` | 해당 없음 (필수) | 필터 필드. |

반환: `UseTextFilterReturn`

관련: [`FilterField`](api-engine.md#filterfield)

### `useTreeFilter`

훅 · `packages/renderers/core/src/filters/tree.ts`

나무 선택 필터의 상태 — 선택지는 열의 `cascade({ levels, items, tree: true })` 항목(`parent` 로 이어진 것).

```ts
function useTreeFilter(field: FilterField): UseTreeFilterReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `field` | `FilterField` | 해당 없음 (필수) | 필터 필드. |

반환: `UseTreeFilterReturn`

관련: [`FilterField`](api-engine.md#filterfield) · [`UseTreeFilterReturn`](api-renderers-core.md#usetreefilterreturn)

### `useTreePicker`

훅 · `packages/renderers/core/src/filters/tree.ts`

나무 선택의 상태 — 펼침 · 찾기 · 세 갈래 체크 · 고른 경로 요약.

```ts
function useTreePicker(props: UseTreePickerOptions): UseTreeFilterReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `UseTreePickerOptions` | 해당 없음 (필수) | 설명 미기재 |
| `props.options` | `readonly SelectOption[]` | 해당 없음 (필수) | `parent` 로 이어진 선택지. |
| `props.value` | `readonly string[]` | 해당 없음 (필수) | 고른 경로(필터 값). |
| `props.onChange` | `(value: string[] \| undefined) => void` | 해당 없음 (필수) | 고른 경로가 바뀌었다 — 비면 undefined. |
| `props.expand` | `boolean` | 해당 없음 (필수) | 얕은 선택을 가장 깊은 선택의 단계까지 자손으로 펴서 넘길지 — 단계 필드 AND 로 거는 열 필터는 `true`, 경로마다 조건 묶음이 되는 관계 조건은 `false`. |
| `props.loading?` | `boolean \| undefined` | `false` | 선택지를 불러오는 중인가. |

반환: `UseTreeFilterReturn`

관련: [`UseTreeFilterReturn`](api-renderers-core.md#usetreefilterreturn)

### `useVirtualColumnCard`

훅 · `packages/renderers/core/src/formulaColumns/controls.ts`

식 열 카드 — 이름 · 수식 요약 · 타입과 (선택) 필터 입력의 값.

```ts
function useVirtualColumnCard(props: UseVirtualColumnCardOptions): UseVirtualColumnCardReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `UseVirtualColumnCardOptions` | 해당 없음 (필수) | 설명 미기재 |
| `props.column` | `VirtualColumn` | 해당 없음 (필수) | 카드의 식 열. |
| `props.fields?` | `readonly VirtualColumnField[] \| undefined` | `[]` | 수식 표시에 쓸 필드 (키 → 헤더). |
| `props.filter?` | `VirtualColumnCardFilter \| undefined` | 미기재 | 필터 입력 — 주면 카드 아래에 입력이 붙는다. |

반환: `UseVirtualColumnCardReturn`

### `useVirtualColumnDialog`

훅 · `packages/renderers/core/src/formulaColumns/controls.ts`

식 열 추가 · 편집 다이얼로그의 폼 — 이름 · 칩 기반 수식 · 연산자 · 필드 · 타입과 검사 · 저장.

저장할 때 `validate`(없으면 `validateExpression`)로 검사하고 오류 문구는 Provider 문구(`virtualColumnExpressionError`)로 바꾼다.

```ts
function useVirtualColumnDialog(options: UseVirtualColumnDialogOptions): UseVirtualColumnDialogReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `options` | `UseVirtualColumnDialogOptions` | 해당 없음 (필수) | 열림 · 처음 값 · 필드 · 저장 콜백. |

반환: `UseVirtualColumnDialogReturn`

### `useVirtualColumnSection`

훅 · `packages/renderers/core/src/formulaColumns/controls.ts`

식 열 섹션 — 카드 목록 + 추가 단추 + 추가/편집 다이얼로그의 상태. 식 열 자체는 `useVirtualColumns` 가 검색 상태 위에 든다.

```ts
function useVirtualColumnSection<T extends RowData>(props: UseVirtualColumnSectionOptions<T>): UseVirtualColumnSectionReturn
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `UseVirtualColumnSectionOptions<T>` | 해당 없음 (필수) | 설명 미기재 |
| `props.virtualColumns` | `UseVirtualColumnsReturn<T>` | 해당 없음 (필수) | `useVirtualColumns(search)` 결과. |
| `props.fields?` | `readonly VirtualColumnField[] \| undefined` | 미기재 | 수식에 쓸 필드 — 없으면 훅의 `fields`. |
| `props.enableFilter?` | `boolean \| undefined` | `false` | 카드에 필터 입력을 붙인다 — 값은 검색 초안에 쌓인다. |
| `props.addLabel?` | `ReactNode` | 미기재 | 추가 단추 문구 — 없으면 "식 열 추가". |

반환: `UseVirtualColumnSectionReturn`

### `useVirtualColumns`

훅 · `packages/renderers/core/src/formulaColumns/useFormulaColumns.ts`

식 열 상태 — `SearchState.virtualColumns` 위에서 CRUD 를 제공한다.

검색 상태가 **원본**이다 — `search.request.virtualColumns`
로 자동으로 실리고, URL 동기화·프리셋·reset 도 같은 경로를 탄다. 이름도 검색 상태(`virtualColumnNames`)에
두어 공유 링크로 되살려도 남는다 — 요청 계약 `VirtualColumnSpec` 에는 이름 자리가 없어 요청에는 실리지 않는다.

```ts
function useVirtualColumns<T extends RowData>(search: TableSearch<T>, options?: UseVirtualColumnsOptions): UseVirtualColumnsReturn<T>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `search` | `TableSearch<T>` | 해당 없음 (필수) | 속성은 [`TableSearch`](api-engine.md#tablesearch) |
| `options?` | `UseVirtualColumnsOptions` | `{}` | 설명 미기재 |

반환: `UseVirtualColumnsReturn<T>`

관련: [`TableSearch`](api-engine.md#tablesearch) · [`UseVirtualColumnsReturn`](api-renderers-core.md#usevirtualcolumnsreturn)

### `validateExpression`

함수 · `packages/core/src/formulaColumns/expression.ts`

수식 검증. `fields` 를 주면 식별자를 그 목록으로 제한한다(서버의 모델 컬럼 검사와 같은 역할).
주지 않으면 문법만 본다. 맨 바깥 결과가 날짜인 식(`DATE_TRUNC(...)`)은 거절한다 — 날짜 종류의 식 열은 아직 없다.

```ts
function validateExpression(expr: string, options?: { type?: VirtualColumnType; fields?: ReadonlyArray<VirtualColumnField | string> | ReadonlySet<string> }): ExpressionValidation
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `expr` | `string` | 해당 없음 (필수) | 값을 계산할 식 열 표현식. |
| `options?` | `{ type?: VirtualColumnType; fields?: ReadonlyArray<VirtualColumnField \| string> \| ReadonlySet<string> }` | `{}` | 결과 타입과 참조 가능한 필드의 검증 제한. |

반환: `ExpressionValidation`

관련: [`VirtualColumnType`](api-renderers-core.md#virtualcolumntype) · [`VirtualColumnField`](api-renderers-core.md#virtualcolumnfield) · [`ExpressionValidation`](api-renderers-core.md#expressionvalidation)

### `virtualColumnDefs`

함수 · `packages/renderers/core/src/formulaColumns/formulaColumnDefs.ts`

식 열을 **표시 컬럼**으로 만든다.

값은 서버 모드면 서버가, 클라이언트 모드면 엔진(`filterAndSortRows`)이 식을 평가해 행에 `{ vc_1: 123 }` 처럼
실어 준다. 이 헬퍼는 그 필드를 읽는 `accessorFn` 컬럼을 만들어 실린 값이 표에 보이게 한다. `useDataTable({ columns })` 에 기본 컬럼과 함께 넘긴다.

`spec` 은 `search.request.virtualColumns` 든 `useVirtualColumns().columns` 든 받는다.

```ts
function virtualColumnDefs<T extends RowData>(spec: Record<string, VirtualColumnSpec> | ReadonlyArray<VirtualColumn> | undefined, options?: VirtualColumnDefsOptions): TableColumnDefs<T>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `spec` | `Record<string, VirtualColumnSpec> \| ReadonlyArray<VirtualColumn> \| undefined` | 해당 없음 (필수) | 요청의 식 열 명세 또는 UI 식 열 목록. |
| `options?` | `VirtualColumnDefsOptions` | `{}` | 설명 미기재 |

반환: `TableColumnDefs<T>`

관련: [`VirtualColumnSpec`](api-engine.md#virtualcolumnspec) · [`VirtualColumn`](api-renderers-core.md#virtualcolumn) · [`TableColumnDefs`](api-kokotable.md#tablecolumndefs)

### `virtualColumnFields`

함수 · `packages/renderers/core/src/formulaColumns/formulaColumnDefs.ts`

수식에 참조할 수 있는 필드 목록 — `describeColumns(columns)` 로 컬럼 id·헤더를 뽑는다.
표시 전용 컬럼(`koko-`)과 값 보관 전용(`visibility: "never"`) 컬럼, 식 열 자신(`vc_`), 목록을 줄인 열(`reduce`)은 제외한다.

```ts
function virtualColumnFields<T extends RowData>(columns: TableColumnDefs<T>, options?: { slotPrefix?: string }): VirtualColumnField[]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `columns` | `TableColumnDefs<T>` | 해당 없음 (필수) | 속성은 [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) |
| `options?` | `{ slotPrefix?: string }` | `{}` | 식 열 자체를 제외할 슬롯 접두사. 기본 vc_. |

반환: `VirtualColumnField[]`

관련: [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) · [`VirtualColumnField`](api-renderers-core.md#virtualcolumnfield)

### `virtualItemCount`

함수 · `packages/renderers/core/src/body/virtual.ts`

행 가상화가 세는 줄 수 — 그룹핑 중이면 평탄화된 그룹 항목 수, 아니면 행 모델의 행 수.

```ts
function virtualItemCount(table: { getRowModel: () => { rows: unknown[] } }, groupItems?: unknown[]): number
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `table` | `{ getRowModel: () => { rows: unknown[] } }` | 해당 없음 (필수) | 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스. |
| `groupItems?` | `unknown[]` | 미기재 | 그룹핑이 켜져 있으면 평탄화된 항목. |

반환: `number`

### `weekdayLabels`

값 · `packages/renderers/core/src/filters/date.ts`

요일 머리 일곱 칸 — 일요일부터

```ts
function weekdayLabels(ui: KokoUiLabels): string[]
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `ui` | `KokoUiLabels` | 해당 없음 (필수) | 요일 문구를 읽을 UI 라벨. |

반환: `string[]`

### `withMenuIcons`

함수 · `packages/renderers/core/src/menus/columnMenu.ts`

메뉴 정의 목록에 id 별 아이콘을 붙인다 — `items` 로 펼쳐지는 항목에도 그 id 로 붙인다.
화면 키트가 아이콘 없는 기본 정의(`headlessColumnMenuDefs`·`headlessRowMenuDefs`)에서 자기 정의를 만들 때 쓴다.

```ts
function withMenuIcons<Ctx>(defs: ReadonlyArray<MenuItemDef<Ctx>>, icons: (id: string) => MenuItemDef<Ctx>["icon"]): Array<MenuItemDef<Ctx>>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `defs` | `ReadonlyArray<MenuItemDef<Ctx>>` | 해당 없음 (필수) | 아이콘을 붙일 정의 목록. |
| `icons` | `(id: string) => MenuItemDef<Ctx>["icon"]` | 해당 없음 (필수) | 항목 id → 아이콘(또는 문맥별 아이콘 함수). |

반환: `Array<MenuItemDef<Ctx>>`

관련: [`MenuItemDef`](api-renderers-core.md#menuitemdef)
