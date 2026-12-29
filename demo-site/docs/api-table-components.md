# kokotable/table — 컴포넌트

`kokotable/table`에서 가져오는 이름 39개를 이름마다 한 절씩 적었습니다. 절마다 시그니처, 인자, 반환값, 속성이 있습니다. 이름과 한 줄 설명만 훑으려면 [API 목록](api.md#kokotabletable)을 보세요.

앱 코드가 한 import 줄로 쓰는 이름입니다. 표 만들기(`defineColumns` · `useKokoTable`), `KokoProvider` · `KokoTable` · `TableRoot`, 자리에 놓는 부품이 여기 있습니다. 키트 모양은 `KokoProvider`의 `renderer`에 `kokotable/renderers/<키트>`의 렌더러(`muiRenderer` 등)를 넘겨 고릅니다. 안내: [KokoTable props](guides/table-screen.md) · [덮어쓰기와 확장](customization.md) · [테마](theming.md).

**읽는 법.** 타입은 소스에 적힌 그대로 옮겨 제네릭과 overload가 남아 있고, 상속한 속성은 이 타입에 적용된 타입 인자로 보입니다. 기본값 칸에 값이 있으면 JSDoc `@default`나 인자 초깃값입니다. `없음`은 기본값이 없다고 적힌 것, `미기재`는 기본 동작이 문서에 없는 것, `해당 없음 (필수)`는 꼭 넘겨야 하는 속성·인자입니다. Provider나 앱 기본값을 주면 여기 적힌 내장값보다 그 값이 먼저입니다.

하려는 일에서 출발하려면 [작업별 핵심 API](api.md#작업별-핵심-api)를 보세요. 다른 진입점에서 먼저 내보낸 이름은 그 진입점의 절로 연결합니다. 이 글은 `npm run api:surface`가 코드의 타입과 JSDoc에서 만들므로, 고칠 내용은 소스의 JSDoc에 적습니다.

## 전체 참조

### `AddRowButton`

컴포넌트 · 값 · `packages/table/content/EditFormDialog.tsx` · 안내: [애드온 › 컴포넌트 목록](guides/addons.md#컴포넌트-목록)

표 위 '추가' — 편집 창을 빈 값으로 연다.

```ts
function AddRowButton<T extends RowData>(props: AddRowButtonProps<T>): JSX.Element
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `AddRowButtonProps<T>` | 해당 없음 (필수) | 속성은 [`AddRowButtonProps`](api-table-props.md#addrowbuttonprops) |
| `props.table` | `Table<T>` | 해당 없음 (필수) | 열을 읽을 표. |
| `props.onCreate` | `(values: Partial<T>) => void \| Promise<unknown>` | 해당 없음 (필수) | 새 행 — 입력한 칸만 담긴 값. 넣는 것은 앱 몫이다. |

반환: `JSX.Element`

관련: [`AddRowButtonProps`](api-table-props.md#addrowbuttonprops)

### `AppliedFiltersButton`

컴포넌트 · 값 · `packages/table/addons/FilterStatusModal.tsx` · 안내: [애드온 › 적용된 조건 보기 — AppliedFiltersButton](guides/addons.md#적용된-조건-보기--appliedfiltersbutton)

적용 조건 단추 — 걸린 조건 수 배지, 누르면 조건 창. 초안이 남았으면 배지가 경고 색이 된다

```ts
function AppliedFiltersButton<T extends RowData>(props: AppliedFiltersButtonProps<T>): JSX.Element
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `AppliedFiltersButtonProps<T>` | 해당 없음 (필수) | 속성은 [`AppliedFiltersButtonProps`](api-table-props.md#appliedfiltersbuttonprops) |
| `props.search` | `FilterStatusSearch<T>` | 해당 없음 (필수) | 조건을 읽을 검색 상태. |
| `props.columns?` | `TableColumnDefs<T> \| undefined` | 미기재 | 조건에 이름을 붙일 열 정의. 없으면 검색 상태의 열. |
| `props.compareDraft?` | `boolean \| undefined` | `true` | 초안(아직 검색하지 않은 값)과 견줄지 |
| `props.showImmediate?` | `boolean \| undefined` | 미기재 | 정렬 · 그룹 · 쪽 — 단추 없이 바로 걸리는 조건 |
| `props.onApply?` | `(() => void) \| undefined` | 미기재 | 있으면 초안이 남았을 때 '초안으로 검색' 단추가 생긴다 (`search.apply`) |
| `props.title?` | `ReactNode` | 미기재 | 조건 창의 제목. |
| `props.tooltip?` | `string \| undefined` | 미기재 | 단추의 도움말이자 접근성 이름. |
| `props.highlightDirty?` | `boolean \| undefined` | `true` | 아직 검색하지 않은 조건이 남으면 배지를 경고 색으로 칠할지. |
| `props.className?` | `string \| undefined` | 미기재 | 단추에 더할 class. |

반환: `JSX.Element`

관련: [`AppliedFiltersButtonProps`](api-table-props.md#appliedfiltersbuttonprops)

### `CardContent`

컴포넌트 · 값 · `packages/table/content/CardContent.tsx` · 안내: [모양 바꾸기 › 카드 그리기 — CardContent](guides/shapes.md#카드-그리기--cardcontent)

표 인스턴스 없이 조회 결과를 카드 격자로 표시한다.

```ts
function CardContent<T extends RowData>(props: CardContentProps<T>): JSX.Element
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `CardContentProps<T>` | 해당 없음 (필수) | 속성은 [`CardContentProps`](api-table-props.md#cardcontentprops) |
| `props.source` | `AnyContentSource<T>` | 해당 없음 (필수) | 행을 읽을 표 또는 조회 상태. |
| `props.renderCard?` | `((row: T, index: number) => ReactNode) \| undefined` | 미기재 | 카드 하나 — 메서드 꼴이라 `TableRoot` 안에서 `source` 없이 써도 행 타입을 적은 함수(`(row: Order) => …`)를 받는다. 없으면 `source` 가 표일 때 열 선언으로 만든 기본 카드(첫 열은 제목, 나머지는 이름표 · 값, 칸 그리기는 표와 같다). |
| `props.columns?` | `{ xs?: number; sm?: number; md?: number; lg?: number; } \| undefined` | `{ xs: 12, sm: 6, md: 4, lg: 3 }` | 12칸 격자에서 카드 하나가 차지하는 폭. 생략한 구간에는 바로 앞 구간의 폭을 쓴다. |
| `props.emptyMessage?` | `ReactNode` | 미기재 | 조건에 맞는 행이 없을 때의 문구. |
| `props.more?` | `TableMore \| undefined` | 미기재 | 무한 스크롤 — `table.more`. 카드 끝이 보이면 다음 행을 받는다 |

반환: `JSX.Element`

관련: [`CardContentProps`](api-table-props.md#cardcontentprops)

### `ColumnVisibilityMenu`

컴포넌트 · 값 · `packages/table/content/ColumnVisibilityMenu.tsx` · 안내: [애드온 › 표에 넣기](guides/addons.md#표에-넣기)

열을 숨기거나 다시 보이고 시작 배치로 되돌린다.

```ts
function ColumnVisibilityMenu<T extends RowData>(props: ColumnVisibilityMenuProps<T>): JSX.Element
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `ColumnVisibilityMenuProps<T>` | 해당 없음 (필수) | 속성은 [`ColumnVisibilityMenuProps`](api-table-props.md#columnvisibilitymenuprops) |
| `props.table` | `Table<T>` | 해당 없음 (필수) | 열을 보이고 숨길 표. |
| `props.label?` | `ReactNode` | 미기재 | 단추 글 — `null` 이면 아이콘만. 기본 `labels.ui.columnsButton` |
| `props.onReset?` | `(() => void) \| undefined` | 미기재 | 있으면 맨 아래에 "기본값으로 초기화" 항목이 생긴다 |
| `props.className?` | `string \| undefined` | 미기재 | 단추에 더할 class. |

반환: `JSX.Element`

관련: [`ColumnVisibilityMenuProps`](api-table-props.md#columnvisibilitymenuprops)

### `DateField`

컴포넌트 · 값 · `packages/table/filter/inputs/DateInput.tsx` · 안내: [필터 개요 › 입력칸 직접 만들기 — filter.render](guides/filters.md#입력칸-직접-만들기--filterrender)

날짜 하나 — 글자 칸 + 달력 단추

```ts
function DateField(props: {
  value: string;
  onChange: (next: string) => void;
  ariaLabel?: string;
  className?: string; onEnter?: () => void;
}): JSX.Element
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `{ value: string; onChange: (next: string) => void; ariaLabel?: string; className?: string; onEnter?: () => void; }` | 해당 없음 (필수) | 설명 미기재 |
| `props.value` | `string` | 해당 없음 (필수) | 설명 미기재 |
| `props.onChange` | `(next: string) => void` | 해당 없음 (필수) | 설명 미기재 |
| `props.onEnter?` | `(() => void) \| undefined` | 미기재 | 날짜가 완성됐거나 칸이 비어 있을 때 Enter로 조회한다. |
| `props.ariaLabel?` | `string \| undefined` | 미기재 | 설명 미기재 |
| `props.className?` | `string \| undefined` | 미기재 | 설명 미기재 |

반환: `JSX.Element`

### `DateRangeField`

컴포넌트 · 값 · `packages/table/filter/inputs/DateInput.tsx` · 안내: [필터 개요 › 입력칸 직접 만들기 — filter.render](guides/filters.md#입력칸-직접-만들기--filterrender)

시작 ~ 끝 두 칸 + 기간 달력 단추 하나 — 칸마다 단추를 두면 좁은 열에서 글자가 잘린다

```ts
function DateRangeField(props: {
  from: string;
  to: string;
  onChange: (from: string, to: string) => void;
  closeOnSelect?: boolean;
  className?: string; onEnter?: () => void;
}): JSX.Element
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `{ from: string; to: string; onChange: (from: string, to: string) => void; closeOnSelect?: boolean; className?: string; onEnter?: () => void; }` | 해당 없음 (필수) | 설명 미기재 |
| `props.from` | `string` | 해당 없음 (필수) | 설명 미기재 |
| `props.to` | `string` | 해당 없음 (필수) | 설명 미기재 |
| `props.onChange` | `(from: string, to: string) => void` | 해당 없음 (필수) | 설명 미기재 |
| `props.onEnter?` | `(() => void) \| undefined` | 미기재 | 날짜가 완성됐거나 칸이 비어 있을 때 Enter로 조회한다. |
| `props.closeOnSelect?` | `boolean \| undefined` | 미기재 | 설명 미기재 |
| `props.className?` | `string \| undefined` | 미기재 | 설명 미기재 |

반환: `JSX.Element`

### `DeleteConfirmDialog`

컴포넌트 · 값 · `packages/table/content/EditFormDialog.tsx` · 안내: [편집 › 편집 창](guides/editing.md#편집-창)

삭제 확인 — 되돌릴 수 없는 일이라 한 번 묻는다.

```ts
function DeleteConfirmDialog(props: DeleteConfirmDialogProps): JSX.Element
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `DeleteConfirmDialogProps` | 해당 없음 (필수) | 속성은 [`DeleteConfirmDialogProps`](api-table-props.md#deleteconfirmdialogprops) |
| `props.onConfirm` | `() => void \| Promise<unknown>` | 해당 없음 (필수) | 지우기 — Promise 면 기다린다. |
| `props.onClose` | `() => void` | 해당 없음 (필수) | 닫기. |

반환: `JSX.Element`

관련: [`DeleteConfirmDialogProps`](api-table-props.md#deleteconfirmdialogprops)

### `EditFormDialog`

컴포넌트 · 값 · `packages/table/content/EditFormDialog.tsx` · 안내: [편집 › 편집 창](guides/editing.md#편집-창)

열 선언으로 만든 편집 창 — 수정과 새 행이 같은 창을 쓴다.

```ts
function EditFormDialog<T extends RowData>(props: EditFormDialogProps<T>): JSX.Element
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `EditFormDialogProps<T>` | 해당 없음 (필수) | 속성은 [`EditFormDialogProps`](api-table-props.md#editformdialogprops) |
| `props.table` | `Table<T>` | 해당 없음 (필수) | 열을 읽을 표. |
| `props.row?` | `Row<T> \| null \| undefined` | 미기재 | 고칠 행 — 없으면 새 행. |
| `props.title?` | `string \| undefined` | 미기재 | 제목 — 없으면 `labels.ui.editDialogTitle` · `createDialogTitle`. |
| `props.onSubmit` | `(changes: ReadonlyArray<readonly [columnId: string, value: unknown]>) => void \| Promise<unknown>` | 해당 없음 (필수) | 저장 — 바뀐 칸(새 행이면 입력한 칸)을 받는다. Promise 면 기다린다. |
| `props.onClose` | `() => void` | 해당 없음 (필수) | 닫기 — 저장이 끝났거나 바뀐 것이 없을 때. |
| `props.onCancel?` | `(() => void) \| undefined` | `onClose` | 저장하지 않고 닫기 — '취소' · Escape · 창 밖 누르기. 없으면 `onClose`. |
| `props.EditCellComponent?` | `ComponentType<CellEditorProps<T>> \| undefined` | 미기재 | 칸 편집기를 바꿔 끼운다 — 표의 `EditCellComponent` 와 같다. |

반환: `JSX.Element`

관련: [`EditFormDialogProps`](api-table-props.md#editformdialogprops)

### `ExportButtons`

컴포넌트 · 값 · `packages/table/exporters/ExportButtons.tsx` · 안내: [내보내기 › 내보내기 버튼 — ExportButtons](guides/export.md#내보내기-버튼--exportbuttons)

내보내기 메뉴 — CSV 는 늘, 엑셀 · PDF · 인쇄는 어댑터가 있을 때만. 기본은 지금 쪽이고, `all` 이면 조건에 맞는 전체,
행을 골랐으면 고른 행만 내보내는 줄이 따로 생긴다. 실패하면 단추 옆에 이유를 적는다.

```ts
function ExportButtons<T extends RowData>(props: ExportButtonsProps<T>): JSX.Element
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `ExportButtonsProps<T>` | 해당 없음 (필수) | 속성은 [`ExportButtonsProps`](api-table-props.md#exportbuttonsprops) |
| `props.label?` | `ReactNode` | `내려받기 아이콘만` | 단추 글 |
| `props.all?` | `boolean \| undefined` | `false` | 조건에 맞는 전체 행을 내보내는 줄도 둔다. 누르면 전체 행을 한 번 더 조회하므로(서버 모드) 서버가 그만큼 큰 쪽을 받아 줄 때 켠다. `KokoTable` · `TableRoot` 안이거나 `table` 에 `useKokoTable` 이 준 표를 넘겼을 때 쓴다 — 그 밖에는 `fetchAll` 도 넘긴다. |
| `props.formatLabels?` | `{ csv?: string; xlsx?: string; pdf?: string; print?: string; } \| undefined` | `{}` | 형식 이름 — 언어와 무관한 낱말이라 문구 묶음에 두지 않았다 |
| `props.className?` | `string \| undefined` | 미기재 | 단추에 더할 class. |

반환: `JSX.Element`

관련: [`ExportButtonsProps`](api-table-props.md#exportbuttonsprops)

### `FilterArea`

컴포넌트 · 값 · `packages/table/filter/FilterArea.tsx` · 안내: [필터 구역 배치 › 필터 구역에 내용 더하기 — components.FilterArea](guides/filter-layout.md#필터-구역에-내용-더하기--componentsfilterarea)

필터 구역 — 필드마다 이름표 + 입력. 격자에서는 조건 줄이 쌓이는 입력을 요약 한 줄로 접는다(`isCompact`).
표 없이 검색 상태만으로도 그려지므로 카드 · 차트 화면에서도 쓴다.

```ts
function FilterArea<T extends RowData>(props: FilterAreaProps<T>): JSX.Element
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `FilterAreaProps<T>` | 해당 없음 (필수) | 속성은 [`FilterAreaProps`](api-table-props.md#filterareaprops) |

반환: `JSX.Element`

관련: [`FilterAreaProps`](api-table-props.md#filterareaprops)

### `FilterInput`

컴포넌트 · 값 · `packages/table/filter/FilterInput.tsx` · 안내: [필터 구역 배치 › 화면의 다른 곳에 놓기 — TableRoot](guides/filter-layout.md#화면의-다른-곳에-놓기--tableroot)

필드 하나를 그린다. 열의 직접 설정, 앱 입력기, kind 편집기, 내장 입력 순서로 고른다.

```ts
function FilterInput(props: { field: FilterField }): JSX.Element | null
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `{ field: FilterField }` | 해당 없음 (필수) | 설명 미기재 |
| `props.field` | `FilterField<unknown>` | 해당 없음 (필수) | 설명 미기재 |

반환: `JSX.Element \| null`

관련: [`FilterField`](api-engine.md#filterfield)

### `FilterModalButton`

컴포넌트 · 값 · `packages/table/addons/FilterModal.tsx` · 안내: [필터 구역 배치 › 필터 구역에 내용 더하기 — components.FilterArea](guides/filter-layout.md#필터-구역에-내용-더하기--componentsfilterarea)

검색 조건 편집 창을 여는 단추.

```ts
function FilterModalButton<T extends RowData>(props: FilterModalButtonProps<T>): JSX.Element
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `FilterModalButtonProps<T>` | 해당 없음 (필수) | 속성은 [`FilterModalButtonProps`](api-table-props.md#filtermodalbuttonprops) |
| `props.label?` | `ReactNode` | 미기재 | 단추 글자 — 없으면 아이콘 단추 |
| `props.tooltip?` | `string \| undefined` | 미기재 | 단추의 도움말이자 접근성 이름. |

반환: `JSX.Element`

관련: [`FilterModalButtonProps`](api-table-props.md#filtermodalbuttonprops)

### `FilterStatusContent`

컴포넌트 · 값 · `packages/table/addons/FilterStatusModal.tsx` · 안내: [필터 구역 배치 › 화면의 다른 곳에 놓기 — TableRoot](guides/filter-layout.md#화면의-다른-곳에-놓기--tableroot)

지금 걸린 조건 — 전역 검색, 열 조건(초안과의 차이), 바로 걸리는 조건

```ts
function FilterStatusContent<T extends RowData>(props: FilterStatusContentProps<T>): JSX.Element
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `FilterStatusContentProps<T>` | 해당 없음 (필수) | 속성은 [`FilterStatusContentProps`](api-table-props.md#filterstatuscontentprops) |
| `props.search` | `FilterStatusSearch<T>` | 해당 없음 (필수) | 조건을 읽을 검색 상태. |
| `props.columns?` | `TableColumnDefs<T> \| undefined` | 미기재 | 조건에 이름을 붙일 열 정의. 없으면 검색 상태의 열. |
| `props.compareDraft?` | `boolean \| undefined` | `true` | 초안(아직 검색하지 않은 값)과 견줄지 |
| `props.showImmediate?` | `boolean \| undefined` | `true` | 정렬 · 그룹 · 쪽 — 단추 없이 바로 걸리는 조건 |

반환: `JSX.Element`

관련: [`FilterStatusContentProps`](api-table-props.md#filterstatuscontentprops)

### `FormulaColumnSection`

컴포넌트 · 값 · `packages/table/formulaColumns/FormulaColumnSection.tsx` · 안내: [KokoTable props › 위치 옮기기 — TableRoot](guides/table-screen.md#위치-옮기기--tableroot)

필터 구역 안의 식 열 카드 줄과 "식 열 추가" 칸.

```ts
function FormulaColumnSection<T extends RowData>(props: FormulaColumnSectionProps<T>): JSX.Element
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `FormulaColumnSectionProps<T>` | 해당 없음 (필수) | 속성은 [`FormulaColumnSectionProps`](api-table-props.md#formulacolumnsectionprops) |
| `props.virtualColumns` | `UseVirtualColumnsReturn<T>` | 해당 없음 (필수) | 식 열의 상태와 바꾸는 함수. |
| `props.fields?` | `readonly VirtualColumnField[] \| undefined` | 미기재 | 식에서 쓸 수 있는 필드. 없으면 표의 열. |
| `props.enableFilter?` | `boolean \| undefined` | `false` | 카드마다 그 열의 필터 입력칸을 둘지. |
| `props.addLabel?` | `ReactNode` | 미기재 | 추가 칸의 글. 없으면 `labels.ui` 의 문구. |
| `props.gridSize?` | `Record<string, number> \| undefined` | 미기재 | 필터 슬롯의 반응형 칸 폭. 지정하면 같은 격자 안에 카드와 추가 단추를 놓는다. |
| `props.inGrid?` | `boolean \| undefined` | `!!gridSize` | 필터 구역이 격자면 카드를 그 격자의 칸으로 바로 낸다(`display: contents`) — 감싸면 카드 여럿이 한 칸에 몰린다. |
| `props.itemClassName?` | `string \| undefined` | `inGrid ? gridSpanClass(gridSize) : undefined` | 격자에서 카드 한 칸의 폭 class. 직접 지정하면 gridSize보다 우선한다. |
| `props.className?` | `string \| undefined` | 미기재 | 구역에 더할 class. |

반환: `JSX.Element`

관련: [`FormulaColumnSectionProps`](api-table-props.md#formulacolumnsectionprops)

### `GroupingBar`

컴포넌트 · 값 · `packages/table/grouping/GroupingBar.tsx` · 안내: [KokoTable props › 위치 옮기기 — TableRoot](guides/table-screen.md#위치-옮기기--tableroot)

표 위의 그룹 기준 막대 — 칩으로 순서를 바꾸고 빼며, 머리 칸을 끌어 놓아 더한다.

```ts
function GroupingBar<T extends RowData>(props: GroupingBarProps<T>): JSX.Element
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `GroupingBarProps<T>` | 해당 없음 (필수) | 속성은 [`GroupingBarProps`](api-table-props.md#groupingbarprops) |
| `props.grouping` | `string[]` | 해당 없음 (필수) | 묶은 열 ID — 위 단계부터. |
| `props.onChange` | `(grouping: string[]) => void` | 해당 없음 (필수) | 묶는 열이 바뀌면 새 목록을 받는다. |
| `props.columns` | `TableColumnDefs<T>` | 해당 없음 (필수) | 묶을 열을 고를 열 정의. `group` 을 켠 열만 나온다. |
| `props.placeholder?` | `string \| undefined` | 미기재 | 아무것도 묶지 않았을 때의 안내 글. |
| `props.firstAddLabel?` | `string \| undefined` | 미기재 | 첫 묶기 전까지 + 단추에 함께 보일 글. |
| `props.enableDrag?` | `boolean \| undefined` | `true` | 칩 끌어 옮기기 · 머리 칸 끌어 놓기 |
| `props.extra?` | `ReactNode` | 미기재 | 오른쪽 끝 — 그룹 설정 단추 자리 |
| `props.className?` | `string \| undefined` | 미기재 | 막대에 더할 class. |
| `props.transforms?` | `Readonly<Record<string, GroupingTransform>> \| undefined` | 미기재 | 열마다 지금 쓰는 묶는 단위 — 칩에 단위를 붙인다 |

반환: `JSX.Element`

관련: [`GroupingBarProps`](api-table-props.md#groupingbarprops)

### `GroupingSettingsButton`

컴포넌트 · 값 · `packages/table/grouping/GroupingSettingsButton.tsx` · 안내: [KokoTable props › 위치 옮기기 — TableRoot](guides/table-screen.md#위치-옮기기--tableroot)

그룹 열의 위치, 묶음 크기와 집계 함수를 설정한다.

```ts
function GroupingSettingsButton<T extends RowData>(props: GroupingSettingsButtonProps<T>): JSX.Element | null
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `GroupingSettingsButtonProps<T>` | 해당 없음 (필수) | 속성은 [`GroupingSettingsButtonProps`](api-table-props.md#groupingsettingsbuttonprops) |
| `props.columns` | `TableColumnDefs<T>` | 해당 없음 (필수) | 집계 함수를 고를 열 정의. |
| `props.value?` | `AggregationSpec \| undefined` | 미기재 | 설명 미기재 |
| `props.onChange?` | `((value: AggregationSpec) => void) \| undefined` | 미기재 | 설명 미기재 |
| `props.serverOnly?` | `boolean \| undefined` | 미기재 | 서버가 못 하는 함수는 점선으로 |
| `props.registry?` | `Registry<AggregationDef> \| undefined` | 미기재 | 설명 미기재 |
| `props.columnIds?` | `string[] \| undefined` | 미기재 | 설명 미기재 |
| `props.groupedColumnMode?` | `GroupedColumnMode \| undefined` | 미기재 | 묶은 열을 어디에 둘지. |
| `props.onGroupedColumnModeChange?` | `((mode: GroupedColumnMode) => void) \| undefined` | 미기재 | 묶은 열의 자리를 바꿨을 때. 없으면 그 칸이 나오지 않는다. |
| `props.batchSize?` | `number \| undefined` | 미기재 | 그룹 안에서 한 번에 보일 행 수. |
| `props.onBatchSizeChange?` | `((size: number) => void) \| undefined` | 미기재 | 한 번에 보일 행 수를 바꿨을 때. 없으면 그 칸이 나오지 않는다. |
| `props.tooltip?` | `string \| undefined` | 미기재 | 단추의 도움말이자 접근성 이름. |
| `props.transforms?` | `Readonly<Record<string, GroupingTransform>> \| undefined` | 미기재 | 열마다 지금 쓰는 묶는 단위 |
| `props.onTransformChange?` | `((columnId: string, transform: GroupingTransform \| null) => void) \| undefined` | 미기재 | 묶는 단위 변경(`null` = 그대로) — 없으면 묶는 단위 칸이 안 보인다 |
| `props.cascade?` | `Readonly<Record<string, CascadeGrouping>> \| undefined` | 미기재 | 통합 열마다 지금 쓰는 묶는 방식 |
| `props.onCascadeChange?` | `((columnId: string, mode: CascadeGrouping) => void) \| undefined` | 미기재 | 묶는 방식 변경 — 없으면 묶는 방식 칸이 안 보인다 |

반환: `JSX.Element \| null`

관련: [`GroupingSettingsButtonProps`](api-table-props.md#groupingsettingsbuttonprops)

### `HtmlTable`

컴포넌트 · `packages/renderers/core/src/html/Table.tsx` · 안내: [기본 HTML과 직접 조립하기 › 기본 HTML 표 — HtmlTable](guides/headless.md#기본-html-표--htmltable)

기본 HTML 표. 같은 표를 유지하면 스타일이나 입력기를 바꿔도 조회 상태가 남는다.

```ts
function HtmlTable<T>(props: HtmlTableProps<T>): JSX.Element
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `HtmlTableProps<T>` | 해당 없음 (필수) | 속성은 [`HtmlTableProps`](api-table-props.md#htmltableprops) |
| `props.renderer?` | `Renderer \| undefined` | 미기재 | 렌더러 — 부품 · 구역 모양 · 감싸개. 안쪽 Provider 의 렌더러가 이긴다. |
| `props.components?` | `Partial<RendererParts> \| undefined` | 미기재 | 렌더러 위에 덮을 부품. |
| `props.styles?` | `Partial<Record<RendererSlot, RendererStyleRule<unknown>>> \| undefined` | 미기재 | 일반 표 스타일. |
| `props.filterKinds?` | `Readonly<Record<string, { editor?: FilterRender; chip?(value: unknown, operator: string): ReactNode; }>> \| undefined` | 미기재 | 종류 id별 앱 편집기. |
| `props.filterInputs?` | `Partial<Record<FilterVariant, FilterRender>> \| undefined` | 미기재 | 입력 방식별 앱 편집기. |
| `props.table` | `KokoTableInstance<T & object>` | 해당 없음 (필수) | 행, 조회, 필터 상태를 공유하는 표(`useKokoTable`). |

반환: `JSX.Element`

관련: [`HtmlTableProps`](api-table-props.md#htmltableprops)

### `KokoProvider`

컴포넌트 · `packages/table/provider/KokoProvider.tsx` · 안내: [덮어쓰기와 확장 › 앱 전체에 적용하기 — KokoProvider](customization.md#앱-전체에-적용하기--kokoprovider)

앱 하나에 한 번 — 아래의 모든 표가 같은 문구 · 기본값 · 자리 class 를 본다.
표마다 다르게 줄 것은 `<KokoTable labels classNames>` 로 그 표에만 얹는다.

```ts
function KokoProvider<T extends RowData = unknown>(props: KokoProviderProps<T>): JSX.Element
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `KokoProviderProps<T>` | 해당 없음 (필수) | 속성은 [`KokoProviderProps`](api-table-props.md#kokoproviderprops) |
| `props.locale?` | `"ko" \| "en" \| undefined` | 미기재 | 영어를 고르면 영문 문구 위에 앱의 문구를 얹는다. |
| `props.labels?` | `KokoTableLabelsInput \| undefined` | 미기재 | 표시 문구 — 준 키만 바뀐다(`EN_LABELS` 를 주면 영어). |
| `props.classNames?` | `Partial<Record<KokoSlot \| KokoExtraSlot, string>> \| undefined` | 미기재 | 자리마다 덧붙일 Tailwind class. |
| `props.slotProps?` | `KokoTableSlotProps<T> \| undefined` | 미기재 | 모든 표의 자리마다 더할 속성. |
| `props.pivotSlotProps?` | `Partial<Record<"cell" \| "row" \| "headerCell" \| "totalRow", RendererAppearance>> \| undefined` | 미기재 | 모든 피벗의 자리마다 더할 속성. |
| `props.children?` | `ReactNode` | 미기재 | 설정을 적용할 영역. |
| `props.renderer?` | `Renderer \| undefined` | 미기재 | 렌더러 — 부품 · 구역 모양 · 감싸개. 안쪽 Provider 의 렌더러가 이긴다. |
| `props.components?` | `Partial<KokoTableComponents> \| undefined` | 미기재 | 렌더러 위에 덮을 부품. |
| `props.styles?` | `Partial<Record<RendererSlot, RendererStyleRule<unknown>>> \| undefined` | 미기재 | 일반 표 스타일. |
| `props.pivotStyles?` | `Partial<Record<"cell" \| "row" \| "headerCell" \| "totalRow", RendererStyleRule<unknown>>> \| undefined` | 미기재 | 피벗 전용 스타일. |
| `props.filterInputs?` | `Partial<Record<FilterVariant, FilterRender>> \| undefined` | 미기재 | 입력 방식별 앱 편집기. |
| `props.filterKinds?` | `Readonly<Record<string, { editor?: FilterRender; chip?(value: unknown, operator: string): ReactNode; }>> \| undefined` | 미기재 | 종류 id별 앱 편집기. |
| `props.defaults?` | `KokoProviderDefaults \| undefined` | 미기재 | 앱 기본값 — 준 키만 바뀐다. 모양(밀도 · 쪽 크기 후보 …)과 표 기본값(`features` · `apply` · `pageSize` · `debounceMs` · `groupBatchSize` · `rowId` · `remember` …)을 함께 받는다. 표 기본값은 `useKokoTable` 도 읽는다. |

반환: `JSX.Element`

관련: [`KokoProviderProps`](api-table-props.md#kokoproviderprops)

### `KokoTable`

컴포넌트 · 값 · `packages/table/KokoTable.tsx` · 안내: [KokoTable props](guides/table-screen.md)

선택한 키트의 부품으로 표를 그린다.

- `table`: `useKokoTable(옵션)` 결과를 그린다.
- `options`: 표 옵션의 JSON 부분(`key` · `rows` 나 `endpoint` · `columns` · `initial` · `select` · `features`) — 함수가 없어
  Next.js 서버 컴포넌트에서 바로 쓸 수 있다.

```tsx
const table = useKokoTable({ key: "orders", columns, rows: orders });
return <KokoTable table={table} title="주문" />;
```

```ts
function KokoTable<T extends RowData = Row>(props: KokoTableProps<T>): JSX.Element
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `KokoTableProps<T>` | 해당 없음 (필수) | 속성은 [`KokoTableProps`](api-table-props.md#kokotableprops) |

반환: `JSX.Element`

관련: [`KokoTableProps`](api-table-props.md#kokotableprops)

### `MultiSelectFilterInput`

컴포넌트 · 값 · `packages/table/filter/inputs/SelectFilterInput.tsx` · 안내: [참거짓 필터 › 여러 상태를 함께 고르기](guides/filters-boolean.md#여러-상태를-함께-고르기)

여러 값 고르기 — tablecn 의 면(facet) 필터: 체크 상자 목록 + 고른 값 배지 + 지우기

```ts
function MultiSelectFilterInput(props: { field: FilterField; compact?: boolean }): JSX.Element
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `{ field: FilterField; compact?: boolean }` | 해당 없음 (필수) | 설명 미기재 |
| `props.field` | `FilterField<unknown>` | 해당 없음 (필수) | 설명 미기재 |
| `props.compact?` | `boolean \| undefined` | `false` | 설명 미기재 |

반환: `JSX.Element`

관련: [`FilterField`](api-engine.md#filterfield)

### `OperatorMenu`

컴포넌트 · 값 · `packages/table/filter/inputs/OperatorMenu.tsx` · 안내: [필터 개요 › 입력칸 직접 만들기 — filter.render](guides/filters.md#입력칸-직접-만들기--filterrender)

연산자 바꾸기 단추. 고를 것이 하나뿐이어도 같은 크기의 자리를 남긴다 —
필터 한 줄에서 이 칸이 빠지면 그 필드만 입력 시작점이 어긋난다.

```ts
function OperatorMenu(props: OperatorMenuProps): JSX.Element
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `OperatorMenuProps` | 해당 없음 (필수) | 속성은 [`OperatorMenuProps`](api-table-props.md#operatormenuprops) |
| `props.operator` | `FilterOperator` | 해당 없음 (필수) | 지금 연산자. |
| `props.options` | `readonly FilterOperator[]` | 해당 없음 (필수) | 고를 수 있는 연산자. 하나뿐이면 누를 수 없는 아이콘만 둔다. |
| `props.onChange` | `(operator: FilterOperator) => void` | 해당 없음 (필수) | 고른 연산자를 받는다. |
| `props.variant?` | `FilterVariant \| undefined` | 미기재 | 필드의 입력 종류 — 종류에 따라 뜻이 다른 연산자의 이름을 고른다. |
| `props.className?` | `string \| undefined` | 미기재 | 단추에 더할 class. |

반환: `JSX.Element`

관련: [`OperatorMenuProps`](api-table-props.md#operatormenuprops)

### `Pagination`

컴포넌트 · 값 · `packages/table/pagination/Pagination.tsx` · 안내: [애드온 › 표에 넣기](guides/addons.md#표에-넣기)

현재 쪽과 전체 건수를 보여 주고 쪽 번호와 크기를 바꾼다.

```ts
function Pagination<T extends RowData>(props: PaginationProps<T>): JSX.Element
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `PaginationProps<T>` | 해당 없음 (필수) | 속성은 [`PaginationProps`](api-table-props.md#paginationprops) |

반환: `JSX.Element`

관련: [`PaginationProps`](api-table-props.md#paginationprops)

### `PivotChart`

컴포넌트 · 값 · `packages/table/pivot/PivotChart.tsx` · 안내: [피벗 색칠 · 차트 › PivotChart 속성](guides/pivot-visuals.md#pivotchart-속성)

세로 · 가로 막대 · 쌓은 막대 · 묶은 막대 · 선 · 면적 차트. 히트맵 추천은 칸을 색칠한 피벗 표로 대신한다.

```ts
function PivotChart(props: PivotChartProps): JSX.Element
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `PivotChartProps` | 해당 없음 (필수) | 속성은 [`PivotChartProps`](api-table-props.md#pivotchartprops) |
| `props.pivot?` | `PivotState \| undefined` | 미기재 | `usePivot` 의 결과 — 세는 중 · 오류를 그리고, 히트맵 추천이면 칸을 색칠한 표로 대신한다 |
| `props.renderLabel?` | `((item: { kind: "row" \| "column" \| "tick" \| "legend" \| "tooltip"; key: string; label: string; node?: PivotAxisNode; }) => ReactNode) \| undefined` | 미기재 | 눈금 · 범례 · 툴팁의 이름을 직접 그린다. |
| `props.plan?` | `PivotChartPlan \| undefined` | 미기재 | 이미 만든 추천(`planChart` · `pivot.chart()`) — `pivot` 을 주면 쓰지 않는다 |
| `props.valueKey?` | `string \| undefined` | 미기재 | 그릴 값 키 — 없으면 결과의 첫 값 |
| `props.mark?` | `PivotChartMark \| undefined` | 미기재 | 지정하지 않으면 모양을 추천한다 |
| `props.x?` | `"rows" \| "columns" \| undefined` | 미기재 | 가로축으로 쓸 그룹 — 기본은 행, 한 축만 있으면 그 축 |
| `props.onSwap?` | `(() => void) \| undefined` | 미기재 | 주면 범례 앞에 두 축의 이름과 축 전환 단추를 그린다 |
| `props.onResolvedMark?` | `((mark: PivotChartMark \| undefined) => void) \| undefined` | 미기재 | 실제로 그린 모양을 알린다. 그릴 값이 없으면 `undefined` |
| `props.orientation?` | `"vertical" \| "horizontal" \| undefined` | `"vertical"` | 막대 방향 |
| `props.formatValue?` | `((value: number) => string) \| undefined` | 미기재 | 값 글 — 막대 끝 · 툴팁. 기본은 앱 로캘의 천 단위 |
| `props.seriesColor?` | `PivotSeriesColor \| undefined` | 미기재 | 계열 색 — 기본은 `--koko-chart-1`…`8` |
| `props.height?` | `number \| undefined` | `280` | 세로 막대 · 선 · 면적 차트의 높이(px). |
| `props.maxHeight?` | `string \| number \| undefined` | 미기재 | 가로 막대 목록이 길면 이 높이에서 스크롤 |
| `props.heatmapProps?` | `Omit<PivotTableProps, "heatmap" \| "pivot" \| "result" \| "valueKey"> \| undefined` | 미기재 | 히트맵으로 대신할 때 표에 넘길 props |
| `props.className?` | `string \| undefined` | 미기재 | 차트에 더할 class. |

반환: `JSX.Element`

관련: [`PivotChartProps`](api-table-props.md#pivotchartprops)

### `PivotConfigPanel`

컴포넌트 · 값 · `packages/table/pivot/PivotConfigPanel.tsx` · 안내: [피벗 설정 패널 › 설정 패널 — PivotConfigPanel](guides/pivot-panel.md#설정-패널--pivotconfigpanel)

피벗 축 · 값 · 집계 조건과 데이터 필터를 고치는 패널. 네 키트에서 같은 모양이고 부품만 키트 것이다.

```ts
function PivotConfigPanel<T extends RowData>(props: PivotConfigPanelProps<T>): JSX.Element
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `PivotConfigPanelProps<T>` | 해당 없음 (필수) | 속성은 [`PivotConfigPanelProps`](api-table-props.md#pivotconfigpanelprops) |
| `props.table?` | `KokoTableInstance<T> \| undefined` | 미기재 | 피벗을 세는 표 — 고를 거리(열)와 데이터 필터(표의 검색 조건)를 읽는다 |
| `props.spec` | `PivotSpec` | 해당 없음 (필수) | 지금 적용된 명세 — 밖에서 바뀌면(프리셋) 패널도 따라간다 |
| `props.onSpecChange` | `(spec: PivotSpec) => void` | 해당 없음 (필수) | 적용할 명세 — 자동이면 잠시 기다렸다가, 수동이면 「실행」에서 부른다 |
| `props.fields?` | `readonly PivotField[] \| undefined` | 미기재 | 고를 거리를 직접 — 없으면 표의 열에서 만든다 |
| `props.mode?` | `"auto" \| "manual" \| undefined` | `"auto"` | `"auto"` 바꾸면 잠시 기다렸다 반영 · `"manual"` 「실행」 단추로 반영(필터 입력도 함께 적용한다). |
| `props.delay?` | `number \| undefined` | `350` | 자동 반영까지 기다릴 시간(ms). |
| `props.pivot?` | `PivotState \| undefined` | 미기재 | `usePivot` 의 결과 — 다시 세는 동안 「실행」 단추에 도는 표시 |
| `props.filters?` | `boolean \| undefined` | `true` | 데이터 필터 구역 — 표의 필터 입력을 패널 안에서 접고 편다. 표에 필터 열이 없으면 나오지 않는다. |
| `props.defaultFiltersOpen?` | `boolean \| undefined` | `false` | 데이터 필터 구역을 펴고 시작 |
| `props.having?` | `boolean \| undefined` | `true` | 집계 조건(having) 구역. |
| `props.initialSpec?` | `PivotSpec \| undefined` | 미기재 | 「초기화」의 목적지 — 없으면 처음 받은 `spec` |
| `props.title?` | `ReactNode` | 미기재 | 머리 제목 — 기본 "피벗 설정" |
| `props.collapsible?` | `boolean \| undefined` | `true` | 접기 단추. |
| `props.collapsed?` | `boolean \| undefined` | 미기재 | 접힘 — 주면 앱이 정한다. |
| `props.defaultCollapsed?` | `boolean \| undefined` | `false` | 접은 채 시작할지. |
| `props.onCollapsedChange?` | `((collapsed: boolean) => void) \| undefined` | 미기재 | 접거나 폈을 때. |
| `props.collapsedDirection?` | `"auto" \| "vertical" \| "horizontal" \| undefined` | `"auto"` | 접혔을 때의 띠 — `"vertical"` 세로 띠(옆에 둔 패널) · `"horizontal"` 가로 띠(위에 둔 패널) · `"auto"` 넓은 화면은 세로, 좁은 화면은 가로. |
| `props.className?` | `string \| undefined` | 미기재 | 패널에 더할 class. |
| `props.criteria?` | `boolean \| undefined` | 미기재 | 특정 열·합계 조건, 우선순위 정렬과 기간 비교를 편집한다. |
| `props.result?` | `PivotResult \| undefined` | 미기재 | 적용된 결과의 열 선택지. 없으면 pivot.result를 쓴다. |
| `props.conditions?` | `"result" \| "classic" \| "panel" \| undefined` | `"classic"` | 기본은 기존의 개별 입력. panel은 결과 조건을 한곳에 모으고, result는 PivotView 등의 결과 화면에서 고친다. |

반환: `JSX.Element`

관련: [`PivotConfigPanelProps`](api-table-props.md#pivotconfigpanelprops)

### `PivotCriteria`

컴포넌트 · `packages/table/pivot/PivotCriteria.tsx`

집계 조건 · 정렬 · 기간 비교 편집기. `header` 를 주면 그 열의 집계 조건만 고친다.

```ts
function PivotCriteria(props: PivotCriteriaProps): JSX.Element
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `PivotCriteriaProps` | 해당 없음 (필수) | 속성은 [`PivotCriteriaProps`](api-table-props.md#pivotcriteriaprops) |
| `props.spec` | `PivotSpec` | 해당 없음 (필수) | 고칠 피벗 명세. |
| `props.onSpecChange` | `(next: PivotSpec) => void` | 해당 없음 (필수) | 바꾼 명세를 받는다. |
| `props.result?` | `PivotResult \| undefined` | 미기재 | 고를 열을 읽을 결과 |
| `props.header?` | `{ leafKey: string \| null; valueKey: string; } \| undefined` | 미기재 | 이 열과 값의 집계 조건만 고친다 |
| `props.valueLabels?` | `Record<string, string> \| undefined` | 미기재 | 값 키 → 화면에 보일 이름. |
| `props.having?` | `boolean \| undefined` | `true` | 집계 조건을 표시할지. |

반환: `JSX.Element`

관련: [`PivotCriteriaProps`](api-table-props.md#pivotcriteriaprops)

### `PivotResultConditions`

컴포넌트 · `packages/table/pivot/PivotResultConditions.tsx`

이름 · 개수 · 수치 조건을 한 자리에서 고친다. 적용하기 전에는 표 명세를 건드리지 않는다.

```ts
function PivotResultConditions(props: PivotResultConditionsProps): JSX.Element | null
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `PivotResultConditionsProps` | 해당 없음 (필수) | 속성은 [`PivotResultConditionsProps`](api-table-props.md#pivotresultconditionsprops) |
| `props.spec` | `PivotSpec` | 해당 없음 (필수) | 설명 미기재 |
| `props.onSpecChange` | `(next: PivotSpec) => void` | 해당 없음 (필수) | 설명 미기재 |
| `props.result?` | `PivotResult \| undefined` | 미기재 | 설명 미기재 |
| `props.fields?` | `readonly PivotField[] \| undefined` | 미기재 | 설명 미기재 |
| `props.valueLabels?` | `Record<string, string> \| undefined` | 미기재 | 설명 미기재 |
| `props.className?` | `string \| undefined` | 미기재 | 설명 미기재 |

반환: `JSX.Element \| null`

관련: [`PivotResultConditionsProps`](api-table-props.md#pivotresultconditionsprops)

### `PivotTable`

컴포넌트 · 값 · `packages/table/pivot/PivotTable.tsx` · 안내: [피벗 › 피벗 표 꾸미기 — PivotTable](guides/pivot.md#피벗-표-꾸미기--pivottable)

열과 행으로 교차 집계한 결과를 펼치거나 접어 본다.

```ts
function PivotTable(props: PivotTableInternalProps): JSX.Element
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `PivotTableInternalProps` | 해당 없음 (필수) | 설명 미기재 |
| `props.slotProps?` | `Partial<Record<"cell" \| "row" \| "headerCell" \| "totalRow", RendererAppearance>> \| undefined` | 미기재 | 피벗의 자리마다 더할 속성. |
| `props.components?` | `Partial<Pick<RendererComponents, "Button" \| "Cell" \| "Table" \| "HeaderCell" \| "Row">> \| undefined` | 미기재 | 이 피벗에서만 바꿀 표, 행, 칸, 열 머리, 접기 단추. |
| `props.pivot?` | `PivotState \| undefined` | 미기재 | `usePivot` 의 결과 그대로 — `<PivotTable pivot={pivot} />`. 표(`<KokoTable table={table} />`)와 같은 꼴이다. 세는 중 · 오류와 '다시 시도', 단계가 둘 이상인 축의 깊이 고르기와 한 갈래만 자세히 보기("지역 [서울] › 구"), 칸 조건(`onCellClick` 의 `filter`)을 피벗이 맡는다. |
| `props.result?` | `PivotResult \| undefined` | 미기재 | 이미 센 교차표 — 배열을 `runClientPivot` 으로 센 것처럼 `usePivot` 없이 그릴 때. `pivot` 을 주면 쓰지 않는다 |

반환: `JSX.Element`

### `PivotView`

컴포넌트 · 값 · `packages/table/pivot/PivotView.tsx` · 안내: [피벗 설정 패널 › 결과 화면 — PivotView](guides/pivot-panel.md#결과-화면--pivotview)

피벗 결과 머리(제목 · 값 고르기 · 표/차트 전환)와 표 또는 차트.

```ts
function PivotView<T extends RowData>(props: PivotViewProps<T>): JSX.Element
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `PivotViewProps<T>` | 해당 없음 (필수) | 속성은 [`PivotViewProps`](api-table-props.md#pivotviewprops) |
| `props.pivot` | `PivotState` | 해당 없음 (필수) | `usePivot` 의 결과 |
| `props.spec?` | `PivotSpec \| undefined` | 미기재 | 피벗 명세 — 값 이름("금액 합계")과 모서리 칸을 만든다. 없으면 값 키를 그대로 쓴다 |
| `props.table?` | `KokoTableInstance<T> \| undefined` | 미기재 | 값 · 축 이름을 읽을 표(열 머리) — `fields` 를 주면 그것이 이긴다 |
| `props.detailTable?` | `KokoTableOptions<T> \| undefined` | 미기재 | 원본 표 옵션. 누른 칸의 조건을 현재 표 검색 뒤에 추가한다. |
| `props.fields?` | `readonly PivotField[] \| undefined` | 미기재 | 값과 축의 이름을 찾을 필드 목록. |
| `props.resultConditions?` | `boolean \| undefined` | 미기재 | 표 위에서 이름·집계값·순위 조건을 한곳에서 고친다. |
| `props.view?` | `PivotViewMode \| undefined` | 미기재 | 보기 — 주면 제어 |
| `props.defaultView?` | `PivotViewMode \| undefined` | `"table"` | 처음 보기. |
| `props.onViewChange?` | `((view: PivotViewMode) => void) \| undefined` | 미기재 | 표와 차트를 바꿨을 때. |
| `props.valueKey?` | `string \| undefined` | 미기재 | 그릴 값 키 — 주면 제어. 없으면 첫 값 |
| `props.onValueKeyChange?` | `((valueKey: string) => void) \| undefined` | 미기재 | 그릴 값을 바꿨을 때. |
| `props.chartMark?` | `"auto" \| PivotChartMark \| undefined` | 미기재 | 차트 종류 — "auto" 면 값 · 축에 맞게 추천 |
| `props.defaultChartMark?` | `"auto" \| PivotChartMark \| undefined` | `"auto"` | 처음 차트 종류. |
| `props.onChartMarkChange?` | `((mark: PivotChartMark \| "auto") => void) \| undefined` | 미기재 | 차트 종류를 바꿨을 때. |
| `props.chartX?` | `"rows" \| "columns" \| undefined` | 미기재 | 차트의 가로축 — 행 그룹("rows")과 열 그룹("columns") 중 하나 |
| `props.defaultChartX?` | `"rows" \| "columns" \| undefined` | `"rows"` | 처음 가로축. |
| `props.onChartXChange?` | `((x: "rows" \| "columns") => void) \| undefined` | 미기재 | 가로축을 바꿨을 때. |
| `props.output?` | `PivotOutputOptions \| undefined` | 미기재 | 전체 그룹 파일과 인쇄. 쪽을 받는 경우 조회 함수를 반드시 연결한다. |
| `props.fullscreen?` | `boolean \| undefined` | 미기재 | 결과 전체 화면 전환 |
| `props.exportable?` | `boolean \| undefined` | `false` | 결과 표의 CSV와 칸 선택 복사 단추를 보인다. |
| `props.layoutPicker?` | `boolean \| undefined` | `false` | 소계 위치, 축별 총계, 단계별 칸 나눔을 결과 위에서 바꾼다. |
| `props.showAsPicker?` | `boolean \| undefined` | `false` | 결과에서 선택한 값의 보기 방식을 바꾼다 |
| `props.title?` | `ReactNode` | 미기재 | 별도 머리 제목 — 생략하면 영역 이름으로만 "집계 결과"를 쓴다 |
| `props.actions?` | `ReactNode` | 미기재 | 머리 오른쪽(전환 앞)에 둘 것 — 내보내기 단추 등 |
| `props.renderLabel?` | `((item: { kind: "row" \| "column" \| "tick" \| "legend" \| "tooltip"; key: string; label: string; node?: PivotAxisNode; }) => ReactNode) \| undefined` | 미기재 | 표 머리와 차트 눈금 · 범례 · 툴팁에 같은 라벨을 그린다 |
| `props.formatValue?` | `((value: number) => string) \| undefined` | 미기재 | 표 · 차트 칸의 값 글 |
| `props.tableProps?` | `Omit<PivotTableProps, "pivot" \| "result" \| "valueKey"> \| undefined` | 미기재 | 표에 넘길 props(`pivot` · `valueKey` 빼고) |
| `props.paginationProps?` | `Omit<PaginationProps<unknown>, "table" \| "source" \| "unit"> \| undefined` | 미기재 | 그룹 페이지 넘김에 넘길 props — 일반 표의 `Pagination` 과 같다. 크기 후보 · 문구 · 이동 입력의 기본은 `KokoProvider defaults` |
| `props.chartProps?` | `Omit<PivotChartProps, "pivot" \| "valueKey" \| "plan" \| "mark" \| "x" \| "onSwap" \| "onResolvedMark"> \| undefined` | 미기재 | 차트에 넘길 props(`pivot` · `valueKey` 빼고) |
| `props.className?` | `string \| undefined` | 미기재 | 가장 바깥 요소에 더할 class. |

반환: `JSX.Element`

관련: [`PivotViewProps`](api-table-props.md#pivotviewprops)

### `PresetBar`

컴포넌트 · 값 · `packages/table/addons/PresetBar.tsx` · 안내: [프리셋 · URL · 기억 › 프리셋 — usePresets](guides/presets-url.md#프리셋--usepresets)

저장한 검색 조건(프리셋) 칩 막대 — 눌러 적용, 점 세 개로 덮어쓰기 · 이름 바꾸기 · 기본 · 지우기.

```ts
function PresetBar(props: PresetBarProps): JSX.Element
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `PresetBarProps` | 해당 없음 (필수) | 속성은 [`PresetBarProps`](api-table-props.md#presetbarprops) |
| `props.presets` | `Presets` | 해당 없음 (필수) | `usePresets` 의 결과. |
| `props.allowSave?` | `boolean \| undefined` | `true` | 지금 조건을 저장하는 단추를 둘지. |
| `props.allowManage?` | `boolean \| undefined` | `true` | 칩마다 덮어쓰기 · 이름 바꾸기 · 기본 · 지우기 메뉴를 둘지. |
| `props.scopes?` | `PresetScope[] \| undefined` | `["user", "shared"]` | 저장할 때 고를 수 있는 범위. |
| `props.canModify?` | `((preset: TablePreset) => boolean) \| undefined` | 미기재 | 그 프리셋을 고치거나 지울 수 있는지. 없으면 모두 고칠 수 있다. |
| `props.saveVariant?` | `"button" \| "icon" \| undefined` | `"icon"` | 저장 단추 모양 |
| `props.showDefaultMark?` | `boolean \| undefined` | `true` | 기본 프리셋 칩의 ★ 표시. 앱이 시작 조건을 따로 정해 ★ 가 뜻이 없을 때 끈다 |
| `props.messages?` | `Partial<PresetBarMessages> \| undefined` | 미기재 | 막대의 문구를 일부만 바꾼다. |
| `props.actions?` | `ReactNode` | 미기재 | 막대 끝에 놓을 단추. |
| `props.className?` | `string \| undefined` | 미기재 | 막대에 더할 class. |

반환: `JSX.Element`

관련: [`PresetBarProps`](api-table-props.md#presetbarprops)

### `RowEditActions`

컴포넌트 · `packages/table/content/EditFormDialog.tsx`

행 끝 '수정' · '삭제', row 방식 편집 중에는 '저장' · '취소' — 아이콘만 두지 않고 글자로 쓴다.

```ts
function RowEditActions<T extends RowData>(props: { row: Row<T> }): JSX.Element | null
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `{ row: Row<T> }` | 해당 없음 (필수) | 설명 미기재 |
| `props.row` | `Row<T>` | 해당 없음 (필수) | 설명 미기재 |

반환: `JSX.Element \| null`

### `SearchBar`

컴포넌트 · 값 · `packages/table/toolbar/SearchField.tsx` · 안내: [필터 구역 배치 › 화면의 다른 곳에 놓기 — TableRoot](guides/filter-layout.md#화면의-다른-곳에-놓기--tableroot)

검색 · 초기화 단추 줄. 단추 방식이면 고친 조건이 있을 때 검색 단추에 테두리를 더하고,
자동 방식이면 검색 단추 대신 안내 문구를 둔다.

```ts
function SearchBar<T extends RowData = RowData>(props: SearchBarProps<T>): JSX.Element
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `SearchBarProps<T>` | 해당 없음 (필수) | 속성은 [`SearchBarProps`](api-table-props.md#searchbarprops) |

반환: `JSX.Element`

관련: [`SearchBarProps`](api-table-props.md#searchbarprops)

### `SearchField`

컴포넌트 · 값 · `packages/table/toolbar/SearchField.tsx` · 안내: [필터 구역 배치 › 화면의 다른 곳에 놓기 — TableRoot](guides/filter-layout.md#화면의-다른-곳에-놓기--tableroot)

전역 검색 칸 — 모든 열에서 찾는다. 조회 대기 중이면 칸 끝에 도는 표시

```ts
function SearchField<T extends RowData>(props: SearchFieldProps<T>): JSX.Element
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `SearchFieldProps<T>` | 해당 없음 (필수) | 속성은 [`SearchFieldProps`](api-table-props.md#searchfieldprops) |

반환: `JSX.Element`

관련: [`SearchFieldProps`](api-table-props.md#searchfieldprops)

### `SelectionBar`

컴포넌트 · 값 · `packages/table/content/SelectionBar.tsx` · 안내: [KokoTable props › 위치 옮기기 — TableRoot](guides/table-screen.md#위치-옮기기--tableroot)

행을 고르면 표 위에 뜨는 막대 — 전체 선택 상자 · 선택 수 · 작업 · 해제.

```ts
function SelectionBar<T extends RowData>(props: SelectionBarProps<T>): JSX.Element | null
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `SelectionBarProps<T>` | 해당 없음 (필수) | 속성은 [`SelectionBarProps`](api-table-props.md#selectionbarprops) |
| `props.renderActions?` | `((selectedRows: T[]) => ReactNode) \| undefined` | 미기재 | 선택한 행을 받아 작업 단추를 그린다 |
| `props.children?` | `ReactNode` | 미기재 | 작업 단추 뒤에 더 놓을 것. |
| `props.actionsAlign?` | `"start" \| "end" \| undefined` | `"start"` | 작업 단추 자리 |
| `props.className?` | `string \| undefined` | 미기재 | 막대에 더할 class. |
| `props.keepMounted?` | `boolean \| undefined` | 미기재 | 선택이 없을 때도 작업 부품의 상태를 유지한다. |
| `props.showDeselect?` | `boolean \| undefined` | `true` | 오른쪽 끝 "해제" 단추를 그릴지 (기본 `true`) — 끄면 부분 선택의 체크 상자가 해제로 바뀐다. |

반환: `JSX.Element \| null`

관련: [`SelectionBarProps`](api-table-props.md#selectionbarprops)

### `ShareMenu`

컴포넌트 · 값 · `packages/table/addons/ShareMenu.tsx` · 안내: [애드온 › 표에 넣기](guides/addons.md#표에-넣기)

지금 검색 조건이 담긴 주소를 복사한다 — 클립보드가 막히면 주소를 창에 띄워 직접 복사하게 한다.

```ts
function ShareMenu(props: ShareMenuProps): JSX.Element
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `ShareMenuProps` | 해당 없음 (필수) | 속성은 [`ShareMenuProps`](api-table-props.md#sharemenuprops) |
| `props.variant?` | `"button" \| "icon" \| undefined` | `"icon"` | 아이콘만 둘지 글자도 붙일지. |
| `props.className?` | `string \| undefined` | 미기재 | 단추에 더할 class. |

반환: `JSX.Element`

관련: [`ShareMenuProps`](api-table-props.md#sharemenuprops)

### `SideFilterLayout`

컴포넌트 · 값 · `packages/table/TableLayout.tsx` · 안내: [필터 구역 배치 › 화면의 다른 곳에 놓기 — TableRoot](guides/filter-layout.md#화면의-다른-곳에-놓기--tableroot)

필터를 옆 패널로 뺀다 — 접으면 세로 탭, 좁은 화면에서는 가로 막대.

```ts
function SideFilterLayout(props: SideFilterLayoutProps): JSX.Element
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `SideFilterLayoutProps` | 해당 없음 (필수) | 속성은 [`SideFilterLayoutProps`](api-table-props.md#sidefilterlayoutprops) |

반환: `JSX.Element`

관련: [`SideFilterLayoutProps`](api-table-props.md#sidefilterlayoutprops)

### `SortControl`

컴포넌트 · 값 · `packages/table/content/SortControl.tsx` · 안내: [정렬 › 헤더 없는 화면 — SortControl](guides/sorting.md#헤더-없는-화면--sortcontrol)

표 헤더와 같은 정렬 원천으로 카드·차트의 정렬 기준과 순서를 조작한다.

```ts
function SortControl<T extends RowData>(props: SortControlProps<T>): JSX.Element
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `SortControlProps<T>` | 해당 없음 (필수) | 속성은 [`SortControlProps`](api-table-props.md#sortcontrolprops) |

반환: `JSX.Element`

관련: [`SortControlProps`](api-table-props.md#sortcontrolprops)

### `TableContent`

컴포넌트 · 값 · `packages/table/content/TableContent.tsx` · 안내: [모양 바꾸기 › 앱의 모든 표에 적용하기](guides/shapes.md#앱의-모든-표에-적용하기)

표 본문

```ts
function TableContent<T extends RowData>(props: TableContentProps<T>): JSX.Element
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `TableContentProps<T>` | 해당 없음 (필수) | 속성은 [`TableContentProps`](api-table-props.md#tablecontentprops) |

반환: `JSX.Element`

관련: [`TableContentProps`](api-table-props.md#tablecontentprops)

### `TableRoot`

컴포넌트 · `packages/table/TableRoot.tsx` · 안내: [KokoTable props › 위치 옮기기 — TableRoot](guides/table-screen.md#위치-옮기기--tableroot)

부품을 원하는 자리에 놓는 표 — 안의 부품이 prop 없이 이 표를 쓴다. 넘긴 prop 이 이긴다.

```tsx
<TableRoot options={{ key: "orders", columns, rows: orders }}>
  <aside><FilterArea /></aside>
  <main><TableContent /><Pagination /></main>
</TableRoot>
```

기본 props 를 받는 부품: `FilterArea` · `TableContent` · `Pagination` · `SelectionBar` · `GroupingBar` ·
`GroupingSettingsButton` · `FormulaColumnSection`(식 열 구역) · `ColumnVisibilityMenu` · `AppliedFiltersButton` · `FilterModalButton` · `SortControl` ·
`CardContent` · `ExportButtons` · `ShareMenu` · `SearchField` · `SearchBar`. 표 자체는 `useTableRoot()` 로 읽는다.
완성 화면이 필요하면 `KokoTable` 을 쓴다 — `KokoTable` 도 자기 표로 Root 문맥을 깔아(바깥 Root 의 표가 아니다) 그 안의 부품은 props 없이 놓인다.

```ts
function TableRoot<T extends RowData>(props: TableRootProps<T>): JSX.Element
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `TableRootProps<T>` | 해당 없음 (필수) | 속성은 [`TableRootProps`](api-table-props.md#tablerootprops) |

반환: `JSX.Element`

관련: [`TableRootProps`](api-table-props.md#tablerootprops)

### `TopFilterLayout`

컴포넌트 · 값 · `packages/table/TableLayout.tsx` · 안내: [필터 구역 배치 › 화면의 다른 곳에 놓기 — TableRoot](guides/filter-layout.md#화면의-다른-곳에-놓기--tableroot)

필터 / 본문 / 쪽 나눔을 세로로 쌓는다. `collapsible` 이면 필터 틀 머리를 눌러 접는다.

```ts
function TopFilterLayout(props: TopFilterLayoutProps): JSX.Element
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `TopFilterLayoutProps` | 해당 없음 (필수) | 속성은 [`TopFilterLayoutProps`](api-table-props.md#topfilterlayoutprops) |

반환: `JSX.Element`

관련: [`TopFilterLayoutProps`](api-table-props.md#topfilterlayoutprops)
