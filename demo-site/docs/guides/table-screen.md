# KokoTable props

`KokoTable`은 툴바, 필터, 본문, 페이지 이동을 한 번에 그리는 컴포넌트입니다. 이 글은 **표 하나의 화면 구성**을 바꾸는 방법을 설명합니다. 앱의 모든 표를 바꾸거나 화면을 더 크게 바꾸려면 [어디까지 바꿀지 고르기](../customization.md#어디까지-바꿀지-고르기)를 먼저 보세요.

```tsx no-check
<KokoTable table={table} title="주문" density="compact" searchPlacement="toolbar"
  toolbarRight={<ExportButtons />} paginationProps={{ pageSizeOptions: [30, 100] }} />
```

`table`은 [`useKokoTable`](../concepts.md)이 돌려준 표 객체입니다. 데이터와 열은 거기서 정하고, 여기서는 배치와 모양만 정합니다.

<!-- example: table-screen/features -->

**해 볼 것**

1. **상태** 헤더의 메뉴를 열고 **그룹 기준에 추가**를 누르세요. 상태별 금액 합계가 나옵니다.
2. **헤더 메뉴**를 끄세요. 헤더의 메뉴 버튼만 사라지고 그룹과 합계는 그대로입니다.

<a id="레이아웃--layoutprops"></a>
<a id="툴바-구성하기"></a>
<a id="필터와-검색창-배치하기"></a>
<a id="본문과-쪽-막대-설정하기"></a>

## props

**툴바**

| 속성 | 하는 일 |
|---|---|
| `title` | 표의 제목입니다. |
| `toolbarLeft` · `toolbarRight` | 툴바의 왼쪽과 오른쪽에 버튼 같은 내용을 넣습니다. 오른쪽에 넣은 내용 뒤에는 추가 버튼([새 행 추가](editing.md)를 켠 표), 적용 조건 버튼, 열 표시 메뉴가 차례로 붙습니다. |

**필터와 검색**

| 속성 | 하는 일 |
|---|---|
| `layout` | 필터를 표의 위(`"top"`, 기본값)나 옆(`"side"`)에 놓습니다. |
| `layoutProps` | 필터 구역의 접기, 너비, 높이를 정합니다([필터 구역 배치](filter-layout.md)). |
| `filterProps` | 필터를 놓는 방법입니다. `gridCols`는 필터 구역의 너비마다 한 줄에 놓을 개수입니다. 예: `{ xs: 1, sm: 2, lg: 4 }` |
| `searchPlacement` | 검색창을 필터 옆 검색 막대(`"searchBar"`, 기본값)나 툴바(`"toolbar"`)에 놓습니다. |

**본문과 페이지 이동**

| 속성 | 하는 일 |
|---|---|
| `density` | 셀 여백과 간격입니다. `"compact"`, `"comfortable"`, `"spacious"` 중에서 고릅니다. 적지 않으면 앱과 화면 키트의 기본값을 씁니다. |
| `groupedColumnMode` | 묶은 열을 본문에서 숨기거나(`"remove"`, 기본값) 맨 앞으로 옮기거나(`"reorder"`) 그대로 둡니다(`false`). |
| `showEmptyGroupingBar` | 묶기 전에도 그룹 표시줄을 보여 줍니다. 기본값은 `false`입니다. |
| `contentProps` | 본문의 세부 설정입니다. 아래 표에 있습니다. |
| `paginationProps` | 페이지 이동의 세부 설정입니다. `pageSizeOptions`는 페이지 크기 목록, `showTotal`은 전체 건수, `showEdges`는 처음과 끝으로 가는 버튼입니다. `showTotal`과 `showEdges`는 기본으로 켜져 있습니다. 페이지 크기를 바꾸지 못하게 하려면 `pageSizeOptions`에 처음 페이지 크기와 같은 값 하나만 넣으세요. 처음 크기와 지금 크기는 목록에 항상 들어갑니다. |
| `selectionBarProps` | 행을 선택하면 나오는 막대의 설정입니다. `actionsAlign: "end"`는 작업 버튼을 오른쪽에 놓고, `keepMounted`는 선택한 행이 없어도 막대를 남깁니다. |

**모양과 문구**

| 속성 | 하는 일 |
|---|---|
| `styles` · `classNames` · `slotProps` · `className` | 이 표의 스타일입니다([테마](../theming.md)). |
| `components` | 이 표의 컴포넌트를 바꿉니다([아래](#구역-바꾸기--kokoregionprops)). |
| `filterInputs` · `filterKinds` | 이 표의 필터 입력칸을 바꿉니다([입력칸을 고르는 순서](headless.md#필터-입력기-고르기)). |
| `labels` · `locale` | 이 표의 문구입니다([문구](../customization.md#문구)). |

`contentProps`에 자주 쓰는 값입니다.

| 이름 | 뜻 |
|---|---|
| `maxHeight` | 본문의 최대 높이. 넘치는 행은 본문 안에서 스크롤합니다. |
| `cellAlign` | 맞춤을 따로 정하지 않은 셀의 맞춤. `"left"` · `"center"` · `"right"` |
| `emptyMessage` | 결과가 없을 때의 문구 |
| `stickyHeader` · `skeletonRows` | 헤더 고정 · 처음 불러올 때 보여 줄 빈 행 수 |
| `columnMenuItems` · `rowMenuItems` | 이 표의 열 메뉴와 행 메뉴([메뉴 · 행 작업](menus.md)) |

타입 전체는 [`KokoTableProps`](../api-table-props.md#kokotableprops)에 있습니다.

## 기능 켜고 끄기 — `features`

메뉴나 검색창을 없애려면 `KokoTable`이 아니라 `useKokoTable`의 `features`를 바꿉니다. `group`만 처음부터 꺼져 있고 나머지는 켜져 있습니다.

```tsx no-check
const table = useKokoTable({ rows: orders, columns, features: { group: true, columnDrag: false } });
```

| 이름 | 끄면 없어지는 것 |
|---|---|
| `sort` · `multiSort` | 헤더를 눌러 정렬하기 · 여러 열로 정렬하기 |
| `filters` · `search` | 열 필터 · 검색창 |
| `appliedFilters` | 적용 조건 버튼 |
| `page` | 페이지 이동 |
| `group` | 그룹 도구([그룹핑](grouping.md)) |
| `columnMenu` · `columnVisibility` | 헤더의 열 메뉴 · 열 표시 메뉴 |
| `columnDrag` · `columnResize` | 열을 끌어 옮기기 · 열 너비 바꾸기 |

끄는 것은 사용자가 쓰는 도구입니다. `initial`로 정한 처음 정렬이나 그룹은 그대로 적용됩니다.

<a id="행-동작-설정하기"></a>

### 행 번호, 선택, 펼침, 작업

행에 붙는 기능도 `useKokoTable`의 옵션입니다. `rowNumbers`, `select`, `detail`, `rowActions`를 적으면 열이 하나씩 생깁니다. 자세한 사용법은 [행 다루기](rows.md)에 있습니다.

<!-- example: table-screen/rows -->

**해 볼 것**

1. 행 앞의 펼침 버튼을 누르세요. 주문한 품목이 나옵니다.
2. **작업 열 위치**를 **앞쪽**으로 바꾸세요. 작업 버튼이 있는 열이 맨 앞으로 옵니다.

## 구역 바꾸기 — `KokoRegionProps`

필터나 본문처럼 큰 구역 하나를 앱의 컴포넌트로 바꿉니다. `components`에 구역의 이름과 새 컴포넌트를 적으세요. 새 컴포넌트는 원래 컴포넌트를 `Default`로 받으므로 앞뒤에 내용을 덧붙일 수도 있습니다.

아래 코드는 필터 앞에 버튼을 하나 넣고, 결과가 없을 때의 문구를 바꿉니다.

```tsx check
import { FilterModalButton, KokoTable, type KokoRegionProps, type KokoTableInstance } from "kokotable/table";

function Filters({ Default, ...props }: KokoRegionProps<"FilterArea">) {
  return <><FilterModalButton /><Default {...props} /></>;
}

export function Orders({ table }: { table: KokoTableInstance<object> }) {
  return <KokoTable table={table} components={{ FilterArea: Filters, EmptyState: () => <p>주문이 없습니다</p> }} />;
}
```

| 이름 | 바뀌는 구역 |
|---|---|
| `FilterArea` | 필터 |
| `SearchBar` | 검색창, 검색 버튼, 초기화 버튼이 있는 막대 |
| `TableContent` | 본문. 선택 막대와 그룹 표시줄은 그 위에 남습니다. |
| `Pagination` | 페이지 이동 |
| `GroupingBar` | 그룹 표시줄 |

- 새 컴포넌트는 `Filters`처럼 다른 컴포넌트의 밖에 만드세요. 안에서 만들면 렌더링할 때마다 새로 생겨 입력하던 내용이 사라집니다.
- 새 컴포넌트 안에서 표 객체가 필요하면 `useTableRoot()`를 호출하세요.
- 빈 표 안내나 입력칸처럼 작은 컴포넌트의 이름은 [컴포넌트 바꾸기](../customization.md#부품-바꾸기--components)에 있습니다. 이 컴포넌트들은 `Default`를 받지 않습니다.
- 앱의 모든 표에서 구역을 바꾸려면 [렌더러의 `parts`](../customization.md#부품-하나-바꾸기)에 같은 이름으로 적으세요.

<a id="자리-옮기기--tableroot"></a>

## 위치 옮기기 — `TableRoot`

구역의 위치를 직접 정하려면 `KokoTable` 대신 `TableRoot`를 쓰고, 그 안에 필요한 컴포넌트만 놓습니다.

```tsx no-check
<TableRoot table={table}>
  <aside><FilterArea /><SearchBar /></aside>
  <main><TableContent /><Pagination /></main>
</TableRoot>
```

<!-- example: table-screen/root-parts -->

**해 볼 것**

1. 왼쪽 필터에서 상태를 고르세요. 표를 따로 넘기지 않아도 본문이 함께 바뀝니다.
2. **페이지 막대**를 끄세요. 페이지 이동만 사라집니다.

<a id="부품에서-표-객체-읽기"></a>

`TableRoot` 안에 놓을 수 있는 컴포넌트입니다. 모두 `kokotable/table`에서 가져옵니다.

| 용도 | 컴포넌트 |
|---|---|
| 필터와 검색 | `FilterArea`, `SearchBar`, `SearchField`, `AppliedFiltersButton`, `FilterModalButton` |
| 본문 | `TableContent`, [`CardContent`](shapes.md), `Pagination` |
| 선택과 그룹 | `SelectionBar`, `GroupingBar`, `GroupingSettingsButton` |
| 열과 정렬 | `ColumnVisibilityMenu`, `SortControl`, `FormulaColumnSection` |
| 내보내기와 공유 | `ExportButtons`, `ShareMenu`([애드온](addons.md)) |
| 배치 틀 | `TopFilterLayout`(필터를 위에), `SideFilterLayout`(필터를 옆에) |

- 안에 있는 컴포넌트는 같은 표를 씁니다. 속성을 직접 적으면 그 값이 우선합니다.
- `TableRoot` 밖에서 쓸 때는 `table={table}`을 넘기세요. `GroupingBar`, `GroupingSettingsButton`, `FormulaColumnSection`은 다른 속성도 필요하므로 `TableRoot` 안에 놓으세요.
- 직접 만든 컴포넌트는 `useTableRoot()`로 표 객체를 읽습니다. `KokoTable`이나 `TableRoot` 안에서만 쓸 수 있고, 밖에서 호출하면 오류가 납니다.

<a id="직렬화-꼴--options"></a>

## Next.js에서 JSON으로 설정하기 — `options`

설정에 함수가 없다면 `useKokoTable` 없이 `options`만 넘겨도 됩니다. 값이 모두 JSON이라 Next.js 서버 컴포넌트에서 바로 쓸 수 있습니다.

```tsx check
// app/orders/page.tsx — 서버 컴포넌트
import { KokoTable } from "kokotable/table";

export default function OrdersPage() {
  return <KokoTable title="주문" options={{
    key: "orders", endpoint: "/api/orders/query", select: true, initial: { pageSize: 50, sort: "-ordered_at" },
    columns: [
      { type: "text", key: "order_no", header: "주문번호" },
      { type: "text", key: "status", header: "상태", options: ["대기", "진행", "완료", "취소"] },
      { type: "number", key: "amount", header: "금액", agg: "sum", sort: false },
      { type: "date", key: "ordered_at", header: "주문일" },
    ],
  }} />;
}
```

<a id="표-옵션-고르기"></a>

**표 옵션**

| 이름 | 뜻 |
|---|---|
| `rows` 또는 `endpoint` | 행 배열, 또는 조회할 서버 주소. 둘 중 하나만 적습니다. |
| `key` | 표를 구별하는 이름 |
| `columns` | 열 목록 |
| `initial` | 처음 정렬, 필터, 페이지 크기 |
| `select` | 행 선택. `true` 또는 `{ multi, selectAll, onRowClick }` |
| `features` · `columnDefaults` | [기능 켜고 끄기](#기능-켜고-끄기--features), 열의 그룹 허용 기본값 |

<a id="열-옵션-고르기"></a>

**열 옵션**

| 이름 | 뜻 |
|---|---|
| `type` · `key` · `header` | 열 종류(`"text"`, `"number"`, `"date"`, `"boolean"`), 필드, 헤더 글자 |
| `size` · `minSize` · `maxSize` · `align` | 너비와 맞춤 |
| `options` · `filter` | 선택지, 필터 설정 |
| `agg` · `total` | 그룹마다 구할 집계, 맨 아래 합계. `agg: false`면 사용자도 집계를 더하지 못합니다. |
| `sort: false` | 정렬을 막습니다. |
| `group` | 이 열로 묶을 수 있게 합니다. 표의 `features.group`도 켜야 합니다. |
| `hidden` | `true`면 처음에만 숨깁니다. `"always"`면 표에는 그리지 않고 필터만 남깁니다. |
| `withTime` | 날짜 열에 시각도 표시합니다. |

타입은 [`KokoColumnJson`](../api-table-props.md#kokocolumnjson)에 있습니다.

<a id="클라이언트-컴포넌트로-전환하기"></a>

셀을 직접 그리는 것처럼 함수가 필요해지면 `"use client"` 파일로 옮기고 `useKokoTable`로 만든 `table`을 넘기세요. 서버 요청에 로그인 토큰을 넣는 방법은 [서버 요청에 인증 추가하기](../customization.md#서버-요청에-인증-추가하기)에 있습니다.

<a id="가상-스크롤-사용하기"></a>

## 행이 수천 개일 때

`KokoTable`을 `VirtualKokoTable`로 바꾸면 화면에 보이는 행만 그립니다. 속성은 같습니다. 설치 방법은 [페이지 · 가상화](pagination-virtualization.md)에 있습니다.
