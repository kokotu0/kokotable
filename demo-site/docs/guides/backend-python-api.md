# Python 백엔드 API

`kokotable-server`가 제공하는 클래스와 함수의 목록입니다. 이름과 기본값을 찾거나, 목록 조회 말고 다른 일을 할 때 무엇을 호출할지 고를 때 씁니다. 설치와 첫 연결은 [Python 백엔드](../server/README.md)에 있습니다.

```python
from kokotable_server import TableQuery, TableRequest
```

따로 적지 않은 이름은 모두 위처럼 `kokotable_server`에서 불러옵니다. 이 글의 `orders`는 `TableQuery(select(Order), request=OrderRow, response=OrderRow)`로 선언한 표이고, `session`은 SQLModel의 `Session`입니다.

## 무엇을 호출할지 고르기

| 하고 싶은 일 | 호출할 것 |
|---|---|
| 표에 줄 응답 만들기 | [`orders.run(session, request)`](#조회-메서드) |
| 한 건 읽기, 등록, 수정, 삭제 | [`Records`](#한-건-읽기와-저장) |
| 건수만 구하기 | `orders.run`에 `pageSize: 0`을 보내고 `meta.total_count` 읽기 |
| 피벗 | `orders.pivot(session, spec, request)` |
| 조건만 적용된 쿼리 받기 | [`orders.select(request, paginate=False)`](#조건만-적용한-select-받기) |
| 전체 행을 파일로 내보내기 | [`orders.select(…)`를 나눠 읽기](#전체-행-내보내기) |
| 집계한 결과를 표로 보여 주기 | [열만 고른 `select`](#집계한-결과를-표로-보여-주기) |
| 계산 열 추가하기 | [`computed_field`나 `hybrid_property`](#계산-열-추가하기) |
| 집계 함수 추가하기 | [`GroupAggregation`](#직접-만든-집계--groupaggregation) |

<a id="허용한-열-확인하기"></a>

## TableQuery

`select` 하나를 표로 선언합니다. 상태가 없으므로 한 번 만들어 모든 요청에 씁니다.

```python
TableQuery(
    statement, *,
    request=None, response=None,
    search=None, without=(),
    limits=None, aggregations=(),
)
```

옵션의 뜻은 [표 선언](../server/README.md#2-표-선언)에, 열리는 범위는 [조회할 수 있는 열](../server/README.md#조회할-수-있는-열)에 있습니다.

> **`response`를 생략하면 테이블의 열이 모두 나갑니다. `request`를 생략하면 응답에서 뺀 열로도 거르고 정렬할 수 있습니다.** 외부에 여는 표에는 둘 다 적으세요.

| 속성 | 쓰는 곳 |
|---|---|
| `orders.request` | 직접 만든 주소의 요청 타입. `request: orders.request` |
| `orders.response` | 직접 만든 주소의 응답 타입. `response_model=orders.response` |

`narrow(Fields)`는 한 주소에서만 조회할 열을 다르게 정하는 요청 타입입니다([예](../server/README.md#한-주소에서만-다르게-하기)). `orders.request`와 `narrow(...)`는 주소의 인자에 적는 타입입니다. 딕셔너리를 요청으로 바꿀 때는 [`TableRequest`](#요청)를 쓰세요.

### 조회 메서드

| 메서드 | 돌려주는 값 |
|---|---|
| `run(session, request=None, *, where=ALL_ROWS, with_deleted=False, unlock=())` | 행, 건수, 그룹을 담은 `TableResponse` |
| `pivot(session, spec, request=None, *, where=ALL_ROWS, with_deleted=False, unlock=(), meta=None, code_name_loader=None)` | `PivotLongResult` |
| `select(request=None, *, where=ALL_ROWS, with_deleted=False, unlock=(), paginate=True)` | 실행하지 않은 `SELECT` |

| 인자 | 뜻 |
|---|---|
| `request` | `TableRequest`. 생략하면 조건 없이 첫 페이지 10건 |
| `where` | 서버가 추가하는 조건 하나나 목록. 예: `Order.tenant_idx == 7`. 넘긴 값이 `None`이나 빈 목록이거나 목록에 `None`이 섞여 있으면 `TypeError`입니다. |
| `with_deleted` | `True`면 삭제된 행도 모두 조회. `[OrderItem]`처럼 적으면 그 모델의 삭제된 행만 함께 조회 |
| `unlock` | 이번 호출에서만 열 `Secret` 열. 예: `[Order.cost]` |
| `paginate` | `False`면 페이지로 자르지 않음 |
| `meta` | 피벗의 행과 열 기준에 붙일 이름과 타입. 예: `{"status": {"label": "상태", "type": "enum"}}`. 값의 이름은 `ValueSpec`의 `alias`로 정합니다. |
| `code_name_loader` | `meta`에서 `type`이 `common_code`인 열의 번호를 이름으로 바꾸는 함수 |

- **`where`는 호출할 때마다 넘겨야 합니다.** 표 선언에 저장되지 않습니다. 늘 같은 조건이면 선언의 `select`에 적으세요.
- `with_deleted`와 `unlock`은 서버 코드에서만 정합니다. 요청 본문으로는 풀 수 없습니다.
- `run`이 돌려준 `data`에는 데이터베이스 모델(`Order`)이 들어 있습니다. 응답 모델에 없는 열도 읽을 수 있으니, 그대로 내보내지 말고 주소의 응답 타입이나 `response_to_json`을 거치세요.
- 정렬이 없으면 `select`에 적은 순서, 그다음 기본 키의 내림차순입니다. 요청에 정렬이 있으면 그 뒤에 붙습니다.

<a id="내-select를-표로-보여-주기"></a>

### 집계한 결과를 표로 보여 주기

모델을 통째로 고르지 않고 열만 고르면 그 결과가 곧 표가 됩니다. 고객별 매출을 표로 보여 주는 예입니다.

```python
from sqlmodel import func, select

customer_sales = TableQuery(
    select(Order.customer_idx.label("idx"), Customer.name, func.sum(Order.amount).label("total"))
    .join(Customer)
    .group_by(Order.customer_idx, Customer.name)
)
```

이 표는 `total`로도 거르고 정렬할 수 있습니다. 열 ID는 `label`에 적은 이름입니다.

- `where=`는 묶기 **전의** 주문에 적용됩니다. `customer_sales.run(session, request, where=Order.tenant_idx == 7)`은 7번 회사의 주문만 더합니다.
- **합칠 행이 있는 테이블(`Order`)의 열부터 적으세요.** 삭제 표시는 맨 앞에 적은 모델과, 그 모델에 목록으로 연결된 모델에만 적용됩니다. 그 밖에 `join`한 테이블의 삭제된 행은 `select`의 `where`에서 직접 빼세요.
- 목록을 `outerjoin`하면 삭제된 줄은 합계에서 빠지고, 줄이 하나도 남지 않은 주문도 그대로 나옵니다.
- `idx` 열이 없으면 기본 정렬이 없습니다. 페이지마다 순서가 바뀌지 않도록 `label("idx")`를 넣으세요.
- `union`의 결과에는 `where=`를 넘길 수 없습니다. `select(union.subquery())`로 감싸세요.
- `select(Order.__table__)`처럼 테이블을 직접 고르면 모델의 표시가 적용되지 않습니다. 삭제된 행이 나오고 `Secret` 열도 열립니다.

<a id="쿼리만-받기--builder"></a>
<a id="querybuilder를-직접-만들기"></a>

## 조건만 적용한 SELECT 받기

`orders.select`는 요청의 조건을 모두 적용한 `SELECT`를 돌려줍니다. 아직 실행하지 않은 상태입니다. 조건에 맞는 주문의 금액을 모두 더하는 예입니다.

```python
matched = orders.select(request, paginate=False).subquery()
total = session.exec(select(func.sum(matched.c.amount))).one()
```

사용자마다 볼 수 있는 행이 다르면 여기에도 `where=`를 넘기세요. 허용하지 않은 열이 요청에 있으면 `run`처럼 400입니다.

### 전체 행 내보내기

결과를 `yield_per`로 나눠 읽으면 모든 행을 한꺼번에 메모리에 올리지 않습니다.

```python
statement = orders.select(request, paginate=False)
for order in session.scalars(statement.execution_options(yield_per=500)):
    writer.writerow([order.order_no, order.amount])
```

나오는 값은 응답 모델이 아니라 데이터베이스 모델(`Order`)입니다. 숨긴 열도 읽을 수 있으니 내보낼 열을 직접 고르세요. 요청에 식 열이 있어도 그 값은 들어 있지 않습니다.

## 계산 열 추가하기

테이블에 없는 값을 열로 보여 주고, 필터와 정렬에도 쓰는 방법입니다.

**같은 행의 사칙연산**이면 응답 모델에 `computed_field`를 추가합니다. 파이썬 식을 SQL로도 바꾸므로 `sorting: [{ "id": "line_total" }]`이 동작합니다. `request`를 적은 표라면 그 모델에도 같은 필드가 있어야 합니다.

```python
from pydantic import computed_field

class ItemRow(SQLModel):
    idx: int
    unit_price: int
    quantity: int

    @computed_field
    @property
    def line_total(self) -> int:
        return self.unit_price * self.quantity
```

**SQL 식을 직접 쓰려면** `select`에 `label`을 붙여 더하고, 응답 모델에 같은 이름의 필드를 둡니다. 다른 테이블의 값도 이렇게 더합니다.

```python
class OrderWithGrade(OrderRow):
    grade: str

graded = TableQuery(
    select(Order, Customer.grade.label("grade")).join(Customer),
    request=OrderWithGrade, response=OrderWithGrade,
)
```

여러 표에서 같은 식을 쓰면 데이터베이스 모델에 SQLAlchemy의 `hybrid_property`를 추가해도 됩니다. SQLModel에서는 모델에 `model_config = {"ignored_types": (hybrid_property,)}`가 필요합니다.

**품목의 합계처럼 목록을 하나의 값으로 줄이는 열**은 서버에 적을 것이 없습니다. 화면의 열에 [`reduce`](computed-columns.md#목록의-값을-하나로-줄이기--reduce)를 적으세요.

## 직접 만든 집계 — GroupAggregation

`GroupAggregation(id, types, compute)`를 만들어 `TableQuery`의 `aggregations`에 넘깁니다. 코드 예는 [직접 만든 집계](../server/README.md#직접-만든-집계)에 있습니다.

| 인자 | 뜻 |
|---|---|
| `id` | 요청에 쓸 이름. 영문자로 시작하고 영문자, 숫자, `_`만 씁니다. `__`와 내장 집계의 이름은 쓸 수 없습니다. |
| `types` | 쓸 수 있는 열의 타입. `number` · `datetime` · `boolean` · `text`에서 고릅니다. |
| `compute` | 그룹에 속한 값의 목록을 받아 결과 하나를 돌려주는 함수. 빈 값(`None`)도 들어오며 순서는 정해져 있지 않습니다. |

<a id="get_by_idx"></a>

## 한 건 읽기와 저장

`Records`는 주문 한 건을 거기에 딸린 줄(품목)까지 함께 읽고, 등록하고, 고치고, 지웁니다. `TableQuery`가 여러 건을 읽는다면 `Records`는 한 건을 다룹니다. 화면의 `onCommit`, `onSave`, `onCreate`, `onDelete`가 부를 주소를 만들 때 씁니다. 화면 쪽 코드는 [편집](editing.md#서버에-저장하기)에 있습니다.

아래 코드는 저장소의 [`edit_app.py`](../../../servers/python/examples/edit_app.py)에서 가져왔습니다. `servers/python`에서 `python -m uvicorn examples.edit_app:app --port 8000`을 실행하면 그대로 돕니다. 아래 네 블록을 차례로 한 파일에 붙여도 같습니다.

### 모델

주문과 줄에 삭제 표시를 답니다. **`Field`는 `sqlmodel`이 아니라 `kokotable_server`에서 불러옵니다.** `deleted=True`는 그쪽에만 있습니다. `version`은 저장할 때마다 1씩 오르는 번호입니다.

```python file=servers/python/examples/edit_app.py
from typing import Annotated, List, Optional

from fastapi import Depends, FastAPI, Header
from pydantic import ConfigDict
from sqlalchemy import create_engine, event
from sqlalchemy.orm import registry
from sqlalchemy.pool import StaticPool
from sqlmodel import Relationship, Session, SQLModel

from kokotable_server import Field, Records, partial


# ── 테이블 ──────────────────────────────────────────────
# 앱에서는 SQLModel 을 바로 상속하면 된다. 여기서는 다른 예제의 `Order` 와 이름이 섞이지 않게 등록부를 따로 둔다.
class Base(SQLModel, registry=registry()):
    pass


class Order(Base, table=True):
    __tablename__ = "orders"

    idx: Optional[int] = Field(default=None, primary_key=True)
    order_no: str = Field(unique=True)
    memo: Optional[str] = None
    tenant_idx: int
    version: int = 1  # 저장할 때마다 Records 가 1 올린다
    deleted: bool = Field(default=False, deleted=True)
    lines: List["OrderLine"] = Relationship(back_populates="order")


class OrderLine(Base, table=True):
    __tablename__ = "order_lines"

    idx: Optional[int] = Field(default=None, primary_key=True)
    order_idx: int = Field(foreign_key="orders.idx", index=True)
    product: str
    qty: int = 1
    deleted: bool = Field(default=False, deleted=True)
    order: Order = Relationship(back_populates="lines")
```

### 입력 모델

**입력 모델에 적은 칸은 모두 클라이언트가 쓸 수 있습니다.** 회사 번호나 승인 상태처럼 서버가 정하는 값은 적지 마세요.

```python file=servers/python/examples/edit_app.py
class LineIn(SQLModel):
    model_config = ConfigDict(extra="forbid")

    idx: Optional[int] = None  # 있던 줄은 번호를 보낸다. 비우면 새 줄이다
    product: str
    qty: int = Field(default=1, ge=1)
    deleted: bool = False  # {"idx": 3, "deleted": true} 는 그 줄을 지운다


class OrderIn(SQLModel):
    model_config = ConfigDict(extra="forbid")

    order_no: str
    memo: Optional[str] = None
    lines: List[LineIn] = []


OrderPatch = partial(OrderIn)  # 고칠 칸만 보내는 모델


class OrderNew(OrderIn):
    tenant_idx: int
```

- `partial(OrderIn)`은 모든 칸을 생략할 수 있는 모델을 만듭니다. 한 칸만 고칠 때 씁니다. 줄의 모델도 함께 바뀝니다.
- `extra="forbid"`는 모르는 칸을 오류로 만듭니다. 이 줄이 없으면 철자가 틀린 칸이나 본문에 잘못 넣은 `version`이 조용히 버려집니다.
- `partial`은 테이블을 보지 않습니다. JSON 열에 모델의 목록을 담는다면 그 칸은 고치는 모델을 직접 적으세요.

### 응답 모델과 데이터베이스

화면이 고칠 때 돌려보낼 `idx`와 `version`을 응답에 넣습니다.

```python file=servers/python/examples/edit_app.py
class LineRow(SQLModel):
    idx: int
    product: str
    qty: int


class OrderRow(SQLModel):
    idx: int
    order_no: str
    memo: Optional[str]
    version: int  # 화면이 고칠 때 함께 돌려보낸다
    lines: List[LineRow]


# ── DB 와 세션 ──────────────────────────────────────────
engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
# SQLite 는 켜야 외래 키를 지킨다. PostgreSQL 은 필요 없다
event.listen(engine, "connect", lambda connection, _: connection.execute("PRAGMA foreign_keys=ON"))
Base.metadata.create_all(engine)
```

### 주소

```python file=servers/python/examples/edit_app.py
def get_session():
    with Session(engine) as session:
        yield session


def current_tenant(x_tenant: Annotated[int, Header()] = 1) -> int:
    """앱에서는 로그인한 사용자에게서 얻는다. 헤더를 그대로 믿지 않는다."""
    return x_tenant


def mine(tenant: Annotated[int, Depends(current_tenant)]):
    """이 사람이 볼 수 있는 주문. 밖의 주문은 없는 주문과 같은 404 다."""
    return Order.tenant_idx == tenant


Db = Annotated[Session, Depends(get_session)]
Tenant = Annotated[int, Depends(current_tenant)]

# ── 라우트 ──────────────────────────────────────────────
app = FastAPI(title="kokotable editing")
records = Records(Order, version="version")


@app.get("/api/orders/{idx}", response_model=OrderRow)
def read_order(idx: int, session: Db, where=Depends(mine)):
    return records.get(session, idx, where=where)


@app.post("/api/orders")
def create_order(data: OrderIn, session: Db, tenant: Tenant) -> int:
    key = records.create(session, OrderNew(**data.model_dump(exclude_unset=True), tenant_idx=tenant))
    session.commit()
    return key


@app.patch("/api/orders/{idx}")
def patch_order(idx: int, data: OrderPatch, session: Db, version: Optional[int] = None, where=Depends(mine)) -> int:
    key = records.patch(session, idx, data, where=where, version=version)
    session.commit()
    return key


@app.put("/api/orders/{idx}")
def update_order(idx: int, data: OrderIn, version: int, session: Db, where=Depends(mine)) -> int:
    key = records.update(session, idx, data, where=where, version=version)
    session.commit()
    return key


@app.delete("/api/orders/{idx}")
def delete_order(idx: int, session: Db, version: Optional[int] = None, where=Depends(mine)) -> int:
    records.delete(session, idx, where=where, version=version)
    session.commit()
    return idx


@app.post("/api/orders/{idx}/restore")
def restore_order(idx: int, session: Db, where=Depends(mine)) -> int:
    key = records.restore(session, idx, where=where)
    session.commit()
    return key
```

- **`commit`은 앱이 합니다.** 오류가 나면 `rollback`하세요. 위의 `get_session`처럼 요청마다 세션을 닫으면 저절로 됩니다.
- 쓰는 메서드는 번호만 돌려줍니다. 저장한 결과가 필요하면 `get`으로 다시 읽으세요.
- **`create`에는 `where`가 없습니다.** `where`는 이미 있는 행을 찾을 때만 봅니다. 다른 회사의 주문으로 등록되지 않게 하려면 위의 `create_order`처럼 서버가 값을 채우세요.
- 예제의 `x-tenant` 헤더는 로그인을 대신한 것입니다. 실제 앱에서는 로그인한 사용자에게서 회사 번호를 얻으세요.
- `Records(Order)`를 만들기 전에 관계로 이어진 모델을 모두 import하세요. 위의 `Order`는 `OrderLine`이 있어야 합니다.

### 목록과 함께 쓰기

같은 주문을 표로도 보여 주려면 위 파일의 `app = FastAPI(…)` 바로 아래에 표의 주소를 더합니다. 볼 수 있는 행의 조건도 `mine`을 함께 씁니다.

```python
from kokotable_server import TableQuery
from kokotable_server.fastapi import table_query_router
from sqlmodel import select

orders = TableQuery(select(Order), request=OrderRow, response=OrderRow)
app.include_router(table_query_router(orders, get_session, scope=mine, prefix="/api/orders"))
```

- **`/api/orders/{idx}`보다 먼저 등록하세요.** 나중에 등록하면 `GET /api/orders/query`가 `query`를 주문 번호로 읽어 422를 돌려줍니다. 표가 쓰는 POST는 순서와 상관없습니다.
- `OrderRow`에 `lines`가 있으므로 화면에서 [`{ key: "lines.qty", reduce: "sum" }`](computed-columns.md#목록의-값을-하나로-줄이기--reduce) 열로 총 수량을 보여 주고 정렬할 수 있습니다.
- [서버에 연결하기](server-quickstart.md)의 `app.py`에 붙인다면 `Order`에 `version`, `deleted`, `lines`를, `OrderRow`에 `version`과 `lines`를 더하세요. `customer_idx`와 `ordered_at`처럼 비울 수 없는 열은 입력 모델에 적거나 `create_order`에서 `tenant_idx`처럼 서버가 채웁니다. 빠뜨리면 400 `customer_idx: 값이 필요합니다`가 납니다.

### 업무 규칙 더하기

문서번호 붙이기나 상태를 바꿔도 되는지 확인하는 일은 `Records`를 물려받아 감쌉니다.

```python
from fastapi import HTTPException

class Orders(Records[Order]):
    def patch(self, session, key, data, **options):
        if self.get(session, key, where=options.get("where")).memo == "마감":
            raise HTTPException(status_code=400, detail="마감한 주문은 고칠 수 없습니다")
        return super().patch(session, key, data, **options)

records = Orders(Order, version="version")
```

`update`와 `delete`에는 이 규칙이 걸리지 않습니다. 그 주소도 연다면 같은 방법으로 감싸세요.

### 메서드

| 메서드 | 하는 일 |
|---|---|
| `Records(model, version=None)` | 만들기. `version`에는 정수 열의 이름을 적습니다. 생략하면 동시에 고친 것을 확인하지 않습니다. |
| `get(session, key, where=ALL_ROWS, with_deleted=False)` | 한 건을 줄까지 읽기 |
| `create(session, data)` | 등록 |
| `patch(session, key, data, where=ALL_ROWS, version=None)` | 보낸 칸만 고치기 |
| `update(session, key, data, where=ALL_ROWS, version=None)` | 통째로 바꾸기. `Records`에 `version`을 적었으면 여기서도 꼭 넘깁니다. |
| `delete(session, key, where=ALL_ROWS, version=None)` | 삭제 |
| `restore(session, key, where=ALL_ROWS, version=None)` | 삭제한 것을 되돌리기. 삭제 표시가 있는 모델에서만 됩니다. |

기본 키가 여러 열이면 `key`에 튜플을 넘깁니다.

### 줄을 저장하는 규칙

줄은 기본 키(`idx`)로 찾습니다. 줄 안에 목록이 또 있어도 같은 규칙입니다.

| 보낸 것 | `patch` | `update` |
|---|---|---|
| 번호가 없는 줄 | 새로 넣습니다. | 새로 넣습니다. |
| 번호가 있는 줄 | 보낸 칸만 고칩니다. | 안 보낸 칸은 입력 모델의 기본값이 됩니다. |
| `{"idx": 3, "deleted": true}` | 3번을 지웁니다. | 3번을 지웁니다. |
| 목록에 없는 줄 | 그대로 둡니다. | **지웁니다.** |
| `lines: []` | 바뀌지 않습니다. | **줄을 모두 지웁니다.** |
| `lines`를 아예 안 보냄 | 바뀌지 않습니다. | 바뀌지 않습니다. |

- `update`는 주문의 칸도 같은 규칙입니다. `memo`를 안 보내면 메모가 비워집니다. 화면이 바뀐 값만 보낸다면 `patch`를 쓰세요.
- 삭제 표시가 있으면 표시만 하고, 없으면 행을 정말로 지웁니다.
- **SQLite에서 삭제 표시가 없는 행을 지우려면** 모델에 `__table_args__ = {"sqlite_autoincrement": True}`를 적고 테이블을 다시 만드세요. SQLite는 지운 번호를 다음 새 행에 다시 주므로, 지운 줄을 고치려던 늦은 요청이 새 줄을 고칩니다. 적지 않으면 지울 때 `ValueError`가 납니다. 번호를 직접 정하거나 UUID를 쓰는 테이블과 PostgreSQL에는 필요 없습니다.
- 주문을 삭제해도 줄에는 표시하지 않습니다. 되돌리면 따로 지웠던 줄은 지워진 채로 돌아옵니다.
- 여러 개 연결된 관계(1:N)만 저장합니다. 고객처럼 하나만 연결된 행과 N:M 관계는 읽기만 합니다.
- 줄 번호를 사람이 정하는 테이블에서는, 지운 번호를 다시 보내면 그 줄이 되살아납니다.

### 저장이 거절될 때

`HTTPException`이 나고, `detail`은 화면에 그대로 보여 줘도 됩니다.

| 상태 | 원인 |
|---|---|
| 400 | 이 주문에 없는 줄 번호, 이미 지운 줄, 같은 줄을 두 번 보냄, 비울 수 없는 칸에 `null`, 너무 긴 값, 고칠 칸이 없는 `patch` |
| 404 | 없는 주문, 지운 주문, `where` 밖의 주문. 셋의 문구가 같아 다른 회사의 주문이 있는지 드러나지 않습니다. |
| 409 | 다른 사람이 먼저 고침(`version`이 다름), 겹치면 안 되는 값이 이미 있음, 다른 자료가 이어져 있어 지울 수 없음 |

입력 모델의 형식이 틀리면 FastAPI가 422를 돌려줍니다. 입력 모델에 테이블에 없는 열이 있는 것 같은 코드의 실수는 `ValueError`입니다.

저장하는 동안 그 주문을 잠급니다. SQLite에는 행을 잠그는 기능이 없으니 여러 사람이 함께 고치는 앱에는 PostgreSQL을 쓰세요.

## FastAPI — kokotable_server.fastapi

`[fastapi]`를 함께 설치했을 때만 쓸 수 있습니다.

```python
table_query_router(
    orders, session_dep, *,
    scope, path="/query", prefix="", tags=None, allow_get=True,
)
```

| 인자 | 뜻 |
|---|---|
| `orders` | 여는 표(`TableQuery`) |
| `session_dep` | 데이터베이스 세션을 제공하는 함수. `Depends` 없이 넘깁니다. |
| `scope` | 볼 수 있는 행의 조건을 돌려주는 함수. `Depends` 없이 넘깁니다. **꼭 적어야 합니다.** 누구에게나 모두 보여 줄 표는 `ALL_ROWS`입니다. 함수가 `None`을 돌려주면 모든 행이 아니라 오류입니다. |
| `path` · `prefix` · `tags` | 주소와 API 문서의 태그 |
| `allow_get` | `False`면 POST만 엽니다. |

`QueryBody`와 `SourceBody`는 표가 정해지지 않은 주소의 본문 타입입니다. 형식이 틀린 요청에 라우터와 같은 상태 코드를 돌려줍니다. 목록에는 보통 `orders.request`를 쓰고, 피벗의 `request`는 `SourceBody`로 받습니다. 화면은 피벗에도 표의 요청을 통째로 보내므로 `SourceBody`는 페이지와 정렬도 받습니다. 피벗은 그 값을 보지 않습니다.

## 요청

프런트엔드가 보낸 JSON은 `TableRequest.model_validate(dict)`로 바꿉니다. 모르는 필드가 있으면 Pydantic의 `ValidationError`가 납니다. 필드의 뜻은 [서버 모드](server-mode.md#요청--tablerequest)에 있습니다.

| 타입 | 필드와 기본값 |
|---|---|
| `SourceRequest` | 필터와 검색어, 식 열만 담은 요청. 피벗은 이만큼만 봅니다. |
| `TableRequest` | `SourceRequest`에 페이지, 정렬, 그룹, 집계를 더한 요청 |
| `Pagination` | `pageIndex=0`, `pageSize=10` |
| `Sorting` | `id`, `desc=False`, `key=None` |
| `ColumnFilter` | `id`, `value` |
| `FilterStage` | `columnFilters`(하나 이상), `columnFilterFns={}` |
| `GroupExpansion` | `path=[]`, `offset=0`, `limit=250` |
| `GroupPathItem` | `key`, `value` |
| `VirtualColumnDef` | `expr`, `type="number"`. `string`이나 `boolean`도 됩니다. |
| `FilterFns` · `ColumnFilterFns` | 필터 연산자 이름의 타입, 열마다 연산자를 적은 딕셔너리의 타입 |

전체 행을 뜻하는 `PAGE_SIZE_ALL`(999999)은 `kokotable_server.request`에 있습니다.

## 응답

| 타입 | 필드 |
|---|---|
| `TableResponse` | `success`, `message`, `data`, `meta`, `groups`. `TableResponse[OrderRow]`는 `OrderRow`의 필드와 요청에 있는 식 열만 내보냅니다. |
| `TableResponseMeta` | `total_count`, `failed_count`, `success_count`, `globalFilterFields` |
| `GroupsResult` | `nodes`, `headers`. 그룹 목록은 `nodes`에 있습니다. `headers`는 늘 `null`입니다. |
| `GroupNode` | `group_key`, `group_value`, `count`, `aggregates` |

`response_to_json(response)`는 `run`의 결과를 JSON으로 보낼 수 있는 딕셔너리로 바꿉니다. 표의 `response`에 있는 필드와 식 열의 값이 들어가고, 날짜도 글자로 바뀝니다. 응답 타입을 적을 수 없는 GraphQL이나 메시지 큐에서 쓰세요.

잘못된 요청에는 `HTTPException`을 냅니다. FastAPI를 설치했으면 FastAPI의 클래스이고, 아니면 `status_code`와 `detail`이 있는 같은 이름의 클래스입니다.

## 피벗

보통 `orders.pivot`이면 충분합니다. 요청과 응답의 예는 [서버 피벗](pivot-server.md)에 있습니다.

| 타입 | 필드와 기본값 |
|---|---|
| `PivotSpec` | `axes`(행 기준 목록과 열 기준 목록), `values`, `having=[]`, `max_pivot_values=50`, `row_grouping=None`, `group_pagination=None`, `sort=None`, `subtotals=False` |
| `ColumnSpec` | `source`, `transform="none"`, `alias=None` |
| `ValueSpec` | `source`, `agg`, `alias=None`, `aggs=None`. `aggs`를 생략하면 그 타입에 쓸 수 있는 집계를 모두 계산합니다. 숫자 열이 아니면 `COUNT`와 `COUNT_DISTINCT`만 쓸 수 있습니다. |
| `PivotSortSpec` | `value`, `agg="SUM"`, `column=None`, `direction="desc"` |
| `GroupPaginationSpec` | `enabled=False`, `page=1`, `page_size=10`(1~100), `group_column=None` |
| `RowGroupingSpec` | `enabled=False`, `group_columns=[]`, `expanded=True`, `aggregations={}` |
| `AggFunc` | `SUM` · `COUNT` · `AVG` · `MIN` · `MAX` · `COUNT_DISTINCT` |
| `ColumnTransform` | `none` · `date` · `week` · `month` · `quarter` · `year` · `year_month` · `year_quarter` · `day_of_week` · `range_10k` · `range_100k` · `range_1m` · `range_10m` · `range_100m` |
| `PivotLongResult` | `dimensions`, `values_meta`, `facts`, `total_source_rows`, `total_row_groups` |

`total_source_rows`는 조건에 맞는 주문의 수입니다. 품목의 열로 나눠도 품목 수가 아니라 주문 수입니다.

`having`은 형식만 확인하고 결과를 거르지 않습니다. 거르는 일은 화면이 합니다.

직접 만든 `SELECT`도 표로 선언하면 피벗할 수 있습니다. 위에서 만든 `customer_sales`라면 `customer_sales.pivot(session, spec)`입니다.

## 상한과 설정

| 이름 | 뜻 |
|---|---|
| `TableLimits(...)` | 요청 상한. 항목과 기본값은 [요청 상한](../server/README.md#요청-상한)에 있습니다. |
| `register_sqlite_functions(engine)` | SQLite에 없는 함수를 등록하고 엔진을 돌려줍니다. 다른 데이터베이스면 아무 일도 하지 않습니다. |
| `set_now(clock)` | "최근 7일" 같은 기간의 기준 시각을 정합니다. 시각을 돌려주는 함수를 넘기고, `None`을 넘기면 서버의 현재 시각으로 돌아갑니다. `kokotable_server.query.filters.date`에서 불러옵니다. |
| `export_table_request_schema()` · `export_table_request_schema_json()` | 요청 형식의 JSON Schema를 딕셔너리나 문자열로 돌려줍니다. |
| `CONTRACT_VERSION` · `__version__` | [계약 번호와 릴리스 번호](../backend-contract.md#버전--릴리스-번호와-계약-번호) |

`set_now`는 서버 전체에 적용됩니다. 서버를 시작할 때 한 번만 호출하세요. 서버의 시간대는 UTC인데 한국 시각으로 "오늘"을 계산하려면 한국 시각을 돌려주는 함수를 넘깁니다.

```python
from datetime import datetime
from zoneinfo import ZoneInfo

from kokotable_server.query.filters.date import set_now

set_now(lambda: datetime.now(ZoneInfo("Asia/Seoul")))
```

`ZoneInfo`가 붙인 시간대는 떼지 마세요. 떼면 UTC로 저장한 `datetime` 열에서는 데이터베이스의 자정부터 셉니다.

## 연결된 행을 읽는 쿼리 줄이기

응답 모델에 있는 관계는 표가 저절로 미리 읽습니다. 고객처럼 하나만 연결된 행이든 품목처럼 여러 개 연결된 행이든, 몇 단계 아래에 있든 관계마다 쿼리 하나입니다. 500행이 넘으면 500행씩 나눕니다. 관계에 `lazy="selectin"`을 적을 필요는 없습니다.

| 상황 | 적는 법 |
|---|---|
| 큰 목록이 있어 느립니다. | 그 관계가 없는 응답 모델을 적습니다. `response`를 생략한 표라면 `without=[Order.logs]`로 뺍니다. |
| 한 주소에서만 관계를 더 보여 줍니다. | 표의 `select`에 `select(Order).options(selectinload(Order.customer))`처럼 적습니다. |
| 품목의 순서가 일정하지 않습니다. | 모델의 관계에 `order_by`를 적습니다. 적지 않으면 데이터베이스가 정합니다. PostgreSQL은 고친 품목을 맨 뒤로 보내기도 합니다. |

- **`response`를 적는 편이 좋습니다.** 생략하면 화면에 보이지 않아도 모델의 목록과 하나만 연결된 행을 모두 읽습니다.
- 읽지 않은 관계를 행에서 꺼내면 행마다 쿼리를 실행하는 대신 `Order.logs`처럼 관계 이름이 적힌 오류가 납니다. 같은 세션에서 나중에 꺼내도 같습니다.
- 자기 자신을 가리키는 관계(부서 → 하위 부서)는 한 단계만 읽습니다. 응답 모델 안에 같은 모델을 다시 적으면 서버를 시작할 때 `ValueError`가 나므로, 안쪽에는 그 필드가 없는 모델을 적으세요.
- `lazy="dynamic"`이나 `"write_only"`인 관계는 미리 읽을 수 없습니다. `without`으로 빼세요.
