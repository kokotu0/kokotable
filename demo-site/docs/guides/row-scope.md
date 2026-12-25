# 행 범위

행 범위는 요청한 사람이 볼 수 있는 행의 조건입니다. 고객은 자기 주문만, 지점 직원은 그 지점의 주문만 보게 할 때 씁니다. 라우터에서는 `scope`, 메서드를 직접 부를 때는 `where`라는 이름으로 넘깁니다.

[`TableQuery`](table-query.md)가 **열**을 정한다면 행 범위는 **행**을 정합니다. 둘은 서로 대신할 수 없습니다.

| 정하는 것 | 적는 곳 | 바뀌는 때 |
|---|---|---|
| 어떤 열을 쓰고 보나 | `TableQuery`의 `request`와 `response` | 바뀌지 않습니다. 표마다 하나입니다. |
| 어떤 행을 보나 | 라우터의 `scope`, 메서드의 `where` | 요청한 사람마다 다릅니다. |

## 필터로는 안 되는 이유

화면에서 고객 필터를 “김하늘”로 고정해도 김하늘의 주문만 보입니다. 하지만 필터는 요청에 들어 있습니다. 개발자 도구에서 그 부분을 지우고 다시 보내면 모든 고객의 주문이 나옵니다.

행 범위는 요청에 없습니다. 서버가 로그인 정보를 보고 만들어 SQL에 더합니다. 요청에 무엇을 적어 보내도 풀리지 않습니다.

## 자기 주문만 보여 주기

[서버에 연결하기](server-quickstart.md)의 `app.py`에서 `/api/orders` 주소를 바꿉니다. `prefix="/api/orders"`가 있는 `app.include_router(…)` 줄을 **지우고**, 파일 끝에 이 코드를 붙이세요. 옛 줄이 남아 있으면 먼저 등록된 그 주소가 답해서 모든 주문이 나갑니다.

행 범위는 주소마다 따로 정합니다. [TableQuery](table-query.md)를 따라 `/api/summaries`를 만들었다면 그 `app.include_router(…)` 줄도 **지우세요**. 그 주소는 누구에게나 모든 주문을 보여 줍니다.

```python
from fastapi import Depends, Header


def current_customer(x_customer: int = Header()) -> int:
    """로그인을 대신한 것입니다. 실제 앱에서는 세션이나 토큰에서 고객 번호를 얻으세요."""
    return x_customer


def my_orders(customer: int = Depends(current_customer)):
    return Order.customer_idx == customer      # 이 사람이 볼 수 있는 행


app.include_router(table_query_router(orders, get_session, scope=my_orders, prefix="/api/orders"))
```

`scope`에 넘긴 함수는 요청이 올 때마다 실행됩니다. FastAPI의 의존성이므로 로그인한 사용자를 찾는 함수를 `Depends`로 받아 쓸 수 있습니다.

1번 고객으로 요청합니다.

```bash
curl -s localhost:8000/api/orders/query -H 'content-type: application/json' -H 'x-customer: 1' -d '{"pagination": {"pageIndex": 0, "pageSize": 1}}'
```

주문 30건 중 1번 고객의 20건만 셉니다.

```json
{
  "data": [{ "idx": 29, "order_no": "ORD-0029", "customer": { "idx": 1, "name": "김하늘" } }],
  "meta": { "total_count": 20 }
}
```

1번 고객이 2번 고객(이바다)의 주문을 찾아도 나오지 않습니다. 오류가 아니라 0건입니다.

```bash
curl -s localhost:8000/api/orders/query -H 'content-type: application/json' -H 'x-customer: 1' -d '{"columnFilters": [{"id": "customer.name", "value": "이바다"}], "columnFilterFns": {"customer.name": "equals"}}'
```

```json
{ "data": [], "meta": { "total_count": 0 } }
```

`customer_idx`는 `OrderRow`에 없는 열입니다. 화면이 쓸 수 없는 열이라도 행 범위에는 쓸 수 있습니다. 서버가 직접 적는 조건이기 때문입니다.

> **예제의 `x-customer` 헤더를 그대로 쓰지 마세요.** 누구나 다른 번호를 적어 보낼 수 있습니다.

## 연결된 테이블의 열로 정하기

고객 등급처럼 연결된 테이블의 열로 정할 때는 관계의 `has`로 적습니다. 아래는 한 등급의 고객이 넣은 주문만 남기는 조건입니다.

```python
def orders_of_grade(grade: str):
    return Order.customer.has(Customer.grade == grade)
```

> **`Customer.grade == grade`만 넘기지 마세요.** 주문과 고객을 잇는 조건이 없어서, 그 등급의 고객이 한 명만 있어도 **모든 주문이 나갑니다.** `kokotable-server` 1.4.0까지는 오류도 나지 않으니 1.5.0으로 올리세요.

`has` 안에도 그 관계의 테이블만 적으세요. `Order.customer.has(…)` 안에 품목의 조건을 적으면 같은 문제가 생깁니다. `select(Order).where(…)`에 적는 조건과 `Records`에 넘기는 `where`도 같습니다. `select(Order).join(Order.customer)`처럼 이미 이어 둔 표에서는 `Customer.grade == grade`로 적어도 됩니다.

행 범위는 **표 자신의 열이나 `has`로** 적으세요. 1.5.0부터는 서버가 이어지지 않은 조건을 오류로 막지만, 모두 찾아내지는 못합니다. 다음은 오류 없이 지나갑니다.

- `text()`로 직접 쓴 SQL
- 주문과 잇지 않은 `exists()`. 관리자인지 확인할 때처럼 모두 보이거나 하나도 안 보이게 할 때만 쓰세요.
- 함수나 `case` 안에 넣은 “또는” 조건
- `any`나 `has` 안에 다시 넣은 `select`가 주문의 열을 읽는 조건. SQLAlchemy가 지금 보는 주문 대신 모든 주문과 견주어, 다른 사람의 주문이 나갈 수 있습니다. 안쪽 `select`에 `.correlate(Order)`를 붙이세요.

## 넘겨야 하는 곳

행 범위는 표 선언에 저장되지 않습니다. 행을 읽거나 쓰는 곳마다 넘깁니다.

| 쓰는 것 | 넘기는 법 | 빠뜨리면 |
|---|---|---|
| `table_query_router` | `scope=my_orders` | 서버가 시작할 때 오류가 납니다. |
| `orders.run` · `orders.pivot` · `orders.select` | `where=조건` | **모든 행이 나갑니다. 알려 주지 않습니다.** |
| [`Records`](records.md#볼-수-있는-주문--where)의 메서드 | `where=조건` | **모든 행을 읽고 고칠 수 있습니다. 알려 주지 않습니다.** |

라우터에 넘긴 조건은 목록, 전체 건수, 그룹, 집계에 모두 적용됩니다. 피벗 주소는 라우터가 만들지 않으므로 직접 만들 때 `where`를 넘기세요.

```python
from pydantic import BaseModel
from kokotable_server import PivotLongResult, PivotSpec
from kokotable_server.fastapi import SourceBody


class PivotBody(BaseModel):
    request: Optional[SourceBody] = None
    spec: PivotSpec


@app.post("/api/orders/pivot", response_model=PivotLongResult)
def pivot_orders(body: PivotBody, session: Session = Depends(get_session), where=Depends(my_orders)):
    return orders.pivot(session, body.spec, body.request, where=where)
```

[서버 피벗](pivot-server.md)을 따라 이미 피벗 주소를 만들었다면 그 함수를 지우고 이것으로 바꾸세요. 같은 `my_orders`를 `Depends`로 받으면 목록과 피벗의 범위가 어긋나지 않습니다.

## 모두 볼 수 있을 때

누구에게나 모든 행을 보여 줄 표라면 `scope=ALL_ROWS`라고 적습니다. 조건을 깜빡한 것인지 일부러 연 것인지 코드에 남기기 위해서입니다.

사람에 따라 다르면 함수가 `ALL_ROWS`를 돌려주게 합니다. 아래는 0번을 관리자로 보는 예입니다.

```python
def visible_orders(customer: int = Depends(current_customer)):
    if customer == 0:
        return ALL_ROWS
    return Order.customer_idx == customer
```

`return`을 빠뜨려 `None`이 돌아오면 모든 행을 보여 주지 않습니다. 요청이 오류(500)로 끝납니다.

조건이 여러 개면 목록으로 돌려줍니다. 모두 맞는 행만 남습니다.

## 막지 않는 것

- **연결된 행은 다시 확인하지 않습니다.** 조건은 주문에만 걸립니다. 볼 수 있는 주문에 연결된 고객은 그대로 나갑니다. 다른 사람의 정보로 이어지는 필드는 `request`와 `response` **모두**에서 빼세요. `request`에만 있어도 그룹으로 묶거나 [식 열](formula-columns.md)에 쓰면 값이 나갑니다.
- **열은 막지 않습니다.** 볼 수 있는 행에서 어떤 열을 읽을 수 있는지는 `request`와 `response`가 정합니다.
- **로그인 확인은 하지 않습니다.** 로그인하지 않은 요청은 `current_customer`에서 401로 거절하세요.

다음: [Records](records.md)
