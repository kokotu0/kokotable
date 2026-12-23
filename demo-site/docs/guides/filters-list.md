# 선택 · 목록 필터

상태, 채널, 등급처럼 값이 정해진 열에서 목록을 열어 고르는 필터입니다. 열에 `options`를 주면 하나를 고르는 필터가 되고, `filter: "multiSelect"`를 더하면 여러 개를 고를 수 있습니다.

```tsx
const columns = defineColumns<Order>([
  { type: "text", key: "status", header: "상태", options: ["대기", "진행", "완료", "취소"] },   // 하나 고르기
  { type: "text", key: "customer.grade", header: "등급", filter: "multiSelect",                // 여러 개 고르기
    options: [{ value: "VIP", label: "우수 고객" }, { value: "NORMAL", label: "일반 고객" }] },
]);
```

저장된 값과 화면에 보일 이름이 다르면 `{ value, label }`로 적습니다. 화면에는 `label`이 보이고, 요청에는 `value`가 들어갑니다.

<a id="단일-선택-설정하기"></a>
<a id="저장값-확인하기"></a>

<!-- example: filters-list/select -->

<a id="연산자-고르기"></a>

## 연산자와 요청 값

| 찾으려는 것 | 연산자 | 화면의 이름 | 요청 값 |
|---|---|---|---|
| 고른 값 중 하나인 행 | `inArray`(기본) | 포함 | `["대기", "진행"]` |
| 고른 값을 뺀 나머지 | `notInArray` | 제외 | `["완료", "취소"]` |
| 고른 값 하나와 같은 행 | `equals` | 같음 | `"완료"` |
| 고른 값 하나와 다른 행 | `notEquals` | 다름 | `"완료"` |
| 두 값 사이에 있는 행 | `between` | 범위(초과·미만) | `["GOLD", "VIP"]` |

- 메뉴에는 `inArray`와 `notInArray`만 나옵니다. 나머지는 `filter.operators`에 적어야 합니다.
- `in`과 `inArrayFilter`는 `inArray`와, `notIn`은 `notInArray`와 같습니다.
- 여러 개 고르기와, 선택지가 10개를 넘는 하나 고르기에는 목록 안에 검색칸이 있습니다. Mantine 키트는 선택지 수와 관계없이 있습니다. 여기에 입력한 글자는 항목을 좁힐 뿐이고, 값을 골라야 조건이 됩니다.

<a id="여러-값-포함--제외"></a>
<a id="선택한-값만-찾기"></a>

## 여러 값 고르기

고른 값 중 하나라도 맞는 행이 나옵니다.

<!-- example: filters-list/in-array -->

<a id="선택한-값-제외하기"></a>

연산자를 `notInArray`로 바꾸면 고른 값을 뺀 나머지가 나옵니다.

<!-- example: filters-list/not-in-array -->

<a id="전체-선택과-조건-해제하기"></a>

고른 값을 모두 지우면 조건이 없어져 모든 행이 나옵니다. 하나를 고르는 목록에서는 ‘전체’를 고르면 됩니다. 선택지가 10개를 넘으면 ‘전체’ 대신 **조건 지우기**를 누르세요.

<!-- example: filters-list/all -->

- 여러 개를 고르는 목록의 ‘전체 선택’은 모든 값을 고르는 항목입니다. 조건을 지우는 것과 달리, 값이 없는 행은 나오지 않습니다. 열에 `allowEmpty: true`를 적었으면 값이 없는 행도 나옵니다.
- ‘전체’라는 이름을 쓰지 않으려면 `filter: { allOption: false }`를 주세요.

<a id="값이-없는-행과-빈-문자열-구분하기"></a>

## 비어 있는 행 찾기

`filter: { allowEmpty: true }`를 주면 목록에 ‘(비어 있음)’이 생깁니다.

<!-- example: filters-list/empty -->

‘(비어 있음)’을 고르면 값이 없는 행(`null`)과 빈 문자열(`""`)인 행이 모두 나옵니다. 요청에는 `"EMPTY"`가 들어갑니다. 제외할 때는 둘이 다르게 처리됩니다.

| 제외한 것 | `null`인 행 | `""`인 행 |
|---|---|---|
| ‘선물 포장’만 | 나오지 않음 | 나옴 |
| ‘선물 포장’과 ‘(비어 있음)’ | 나오지 않음 | 나오지 않음 |

`allowEmpty`는 목록에 항목을 보일지만 정합니다. 주소나 프리셋에 저장된 ‘(비어 있음)’ 조건은 이 옵션을 꺼도 적용됩니다.

<a id="선택지-비동기-조회--load"></a>

## 서버에서 선택지 받기 — `load`

선택지가 서버에 있으면 `options`에 `load(함수)`를 넣습니다. 함수는 `{ value, label }` 목록을 돌려줍니다.

```tsx
import { defineColumns, load } from "kokotable";

const columns = defineColumns<Order>([
  { type: "text", key: "customer.grade", header: "등급",
    options: load(async () => (await fetch("/api/grades")).json()) },
]);
```

<!-- example: filters-list/load -->

- 표가 처음 나타날 때 한 번 받습니다. 받는 동안 입력칸에 ‘불러오는 중’이 나옵니다.
- 행을 조회하는 요청과는 따로 보냅니다.
- 받지 못하면 목록이 비고, 표가 다시 나타날 때 다시 받습니다.

다른 열에서 고른 값에 따라 목록을 좁히려면 [종속 필터](filters-cascade.md)를 쓰세요.

<a id="값-하나--범위"></a>
<a id="한-값과-비교하기"></a>

## 값 하나로 비교하기 — `equals`

`equals`와 `notEquals`는 배열이 아니라 문자열 하나를 보냅니다. 그래서 하나를 고르는 필터에서만 쓸 수 있습니다.

<!-- example: filters-list/equals -->

<a id="특정-값-제외하기"></a>

<!-- example: filters-list/not-equals -->

<a id="양끝을-포함한-범위-지정하기"></a>

## 두 값 사이 찾기 — `between`

여러 개를 고르는 필터에 `operators: ["between"]`을 주면, 고른 두 값 사이에 있는 행을 찾습니다. 메뉴에는 ‘범위(초과·미만)’로 나오지만, 목록 필터에서는 고른 두 값도 **포함합니다**.

순서는 목록에 적은 순서가 아니라 저장된 값의 글자 순서입니다. 그래서 `GOLD`와 `VIP` 사이에는 `NORMAL`도 들어갑니다.

<!-- example: filters-list/between -->

첫 번째 값이 시작, 두 번째 값이 끝입니다. 거꾸로 골라도 순서를 바꿔 주지 않으므로 결과가 비게 됩니다. 값은 꼭 두 개를 고르세요. 개수가 다르면 두 모드의 결과가 달라집니다([클라이언트 / 서버 의미 일치](../client-server-parity.md#여전히-다를-수-있는-지점)).

## 알아둘 점

- 숫자 열에도 `options`를 줄 수 있습니다. 값은 문자열로 바꿔 비교하므로 `1`과 `"1"`은 같습니다.
- 더 쓰지 않는 값은 지우지 말고 `{ value, label, inactive: true }`로 두세요. 기존 행과 필터에 이름이 그대로 나옵니다.

다음 글: [참거짓 필터](filters-boolean.md)
