# API 참조 — `kokotable/table/virtual`

`kokotable/table/virtual`에서 가져오는 이름 6개를 이름마다 한 절씩 적었습니다. 절마다 시그니처, 인자, 반환값, 속성이 있습니다. 이름과 한 줄 설명만 훑으려면 [API 목록](api.md#kokotabletablevirtual)을 보세요.

행이 많은 표를 가상화해 그리는 표 화면입니다. 안내: [페이지 · 가상화](guides/pagination-virtualization.md).

**읽는 법.** 타입은 소스에 적힌 그대로 옮겨 제네릭과 overload가 남아 있고, 상속한 속성은 이 타입에 적용된 타입 인자로 보입니다. 기본값 칸에 값이 있으면 JSDoc `@default`나 인자 초깃값입니다. `없음`은 기본값이 없다고 적힌 것, `미기재`는 기본 동작이 문서에 없는 것, `해당 없음 (필수)`는 꼭 넘겨야 하는 속성·인자입니다. Provider나 앱 기본값을 주면 여기 적힌 내장값보다 그 값이 먼저입니다.

하려는 일에서 출발하려면 [작업별 핵심 API](api.md#작업별-핵심-api)를 보세요. 다른 진입점에서 먼저 내보낸 이름은 그 진입점의 절로 연결합니다. 이 글은 `npm run api:surface`가 코드의 타입과 JSDoc에서 만들므로, 고칠 내용은 소스의 JSDoc에 적습니다.

## 전체 참조

### `VirtualKokoTable`

컴포넌트 · 값 · `packages/renderers/core/src/view/virtual/VirtualKokoTable.tsx` · 안내: [페이지 · 가상화 › 가상화 — VirtualKokoTable](guides/pagination-virtualization.md#가상화--virtualkokotable)

긴 목록용 표 — 보이는 줄(과 열)만 그린다(@tanstack/react-virtual).
`KokoTable` 과 따로 둔 것은 가상 스크롤을 쓰지 않는 앱에 react-virtual 을 들이지 않으려는 것이다.

```tsx
<VirtualKokoTable table={table} maxHeight={600} />
```

```ts
function VirtualKokoTable<T extends RowData = Record<string, unknown>>(props: VirtualKokoTableProps<T>): JSX.Element
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `VirtualKokoTableProps<T>` | 해당 없음 (필수) | 속성은 [`VirtualKokoTableProps`](api-table-virtual.md#virtualkokotableprops) |
| `props.maxHeight?` | `string \| number \| undefined` | 미기재 | 스크롤 상자 높이 — 가상 스크롤에 필요하다. 없으면 `contentProps.maxHeight` → 높이 채우기 → Provider `maxHeight` → 520 |
| `props.estimateRowHeight?` | `number \| undefined` | 미기재 | 가상 스크롤 계산에 쓰는 예상 행 높이(px). 기본 37 |
| `props.overscan?` | `number \| undefined` | 미기재 | 화면 밖 앞뒤에 미리 그릴 행 수. 기본 8 |
| `props.virtualizeColumns?` | `boolean \| { overscan?: number; } \| undefined` | 미기재 | 열도 보이는 것만 그린다 — 열이 아주 많을 때. 기본 false |

반환: `JSX.Element`

관련: [`VirtualKokoTableProps`](api-table-virtual.md#virtualkokotableprops)

### `VirtualKokoTableProps`

타입 · `packages/renderers/core/src/view/virtual/VirtualKokoTable.tsx`

`VirtualKokoTable` 의 props — `KokoTable` 과 같고 가상 스크롤 props 를 더한다.

```ts
type VirtualKokoTableProps<T extends RowData> = KokoTableProps<T> & VirtualKokoTableOptions;
```

관련: [`KokoTableProps`](api-table-props.md#kokotableprops)

### `VirtualPivotTable`

컴포넌트 · 값 · `packages/renderers/core/src/view/virtual/VirtualPivotTable.tsx` · 안내: [페이지 · 가상화 › 피벗 표](guides/pagination-virtualization.md#피벗-표)

줄이 많은 피벗 — 일반 표와 같은 가상 본문으로 보이는 줄만 그린다.

```ts
function VirtualPivotTable(props: VirtualPivotTableProps): JSX.Element
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `VirtualPivotTableProps` | 해당 없음 (필수) | 속성은 [`VirtualPivotTableProps`](api-table-virtual.md#virtualpivottableprops) |
| `props.virtualize?` | `boolean \| VirtualizeOptions \| undefined` | `true` | 보이는 줄만 그릴지, 또는 그 세부 설정. |

반환: `JSX.Element`

관련: [`VirtualPivotTableProps`](api-table-virtual.md#virtualpivottableprops)

### `VirtualPivotTableProps`

타입 · `packages/renderers/core/src/view/virtual/VirtualPivotTable.tsx`

피벗의 가상 행 범위와 높이 설정.

```ts
interface VirtualPivotTableProps extends PivotTableProps
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `virtualize?` | `boolean \| VirtualizeOptions` | `true` | 보이는 줄만 그릴지, 또는 그 세부 설정. |
| `maxHeight` | `number \| string` | 해당 없음 (필수) | 표 상자의 높이 — 정해져 있어야 보이는 줄을 가릴 수 있다. |
| `rowBatchSize?` | `number` | 미기재 | 효과가 없다 — 보이는 줄만 그리므로 나눠 그리지 않는다. |
| `pivot?` | `PivotState \| undefined` | 미기재 | `usePivot` 의 결과 그대로 — `<PivotTable pivot={pivot} />`. 표(`<KokoTable table={table} />`)와 같은 꼴이다. 세는 중 · 오류와 '다시 시도', 단계가 둘 이상인 축의 깊이 고르기와 빵 부스러기("전체 › 서울"), 머리를 눌러 들어가기, 칸 조건(`onCellClick` 의 `filter`)을 피벗이 맡는다. |
| `result?` | `PivotResult \| undefined` | 미기재 | 이미 센 교차표 — 배열을 `runClientPivot` 으로 센 것처럼 `usePivot` 없이 그릴 때. `pivot` 을 주면 쓰지 않는다 |
| `valueKey?` | `string \| undefined` | 미기재 | 칸에 보일 값 열 — 없으면 결과의 첫 값 |
| `showAllValues?` | `boolean \| undefined` | 미기재 | 각 열 아래에 모든 값을 나란히 표시한다. |
| `sortable?` | `boolean \| undefined` | 미기재 | 열 머리를 눌러 행을 세운다. 없으면 `defaults.features.sort`. |
| `spec?` | `PivotSpec \| undefined` | 미기재 | 결과를 계산한 명세와, 머리에서 바꾼 정렬 · 열 순서 · 조건을 받는 함수. `pivot` 을 주면 그 안의 명세를 쓰므로 주지 않아도 된다. 둘 다 주면 이것이 이긴다. |
| `onSpecChange?` | `((next: PivotSpec) => void) \| undefined` | 미기재 | 헤더에서 정렬 · 열 순서 · 조건을 바꿨을 때 새 명세를 받는다. |
| `columnDrag?` | `boolean \| undefined` | 미기재 | 머리를 끌어 같은 부모 아래의 열을 옮긴다. 없으면 `defaults.features.columnDrag`. |
| `resizable?` | `boolean \| undefined` | 미기재 | 머리 가장자리를 끌어 폭을 바꾼다. 없으면 `defaults.features.columnResize`. |
| `renderHeaderActions?` | `((context: PivotHeaderContext) => ReactNode) \| undefined` | 미기재 | 값 머리의 메뉴 단추 앞에 앱의 단추를 둔다. |
| `renderLabel?` | `((item: { kind: "row" \| "column" \| "tick" \| "legend" \| "tooltip"; key: string; label: string; node?: PivotAxisNode; }) => ReactNode) \| undefined` | 미기재 | 표 머리와 차트의 라벨. 표에서는 원래 축 노드도 넘긴다. |
| `valueLabels?` | `Record<string, string> \| undefined` | 미기재 | 값 키 → 화면에 보일 이름. |
| `formatValue?` | `((value: unknown, ctx: PivotFormatContext) => string) \| undefined` | 미기재 | 셀의 값 글을 직접 만든다. |
| `showTotal?` | `boolean \| undefined` | 미기재 | 행 합계 열과 열 합계 줄을 함께 켜고 끈다. `showRowTotal` · `showColumnTotal` 이 우선한다. |
| `rowLabels?` | `readonly string[] \| undefined` | 미기재 | 칸 나눔 머리 이름. 없으면 피벗의 단계 이름을 쓴다. |
| `collapsed?` | `ReadonlySet<string> \| undefined` | 미기재 | 접은 행의 키 — 주면 앱이 정한다. |
| `onCollapsedChange?` | `((next: ReadonlySet<string>) => void) \| undefined` | 미기재 | 행을 접거나 폈을 때. |
| `corner?` | `ReactNode` | 미기재 | 왼쪽 위 모서리 칸 |
| `totalLabel?` | `string \| undefined` | 미기재 | 합계 줄과 합계 열의 이름. |
| `className?` | `string \| undefined` | 미기재 | 표 상자에 더할 class. |
| `components?` | `Partial<Pick<RendererComponents, "Button" \| "Cell" \| "Table" \| "HeaderCell" \| "Row">> \| undefined` | 미기재 | 이 피벗에서만 바꿀 표, 행, 칸, 열 머리, 접기 단추. |
| `pivotStyles?` | `Partial<Record<"cell" \| "row" \| "headerCell" \| "totalRow", RendererStyleRule<unknown>>> \| undefined` | 미기재 | 이 피벗에서만 바꿀 자리별 모양. |
| `slotProps?` | `Partial<Record<"cell" \| "row" \| "headerCell" \| "totalRow", RendererAppearance>> \| undefined` | 미기재 | 피벗의 자리마다 더할 속성. |
| `onCellClick?` | `((cell: PivotCellClick) => void) \| undefined` | 미기재 | 칸을 누를 때 — 행(합계 줄이면 `null`) · 열 leaf 키(합계 열이면 `null`) · 값, 그리고 `pivot` 을 줬으면 그 칸의 원본 행 조건 `filter`(`filterStages`, 표의 지금 조건 뒤에 건다). 주면 칸이 단추가 된다. |
| `copySelection?` | `ReadonlySet<string> \| undefined` | 미기재 | 복사할 칸의 키 집합. [행 키, 열 키, 값 키]를 JSON 문자열로 쓰며 합계의 축 키는 null이다. |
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

관련: [`PivotTableProps`](api-table-props.md#pivottableprops) · [`PivotState`](api-kokotable.md#pivotstate) · [`PivotResult`](api-kokotable.md#pivotresult) · [`PivotSpec`](api-kokotable.md#pivotspec) · [`PivotHeaderContext`](api-table-props.md#pivotheadercontext) · [`PivotAxisNode`](api-kokotable.md#pivotaxisnode) · [`PivotFormatContext`](api-renderers-core.md#pivotformatcontext) · [`RendererComponents`](api-renderers-core.md#renderercomponents) · [`RendererAppearance`](api-renderers-core.md#rendererappearance) · [`PivotCellClick`](api-table-props.md#pivotcellclick) · [`Density`](api-renderers-core.md#density) · [`ColumnMenuItemsFn`](api-renderers-core.md#columnmenuitemsfn)

### `VirtualTableContent`

컴포넌트 · 값 · `packages/renderers/core/src/view/virtual/VirtualTableContent.tsx` · 안내: [페이지 · 가상화 › 가상화 — VirtualKokoTable](guides/pagination-virtualization.md#가상화--virtualkokotable)

보이는 행과 열만 계산하여 긴 목록의 본문을 그린다.

```ts
function VirtualTableContent<T extends RowData>(props: VirtualTableContentProps<T>): JSX.Element
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `props` | `VirtualTableContentProps<T>` | 해당 없음 (필수) | 속성은 [`VirtualTableContentProps`](api-table-virtual.md#virtualtablecontentprops) |
| `props.virtualize?` | `boolean \| VirtualizeOptions \| undefined` | `true` | 보이는 행만 그릴지, 또는 그 세부 설정. |
| `props.virtualizeColumns?` | `boolean \| VirtualizeColumnsOptions \| undefined` | `false` | 보이는 열만 그릴지, 또는 그 세부 설정. |

반환: `JSX.Element`

관련: [`VirtualTableContentProps`](api-table-virtual.md#virtualtablecontentprops)

### `VirtualTableContentProps`

타입 · `packages/renderers/core/src/view/virtual/VirtualTableContent.tsx`

가상화한 본문의 높이와 행·열 범위 설정.

```ts
interface VirtualTableContentProps<T extends RowData> extends TableContentProps<T>
```

| 속성 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `virtualize?` | `boolean \| VirtualizeOptions` | `true` | 보이는 행만 그릴지, 또는 그 세부 설정. |
| `virtualizeColumns?` | `boolean \| VirtualizeColumnsOptions` | `false` | 보이는 열만 그릴지, 또는 그 세부 설정. |
| `maxHeight` | `number \| string` | 해당 없음 (필수) | 스크롤 상자 높이 — 가상화는 높이가 정해진 상자 안에서만 뜻이 있다 |
| `table` | `Table<T>` | 해당 없음 (필수) | 그릴 표 — `useKokoTable` 이 준 표 객체를 넘기면 본문 연결(행 상태 · 정렬 · 편집)을 그 표에서 만든다. TanStack 표도 받는다 |
| `emptyMessage?` | `ReactNode` | 미기재 | 조건에 맞는 행이 없을 때의 문구. 없으면 `labels.ui.empty`. |
| `renderEmpty?` | `(() => ReactNode) \| undefined` | 미기재 | 행이 없을 때의 자리를 직접 그린다. `emptyMessage` 보다 먼저 쓴다. |
| `skeletonRows?` | `number \| undefined` | 미기재 | 첫 조회를 기다리는 동안 그릴 빈 줄 수. |
| `renderError?` | `((error: Error \| undefined, retry: () => void) => ReactNode) \| undefined` | 미기재 | 조회 실패 자리를 직접 그린다. 두 번째 값을 부르면 다시 조회한다. |
| `dense?` | `boolean \| undefined` | `true` | `density` 를 정하지 않았을 때 셀 여백을 줄일지. |
| `fillHeight?` | `boolean \| undefined` | 미기재 | 바깥 자리의 높이를 채우고 그 안에서 스크롤한다 |
| `stickyHeader?` | `boolean \| undefined` | `true` | 표 안에서 스크롤해도 헤더를 위에 붙여 둘지. |
| `colgroup?` | `boolean \| undefined` | `false` | 열 너비를 `<colgroup>` 으로 정할지. 행이 아주 많을 때 폭 조절이 가벼워진다. |
| `cellOverflow?` | `"hidden" \| "visible" \| undefined` | `"visible"` | 셀보다 긴 내용을 그대로 둘지(`"visible"`) 자를지(`"hidden"`). |
| `resizeHandleVisibility?` | `"always" \| "hover" \| undefined` | `"hover"` | 열 너비 손잡이를 헤더에 마우스를 올렸을 때만 보일지, 늘 보일지. |
| `groupBoundary?` | `string \| boolean \| undefined` | `false` | 공통 헤더로 묶은 열 사이에 세로선을 그을지. CSS 색을 주면 그 색으로 긋는다. |
| `dimWhileLoading?` | `boolean \| "request" \| undefined` | `false` | 다시 조회하는 동안 표를 흐릴지. `"request"` 면 조건이 바뀐 조회에서만 흐린다. |
| `getRowProps?` | `((row: Row<T>, table: Table<T>) => RowProps \| undefined) \| undefined` | 미기재 | 행(`<tr>`)마다 더할 속성. |
| `renderDetailPanel?` | `((row: Row<T>, table: Table<T>) => ReactNode) \| undefined` | 미기재 | 펼친 행 아래에 그릴 내용. 표 옵션 `detail` 을 주면 그것이 들어온다. |
| `getDetailPanelProps?` | `((row: Row<T>, table: Table<T>) => DetailPanelProps \| undefined) \| undefined` | 미기재 | 상세 패널의 행과 셀에 더할 속성. |
| `detailPanelBackground?` | `string \| undefined` | `"background.default"` | 상세 패널의 배경 — 키트의 바탕색(`"background.default"` · `"background.paper"`) 또는 CSS 색. |
| `renderEditDialog?` | `((row: Row<T>, close: () => void) => ReactNode) \| undefined` | 미기재 | `mode: "modal"` 의 편집 창을 직접 그린다. `close` 를 부르면 닫힌다. |
| `EditCellComponent?` | `ComponentType<CellEditorProps<T>> \| undefined` | 미기재 | 칸 편집기를 바꿔 끼운다 |
| `fieldErrors?` | `FieldErrors` | 미기재 | 셀마다 보일 오류. 표 옵션 `cellErrors` 를 주면 그것이 들어온다. |
| `onNavigate?` | `((href: string, row: T, event: MouseEvent<HTMLAnchorElement>) => void) \| undefined` | 미기재 | 링크 셀을 눌렀을 때 — 앱의 라우터로 보낼 때 쓴다. |
| `columnMenuItems?` | `ColumnMenuItemsFn<T> \| undefined` | 미기재 | 헤더 메뉴의 항목을 더하거나 뺀다. |
| `onOpenFilter?` | `((column: Column<T, unknown>, table: Table<T>) => void) \| undefined` | 미기재 | 헤더 메뉴의 '필터 열기' 를 눌렀을 때. |
| `renderHeader?` | `((ctx: RenderHeaderContext<T>) => ReactNode) \| undefined` | 미기재 | 헤더 이름 자리를 직접 그린다. |
| `rowMenuItems?` | `RowMenuItemsFn<T> \| undefined` | 미기재 | 행의 우클릭 메뉴 항목을 더하거나 뺀다. |
| `grouping?` | `string[] \| undefined` | 미기재 | 묶은 열 ID. 없으면 표의 상태를 따른다. |
| `groupRowLayout?` | `GroupRowLayout \| undefined` | `"columns"` | 그룹 행의 배치 — 열마다 셀을 나누거나(`"columns"`) 한 셀에 모은다(`"inline"`). |
| `groupRowHeight?` | `number \| undefined` | 미기재 | 그룹 행의 높이(px). 없으면 내용에 맞춘다. |
| `groupCount?` | `GroupCountDisplay \| undefined` | `"always"` | 그룹 이름 옆의 건수 — 늘(`"always"`), 여럿일 때만(`"multiple"`), 없음(`"never"`). |
| `groupedLeafCells?` | `"show" \| "hide" \| undefined` | `"show"` | 묶은 열의 값을 안쪽 행에도 보일지. |
| `renderGroupValue?` | `((ctx: { node: GroupTreeNode<T>; column: Column<T, unknown> \| undefined; label: ReactNode; depth: number; }) => ReactNode) \| undefined` | 미기재 | 그룹 이름 자리를 직접 그린다. |
| `aggregateSelection?` | `Record<string, AggFnKey> \| undefined` | 미기재 | 열마다 보일 집계 함수를 앱이 정한다. 없으면 표가 기억한다. |
| `onAggregateSelectionChange?` | `((columnId: string, fn: AggFnKey) => void) \| undefined` | 미기재 | 사용자가 그룹 행에서 집계 함수를 바꿨을 때. |
| `headerCellProps?` | `((header: Header<T, unknown>, table: Table<T>) => ThHTMLAttributes<HTMLTableCellElement> \| undefined) \| undefined` | 미기재 | 헤더 칸(`<th>`)마다 더할 속성 — 헤더와 표를 받아 돌려준다 |
| `slotProps?` | `KokoTableSlotProps<T> \| undefined` | 미기재 | 표의 자리마다 더할 속성. |
| `className?` | `string \| undefined` | 미기재 | 스크롤 상자(`koko-table`)에 덧붙일 class |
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

관련: [`TableContentProps`](api-table-props.md#tablecontentprops) · [`CellEditorProps`](api-renderers-core.md#celleditorprops) · [`FieldErrors`](api-engine.md#fielderrors) · [`ColumnMenuItemsFn`](api-renderers-core.md#columnmenuitemsfn) · [`RenderHeaderContext`](api-renderers-core.md#renderheadercontext) · [`RowMenuItemsFn`](api-renderers-core.md#rowmenuitemsfn) · [`GroupRowLayout`](api-renderers-core.md#grouprowlayout) · [`GroupCountDisplay`](api-renderers-core.md#groupcountdisplay) · [`GroupTreeNode`](api-engine.md#grouptreenode) · [`AggFnKey`](api-engine.md#aggfnkey) · [`KokoTableSlotProps`](api-table-props.md#kokotableslotprops) · [`SortSource`](api-engine.md#sortsource)
