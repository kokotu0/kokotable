# 행 다루기

행을 선택하고, 펼쳐서 상세 내용을 보고, 행마다 버튼을 다는 기능입니다. 필요한 기능을 `useKokoTable`에 적으면 표 앞이나 뒤에 전용 열이 생깁니다.

| 하고 싶은 일 | 표 옵션 |
|---|---|
| 체크박스로 고르고 한꺼번에 처리하기 | [`select`](#고르기--select) |
| 행 아래에 상세 내용 펼치기 | [`detail`](#펼치기--detail) |
| 행 끝에 버튼 달기 | [`rowActions`](#행-작업--rowactions) |
| 행 번호 보여 주기 | [`rowNumbers`](#행-번호--rownumbers) |
| 셀에 오류 표시하기 | [`cellErrors`](#칸-오류--cellerrors) |
| 조건에 맞는 행을 칠하기 | [`getRowProps`](#행-모양) |

<!-- example: rows/selection -->

**해 볼 것**

1. 1페이지에서 두 행, 2페이지에서 한 행을 고르세요. 표 위에 **3개 선택**과 **다른 페이지 2건 포함**이 나옵니다.
2. **여러 행 선택**을 끄세요. 이제 한 행만 고를 수 있습니다.

## 행 ID — `rowId`

표는 행 ID로 어떤 행을 고르고 펼쳤는지 기억합니다. 데이터에 `id`나 `idx`가 있으면 그 값을 쓰므로 아무것도 적지 않아도 됩니다. 다른 필드를 쓴다면 `rowId`를 적으세요.

```tsx
useKokoTable({ rows, columns, rowId: (row) => row.order_no });
```

ID가 될 필드를 찾지 못하면 페이지 안의 순번을 씁니다. 순번은 페이지마다 0부터 다시 시작하므로 **다음 페이지로 가면 선택이 풀립니다.** 정렬하거나 거르거나 다시 조회해서 고른 자리에 다른 내용이 와도 그 선택이 풀립니다. 고른 행을 고쳐 저장해도 내용이 달라지므로 선택이 풀립니다. 행을 고치던 중에 페이지를 넘기거나 정렬하거나, 다시 조회한 그 행의 내용이 달라졌으면 저장하지 않은 값도 버립니다. 한 칸을 저장하고 다음 칸을 치는 중이라면 저장한 칸만 바뀐 것은 괜찮지만, 서버가 고친 시각까지 함께 바꿔 주면 버립니다. 이때는 콘솔에 경고가 나옵니다. `rowId`가 순번을 돌려줘도 같습니다. 다시 조회해도 바뀌지 않고 겹치지 않는 값을 ID로 쓰세요. 앱의 모든 표에 같은 규칙을 쓰려면 `<KokoProvider defaults={{ rowId }}>`에 적습니다.

<a id="고르기--select"></a>
<a id="화면에서-행-선택하기"></a>

## 선택 — `select`

`select: true`면 행 앞에 체크박스가 생깁니다. 고른 행으로 할 일은 `actions`에 적습니다. 일이 끝난 뒤 선택을 풀려면 `table.selection.clear()`를 호출하세요.

지운 행은 선택에서도 빠집니다. `rows`를 넘기는 표는 새 배열에서 사라진 행을, 그 밖의 표는 행 끝의 **삭제**로 지운 행을 뺍니다. `getRows`를 쓰는 표에서 `actions`로 여러 행을 지웠다면 표가 알 수 없으므로 `table.selection.clear()`를 직접 호출하세요.

```tsx
const table = useKokoTable({
  rows: ORDERS, columns,
  select: {
    can: (row) => row.status !== "취소",
    actions: (rows, table) => <button onClick={() => archive(rows).then(table.refetch)}>보관 {rows.length}건</button>,
  },
});
```

| 옵션 | 뜻 | 기본값 |
|---|---|---|
| `multi` | `false`면 한 행만 고릅니다. 체크박스 대신 라디오 버튼이 나옵니다. | `true` |
| `onRowClick` | `true`면 행의 아무 곳이나 눌러도 고릅니다. | `false` |
| `can(row, ctx)` | `false`를 돌려준 행은 고를 수 없습니다. | 모든 행 |
| `selectAll` | 헤더에 **전체 선택**을 보여 줄지 | `true` |
| `actions(rows, table)` | 행을 고르면 표 위에 나오는 버튼. 다른 페이지에서 고른 행도 `rows`에 들어 있습니다. | 없음 |
| `exists` | `(id) => boolean`. 접거나 거른 행을 빼고 `rows`를 넘길 때, `rows`에 없는 행이 아직 있는지 알려 줍니다. `true`인 행은 선택이 남습니다. | `rows`에서 빠진 행은 선택을 풂 |
| `selected` · `onSelectedChange` | 고른 행의 ID를 앱이 직접 관리할 때 씁니다. `onSelectedChange`만 적으면 바뀐 것을 알려 주기만 합니다. | 표가 관리 |
| `size` · `id` | 체크박스 열의 너비와 ID | — |

**전체 선택**은 지금 페이지의 행만 고릅니다. 고른 행이 있을 때 나오는 막대에서 **해제**를 누르면 모든 페이지의 선택이 풀립니다. 막대의 모양은 [메뉴 · 행 작업](menus.md#선택-막대)에서 바꿉니다.

<a id="코드로-선택한-행-읽기"></a>

### 코드에서 선택 읽고 바꾸기

| 코드 | 내용 |
|---|---|
| `table.selection.ids` | 모든 페이지에서 고른 행의 ID |
| `table.selection.rows` | **지금 페이지에서** 고른 행. 다른 페이지의 행은 `select.actions`가 받는 `rows`에만 들어 있습니다. |
| `table.selection.set(ids)` | 선택을 바꿉니다. |
| `table.selection.clear()` | 모두 해제합니다. |

다른 페이지에서 고른 행의 데이터까지 필요하면 `select.actions`가 받는 `rows`를 쓰세요. 다시 조회하지 않아도 됩니다.

<a id="화면에서-주문-펼치기"></a>
<a id="상세-내용-구현하기"></a>

## 펼치기 — `detail`

행 아래에 표 너비만큼 상세 내용을 보여 줍니다.

```tsx
detail: (row) => <OrderItems order={row} />,                                             // 내용만
detail: { render: (row) => <OrderItems order={row} />, can: (row) => row.items.length > 1 }, // 조건까지
```

<!-- example: rows/detail-items -->

**해 볼 것**: 행 앞의 화살표를 누르세요. 주문에 든 품목이 아래에 나옵니다. 품목이 하나인 주문에는 화살표가 없습니다.

| 옵션 | 뜻 | 기본값 |
|---|---|---|
| `render(row, ctx)` | 펼쳤을 때 보여 줄 내용 | 꼭 적습니다 |
| `can(row, ctx)` | `false`를 돌려준 행은 펼칠 수 없습니다. | 모든 행 |
| `expandAll` | 헤더에 **모두 펼치기**를 보여 줄지 | `true` |
| `size` · `iconSize` · `id` | 화살표 열의 너비, 화살표 크기, 열 ID | — |

펼치기 열의 헤더를 우클릭하면 **현재 페이지만 펼치기**도 고를 수 있습니다. 상세 내용을 따로 조회해야 한다면 `render`가 그리는 컴포넌트 안에서 조회하세요.

부모와 자식이 있는 트리 데이터를 행 안에 펼치는 기능은 없습니다. 같은 값끼리 묶어 펼치려면 [그룹핑](grouping.md)을 쓰세요.

## 행 작업 — `rowActions`

행 끝에 버튼을 답니다. 같은 항목이 행을 우클릭했을 때 나오는 메뉴에도 들어갑니다. 우클릭 메뉴는 [아이폰에서 열리지 않으므로](phone.md#마우스로만-되는-것) 꼭 필요한 작업은 여기에 두세요.

```tsx
rowActions: [
  { id: "open", label: "열기", icon: <OpenIcon />, onClick: (row) => openOrder(row.idx) },
  { id: "cancel", label: "취소하기", danger: true, show: (row) => row.status === "대기", onClick: (row) => cancel(row.idx) },
],
```

| 항목에 적는 것 | 뜻 |
|---|---|
| `id` · `label` | 항목의 ID와 이름 |
| `icon` | 있으면 버튼에는 아이콘만 나오고 이름은 툴팁으로 보입니다. |
| `onClick(row, ctx)` | 눌렀을 때 할 일 |
| `show(row, ctx)` | `false`를 돌려준 행에는 보이지 않습니다. |
| `danger` | `true`면 삭제처럼 위험한 작업으로 표시합니다. |

한 행에 보이는 항목이 두 개까지면 버튼으로 나오고, 세 개부터는 ⋮ 버튼 하나로 모입니다. 실제 모습은 [메뉴 · 행 작업](menus.md#example-menus-row-actions)에서 볼 수 있습니다.

배열 대신 객체를 적으면 열의 모양도 정합니다.

| 옵션 | 뜻 | 기본값 |
|---|---|---|
| `items` | 위의 항목 배열 | — |
| `render(row, ctx)` | 셀을 직접 그립니다. `items` 대신 쓰며 우클릭 메뉴에는 들어가지 않습니다. | — |
| `position` | `"first"`면 표 맨 앞에 둡니다. | `"last"` |
| `header` · `size` · `id` | 헤더 글자, 너비(px), 열 ID | 빈 헤더, 96px |

수정과 삭제 버튼은 직접 만들지 않아도 됩니다. [편집](editing.md#행-끝-단추--기본-편집-창--추가)의 `onSave`와 `onDelete`를 적으면 생깁니다.

## 행 번호 — `rowNumbers`

`rowNumbers: true`면 첫 데이터 열 앞에 번호가 나옵니다. 번호는 페이지를 넘겨도 이어집니다. 한 페이지에 20행이면 2페이지는 21부터 시작합니다. `{ header, size, id }`로 헤더(기본 `#`), 너비, 열 ID를 바꿉니다.

그룹으로 묶으면 번호가 화면의 순서와 맞지 않으니 끄는 편이 낫습니다.

<a id="칸-오류--cellerrors"></a>

## 셀 오류 — `cellErrors`

서버의 검증 결과를 셀에 표시합니다. 행 ID와 열 ID로 문구를 적습니다.

```tsx
useKokoTable({ rows, columns, cellErrors: { "7": { amount: "1 이상이어야 합니다." } } });
```

셀이 빨갛게 바뀌고 마우스를 올리면 문구가 나옵니다. 휴대폰에서는 문구가 셀 안에 나옵니다. 행 ID로 찾기 때문에 정렬하거나 페이지를 넘겨도 오류가 그 행에 남습니다. 저장 결과를 연결하는 방법은 [편집](editing.md#서버-검증-오류를-칸에-붙이기)에 있습니다.

<a id="조건에-맞는-행-강조하기"></a>
<a id="행-클릭-처리하기"></a>

## 행 모양

행의 스타일이나 이벤트를 바꾸려면 `<KokoTable contentProps={{ getRowProps }}>`에 함수를 넘깁니다. 함수는 TanStack Table의 행을 받으므로 데이터는 `row.original`에서 읽습니다.

```tsx
// 컴포넌트 밖에 둡니다. 안에서 만들면 모든 행이 매번 다시 그려집니다
const getRowProps = (row: Row<Order>) => ({
  style: row.original.status === "취소" ? { opacity: 0.45 } : undefined,
  onDoubleClick: () => openOrder(row.original.idx),
});
```

<!-- example: rows/row-props -->

**해 볼 것**: **강조 기준**을 **50만 원 이상**으로 바꾸세요. 색이 칠해진 주문이 늘어납니다.

`getRowProps`에 적은 이벤트가 표의 기본 동작보다 먼저 실행됩니다. 여기서 `event.preventDefault()`를 호출하면 행 선택이나 우클릭 메뉴를 막을 수 있습니다. 모든 표의 행 모양을 바꾸려면 [테마](../theming.md)의 `styles.row`와 `styles.detailPanel`을 쓰세요.

<a id="표시-열의-차례"></a>
<a id="표시-열-id-지정하기"></a>
<a id="표시-열에서-제한되는-기능-확인하기"></a>

## 추가된 열의 순서와 제한

여러 기능을 함께 켜면 `작업(position: "first")`, `펼치기`, `선택`, `번호`, 데이터 열, `작업` 순서로 놓입니다. 이 열들은 정렬, 필터, 너비 조절, 그룹핑을 할 수 없고 헤더 메뉴, **컬럼** 메뉴, 행 복사, 내보내기에도 나오지 않습니다. 고정하는 규칙은 [열 배치](column-layout.md#고정)에 있습니다.

열 ID는 모두 `koko-row-`로 시작합니다. `id: "no"`라고 적으면 `koko-row-no`가 됩니다.

<a id="행-콜백이-받는-것"></a>

## 함수가 받는 `row`와 `ctx`

`select.can`, `detail.render`, `detail.can`, `rowActions`의 함수는 같은 두 값을 받습니다. `row`는 행의 데이터이고 `ctx`는 행의 상태입니다.

```ts
interface TableRowContext {
  id: string;        // 행 ID
  index: number;     // 순번(0부터)
  selected: boolean; // 선택했는지
  expanded: boolean; // 펼쳤는지
}
```

다음: [편집](editing.md)
