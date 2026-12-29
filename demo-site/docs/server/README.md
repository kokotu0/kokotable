# Python 백엔드

`kokotable-server`는 kokotable 표가 보낸 조회 조건을 SQLAlchemy 쿼리로 바꾸는 Python 패키지입니다. SQLModel이나 SQLAlchemy 모델이 있는 서버에 붙여 씁니다. 필터, 정렬, 페이지, 그룹, 집계, 피벗을 데이터베이스에서 처리합니다. 한 건을 읽고 저장하는 일은 [`Records`](../guides/records.md)가 합니다.

`TableQuery`, `request`, `scope` 같은 이름이 처음이라면 [서버가 하는 일](../guides/server-concepts.md)부터 읽으세요. 먼저 동작하는 서버를 보고 싶다면 [가장 작은 백엔드](examples/minimal/README.md)를 실행하세요. React 표와 연결하는 과정은 [서버에 연결하기](../guides/server-quickstart.md)에 있습니다.

요청이 어떤 SQL이 되는지는 [요청이 SQL이 되는 과정](../guides/backend-modules.md)에, 클래스와 함수의 전체 목록은 [Python 백엔드 API](../guides/backend-python-api.md)에 있습니다.

<a id="install"></a>

## 1. 설치

Python 3.12 이상이 필요합니다. 아직 PyPI에 올리지 않아 저장소에서 설치합니다.

```bash
git clone https://github.com/kokotu0/kokotable.git
cd kokotable
pip install "./servers/python[fastapi]" uvicorn
```

저장소를 내려받지 않고 GitHub에서 바로 설치할 수도 있습니다. `requirements.txt`에는 따옴표 안의 한 줄을 그대로 적습니다.

```bash
pip install "kokotable-server[fastapi] @ git+https://github.com/kokotu0/kokotable.git@v1.10.0#subdirectory=servers/python"
```

`@v1.10.0`은 설치할 버전입니다. 이 부분을 빼면 그날의 최신 코드가 설치되므로 앱에서는 버전을 적어 두세요.

uv를 쓴다면 `pyproject.toml`에 경로를 지정합니다.

```toml
[project]
dependencies = ["kokotable-server[fastapi]"]

[tool.uv.sources]
kokotable-server = { git = "https://github.com/kokotu0/kokotable.git", tag = "v1.10.0", subdirectory = "servers/python" }
```

`[fastapi]`는 아래에서 쓰는 FastAPI 라우터를 함께 설치합니다. 다른 프레임워크를 쓰면 빼도 됩니다. Pydantic 2.10.1, SQLModel 0.0.22, SQLAlchemy 2.0.36, FastAPI 0.115 이상을 사용합니다. SQLAlchemy 2.0에는 [알려진 한계](#sqlalchemy-20-single-link)가 하나 있습니다. 저장소의 예제 앱은 SQLModel 0.0.45 이상이 필요합니다([이유](#databases)).

## 2. 표 선언

`TableQuery`에 세 가지를 적습니다. 무엇을 읽을지(`select`), 어느 열로 거르고 정렬해도 되는지(`request`), 무엇을 내보낼지(`response`)입니다.

```python
from examples.app import Order, OrderRow, engine, get_session
from kokotable_server import TableQuery, TableRequest
from sqlmodel import select

orders = TableQuery(select(Order), request=OrderRow, response=OrderRow)
```

`Order`는 데이터베이스 테이블이고, `OrderRow`는 화면에 보낼 필드를 적은 모델입니다. 두 모델은 저장소의 [예제 앱](../../../servers/python/examples/app.py)에 있어 저장소의 `servers/python` 폴더에서 실행하면 그대로 동작합니다. 내 앱에서는 첫 줄 대신 내 모델과 세션 함수를 import하세요.

`request`와 `response`에 같은 모델을 적으면 **화면에 보이는 열로만** 거르고 정렬할 수 있습니다. `OrderRow`에 고객 정보가 들어 있으므로 `customer.grade`로 필터를 적용할 수 있고, 없는 `customer_idx`로 정렬하면 400을 돌려줍니다. 둘을 다르게 하려면 모델을 따로 적습니다.

> **`request`와 `response`는 생략할 수 있지만, 그러면 열리는 범위가 넓어집니다.**
>
> - **`response`가 없으면 테이블의 열이 모두 나갑니다.** 원가나 내부 메모처럼 보이면 안 되는 열도 나갑니다.
> - **`request`가 없으면 응답에서 뺀 열로도 거르고 정렬할 수 있습니다.** 원가를 응답에서 빼도, 원가로 그룹을 묶으면 값이 그대로 나옵니다.
>
> 외부에 여는 표에는 둘 다 적으세요. 어떤 요청도 이름을 대면 안 되는 열에는 모델에 [`Secret` 표시](#모델에-표시하기)를 답니다.

| 옵션 | 뜻 | 생략하면 |
|---|---|---|
| `request` | 거르고, 정렬하고, 묶어도 되는 열 | [조회할 수 있는 열](#조회할-수-있는-열) |
| `response` | 한 행의 모양 | 고른 열이 모두 나감 |
| `search` | 전역 검색에서 찾을 열의 목록 | 모델의 `Search` 표시. 표시도 없으면 조회할 수 있는 텍스트 열 |
| `without` | 미리 읽지 않을 큰 목록. 예: `[Order.logs]` | 모두 읽음 |
| `limits` | [요청 상한](#limits) | `TableLimits()` |
| `aggregations` | [직접 만든 집계](#직접-만든-집계) | 없음 |

없는 열을 적는 것 같은 실수는 첫 요청이 아니라 서버를 시작할 때 `ValueError`로 알려 줍니다. 오류에는 그 자리에 쓸 수 있는 이름도 적혀 있습니다. `response`의 필드에 기본값이 있으면 앱이 채우는 칸으로 보고 검사하지 않습니다.

### `select`에 적을 수 있는 것

`select`에 적은 조건과 순서는 모든 요청에 적용됩니다. 화면이 보낸 필터와 정렬은 그 위에 더해집니다.

```python
paid_orders = TableQuery(
    select(Order).where(Order.status != "취소").order_by(Order.ordered_at.desc()),
    request=OrderRow, response=OrderRow,
)
```

- 모델 하나를 통째로 고르면 다른 테이블의 열은 `label`을 붙여 하나씩 더합니다. 예: `select(Order, Customer.name.label("buyer")).join(Customer)`
- **품목처럼 여러 개 연결된 테이블을 `join`하면 주문이 품목 수만큼 되풀이됩니다.** 품목으로 주문을 고르려면 `.where(Order.items.any(OrderItem.sku == "A-100"))`처럼 적으세요.
- 열만 골라 합계를 내면 그 결과가 곧 표가 됩니다([집계한 결과를 표로 보여 주기](../guides/backend-python-api.md#집계한-결과를-표로-보여-주기)).

<a id="soft-delete-on-traversed-relations"></a>

### 모델에 표시하기

삭제 표시, 검색할 열, 감출 열, 저장할 때 오르는 번호는 모델에 적습니다. `sqlmodel`의 `Field` 대신 `kokotable_server`의 `Field`를 쓰면 됩니다. 나머지 인자는 같습니다.

```python
from kokotable_server import Field
from sqlmodel import SQLModel

class Product(SQLModel, table=True):
    idx: int | None = Field(default=None, primary_key=True)
    name: str = Field(search=True)                    # 전역 검색에서 찾습니다
    cost: int = Field(default=0, secret=True)         # 요청에 쓰면 400입니다
    deleted: bool = Field(default=False, deleted=True)   # 참이면 없는 행으로 봅니다
```

| 표시 | 뜻 |
|---|---|
| `deleted=True` | 참인 행은 목록, 건수, 그룹, 집계, 피벗에서 빠집니다. 조회한 뒤 `commit`하는 주소는 [순서를 확인하세요](#조회한-행을-돌려주기-전에-commit하지-않기). 참거짓 열에, 모델마다 하나만 답니다. 비어 있으면(`NULL`) 삭제하지 않은 행입니다. 0 · 1 정수나 삭제한 시각을 담은 열에는 달 수 없으므로 먼저 참거짓 열로 바꾸세요. |
| `search=True` | 전역 검색에서 찾습니다. 연결된 테이블의 표시는 응답에 있는 관계만 봅니다. |
| `secret=True` | 필터, 정렬, 검색, 식, 그룹, 집계, 피벗 어디에도 쓸 수 없습니다. `request`에 적어도 닫혀 있습니다. |
| `version=True` | [`Records`](../guides/records.md#동시에-고칠-때--version)가 저장할 때마다 1씩 올리는 번호. 다른 사람이 먼저 고쳤는지 알아냅니다. 조회에는 영향이 없습니다. |

`secret`은 **요청**을 막습니다. `response`에 그 열을 적으면 값은 나갑니다. `response`가 없으면 빠집니다.

같은 표시를 타입에 달 수도 있습니다.

```python
from typing import Annotated
from kokotable_server import Deleted, Search

class Brand(SQLModel, table=True):
    idx: int | None = Field(default=None, primary_key=True)
    name: Annotated[str, Search]
    deleted: Annotated[bool, Deleted] = False
```

`Field`로 적으면 `Product(cost=100)`처럼 꼭 필요한 `name`을 빠뜨려도 편집기가 알려 주지 않습니다. 편집기의 확인이 필요한 모델에는 `Annotated`를 쓰세요.

<a id="fastapi-in-ten-lines"></a>

## 3. HTTP 연결

FastAPI에서는 `table_query_router`가 조회 주소를 만듭니다. 표, 데이터베이스 세션을 제공하는 함수, 볼 수 있는 행의 범위(`scope`)를 넘기세요.

```python
from fastapi import FastAPI
from kokotable_server import ALL_ROWS
from kokotable_server.fastapi import table_query_router

app = FastAPI()
app.include_router(table_query_router(orders, get_session, scope=ALL_ROWS, prefix="/api/orders"))
```

이제 `POST /api/orders/query`가 열립니다. 같은 주소에서 GET 요청의 `filter_json` 값으로도 조회할 수 있습니다. POST만 열려면 `allow_get=False`를 지정하세요.

**`scope`는 꼭 적어야 합니다.** 빠뜨리면 서버가 시작할 때 오류가 납니다. `ALL_ROWS`는 누구에게나 모든 행을 보여 준다는 뜻입니다. 사용자마다 볼 수 있는 행이 다르면 [조건을 만드는 함수](#사용자별-행-범위)를 넘깁니다. 그 함수가 `return`을 빠뜨려 `None`을 돌려주면 모든 행이 나가지 않고 요청이 오류(500)로 끝납니다.

라우터는 목록과 그룹만 처리합니다. 피벗 주소는 직접 추가합니다([서버 피벗](../guides/pivot-server.md)).

### 직접 만든 주소에 연결하기

기존 라우터를 쓰려면 함수 안에서 `orders.run`을 호출합니다. 요청은 `orders.request`로 받고, 돌려줄 모양은 `TableResponse[OrderRow]`로 적습니다. 위 라우터와 주소가 같으므로 둘 중 하나만 등록하세요.

```python
from fastapi import Depends
from kokotable_server import TableResponse
from sqlmodel import Session

@app.post("/api/orders/query")
def query_orders(request: orders.request, session: Session = Depends(get_session)) -> TableResponse[OrderRow]:
    return orders.run(session, request)
```

> **사용자마다 볼 수 있는 행이 다르면 `run`에 [`where=`](#사용자별-행-범위)를 꼭 넘기세요.** 라우터와 달리 `run`은 빠뜨린 것을 알려 주지 못합니다. 빠뜨리면 모든 사용자의 행이 조회됩니다.

그대로 실행할 수 있는 연결 코드는 저장소의 [`examples/connect`](../../../servers/python/examples/connect/)에 있습니다. 라우터와 직접 만든 주소, 저마다 로그인한 고객의 주문만 주는 것, SQLite와 PostgreSQL 연결이 파일 하나씩입니다. 고객 번호를 담은 `X-Customer` 헤더가 없으면 이 예시는 422로 답합니다.

<a id="조회한-행을-돌려주기-전에-commit하지-않기"></a>

### 조회와 저장을 한 주소에서 함께 하기

> **조회한 뒤 `commit`하고 그 행을 돌려주면, `response`에 적은 목록에도 지운 행이 섞여 나갑니다.** `commit`하면 SQLAlchemy가 읽어 둔 행을 버리고, 응답을 만들 때 표의 조건 없이 다시 읽기 때문입니다. `session.expire_all()`과 `session.refresh(row)`도 같습니다. `Records`의 `get`이 돌려준 행도 마찬가지입니다.

조회 기록을 남기는 것처럼 한 주소에서 저장도 한다면 **먼저 `commit`하고 나서 조회하세요.**

```python
@app.post("/api/orders/logged")
def logged_orders(request: orders.request, session: Session = Depends(get_session)) -> TableResponse[OrderRow]:
    # 여기서 조회 기록을 저장합니다
    session.commit()
    return orders.run(session, request)
```

순서를 바꿀 수 없다면 둘 중 하나를 쓰세요.

| 방법 | 알아 둘 것 |
|---|---|
| `commit` 전에 응답 모양으로 바꿉니다: `page = orders.response.model_validate(orders.run(session, request), from_attributes=True)` | 바꾼 뒤에 행을 고쳐도 응답에는 나타나지 않습니다. |
| 세션을 `Session(engine, expire_on_commit=False)`로 엽니다. | `commit` 뒤에도 읽어 둔 값을 그대로 씁니다. 데이터베이스가 채운 값이나 그사이 다른 사람이 고친 값은 다시 조회해야 보입니다. |

<a id="merge"></a>

> **세션을 닫은 뒤, 표나 `Records.get`이 돌려준 행을 다른 세션의 `merge`에 넘기지 마세요. 숨겨 둔 삭제된 품목이 데이터베이스에서 정말로 지워집니다.** `merge`는 받은 목록에 없는 품목을 앱이 뺀 것으로 봅니다. `cascade_delete=True`나 `cascade="all, delete-orphan"`인 관계는 품목을 지우고, 아니면 품목의 주문 번호를 비웁니다. 조건을 걸어 읽은 목록은 모두 그렇고, 서버와 SQLAlchemy의 버전과 상관없습니다. 저장은 [`Records`](../guides/records.md)의 `patch`나 `update`로 하세요.

### 한 주소에서만 다르게 하기

표는 하나로 두고, 어떤 주소에서만 조회할 열과 내보낼 필드를 바꿀 수 있습니다. `narrow`에는 조회할 열을, `TableResponse`에는 내보낼 모양을 적습니다.

```python
from kokotable_server import narrow

class ShortRow(SQLModel):
    idx: int
    order_no: str

@app.post("/api/orders/short")
def short_orders(request: narrow(ShortRow), session: Session = Depends(get_session)) -> TableResponse[ShortRow]:
    return orders.run(session, request)
```

이 주소에서는 주문번호로만 거르고 정렬할 수 있습니다. `narrow`에 표보다 넓은 모델을 적으면 조회할 수 있는 열도 넓어집니다.

> **`TableResponse`에는 표의 `response`에 없는 관계를 적지 마세요.** 몇 단계 아래의 관계든 요청이 오류(500)로 끝납니다. 다만 [오류 없이 지운 행이 나가는 경우](#unread-without-error)도 있습니다. 서버 1.5.2까지는 주문 → 품목 → 옵션처럼 두 단계 아래의 관계라면 오류 없이 **`deleted`로 표시해 지운 행까지 내보냈습니다.**

관계를 더 보여 줄 주소에는 그 관계를 `response`에 적은 `TableQuery`를 하나 더 선언하세요. 쿼리는 관계마다 하나이고 지운 행은 빠집니다.

`select`에 `selectinload(Order.items)`를 적어 읽지 마세요. 표가 읽지 않는 목록이고 그 모델에 `deleted` 표시가 있으면 서버를 시작할 때 `ValueError`가 납니다.

> **`selectinload(Order.items.and_(...))`처럼 조건을 직접 적으면 앱이 거른 것으로 보고 넘어갑니다.** 조건이 삭제 표시와 상관없으면 지운 행이 나갑니다. 조건의 뜻까지는 확인하지 못합니다. `immediateload`는 SQLAlchemy가 조건을 버리므로, 조건을 적어도 `ValueError`가 납니다.

<a id="is-not-available-due-to-lazy"></a>

### `is not available due to lazy='raise_on_sql'` 오류

```
sqlalchemy.exc.InvalidRequestError: 'OrderItem.options' is not available due to lazy='raise_on_sql'
```

표나 `Records.get`이 읽지 않은 관계를 행에서 꺼냈다는 뜻입니다. 그대로 읽으면 지운 행까지 나오므로 SQLAlchemy가 멈춥니다. 앞에 적힌 이름이 그 관계입니다(품목의 `options`).

| 어디에서 났나 | 고치는 법 |
|---|---|
| 표의 행 | 그 관계를 표의 `response`에 적습니다. 한 주소에서만 필요하면 그 관계를 `response`에 적은 `TableQuery`를 하나 더 선언합니다. |
| 라우트의 `TableResponse[…]` | 위와 같습니다. 이때는 서버 로그에 `ResponseValidationError`로 나오고 그 안에 같은 문구가 있습니다. |
| `Records.get`이 돌려준 행 | 줄과 그 아래의 줄, 하나만 연결된 행은 읽혀 있습니다. 고객의 다른 주문처럼 하나만 연결된 행이 가진 목록은 읽지 않습니다. 앱에서 따로 조회하고, `deleted` 표시가 있는 모델이면 지운 행을 빼는 조건도 함께 적습니다. |

읽지 않은 목록에 값을 넣거나 `append`해도 같은 오류가 납니다. 표의 행을 들고 있는 동안에는 앱이 `session.get(OrderItem, 1)`로 가져온 품목도 같은 객체라서 `options`를 꺼내면 오류가 납니다. 앱의 조회에 `select(OrderItem).options(selectinload(OrderItem.options))`처럼 읽을 관계를 적으세요.

<a id="unread-without-error"></a>

**읽지 않은 관계를 꺼내도 오류가 나지 않는 경우가 있습니다.**

- **같은 세션에서 앱이 먼저 읽어 둔 행은 앱이 읽은 방식을 그대로 따릅니다.** 로그인을 확인하면서 `session.get(Customer, 1)`을 했다면, 그 고객의 읽지 않은 목록은 오류 없이 지운 행까지 나갑니다. 먼저 `commit`하고 조회해도 같습니다. 그 목록을 `response`에 적으면 지운 행이 빠집니다.
- 하나만 연결된 관계는 연결된 행이 없거나 그 행을 세션이 이미 갖고 있으면 오류 없이 나옵니다. 그래서 시험이 통과해도 다른 자료에서는 오류가 날 수 있습니다.

<a id="find-unread-relations"></a>

### 1.6.0으로 올리기 전에 고칠 곳 찾기

1.5.2까지는 위의 코드가 오류 없이 돌았습니다. 지금 쓰는 버전에서 아래를 서버를 시작하는 파일에 잠시 넣고 시험을 돌리거나 화면을 써 보세요. 행을 받은 뒤에 관계를 다시 읽을 때마다 관계의 이름과 코드의 위치를 기록합니다.

```python
import logging

from sqlalchemy import event, orm

@event.listens_for(orm.Session, "do_orm_execute")
def log_late_reads(state):
    if state.lazy_loaded_from is not None:
        logging.warning("나중에 읽은 관계: %s", state.loader_strategy_path, stack_info=True)
```

- 관계의 이름이 표의 모델에서 시작하면(`Order.items -> … -> OrderItem.options`) 고칠 곳입니다. 앱이 먼저 읽어 둔 행이라도 고치세요. 다른 모델에서 시작하면(`OrderItem.options`) 그 행이 표의 응답으로 나가지 않을 때만 그대로 두어도 됩니다.
- [조회한 뒤 `commit`한 주소](#조회한-행을-돌려주기-전에-commit하지-않기)도 나옵니다. 그 주소는 1.6.0에서도 오류가 나지 않으니 직접 고쳐야 합니다.
- **모델의 관계에 `lazy="selectin"`이나 `lazy="joined"`를 적은 목록은 기록되지 않습니다.** 표의 `response`에 없으면 1.6.0에서 오류가 되므로, 모델에서 `lazy=`를 검색해 응답으로 내보내는 목록을 `response`에 적으세요.
- 실행해 본 코드만 찾고, `select`에 적은 `selectinload`는 기록하지 않습니다. 코드에서 `TableQuery`의 `select`에 적은 `options(`와, 표의 `response`보다 관계가 많은 `TableResponse[`를 검색하세요.

<a id="databases"></a>

### SQLite와 PostgreSQL

PostgreSQL은 앱의 SQLAlchemy 엔진을 그대로 쓰면 됩니다. 드라이버가 없다면 `pip install "psycopg[binary]"`로 설치하고 주소를 `postgresql+psycopg://…`로 적으세요. SQLite는 엔진을 만든 뒤 `register_sqlite_functions(engine)`을 한 번 호출하세요. SQLite에 없는 `regexp_replace`와 `trunc`를 등록하는 함수이며 `kokotable_server.sqlite_compat`에 있습니다.

SQLModel 0.0.45부터 `datetime`으로 적은 열은 UTC로 저장됩니다. **그보다 낮은 판에서 올릴 때는 시간대가 없는 현지 시각을 저장하던 열을 `NaiveDatetime`(pydantic)으로 바꾸세요.** 그대로 두면 이미 저장한 시각이 UTC로 읽히고, 시간대가 없는 값은 저장할 때 오류가 납니다. 0.0.44까지는 `NaiveDatetime`을 쓸 수 없으므로 `datetime`으로 적습니다. 이 열을 날짜로 거르거나 묶을 때 하루가 바뀌는 시각은 SQLite에서는 UTC 자정, PostgreSQL에서는 접속한 세션의 시간대 자정입니다. 한국 날짜로 나누려면 PostgreSQL 세션의 시간대를 `Asia/Seoul`로 정하거나 열을 `NaiveDatetime`으로 적으세요.

“오늘”, “최근 7일” 같은 기간은 다릅니다. 서버의 시간대가 한국이면 이 열도 한국 자정부터 셉니다. 서버가 UTC로 돌면 [`set_now`](../guides/backend-python-api.md#상한과-설정)로 한국 시각을 넘기세요.

<a id="3-연결하고-조회하기"></a>
<a id="4-fastapi-연결"></a>
<a id="5-요청과-응답"></a>

## 4. 요청과 응답

저장소의 예제 앱을 `servers/python`에서 실행합니다. 고객 네 명과 주문 200건이 메모리에 들어 있습니다.

```bash
python -m uvicorn examples.app:app --port 8000
```

다른 터미널에서 금액이 큰 주문 두 건을 요청하세요.

```bash
curl -s http://127.0.0.1:8000/api/orders/query \
  -H 'Content-Type: application/json' \
  -d '{"sorting":[{"id":"amount","desc":true}],"pagination":{"pageIndex":0,"pageSize":2}}'
```

`data`에 주문 두 건이, `meta.total_count`에 전체 건수 200이 들어옵니다. 프런트엔드의 `getRows`는 이 응답을 그대로 돌려주면 됩니다.

<!-- example: backends/same-request -->

**해 볼 것**: **데모 설정**에서 서버 모드와 **Python**을 고르고 **고객별 묶기**를 켜세요. **요청** 탭에 `grouping`이 생기고, **응답** 탭의 `groups.nodes`에 고객별 건수와 금액 집계가 들어옵니다.

### Python 코드에서 조회하기

HTTP를 거치지 않고 배치 작업이나 다른 함수에서 조회할 수도 있습니다.

```python
from sqlmodel import Session

request = TableRequest.model_validate({
    "sorting": [{"id": "amount", "desc": True}],
    "pagination": {"pageIndex": 0, "pageSize": 2},
})
with Session(engine) as session:
    result = orders.run(session, request)
    print(len(result.data), result.meta.total_count)  # 2 200
```

| 메서드 | 돌려주는 값 |
|---|---|
| `run()` | 행, 건수, 그룹을 담은 응답 |
| `pivot()` | 피벗 설정(`PivotSpec`)으로 집계한 결과 |
| `select()` | 조건만 적용하고 실행하지 않은 [`SELECT`](../guides/backend-python-api.md#조건만-적용한-select-받기). `paginate=False`를 넘겨야 전체 행입니다. |

`run()`의 `data`에는 읽은 행(`Order`)이 그대로 들어 있습니다. 내보낼 필드만 남기고 식 열의 값을 더하는 일은 주소가 응답을 JSON으로 바꿀 때 합니다. 파이썬 코드에서 그 모양이 필요하면 `response_to_json(result)`을 쓰세요. 한 건을 번호로 읽을 때는 [`Records.get`](../guides/records.md)을 씁니다.

인자와 기본값은 [Python 백엔드 API](../guides/backend-python-api.md#조회-메서드)에 있습니다.

### 페이지와 그룹

| 요청 | 결과 |
|---|---|
| `pagination` 생략 | 첫 페이지 10건 |
| `pageSize: 0` | 행 없이 `meta.total_count`만 계산 |
| `pageSize: 999999` (`PAGE_SIZE_ALL`) 이상 | 전체 행. `max_page_size`를 정했으면 400 |
| `groupExpansion.path`가 `grouping`보다 짧음 | 다음 단계의 그룹(`groups.nodes`) |
| `groupExpansion.path`와 `grouping`의 길이가 같음 | 그 그룹에 속한 행(`data`) |

<a id="단계별-필터"></a>
<a id="쪽과-그룹"></a>

### 필터 값

- 값이 `null`인 필터는 건너뜁니다. `empty`, `notEmpty`, `isEmpty`, `hasChild`, `hasNotChild`는 값이 필요 없으므로 그대로 적용합니다.
- 목록 필터에서 빈 값을 고르려면 `"EMPTY"`를 보냅니다.
- 열거형은 저장된 값(`"완료"`)과 멤버 이름(`"DONE"`)을 모두 받습니다. 그룹 경로도 같습니다.
- `%`, `_`, `\`는 와일드카드가 아니라 글자 그대로 찾습니다.
- 단계별 필터(`filterStages`)는 접근 조건과 최상위 필터를 적용한 다음 순서대로 적용합니다. 형식은 [계약](../backend-contract.md#단계별-필터)에 있습니다.

<a id="6-오류와-조회-범위"></a>

## 5. 조회 범위와 상한

<a id="scope-tenant-permissions"></a>

### 사용자별 행 범위

로그인한 사용자의 회사 주문만 보여 주려면 라우터의 `scope`에 조건을 만드는 함수를 넘깁니다. 이 조건은 목록, 건수, 그룹, 집계에 모두 적용됩니다. 아래 예는 주문에 `tenant_idx` 열이 있고 앱에 `current_user`가 있다고 가정합니다.

```python
from fastapi import Depends

def tenant_scope(user=Depends(current_user)):
    return Order.tenant_idx == user.tenant_idx

app.include_router(table_query_router(orders, get_session, scope=tenant_scope, prefix="/api/orders"))
```

- **[HTTP 연결](#fastapi-in-ten-lines)에서 등록한 주소가 있으면 이 코드로 바꾸세요.** 같은 주소를 두 번 등록하면 먼저 등록한 쪽이 요청을 받아 조건이 빠질 수 있습니다.
- 조건이 여러 개면 목록으로 돌려줍니다. 목록에 `None`이 하나라도 섞여 있으면 오류입니다. 제한 하나가 빠진 채로 행이 나가지 않습니다.
- **모든 행은 `ALL_ROWS`로만 열립니다.** 관리자처럼 모두 볼 사람에게는 함수가 `ALL_ROWS`를 돌려주세요. `None`이나 빈 목록은 `TypeError`입니다. `where=`도 같습니다.
- 메서드를 직접 호출할 때는 `where=`로 넘깁니다. `run`, `pivot`, `select`에 각각 지정해야 합니다.

  ```python
  orders.run(session, request, where=Order.tenant_idx == user.tenant_idx)
  ```

- **조건은 주문에만 적용됩니다.** 주문에 연결된 고객이나 품목은 다시 검사하지 않습니다. 다른 회사의 데이터로 이어지는 관계는 `request`와 `response` 모델 모두에서 빼세요. `request`에만 있어도 그룹이나 식 열로 값이 나갑니다.
- **연결된 테이블의 열로 정할 때는 `Order.customer.has(Customer.grade == "VIP")`로 적으세요.** `Customer.grade == "VIP"`만 넘기면 1.4.0까지는 [모든 주문이 나갑니다](../guides/row-scope.md#연결된-테이블의-열로-정하기).

<a id="what-a-client-can-query-the-part-of-the-model-you-hand-it"></a>

### 조회할 수 있는 열

허용하지 않은 열은 필터, 정렬, 그룹, 집계, 식 열, 피벗 어디에 써도 400입니다. 없는 열을 적어도 문구가 같습니다. 다만 식 열의 이름이 테이블의 열과 겹치면 다른 문구로 거절하므로, 열이 있다는 사실까지 감추지는 못합니다.

| 선언 | 주문의 열 | 고객이나 품목처럼 연결된 테이블의 열 |
|---|---|---|
| `request=OrderFields` | `OrderFields`에 적은 것만 | `OrderFields`에 적은 것만 |
| `response=OrderRow`만 | **모두** | `OrderRow`에 있는 것만 |
| 둘 다 없음 | **모두** | 없음. `customer.name`도 400 |

- `Secret` 표시가 있는 열과 `_`로 시작하는 열은 어느 경우에도 닫혀 있습니다. 테이블 모델에서 `Field(exclude=True)`인 필드도 마찬가지입니다.
- 서버 코드에서 한 번만 열려면 `orders.run(session, request, unlock=[Product.cost])`처럼 적습니다. 요청 본문으로는 열 수 없습니다.
- `search`에는 조회할 수 없는 열도 적을 수 있습니다. 사용자가 그 열을 이름으로 지정하지는 못하고 검색어로만 찾습니다.
- 외래 키만 있고 관계(`Relationship`)가 없는 테이블의 열은 쓸 수 없습니다. 고객 이름으로 검색하려면 모델에 관계를 적으세요.

<a id="삭제-표시가-있는-행"></a>

### 삭제된 행

[삭제 표시](#모델에-표시하기)가 참인 주문은 조회되지 않습니다. 주문의 품목처럼 여러 개 연결된 행도 몇 단계 아래에 있든 응답, 필터, 검색, 집계에서 모두 빠집니다. 주문의 고객처럼 하나만 연결된 행은 삭제되었어도 보여 줍니다.

<a id="sqlalchemy-20-single-link"></a>

> **SQLAlchemy 2.0에서는 하나만 연결된 행이 `None`으로 나올 때가 있습니다.** 목록으로 읽은 모델이 그 아래에서 하나만 연결된 관계로 다시 나오고, 그 행이 삭제된 경우입니다. 예를 들어 주문 → 품목 → 교환 전 품목(`OrderItem.replaced`)에서 교환 전 품목이 삭제되었으면 `None`입니다. 2.0.36과 2.0.59가 그렇고 2.1.10은 바르게 나옵니다. 이런 응답이 있으면 SQLAlchemy를 2.1.10 이상으로 올리세요.

| 하고 싶은 일 | 적는 법 |
|---|---|
| 삭제된 행까지 모두 조회 | `orders.run(session, request, with_deleted=True)` |
| 삭제된 품목만 함께 조회 | `orders.run(session, request, with_deleted=[OrderItem])` |

- 이름이 `deleted`인 열에 표시가 없으면 서버를 시작할 때 `ValueError`가 납니다. 표시를 빠뜨려 삭제된 행이 보이는 일을 막습니다.
- **품목만 보여 주는 표에는 주문이 삭제되었는지도 적으세요.** 주문을 삭제해도 품목에는 표시하지 않습니다. 그래서 삭제된 주문의 품목이 그대로 나옵니다.

  ```python
  items = TableQuery(
      select(OrderItem).where(OrderItem.order.has(Order.deleted == False)),
      request=OrderItemRow, response=OrderItemRow,
  )
  ```

- `select`의 `FROM`에 직접 넣은 서브쿼리와 `union`에는 표시가 적용되지 않습니다. 그 안에서 직접 빼세요.

<a id="limits"></a>

### 요청 상한

`TableQuery(..., limits=TableLimits(max_page_size=1000))`처럼 지정합니다. 상한을 넘으면 400입니다.

| 설정 | 기본값 | 대상 |
|---|---|---|
| `max_page_size` | 없음 | `pageSize`. 정하면 전체 행 조회(`pageSize: 999999`)도 400이 되므로, 전체 내보내기가 필요하면 파일을 만들어 주는 주소를 따로 만드세요. |
| `max_group_expansion_limit` | `max_page_size`와 같음 | 그룹을 펼칠 때 한 번에 받는 수 |
| `max_column_filters` | 100 | 필터 수. 단계별 필터는 단계마다 |
| `max_filter_id_columns` | 20 | `name\|memo`처럼 필터 하나가 함께 보는 열 수 |
| `max_sorting` · `max_grouping` | 20 · 10 | 정렬 · 그룹 열 수. 펼칠 그룹의 경로도 `max_grouping`까지 |
| `max_relation_groups` · `max_relation_conditions` | 20 · 50 | 관계 필터의 조건 그룹 수 · 그룹마다 조건 수 |
| `max_linear_terms` | 100 | 선형 필터 하나의 항목 수 |
| `max_relation_lookups` | 30 | 연결된 행을 찾는 조건 수. 요청 전체에서 [세는 법](../backend-contract.md#모든-백엔드에-공통인-규칙)은 계약 글에 있습니다. |
| `max_virtual_columns` | 100 | 식 열 수 |
| `max_pivot_axis_columns` · `max_pivot_value_columns` | 20 · 20 | 피벗의 행이나 열 하나에 놓는 단계 수 · 값으로 쓰는 열 수 |
| `max_pivot_subtotals` | 35 | 피벗의 소계 조합 수. (행 단계 + 1) × (열 단계 + 1) − 1이고, 조합마다 SQL을 하나씩 더 실행합니다. |
| `max_pivot_cells` | 5,000,000 | 피벗 응답의 칸 수. 소계까지 더한 줄 수 × (행과 열의 단계 수 + 값마다의 집계 수)이고, 넘으면 다 읽지 않고 멈춥니다. |
| `max_in_list` | 10,000 | 필터 값에 든 목록 하나의 길이. 요청 하나의 목록을 모두 더해 30,000개(이 값이 더 크면 이 값)를 넘어도 400입니다. 여러 열을 함께 보는 필터의 목록은 열마다 셉니다. |
| `max_text_length` | 1,000자 | 필터 문자열, 검색어, 식 열의 수식 |
| `max_path_depth` | 3 | `a.b.c.열`처럼 거치는 관계 수 |
| `max_filter_json_bytes` | 64KB | GET 요청의 `filter_json` |

POST 본문의 전체 크기와 SQL의 실행 시간은 이 설정으로 막지 못합니다. 본문은 ASGI 서버나 프록시에서, 시간은 [데이터베이스에서](../backend-contract.md#모든-백엔드에-공통인-규칙) 제한하세요.

### 오류 응답

| 상태 | 원인 |
|---|---|
| 400 | 허용하지 않은 열, 모르는 필드, 지원하지 않는 연산자나 묶는 단위, 잘못된 날짜나 열거형 값, 상한 초과, `sorting` 형식 오류, JSON이 아닌 `filter_json` |
| 422 | 그 밖의 요청 형식 오류. 예: 음수 페이지 번호, 빈 단계 목록 |

GET의 `filter_json`과 POST 본문은 같은 규칙으로 검사합니다.

<a id="contract"></a>
<a id="엄격-검증"></a>

### 모르는 필드

`columnFilter`처럼 철자가 틀린 필드가 있으면 400을 돌려주고, `detail`에 틀린 이름을 적습니다. 조용히 무시하면 걸렀다고 믿고 다른 행을 보게 되기 때문입니다. 라우터와 `orders.request`, `narrow(...)`로 받는 주소가 모두 같습니다. `TableRequest`를 그대로 적은 주소만 FastAPI의 422를 돌려줍니다.

## 6. 더 할 수 있는 일

### 직접 만든 집계

합계나 평균으로 부족하면 Python 함수로 집계를 만들어 `aggregations`에 넘깁니다. 아래는 90번째 백분위수입니다. 프런트엔드에도 같은 이름의 함수를 등록해야 합니다([집계](../guides/aggregation.md#서버-모드에서-쓰기)).

```python
from kokotable_server import GroupAggregation

def percentile90(values):
    numbers = sorted(value for value in values if value is not None)
    return numbers[len(numbers) * 9 // 10] if numbers else None

p90 = GroupAggregation(id="p90", types={"number"}, compute=percentile90)
orders = TableQuery(select(Order), request=OrderRow, response=OrderRow, aggregations=[p90])
```

`types`는 함수를 쓸 수 있는 열의 타입입니다. 내장 집계와 같은 이름을 쓰면 `ValueError`가 납니다.

<a id="other-transports-graphql-websockets-queues"></a>
<a id="7-graphql과-프리셋"></a>

### GraphQL, 웹소켓, 메시지 큐

`response_to_json(response)`은 REST와 같은 형식의 딕셔너리를 돌려줍니다. 다른 전송 방식에서도 이 값을 그대로 보내면 됩니다. GraphQL 연결 예는 [GraphQL로 붙이기](../graphql.md)에 있습니다.

표의 필터와 열 배치를 저장하는 기능은 이 패키지에 없습니다. 앱에서 만드는 방법은 [서버에 프리셋 저장하기](docs/preset-api.md)에 있습니다.

### 한 번에 수천 행을 보내는 앱

응답 하나에 수천 행이 넘게 실리면 파이썬의 쓰레기 수집기가 만드는 중인 행을 거듭 훑습니다. 앱의 모듈에서 수집을 덜 자주 하게 정하면 CPU 시간이 줄어듭니다.

```python
import gc

gc.set_threshold(50_000, 10, 10)  # 첫 값의 기본은 파이썬 3.13에서 2,000
```

주문 30만 건이 든 SQLite에서 고객과 품목을 함께 실어 잰 값입니다. 파이썬 3.13에서 세 번 재어 가운데 값을 적었습니다.

| 응답 하나의 행 수 | 기본값 | 50,000 |
|---|---|---|
| 50 | 6ms | 6ms |
| 5,000 | 329ms | 276ms |
| 300,000 | 37.2초 | 27.7초 |

이 설정은 프로세스 전체에 걸리므로 패키지가 대신 바꾸지 않습니다. 응답을 만들 때의 최대 메모리는 같았지만, 50행짜리 요청을 1,500번 받는 동안의 최대 메모리는 58MB에서 66MB로 늘었습니다. 한 페이지씩만 보내는 앱에는 필요하지 않습니다. `gc.freeze()`는 차이가 없었습니다.

<a id="development"></a>
<a id="8-검증"></a>
<a id="demo-backends"></a>
<a id="데모-서버"></a>
<a id="요청-계약"></a>
<a id="release"></a>
<a id="배포"></a>
<a id="pypi---wired-but-not-turned-on-yet"></a>
<a id="pypi-배포-설정"></a>

## 저장소에서 개발하기

패키지를 고치거나 예제 서버를 실행할 때만 필요합니다. 저장소 루트에서 개발 환경을 만듭니다.

```bash
cd servers/python
uv venv --python 3.13 .venv
uv pip install -e ".[dev,fastapi]" --python .venv/bin/python
```

이후 저장소 루트에서 다음 명령을 씁니다.

| 명령 | 하는 일 |
|---|---|
| `npm run server:test` · `npm run server:lint` | Python 시험 · 코드 검사 |
| `npm run contract:verify` | 프런트엔드가 만든 요청이 스키마에 맞는지, 스키마가 Pydantic 모델과 같은지 확인 |
| `npm run demo:server` | 문서 사이트의 예제가 쓰는 쇼핑몰 서버. 8765번 포트, 주문 30,000건 |

요청 형식을 바꾸는 방법과 서버와 브라우저의 결과를 비교하는 방법은 [공통 시험 묶음](../guides/conformance.md)에 있습니다.

<a id="license"></a>

## 라이선스

MIT - Copyright (c) 2026 kokotu0
