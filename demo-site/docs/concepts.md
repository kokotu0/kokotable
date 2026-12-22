# 핵심 개념

kokotable로 표를 만들 때 알아야 할 것은 세 가지입니다. **열 정의**, **표 옵션**, **표 객체**입니다. 이 글은 세 가지가 무엇이고 어떻게 이어지는지 설명합니다.

<a id="표를-구성하는-부분"></a>
<a id="테이블-정의-한-장"></a>

## 세 부분이 이어지는 순서

```mermaid
flowchart TD
  A["열 정의<br/>defineColumns"] --> C["useKokoTable"]
  B["표 옵션<br/>데이터 · 처음 상태"] --> C
  C --> D["표 객체<br/>table"]
  D --> E["화면<br/>KokoTable"]
```

| 부분 | 하는 일 | 자세히 |
|---|---|---|
| 열 정의 | 어떤 필드를 어떤 종류의 열로 보여 줄지 적습니다. | [열 정의](column-definition.md) |
| 표 옵션 | 데이터가 어디서 오는지, 처음에 어떻게 보일지 정합니다. | [아래](#표-옵션) |
| 표 객체 | 지금의 정렬, 필터, 페이지를 읽고 바꿉니다. | [아래](#표-객체) |

화면에 그리는 일은 `<KokoTable table={table} />`이 맡습니다. 버튼과 입력칸을 어떤 UI 라이브러리로 그릴지는 앱 최상위의 `KokoProvider`에서 [한 번만 고릅니다](guides/screens.md).

## 표 옵션

<a id="행과-열-연결하기"></a>

꼭 필요한 것은 데이터와 열 두 가지입니다.

```tsx check
import { useKokoTable } from "kokotable/table";
import { columns, type Order } from "./OrdersPage";   // 시작하기에서 만든 열

export function useOrderTable(orders: Order[]) {
  return useKokoTable({ rows: orders, columns });
}
```

<a id="처음-상태와-기능-지정하기"></a>

나머지는 필요할 때 더합니다. 아래 표는 처음에 상태별로 묶고 최근 주문부터 보여 줍니다.

```tsx check
import { useKokoTable } from "kokotable/table";
import { columns, type Order } from "./OrdersPage";

export function useOrders(orders: Order[] | undefined) {
  return useKokoTable({
    rows: orders,                      // 아직 받는 중이면 undefined를 넘깁니다
    columns,
    initial: { pageSize: 50, sort: "-ordered_at", groupBy: ["status"] },   // 처음 상태. 열 앞의 -는 큰 값부터라는 뜻입니다
    features: { group: true, columnDrag: false },   // 그룹핑 도구를 켜고 열 이동을 끕니다
    select: true,                      // 행을 선택할 수 있게 합니다
  });
}
```

<a id="기능별-선택-옵션-찾기"></a>

| 하려는 일 | 옵션 | 자세히 |
|---|---|---|
| 데이터 넘기기 | 배열은 `rows`, 서버 조회는 `getRows` | [클라이언트 · 서버 고르기](guides/data-modes.md) |
| 처음 정렬, 필터, 페이지 크기 정하기 | `initial` | [정렬](guides/sorting.md) · [그룹핑](guides/grouping.md) |
| 필터를 언제 적용할지 정하기 | `apply` | [필터 개요](guides/filters.md) |
| 검색창이 찾을 열 정하기 | `searchIn` | [전역 검색](guides/search.md) |
| 기능을 켜거나 끄기 | `features` | [KokoTable props](guides/table-screen.md) |
| 행 선택, 펼침, 메뉴, 번호 | `select` · `detail` · `rowActions` · `rowNumbers` | [행 다루기](guides/rows.md) |
| 행을 구별하는 ID 정하기 | `rowId` | [행 다루기](guides/rows.md) |
| 셀 고치기 | `edit` | [편집](guides/editing.md) |
| 열 배치 기억하기, 주소에 조건 담기, 되돌리기 | `remember` · `urlSync` · `history` | [프리셋 · URL · 기억](guides/presets-url.md) |
| 표에 이름 붙이기. 설정을 저장하거나, 편집 창처럼 표 밖에서 그 표를 새로 고칠 때 이 이름을 씁니다. | `key` (열의 `key`와는 다릅니다) | [서버 모드](guides/server-mode.md) |

모든 표에 같은 값을 쓰려면 `<KokoProvider defaults={…}>`에 한 번만 적으세요([덮어쓰기와 확장](customization.md)).

## 표 객체

`useKokoTable`이 돌려주는 값입니다. 지금 상태를 읽거나 코드로 바꿀 때 씁니다.

```tsx no-check
table.sort.by;                    // 지금 정렬 기준
table.sort.set("-amount");        // 금액이 큰 순으로 정렬
table.refetch();                  // 서버에서 다시 받기
```

사용자가 화면에서 조작해도, 코드에서 바꿔도 같은 상태가 바뀝니다. 아래 표에서 **금액** 헤더를 누르는 것은 `table.sort.set`을 호출하는 것과 같습니다.

<!-- example: getting-started/basic -->

쓸 수 있는 값과 함수는 [표 객체 API](api-kokotable.md#kokotableinstance)에 모두 있습니다.

<a id="조각으로-직접-조립하기"></a>
<a id="훅-셋--3층"></a>

`KokoTable`을 쓰지 않고 화면을 처음부터 직접 그릴 수도 있습니다([기본 HTML과 직접 조립하기](guides/headless.md)).

<a id="말-맞춤"></a>

## 용어

문서에서 자주 나오는 말입니다.

| 용어 | 뜻 | 코드 이름 |
|---|---|---|
| 클라이언트 모드 | 브라우저가 데이터를 모두 받아 거르고 정렬하는 방식 | `rows` |
| 서버 모드 | 조건이 바뀔 때마다 서버에 요청해 한 페이지씩 받는 방식 | `getRows` |
| 필드 | 데이터 한 건의 속성 하나. 예: `order.amount` | field |
| 셀 | 행과 열이 만나는 곳 | cell |
| 헤더 | 열의 맨 위 제목 | header |
| 그룹 | 같은 값을 가진 행을 모은 것 | group |
| 데이터 행 | 그룹 줄이 아닌 실제 데이터 한 건 | leaf row |
| 요청 · 응답 | 서버 모드에서 브라우저와 서버가 주고받는 내용 | `TableRequest` · `TableResponse` |
| 화면 키트 | 표를 그리는 UI 라이브러리. MUI, shadcn/ui, Tailwind CSS, Mantine | `kokotable/renderers/*` |
| 렌더러 | 화면 키트를 표에 연결하는 객체 | `muiRenderer` 등 |
| 영역 | 스타일을 따로 줄 수 있는 화면의 부분 | slot, `styles` · `classNames` |
| 정렬 · 맞춤 | 정렬은 값의 순서, 맞춤은 셀 안에서 왼쪽 · 가운데 · 오른쪽 | sort · align |
