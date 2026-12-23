# 종속 필터

한 필터에서 고른 값에 따라 다른 필터의 선택지가 달라지는 기능입니다. 분류에서 ‘가구’를 고르면 상품 목록에 가구만 남는 것이 한 예입니다. 열의 `options`에 [`cascade`](../api-kokotable.md#cascade)를 넣어 만듭니다.

<a id="세-가지-설정-비교하기"></a>

화면의 모양에 따라 세 가지로 만들 수 있습니다.

| 만들려는 것 | 설정 | 한 번에 고르는 개수 |
|---|---|---|
| 분류 필터와 상품 필터를 따로 두고, 분류에 따라 상품을 좁히기 | [`cascade({ dependsOn, items })`](#분류에-따라-상품-좁히기) | 여러 개 가능 |
| 필터 하나에서 지역을 펼쳐 시 · 군까지 고르기 | [`cascade({ levels, items, tree: true })`](#한-필터에서-펼쳐-고르기) | 여러 개 |
| 열 하나로 여러 필드를 순서대로 정렬하기 | [`cascade({ levels, items })`](#열-하나로-여러-단계-정렬하기) | 하나. 목록은 좁혀지지 않습니다. |

`dependsOn`과 `levels`는 함께 쓸 수 없습니다.

## 분류에 따라 상품 좁히기

좁혀질 열(상품)의 `dependsOn`에 기준이 되는 열(분류)의 `key`를 적습니다. `items`의 각 항목에는 어느 분류에 속하는지 `parent`로 적습니다.

```tsx
import { cascade, defineColumns } from "kokotable";

const columns = defineColumns<Product>([
  {
    type: "number", key: "major", header: "분류", filter: "multiSelect",
    options: [{ value: 1, label: "식품" }, { value: 2, label: "가전" }],
  },
  {
    type: "number", key: "minor", header: "상품", filter: "multiSelect",
    options: cascade({
      dependsOn: "major",
      items: [
        { value: 11, label: "과일", parent: 1 },   // parent는 분류의 value
        { value: 21, label: "냉장고", parent: 2 },
      ],
    }),
  },
]);
```

<!-- example: filters-cascade/category-product -->

<a id="상품-선택지가-비었을-때"></a>
<a id="상위-값을-바꾼-뒤-선택-확인하기"></a>

- 분류를 고르기 전에는 상품 목록이 비어 있습니다. 분류를 여러 개 고르면 그 분류들의 상품이 모두 나옵니다.
- 분류를 바꾸면 새 분류에 없는 상품은 선택에서 빠집니다. 남은 상품이 없으면 상품 조건도 없어집니다.
- 주소, 프리셋, `initial`로 넣은 상품은 처음에는 그대로 있습니다. 분류든 다른 열이든 필터를 하나라도 바꾸면, 고른 분류에 없는 상품은 빠집니다.
- `parent`와 분류의 값은 문자열로 바꿔 비교합니다. `1`과 `"1"`은 같습니다. 분류를 골랐는데도 목록이 비어 있으면 두 값이 같은지 확인하세요.

<a id="지역에-따라-고객-좁히기"></a>
<a id="선택지-불러오기"></a>

### 서버에서 목록 받기

`items`에 `load(함수)`를 넣으면 표가 처음 나타날 때 한 번 받습니다. 받는 동안에는 이미 고른 값을 지우지 않습니다. 아래 예제에서는 지역을 고르면 그 지역의 고객만 목록에 남습니다.

<!-- example: filters-cascade/region-customer -->

<a id="요청에-포함된-값-확인하기"></a>

분류와 상품의 관계는 화면에서만 씁니다. 서버는 `major`가 `[1]`이고 `minor`가 `[11]`이라는 보통의 선택 조건을 열마다 받습니다. 그래서 서버에 따로 준비할 것이 없습니다.

<a id="트리에서-여러-지역-고르기"></a>

## 한 필터에서 펼쳐 고르기

`levels`에 위에서 아래로 이어지는 필드를 적고 `tree: true`를 줍니다. 필터를 열면 지역을 펼쳐 시 · 군을 고를 수 있습니다. 지역을 통째로 고를 수도 있습니다.

```tsx
{
  type: "text", key: "customer.region", header: "지역",
  options: cascade({
    levels: ["customer.region", "customer.city"],
    tree: true,
    items: [
      { value: "서울", label: "서울" },
      { value: "강남구", label: "강남구", parent: "서울" },
    ],
  }),
}
```

요청에서는 단계마다 조건이 하나씩 만들어집니다.

| 고른 것 | 지역(`customer.region`) | 시 · 군(`customer.city`) |
|---|---|---|
| 경기도 전체 | 경기 | 조건 없음 |
| 서울 › 강남구 | 서울 | 강남구 |
| 경기도 전체와 서울 › 강남구 | 경기, 서울 | 경기의 모든 시 · 군, 강남구 |

단계의 조건을 모두 만족하는 행이 나옵니다. 그래서 아래 단계의 값은 위가 달라도 겹치지 않아야 합니다. 값이 ‘중구’로 같으면 ‘서울 중구’와 ‘부산 해운대구’를 골랐을 때 ‘부산 중구’도 나옵니다. 이럴 때는 이름 대신 지역 코드를 값으로 쓰세요.

<a id="단계-필드를-가진-한-열--levels"></a>

## 열 하나로 여러 단계 정렬하기

`tree` 없이 `levels`만 주면, 열 하나가 여러 필드를 대표합니다. 이 열로 정렬하면 `levels`에 적은 필드 순서대로 정렬합니다. 필터는 열의 `key` 하나에만 적용되고, 목록은 좁혀지지 않습니다.

```tsx
{
  type: "text", key: "customer.grade", header: "등급",
  options: cascade({ levels: ["customer.grade", "customer.region"], items: ["VIP", "GOLD", "NORMAL"] }),
}
```

<!-- example: filters-cascade/levels -->

<a id="트리-없이-여러-값-고르기"></a>

기본은 하나만 고르는 필터입니다. 여러 개를 고르게 하려면 열에 `filter: "multiSelect"`를 더하세요.

<a id="그룹-설정에서-묶는-단계-고르기"></a>

## `levels`를 쓸 때 알아둘 점

- 열의 `key`와 `levels`에는 행에 실제로 있는 필드를 적으세요. 보통 `key`는 첫 단계와 같게 둡니다. 없는 필드를 적으면 클라이언트 모드에서는 결과가 비고, 서버 모드에서는 오류가 납니다.
- 이 열로 그룹핑하면 단계별로 나눠 묶을지, 한 그룹으로 묶을지 고를 수 있습니다([두 필드를 합친 열로 묶기](grouping.md#두-필드를-합친-열로-묶기)).

다음 글: [필터 구역 배치](filter-layout.md)
