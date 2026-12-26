# 서버가 하는 일

서버는 표가 보낸 조회 조건을 받아, 조건에 맞는 행을 돌려줍니다. 이 글은 서버 문서에 나오는 이름들을 주문 표 하나로 설명합니다. `TableQuery`나 `Records`라는 이름을 처음 본다면 여기부터 읽으세요. 설치와 옵션은 뒤의 글에 있습니다.

## 서버가 필요한 이유

주문이 3만 건이면 브라우저로 모두 보내기에는 많습니다. 그래서 표는 지금 보이는 한 페이지만 서버에서 받습니다. 이때는 필터와 정렬도 서버가 해야 합니다. 브라우저에는 그 한 페이지밖에 없기 때문입니다.

이 일을 직접 만들면 화면의 조건마다 코드가 늘어납니다.

```python
# 직접 만들 때 — 화면에 필터가 하나 늘면 여기에도 두 줄이 늘어납니다
def find_orders(status=None, min_amount=None, biggest_first=False):
    statement = select(Order)
    if status:
        statement = statement.where(Order.status == status)
    if min_amount is not None:
        statement = statement.where(Order.amount >= min_amount)
    if biggest_first:
        statement = statement.order_by(Order.amount.desc())
    return statement   # 페이지 나누기, 전체 건수, 그룹, 합계는 아직 없습니다
```

`kokotable-server`는 이 코드를 대신합니다. 앱은 조건을 하나씩 처리하지 않고, **무엇을 보여 줘도 되는지**만 적습니다.

## 요청 하나가 지나는 길

사용자가 완료된 주문을 금액이 큰 순서로 봅니다. 그때 일어나는 일입니다.

```mermaid
flowchart TD
  A["화면의 표"] -->|"① 요청"| B["서버의 조회 주소"]
  B --> C["② TableQuery<br/>써도 되는 열인가?"]
  C --> S["③ 행 범위<br/>이 사람이 볼 수 있는 주문만"]
  S --> D["④ SQL"]
  D --> E[("데이터베이스")]
  E --> F["⑤ 내보낼 필드만 남기기"]
  F --> G["화면의 표<br/>주문 한 페이지와 전체 건수"]
```

1. 표가 지금 걸린 조건을 JSON으로 보냅니다. 이것이 **요청**입니다.
2. `TableQuery`가 요청에 나온 열을 확인합니다. 허용하지 않은 열이 있으면 여기서 멈추고 400 오류로 답합니다.
3. 앱이 정한 **행 범위**를 더합니다. 로그인한 사람이 볼 수 있는 주문만 남기는 조건입니다.
4. 조건을 모두 합쳐 SQL을 만들고 실행합니다.
5. 내보내기로 한 필드만 남겨 돌려줍니다. 이것이 **응답**입니다.

앱이 쓰는 코드는 2번, 3번, 5번에서 **무엇을 허용할지 적은 선언**뿐입니다.

<!-- example: server-mode/request -->

**해 볼 것**: 서버 모드에서 **금액** 헤더를 누르고 **요청**, **SQL**, **응답** 탭을 차례로 여세요. 같은 정렬이 요청에서는 `sorting`, SQL에서는 `ORDER BY`로 보입니다.

## 이름 다섯 가지

| 이름 | 뜻 | 만드는 쪽 |
|---|---|---|
| [요청](#요청--화면에-걸린-조건) | 화면에 지금 걸린 필터, 정렬, 페이지 | 표가 만들어 보냅니다. |
| [`TableQuery`](#tablequery--열어-줄-것을-적은-선언) | 표 하나에서 무엇을 열어 줄지 적은 선언 | 앱이 한 번 적습니다. |
| [행 범위](#행-범위--이-사람이-볼-수-있는-행) | 요청한 사람이 볼 수 있는 행의 조건 | 앱이 로그인 정보로 만듭니다. |
| [피벗](#피벗--행-대신-합계) | 행 목록 대신, 두 기준으로 나눈 합계 | 화면에서 고르고 서버가 계산합니다. |
| [`Records`](#records--한-건을-읽고-저장하기) | 주문 한 건을 읽고 저장하는 도구 | 앱이 저장이 필요할 때 씁니다. |

아래의 코드는 모두 [서버에 연결하기](server-quickstart.md)에서 만드는 `app.py`에 이어집니다. 고객 2명과 주문 30건이 있는 서버입니다. 지금 따라 치지 않아도 됩니다.

### 요청 — 화면에 걸린 조건

완료된 주문을 금액이 큰 순서로 두 건 보는 요청입니다.

```json
{
  "columnFilters": [{ "id": "status", "value": "완료" }],
  "columnFilterFns": { "status": "equals" },
  "sorting": [{ "id": "amount", "desc": true }],
  "pagination": { "pageIndex": 0, "pageSize": 2 }
}
```

요청에는 열 이름과 값만 있습니다. SQL은 들어 있지 않습니다. 이 JSON은 표가 만들므로 손으로 쓸 일은 거의 없습니다. 코드에서 이 요청의 타입 이름은 `TableRequest`입니다.

다만 요청은 브라우저에서 옵니다. 개발자 도구를 열면 누구나 다른 열 이름을 적어 보낼 수 있습니다. 그래서 서버가 허용할 것을 따로 정해 두어야 합니다. 그 일을 `TableQuery`와 행 범위가 나눠 맡습니다.

### TableQuery — 열어 줄 것을 적은 선언

`TableQuery`는 데이터베이스의 주문 테이블을 화면의 표에 **어디까지 열어 줄지** 적은 것입니다.

`Order`는 데이터베이스 테이블이고, `OrderRow`는 화면에 쓸 열을 적은 모델입니다. 여기서는 `request`와 `response`에 같은 모델을 넘겼습니다.

```python
orders = TableQuery(select(Order), request=OrderRow, response=OrderRow)
```

| 부분 | 정하는 것 |
|---|---|
| `select(Order)` | 어디에서 읽을지. 주문 테이블입니다. |
| `request=` | 필터, 정렬, 그룹에 **써도 되는** 열 |
| `response=` | 행에 담아 **내보내는** 필드 |

> **`request=`에 적는 것은 요청이 아닙니다.** 요청(JSON)의 모양은 모든 표가 같습니다. `request=`에는 그 요청에 이름이 나와도 되는 열을 적습니다.

`request`와 `response`가 나뉜 이유가 있습니다. 화면에 보이지 않는 열도 조건으로는 쓰일 수 있습니다. 원가를 응답에서 빼도, 원가로 그룹을 묶을 수 있으면 값이 그대로 나옵니다. 그래서 보여 줄 것과 물어볼 수 있는 것을 따로 정합니다.

표 선언은 서버를 켤 때 한 번 만듭니다. 요청이 올 때마다 이 선언에 넘기면 응답이 나옵니다.

```python
from kokotable_server import TableRequest

def first_page(request: TableRequest):
    with Session(engine) as session:
        return orders.run(session, request)   # 열 확인, SQL, 실행, 건수까지 합니다
```

FastAPI를 쓰면 `table_query_router`가 이 함수와 주소를 대신 만들어 줍니다. 자세한 설명은 [TableQuery](table-query.md)에 있습니다.

### 행 범위 — 이 사람이 볼 수 있는 행

`TableQuery`는 **열**을 정합니다. 누가 요청했는지는 모릅니다. 김하늘이 요청하면 김하늘의 주문만 보여야 한다는 것은 **행**의 문제이고, 앱이 조건으로 넘깁니다.

```python
def orders_of(customer_idx):
    return Order.customer_idx == customer_idx
```

이 조건은 요청에 들어 있지 않습니다. 그래서 사용자가 지우거나 바꿀 수 없습니다. 화면의 필터와 다른 점입니다. 라우터에서는 `scope`, 함수를 직접 부를 때는 `where`라는 이름으로 넘깁니다.

> **이 글의 `run`, `pivot`, `Records` 예제는 짧게 보이려고 행 범위를 뺐습니다.** 실제 앱에서 `where`를 빠뜨리면 모든 행을 읽고 고칠 수 있습니다.

자세한 설명은 [행 범위](row-scope.md)에 있습니다.

### 피벗 — 행 대신 합계

목록은 주문을 한 줄에 하나씩 보여 줍니다. 피벗은 두 기준으로 나눠 합계나 건수를 보여 줍니다. 고객 등급을 행으로, 상태를 열로 놓은 금액 합계가 그 예입니다.

```python
from kokotable_server import PivotSpec

# 실제로는 화면이 만들어 보냅니다. 여기서는 모양을 보이려고 직접 적었습니다
spec = PivotSpec(
    axes=[[{"source": "customer.grade"}], [{"source": "status"}]],   # 행 기준, 열 기준
    values=[{"source": "amount", "agg": "SUM"}],                      # 셀에 넣을 값
)

def sales_by_grade(request):
    with Session(engine) as session:
        return orders.pivot(session, spec, request)
```

표를 새로 선언하지 않고 같은 `orders`를 씁니다. 그래서 피벗에 쓸 수 있는 열도 `request=`가 정합니다. 화면에 필터가 걸려 있으면 `request`로 함께 와서, 필터에 맞는 주문만 더합니다. 연결 방법은 [서버 피벗](pivot-server.md)에, 행 범위를 넣은 피벗 주소는 [행 범위](row-scope.md#넘겨야-하는-곳)에 있습니다.

합계 아래의 주문을 펼쳐 봐야 하면 피벗 대신 목록을 그룹으로 묶으세요. 두 가지의 차이는 [그룹 · 집계 · 피벗 고르기](grouping-pivot.md)에 있습니다.

### Records — 한 건을 읽고 저장하기

`TableQuery`는 읽기만 합니다. 표에서 고친 값을 저장하거나 새 주문을 등록할 때는 `Records`를 씁니다.

```python
from kokotable_server import Records

class StatusIn(SQLModel):          # 화면이 고칠 수 있는 필드와 값
    status: Literal["대기", "진행", "완료", "취소"]

records = Records(Order)

def change_status(session, idx, data: StatusIn):
    records.patch(session, idx, data)   # 보낸 필드만 고칩니다
    session.commit()                    # 확정은 앱이 합니다
```

고칠 수 있는 값은 `OrderRow`와 똑같이 적습니다. `status: str`로 적으면 아무 글자나 저장됩니다. 그런 행이 든 페이지는 목록을 볼 때 오류(500)로 끝납니다.

둘이 나뉜 이유는 하는 일이 다르기 때문입니다. 목록은 조건으로 **여러 건**을 찾습니다. 저장은 번호로 **한 건**을 찾아 고칩니다. 품목처럼 딸린 목록이 있으면 함께 저장합니다. 다른 사람이 먼저 고쳤는지 확인하려면 모델에 [버전 열](records.md#동시에-고칠-때--version)을 두고, 화면이 읽은 버전을 `patch`에 `version=`으로 넘기세요. 넘기지 않으면 확인하지 않습니다. 자세한 설명은 [Records](records.md)에 있습니다.

## 쿼리 빌더는 어디에 있나

조건에 따라 SQL을 조립하는 코드를 흔히 **쿼리빌더**(query builder)라고 합니다. kokotable에는 앱이 따로 불러 쓰는 쿼리 빌더가 없습니다. 조립은 `TableQuery`가 안에서 합니다. 재료는 파이썬의 SQL 라이브러리인 SQLAlchemy입니다.

조립한 쿼리만 받아 앱에서 이어 쓰고 싶으면 `orders.select`를 부르세요. 요청의 조건이 모두 들어간 `SELECT`를 실행하지 않고 돌려줍니다. 아래는 화면에서 거른 주문 전체의 금액을 더하는 예입니다.

```python
from sqlmodel import func

def total_amount(request):
    matched = orders.select(request, paginate=False).subquery()   # 페이지로 자르지 않습니다
    with Session(engine) as session:
        return session.exec(select(func.sum(matched.c.amount))).one()
```

요청에 허용하지 않은 열이 있으면 여기서도 막힙니다. 저절로 되지 않는 것은 두 가지입니다.

- **행 범위가 들어가지 않습니다.** `where`로 함께 넘기세요.
- **`response=`가 적용되지 않습니다.** 테이블의 열이 모두 들어 있습니다. 파일을 만들 때는 내보낼 열을 직접 고르세요.

## 언제 무엇을 쓰나

| 하려는 일 | 쓸 것 |
|---|---|
| 주문 목록을 표로 보여 주기 | `TableQuery`와 [`table_query_router`](../server/README.md#fastapi-in-ten-lines) |
| 조회 주소에서 기록 남기기 같은 일을 함께 하기 | 직접 만든 주소에서 [`orders.run`](../server/README.md#직접-만든-주소에-연결하기) |
| 등급별, 상태별 매출처럼 나눠 더한 표 | [`orders.pivot`](pivot-server.md) |
| 화면에서 거른 조건으로 합계를 내거나 파일 만들기 | [`orders.select`](backend-python-api.md#조건만-적용한-select-받기) |
| 주문 한 건을 열고, 등록하고, 고치고, 지우기 | [`Records`](records.md) |
| 주문 500건의 상태를 한꺼번에 바꾸기 | SQLAlchemy의 `update` |
| 화면의 조건과 상관없는 정해진 통계 | 보통의 SQLAlchemy 쿼리 |

## 다음에 읽을 글

1. [서버에 연결하기](server-quickstart.md): 이 글의 주문 서버를 만들고 화면을 붙입니다.
2. [TableQuery](table-query.md): 열을 어디까지 열지 정합니다.
3. [행 범위](row-scope.md): 사람마다 다른 주문을 보여 줍니다.
4. [Records](records.md): 저장하는 주소를 만듭니다.

실행되는 SQL이 궁금하면 [요청이 SQL이 되는 과정](backend-modules.md)을 보세요. 모든 옵션은 [Python 백엔드](../server/README.md)에 있습니다.
