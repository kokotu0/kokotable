# kokotable/table — props와 타입

`kokotable/table`에서 가져오는 이름 73개를 이름마다 한 절씩 적었습니다. 절마다 시그니처, 인자, 반환값, 속성이 있습니다. 이름과 한 줄 설명만 훑으려면 [API 목록](api.md#kokotabletable)을 보세요.

앱 코드가 한 import 줄로 쓰는 이름입니다. 표 만들기(`defineColumns` · `useKokoTable`), `KokoProvider` · `KokoTable` · `TableRoot`, 자리에 놓는 부품이 여기 있습니다. 키트 모양은 `KokoProvider`의 `renderer`에 `kokotable/renderers/<키트>`의 렌더러(`muiRenderer` 등)를 넘겨 고릅니다. 안내: [KokoTable props](guides/table-screen.md) · [덮어쓰기와 확장](customization.md) · [테마](theming.md).

**읽는 법.** 타입은 소스에 적힌 그대로 옮겨 제네릭과 overload가 남아 있고, 상속한 속성은 이 타입에 적용된 타입 인자로 보입니다. 기본값 칸에 값이 있으면 JSDoc `@default`나 인자 초깃값입니다. `없음`은 기본값이 없다고 적힌 것, `미기재`는 기본 동작이 문서에 없는 것, `해당 없음 (필수)`는 꼭 넘겨야 하는 속성·인자입니다. Provider나 앱 기본값을 주면 여기 적힌 내장값보다 그 값이 먼저입니다.

하려는 일에서 출발하려면 [작업별 핵심 API](api.md#작업별-핵심-api)를 보세요. 다른 진입점에서 먼저 내보낸 이름은 그 진입점의 절로 연결합니다. 이 글은 `npm run api:surface`가 코드의 타입과 JSDoc에서 만들므로, 고칠 내용은 소스의 JSDoc에 적습니다.

## 전체 참조

### `AddRowButtonProps`

타입 · `packages/table/content/EditFormDialog.tsx`

'추가' 단추의 props.

```ts
interface AddRowButtonProps<T extends RowData>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `table` | `Table<T>` | 해당 없음 (필수) | 열을 읽을 표. |
| `onCreate` | `(values: Partial<T>) => void \| Promise<unknown>` | 해당 없음 (필수) | 새 행 — 입력한 칸만 담긴 값. 넣는 것은 앱 몫이다. |

### `AggregateChipProps`

타입 · `packages/table/kit.tsx` · 안내: [집계와 합계 줄 › 칩 대신 숫자만 보이기](guides/aggregation.md#칩-대신-숫자만-보이기)

그룹 줄의 집계값 하나 — `components.AggregateChip` 이 받는다. `useAggregateChip(props)` 가 표시할 글과 메뉴를 돌려준다.

```ts
interface AggregateChipProps
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `aggFn` | `AggregationId` | 해당 없음 (필수) | 지금 보이는 집계 함수. |
| `value` | `ReactNode` | 해당 없음 (필수) | 그 함수의 값. 단위를 붙이기 전의 숫자나 글자다. |
| `onChangeAggFn?` | `(fn: AggregationId) => void` | 미기재 | 다른 함수로 바꾼다. 고를 함수가 하나뿐이면 없다. |
| `options?` | `AggregationId[]` | 미기재 | 바꿀 수 있는 함수. |
| `registry?` | `Registry<AggregationDef>` | 미기재 | 함수의 이름과 계산을 찾을 목록. 없으면 Provider 의 것. |
| `columnLabel?` | `string` | 미기재 | 집계한 열의 이름 — 접근성 이름 "금액 합계: ₩1,234" 의 앞부분. |
| `column?` | `ColumnMetaSource` | 미기재 | 집계한 열의 정의. 합계 · 최대처럼 열과 단위가 같은 값은 이 열의 표기(통화 · 단위 · 날짜)로 적는다. |
| `className?` | `string` | 미기재 | 덧붙일 class. |

관련: [`AggregationId`](api-kokotable.md#aggregationid) · [`Registry`](api-engine.md#registry) · [`AggregationDef`](api-kokotable.md#aggregationdef) · [`ColumnMetaSource`](api-engine.md#columnmetasource)

### `AppliedFiltersButtonProps`

타입 · `packages/table/addons/FilterStatusModal.tsx`

현재 조건 요약 단추와 초안 적용 동작.

```ts
interface AppliedFiltersButtonProps<T extends RowData> extends FilterStatusContentProps<T>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `onApply?` | `() => void` | 미기재 | 있으면 초안이 남았을 때 '초안으로 검색' 단추가 생긴다 (`search.apply`) |
| `title?` | `ReactNode` | 미기재 | 조건 창의 제목. |
| `tooltip?` | `string` | 미기재 | 단추의 도움말이자 접근성 이름. |
| `highlightDirty?` | `boolean` | `true` | 아직 검색하지 않은 조건이 남으면 배지를 경고 색으로 칠할지. |
| `className?` | `string` | 미기재 | 단추에 더할 class. |
| `search` | `FilterStatusSearch<T>` | 해당 없음 (필수) | 조건을 읽을 검색 상태. |
| `columns?` | `TableColumnDefs<T> \| undefined` | 미기재 | 조건에 이름을 붙일 열 정의. 없으면 검색 상태의 열. |
| `compareDraft?` | `boolean \| undefined` | 미기재 | 초안(아직 검색하지 않은 값)과 견줄지 |
| `showImmediate?` | `boolean \| undefined` | 미기재 | 정렬 · 그룹 · 쪽 — 단추 없이 바로 걸리는 조건 |

관련: [`FilterStatusContentProps`](api-table-props.md#filterstatuscontentprops) · [`FilterStatusSearch`](api-renderers-core.md#filterstatussearch) · [`TableColumnDefs`](api-kokotable.md#tablecolumndefs)

### `CardContentProps`

타입 · `packages/table/content/CardContent.tsx`

카드의 자료 원천, 반응형 열 수와 행 그리기 함수.

```ts
interface CardContentProps<T extends RowData>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `source` | `Parameters<typeof useContentState<T>>[0]` | 해당 없음 (필수) | 행을 읽을 표 또는 조회 상태. |
| `renderCard?` | `(row: T, index: number) => ReactNode` | 미기재 | 카드 하나 — 메서드 꼴이라 `TableRoot` 안에서 `source` 없이 써도 행 타입을 적은 함수(`(row: Order) => …`)를 받는다. 없으면 `source` 가 표일 때 열 선언으로 만든 기본 카드(첫 열은 제목, 나머지는 이름표 · 값, 칸 그리기는 표와 같다). |
| `columns?` | `{ xs?: number; sm?: number; md?: number; lg?: number }` | 미기재 | 12칸 격자에서 카드 하나가 차지하는 폭. 생략한 구간에는 바로 앞 구간의 폭을 쓴다. |
| `emptyMessage?` | `ReactNode` | 미기재 | 조건에 맞는 행이 없을 때의 문구. |
| `more?` | `TableMore` | 미기재 | 무한 스크롤 — `table.more`. 카드 끝이 보이면 다음 행을 받는다 |

관련: [`TableMore`](api-kokotable.md#tablemore)

### `CellContext`

타입 · `packages/renderers/core/src/cells.ts` · 안내: [확장 계약 설계 › 셀 표시 규칙](extension-design.md#셀-표시-규칙)

렌더러가 받는 것 — 코어 `CellRenderProps` 에 인스턴스·메타를 더한 것

```ts
interface CellContext<T extends RowData = any> extends CellRenderProps<T>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `cell` | `Cell<T, unknown>` | 해당 없음 (필수) | 셀 값을 읽는 TanStack 셀. |
| `column` | `Column<T, unknown>` | 해당 없음 (필수) | 셀에 해당하는 TanStack 열. |
| `table` | `Table<T>` | 해당 없음 (필수) | 셀에 해당하는 TanStack 표. |
| `meta?` | `ColumnMeta` | 미기재 | 열의 필터·표시·편집 메타데이터. |
| `href?` | `string` | 미기재 | `link` 슬롯에만 — `meta.link.to()` 결과를 `safeLinkHref` 로 거른 값. 안전하지 않은 주소면 `undefined` 다 (커스텀 `link` 슬롯은 이때 `<a>` 없이 글자만 그린다). |
| `onNavigate?` | `(href: string, row: T, event: MouseEvent<HTMLAnchorElement>) => void` | 미기재 | `link` 슬롯에만 — `TableContent onNavigate` (SPA 라우터 연결). 없으면 일반 `<a href>` |
| `value` | `unknown` | 해당 없음 (필수) | 셀에서 읽은 값. |
| `row` | `T` | 해당 없음 (필수) | 셀에 해당하는 원본 행. 그룹 이름을 그릴 때는 묶은 열의 값만 있다 — 다른 칸을 읽으면 그 이름은 `renderedValue` 로 보인다. |
| `rowIndex` | `number` | 해당 없음 (필수) | 행의 0부터 시작하는 인덱스. |
| `columnId` | `string` | 해당 없음 (필수) | 대상 열의 ID. |
| `renderedValue` | `ReactNode` | 해당 없음 (필수) | 라벨과 포맷을 거친 글자 — 감싸기만 하는 렌더러는 이것을 그대로 쓴다 |

관련: [`CellRenderProps`](api-kokotable.md#cellrenderprops) · [`ColumnMeta`](api-engine.md#columnmeta)

### `CellRendererDef`

타입 · `packages/renderers/core/src/cells.ts` · 안내: [확장 계약 설계 › 셀 표시 규칙](extension-design.md#셀-표시-규칙)

셀 렌더러 정의 하나 — `id`(dataType 이나 장식 슬롯 이름)와 `render`, 선택 조건 `when`·우선순위 `order` 를 담는다.
`cellRenderers.register(def)` 나 Provider `cellRenderers` 로 등록한다.

```ts
interface CellRendererDef<T extends RowData = any>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `id` | `CellRendererId` | 해당 없음 (필수) | 렌더러를 찾을 데이터 타입 또는 사용자 ID. |
| `when?` | `(ctx: CellContext<T>) => boolean` | 미기재 | 이 정의를 어느 셀에 쓸지 — 있으면 dataType 일치보다 먼저 본다 |
| `render` | `(ctx: CellContext<T>) => ReactNode` | 해당 없음 (필수) | 셀 문맥을 받아 표시 내용을 만든다. |
| `order?` | `number` | 미기재 | `when` 정의끼리의 우선순위 — 작을수록 먼저 (미지정 = 등록 순서) |

관련: [`CellRendererId`](api-renderers-core.md#cellrendererid) · [`CellContext`](api-table-props.md#cellcontext)

### `ColumnMenuItemDef`

타입 · `packages/renderers/core/src/menus/columnMenu.ts` · 안내: [확장 계약 설계](extension-design.md)

컬럼 메뉴 항목 정의 하나 — `ColumnMenuCtx` 를 받는 `MenuItemDef` 다. Provider `menus.column` 패치의 `add`·`replace` 에 넣는다.

```ts
type ColumnMenuItemDef<T extends RowData = any> = MenuItemDef<ColumnMenuCtx<T>>;
```

관련: [`MenuItemDef`](api-renderers-core.md#menuitemdef) · [`ColumnMenuCtx`](api-renderers-core.md#columnmenuctx)

### `ColumnVisibilityMenuProps`

타입 · `packages/table/content/ColumnVisibilityMenu.tsx`

`ColumnVisibilityMenu` 의 props — 표와 단추 글, "기본값으로 초기화" 처리.

```ts
interface ColumnVisibilityMenuProps<T extends RowData>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `table` | `Table<T>` | 해당 없음 (필수) | 열을 보이고 숨길 표. |
| `label?` | `ReactNode` | 미기재 | 단추 글 — `null` 이면 아이콘만. 기본 `labels.ui.columnsButton` |
| `onReset?` | `() => void` | 미기재 | 있으면 맨 아래에 "기본값으로 초기화" 항목이 생긴다 |
| `className?` | `string` | 미기재 | 단추에 더할 class. |

### `DeleteConfirmDialogProps`

타입 · `packages/table/content/EditFormDialog.tsx`

삭제 확인 창의 props.

```ts
interface DeleteConfirmDialogProps
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `onConfirm` | `() => void \| Promise<unknown>` | 해당 없음 (필수) | 지우기 — Promise 면 기다린다. |
| `onClose` | `() => void` | 해당 없음 (필수) | 닫기. |

### `DetailPanelRowContext`

타입 · `packages/table/kit.tsx`

펼친 행과 상세 패널의 내용.

```ts
interface DetailPanelRowContext<T extends RowData = unknown>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `row` | `Row<T>` | 해당 없음 (필수) | 펼친 행. |
| `table` | `Table<T>` | 해당 없음 (필수) | 지금 표. |
| `columnCount` | `number` | 해당 없음 (필수) | 그려진 열 수 — 셀 하나로 줄을 채울 때 `colSpan` 에 쓴다. |
| `content` | `ReactNode` | 해당 없음 (필수) | 상세 패널의 내용. |

### `EditFormDialogProps`

타입 · `packages/table/content/EditFormDialog.tsx`

기본 편집 창의 props.

```ts
interface EditFormDialogProps<T extends RowData>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `table` | `Table<T>` | 해당 없음 (필수) | 열을 읽을 표. |
| `row?` | `Row<T> \| null` | 미기재 | 고칠 행 — 없으면 새 행. |
| `title?` | `string` | 미기재 | 제목 — 없으면 `labels.ui.editDialogTitle` · `createDialogTitle`. |
| `onSubmit` | `(changes: ReadonlyArray<readonly [columnId: string, value: unknown]>) => void \| Promise<unknown>` | 해당 없음 (필수) | 저장 — 바뀐 칸(새 행이면 입력한 칸)을 받는다. Promise 면 기다린다. |
| `onClose` | `() => void` | 해당 없음 (필수) | 닫기 — 저장이 끝났거나 바뀐 것이 없을 때. |
| `onCancel?` | `() => void` | 미기재 | 저장하지 않고 닫기 — '취소' · Escape · 창 밖 누르기. 없으면 `onClose`. |
| `EditCellComponent?` | `ComponentType<CellEditorProps<T>>` | 미기재 | 칸 편집기를 바꿔 끼운다 — 표의 `EditCellComponent` 와 같다. |

관련: [`CellEditorProps`](api-renderers-core.md#celleditorprops)

### `EmptyStateProps`

타입 · `packages/table/kit.tsx`

조회 결과가 없을 때 표와 안내 문구를 받는다.

```ts
interface EmptyStateProps<T extends RowData = unknown>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `message` | `ReactNode` | 해당 없음 (필수) | 보일 문구. |
| `table` | `Table<T>` | 해당 없음 (필수) | 지금 표. |
| `columnCount` | `number` | 해당 없음 (필수) | 그려진 열 수 — 셀 하나로 줄을 채울 때 `colSpan` 에 쓴다. |

### `ExportButtonsProps`

타입 · `packages/table/exporters/ExportButtons.tsx`

`ExportButtons` 의 props — `useExport` 옵션(표 · 엑셀/PDF 어댑터 · 파일 이름)과 단추 글.

```ts
interface ExportButtonsProps<T extends RowData> extends UseExportOptions<T>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `label?` | `ReactNode` | `내려받기 아이콘만` | 단추 글 |
| `all?` | `boolean` | `false` | 조건에 맞는 전체 행을 내보내는 줄도 둔다. 누르면 전체 행을 한 번 더 조회하므로(서버 모드) 서버가 그만큼 큰 쪽을 받아 줄 때 켠다. `KokoTable` · `TableRoot` 안이거나 `table` 에 `useKokoTable` 이 준 표를 넘겼을 때 쓴다 — 그 밖에는 `fetchAll` 도 넘긴다. |
| `formatLabels?` | `{ csv?: string; xlsx?: string; pdf?: string; print?: string }` | 미기재 | 형식 이름 — 언어와 무관한 낱말이라 문구 묶음에 두지 않았다 |
| `className?` | `string` | 미기재 | 단추에 더할 class. |
| `table` | `Table<T> \| DataTable<T>` | 해당 없음 (필수) | 내보낼 표 — TanStack 인스턴스 또는 `useDataTable` 결과. |
| `adapter?` | `ExportAdapter<T> \| undefined` | 미기재 | XLSX · PDF · 인쇄 어댑터 — 변환은 앱 몫이다. 렌더마다 새로 만들지 않게 메모해 둔다. |
| `fileName?` | `string \| undefined` | `"export"` | 내려받을 파일 이름(확장자 제외). |
| `csvOptions?` | `CsvOptions \| undefined` | 미기재 | CSV 옵션 — 구분자 · BOM 등. 포맷터는 Provider 것이 기본이다. |
| `fetchAll?` | `(() => Promise<T[]>) \| undefined` | 미기재 | 조건에 맞는 전체 행을 받는 함수 — 표의 `fetchAll`. 있어야 `exportAll` 이 동작한다. |

관련: [`UseExportOptions`](api-renderers-core.md#useexportoptions) · [`DataTable`](api-engine.md#datatable) · [`ExportAdapter`](api-engine.md#exportadapter) · [`CsvOptions`](api-engine.md#csvoptions)

### `FilterAreaProps`

타입 · `packages/table/filter/FilterArea.tsx`

필터 입력은 source 또는 search 중 하나로 연결한다.

```ts
type FilterAreaProps<T extends RowData> = Omit<UseFilterAreaOptions<T>, "source"> & (
  | { source: AnyFilterSource<T>; search?: never }
  | { search: AnyFilterSource<T>; source?: never }
) & {
  // 격자의 상세 입력을 한 줄 요약과 팝오버로 접는다.
  collapseDetail?: boolean;
  // 목록 끝에 덧붙일 칸(식 열 섹션 등)
  children?: ReactNode;
  slotProps?: Pick<KokoTableSlotProps, "filterLabel" | "filterInput" | "filterPopover">;
  className?: string;
}
```

관련: [`UseFilterAreaOptions`](api-renderers-core.md#usefilterareaoptions) · [`AnyFilterSource`](api-engine.md#anyfiltersource) · [`KokoTableSlotProps`](api-table-props.md#kokotableslotprops)

### `FilterModalButtonProps`

타입 · `packages/table/addons/FilterModal.tsx`

조건 창을 여는 단추의 문구와 검색 상태.

```ts
interface FilterModalButtonProps<T extends RowData> extends Omit<FilterModalProps<T>, "open" | "onClose">
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `label?` | `ReactNode` | 미기재 | 단추 글자 — 없으면 아이콘 단추 |
| `tooltip?` | `string` | 미기재 | 단추의 도움말이자 접근성 이름. |
| `labels?` | `Partial<{ search: string; cancel: string; reset: string; }> \| undefined` | 미기재 | 설명 미기재 |
| `search` | `FilterModalSearch<T>` | 해당 없음 (필수) | 설명 미기재 |
| `className?` | `string \| undefined` | 미기재 | 설명 미기재 |
| `source?` | `AnyFilterSource<T> \| undefined` | 미기재 | 필드를 읽을 곳 — 없으면 `search` |
| `title?` | `ReactNode` | 미기재 | 설명 미기재 |
| `direction?` | `"column" \| "grid" \| undefined` | 미기재 | 설명 미기재 |
| `gridCols?` | `Partial<GridColsConfig> \| GridColCount \| undefined` | 미기재 | 설명 미기재 |
| `children?` | `ReactNode` | 미기재 | 설명 미기재 |
| `closeOnReset?` | `boolean \| undefined` | 미기재 | 설명 미기재 |

관련: [`FilterModalSearch`](api-renderers-core.md#filtermodalsearch) · [`AnyFilterSource`](api-engine.md#anyfiltersource) · [`GridColsConfig`](api-renderers-core.md#gridcolsconfig) · [`GridColCount`](api-renderers-core.md#gridcolcount)

### `FilterStatusContentProps`

타입 · `packages/table/addons/FilterStatusModal.tsx`

적용한 조건과 편집 중인 조건의 비교 기준.

```ts
interface FilterStatusContentProps<T extends RowData>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `search` | `FilterStatusSearch<T>` | 해당 없음 (필수) | 조건을 읽을 검색 상태. |
| `columns?` | `TableColumnDefs<T>` | 미기재 | 조건에 이름을 붙일 열 정의. 없으면 검색 상태의 열. |
| `compareDraft?` | `boolean` | 미기재 | 초안(아직 검색하지 않은 값)과 견줄지 |
| `showImmediate?` | `boolean` | 미기재 | 정렬 · 그룹 · 쪽 — 단추 없이 바로 걸리는 조건 |

관련: [`FilterStatusSearch`](api-renderers-core.md#filterstatussearch) · [`TableColumnDefs`](api-kokotable.md#tablecolumndefs)

### `FormulaColumnSectionProps`

타입 · `packages/table/formulaColumns/FormulaColumnSection.tsx`

`FormulaColumnSection` 의 props — 화면의 식 열 상태(`useTableScreen().virtualColumns.state`)와 필터 입력 여부.

```ts
interface FormulaColumnSectionProps<T extends RowData = RowData>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `virtualColumns` | `UseVirtualColumnsReturn<T>` | 해당 없음 (필수) | 식 열의 상태와 바꾸는 함수. |
| `fields?` | `ReadonlyArray<VirtualColumnField>` | 미기재 | 식에서 쓸 수 있는 필드. 없으면 표의 열. |
| `enableFilter?` | `boolean` | `false` | 카드마다 그 열의 필터 입력칸을 둘지. |
| `addLabel?` | `ReactNode` | 미기재 | 추가 칸의 글. 없으면 `labels.ui` 의 문구. |
| `gridSize?` | `Record<string, number>` | 미기재 | 필터 슬롯의 반응형 칸 폭. 지정하면 같은 격자 안에 카드와 추가 단추를 놓는다. |
| `inGrid?` | `boolean` | `gridSize를 지정하면 true` | 필터 구역이 격자면 카드를 그 격자의 칸으로 바로 낸다(`display: contents`) — 감싸면 카드 여럿이 한 칸에 몰린다. |
| `itemClassName?` | `string` | 미기재 | 격자에서 카드 한 칸의 폭 class. 직접 지정하면 gridSize보다 우선한다. |
| `className?` | `string` | 미기재 | 구역에 더할 class. |

관련: [`UseVirtualColumnsReturn`](api-renderers-core.md#usevirtualcolumnsreturn) · [`VirtualColumnField`](api-renderers-core.md#virtualcolumnfield)

### `GetRows`

`kokotable`에서 내보내는 것과 같은 선언입니다. 설명은 [`GetRows`](api-kokotable.md#getrows) 절에 있습니다.

### `GetRowsResult`

`kokotable`에서 내보내는 것과 같은 선언입니다. 설명은 [`GetRowsResult`](api-kokotable.md#getrowsresult) 절에 있습니다.

### `GroupRow`

`kokotable`에서 내보내는 것과 같은 선언입니다. 설명은 [`GroupRow`](api-kokotable.md#grouprow) 절에 있습니다.

### `GroupRowRenderContext`

타입 · `packages/table/kit.tsx`

그룹 행 한 줄을 바꿀 때 필요한 값과 키보드, 가상화 속성.

```ts
interface GroupRowRenderContext<T extends RowData = unknown>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `node` | `GroupTreeNode<T>` | 해당 없음 (필수) | 이 그룹 — 값 · 건수 · 하위 그룹. |
| `depth` | `number` | 해당 없음 (필수) | 묶은 단계(0부터). |
| `table` | `Table<T>` | 해당 없음 (필수) | 지금 표. |
| `columns` | `Array<Column<T, unknown>>` | 해당 없음 (필수) | 그려지는 순서의 열. |
| `aggregates` | `AggregateResult` | 해당 없음 (필수) | 열마다의 집계 결과. |
| `toggle` | `() => void` | 해당 없음 (필수) | 펼치거나 접는다. |
| `expanded` | `boolean` | 해당 없음 (필수) | 펼쳐져 있는가. |
| `columnCount` | `number` | 해당 없음 (필수) | 그려진 열 수 — 셀 하나로 줄을 채울 때 `colSpan` 에 쓴다. |
| `groupColumn?` | `Column<T, unknown>` | 미기재 | 묶은 열. 표에 없는 열이면 `undefined`. |
| `groupValue` | `ReactNode` | 해당 없음 (필수) | 그룹 이름 자리의 기본 그림(값과 건수). |
| `rowProps` | `ComponentProps<"tr">` | 해당 없음 (필수) | `<tr>` 에 펼칠 속성 — 키보드 · 가상화 · class 가 들어 있다. |

관련: [`GroupTreeNode`](api-engine.md#grouptreenode) · [`AggregateResult`](api-engine.md#aggregateresult)

### `GroupingBarProps`

타입 · `packages/table/grouping/GroupingBar.tsx`

`GroupingBar` 의 props — 그룹 기준(제어형)과 묶을 수 있는 열, 오른쪽 끝 자리.

```ts
interface GroupingBarProps<T extends RowData>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `grouping` | `string[]` | 해당 없음 (필수) | 묶은 열 ID — 위 단계부터. |
| `onChange` | `(grouping: string[]) => void` | 해당 없음 (필수) | 묶는 열이 바뀌면 새 목록을 받는다. |
| `columns` | `TableColumnDefs<T>` | 해당 없음 (필수) | 묶을 열을 고를 열 정의. `group` 을 켠 열만 나온다. |
| `placeholder?` | `string` | 미기재 | 아무것도 묶지 않았을 때의 안내 글. |
| `firstAddLabel?` | `string` | 미기재 | 첫 묶기 전까지 + 단추에 함께 보일 글. |
| `enableDrag?` | `boolean` | `true` | 칩 끌어 옮기기 · 머리 칸 끌어 놓기 |
| `extra?` | `ReactNode` | 미기재 | 오른쪽 끝 — 그룹 설정 단추 자리 |
| `className?` | `string` | 미기재 | 막대에 더할 class. |
| `transforms?` | `Readonly<Record<string, GroupingTransform>>` | 미기재 | 열마다 지금 쓰는 묶는 단위 — 칩에 단위를 붙인다 |

관련: [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) · [`GroupingTransform`](api-engine.md#groupingtransform)

### `GroupingSettingsButtonProps`

타입 · `packages/table/grouping/GroupingSettingsButton.tsx`

`GroupingSettingsButton` 의 props — 그룹 열 배치 · 묶음 배치 크기 · 집계. 다룰 것이 없으면 단추가 나오지 않는다.

```ts
interface GroupingSettingsButtonProps<T extends RowData> extends Partial<Omit<AggregationChipsProps<T>, "columns">>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `columns` | `TableColumnDefs<T>` | 해당 없음 (필수) | 집계 함수를 고를 열 정의. |
| `groupedColumnMode?` | `GroupedColumnMode` | 미기재 | 묶은 열을 어디에 둘지. |
| `onGroupedColumnModeChange?` | `(mode: GroupedColumnMode) => void` | 미기재 | 묶은 열의 자리를 바꿨을 때. 없으면 그 칸이 나오지 않는다. |
| `batchSize?` | `number` | 미기재 | 그룹 안에서 한 번에 보일 행 수. |
| `onBatchSizeChange?` | `(size: number) => void` | 미기재 | 한 번에 보일 행 수를 바꿨을 때. 없으면 그 칸이 나오지 않는다. |
| `tooltip?` | `string` | 미기재 | 단추의 도움말이자 접근성 이름. |
| `transforms?` | `Readonly<Record<string, GroupingTransform>>` | 미기재 | 열마다 지금 쓰는 묶는 단위 |
| `onTransformChange?` | `(columnId: string, transform: GroupingTransform \| null) => void` | 미기재 | 묶는 단위 변경(`null` = 그대로) — 없으면 묶는 단위 칸이 안 보인다 |
| `cascade?` | `Readonly<Record<string, CascadeGrouping>>` | 미기재 | 통합 열마다 지금 쓰는 묶는 방식 |
| `onCascadeChange?` | `(columnId: string, mode: CascadeGrouping) => void` | 미기재 | 묶는 방식 변경 — 없으면 묶는 방식 칸이 안 보인다 |
| `value?` | `AggregationSpec \| undefined` | 미기재 | 설명 미기재 |
| `onChange?` | `((value: AggregationSpec) => void) \| undefined` | 미기재 | 설명 미기재 |
| `serverOnly?` | `boolean \| undefined` | 미기재 | 서버가 못 하는 함수는 점선으로 |
| `columnIds?` | `string[] \| undefined` | 미기재 | 설명 미기재 |
| `registry?` | `Registry<AggregationDef> \| undefined` | 미기재 | 설명 미기재 |

관련: [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) · [`GroupedColumnMode`](api-renderers-core.md#groupedcolumnmode) · [`GroupingTransform`](api-engine.md#groupingtransform) · [`CascadeGrouping`](api-engine.md#cascadegrouping) · [`AggregationSpec`](api-engine.md#aggregationspec) · [`Registry`](api-engine.md#registry) · [`AggregationDef`](api-kokotable.md#aggregationdef)

### `HeaderDef`

타입 · `packages/renderers/core/src/columns/headerTypes.ts` · 안내: [확장 계약 설계 › 2. 헤더](extension-design.md#2-헤더)

헤더 정의 하나 — 헤더 셀 내용 전체(`render`)나 일부 자리(`slots`)를 바꾸고 정렬·고정 같은 규칙(`rules`)을 정한다.
Provider `headers[]` 에 넣거나 열의 `header: { label, def }` 로 건다. `when` 이 참인 첫 정의가 이긴다.

```ts
interface HeaderDef<T extends RowData = any>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `id` | `string` | 해당 없음 (필수) | 헤더 정의를 구분하는 ID. |
| `render?` | `(ctx: HeaderRenderContext<T>, slots: HeaderSlots<T>) => ReactNode` | 미기재 | 헤더 셀 내용 전체 교체. 미지정 시 기본 배치(`renderDefaultHeader`)가 `slots` 를 조합한다. 바깥 `<th>`(colSpan · 고정 sticky · 폭 · 우클릭 메뉴)는 유지된다 — `<th>` 까지 바꾸려면 `components.HeaderCell`. |
| `slots?` | `Partial<HeaderSlots<T>>` | 미기재 | 일부 자리만 교체 — 나머지는 기본 슬롯 |
| `rules?` | `HeaderRules<T>` | 미기재 | 이 헤더의 정렬·고정·숨김 등 허용 규칙. |
| `when?` | `(ctx: HeaderContext<T>) => boolean` | 미기재 | 이 정의를 어느 컬럼에 적용할지 (Provider `headers[]` 에서 첫 참 정의가 이긴다). 미지정 = 모든 컬럼 |

관련: [`HeaderRenderContext`](api-renderers-core.md#headerrendercontext) · [`HeaderSlots`](api-renderers-core.md#headerslots)

### `HtmlTableProps`

타입 · `packages/renderers/core/src/html/Table.tsx`

HTML 표의 입력 — `useKokoTable` 이 준 표와 렌더러 설정. 편집은 표 옵션 `edit` · 열의 `edit` 를 따른다.

```ts
interface HtmlTableProps<T> extends Omit<RendererProviderProps, "children">
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `table` | `KokoTableInstance<T & object>` | 해당 없음 (필수) | 행, 조회, 필터 상태를 공유하는 표(`useKokoTable`). |
| `caption?` | `ReactNode` | 미기재 | 표 이름. |
| `components?` | `Partial<RendererParts> \| undefined` | 미기재 | 렌더러 위에 덮을 부품. |
| `renderer?` | `Renderer \| undefined` | 미기재 | 렌더러 — 부품 · 구역 모양 · 감싸개. 안쪽 Provider 의 렌더러가 이긴다. |
| `styles?` | `Partial<Record<RendererSlot, RendererStyleRule<unknown>>> \| undefined` | 미기재 | 일반 표 스타일. |
| `pivotStyles?` | `Partial<Record<"cell" \| "row" \| "headerCell" \| "totalRow", RendererStyleRule<unknown>>> \| undefined` | 미기재 | 피벗 전용 스타일. |
| `filterInputs?` | `Partial<Record<FilterVariant, FilterRender>> \| undefined` | 미기재 | 입력 방식별 앱 편집기. |
| `filterKinds?` | `Readonly<Record<string, { editor?: FilterRender; chip?(value: unknown, operator: string): ReactNode; }>> \| undefined` | 미기재 | 종류 id별 앱 편집기. |

관련: [`RendererProviderProps`](api-renderers-core.md#rendererproviderprops) · [`KokoTableInstance`](api-kokotable.md#kokotableinstance) · [`RendererParts`](api-renderers-core.md#rendererparts) · [`Renderer`](api-renderers-core.md#renderer) · [`FilterVariant`](api-kokotable.md#filtervariant) · [`FilterRender`](api-engine.md#filterrender)

### `KokoClassNames`

타입 · `packages/table/kit.tsx`

자리마다 앱이 덧붙일 Tailwind class — `<KokoTable classNames={{ headerCell: "bg-muted" }} />`

```ts
type KokoClassNames = Partial<Record<KokoSlot | KokoExtraSlot, string>>;
```

관련: [`KokoSlot`](api-renderers-core.md#kokoslot)

### `KokoColumn`

`kokotable`에서 내보내는 것과 같은 선언입니다. 설명은 [`KokoColumn`](api-kokotable.md#kokocolumn) 절에 있습니다.

### `KokoColumnJson`

타입 · `packages/table/KokoTable.tsx` · 안내: [KokoTable props › Next.js에서 JSON으로 설정하기 — options](guides/table-screen.md#nextjs에서-json으로-설정하기--options)

서버 컴포넌트가 넘길 수 있는 열 — `defineColumns` 열의 JSON 부분. 함수가 없어 Next.js 의 서버 → 클라이언트 경계를 넘는다.
셀 그리기 · 계산 열처럼 함수가 필요한 열은 클라이언트 모듈에서 `useKokoTable` 로 만들어 `table` 로 넘긴다.

```ts
interface KokoColumnJson
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `type` | `"text" \| "number" \| "date" \| "boolean"` | 해당 없음 (필수) | 열의 종류. |
| `key` | `string` | 해당 없음 (필수) | 행의 필드 경로 — `customer.name` 처럼 점으로 이을 수 있다. |
| `header` | `string` | 해당 없음 (필수) | 헤더에 보일 이름. |
| `size?` | `number` | 미기재 | 처음 너비(px). |
| `minSize?` | `number` | 미기재 | 끌어 줄일 수 있는 가장 좁은 너비(px). |
| `maxSize?` | `number` | 미기재 | 끌어 넓힐 수 있는 가장 넓은 너비(px). |
| `align?` | `"left" \| "center" \| "right"` | 미기재 | 숫자는 기본 right |
| `options?` | `Array<string \| number \| boolean \| { label: string; value: string \| number \| boolean }>` | 미기재 | 고를 값 — 있으면 필터가 고르기가 된다. 값 배열이면 라벨 = 값 |
| `agg?` | `AggregationId \| AggregationId[] \| false` | 미기재 | 묶은 그룹 줄의 집계. `false` 면 메뉴에서도 더하지 못한다 |
| `total?` | `"sum" \| "count" \| "min" \| "max" \| "avg"` | 미기재 | 표 바닥 합계 줄 |
| `hidden?` | `boolean \| "always"` | 미기재 | `true` 처음엔 숨김 · `"always"` 표에 안 그림(필터는 남음) |
| `filter?` | `false \| FilterVariant \| { variant?: FilterVariant; operators?: FilterOperator[] \| "all"; allowEmpty?: boolean }` | 미기재 | `false` 면 필터 구역에서 뺀다. 종류 이름만 주면 `{ variant }` 의 줄임 |
| `sort?` | `false` | 미기재 | `false` 면 머리글을 눌러도 정렬하지 않는다 |
| `group?` | `boolean` | 미기재 | 묶기 기준으로 허용할지 지정한다. 생략하면 columnDefaults.group을 따른다 |
| `withTime?` | `boolean` | 미기재 | 날짜 열의 시각 표시 |

관련: [`AggregationId`](api-kokotable.md#aggregationid) · [`FilterVariant`](api-kokotable.md#filtervariant) · [`FilterOperator`](api-kokotable.md#filteroperator)

### `KokoProviderDefaults`

타입 · `packages/renderers/core/src/config.ts` · 안내: [덮어쓰기와 확장 › 기본값 — defaults](customization.md#기본값--defaults)

`<KokoProvider defaults>` 가 받는 값 — 모양 기본값(밀도 · 쪽 크기 후보 …)과 표 기본값(`features` · `columnDefaults` · `apply` · `pageSize` ·
`debounceMs` · `groupBatchSize` · `rowId` · `remember` · `columnResizeMode` · `editActivate` · `dateCloseOnSelect` · `locale`).
표 기본값은 코어 컨텍스트로도 내려가 `useKokoTable` 이 읽는다.

```ts
type KokoProviderDefaults = Partial<KokoTableDefaults> & KokoTableAppDefaults;
```

관련: [`KokoTableAppDefaults`](api-engine.md#kokotableappdefaults)

### `KokoProviderProps`

타입 · `packages/table/provider/KokoProvider.tsx`

`KokoProvider` 의 props — 화면 계약 설정(문구 · 기본값 · 레지스트리 · 메뉴)에 언어와 자리 class 를 더한다.

```ts
interface KokoProviderProps<T extends RowData = unknown> extends Omit<KokoHeadlessProviderProps,
  "children" | "menus" | "headers" | "cellRenderers" | "onOpenFilter">, RendererProviderProps
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `menus?` | `{ column?: ColumnMenuPatch<T>; row?: RowMenuPatch<T> }` | 미기재 | 열·행 메뉴의 문맥에는 이 표의 행 타입이 유지된다. |
| `headers?` | `HeaderDef<T>[]` | 미기재 | 열 머리 규칙과 표시 부품. |
| `cellRenderers?` | `CellRendererDef<T>[] \| Registry<CellRendererDef<T>>` | 미기재 | 셀 렌더러를 추가하거나 레지스트리를 교체한다. |
| `onOpenFilter?` | `(column: Column<T, unknown>, table: Table<T>) => void` | 미기재 | 열 메뉴에서 필터를 열 때 해당 열과 표를 받는다. |
| `components?` | `Partial<KokoTableComponents>` | 미기재 | 렌더러 위에 덮을 부품. |
| `slotProps?` | `KokoTableSlotProps<T>` | 미기재 | 모든 표의 자리마다 더할 속성. |
| `pivotSlotProps?` | `KokoPivotSlotProps` | 미기재 | 모든 피벗의 자리마다 더할 속성. |
| `locale?` | `"ko" \| "en"` | 미기재 | 영어를 고르면 영문 문구 위에 앱의 문구를 얹는다. |
| `classNames?` | `KokoClassNames` | 미기재 | 자리마다 덧붙일 Tailwind class. |
| `children?` | `ReactNode` | 미기재 | 설정을 적용할 영역. |
| `labels?` | `KokoTableLabelsInput \| undefined` | 미기재 | 표시 문구 — 준 키만 바뀐다(`EN_LABELS` 를 주면 영어). |
| `defaults?` | `KokoProviderDefaults \| undefined` | 미기재 | 앱 기본값 — 준 키만 바뀐다. 모양(밀도 · 쪽 크기 후보 …)과 표 기본값(`features` · `apply` · `pageSize` · `debounceMs` · `groupBatchSize` · `rowId` · `remember` …)을 함께 받는다. 표 기본값은 `useKokoTable` 도 읽는다. |
| `fetch?` | `{ (input: RequestInfo \| URL, init?: RequestInit): Promise<Response>; (input: string \| URL \| Request, init?: RequestInit): Promise<Response>; } \| undefined` | 미기재 | JSON 꼴 `<KokoTable options={{ endpoint: "/api/…", columns }}>` 가 부르는 `fetch` — 헤더 · 인증을 앱에서 한 번 정한다. 없으면 바깥 Provider, 그것도 없으면 전역 `fetch` |
| `aggregations?` | `Registry<AggregationDef> \| AggregationDef[] \| undefined` | 미기재 | 집계 정의 배열(바깥 위에 더함) 또는 레지스트리(통째로 바꿈). |
| `exportFormatters?` | `ExportFormatterDef[] \| Registry<ExportFormatterDef> \| undefined` | 미기재 | 내보내기 포맷터 정의 배열(바깥 위에 더함) 또는 레지스트리(통째로 바꿈). |
| `renderer?` | `Renderer \| undefined` | 미기재 | 렌더러 — 부품 · 구역 모양 · 감싸개. 안쪽 Provider 의 렌더러가 이긴다. |
| `styles?` | `Partial<Record<RendererSlot, RendererStyleRule<unknown>>> \| undefined` | 미기재 | 일반 표 스타일. |
| `pivotStyles?` | `Partial<Record<"cell" \| "row" \| "headerCell" \| "totalRow", RendererStyleRule<unknown>>> \| undefined` | 미기재 | 피벗 전용 스타일. |
| `filterInputs?` | `Partial<Record<FilterVariant, FilterRender>> \| undefined` | 미기재 | 입력 방식별 앱 편집기. |
| `filterKinds?` | `Readonly<Record<string, { editor?: FilterRender; chip?(value: unknown, operator: string): ReactNode; }>> \| undefined` | 미기재 | 종류 id별 앱 편집기. |

관련: [`KokoHeadlessProviderProps`](api-renderers-core.md#kokoheadlessproviderprops) · [`RendererProviderProps`](api-renderers-core.md#rendererproviderprops) · [`ColumnMenuPatch`](api-renderers-core.md#columnmenupatch) · [`RowMenuPatch`](api-renderers-core.md#rowmenupatch) · [`HeaderDef`](api-table-props.md#headerdef) · [`CellRendererDef`](api-table-props.md#cellrendererdef) · [`Registry`](api-engine.md#registry) · [`KokoTableComponents`](api-table-props.md#kokotablecomponents) · [`KokoTableSlotProps`](api-table-props.md#kokotableslotprops) · [`KokoClassNames`](api-table-props.md#kokoclassnames) · [`KokoTableLabelsInput`](api-table-props.md#kokotablelabelsinput) · [`KokoProviderDefaults`](api-table-props.md#kokoproviderdefaults)

### `KokoRegionProps`

타입 · `packages/table/KokoTable.tsx` · 안내: [KokoTable props › 구역 바꾸기 — KokoRegionProps](guides/table-screen.md#구역-바꾸기--kokoregionprops)

구역을 바꾼 부품의 props — 기본 부품과 같은 props 에 기본 부품 `Default` 를 더 받는다. 감싸려면 `<Default {...props} />`.

```tsx
function MyFilters({ Default, ...props }: KokoRegionProps<"FilterArea", Order>) {
  return <><FilterModalButton search={props.source} /><Default {...props} /></>;
}
<KokoTable table={table} components={{ FilterArea: MyFilters }} />
```

```ts
type KokoRegionProps<N extends keyof KokoRegionPropsMap<RowData>, T extends RowData = any> = // eslint-disable-line @typescript-eslint/no-explicit-any
  KokoRegionPropsMap<T>[N] & { Default: ComponentType<KokoRegionPropsMap<T>[N]> };
```

관련: [`KokoRegionPropsMap`](api-table-props.md#kokoregionpropsmap)

### `KokoRegionPropsMap`

타입 · `packages/table/KokoTable.tsx`

화면이 구역마다 넘기는 props — 구역을 바꾼 부품도 이것을 받는다

```ts
interface KokoRegionPropsMap<T extends RowData>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `FilterArea` | `Omit<FilterAreaProps<T>, "source" \| "search"> & { source: TableSearch<T> }` | 해당 없음 (필수) | 필터 칸 구역 — `source` 는 화면의 검색 상태 |
| `SearchBar` | `SearchBarProps<T>` | 해당 없음 (필수) | 검색 막대(위쪽 검색창 · 검색 · 초기화) |
| `TableContent` | `TableContentProps<T>` | 해당 없음 (필수) | 표 본문 |
| `Pagination` | `PaginationProps<T>` | 해당 없음 (필수) | 쪽 막대 |
| `GroupingBar` | `GroupingBarProps<T>` | 해당 없음 (필수) | 묶기 막대 |

관련: [`FilterAreaProps`](api-table-props.md#filterareaprops) · [`TableSearch`](api-engine.md#tablesearch) · [`SearchBarProps`](api-table-props.md#searchbarprops) · [`TableContentProps`](api-table-props.md#tablecontentprops) · [`PaginationProps`](api-table-props.md#paginationprops) · [`GroupingBarProps`](api-table-props.md#groupingbarprops)

### `KokoTableComponents`

타입 · `packages/table/kit.tsx`

기본 HTML과 공유하는 부품 및 표 내부의 행·상태 부품.

```ts
interface KokoTableComponents extends RendererComponents
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `EmptyState` | `<T extends RowData>(props: EmptyStateProps<T>) => ReactNode` | 해당 없음 (필수) | 행이 없을 때의 자리. |
| `LoadingFallback` | `<T extends RowData>(props: LoadingFallbackProps<T>) => ReactNode` | 해당 없음 (필수) | 첫 조회를 기다리는 동안의 본문. |
| `GroupRow` | `<T extends RowData>(props: GroupRowRenderContext<T>) => ReactNode` | 해당 없음 (필수) | 그룹 행 한 줄. |
| `DetailPanelRow` | `<T extends RowData>(props: DetailPanelRowContext<T>) => ReactNode` | 해당 없음 (필수) | 펼친 행 아래의 상세 패널 줄. |
| `ErrorFallback` | `ComponentType<{ error?: Error \| null; onRetry?: () => void; onResetFilters?: () => void; compact?: boolean; }>` | 해당 없음 (필수) | 조회가 실패했을 때의 자리. |
| `EditCell` | `RendererComponents["EditInput"]` | 해당 없음 (필수) | 셀 편집기. |
| `AggregateChip` | `ComponentType<AggregateChipProps>` | 해당 없음 (필수) | 그룹 행의 집계 칩. |
| `TextInput` | `ComponentType<RendererTextInputProps>` | 해당 없음 (필수) | 필터 문자열 입력. |
| `EditInput` | `<T>(props: CellEditorProps<T> & RendererAppearance) => ReactNode` | 해당 없음 (필수) | 셀 값 편집과 확정·취소. |
| `ColumnMenu` | `ComponentType<RendererColumnMenuProps>` | 해당 없음 (필수) | 열 작업 메뉴. |
| `Cell` | `ComponentType<ClassAttributes<HTMLTableDataCellElement> & TdHTMLAttributes<HTMLTableDataCellElement> & { state: RendererState; }>` | 해당 없음 (필수) | 본문 칸. state는 DOM에 전달하지 않는다. |
| `Table` | `ComponentType<DetailedHTMLProps<TableHTMLAttributes<HTMLTableElement>, HTMLTableElement>>` | 해당 없음 (필수) | 표를 담는 table. |
| `HeaderCell` | `ComponentType<DetailedHTMLProps<ThHTMLAttributes<HTMLTableHeaderCellElement>, HTMLTableHeaderCellElement>>` | 해당 없음 (필수) | 머리 칸. |
| `Row` | `ComponentType<DetailedHTMLProps<HTMLAttributes<HTMLTableRowElement>, HTMLTableRowElement>>` | 해당 없음 (필수) | 행. |
| `Button` | `ComponentType<DetailedHTMLProps<ButtonHTMLAttributes<HTMLButtonElement>, HTMLButtonElement>>` | 해당 없음 (필수) | 정렬·검색·메뉴·쪽 이동 단추. |

관련: [`RendererComponents`](api-renderers-core.md#renderercomponents) · [`EmptyStateProps`](api-table-props.md#emptystateprops) · [`LoadingFallbackProps`](api-table-props.md#loadingfallbackprops) · [`GroupRowRenderContext`](api-table-props.md#grouprowrendercontext) · [`DetailPanelRowContext`](api-table-props.md#detailpanelrowcontext) · [`AggregateChipProps`](api-table-props.md#aggregatechipprops) · [`RendererTextInputProps`](api-renderers-core.md#renderertextinputprops) · [`CellEditorProps`](api-renderers-core.md#celleditorprops) · [`RendererAppearance`](api-renderers-core.md#rendererappearance) · [`RendererState`](api-renderers-core.md#rendererstate)

### `KokoTableInstance`

`kokotable`에서 내보내는 것과 같은 선언입니다. 설명은 [`KokoTableInstance`](api-kokotable.md#kokotableinstance) 절에 있습니다.

### `KokoTableJsonOptions`

타입 · `packages/table/KokoTable.tsx`

직렬화 꼴의 표 옵션 — `useKokoTable` 옵션의 JSON 부분.

```tsx
// app/orders/page.tsx (서버 컴포넌트)
<KokoTable options={{ key: "orders", endpoint: "/api/orders/query", columns, initial: { pageSize: 50, sort: "-ordered_at" } }} />
```

```ts
type KokoTableJsonOptions = KokoTableJsonSettings & (
  | { /** 행 배열 — 클라이언트 */ rows: readonly object[]; endpoint?: never }
  | { /** 주소 — 서버(`POST` 에 `TableRequest`). 헤더 · 인증은 `<KokoProvider fetch>` */ endpoint: string; rows?: never }
);
```

관련: [`TableRequest`](api-kokotable.md#tablerequest) · [`KokoProvider`](api-table-components.md#kokoprovider)

### `KokoTableLabelsInput`

타입 · `packages/renderers/core/src/labels.ts`

Provider 에 넘기는 부분 덮어쓰기

```ts
interface KokoTableLabelsInput
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `operators?` | `Partial<Record<FilterOperator, string>>` | 미기재 | 덮어쓸 연산자 표시 문구. |
| `aggregations?` | `Partial<Record<AggFnKey, string>>` | 미기재 | 덮어쓸 집계 함수 표시 이름. |
| `aggregationsShort?` | `Partial<Record<AggFnKey, string>>` | 미기재 | 덮어쓸 집계 함수 짧은 이름. |
| `ui?` | `Partial<KokoUiLabels>` | 미기재 | 덮어쓸 표 UI 문구. |

관련: [`FilterOperator`](api-kokotable.md#filteroperator) · [`AggFnKey`](api-engine.md#aggfnkey)

### `KokoTableOptions`

`kokotable`에서 내보내는 것과 같은 선언입니다. 설명은 [`KokoTableOptions`](api-kokotable.md#kokotableoptions) 절에 있습니다.

### `KokoTableProps`

타입 · `packages/table/KokoTable.tsx` · 안내: [KokoTable props › props](guides/table-screen.md#props)

`KokoTable` 의 props — `useKokoTable` 로 만든 표(`table`)나 직렬화 꼴(`options`) 가운데 하나와 화면 옵션 · 꾸밈.

```ts
type KokoTableProps<T extends RowData> = KokoTableLookProps & KokoTableScreenOptions<T> & (
  | { table: KokoTableInstance<T>; options?: never }
  | { options: KokoTableJsonOptions; table?: never }
);
```

관련: [`KokoTableInstance`](api-kokotable.md#kokotableinstance) · [`KokoTableJsonOptions`](api-table-props.md#kokotablejsonoptions)

### `KokoTableSlotProps`

타입 · `packages/table/slots.tsx`

전체 표 또는 부품의 각 자리에 덧붙일 속성.

```ts
type KokoTableSlotProps<T extends RowData = RowData> = {
  [S in KokoTableSlot]?: SlotValue<KokoTableSlotPropsMap[S], KokoSlotContextOf<S, T>>;
};
```

관련: [`KokoTableSlot`](api-renderers-core.md#kokotableslot)

### `LoadingFallbackProps`

타입 · `packages/table/kit.tsx`

첫 조회에서 그릴 행 수와 현재 열 배치 — 받는 동안 본문 자리에 그린다(`ErrorFallback` 과 짝).

```ts
interface LoadingFallbackProps<T extends RowData = unknown>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `rows` | `number` | 해당 없음 (필수) | 그릴 빈 줄 수(`skeletonRows`). |
| `columns` | `Array<Column<T, unknown>>` | 해당 없음 (필수) | 그려질 열. |
| `columnCount` | `number` | 해당 없음 (필수) | 그려질 열 수. |
| `size` | `"small" \| "medium"` | 해당 없음 (필수) | 셀 크기 — 밀도에서 온다. |

### `OperatorMenuProps`

타입 · `packages/table/filter/inputs/OperatorMenu.tsx`

현재 연산자와 선택 가능한 연산자 및 변경 동작.

```ts
interface OperatorMenuProps
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `operator` | `FilterOperator` | 해당 없음 (필수) | 지금 연산자. |
| `options` | `readonly FilterOperator[]` | 해당 없음 (필수) | 고를 수 있는 연산자. 하나뿐이면 누를 수 없는 아이콘만 둔다. |
| `onChange` | `(operator: FilterOperator) => void` | 해당 없음 (필수) | 고른 연산자를 받는다. |
| `variant?` | `FilterVariant` | 미기재 | 필드의 입력 종류 — 종류에 따라 뜻이 다른 연산자의 이름을 고른다. |
| `className?` | `string` | 미기재 | 단추에 더할 class. |

관련: [`FilterOperator`](api-kokotable.md#filteroperator) · [`FilterVariant`](api-kokotable.md#filtervariant)

### `PaginationProps`

타입 · `packages/table/pagination/Pagination.tsx`

`Pagination` 의 props — 훅 옵션(소스 · 쪽 크기 후보 · 건수 표시 · 이동)에 건수 글 숨기기와 class 를 더한다.

```ts
interface PaginationProps<T extends RowData> extends UsePaginationOptions<T>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `showTotal?` | `boolean` | `true` | 왼쪽 건수 글 |
| `showEdges?` | `boolean` | `true` | 처음 · 끝 단추 |
| `pageSizeWidth?` | `number` | 미기재 | 쪽 크기 선택 폭(px). |
| `dense?` | `boolean` | 미기재 | 위아래 여백을 뺀다. |
| `density?` | `Density` | 미기재 | 위아래 여백을 정하는 밀도. 없으면 Provider 기본값. |
| `style?` | `import("react").CSSProperties` | 미기재 | 가장 바깥 요소의 style. |
| `slotProps?` | `Pick<KokoTableSlotProps, "pagination">` | 미기재 | 페이지 줄의 자리에 더할 속성. |
| `className?` | `string` | 미기재 | 가장 바깥 요소에 더할 class. |
| `more?` | `TableMore` | 미기재 | 무한 스크롤 — `table.more`. 있으면 쪽 번호 대신 받은 건수와 이어 받기 상태를 그린다 |
| `table?` | `KokoTableInstance<T> \| undefined` | 미기재 | `useKokoTable` 이 준 표 — 쪽 상태와, 묶였으면 그룹 단위 세기를 그 표에서 읽는다. |
| `pageSizeOptions?` | `number[] \| undefined` | 미기재 | 쪽 크기 후보. 없으면 Provider `defaults.pageSizeOptions`. |
| `total?` | `"count" \| "range" \| undefined` | 미기재 | 왼쪽 문구 모양 — 범위+건수(`"range"`) · 건수만(`"count"`). 없으면 Provider `defaults.paginationTotal`. |
| `pageTooltip?` | `boolean \| undefined` | 미기재 | 번호 칸에 행 범위 툴팁. 없으면 Provider `defaults.paginationPageTooltip`. |
| `jumpTo?` | `boolean \| undefined` | 미기재 | "페이지로 이동" 입력을 둔다. 없으면 Provider `defaults.paginationJumpTo`. |
| `unit?` | `"rows" \| "groups" \| undefined` | 미기재 | 세는 것 — 행(`"rows"`) 또는 맨 위 그룹(`"groups"`). 없으면 묶은 표는 `"groups"`, 아니면 `"rows"`. |
| `siblingCount?` | `number \| undefined` | 미기재 | 지금 쪽 양옆에 둘 번호 수. 없으면 1, 좁은 화면에서는 0. |
| `boundaryCount?` | `number \| undefined` | `1` | 처음 · 끝에 늘 둘 번호 수. |

관련: [`UsePaginationOptions`](api-renderers-core.md#usepaginationoptions) · [`Density`](api-renderers-core.md#density) · [`KokoTableSlotProps`](api-table-props.md#kokotableslotprops) · [`TableMore`](api-kokotable.md#tablemore) · [`KokoTableInstance`](api-kokotable.md#kokotableinstance)

### `PivotCellClick`

타입 · `packages/table/pivot/PivotTable.tsx`

누른 피벗 칸

```ts
interface PivotCellClick
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `row` | `PivotRowNode \| null` | 해당 없음 (필수) | 누른 셀의 행. 합계 줄이면 `null`. |
| `leafKey` | `string \| null` | 해당 없음 (필수) | 누른 셀의 열 키. 합계 열이면 `null`. |
| `value` | `unknown` | 해당 없음 (필수) | 셀의 값(형식을 붙이기 전). |
| `valueKey?` | `string` | 미기재 | 누른 값의 키. |
| `filter` | `FilterStage[] \| null` | 해당 없음 (필수) | 그 칸의 원본 행 조건 — `pivot` 이 없거나 조건으로 못 적는 칸(해 없는 월 등)이면 `null` |

관련: [`PivotRowNode`](api-kokotable.md#pivotrownode) · [`FilterStage`](api-kokotable.md#filterstage)

### `PivotChartProps`

타입 · `packages/table/pivot/PivotChart.tsx`

`PivotChart` 의 props — `pivot` 이나 이미 만든 추천(`plan`) 하나를 준다.

```ts
interface PivotChartProps extends PivotChartOptions
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `orientation?` | `"vertical" \| "horizontal"` | `"vertical"` | 막대 방향 |
| `pivot?` | `PivotState` | 미기재 | `usePivot` 의 결과 — 세는 중 · 오류를 그리고, 히트맵 추천이면 칸을 색칠한 표로 대신한다 |
| `plan?` | `PivotChartPlan` | 미기재 | 이미 만든 추천(`planChart` · `pivot.chart()`) — `pivot` 을 주면 쓰지 않는다 |
| `onSwap?` | `() => void` | 미기재 | 주면 범례 앞에 두 축의 이름과 축 전환 단추를 그린다 |
| `onResolvedMark?` | `(mark: PivotChartMark \| undefined) => void` | 미기재 | 실제로 그린 모양을 알린다. 그릴 값이 없으면 `undefined` |
| `valueKey?` | `string` | 미기재 | 그릴 값 키 — 없으면 결과의 첫 값 |
| `renderLabel?` | `PivotTableProps["renderLabel"]` | 미기재 | 눈금 · 범례 · 툴팁의 이름을 직접 그린다. |
| `formatValue?` | `(value: number) => string` | 미기재 | 값 글 — 막대 끝 · 툴팁. 기본은 앱 로캘의 천 단위 |
| `seriesColor?` | `PivotSeriesColor` | 미기재 | 계열 색 — 기본은 `--koko-chart-1`…`8` |
| `height?` | `number` | `280` | 세로 막대 · 선 · 면적 차트의 높이(px). |
| `maxHeight?` | `number \| string` | 미기재 | 가로 막대 목록이 길면 이 높이에서 스크롤 |
| `heatmapProps?` | `Omit<PivotTableProps, "pivot" \| "result" \| "valueKey" \| "heatmap">` | 미기재 | 히트맵으로 대신할 때 표에 넘길 props |
| `className?` | `string` | 미기재 | 차트에 더할 class. |
| `mark?` | `PivotChartMark \| undefined` | 미기재 | 지정하지 않으면 모양을 추천한다 |
| `x?` | `"rows" \| "columns" \| undefined` | 미기재 | 가로축으로 쓸 그룹 — 기본은 행, 한 축만 있으면 그 축 |

관련: [`PivotChartOptions`](api-kokotable.md#pivotchartoptions) · [`PivotState`](api-kokotable.md#pivotstate) · [`PivotChartPlan`](api-kokotable.md#pivotchartplan) · [`PivotChartMark`](api-kokotable.md#pivotchartmark) · [`PivotTableProps`](api-table-props.md#pivottableprops) · [`PivotSeriesColor`](api-table-props.md#pivotseriescolor)

### `PivotConfigPanelProps`

타입 · `packages/table/pivot/PivotConfigPanel.tsx`

`PivotConfigPanel` 의 props

```ts
interface PivotConfigPanelProps<T extends RowData = unknown>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `table?` | `KokoTableInstance<T>` | 미기재 | 피벗을 세는 표 — 고를 거리(열)와 데이터 필터(표의 검색 조건)를 읽는다 |
| `spec` | `PivotSpec` | 해당 없음 (필수) | 지금 적용된 명세 — 밖에서 바뀌면(프리셋) 패널도 따라간다 |
| `onSpecChange` | `(spec: PivotSpec) => void` | 해당 없음 (필수) | 적용할 명세 — 자동이면 잠시 기다렸다가, 수동이면 「실행」에서 부른다 |
| `fields?` | `readonly PivotField[]` | 미기재 | 고를 거리를 직접 — 없으면 표의 열에서 만든다 |
| `mode?` | `"auto" \| "manual"` | `"auto"` | `"auto"` 바꾸면 잠시 기다렸다 반영 · `"manual"` 「실행」 단추로 반영(필터 입력도 함께 적용한다). |
| `delay?` | `number` | `350` | 자동 반영까지 기다릴 시간(ms). |
| `pivot?` | `PivotState` | 미기재 | `usePivot` 의 결과 — 다시 세는 동안 「실행」 단추에 도는 표시 |
| `filters?` | `boolean` | `true` | 데이터 필터 구역 — 표의 필터 입력을 패널 안에서 접고 편다. 표에 필터 열이 없으면 나오지 않는다. |
| `defaultFiltersOpen?` | `boolean` | 미기재 | 데이터 필터 구역을 펴고 시작 |
| `having?` | `boolean` | `true` | 집계 조건(having) 구역. |
| `criteria?` | `boolean` | 미기재 | 특정 열·합계 조건, 우선순위 정렬과 기간 비교를 편집한다. |
| `conditions?` | `"classic" \| "panel" \| "result"` | 미기재 | 기본은 기존의 개별 입력. panel은 결과 조건을 한곳에 모으고, result는 PivotView 등의 결과 화면에서 고친다. |
| `result?` | `PivotResult` | 미기재 | 적용된 결과의 열 선택지. 없으면 pivot.result를 쓴다. |
| `initialSpec?` | `PivotSpec` | 미기재 | 「초기화」의 목적지 — 없으면 처음 받은 `spec` |
| `title?` | `ReactNode` | 미기재 | 머리 제목 — 기본 "피벗 설정" |
| `collapsible?` | `boolean` | `true` | 접기 단추. |
| `collapsed?` | `boolean` | 미기재 | 접힘 — 주면 앱이 정한다. |
| `defaultCollapsed?` | `boolean` | `false` | 접은 채 시작할지. |
| `onCollapsedChange?` | `(collapsed: boolean) => void` | 미기재 | 접거나 폈을 때. |
| `collapsedDirection?` | `"auto" \| "vertical" \| "horizontal"` | `"auto"` | 접혔을 때의 띠 — `"vertical"` 세로 띠(옆에 둔 패널) · `"horizontal"` 가로 띠(위에 둔 패널) · `"auto"` 넓은 화면은 세로, 좁은 화면은 가로. |
| `className?` | `string` | 미기재 | 패널에 더할 class. |

관련: [`KokoTableInstance`](api-kokotable.md#kokotableinstance) · [`PivotSpec`](api-kokotable.md#pivotspec) · [`PivotField`](api-table-props.md#pivotfield) · [`PivotState`](api-kokotable.md#pivotstate) · [`PivotResult`](api-kokotable.md#pivotresult)

### `PivotCriteriaProps`

타입 · `packages/table/pivot/PivotCriteria.tsx`

패널은 초안, 결과 머리는 실행한 명세를 넘긴다. 머리에서 추가하면 그 열과 값으로 시작한다.

```ts
interface PivotCriteriaProps
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `spec` | `PivotSpec` | 해당 없음 (필수) | 고칠 피벗 명세. |
| `onSpecChange` | `(next: PivotSpec) => void` | 해당 없음 (필수) | 바꾼 명세를 받는다. |
| `result?` | `PivotResult` | 미기재 | 고를 열을 읽을 결과 |
| `header?` | `{ leafKey: string \| null; valueKey: string }` | 미기재 | 이 열과 값의 집계 조건만 고친다 |
| `valueLabels?` | `Record<string, string>` | 미기재 | 값 키 → 화면에 보일 이름. |
| `having?` | `boolean` | `true` | 집계 조건을 표시할지. |

관련: [`PivotSpec`](api-kokotable.md#pivotspec) · [`PivotResult`](api-kokotable.md#pivotresult)

### `PivotDocument`

타입 · `packages/table/pivot/PivotOutput.tsx`

적용한 명세의 전체 결과를 표 순서로 받은 뒤 파일 또는 미리보기를 만든다.

```ts
interface PivotDocument
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `rows` | `ReturnType<typeof pivotMatrix>` | 해당 없음 (필수) | 머리와 표시 행을 표의 순서대로 담은 이차원 배열. |
| `csv` | `string` | 해당 없음 (필수) | 같은 내용의 CSV 글. |
| `signal` | `AbortSignal` | 해당 없음 (필수) | 내보내기를 취소하면 끊긴다. |

### `PivotField`

타입 · `packages/renderers/core/src/grouping/usePivotConfig.ts` · 안내: [피벗 설정 패널 › 집계 기준을 바꾸지 않고 이름과 단위 바꾸기](guides/pivot-panel.md#집계-기준을-바꾸지-않고-이름과-단위-바꾸기)

피벗 설정에서 고를 거리 하나 — 원본 필드(`id` = `PivotColumnSpec.source`)와 이름, 값 종류.

```ts
interface PivotField
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `id` | `string` | 해당 없음 (필수) | 원본 필드 경로 — 축 · 값 명세의 `source` |
| `label` | `string` | 해당 없음 (필수) | 화면에 보일 이름 |
| `type` | `PivotFieldType` | 해당 없음 (필수) | 값의 종류 — 고를 수 있는 집계와 변환을 정한다. |
| `display?` | `PivotDisplay` | 미기재 | 축의 표시 후보와 원본 식별자에 대응하는 속성. |
| `numberFormats?` | `readonly { label: string; format: NonNullable<PivotValueSpec["format"]> }[]` | 미기재 | 값의 숫자 서식 후보. 실제 선택은 값마다 format에 저장한다. |
| `axis?` | `boolean` | `true` | 행 · 열 축에 둘 수 있는가. |
| `value?` | `boolean` | `true` | 값(집계)으로 쓸 수 있는가. |
| `aggs?` | `ReadonlyArray<Lowercase<PivotAggFunc>>` | 미기재 | 이 필드에 허용할 집계 — 없으면 값 종류의 기본(날짜는 최솟값 · 최댓값 제외) |
| `transforms?` | `readonly ColumnTransform[]` | 미기재 | 이 필드에 허용할 축 변환(`"none"` 포함) — 없으면 날짜는 날짜 단위 모두, 그 외는 `"none"`(원래 값)뿐. 숫자 단위는 적은 것만 고를 수 있다 |

관련: [`PivotFieldType`](api-renderers-core.md#pivotfieldtype) · [`PivotDisplay`](api-kokotable.md#pivotdisplay) · [`PivotValueSpec`](api-kokotable.md#pivotvaluespec) · [`PivotAggFunc`](api-kokotable.md#pivotaggfunc) · [`ColumnTransform`](api-engine.md#columntransform)

### `PivotHeaderContext`

타입 · `packages/table/pivot/PivotTable.tsx` · 안내: [피벗 › 피벗 표 꾸미기 — PivotTable](guides/pivot.md#피벗-표-꾸미기--pivottable)

생성된 결과의 값 머리. 합계에서는 열 키와 열 경로가 없다.

```ts
interface PivotHeaderContext
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `result` | `PivotResult` | 해당 없음 (필수) | 지금 피벗 결과. |
| `valueKey` | `string` | 해당 없음 (필수) | 이 헤더의 값 키. |
| `leafKey` | `string \| null` | 해당 없음 (필수) | 열의 키. 합계 열이면 `null`. |
| `column?` | `PivotColumnRef` | 미기재 | 열의 원래 값. 합계 열에는 없다. |
| `label` | `string` | 해당 없음 (필수) | 헤더에 보이는 이름. |

관련: [`PivotResult`](api-kokotable.md#pivotresult) · [`PivotColumnRef`](api-kokotable.md#pivotcolumnref)

### `PivotOutputOptions`

타입 · `packages/table/pivot/PivotOutput.tsx`

전체 출력 동작. 앱에서 파일 작성기나 미리보기로 대체할 수 있다.

```ts
interface PivotOutputOptions
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `can?` | `(action: PivotAction) => boolean` | 미기재 | 그 출력을 허락할지. 없으면 모두 허락한다. |
| `csv?` | `(document: PivotDocument) => void \| Promise<void>` | 미기재 | CSV 저장을 대신한다. 없으면 파일을 내려받는다. |
| `xlsx?` | `(document: PivotDocument) => void \| Promise<void>` | 미기재 | 엑셀 파일을 만든다. 주어야 메뉴에 나온다. |
| `print?` | `(document: PivotDocument) => void \| Promise<void>` | 미기재 | 인쇄를 대신한다. 없으면 브라우저의 인쇄 창을 연다. |

관련: [`PivotAction`](api-kokotable.md#pivotaction) · [`PivotDocument`](api-table-props.md#pivotdocument)

### `PivotResultConditionsProps`

타입 · `packages/table/pivot/PivotResultConditions.tsx`

결과 조건 편집에 사용하는 명세, 결과 열, 필드와 변경 콜백.

```ts
interface PivotResultConditionsProps
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `spec` | `PivotSpec` | 해당 없음 (필수) | 설명 미기재 |
| `onSpecChange` | `(next: PivotSpec) => void` | 해당 없음 (필수) | 설명 미기재 |
| `result?` | `PivotResult` | 미기재 | 설명 미기재 |
| `fields?` | `readonly PivotField[]` | 미기재 | 설명 미기재 |
| `valueLabels?` | `Record<string, string>` | 미기재 | 설명 미기재 |
| `className?` | `string` | 미기재 | 설명 미기재 |

관련: [`PivotSpec`](api-kokotable.md#pivotspec) · [`PivotResult`](api-kokotable.md#pivotresult) · [`PivotField`](api-table-props.md#pivotfield)

### `PivotSeriesColor`

타입 · `packages/renderers/core/src/grouping/pivotChart.ts`

계열 색 — 없으면 `--koko-chart-1`…`8`(기본은 색각 이상에도 이웃끼리 구분되는 여덟 색), 그 뒤는 회색

```ts
type PivotSeriesColor = (series: { key: string; label: string; other?: boolean }, index: number) => string;
```

### `PivotServerFn`

`kokotable`에서 내보내는 것과 같은 선언입니다. 설명은 [`PivotServerFn`](api-kokotable.md#pivotserverfn) 절에 있습니다.

### `PivotSpec`

`kokotable`에서 내보내는 것과 같은 선언입니다. 설명은 [`PivotSpec`](api-kokotable.md#pivotspec) 절에 있습니다.

### `PivotTableBodyProps`

타입 · `packages/table/pivot/PivotTable.tsx`

일반 표 본문과 이름 · 뜻이 같은 설정. 주지 않으면 `KokoProvider defaults` 를 따른다.

```ts
type PivotTableBodyProps = Pick<TableContentProps<PivotRowNode>,
  | "density" | "dense" | "fillHeight" | "stickyHeader" | "cellOverflow" | "resizeHandleVisibility" | "columnResizeSpill" | "dimWhileLoading"
  | "enableColumnMenu" | "columnMenuItems" | "renderHeader" | "headerCellProps" | "getRowProps" | "rowMenuItems" | "emptyMessage" | "renderEmpty">;
```

관련: [`TableContentProps`](api-table-props.md#tablecontentprops) · [`PivotRowNode`](api-kokotable.md#pivotrownode)

### `PivotTableProps`

타입 · `packages/table/pivot/PivotTable.tsx`

교차 집계 결과, 합계 표시와 그룹 접힘 상태.

```ts
interface PivotTableProps extends PivotTableBodyProps, KokoPivotDefaults
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `pivot?` | `PivotState` | 미기재 | `usePivot` 의 결과 그대로 — `<PivotTable pivot={pivot} />`. 표(`<KokoTable table={table} />`)와 같은 꼴이다. 세는 중 · 오류와 '다시 시도', 단계가 둘 이상인 축의 깊이 고르기와 한 갈래만 자세히 보기("지역 [서울] › 구"), 칸 조건(`onCellClick` 의 `filter`)을 피벗이 맡는다. |
| `result?` | `PivotResult` | 미기재 | 이미 센 교차표 — 배열을 `runClientPivot` 으로 센 것처럼 `usePivot` 없이 그릴 때. `pivot` 을 주면 쓰지 않는다 |
| `valueKey?` | `string` | 미기재 | 칸에 보일 값 열 — 없으면 결과의 첫 값 |
| `showAllValues?` | `boolean` | 미기재 | 각 열 아래에 모든 값을 나란히 표시한다. |
| `sortable?` | `boolean` | 미기재 | 열 머리를 눌러 행을 세운다. 없으면 `defaults.features.sort`. |
| `spec?` | `PivotSpec` | 미기재 | 결과를 계산한 명세와, 머리에서 바꾼 정렬 · 열 순서 · 조건을 받는 함수. `pivot` 을 주면 그 안의 명세를 쓰므로 주지 않아도 된다. 둘 다 주면 이것이 이긴다. |
| `onSpecChange?` | `(next: PivotSpec) => void` | 미기재 | 헤더에서 정렬 · 열 순서 · 조건을 바꿨을 때 새 명세를 받는다. |
| `columnDrag?` | `boolean` | 미기재 | 머리를 끌어 같은 부모 아래의 열을 옮긴다. 없으면 `defaults.features.columnDrag`. |
| `resizable?` | `boolean` | 미기재 | 머리 가장자리를 끌어 폭을 바꾼다. 없으면 `defaults.features.columnResize`. |
| `renderHeaderActions?` | `(context: PivotHeaderContext) => ReactNode` | 미기재 | 값 머리의 메뉴 단추 앞에 앱의 단추를 둔다. |
| `renderLabel?` | `(item: { kind: "row" \| "column" \| "tick" \| "legend" \| "tooltip"; key: string; label: string; node?: PivotAxisNode; }) => ReactNode` | 미기재 | 표 머리와 차트의 라벨. 표에서는 원래 축 노드도 넘긴다. |
| `valueLabels?` | `Record<string, string>` | 미기재 | 값 키 → 화면에 보일 이름. |
| `formatValue?` | `(value: unknown, ctx: PivotFormatContext) => string` | 미기재 | 셀의 값 글을 직접 만든다. |
| `showTotal?` | `boolean` | 미기재 | 행 합계 열과 열 합계 줄을 함께 켜고 끈다. `showRowTotal` · `showColumnTotal` 이 우선한다. |
| `rowLabels?` | `readonly string[]` | 미기재 | 칸 나눔 머리 이름. 없으면 피벗의 단계 이름을 쓴다. |
| `maxHeight?` | `number \| string` | 미기재 | 표 상자의 최대 높이. 넘치면 안에서 스크롤한다. |
| `collapsed?` | `ReadonlySet<string>` | 미기재 | 접은 행의 키 — 주면 앱이 정한다. |
| `onCollapsedChange?` | `(next: ReadonlySet<string>) => void` | 미기재 | 행을 접거나 폈을 때. |
| `corner?` | `ReactNode` | 미기재 | 왼쪽 위 모서리 칸 |
| `totalLabel?` | `string` | 미기재 | 합계 줄과 합계 열의 이름. |
| `className?` | `string` | 미기재 | 표 상자에 더할 class. |
| `components?` | `Partial<Pick<RendererComponents, "Table" \| "Row" \| "Cell" \| "HeaderCell" \| "Button">>` | 미기재 | 이 피벗에서만 바꿀 표, 행, 칸, 열 머리, 접기 단추. |
| `pivotStyles?` | `RendererPivotStyles` | 미기재 | 이 피벗에서만 바꿀 자리별 모양. |
| `slotProps?` | `KokoPivotSlotProps` | 미기재 | 피벗의 자리마다 더할 속성. |
| `onCellClick?` | `(cell: PivotCellClick) => void` | 미기재 | 칸을 누를 때 — 행(합계 줄이면 `null`) · 열 leaf 키(합계 열이면 `null`) · 값, 그리고 `pivot` 을 줬으면 그 칸의 원본 행 조건 `filter`(`filterStages`, 표의 지금 조건 뒤에 건다). 주면 칸이 단추가 된다. |
| `copySelection?` | `ReadonlySet<string>` | 미기재 | 복사할 칸의 키 집합. [행 키, 열 키, 값 키]를 JSON 문자열로 쓰며 합계의 축 키는 null이다. |
| `density?` | `Density \| undefined` | 미기재 | 정의의 밀도. |
| `stickyHeader?` | `boolean \| undefined` | `true` | 표 안에서 스크롤해도 헤더를 위에 붙여 둘지. |
| `dimWhileLoading?` | `boolean \| "request" \| undefined` | `false` | 다시 조회하는 동안 표를 흐릴지. `"request"` 면 조건이 바뀐 조회에서만 흐린다. |
| `columnResizeSpill?` | `ColumnResizeSpill \| undefined` | 미기재 | 열 폭 넘침. |
| `cellOverflow?` | `"hidden" \| "visible" \| undefined` | `"visible"` | 셀보다 긴 내용을 그대로 둘지(`"visible"`) 자를지(`"hidden"`). |
| `resizeHandleVisibility?` | `"always" \| "hover" \| undefined` | `"hover"` | 열 너비 손잡이를 헤더에 마우스를 올렸을 때만 보일지, 늘 보일지. |
| `dense?` | `boolean \| undefined` | `true` | `density` 를 정하지 않았을 때 셀 여백을 줄일지. |
| `fillHeight?` | `boolean \| undefined` | 미기재 | 바깥 자리의 높이를 채우고 그 안에서 스크롤한다 |
| `enableColumnMenu?` | `boolean \| undefined` | 미기재 | 열 머리 메뉴. |
| `columnMenuItems?` | `ColumnMenuItemsFn<PivotRowNode> \| undefined` | 미기재 | 헤더 메뉴의 항목을 더하거나 뺀다. |
| `renderHeader?` | `((ctx: RenderHeaderContext<PivotRowNode>) => ReactNode) \| undefined` | 미기재 | 헤더 이름 자리를 직접 그린다. |
| `headerCellProps?` | `((header: Header<PivotRowNode, unknown>, table: Table<PivotRowNode>) => ThHTMLAttributes<HTMLTableCellElement> \| undefined) \| undefined` | 미기재 | 헤더 칸(`<th>`)마다 더할 속성 — 헤더와 표를 받아 돌려준다 |
| `getRowProps?` | `((row: Row<PivotRowNode>, table: Table<PivotRowNode>) => RowProps \| undefined) \| undefined` | 미기재 | 행(`<tr>`)마다 더할 속성. |
| `rowMenuItems?` | `RowMenuItemsFn<PivotRowNode> \| undefined` | 미기재 | 행의 우클릭 메뉴 항목을 더하거나 뺀다. |
| `emptyMessage?` | `ReactNode` | 미기재 | 조건에 맞는 행이 없을 때의 문구. 없으면 `labels.ui.empty`. |
| `renderEmpty?` | `(() => ReactNode) \| undefined` | 미기재 | 행이 없을 때의 자리를 직접 그린다. `emptyMessage` 보다 먼저 쓴다. |
| `layout?` | `"compact" \| "tabular" \| undefined` | `"compact"` | 행 단계를 한 열에 들여 쓸지(`"compact"`), 단계마다 열로 나눌지(`"tabular"`). |
| `subtotalPosition?` | `"top" \| "bottom" \| "off" \| undefined` | `"top"` | 소계를 그룹의 위 · 아래에 둘지, 숨길지. |
| `showRowTotal?` | `boolean \| undefined` | `true` | 오른쪽 행 합계 열. |
| `showColumnTotal?` | `boolean \| undefined` | `true` | 아래 열 합계 줄. |
| `stickyTotals?` | `boolean \| undefined` | `false` | 합계 열과 합계 줄을 스크롤해도 보이게 붙인다. |
| `defaultCollapsed?` | `number \| "none" \| "all" \| undefined` | `"none"` | 시작할 때 접을 행. |
| `cellAlign?` | `CellAlign \| undefined` | `"right"` | 값 칸과 값 열 헤더의 정렬. |
| `heatmap?` | `boolean \| undefined` | `false` | 값이 클수록 칸을 진하게 칠한다. |
| `totalBars?` | `boolean \| undefined` | `false` | 합계 칸에 길이 막대를 그린다. |
| `criteria?` | `boolean \| undefined` | `true` | 열 메뉴에 집계 조건 항목을 둔다. |
| `rowBatchSize?` | `number \| undefined` | `200` | 처음 그리고 「더 보기」로 이어 그릴 행 수. 계산과 합계, 내보내기는 늘 전체다. `VirtualPivotTable` 은 보이는 줄만 그려 쓰지 않는다. |

관련: [`PivotTableBodyProps`](api-table-props.md#pivottablebodyprops) · [`KokoPivotDefaults`](api-renderers-core.md#kokopivotdefaults) · [`PivotState`](api-kokotable.md#pivotstate) · [`PivotResult`](api-kokotable.md#pivotresult) · [`PivotSpec`](api-kokotable.md#pivotspec) · [`PivotHeaderContext`](api-table-props.md#pivotheadercontext) · [`PivotAxisNode`](api-kokotable.md#pivotaxisnode) · [`PivotFormatContext`](api-renderers-core.md#pivotformatcontext) · [`RendererComponents`](api-renderers-core.md#renderercomponents) · [`RendererPivotStyles`](api-renderers-core.md#rendererpivotstyles) · [`PivotCellClick`](api-table-props.md#pivotcellclick) · [`Density`](api-renderers-core.md#density)

### `PivotViewMode`

타입 · `packages/table/pivot/PivotView.tsx`

피벗 결과를 무엇으로 볼지 — 표 · 차트

```ts
type PivotViewMode = "table" | "chart";
```

### `PivotViewProps`

타입 · `packages/table/pivot/PivotView.tsx`

`PivotView` 의 props

```ts
interface PivotViewProps<T extends RowData = unknown>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `pivot` | `PivotState` | 해당 없음 (필수) | `usePivot` 의 결과 |
| `spec?` | `PivotSpec` | 미기재 | 피벗 명세 — 값 이름("금액 합계")과 모서리 칸을 만든다. 없으면 값 키를 그대로 쓴다 |
| `table?` | `KokoTableInstance<T>` | 미기재 | 값 · 축 이름을 읽을 표(열 머리) — `fields` 를 주면 그것이 이긴다 |
| `detailTable?` | `KokoTableOptions<T>` | 미기재 | 원본 표 옵션. 누른 칸의 조건을 현재 표 검색 뒤에 추가한다. |
| `fields?` | `readonly PivotField[]` | 미기재 | 값과 축의 이름을 찾을 필드 목록. |
| `resultConditions?` | `boolean` | 미기재 | 표 위에서 이름·집계값·순위 조건을 한곳에서 고친다. |
| `view?` | `PivotViewMode` | 미기재 | 보기 — 주면 제어 |
| `defaultView?` | `PivotViewMode` | `"table"` | 처음 보기. |
| `onViewChange?` | `(view: PivotViewMode) => void` | 미기재 | 표와 차트를 바꿨을 때. |
| `chartMark?` | `PivotChartMark \| "auto"` | 미기재 | 차트 종류 — "auto" 면 값 · 축에 맞게 추천 |
| `defaultChartMark?` | `PivotChartMark \| "auto"` | `"auto"` | 처음 차트 종류. |
| `onChartMarkChange?` | `(mark: PivotChartMark \| "auto") => void` | 미기재 | 차트 종류를 바꿨을 때. |
| `chartX?` | `"rows" \| "columns"` | 미기재 | 차트의 가로축 — 행 그룹("rows")과 열 그룹("columns") 중 하나 |
| `defaultChartX?` | `"rows" \| "columns"` | `"rows"` | 처음 가로축. |
| `onChartXChange?` | `(x: "rows" \| "columns") => void` | 미기재 | 가로축을 바꿨을 때. |
| `valueKey?` | `string` | 미기재 | 그릴 값 키 — 주면 제어. 없으면 첫 값 |
| `onValueKeyChange?` | `(valueKey: string) => void` | 미기재 | 그릴 값을 바꿨을 때. |
| `showAsPicker?` | `boolean` | 미기재 | 결과에서 선택한 값의 보기 방식을 바꾼다 |
| `layoutPicker?` | `boolean` | 미기재 | 소계 위치, 축별 총계, 단계별 칸 나눔을 결과 위에서 바꾼다. |
| `exportable?` | `boolean` | 미기재 | 결과 표의 CSV와 칸 선택 복사 단추를 보인다. |
| `output?` | `PivotOutputOptions` | 미기재 | 전체 그룹 파일과 인쇄. 쪽을 받는 경우 조회 함수를 반드시 연결한다. |
| `fullscreen?` | `boolean` | 미기재 | 결과 전체 화면 전환 |
| `title?` | `ReactNode` | 미기재 | 별도 머리 제목 — 생략하면 영역 이름으로만 "집계 결과"를 쓴다 |
| `actions?` | `ReactNode` | 미기재 | 머리 오른쪽(전환 앞)에 둘 것 — 내보내기 단추 등 |
| `renderLabel?` | `PivotTableProps["renderLabel"]` | 미기재 | 표 머리와 차트 눈금 · 범례 · 툴팁에 같은 라벨을 그린다 |
| `formatValue?` | `(value: number) => string` | 미기재 | 표 · 차트 칸의 값 글 |
| `tableProps?` | `Omit<PivotTableProps, "pivot" \| "result" \| "valueKey">` | 미기재 | 표에 넘길 props(`pivot` · `valueKey` 빼고) |
| `paginationProps?` | `Omit<PaginationProps<RowData>, "table" \| "source" \| "unit">` | 미기재 | 그룹 페이지 넘김에 넘길 props — 일반 표의 `Pagination` 과 같다. 크기 후보 · 문구 · 이동 입력의 기본은 `KokoProvider defaults` |
| `chartProps?` | `Omit<PivotChartProps, "pivot" \| "plan" \| "valueKey" \| "mark" \| "x" \| "onSwap" \| "onResolvedMark">` | 미기재 | 차트에 넘길 props(`pivot` · `valueKey` 빼고) |
| `className?` | `string` | 미기재 | 가장 바깥 요소에 더할 class. |

관련: [`PivotState`](api-kokotable.md#pivotstate) · [`PivotSpec`](api-kokotable.md#pivotspec) · [`KokoTableInstance`](api-kokotable.md#kokotableinstance) · [`KokoTableOptions`](api-kokotable.md#kokotableoptions) · [`PivotField`](api-table-props.md#pivotfield) · [`PivotViewMode`](api-table-props.md#pivotviewmode) · [`PivotChartMark`](api-kokotable.md#pivotchartmark) · [`PivotOutputOptions`](api-table-props.md#pivotoutputoptions) · [`PivotTableProps`](api-table-props.md#pivottableprops) · [`PaginationProps`](api-table-props.md#paginationprops) · [`PivotChartProps`](api-table-props.md#pivotchartprops)

### `PresetBarProps`

타입 · `packages/table/addons/PresetBar.tsx`

`PresetBar` 의 props — `usePresets` 결과와 저장 · 관리 허용, 범위, 문구.

```ts
interface PresetBarProps
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `presets` | `Presets` | 해당 없음 (필수) | `usePresets` 의 결과. |
| `allowSave?` | `boolean` | `true` | 지금 조건을 저장하는 단추를 둘지. |
| `allowManage?` | `boolean` | `true` | 칩마다 덮어쓰기 · 이름 바꾸기 · 기본 · 지우기 메뉴를 둘지. |
| `scopes?` | `PresetScope[]` | `["user", "shared"]` | 저장할 때 고를 수 있는 범위. |
| `canModify?` | `(preset: TablePreset) => boolean` | 미기재 | 그 프리셋을 고치거나 지울 수 있는지. 없으면 모두 고칠 수 있다. |
| `saveVariant?` | `"icon" \| "button"` | `"icon"` | 저장 단추 모양 |
| `showDefaultMark?` | `boolean` | `true` | 기본 프리셋 칩의 ★ 표시. 앱이 시작 조건을 따로 정해 ★ 가 뜻이 없을 때 끈다 |
| `messages?` | `Partial<PresetBarMessages>` | 미기재 | 막대의 문구를 일부만 바꾼다. |
| `actions?` | `ReactNode` | 미기재 | 막대 끝에 놓을 단추. |
| `className?` | `string` | 미기재 | 막대에 더할 class. |

관련: [`Presets`](api-engine.md#presets) · [`PresetScope`](api-engine.md#presetscope) · [`TablePreset`](api-kokotable.md#tablepreset) · [`PresetBarMessages`](api-renderers-core.md#presetbarmessages)

### `RendererStyles`

타입 · `packages/renderers/core/src/renderer.tsx` · 안내: [Mantine 화면 › 선택한 행 강조하기](guides/mantine.md#선택한-행-강조하기)

표 자리별 모양. 상태에 따라 바뀌는 자리는 함수를 준다.

```ts
type RendererStyles<T = unknown> = Partial<Record<RendererSlot, RendererStyleRule<T>>>;
```

### `RowMenuItemDef`

타입 · `packages/renderers/core/src/menus/rowMenu.ts` · 안내: [메뉴 · 행 작업 › 앱 전체의 메뉴 — Provider menus](guides/menus.md#앱-전체의-메뉴--provider-menus)

행 메뉴 항목 정의 하나 — `RowMenuCtx` 를 받는 `MenuItemDef` 다. Provider `menus.row` 패치의 `add`·`replace` 에 넣는다.

```ts
type RowMenuItemDef<T extends RowData = any> = MenuItemDef<RowMenuCtx<T>>;
```

관련: [`MenuItemDef`](api-renderers-core.md#menuitemdef) · [`RowMenuCtx`](api-renderers-core.md#rowmenuctx)

### `SearchBarProps`

타입 · `packages/table/toolbar/SearchField.tsx`

검색 실행과 초기화 동작 및 추가 부품.

```ts
interface SearchBarProps<T extends RowData = RowData> extends UseSearchBarOptions<T>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `start?` | `ReactNode` | 미기재 | 왼쪽 자리 — 전역 검색 칸을 검색 · 초기화 단추와 한 줄에 둔다 |
| `slotProps?` | `Pick<KokoTableSlotProps, "searchBar">` | 미기재 | 검색 줄의 자리에 더할 속성. |
| `className?` | `string` | 미기재 | 검색 줄에 더할 class. |
| `search?` | `Pick<TableSearch<T>, "apply" \| "isDirty" \| "reset" \| "searchMode"> \| undefined` | 미기재 | 검색 상태 — 주면 `apply` · `reset` · `isDirty` · `searchMode` 를 여기서 읽는다. |
| `onSearch?` | `(() => void) \| undefined` | 미기재 | 지금 초안으로 검색한다. |
| `onReset?` | `(() => void) \| undefined` | 미기재 | 검색 조건을 비운다. |
| `isDirty?` | `boolean \| undefined` | 미기재 | 아직 검색하지 않은 변경이 있나 — 있으면 검색 단추를 강조한다. |
| `disabled?` | `boolean \| undefined` | 미기재 | 단추를 끈다. |
| `autoApply?` | `boolean \| undefined` | 미기재 | 입력하면 바로 조회하는 방식인가(`searchMode === "auto"`) — 검색 단추 대신 '자동 조회' 안내를 둔다. |
| `searchButton?` | `boolean \| undefined` | 미기재 | auto 방식이어도 검색 단추를 둔다 — 즉시 반영을 끈 칸(`filter.apply: "button"`)이 있을 때. |

관련: [`UseSearchBarOptions`](api-renderers-core.md#usesearchbaroptions) · [`KokoTableSlotProps`](api-table-props.md#kokotableslotprops) · [`TableSearch`](api-engine.md#tablesearch)

### `SearchFieldProps`

타입 · `packages/table/toolbar/SearchField.tsx`

전체 검색어 입력의 검색 상태, 문구와 추가 동작.

```ts
interface SearchFieldProps<T extends RowData> extends UseGlobalSearchOptions<T>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `actions?` | `ReactNode` | 미기재 | 검색칸 오른쪽에 놓을 단추. |
| `fullWidth?` | `boolean` | `false` | 가로를 가득 채울지. |
| `slotProps?` | `Pick<KokoTableSlotProps, "globalSearch">` | 미기재 | 검색칸의 자리에 더할 속성. |
| `className?` | `string` | 미기재 | 검색칸에 더할 class. |
| `table?` | `KokoTableInstance<T> \| undefined` | 미기재 | `useKokoTable` 이 준 표 — 그 표의 위쪽 검색창 값을 읽고 쓴다. |
| `applyOnEnter?` | `boolean \| undefined` | 미기재 | Enter 로 바로 조회한다. 끄면 Enter · blur 는 draft 만 바꾸고 검색 단추가 적용한다. 기본 true. |
| `applyOnChange?` | `boolean \| undefined` | 미기재 | 타이핑만으로 조회한다 — 마지막 입력 뒤 `debounceMs` 가 지나면 적용. 기본은 검색 상태가 `auto` 모드인지. |
| `debounceMs?` | `number \| undefined` | 미기재 | `applyOnChange` 의 지연(ms) — 없으면 Provider `defaults.debounceMs`. |
| `label?` | `string \| undefined` | 미기재 | 입력 이름표 — 없으면 `labels.ui.globalFilterLabel`. |
| `placeholder?` | `string \| undefined` | 미기재 | 자리표시 — 없으면 `labels.ui.globalFilterPlaceholder`. |

관련: [`UseGlobalSearchOptions`](api-renderers-core.md#useglobalsearchoptions) · [`KokoTableSlotProps`](api-table-props.md#kokotableslotprops) · [`KokoTableInstance`](api-kokotable.md#kokotableinstance)

### `SelectionBarProps`

타입 · `packages/table/content/SelectionBar.tsx`

`SelectionBar` 의 props — 선택 소스(표)와 선택한 행으로 그릴 작업 단추.

```ts
interface SelectionBarProps<T extends RowData> extends UseSelectionBarOptions<T>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `renderActions?` | `(selectedRows: T[]) => ReactNode` | 미기재 | 선택한 행을 받아 작업 단추를 그린다 |
| `children?` | `ReactNode` | 미기재 | 작업 단추 뒤에 더 놓을 것. |
| `actionsAlign?` | `"start" \| "end"` | `"start"` | 작업 단추 자리 |
| `keepMounted?` | `boolean` | 미기재 | 선택이 없을 때도 작업 부품의 상태를 유지한다. |
| `className?` | `string` | 미기재 | 막대에 더할 class. |
| `source` | `AnySelectionSource<T>` | 해당 없음 (필수) | 테이블 인스턴스 또는 `SelectionSource`. |
| `showDeselect?` | `boolean \| undefined` | 미기재 | 오른쪽 끝 "해제" 단추를 그릴지 (기본 `true`) — 끄면 부분 선택의 체크 상자가 해제로 바뀐다. |
| `partialAction?` | `"selectAll" \| "deselectAll" \| undefined` | 미기재 | 부분 선택에서 체크 상자를 눌렀을 때 — 기본은 `showDeselect` 면 `"selectAll"`, 아니면 `"deselectAll"`. |

관련: [`UseSelectionBarOptions`](api-renderers-core.md#useselectionbaroptions) · [`AnySelectionSource`](api-engine.md#anyselectionsource)

### `ShareMenuProps`

타입 · `packages/table/addons/ShareMenu.tsx`

`ShareMenu` 의 props — URL 동기화(`table.urlSync`)와 더할 작업, 단추 모양.

```ts
interface ShareMenuProps extends UseShareDropdownOptions
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `variant?` | `"icon" \| "button"` | `"icon"` | 아이콘만 둘지 글자도 붙일지. |
| `className?` | `string` | 미기재 | 단추에 더할 class. |
| `urlSync` | `Pick<UrlSync, "shareUrl" \| "copyShareUrl">` | 해당 없음 (필수) | `useUrlSync(search)` 결과 — `shareUrl` 과 `copyShareUrl` 만 쓴다. |
| `extraActions?` | `ShareAction[] \| undefined` | 미기재 | URL 복사 아래에 놓일 앱 액션. |
| `tooltip?` | `string \| undefined` | 미기재 | 단추 툴팁 — 없으면 "공유". |
| `copyLabel?` | `ReactNode` | 미기재 | URL 복사 항목 문구 — 없으면 "URL 복사". |
| `messages?` | `Partial<ShareDropdownMessages> \| undefined` | 미기재 | 복사 성공 · 실패 문구 재정의. |
| `onCopy?` | `((ok: boolean, shareUrl: string) => void) \| undefined` | 미기재 | 복사 뒤 — 성공 여부와 URL. |
| `showSnackbar?` | `boolean \| undefined` | `true` | 복사 성공 알림을 띄우나. |

관련: [`UseShareDropdownOptions`](api-renderers-core.md#usesharedropdownoptions) · [`UrlSync`](api-engine.md#urlsync)

### `SideFilterLayoutProps`

타입 · `packages/table/TableLayout.tsx` · 안내: [필터 구역 배치 › 옆 패널 폭](guides/filter-layout.md#옆-패널-폭)

본문 옆에 두는 필터의 폭과 접힘 상태.

```ts
interface SideFilterLayoutProps extends TableLayoutProps, CollapsibleFilterProps
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `filterWidth?` | `number` | `280` | 패널 폭(px) |
| `collapsedWidth?` | `number` | `44` | 접었을 때의 세로 탭 폭(px). |
| `collapseTransition?` | `boolean` | `false` | 접고 펼 때 폭을 부드럽게 바꿀지. 좁은 화면에서는 쓰지 않는다. |
| `filterPosition?` | `"left" \| "right"` | `"right"` | 패널 자리 |
| `resizable?` | `boolean` | 미기재 | 안쪽 변을 끌어 폭을 바꾼다 |
| `minWidth?` | `number` | `200` | 끌어 줄일 수 있는 가장 좁은 폭(px). |
| `maxWidth?` | `number` | `640` | 끌어 넓힐 수 있는 가장 넓은 폭(px). |
| `onFilterWidthChange?` | `(width: number) => void` | 미기재 | 폭이 바뀔 때마다 — 끄는 동안에도 부른다. |
| `filter?` | `ReactNode` | 미기재 | 설명 미기재 |
| `content` | `ReactNode` | 해당 없음 (필수) | 설명 미기재 |
| `pagination?` | `ReactNode` | 미기재 | 설명 미기재 |
| `title?` | `ReactNode` | 미기재 | 설명 미기재 |
| `toolbar?` | `ReactNode` | 미기재 | 설명 미기재 |
| `spacing?` | `number \| undefined` | 미기재 | 설명 미기재 |
| `toolbarGutter?` | `number \| undefined` | 미기재 | 설명 미기재 |
| `density?` | `Density \| undefined` | 미기재 | 설명 미기재 |
| `toolbarLeft?` | `ReactNode` | 미기재 | 설명 미기재 |
| `toolbarRight?` | `ReactNode` | 미기재 | 설명 미기재 |
| `header?` | `ReactNode` | 미기재 | 툴바 위 한 줄 — 프리셋 막대처럼 표 전체에 걸치는 것 |
| `toolbarPlacement?` | `"top" \| "aboveContent" \| undefined` | 미기재 | 툴바를 맨 위(`top`) 또는 필터 아래 표 바로 위(`aboveContent`)에 둔다 |
| `fillHeight?` | `boolean \| undefined` | 미기재 | 바깥이 준 높이를 채우고 표 안에서만 스크롤한다 — 부모가 높이를 정해야 한다 |
| `slotProps?` | `Pick<KokoTableSlotProps, "filter" \| "root" \| "toolbar"> \| undefined` | 미기재 | 설명 미기재 |
| `className?` | `string \| undefined` | 미기재 | 설명 미기재 |
| `collapsible?` | `boolean \| undefined` | 미기재 | 설명 미기재 |
| `collapsed?` | `boolean \| undefined` | 미기재 | 설명 미기재 |
| `defaultCollapsed?` | `boolean \| undefined` | 미기재 | 설명 미기재 |
| `onCollapsedChange?` | `((collapsed: boolean) => void) \| undefined` | 미기재 | 설명 미기재 |
| `activeCount?` | `number \| undefined` | 미기재 | 설명 미기재 |
| `filterTitle?` | `ReactNode` | 미기재 | 설명 미기재 |
| `collapsedSummary?` | `ReactNode` | 미기재 | 설명 미기재 |
| `storageKey?` | `string \| undefined` | 미기재 | 설명 미기재 |
| `keepFilterMounted?` | `boolean \| undefined` | 미기재 | 설명 미기재 |

관련: [`Density`](api-renderers-core.md#density) · [`KokoTableSlotProps`](api-table-props.md#kokotableslotprops)

### `SortControlProps`

타입 · `packages/table/content/SortControl.tsx`

정렬 원천과 후보 열, 빈 정렬 상태의 문구.

```ts
type SortControlProps<T extends RowData> = UseSortControlOptions<T>;
```

관련: [`UseSortControlOptions`](api-renderers-core.md#usesortcontroloptions)

### `TableContentProps`

타입 · `packages/table/content/TableContent.tsx`

표 본문의 props — `useTableScreen().content` 를 그대로 펼쳐 넣고, 그 위에 그리기 설정을 얹는다.
주지 않은 값은 Provider `defaults` 를 본다.

```ts
interface TableContentProps<T extends RowData> extends Partial<Omit<TableScreenContentWiring<T>, "renderDetailPanel">>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `table` | `Table<T>` | 해당 없음 (필수) | 그릴 표 — `useKokoTable` 이 준 표 객체를 넘기면 본문 연결(행 상태 · 정렬 · 편집)을 그 표에서 만든다. TanStack 표도 받는다 |
| `emptyMessage?` | `ReactNode` | 미기재 | 조건에 맞는 행이 없을 때의 문구. 없으면 `labels.ui.empty`. |
| `renderEmpty?` | `() => ReactNode` | 미기재 | 행이 없을 때의 자리를 직접 그린다. `emptyMessage` 보다 먼저 쓴다. |
| `skeletonRows?` | `number` | 미기재 | 첫 조회를 기다리는 동안 그릴 빈 줄 수. |
| `renderError?` | `(error: Error \| undefined, retry: () => void) => ReactNode` | 미기재 | 조회 실패 자리를 직접 그린다. 두 번째 값을 부르면 다시 조회한다. |
| `dense?` | `boolean` | `true` | `density` 를 정하지 않았을 때 셀 여백을 줄일지. |
| `maxHeight?` | `number \| string` | 미기재 | 표 상자의 최대 높이. 넘치면 안에서 스크롤한다. |
| `fillHeight?` | `boolean` | 미기재 | 바깥 자리의 높이를 채우고 그 안에서 스크롤한다 |
| `stickyHeader?` | `boolean` | `true` | 표 안에서 스크롤해도 헤더를 위에 붙여 둘지. |
| `colgroup?` | `boolean` | `false` | 열 너비를 `<colgroup>` 으로 정할지. 행이 아주 많을 때 폭 조절이 가벼워진다. |
| `cellOverflow?` | `"visible" \| "hidden"` | `"visible"` | 셀보다 긴 내용을 그대로 둘지(`"visible"`) 자를지(`"hidden"`). |
| `resizeHandleVisibility?` | `"hover" \| "always"` | `"hover"` | 열 너비 손잡이를 헤더에 마우스를 올렸을 때만 보일지, 늘 보일지. |
| `groupBoundary?` | `boolean \| string` | `false` | 공통 헤더로 묶은 열 사이에 세로선을 그을지. CSS 색을 주면 그 색으로 긋는다. |
| `dimWhileLoading?` | `boolean \| "request"` | `false` | 다시 조회하는 동안 표를 흐릴지. `"request"` 면 조건이 바뀐 조회에서만 흐린다. |
| `getRowProps?` | `(row: Row<T>, table: Table<T>) => RowProps \| undefined` | 미기재 | 행(`<tr>`)마다 더할 속성. |
| `renderDetailPanel?` | `UseRowOptions<T>["renderDetailPanel"]` | 미기재 | 펼친 행 아래에 그릴 내용. 표 옵션 `detail` 을 주면 그것이 들어온다. |
| `getDetailPanelProps?` | `(row: Row<T>, table: Table<T>) => DetailPanelProps \| undefined` | 미기재 | 상세 패널의 행과 셀에 더할 속성. |
| `detailPanelBackground?` | `string` | `"background.default"` | 상세 패널의 배경 — 키트의 바탕색(`"background.default"` · `"background.paper"`) 또는 CSS 색. |
| `renderEditDialog?` | `(row: Row<T>, close: () => void) => ReactNode` | 미기재 | `mode: "modal"` 의 편집 창을 직접 그린다. `close` 를 부르면 닫힌다. |
| `EditCellComponent?` | `ComponentType<CellEditorProps<T>>` | 미기재 | 칸 편집기를 바꿔 끼운다 |
| `fieldErrors?` | `FieldErrors` | 미기재 | 셀마다 보일 오류. 표 옵션 `cellErrors` 를 주면 그것이 들어온다. |
| `onNavigate?` | `CellContentOptions<T>["onNavigate"]` | 미기재 | 링크 셀을 눌렀을 때 — 앱의 라우터로 보낼 때 쓴다. |
| `columnMenuItems?` | `ColumnMenuItemsFn<T>` | 미기재 | 헤더 메뉴의 항목을 더하거나 뺀다. |
| `onOpenFilter?` | `(column: Column<T, unknown>, table: Table<T>) => void` | 미기재 | 헤더 메뉴의 '필터 열기' 를 눌렀을 때. |
| `renderHeader?` | `(ctx: RenderHeaderContext<T>) => ReactNode` | 미기재 | 헤더 이름 자리를 직접 그린다. |
| `rowMenuItems?` | `RowMenuItemsFn<T>` | 미기재 | 행의 우클릭 메뉴 항목을 더하거나 뺀다. |
| `grouping?` | `string[]` | 미기재 | 묶은 열 ID. 없으면 표의 상태를 따른다. |
| `groupRowLayout?` | `GroupRowLayout` | `"columns"` | 그룹 행의 배치 — 열마다 셀을 나누거나(`"columns"`) 한 셀에 모은다(`"inline"`). |
| `groupRowHeight?` | `number` | 미기재 | 그룹 행의 높이(px). 없으면 내용에 맞춘다. |
| `groupCount?` | `GroupCountDisplay` | `"always"` | 그룹 이름 옆의 건수 — 늘(`"always"`), 여럿일 때만(`"multiple"`), 없음(`"never"`). |
| `groupedLeafCells?` | `"show" \| "hide"` | `"show"` | 묶은 열의 값을 안쪽 행에도 보일지. |
| `renderGroupValue?` | `(ctx: { node: GroupTreeNode<T>; column: Column<T, unknown> \| undefined; label: ReactNode; depth: number }) => ReactNode` | 미기재 | 그룹 이름 자리를 직접 그린다. |
| `aggregateSelection?` | `Record<string, AggFnKey>` | 미기재 | 열마다 보일 집계 함수를 앱이 정한다. 없으면 표가 기억한다. |
| `onAggregateSelectionChange?` | `(columnId: string, fn: AggFnKey) => void` | 미기재 | 사용자가 그룹 행에서 집계 함수를 바꿨을 때. |
| `headerCellProps?` | `(header: Header<T, unknown>, table: Table<T>) => import("react").ThHTMLAttributes<HTMLTableCellElement> \| undefined` | 미기재 | 헤더 칸(`<th>`)마다 더할 속성 — 헤더와 표를 받아 돌려준다 |
| `slotProps?` | `KokoTableSlotProps<T>` | 미기재 | 표의 자리마다 더할 속성. |
| `className?` | `string` | 미기재 | 스크롤 상자(`koko-table`)에 덧붙일 class |
| `sort?` | `SortSource \| undefined` | 미기재 | 정렬 출처. |
| `groupedColumnMode?` | `GroupedColumnMode \| undefined` | 미기재 | 그룹 열 배치. |
| `aggregation?` | `AggregationSpec \| undefined` | 미기재 | 집계 (그룹이 걸렸을 때). |
| `density?` | `Density \| undefined` | 미기재 | 정의의 밀도. |
| `columnResizeSpill?` | `ColumnResizeSpill \| undefined` | 미기재 | 열 폭 넘침. |
| `cellAlign?` | `CellAlign \| undefined` | 미기재 | 정의의 칸 정렬. |
| `enableColumnMenu?` | `boolean \| undefined` | 미기재 | 열 머리 메뉴. |
| `content?` | `ContentSource<T> \| undefined` | 미기재 | 행 · 상태 출처. |
| `groupItems?` | `FlatItem<T>[] \| undefined` | 미기재 | 그룹이 걸렸을 때의 펼친 목록. |
| `onToggleGroup?` | `((node: GroupTreeNode<T>) => void) \| undefined` | 미기재 | 그룹 줄 펼치기 · 접기. |
| `isGroupExpanded?` | `((node: GroupTreeNode<T>) => boolean) \| undefined` | 미기재 | 그룹 줄이 펼쳐졌나. |
| `onExpandGroupToDepth?` | `((depth: number, node: GroupTreeNode<T>) => void) \| undefined` | 미기재 | 그룹 줄 메뉴 "N단계까지 펼치기" — 그 노드 아래만. |
| `onLoadMore?` | `((path: GroupPath) => void) \| undefined` | 미기재 | 그룹 더 불러오기. |
| `onRetryGroup?` | `((path: GroupPath) => void) \| undefined` | 미기재 | 그룹 다시 불러오기. |
| `selectOnRowClick?` | `boolean \| undefined` | 미기재 | 행 클릭으로 선택. |
| `onResetFilters?` | `(() => void) \| undefined` | 미기재 | 빈 상태의 "조건 초기화". |
| `groupExpand?` | `ExpandState \| undefined` | 미기재 | 그룹 펼침 상태 (그룹이 걸렸을 때). |
| `onAggregationChange?` | `((next: AggregationSpec) => void) \| undefined` | 미기재 | 집계 바꾸기 — 단추 없는 조작이라 바로 적용한다. |
| `onGroupingChange?` | `((grouping: string[]) => void) \| undefined` | 미기재 | 열 머리 메뉴 "그룹 기준에 추가/제거" — 그룹핑 기능이 있으면 늘 있다. |
| `enableColumnDrag?` | `boolean \| undefined` | 미기재 | 열 끌어 옮기기. |
| `columnResizeMode?` | `"onChange" \| "onEnd" \| "guide" \| undefined` | 미기재 | 열 폭 바꾸는 방식. |
| `more?` | `TableMore \| undefined` | 미기재 | 무한 스크롤 — 본문 끝이 보이면 `load()` 를 부른다. |
| `editing?` | `EditingOptions<T> \| undefined` | 미기재 | 편집 설정 — 표 옵션 `edit`, 없으면 편집 열이 있을 때 칸 편집. 편집이 없는 표면 없다. |

관련: [`TableScreenContentWiring`](api-renderers-core.md#tablescreencontentwiring) · [`UseRowOptions`](api-renderers-core.md#userowoptions) · [`CellEditorProps`](api-renderers-core.md#celleditorprops) · [`FieldErrors`](api-engine.md#fielderrors) · [`CellContentOptions`](api-renderers-core.md#cellcontentoptions) · [`ColumnMenuItemsFn`](api-renderers-core.md#columnmenuitemsfn) · [`RenderHeaderContext`](api-renderers-core.md#renderheadercontext) · [`RowMenuItemsFn`](api-renderers-core.md#rowmenuitemsfn) · [`GroupRowLayout`](api-renderers-core.md#grouprowlayout) · [`GroupCountDisplay`](api-renderers-core.md#groupcountdisplay) · [`GroupTreeNode`](api-engine.md#grouptreenode) · [`AggFnKey`](api-engine.md#aggfnkey)

### `TableRequest`

`kokotable`에서 내보내는 것과 같은 선언입니다. 설명은 [`TableRequest`](api-kokotable.md#tablerequest) 절에 있습니다.

### `TableResponse`

`kokotable`에서 내보내는 것과 같은 선언입니다. 설명은 [`TableResponse`](api-kokotable.md#tableresponse) 절에 있습니다.

### `TableRootProps`

타입 · `packages/table/TableRoot.tsx`

`TableRoot` 의 props — 이미 만든 표(`table`)나, 안에서 만들 옵션(`options`) 가운데 하나

```ts
type TableRootProps<T extends RowData> = { children?: ReactNode } & (
  | { /** `useKokoTable` 로 만든 표. 표 바깥에서도 손댈 때 */ table: KokoTableInstance<T>; options?: never }
  | { /** 표 옵션 — Root 가 안에서 `useKokoTable` 을 부른다 */ options: KokoTableOptions<T>; table?: never }
);
```

관련: [`KokoTableInstance`](api-kokotable.md#kokotableinstance) · [`KokoTableOptions`](api-kokotable.md#kokotableoptions)

### `TableSource`

`kokotable`에서 내보내는 것과 같은 선언입니다. 설명은 [`TableSource`](api-kokotable.md#tablesource) 절에 있습니다.

### `TopFilterLayoutProps`

타입 · `packages/table/TableLayout.tsx` · 안내: [필터 구역 배치 › 옆 패널 폭](guides/filter-layout.md#옆-패널-폭)

표 위에 놓는 검색 조건과 본문 배치 설정.

```ts
interface TopFilterLayoutProps extends TableLayoutProps, CollapsibleFilterProps
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `filter?` | `ReactNode` | 미기재 | 설명 미기재 |
| `content` | `ReactNode` | 해당 없음 (필수) | 설명 미기재 |
| `pagination?` | `ReactNode` | 미기재 | 설명 미기재 |
| `title?` | `ReactNode` | 미기재 | 설명 미기재 |
| `toolbar?` | `ReactNode` | 미기재 | 설명 미기재 |
| `spacing?` | `number \| undefined` | 미기재 | 설명 미기재 |
| `toolbarGutter?` | `number \| undefined` | 미기재 | 설명 미기재 |
| `density?` | `Density \| undefined` | 미기재 | 설명 미기재 |
| `toolbarLeft?` | `ReactNode` | 미기재 | 설명 미기재 |
| `toolbarRight?` | `ReactNode` | 미기재 | 설명 미기재 |
| `header?` | `ReactNode` | 미기재 | 툴바 위 한 줄 — 프리셋 막대처럼 표 전체에 걸치는 것 |
| `toolbarPlacement?` | `"top" \| "aboveContent" \| undefined` | 미기재 | 툴바를 맨 위(`top`) 또는 필터 아래 표 바로 위(`aboveContent`)에 둔다 |
| `fillHeight?` | `boolean \| undefined` | 미기재 | 바깥이 준 높이를 채우고 표 안에서만 스크롤한다 — 부모가 높이를 정해야 한다 |
| `slotProps?` | `Pick<KokoTableSlotProps, "filter" \| "root" \| "toolbar"> \| undefined` | 미기재 | 설명 미기재 |
| `className?` | `string \| undefined` | 미기재 | 설명 미기재 |
| `collapsible?` | `boolean \| undefined` | 미기재 | 설명 미기재 |
| `collapsed?` | `boolean \| undefined` | 미기재 | 설명 미기재 |
| `defaultCollapsed?` | `boolean \| undefined` | 미기재 | 설명 미기재 |
| `onCollapsedChange?` | `((collapsed: boolean) => void) \| undefined` | 미기재 | 설명 미기재 |
| `activeCount?` | `number \| undefined` | 미기재 | 설명 미기재 |
| `filterTitle?` | `ReactNode` | 미기재 | 설명 미기재 |
| `collapsedSummary?` | `ReactNode` | 미기재 | 설명 미기재 |
| `storageKey?` | `string \| undefined` | 미기재 | 설명 미기재 |
| `keepFilterMounted?` | `boolean \| undefined` | 미기재 | 설명 미기재 |

관련: [`Density`](api-renderers-core.md#density) · [`KokoTableSlotProps`](api-table-props.md#kokotableslotprops)
