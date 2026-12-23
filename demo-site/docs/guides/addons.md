# 애드온

애드온은 표 둘레에 필요한 것만 골라 놓는 컴포넌트입니다. 적용된 조건 보기, 주소 복사, 프리셋, 내보내기 같은 버튼이 있습니다. 모두 `kokotable/table`에서 가져옵니다.

<a id="놓는-자리--tableroot"></a>

## 표에 넣기

`KokoTable`의 툴바에 넣는 방법이 가장 간단합니다. 어떤 표의 버튼인지 따로 알려 주지 않아도 됩니다.

```tsx
import { ExportButtons, KokoTable, ShareMenu } from "kokotable/table";

<KokoTable table={table} toolbarRight={<><ShareMenu /><ExportButtons fileName="orders" /></>} />
```

필터와 표의 위치까지 직접 정하려면 `TableRoot`로 감싸고 원하는 자리에 놓습니다.

```tsx
import {
  AppliedFiltersButton, ColumnVisibilityMenu, ExportButtons, FilterArea, Pagination,
  SearchField, ShareMenu, TableContent, TableRoot, useKokoTable } from "kokotable/table";

function Orders() {
  const table = useKokoTable({ getRows: fetchOrders, columns, urlSync: true });
  return (
    <TableRoot table={table}>
      <header className="toolbar">
        <SearchField />
        <AppliedFiltersButton />
        <ColumnVisibilityMenu />
        <ExportButtons fileName="orders" />
        <ShareMenu />
      </header>
      <FilterArea />
      <TableContent />
      <Pagination />
    </TableRoot>
  );
}
```

두 컴포넌트 밖에 둘 때는 `<ExportButtons table={table} />`처럼 표를 넘깁니다.

<a id="부품"></a>

## 컴포넌트 목록

| 컴포넌트 | 하는 일 | 함께 필요한 것 |
|---|---|---|
| `AppliedFiltersButton` | 지금 적용된 조건을 창으로 보여 줍니다([아래](#걸린-조건-보기--appliedfiltersbutton)). | 없음 |
| `ColumnVisibilityMenu` | 열을 켜고 끄는 **컬럼** 메뉴 | 없음 |
| `ExportButtons` | CSV, 엑셀, PDF 내려받기([내보내기](export.md)) | 엑셀과 PDF는 `adapter` |
| `ShareMenu` | 지금 조건이 담긴 주소 복사 | 표 옵션 `urlSync` ([URL 동기화](presets-url.md#url-동기화--urlsync)) |
| `PresetBar` | 이름 붙인 조건을 저장하고 적용 | `usePresets`의 결과를 `presets`로([프리셋](presets-url.md#프리셋--usepresets)) |
| `SearchField` | 검색창만 따로 놓기 | 없음. 검색할 열은 표 옵션 `searchIn`으로 정합니다. |
| `FilterModalButton` | 필터를 창으로 열기. 좁은 화면에 알맞습니다. | 없음 |
| `SortControl` | 헤더가 없는 카드 화면에서 정렬 고르기([정렬](sorting.md)) | 없음 |
| `FormulaColumnSection` | 사용자가 식 열을 더하는 곳([식 열](formula-columns.md)) | 표 옵션 `formulaColumns` |
| `AddRowButton` | 새 행 추가 창 열기([편집](editing.md)) | `table={table.tanstack}`과 `onCreate`를 넘깁니다. |

<a id="기본-버튼-숨기기"></a>

`KokoTable`은 **적용 조건** 버튼과 **컬럼** 메뉴를 처음부터 보여 줍니다. 숨기려면 표 옵션에 `features: { appliedFilters: false, columnVisibility: false }`를 적으세요.

<a id="걸린-조건-보기--appliedfiltersbutton"></a>
<a id="적용-전후-조건-비교하기"></a>

## 적용된 조건 보기 — `AppliedFiltersButton`

**적용 조건** 버튼에는 적용된 조건의 수가 나옵니다. 누르면 열, 연산자, 값을 표로 보여 줍니다. 입력했지만 아직 적용하지 않은 조건도 함께 나옵니다.

<!-- example: addons/filter-status -->

**해 볼 것**

1. 상단 **데모 설정**에서 **필터 적용**을 **검색 버튼**으로 바꾸세요.
2. 상태에서 **완료**를 고르고 **검색**을 누르세요.
3. 상태를 지우고 검색하지 않은 채 **적용 조건**을 누르세요. 완료 조건에 ‘미적용(삭제)’라고 나옵니다. **편집 중인 조건 적용**을 누르면 표가 다시 조회합니다.

<a id="버튼-설정하기"></a>

| 속성 | 뜻 | 기본값 |
|---|---|---|
| `title` · `tooltip` | 창의 제목, 버튼의 툴팁 | “적용 조건”, “적용 조건 보기” |
| `highlightDirty` | 적용하지 않은 입력이 있으면 숫자의 색을 바꿀지 | `true` |
| `compareDraft` | 적용하지 않은 입력을 함께 보여 줄지 | `true` |
| `showImmediate` | 정렬, 그룹핑, 페이지도 보여 줄지 | `true` |
| `onApply` | **편집 중인 조건 적용**을 눌렀을 때 할 일 | `table.apply()` |

<a id="조건의-이름과-저장값-비교하기"></a>

값은 필터에 보이는 이름으로 나옵니다. `options`에 이름을 적었다면 저장된 값 대신 그 이름을 보여 줍니다.

<!-- example: addons/condition-summary -->

**해 볼 것**: **적용 조건**을 눌러 등급이 ‘우수, 골드’로 나오는지 보세요. 창을 닫고 **등급을 한글로 표시**를 끈 뒤 다시 열면 ‘VIP, GOLD’로 바뀝니다. 조회 결과는 그대로입니다.

<a id="부품-바꾸기"></a>

## 직접 만든 버튼 쓰기

앱에서 만든 컴포넌트도 툴바에 넣을 수 있습니다. 안에서 `useTableRoot()`를 호출하면 표 객체를 받습니다.

```tsx
function MyShare() {
  const table = useTableRoot();
  return <button type="button" onClick={() => void table.urlSync?.copyShareUrl()}>링크 복사</button>;
}

<KokoTable table={table} toolbarRight={<MyShare />} />
```

앱에 있는 모든 `ShareMenu`를 이 버튼으로 바꾸려면 `KokoProvider`의 `components`에 같은 이름으로 적습니다.

```tsx
<KokoProvider renderer={muiRenderer} components={{ ShareMenu: MyShare }}>
```

다음: [화면 고르기](screens.md)
