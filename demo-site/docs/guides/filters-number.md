# 숫자 필터

숫자 열(`type: "number"`)에서 범위나 기준값에 맞는 행을 찾는 필터입니다. 기본 입력칸에는 최소와 최대를 넣고, 두 값을 모두 포함합니다. 한 값과 비교하려면 `filter.operators`에 연산자를 추가하세요.

```tsx
const columns = defineColumns<Order>([
  { type: "number", key: "amount", header: "금액" },   // 기본: 범위 · 범위 밖 · 비어 있음
  { type: "number", key: "quantity", header: "수량",
    filter: { operators: ["greaterThanOrEqualTo", "equals"], defaultValue: 3 } },   // 처음부터 3개 이상
]);
```

<a id="연산자와-요청-값-고르기"></a>

## 연산자 고르기

| 찾으려는 것 | 연산자 | 화면의 이름 | 요청 값 |
|---|---|---|---|
| 10만 원부터 50만 원까지 | `betweenInclusive`(기본) | 범위 | `[100000, 500000]` |
| 10만 원 초과 50만 원 미만 | `between` | 범위(초과·미만) | `[100000, 500000]` |
| 10만 원 미만이거나 50만 원 초과 | `outsideRange` | 범위 밖 | `[100000, 500000]` |
| 정확히 3개 | `equals` | 같음 | `3` |
| 3개가 아닌 것 | `notEquals` | 다름 | `3` |
| 10만 원 미만 | `lessThan` | 미만 | `100000` |
| 10만 원 이하 | `lessThanOrEqualTo` | 이하 | `100000` |
| 10만 원 초과 | `greaterThan` | 초과 | `100000` |
| 10만 원 이상 | `greaterThanOrEqualTo` | 이상 | `100000` |
| 값이 없는 셀 | `isEmpty` | 비어 있음 | `true`. 입력칸이 없습니다. |
| 번호 여러 개 중 하나 | `inArray` | 포함 | `[1024, 1031]` |
| 번호 여러 개를 뺀 나머지 | `notInArray` | 제외 | `[1024, 1031]` |

<a id="범위"></a>
<a id="양끝-포함하기"></a>

## 범위로 찾기

기본 연산자 `betweenInclusive`는 양끝 값을 포함합니다.

<!-- example: filters-number/between-inclusive -->

<a id="경곗값-제외하기"></a>

`between`은 양끝 값을 뺍니다.

<!-- example: filters-number/between -->

<a id="범위-밖-찾기"></a>

`outsideRange`는 `betweenInclusive`의 반대입니다. 정상 범위를 벗어난 값을 찾을 때 씁니다.

<!-- example: filters-number/outside-range -->

<a id="하한이나-상한만-지정하기"></a>

### 한쪽만 입력할 때

최소나 최대 하나만 넣어도 됩니다. 비운 값은 요청에 `null`로 들어갑니다. 최소에 10만 원만 넣었을 때의 결과는 다음과 같습니다.

| 연산자 | `[100000, null]`의 결과 |
|---|---|
| `betweenInclusive` | 10만 원 이상 |
| `between` | 10만 원 이상. 한쪽만 넣으면 이 연산자도 입력한 값을 포함합니다(날짜 필터는 뺍니다). |
| `outsideRange` | 10만 원 미만 |

둘 다 비우면 조건이 없어집니다. 최소를 최대보다 크게 넣어도 순서를 바꿔 주지 않습니다.

<a id="숫자-입력하기"></a>

<!-- example: filters-number/input -->

입력칸에는 쉼표, 음수, 소수를 넣을 수 있습니다. 숫자로 읽을 수 없는 글자를 넣으면 조건이 없어집니다.

<a id="한-값과-견주기"></a>
<a id="일치-여부-확인하기"></a>

## 한 값과 비교하기

같은 값은 `equals`, 다른 값은 `notEquals`로 찾습니다.

<!-- example: filters-number/equals -->

<a id="일치하는-값-제외하기"></a>

<!-- example: filters-number/not-equals -->

<a id="미만-찾기"></a>

기준보다 작은 값은 `lessThan`, 기준값까지 포함하려면 `lessThanOrEqualTo`를 씁니다.

<!-- example: filters-number/less-than -->

<a id="이하-찾기"></a>

<!-- example: filters-number/less-or-equal -->

<a id="초과-찾기"></a>

기준보다 큰 값은 `greaterThan`, 기준값까지 포함하려면 `greaterThanOrEqualTo`를 씁니다.

<!-- example: filters-number/greater-than -->

<a id="이상-찾기"></a>

<!-- example: filters-number/greater-or-equal -->

## 번호 여러 개로 찾기

`operators`에 `inArray`를 넣으면 숫자를 여러 개 넣을 수 있습니다. 번호를 쉼표로 구분해 입력하세요. 그중 하나와 같은 행이 나옵니다.

```tsx
{ type: "number", key: "idx", header: "번호", filter: { operators: ["inArray", "equals"] } }
```

`notInArray`는 입력한 번호를 뺀 나머지를 찾습니다. 두 연산자는 `operators: "all"`에 들어 있지 않으므로 직접 적어야 합니다.

<a id="비어-있음"></a>

## 값이 없는 셀 찾기

값이 없는 셀은 `isEmpty`로만 찾습니다. `notEquals`나 `notInArray`로 찾아도 나오지 않습니다. 0은 값이 있는 것으로 봅니다.

<!-- example: filters-number/empty -->

다음 글: [날짜 필터](filters-date.md)
