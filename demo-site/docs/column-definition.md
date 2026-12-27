# 열 정의

<a id="컬럼-정의"></a>

열 정의는 표에 보여 줄 열을 순서대로 적은 배열입니다. 열마다 값의 종류(`type`), 읽을 필드(`key`), 헤더에 쓸 이름(`header`)을 적습니다. 그러면 필터 입력칸과 정렬, 표시 형식이 종류에 맞게 정해집니다.

```tsx check
import { defineColumns, load } from "kokotable";
import type { Order } from "./OrdersPage";   // 시작하기에서 만든 주문 타입

declare function fetchCustomers(): Promise<{ value: number; label: string }[]>;

export const columns = defineColumns<Order>([
  { type: "text", key: "order_no", header: "주문번호", size: 140, pin: "left" },
  { type: "text", key: "status", header: "상태", options: ["대기", "진행", "완료", "취소"], filter: "multiSelect" },
  { type: "number", key: "customer.idx", header: "고객", options: load(fetchCustomers) },   // 선택지를 서버에서 받습니다
  { type: "number", key: "amount", header: "금액", agg: "sum" },
  { type: "date", key: "ordered_at", header: "주문일", withTime: true, hidden: true },
  { type: "number", id: "vat", header: "부가세", value: (row) => (row.amount ?? 0) * 0.1, filter: false },
]);
```

열 배열은 컴포넌트 밖에 두거나 `useMemo`로 감싸세요. 렌더링할 때마다 새로 만들면 표도 열을 매번 다시 읽습니다.

<a id="상태-열로-주문-거르기"></a>

<!-- example: getting-started/basic -->

**해 볼 것**: 상태에서 **완료**를 고르세요. 완료된 주문만 남습니다. 상태 열에 `options`를 적었기 때문에 글자를 입력하는 대신 목록에서 고릅니다.

## 열 종류

대부분의 열은 아래 네 가지로 만듭니다.

| 값 | `type` | 처음 나오는 필터 | 이 종류에만 있는 옵션 |
|---|---|---|---|
| 이름, 메모, 상태, 코드 | `"text"` | 포함하는 글자 찾기 | 없음 |
| 금액, 수량 | `"number"` | 최솟값 ~ 최댓값 | 없음. 셀은 오른쪽으로 맞춥니다. |
| 날짜, 일시 | `"date"` | 시작일 ~ 종료일 | `withTime: true`면 시각까지 표시합니다. `filter.dateMode`로 월, 분기, 연도를 고르게 합니다. |
| 예/아니오 | `"boolean"` | 참 · 거짓 고르기 | 없음 |

`text`와 `number` 열에 `options`를 적으면 필터가 목록에서 고르는 방식으로 바뀝니다. 숫자 코드에 `options`를 적으면 이름이 보이므로 셀도 가운데로 맞춥니다.

나머지 네 가지는 값 하나로 나타낼 수 없는 열입니다.

| 값 | `type` | 꼭 적을 옵션 | 할 수 없는 것 |
|---|---|---|---|
| 주문에 든 품목처럼 행에 딸린 목록 | `"relation"` | `fields`: 조건을 걸 품목의 필드 | 정렬 |
| 품목마다 수량 조건을 거는 목록. 예: 이어폰 3개 이상이면서 케이블 1개 이상 | `"linear"` | `config`: 대상과 수량을 읽을 필드 | 정렬 |
| 여러 필드를 합쳐 보여 주는 셀 | `"composite"` | `components`: 합칠 필드, `cell`: 그리는 함수 | 필터, 정렬, 그룹핑 |
| 버튼이나 아이콘처럼 값이 없는 셀 | `"display"` | `id`, `cell`: 그리는 함수 | 필터, 정렬, 그룹핑, 집계, 내보내기 |

<a id="구조-값-열"></a>

`relation`과 `linear`는 셀에 `-`만 나오므로 보통 `hidden: "always"`로 필터에만 씁니다. 쓰는 방법은 [구조 값 필터](guides/filters-structured.md)에 있습니다. `composite`의 `components`에는 `{ key, agg }`를 적습니다. `display`의 예는 [셀 정의](cell-definition.md#그리기만-하는-열)에 있습니다.

<a id="값의-출처-정하기"></a>

## 값을 읽는 방법

| 값이 있는 곳 | 적는 것 | 예 |
|---|---|---|
| 행의 필드 | `key` | `key: "amount"` |
| 행 안의 객체 | 점으로 이은 `key` | `key: "customer.name"` |
| 행 안의 목록 | 점으로 이은 `key`와, 값을 하나로 줄이는 `reduce` | `key: "items.quantity", reduce: "sum"` |
| 행에 없어서 계산할 값 | `id`와 `value` | `id: "vat", value: (row) => row.amount * 0.1` |
| 없음. 표에는 숨기고 필터로만 씁니다. | `id`와 `hidden: "always"` | `{ type: "relation", id: "items", header: "품목", hidden: "always", fields }` |

`key`나 `id`는 열의 ID가 됩니다. 정렬, 필터, 주소, 프리셋이 모두 이 ID로 열을 찾습니다. 한 표에서 ID가 겹치면 오류가 납니다. 계산한 값도 필터, 정렬, 그룹핑, 내보내기에 그대로 쓰입니다([계산 열](guides/computed-columns.md)). `reduce`를 적은 열의 ID는 `items.quantity:sum`입니다([목록의 값 줄이기](guides/computed-columns.md#목록의-값을-하나로-줄이기--reduce)).

## 공통 옵션

<a id="머리글과-열-배치-정하기"></a>
<a id="조회와-집계-설정하기"></a>

### 자주 쓰는 옵션

| 옵션 | 뜻 | 기본값 |
|---|---|---|
| `header` | 헤더, 필터, 내보낸 파일에 쓰는 이름 | 꼭 적습니다 |
| `size` | 열 너비(px). `minSize`와 `maxSize`로 사용자가 조절할 범위를 정합니다. | 남는 너비를 똑같이 나눔([열 너비](guides/column-layout.md)) |
| `options` | 고를 수 있는 값의 목록([선택지](#선택지)) | 없음 |
| `filter` | `false`면 필터 입력칸을 숨깁니다. `"multiSelect"`면 여러 개를 고릅니다. | 종류에 맞는 입력칸 |
| `sort` | `false`면 정렬을 막습니다. | 정렬할 수 있음 |
| `hidden` | `true`면 처음에만 숨기고 사용자가 켤 수 있습니다. `"always"`면 표에 보이지 않고 필터에만 나옵니다. | 보임 |
| `pin` | `"left"`나 `"right"`에 고정한 채 시작합니다([열 배치](guides/column-layout.md)). | 고정 안 함 |
| `align` | 셀 정렬. `"left"`, `"center"`, `"right"` | 숫자는 오른쪽, 나머지는 가운데 |
| `cell` | 셀에 보여 줄 형식이나 직접 그리는 함수([셀 정의](cell-definition.md)) | 종류에 맞는 형식 |
| `edit` | `true`면 셀을 고칠 수 있습니다([편집](guides/editing.md)). | 고칠 수 없음 |
| `group` | `true`면 이 열로 그룹을 묶을 수 있습니다. 표에도 `features: { group: true }`가 있어야 합니다([그룹핑](guides/grouping.md)). | `false` |
| `agg` | 그룹마다 보여 줄 집계. `"sum"` 또는 `["sum", "avg"]` | 없음 |
| `total` | 표 맨 아래 합계 줄. 지금 페이지만 더합니다. `"sum"`, `"count"`, `"min"`, `"max"`, `"avg"` 중 하나([합계 줄](guides/aggregation.md#표-맨-아래-합계-줄--total)) | 없음 |

`filter`, `sort`, `group`, `cell`, `edit`에는 `true`나 문자열 대신 객체를 적어 더 자세히 정할 수 있습니다.

<a id="필터-옵션"></a>
<a id="입력-방식-고르기"></a>
<a id="적용-시점-정하기"></a>

### 세부 설정

| 옵션 | 정할 수 있는 것 |
|---|---|
| `filter: { … }` | 입력 방식(`variant`), 고를 수 있는 연산자(`operators`), 처음 값(`defaultValue`), 적용 시점(`apply`) 등. 전체 목록은 [필터 개요](guides/filters.md)에 있습니다. |
| `sort: { descFirst: true }` | 헤더를 처음 누를 때 내림차순으로 정렬합니다. |
| `sort: { expandsTo: ["province", "city"] }` | 이 열로 정렬할 때 다른 필드들을 차례로 비교합니다([정렬](guides/sorting.md)). |
| `group: { transform: "year_month" }` | 날짜나 금액을 구간으로 묶습니다. 사용자가 고를 구간은 `transforms`에 적습니다. 숫자 열은 적은 구간만 고를 수 있습니다. |
| `header: { label, tooltip }` | 헤더에 설명을 붙입니다. 마우스를 올리면 보입니다. |
| `align: { cell, header }` | 셀과 헤더를 따로 맞춥니다. 하나만 적으면 헤더는 셀을 따릅니다. |
| `agg: false` | 사용자가 메뉴에서 집계를 고르지 못하게 합니다. `total`과 함께 쓸 수 없습니다. |

대부분의 열로 그룹을 묶을 수 있게 하려면 표 옵션에 `columnDefaults: { group: true }`를 한 번만 적고, 뺄 열에 `group: false`를 적으세요.

기본 연산자로 표현할 수 없는 조건은 [직접 만든 필터 종류](customization.md#필터-kind-정의하기)를 `filter: { kind }`에 넣어 처리합니다.

## 선택지

`options`에는 고를 수 있는 값을 적습니다. 필터와 편집, 셀, 내보낸 파일이 모두 같은 목록을 씁니다.

<a id="저장값과-라벨-구별하기"></a>
<a id="목록-불러오기"></a>
<a id="사용을-중지한-값-처리하기"></a>

| 상황 | 적는 법 |
|---|---|
| 저장된 값을 그대로 보여 줄 때 | `options: ["대기", "완료"]` |
| 저장된 값과 보여 줄 이름이 다를 때 | `options: [{ value: "VIP", label: "최우수" }]` |
| 서버에서 목록을 받을 때 | `options: load(fetchCustomers)`. 표마다 한 번만 호출합니다. 함수가 쓰는 값이 바뀔 때 다시 받으려면 열을 `useMemo`로 감싸고 그 값을 의존성에 넣으세요. 표보다 위의 컴포넌트에서 열을 만들고 받은 목록을 그 상태에 담을 때도 `useMemo`가 필요합니다. |
| 앞에서 고른 값에 따라 목록이 줄어들 때 | `options: cascade({ … })`([종속 필터](guides/filters-cascade.md)) |
| 더 이상 쓰지 않는 값일 때 | `{ value: "OLD", label: "예전 등급", inactive: true }` |

`inactive` 항목은 이미 저장된 행과 필터에서는 이름이 보입니다. 편집할 때는 지금 값이 그 항목인 행에서만 목록에 나옵니다. 필터에서 고르는 모습은 [선택 · 목록 필터](guides/filters-list.md)에서 볼 수 있습니다.

<a id="머리글-묶기"></a>

## 여러 열에 공통 헤더 달기

여러 열을 `columns`로 감싸면 위에 헤더가 한 줄 더 생깁니다. 움직이고 고정하는 규칙은 [열 배치](guides/column-layout.md#묶음-머리글)에 있습니다.

```tsx
{ header: "고객", columns: [
  { type: "text", key: "customer.name", header: "이름" },
  { type: "text", key: "customer.grade", header: "등급" },
] },
```

<a id="재사용-열"></a>
<a id="옵션-복사하기"></a>
<a id="열-타입-확인하기"></a>

## 여러 표에서 같은 열 쓰기

### 공통 열 내보내기

열 객체를 파일 하나에 두고 표마다 가져옵니다. `as const satisfies KokoColumn<Order>`를 붙이면 필드 이름의 오타를 TypeScript가 찾아 줍니다.

```tsx check
// src/columns/product.tsx
import type { KokoColumn } from "kokotable";

export type Order = { idx: number; product: string };
export const productColumn = {
  type: "text", key: "product", header: "상품",
  options: ["P-1", "P-2"],
  filter: { variant: "multiSelect", operators: ["inArray", "notInArray"] },
} as const satisfies KokoColumn<Order>;
```

<a id="다른-표에서-덮어쓰기"></a>

바꿀 옵션만 뒤에 적습니다. `filter`처럼 객체인 옵션은 안쪽도 펼쳐야 나머지 설정이 남습니다.

```tsx check
// src/orderColumns.tsx
import { defineColumns } from "kokotable";
import { productColumn, type Order } from "./columns/product";

export const columns = defineColumns<Order>([{
  ...productColumn, header: "주문 상품", size: 240,
  filter: { ...productColumn.filter, defaultValue: ["P-1"] },
}]);
```

<a id="custom--앱이-열에-싣는-자료"></a>

## 앱에서만 쓰는 정보 — `custom`

엑셀 열 너비처럼 앱이 필요한 정보는 `custom`에 적고 `customOf`로 읽습니다. kokotable은 이 값을 쓰지 않습니다.

먼저 어떤 정보를 적을지 타입으로 선언합니다. 맨 위의 `import "kokotable"`이 있어야 kokotable의 원래 타입에 이 이름이 더해집니다.

```ts check
// src/kokotable.d.ts
import "kokotable";

declare module "kokotable" {
  interface ColumnCustom {
    exportWidth?: number;
  }
}
```

```ts check
// src/columns.ts
import { customOf, defineColumns } from "kokotable";

type Memo = { memo: string };
export const columns = defineColumns<Memo>([{ type: "text", key: "memo", header: "메모", custom: { exportWidth: 40 } }]);
export const width: number | undefined = customOf(columns[0])?.exportWidth;
```

## TanStack 옵션 쓰기 — `props`

위 옵션으로 안 되는 설정은 `props`에 TanStack Table의 열 옵션을 그대로 적습니다. 예를 들어 `props: { enableHiding: false }`는 사용자가 그 열을 숨기지 못하게 합니다. `props`는 다른 옵션보다 나중에 적용됩니다. `sortingFn`과 `filterFn`은 적어도 쓰이지 않습니다. 정렬과 필터는 서버와 같은 규칙으로 표가 직접 하기 때문입니다.

다음: [셀 정의](cell-definition.md)
