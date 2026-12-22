# 계산 열

계산 열은 행에 없는 값을 **개발자가 정한 식**으로 계산해 보여 주는 열입니다. 단가와 수량만 있는 데이터에 품목 금액을 더할 때 씁니다.

| 식을 정하는 사람 | 쓸 기능 |
|---|---|
| 개발자가 코드에 적습니다. | 계산 열(이 글) |
| 사용자가 화면에서 입력합니다. | [식 열](formula-columns.md) |

<a id="열에서-계산--value"></a>

## 열에 계산식 적기 — `value`

`key` 대신 열의 ID가 될 `id`와, 행을 받아 값을 돌려주는 `value`를 적습니다.

```tsx
{ type: "number", id: "line_total", header: "품목 금액", agg: "sum",
  value: (row) => row.unit_price * row.quantity },
{ type: "text", id: "customerLabel", header: "고객 표시",
  value: (row) => `${row.customer.name} (${row.customer.grade})` },
```

<!-- example: computed-columns/row-fields -->

**해 볼 것**

1. 품목 금액의 최솟값에 `300000`을 넣으세요. 계산한 금액이 30만 원 이상인 행만 남습니다.
2. **10% 할인**을 켜세요. 할인한 금액으로 다시 걸러서 행이 줄어듭니다.

클라이언트 모드에서는 계산한 값이 셀뿐 아니라 필터, 검색, 정렬, 그룹핑, 집계, 피벗, 내보내기에 모두 쓰입니다. 서버 모드에서는 [서버에도 같은 계산이 있어야 합니다](#서버-모드에서는).

<a id="고객-이름과-등급으로-정렬하기"></a>

여러 필드를 합친 글자도 하나의 열처럼 정렬하고 거를 수 있습니다.

<!-- example: computed-columns/relation -->

**해 볼 것**: **고객 표시** 헤더를 눌러 정렬한 뒤 **등급 먼저 표시**를 켜세요. 이름순이던 주문이 등급순으로 바뀝니다.

### 계산 함수를 쓸 때 주의할 점

- **같은 행이면 늘 같은 값**을 돌려주세요. 표가 같은 행의 값을 여러 번 계산하므로 `Math.random()`이나 현재 시각을 쓰면 결과가 흔들립니다.
- **무거운 계산은 피하세요.** 정렬할 때마다 여러 번 호출합니다. 오래 걸리는 계산은 데이터를 받을 때 행에 미리 넣어 두세요.
- **빈 값, 반올림, 0으로 나누기**는 함수 안에서 정하세요. `null`을 돌려주면 일반 열의 빈 값처럼 정렬에서 맨 뒤로 갑니다.
- 계산 열은 고칠 수 없습니다. 단가를 고치면 품목 금액이 다시 계산됩니다.

보여 주는 모양만 바꾸려면 계산 열 대신 [셀 정의](../cell-definition.md)를 쓰세요. 정렬과 필터는 원래 값 그대로 동작합니다.

<a id="열-id와-서버-필드-이름-맞추기"></a>

## 서버 모드에서는

서버는 `value` 함수를 받지 않고 열 ID와 조건만 받습니다. 그래서 **서버에도 같은 ID의 계산 필드**를 등록해야 합니다. 서버가 모르는 ID로 거르거나 정렬하면 400 오류를 돌려줍니다. 빈 값과 반올림 규칙도 양쪽을 똑같이 맞추세요.

<!-- example: computed-columns/server-fields -->

**해 볼 것**: 상단 **데모 설정**에서 **데이터 모드**를 번갈아 바꾸세요. 클라이언트는 함수로, 서버는 SQL로 계산하지만 첫 행과 전체 건수가 같습니다.

<a id="python에서-계산식-등록하기"></a>

### Python 서버에 등록하기

`koko-table-server`는 응답 모델의 `@computed_field`를 SQL로 바꿔 필터, 정렬, 그룹핑, 집계에 씁니다.

```python
class OrderLineRow(SQLModel):
    unit_price: int
    quantity: int

    @computed_field
    @property
    def line_total(self) -> int:
        return self.unit_price * self.quantity

lines = TableQuery(OrderItem, OrderLineRow)
```

SQL로 바꿀 수 있는 식은 `+`, `-`, `*`, `/`, `//`, `%`, 음수 부호, `self.x or 0`입니다. `if`로 나뉘는 식이나 글자를 잇는 식은 바꾸지 못합니다. 이때는 아래처럼 SQL로 직접 만드세요.

<a id="관계-열과-문자열-계산하기"></a>

### SQL로 직접 만들기

고객 이름처럼 다른 테이블의 값이 필요하면 조회문을 만들어 `TableQuery.from_selectable(source)`로 등록합니다. `label`에 적은 이름이 열 ID가 됩니다. 아래 예에서는 표의 열 ID도 `customer_name`이어야 합니다.

```python
from sqlalchemy import select

source = (
    select(orders.c.idx, customers.c.name.label("customer_name"))
    .select_from(orders.join(customers, orders.c.customer_idx == customers.c.idx))
    .subquery()
)
```

다른 언어의 서버는 [Node](backend-node.md), [Rust](backend-rust.md), [Java](backend-java.md) 안내서의 `computed`를 보세요.

<a id="음수-나눗셈과-나머지-맞추기"></a>

### 음수를 나눌 때

정수로 나눈 몫(`//`)과 나머지(`%`)는 음수일 때 Python과 JavaScript의 결과가 다릅니다. 예를 들어 `-7 % 3`은 Python에서 2, JavaScript에서 -1입니다. Python 서버와 맞추려면 `value` 함수에서 이렇게 계산하세요.

| 계산 | Python | JavaScript |
|---|---|---|
| 몫 | `a // b` | `Math.floor(a / b)` |
| 나머지 | `a % b` | `a - b * Math.floor(a / b)` |

<a id="필터로만-쓰는-열"></a>
<a id="식-열과-다른-점"></a>

## 값 없이 필터로만 쓰는 열

표에는 보이지 않고 조건으로만 쓰는 열은 계산할 필요가 없습니다. `value` 없이 `id`와 `hidden: "always"`만 적습니다.

```tsx
{ type: "relation", id: "items", header: "품목", hidden: "always", fields: [/* … */] },
```

`fields`에 적을 내용은 [구조 값 필터](filters-structured.md)에 있습니다.

다음: [식 열](formula-columns.md)
