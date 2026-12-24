# 필터 구역 배치

필터 입력칸과 **검색** 버튼이 모인 영역을 필터 구역이라고 합니다. 기본 위치는 표 위입니다. `KokoTable`의 속성으로 옆 패널로 옮기거나, 접거나, 한 줄에 놓을 필터 수를 정할 수 있습니다. 위치나 너비를 바꿔도 조회는 다시 일어나지 않습니다.

```tsx
<KokoTable
  table={table}
  layout="side"                                      // 필터를 옆 패널로
  layoutProps={{ collapsible: true, resizable: true, storageKey: "orders.filters" }}
/>
```

<!-- example: filter-layout/many-fields -->

위 예제에서 금액과 주문일은 열에 `filter: { layout: "compact" }`를 주어 한 줄로 접어 두었습니다. 누르면 입력칸이 열립니다. 지역은 `hidden: "always"`인 열이라 표에는 없고 필터에만 있습니다.

<a id="1-한눈에--무엇이-어디에-그려지나"></a>
<a id="위--옆--layout"></a>

## 위치와 한 줄의 필터 수

| 속성 | 뜻 | 기본값 |
|---|---|---|
| `layout` | `"top"`은 표 위, `"side"`는 표 옆 | `"top"` |
| `filterProps.gridCols` | 표 위에 놓을 때 한 줄에 들어갈 필터 수. `1`, `2`, `3`, `4`, `6`, `12` 중에서 고릅니다. | `{ xs: 1, sm: 2, md: 3, lg: 4, xl: 6 }` |
| `filterProps.direction` | `"grid"`는 한 줄에 여러 개, `"column"`은 한 줄에 하나 | 위는 `"grid"`, 옆은 `"column"` |
| `layoutProps` | 접기, 옆 패널의 너비, 높이 채우기. 아래 절에서 설명합니다. | |

`xs`부터 `xl`까지는 창이 아니라 필터 구역의 너비로 고릅니다. 경계는 640, 768, 1024, 1280px입니다. 옆 패널처럼 좁은 자리에서는 한 줄에 놓는 수가 저절로 줄어듭니다. 숫자 하나를 주면 너비와 관계없이 같은 수를 씁니다. 날짜 범위 필터는 두 개만큼의 너비를 차지합니다.

## 접기 — `layoutProps.collapsible`

`collapsible: true`를 주면 필터 구역에 접는 버튼이 생깁니다. 접으면 제목 옆에 적용한 조건의 수가 나옵니다.

| `layoutProps` | 뜻 | 기본값 |
|---|---|---|
| `collapsible` | 접을 수 있게 할지 | `false` |
| `defaultCollapsed` | 처음에 접어 둘지 | 화면이 640px보다 좁으면 접음 |
| `storageKey` | 접은 상태를 브라우저에 저장할 이름. 옆 패널이면 너비도 저장합니다. | 저장하지 않음 |
| `collapsed` · `onCollapsedChange` | 접힌 상태를 앱에서 직접 관리할 때 | |
| `filterTitle` | 필터 구역의 제목 | ‘검색 조건’ |
| `keepFilterMounted` | 접은 동안에도 입력칸을 유지할지 | `true` |

처음 상태는 저장된 상태, `defaultCollapsed`, 화면 너비 순서로 정합니다. 필터를 접어도 입력한 조건은 그대로 남습니다. 아직 적용하지 않은 조건은 제목 옆의 수에 들어가지 않습니다.

<a id="52-sidefilterlayout"></a>

## 옆 패널 폭

`layout="side"`일 때 쓰는 `layoutProps`입니다.

| `layoutProps` | 뜻 | 기본값 |
|---|---|---|
| `filterPosition` | `"left"` 또는 `"right"` | `"right"` |
| `filterWidth` | 패널의 너비(px) | `280` |
| `resizable` | 가장자리를 끌어 너비를 바꿀 수 있게 할지. 화살표 키로도 바뀝니다. | `false` |
| `minWidth` · `maxWidth` | 바꿀 수 있는 너비의 범위(px) | `200` · `640` |
| `onFilterWidthChange` | 너비가 바뀔 때 호출할 함수 | |

화면이 768px보다 좁으면 옆에 놓지 않고 위아래로 쌓습니다. `"left"`는 표 위로, `"right"`는 표 아래로 갑니다. 이때는 너비를 바꿀 수 없습니다.

직접 만든 패널에 너비 조절을 붙이려면 `kokotable/renderers/core`의 `useResizeWidth`를 쓰세요. 나머지 속성은 [`TopFilterLayoutProps`](../api-table-props.md#topfilterlayoutprops)와 [`SideFilterLayoutProps`](../api-table-props.md#sidefilterlayoutprops)에 있습니다.

<a id="높이-채우기--layoutpropsfillheight"></a>

## 화면 높이에 맞추기 — `layoutProps.fillHeight`

페이지가 아니라 표 안에서만 스크롤하게 하려면, 부모 요소에 높이를 정하고 `fillHeight`를 줍니다.

```tsx
<div style={{ height: "calc(100vh - 64px)", display: "flex", flexDirection: "column" }}>
  <KokoTable table={table} layoutProps={{ fillHeight: true }} />
</div>
```

행이 많으면 표 본문만 스크롤됩니다. 표 위의 필터 구역은 전체 높이의 절반까지만 커지고, 넘으면 그 안에서 스크롤됩니다.

<a id="7-검색-버튼--적용-시점과-배치"></a>
<a id="searchbar"></a>
<a id="검색-버튼과-위쪽-검색창"></a>

## 검색창을 툴바로 옮기기 — `searchPlacement`

[전역 검색](search.md)의 검색창은 기본으로 필터 구역의 **검색** 버튼 옆에 있습니다. 필터를 접으면 함께 숨습니다. `searchPlacement="toolbar"`를 주면 표 위의 툴바로 옮겨져 필터를 접어도 남습니다.

<!-- example: filter-layout/toolbar-search -->

툴바 오른쪽의 눈 아이콘은 적용한 조건을 보여 주는 ‘적용 조건’ 창을 엽니다. 아직 적용하지 않은 변경도 여기서 볼 수 있습니다([애드온](addons.md)).

<a id="필터-칸이-없을-때-구역-표시하기"></a>

### 필터가 없는 표

모든 열이 `filter: false`이면 필터 구역에는 검색창과 버튼만 남습니다. 검색창까지 툴바로 옮기면 필터 구역이 사라집니다. 이때는 **검색** 버튼도 없으므로 Enter로 검색합니다.

<!-- example: filter-layout/no-filter-area -->

필터 입력칸을 한꺼번에 숨기려면 표 옵션에 `features: { filters: false }`를 주세요. `initial.filters`에 적은 조건은 그대로 적용됩니다.

<a id="9-내-필터-ui-두기"></a>
<a id="91-판-안쪽만-바꾸기"></a>
<a id="구역-바꾸기--componentsfilterarea"></a>

## 필터 구역에 내용 더하기 — `components.FilterArea`

입력칸 위나 아래에 앱의 버튼이나 안내를 넣으려면 `components.FilterArea`를 바꿉니다. 새 컴포넌트는 원래 필터 구역을 `Default`로 받습니다.

```tsx
import { FilterModalButton, KokoTable, type KokoRegionProps } from "kokotable/table";

function MyFilters({ Default, ...props }: KokoRegionProps<"FilterArea", Order>) {
  return (
    <>
      <FilterModalButton label="필터 크게 보기" />
      <Default {...props} />
    </>
  );
}

<KokoTable table={table} components={{ FilterArea: MyFilters }} />
```

**검색**과 **초기화** 버튼이 있는 줄은 `components.SearchBar`로 바꿉니다. 앱의 모든 표에 적용하려면 같은 `components`를 `KokoProvider`에 넘기세요. 다른 구역을 바꾸는 법은 [표 화면](table-screen.md#구역-바꾸기--kokoregionprops)에 있습니다.

<a id="93-조각으로-조립--레이아웃을-직접-쓰기"></a>
<a id="94-레이아웃-없이"></a>
<a id="자리-옮기기--tableroot"></a>

## 화면의 다른 곳에 놓기 — `TableRoot`

필터를 서랍이나 탭 안처럼 표에서 떨어진 곳에 두려면 `KokoTable` 대신 `TableRoot`를 씁니다. `TableRoot` 안에 놓은 컴포넌트는 `table`을 따로 넘기지 않아도 같은 표를 씁니다.

```tsx
import { FilterArea, Pagination, SearchBar, SearchField, TableContent, TableRoot } from "kokotable/table";

<TableRoot table={table}>
  <aside><SearchField /><FilterArea direction="column" /><SearchBar /></aside>
  <main><TableContent /><Pagination /></main>
</TableRoot>
```

필터와 관련된 컴포넌트는 다음과 같습니다.

| 컴포넌트 | 하는 일 |
|---|---|
| `FilterArea` | 필터 입력칸 전부 |
| `FilterInput` | 필터 입력칸 하나. `<FilterInput field={field} />`처럼 쓰고, `field`는 `kokotable/renderers/core`의 `useFilterArea({ table }).fields`에서 찾습니다. |
| `SearchBar` | **검색**과 **초기화** 버튼 |
| `SearchField` | 전역 검색창 |
| `FilterModalButton` | 필터 입력칸을 창으로 여는 버튼 |
| `AppliedFiltersButton` | 적용한 조건을 창으로 보여 주는 버튼 |
| `FilterStatusContent` | ‘적용 조건’ 창의 내용만. 창이 아니라 화면에 바로 펼쳐 둘 때 씁니다. |
| `TopFilterLayout` · `SideFilterLayout` | `KokoTable`이 쓰는 위 · 옆 배치 |

`FilterStatusContent`는 표를 스스로 찾지 않으므로 `search`를 직접 넘겨야 합니다. `components.FilterArea`에 넣은 컴포넌트에서는 `props.source`를 넘기면 됩니다.

```tsx
function FiltersWithStatus({ Default, ...props }: KokoRegionProps<"FilterArea", Order>) {
  return (
    <>
      <Default {...props} />
      <FilterStatusContent search={props.source} />
    </>
  );
}
```

| `FilterStatusContent`의 속성 | 뜻 | 기본값 |
|---|---|---|
| `search` | 조건을 읽을 검색 상태 | 필수 |
| `columns` | 열 이름과 선택지를 읽을 열 정의 | `search`의 열 |
| `compareDraft` | 아직 적용하지 않은 입력을 함께 보일지 | `true` |
| `showImmediate` | 정렬, 그룹핑, 페이지도 보일지 | `true` |

전체 컴포넌트 목록은 [표 화면](table-screen.md)에 있습니다.

<a id="11-자주-걸리는-것"></a>

다음 글: [전역 검색](search.md)
