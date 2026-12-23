# 참거짓 필터

입금 여부처럼 값이 참 아니면 거짓인 열(`type: "boolean"`)을 거르는 필터입니다. 목록에서 ‘참’이나 ‘거짓’을 고릅니다. ‘전체’를 고르면 조건이 없어집니다.

```tsx
const columns = defineColumns<Order>([
  { type: "boolean", key: "paid", header: "입금" },
]);
```

| 찾으려는 것 | 고를 것 | 요청 값 |
|---|---|---|
| 입금한 주문 | 참 | `"true"` |
| 입금하지 않은 주문 | 거짓 | `"false"` |
| 입금 여부가 기록되지 않은 주문 | (비어 있음). [`allowEmpty`](#값이-없는-행-찾기)를 켜야 나옵니다. | `"EMPTY"` |

연산자는 `equals` 하나뿐이라 메뉴가 없습니다.

<a id="입금-여부-고르기"></a>
<a id="미입금-주문-찾기"></a>

## 거짓인 행 찾기

<!-- example: filters-boolean/false -->

<a id="입금한-주문-찾기"></a>

## 참인 행 찾기

<!-- example: filters-boolean/true -->

<a id="값-없음"></a>

## 값이 없는 행 찾기

값이 없는 셀은 ‘참’에도 ‘거짓’에도 맞지 않습니다. 이런 행을 찾으려면 `filter: { allowEmpty: true }`로 목록에 ‘(비어 있음)’을 넣으세요.

```tsx
{ type: "boolean", key: "confirmed", header: "확인", filter: { allowEmpty: true } }
```

<!-- example: filters-boolean/empty -->

0이나 빈 문자열은 값이 없는 것으로 보지 않습니다.

<a id="여러-상태-중-하나라도-맞는-주문-찾기"></a>

## 여러 상태를 함께 고르기

‘거짓’과 ‘(비어 있음)’을 함께 찾아야 할 때도 있습니다. `filter.render`에 여러 개를 고르는 입력칸 `MultiSelectFilterInput`을 넣으세요. 고른 값 중 하나라도 맞는 행이 나옵니다.

```tsx
import { MultiSelectFilterInput } from "kokotable/table";

{ type: "boolean", key: "paid", header: "입금",
  filter: { allowEmpty: true, render: (field) => <MultiSelectFilterInput field={field} /> } }
```

<!-- example: filters-boolean/multiple -->

<a id="직접-보낼-값-확인하기"></a>

## 코드에서 값 넣기

코드에서는 `true`와 `false`, `1`과 `0`을 넣을 수 있습니다. `"true"`나 `"0"`처럼 문자열로 적어도 되고, 대소문자와 앞뒤 공백은 무시합니다. 배열로 넣으면 하나라도 맞는 행을 찾습니다.

```tsx
table.filters.set("paid", false);
table.filters.set("paid", ["false", "EMPTY"]);   // 거짓이거나 값이 없는 행
table.apply();                                   // 적용 시점이 "button"일 때
```

그 밖의 값을 넣으면 두 모드 모두 오류 화면이 나옵니다.

다음 글: [구조 값 필터](filters-structured.md)
