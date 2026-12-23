# 메뉴 · 행 작업

표의 메뉴와 버튼에 앱의 기능을 넣는 방법입니다. 행마다 할 일은 행 작업에, 고른 행을 한꺼번에 처리하는 일은 선택 막대에, 표 전체에 하는 일은 툴바에 둡니다.

| 넣을 곳 | 쓰는 것 |
|---|---|
| 행 끝의 버튼과 행 우클릭 메뉴 | 표 옵션 [`rowActions`](rows.md#행-작업--rowactions) |
| 행을 골랐을 때 나오는 막대 | 표 옵션 [`select.actions`](#선택-막대) |
| 표 위의 툴바 | `<KokoTable toolbarRight={…}>`([툴바](#툴바)) |
| 이 표의 헤더 메뉴와 행 메뉴 | [`columnMenuItems`, `rowMenuItems`](#표-하나의-메뉴-고치기) |
| 앱에 있는 모든 표의 메뉴 | [`KokoProvider`의 `menus`](#앱-전체의-메뉴--provider-menus) |

<!-- example: menus/row-actions -->

**해 볼 것**

1. 작업 열의 ⋮를 눌러 **열기**를 고르세요. 그 주문의 내용이 나옵니다.
2. 같은 행을 우클릭하세요. **행 복사** 아래에 같은 항목이 있습니다.
3. **작업 표시**를 **버튼 두 개**로 바꾸세요. 항목이 두 개뿐이면 ⋮ 대신 버튼이 바로 나옵니다.

행마다 할 일이라면 `rowActions`만으로 충분합니다. 아래는 표에 원래 있는 메뉴를 바꿀 때 읽으세요.

<a id="기본-항목--언제-보이나"></a>

## 표에 있는 메뉴

| 메뉴 | 여는 법 | 들어 있는 것 |
|---|---|---|
| 헤더 메뉴 | 헤더의 ⋯, 헤더 우클릭 | 아래 표의 항목 |
| 공통 헤더 메뉴 | 여러 열을 묶은 헤더의 ⋯, 우클릭 | 이 그룹 숨기기, 이 그룹 왼쪽 고정, 이 그룹 오른쪽 고정, 이 그룹 고정 해제, 왼쪽으로 이동, 오른쪽으로 이동 |
| 행 메뉴 | 행 우클릭 | 행 복사(`copy.row`), `rowActions`의 항목 |
| 그룹 행 메뉴 | 그룹 행 우클릭 | 이 그룹 펼치기, 이 그룹 접기, 하위 펼치기, N단계까지 펼치기 |

우클릭으로 여는 메뉴는 휴대폰마다 다릅니다. 안드로이드는 길게 누르면 열리고, 아이폰에서는 열리지 않습니다([휴대폰 화면](phone.md#마우스로만-되는-것)).

헤더 메뉴에는 지금 할 수 있는 항목만 나옵니다. ID는 항목을 빼거나 바꿀 때 씁니다.

| 항목 | ID | 나오는 때 |
|---|---|---|
| 오름차순 정렬, 내림차순 정렬, 정렬 해제 | `sort.asc` · `sort.desc` · `sort.clear` | 정렬할 수 있는 열. 해제는 정렬한 뒤에만 나옵니다. |
| 오름차순 정렬 추가, 내림차순 정렬 추가 | `sort.addAsc` · `sort.addDesc` | 다른 열로 정렬하고 있을 때. `features: { multiSort: false }`면 나오지 않습니다. |
| 왼쪽 고정, 오른쪽 고정, 고정 해제 | `pin.left` · `pin.right` · `pin.clear` | 고정할 수 있는 열. 해제는 고정한 뒤에만 나옵니다. |
| 왼쪽으로 이동, 오른쪽으로 이동 | `move.left` · `move.right` | 그쪽에 자리를 바꿀 열이 있을 때 |
| 숨기기 | `hide` | 숨길 수 있는 열 |
| 그룹 기준에 추가, 그룹 기준에서 제거 | `group.add` · `group.remove` | 표에서 [그룹핑을 켜고](grouping.md) 열에도 허용했을 때 |
| 집계 | `aggregate` | 그룹으로 묶었을 때, 집계할 수 있는 열 |
| 필터 열기 | `filter.open` | `KokoProvider`에 `onOpenFilter`를 넘겼을 때 |
| 컬럼 너비 초기화 | `resize.reset` | 너비를 조절할 수 있는 열 |
| 헤더 복사 | `copy.header` | 늘 |

`features: { columnMenu: false }`는 헤더의 ⋯와 우클릭 메뉴를 모두 없앱니다. 셀 하나에만 쓰는 메뉴는 없습니다. **행 복사**로 복사되는 값은 [내보내기](export.md#클립보드)에 있습니다.

<a id="열-메뉴에서-항목-빼기"></a>
<a id="행-메뉴에-항목-더하기"></a>
<a id="항목-모양과-동작-정하기"></a>

## 표 하나의 메뉴 고치기

`contentProps`에 함수를 넘깁니다. 함수는 원래 항목(`defaultItems`)을 받아 새 목록을 돌려줍니다.

```tsx
<KokoTable
  table={table}
  contentProps={{
    // 금액 열에서만 '숨기기'를 뺍니다
    columnMenuItems: ({ column, defaultItems }) =>
      column.id === "amount" ? defaultItems.filter((item) => item.key !== "hide") : defaultItems,
    // 행 메뉴 끝에 항목을 더합니다. 데이터는 row.original에서 읽습니다
    rowMenuItems: ({ row, defaultItems }) => row
      ? [...defaultItems, { key: "open", label: "상세 보기", onClick: () => openOrder(row.original) }]
      : defaultItems,
  }}
/>
```

<!-- example: menus/menu-items -->

**해 볼 것**

1. 금액과 상태 헤더의 ⋯를 각각 누르세요. 금액에는 **숨기기**가 없습니다.
2. 행을 두 개 이상 고르고 **금액 합계**를 누르세요. 다른 페이지에서 고른 주문까지 더합니다.

| 항목에 적는 것 | 뜻 |
|---|---|
| `key` | 항목의 ID. 원래 항목은 위 표의 ID를 씁니다. |
| `label` · `icon` | 이름과 아이콘 |
| `onClick` | 눌렀을 때 할 일 |
| `disabled` · `hidden` | 누르지 못하게 하거나 숨깁니다. |
| `{ key, divider: true }` | 구분선 |

`rowActions`의 항목은 `rowMenuItems`가 돌려준 목록 뒤에 늘 붙습니다. 항목이 하나도 없으면 브라우저의 기본 메뉴가 열립니다.

<a id="특정-열-숨기기-막기"></a>

### 특정 열을 숨기지 못하게 하기

메뉴에서 **숨기기**를 빼도 툴바의 **컬럼** 메뉴에서는 숨길 수 있습니다. 양쪽에서 모두 막으려면 열에 `props: { enableHiding: false }`를 적으세요.

<a id="행-작업-등록하기"></a>

## 앱 전체의 메뉴 — Provider `menus`

모든 표에 같은 항목을 넣거나 빼려면 `KokoProvider`의 `menus`에 적습니다. 헤더 메뉴는 `column`, 행 메뉴는 `row`입니다.

```tsx
import { KokoProvider, type RowMenuItemDef } from "kokotable/table";

const openDetail: RowMenuItemDef<Order> = {
  id: "detail", label: "상세 보기",
  when: (ctx) => !!ctx.row,                       // 그룹 행에는 보이지 않게
  run: (ctx) => openOrder(ctx.row!.original),
};

<KokoProvider renderer={muiRenderer} menus={{
  column: { remove: ["move.left", "move.right"] },
  row: { add: [openDetail] },
}}>
```

<a id="항목-추가교체하기"></a>

| 설정 | 뜻 |
|---|---|
| `add` | 항목을 더합니다. 같은 ID가 있으면 그 항목을 바꿉니다. |
| `remove` | 적은 ID의 항목을 뺍니다. |
| `replace` | 같은 ID의 항목을 바꿉니다. |
| `order` | `order` 숫자가 없는 항목을 적은 ID 순서대로 놓습니다. 원래 있는 항목은 숫자가 정해져 있어 움직이지 않습니다. 옮기려면 `replace`로 다른 숫자를 적은 항목을 넣으세요. |

표에 적은 `columnMenuItems`와 `rowMenuItems`는 이 설정이 적용된 목록을 받습니다.

<a id="항목-위치-정하기"></a>

Provider의 항목은 표 하나에 적는 항목과 이름이 다릅니다. `key` 대신 `id`, `onClick` 대신 `run(ctx)`을 씁니다. 그 밖에 다음을 적을 수 있습니다.

| 옵션 | 뜻 |
|---|---|
| `when(ctx)` · `disabled(ctx)` | 언제 보여 줄지, 언제 누르지 못하게 할지 |
| `items` | 항목의 배열을 돌려주는 함수. 하위 메뉴를 만들지 않고 그 자리에 항목을 펼칩니다. |
| `group` | 이름이 다른 항목 사이에 구분선이 생깁니다. |
| `order` | 놓을 위치를 나타내는 숫자. 위 표의 `order`(ID 목록)와는 다릅니다. |

헤더 메뉴의 원래 항목은 정렬 10, 고정 20, 이동 30, 숨기기 40, 그룹 50, 필터 60, 너비 70, 복사 80번대를 씁니다. `order: 45`를 적으면 숨기기와 그룹 사이에 놓입니다.

<a id="메뉴-모양-바꾸기"></a>

메뉴의 색과 여백은 [테마](../theming.md)의 `styles`로 바꿉니다. 헤더 메뉴는 `columnMenu`, 행과 그룹 행 메뉴는 `contextMenu`, 메뉴의 항목은 `menuItem`입니다.

## 선택 막대

행을 고르면 표 위에 **N개 선택** 막대가 나옵니다. 막대에 놓을 버튼은 표 옵션 `select.actions(rows, table)`에 적습니다. `rows`에는 다른 페이지에서 고른 행도 들어 있습니다([선택](rows.md#고르기--select)).

막대의 모양은 `<KokoTable selectionBarProps={{ … }}>`로 정합니다.

| 옵션 | 뜻 | 기본값 |
|---|---|---|
| `actionsAlign` | 버튼을 놓을 쪽. `"start"`는 왼쪽, `"end"`는 오른쪽 | `"start"` |
| `showDeselect` | **해제** 버튼을 보여 줄지 | `true` |
| `keepMounted` | 고른 행이 없어도 막대를 보여 줄지 | `false` |

## 툴바

표 전체에 하는 일은 툴바에 버튼으로 놓습니다. 버튼에서는 `table.refetch()`나 `table.filters.set(…)`처럼 표 객체의 함수를 호출합니다.

```tsx
<KokoTable table={table} toolbarRight={<button onClick={() => table.refetch()}>새로 고침</button>} />
```

버튼을 놓을 위치는 [KokoTable props](table-screen.md)에, 바로 쓸 수 있는 버튼은 [애드온](addons.md)에 있습니다.

다음: [내보내기](export.md)
