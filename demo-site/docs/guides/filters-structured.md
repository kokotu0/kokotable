# 구조 값 필터

주문에 딸린 품목처럼 행 하나에 목록이 들어 있을 때, 그 목록의 내용으로 행을 찾는 필터입니다. ‘이어폰을 5개 넘게 담은 주문’ 같은 조건을 만들 수 있습니다.

| 찾으려는 것 | 방법 |
|---|---|
| 상품명에 ‘이어폰’이 들어가고 수량이 5개를 넘는 품목이 있는 주문 | [관계 필터](#관계-필터) `type: "relation"` |
| 상품 A를 3개 이상, 상품 B를 1개 이상 담은 주문 | [선형 필터](#선형-필터) `type: "linear"` |
| 품목의 수량을 모두 더해 10개를 넘는 주문 | [합계 열](computed-columns.md#목록의-값을-하나로-줄이기--reduce) `reduce: "sum"` |
| VIP 고객의 주문처럼, 연결된 대상이 하나일 때 | [보통 열](#연결된-대상이-하나일-때) `key: "customer.grade"` |
| 예정 기간이나 실제 기간에 어떤 날짜가 들어가는 주문 | [직접 만든 필터](#직접-만드는-필터) |

목록 안의 행 하나를 ‘자식’이라고 부릅니다. 주문에서는 품목 하나가 자식입니다.

<a id="관계-필터--품목에-조건-걸기"></a>

## 관계 필터

자식의 필드에 조건을 넣어 찾습니다. `key`에는 목록이 있는 필드를, `fields`에는 조건을 걸 자식의 필드를 적습니다.

```tsx
type Order = { order_no: string; items: { quantity: number; product: { name: string } }[] };

const columns = defineColumns<Order>([
  { type: "text", key: "order_no", header: "주문번호" },
  {
    type: "relation", key: "items", header: "품목",
    fields: [
      { key: "product.name", header: "상품명", type: "text" },
      { key: "quantity", header: "수량", type: "number" },
    ],
    cell: ({ row }) => row.items.map((item) => `${item.product.name} ×${item.quantity}`).join(", "),
  },
]);
```

입력칸을 누르면 조건을 만드는 창이 열립니다. **조건 추가 (그룹 안은 AND)** 는 같은 묶음에 조건을 더하고, **조건 묶음 추가**는 새 묶음을 만듭니다. 버튼 이름의 ‘그룹’은 묶음을, ‘AND’는 모두 만족해야 한다는 뜻입니다.

<!-- example: filters-structured/relation-items -->

<a id="한-품목에-적용할-조건-묶기"></a>

### 한 묶음과 여러 묶음의 차이

한 묶음의 조건은 자식 하나가 모두 만족해야 합니다. ‘이어폰’과 ‘5개 초과’를 어떻게 묶는지에 따라 결과가 달라집니다.

| 주문의 품목 | 한 묶음에 두 조건 | 두 묶음으로 나누고 ‘모두’ |
|---|---|---|
| 이어폰 6개 | 나옴 | 나옴 |
| 이어폰 1개, 케이블 6개 | 나오지 않음 | 나옴 |

묶음이 여러 개일 때 어떻게 합칠지는 연산자가 정합니다.

<a id="관계-필터-연산자-고르기"></a>

| 연산자 | 화면의 이름 | 뜻 |
|---|---|---|
| `hasAny`(기본) | 하나라도 | 묶음 중 하나라도 맞는 자식이 있는 행 |
| `hasAll` | 모두 | 묶음마다 맞는 자식이 있는 행 |
| `hasChild` | 자식 있음 | 자식이 하나라도 있는 행. 조건은 넣지 않습니다. |
| `hasNotChild` | 자식 없음 | 자식이 없는 행. 조건은 넣지 않습니다. |

<a id="입력-종류-고르기"></a>

### 조건을 걸 필드 — `fields`

| 옵션 | 뜻 |
|---|---|
| `key` | 자식 안의 필드. `"product.name"`처럼 점으로 이어 더 안쪽을 가리킬 수 있습니다. |
| `header` | 조건 창에 보일 이름 |
| `type` | 값의 종류. 아래 표에서 고를 수 있는 비교 방법을 정합니다. |
| `operators` | 비교 방법을 직접 정할 때. 첫 항목이 처음 값입니다. |
| `options` | `select`와 `tree`의 선택지. `tree`에는 `{ value, label, parent }`로 위 단계의 값을 함께 적습니다. 둘 다 `load(함수)`로 받을 수 있고, 조건 창을 열 때 한 번 호출합니다. |
| `levels` | `tree`에서 위에서 아래로 이어지는 필드. 예: `["product.category", "product.name"]`. 이때 `key`는 다른 항목과 겹치지 않는 이름이면 됩니다. |

`key`와 `levels`의 오타는 TypeScript가 찾아 줍니다. `fields`를 변수로 빼 두려면 쓸 필드를 타입에 적으세요. 예: `const fields: RelationField<"product.name" | "quantity">[] = […]`

<a id="필드별-연산자-지정하기"></a>

| `type` | 비교 방법(첫 항목이 처음 값) |
|---|---|
| `text` | `contains` · `notContains` · `equals` · `notEquals` · `startsWith` · `endsWith` · `empty` · `notEmpty` |
| `number` | `equals` · `notEquals` · `greaterThan` · `lessThan` · `greaterThanOrEqualTo` · `lessThanOrEqualTo` |
| `boolean` | `equals` · `notEquals` |
| `select` | `equals`. 선택지에서 하나를 고릅니다. |
| `tree` | `equals`. 분류를 펼쳐 상품을 고르는 것처럼 단계별로 고릅니다. |
| `isNull` | `isNull` · `isNotNull`. 값이 있는지만 봅니다. |
| 생략 | 위의 비교 방법을 모두 고를 수 있고, 처음 값은 `equals`입니다. |

<a id="목록-안의-목록"></a>

### 목록 안의 목록에 조건 걸기

품목마다 부품이 여러 개라면 `key`에 `items.parts`처럼 안쪽 목록을 적습니다. ‘다리이면서 8개를 넘는 부품이 있는 주문’을 찾는 필터입니다.

```tsx check
import { defineColumns } from "kokotable";

type Order = { order_no: string; items: { product: string; parts: { name: string; quantity: number }[] }[] };

export const columns = defineColumns<Order>([
  { type: "text", key: "order_no", header: "주문번호" },
  {
    type: "relation", key: "items.parts", header: "부품", hidden: "always",
    fields: [
      { key: "name", header: "부품명", type: "text" },
      { key: "quantity", header: "수량", type: "number" },
    ],
  },
]);
```

**같은 부품이 두 조건을 모두 만족해야 하면 필터를 `items.parts`에 걸어야 합니다.** `items`에 걸고 `fields`에 `parts.name`과 `parts.quantity`를 적으면, 한 품목 안의 서로 다른 부품이 조건을 하나씩 만족해도 나옵니다.

| 한 품목의 부품 | `items.parts`에 건 필터 | `items`에 건 필터 |
|---|---|---|
| 다리 9개 | 나옴 | 나옴 |
| 다리 4개, 상판 9개 | 나오지 않음 | 나옴 |

- `hasNotChild`는 어느 품목에도 부품이 없는 주문을 찾습니다.
- 서버 모드에서는 **Python 서버만** 지원합니다. Node, Rust, Java 서버는 400을 돌려줍니다.
- 안쪽 목록을 찾는 조건은 행이 많으면 느려집니다. 부품에서 품목을, 품목에서 주문을 가리키는 열(외래 키)에 인덱스를 만드세요. 주문 3만 건에 조건 묶음 다섯 개를 모두 만족하게 걸었을 때, SQLite에서 인덱스가 없으면 141초, 있으면 0.07초였습니다.
- `key`는 세 단계까지 적습니다. 더 깊은 목록은 `key` 대신 `id`에 경로를 적고 `hidden: "always"`를 줍니다.

<a id="요청에서-비교-연산자-이름-확인하기"></a>

### 요청에 들어가는 값

이어폰을 5개 넘게 담은 주문을 찾는 값입니다. `initial.filters`나 `table.filters.set`에도 같은 형식으로 넣습니다.

```ts
{
  groups: [
    { conditions: [
      { column: "product.name", operator: "contains", value: "이어폰" },
      { column: "quantity", operator: "greaterThan", value: 5 },
    ] },
  ],
}
```

세 연산자는 요청에서 이름이 바뀝니다. `greaterThanOrEqualTo`는 `greaterThanOrEqual`로, `lessThanOrEqualTo`는 `lessThanOrEqual`로, `isNotNull`은 값이 `false`인 `isNull`로 들어갑니다. 서버를 직접 만든다면 이 이름을 받아야 합니다.

<a id="자재-여러-개-고르기"></a>

### 상품을 여러 개 골라 찾기

조건 창 대신 상품 목록에서 고르게 할 수도 있습니다. 아래 예제는 `filter.render`에 여러 개를 고르는 입력칸을 넣고, 고른 상품마다 묶음을 하나씩 만듭니다. 연산자가 `hasAny`이므로 고른 상품 중 하나라도 담은 주문이 나옵니다.

<!-- example: filters-structured/purchase-items -->

<a id="자재-선택-해제하기"></a>

- 두 상품을 한 묶음에 넣으면 안 됩니다. 품목 하나가 두 상품일 수는 없으므로 결과가 비게 됩니다.
- 서버는 묶음을 20개까지 받고, 넘으면 400으로 거절합니다. 예제는 그 전에 막고 알려 줍니다. 한도는 Python 서버의 `TableLimits(max_relation_groups=…)`에서 바꿉니다.
- 선택을 모두 지울 때는 `field.onChange(undefined)`를 호출하세요. 빈 목록 `{ groups: [] }`을 넣으면 ‘자식이 있는 행’을 찾는 조건이 됩니다.

### 알아둘 점

- 클라이언트 모드에서는 행에 자식 목록이 들어 있어야 합니다.
- 자식이 없는 행은 ‘하나라도’와 ‘모두’에 맞지 않습니다.
- 자식의 필드에 값이 없으면 `isNull`과 `empty` 말고는 어떤 비교에도 맞지 않습니다. `empty`는 빈 문자열과 띄어쓰기만 있는 값에도 맞습니다.
- 서버 모드에서 비교할 값으로 `null`을 보내면 400입니다. 빈 값은 `isNull`이나 `empty`로 찾으세요.
- `contains` · `startsWith` · `endsWith`는 대소문자를 무시합니다. `equals`는 두 값이 숫자로 읽히면 숫자로 비교합니다.
- 표에는 보이지 않고 필터에만 쓰려면 `key` 대신 `id`를 적고 `hidden: "always"`를 주세요.

<a id="주문에-연결된-고객-한-명의-등급으로-거르기"></a>

## 연결된 대상이 하나일 때

주문마다 고객이 한 명이면 관계 필터가 필요 없습니다. `key`에 `customer.grade`처럼 점으로 이은 필드를 적으면 텍스트나 선택 필터를 그대로 쓸 수 있습니다.

<!-- example: filters-structured/to-one-paths -->

<a id="선형-필터--무엇을-몇-개"></a>

## 선형 필터

어떤 항목이 몇 개 들어 있는지로 찾습니다. ‘상품 A 3개 이상, 상품 B 1개 이상’처럼 항목과 수량을 짝지어 적습니다. 주문의 품목은 한 예입니다. 제품에 들어가는 부품 수처럼 항목과 수량이 있는 목록이면 쓸 수 있습니다.

```tsx
{
  type: "linear", key: "items", header: "구성(수량)",
  config: { relation: "items", target_fk: "product_idx", quantity_field: "quantity" },
  editor: { label: "상품", searchFn: searchProducts },   // (검색어) => Promise<{ idx, name, code? }[]>
}
```

<!-- example: filters-structured/linear-items -->

<a id="선형-필터-연산자-고르기"></a>

| 연산자 | 화면의 이름 | 뜻 |
|---|---|---|
| `linearContains`(기본) | 수량 포함 | 항목이 있고 수량 조건도 맞는 행 |
| `linearExists` | 존재 | 수량과 상관없이 항목이 있는 행 |
| `linearExact` | 정확히 | 적은 항목만 있고 수량도 똑같은 행 |

<a id="대상-필드-연결하기"></a>

`config`는 자식의 어느 필드를 볼지 정합니다. 이 값은 요청에도 들어갑니다.

| `config` | 뜻 | 기본값 |
|---|---|---|
| `relation` | 자식 목록이 있는 필드 | 열 ID |
| `target_fk` | 자식에서 항목의 번호가 있는 필드 | `"idx"` |
| `quantity_field` | 자식에서 수량이 있는 필드 | `"quantity"` |

`target_fk`에는 `product.idx`처럼 점으로 이은 필드를 쓸 수 없습니다. 자식에 바로 있는 필드를 적으세요. 값의 타입도 고른 항목의 번호와 같아야 합니다.

<a id="검색-후보-제공하기"></a>

`editor`는 입력칸의 모양을 정합니다. 요청에는 들어가지 않습니다.

| `editor` | 뜻 | 기본값 |
|---|---|---|
| `label` | 항목을 고르는 입력칸의 이름 | ‘대상’ |
| `searchFn` | 입력한 글자로 항목을 찾는 함수. 입력을 멈추면 호출합니다. | 없음 |
| `options` | `searchFn` 대신 쓸 고정 목록 | 없음 |
| `enableQuantity` | 수량 입력칸을 보일지 | `true` |

`searchFn`과 `options`가 모두 없으면 사용자가 항목의 번호를 직접 입력해야 합니다.

<a id="상품과-수량-조건-지정하기"></a>

### 수량을 비교하는 방법

상품 번호 1을 3개 이상 담은 주문을 찾는 요청입니다.

```json
{
  "columnFilters": [{
    "id": "items",
    "value": {
      "relation": "items", "mode": "contains", "match_all": true,
      "target_fk": "product_idx", "quantity_field": "quantity",
      "terms": [{ "target_idx": 1, "quantity": 3, "quantity_op": "gte" }]
    }
  }],
  "columnFilterFns": { "items": "linearContains" }
}
```

| `quantity_op` | 수량이 3일 때 |
|---|---|
| `gte`(기본) | 3개 이상 |
| `gt` | 3개 초과 |
| `eq` | 정확히 3개 |
| `lte` | 3개 이하 |
| `lt` | 3개 미만 |

- 수량을 비우면 항목이 있는지만 봅니다.
- 수량은 자식 하나씩 비교하고 합치지 않습니다. 같은 상품이 1개와 2개로 나뉘어 있으면 ‘3개 이상’에 맞지 않습니다.
- 항목을 여러 개 적으면 ‘모든 항목 충족’(`match_all`)이 켜졌을 때는 모두, 꺼졌을 때는 하나만 맞아도 됩니다.
- ‘정확히’는 `quantity_op`와 `match_all`을 쓰지 않습니다. 적은 항목이 모두 같은 수량으로 있고 다른 항목이 없어야 합니다.
- 값을 직접 만들 때는 `relation`을 꼭 넣으세요. `match_all`에는 `true`나 `false`만, `mode`에는 `contains`, `exists`, `exact`만 적습니다. 다른 값을 보내면 서버가 400을 돌려줍니다.
- `mode`는 연산자와 맞추세요. 어긋나면 두 모드의 결과가 달라집니다([클라이언트 / 서버 의미 일치](../client-server-parity.md#여전히-다를-수-있는-지점)).

<a id="직접-만드는-판정--발주일-필터"></a>

## 직접 만드는 필터

위의 필터로 나타낼 수 없는 규칙은 [`defineFilterKind`](../customization.md#필터-kind-정의하기)로 만듭니다. 아래 예제는 고른 날짜가 예정 기간이나 실제 기간에 들어가는 주문을 찾습니다. 날짜 입력칸은 그대로 쓰고 비교 방법만 바꿨습니다.

<!-- example: filters-structured/purchase-schedule -->

```ts
client: (_cell, day, { row }) =>
  (row.plan_from <= day && day <= row.plan_to) ||
  (row.done_from != null && row.done_to != null && row.done_from <= day && day <= row.done_to),
```

비교 함수는 셋째 인자의 `row`에서 다른 열의 값도 읽을 수 있습니다. 이 함수는 클라이언트 모드에서만 쓰입니다. 서버 모드에서 쓰려면 서버의 조회 API에 같은 조건을 직접 만들어야 합니다.

## 열에 공통으로 적용되는 것

- 관계 열과 선형 열은 정렬할 수 없습니다.
- [전역 검색](search.md)은 이 열을 찾지 않습니다. 품목의 상품명으로 검색하려면 표 옵션에 `searchIn: ["items.product.name"]`처럼 필드를 적으세요.
- 여러 숫자를 한 셀에 합쳐 보여 주는 `composite` 열에는 필터가 없습니다. 필터에 쓸 숫자 열을 `hidden: "always"`로 따로 만드세요.

다음 글: [종속 필터](filters-cascade.md)
