# Python 백엔드 API

`kokotable-server`가 제공하는 클래스와 함수의 목록입니다. 이름과 기본값을 찾거나, 목록 조회 말고 다른 일을 할 때 무엇을 호출할지 고를 때 씁니다. 설치와 첫 연결은 [Python 백엔드](../server/README.md)에 있습니다.

```python
from kokotable_server import TableQuery, TableRequest
```

따로 적지 않은 이름은 모두 위처럼 `kokotable_server`에서 불러옵니다. 이 글의 `orders`는 `TableQuery(Order, OrderRow)`로 선언한 표이고, `session`은 SQLModel의 `Session`입니다.

## 무엇을 호출할지 고르기

| 하고 싶은 일 | 호출할 것 |
|---|---|
| 표에 줄 응답 만들기 | [`orders.run(session, request)`](#조회-메서드) |
| 배치 작업에서 행만 받기 | `orders.rows(session, request)` |
| 행 하나 읽기 | `orders.get_by_idx(session, idx)` |
| 건수만 구하기 | `orders.run`에 `pageSize: 0`을 보내고 `meta.total_count` 읽기 |
| 피벗 | `orders.pivot(session, spec, request)` |
| 조건만 적용된 쿼리 받기 | [`orders.builder(session, request, paginate=False)`](#쿼리만-받기--builder) |
| 전체 행을 파일로 내보내기 | [`builder(…).build()`](#전체-행-내보내기) |
| 내가 쓴 `SELECT`를 표로 보여 주기 | [`TableQuery.from_selectable`](#내-select를-표로-보여-주기) |
| 계산 열 추가하기 | [`computed_field`나 `hybrid_property`](#계산-열-추가하기) |
| 집계 함수 추가하기 | [`GroupAggregation`](#직접-만든-집계--groupaggregation) |

## TableQuery

모델과 응답 모델을 묶어 표 하나를 선언합니다. 상태가 없으므로 한 번 만들어 모든 요청에 씁니다.

```python
TableQuery(
    model, response_model=None, *,
    deleted_column=AUTO,            # deleted 열이 있으면 삭제 표시로 씁니다
    relationship_deleted_columns=None,
    global_filter_columns=None, row_transform=None,
    allowed_paths=None, extra_paths=None,
    limits=None, aggregations=(),
)
```

옵션의 뜻은 [표 선언](../server/README.md#2-표-선언), [조회할 수 있는 열](../server/README.md#조회할-수-있는-열), [삭제 표시가 있는 행](../server/README.md#삭제-표시가-있는-행)에 있습니다. `response_model`을 생략하면 데이터베이스 모델을 그대로 돌려줍니다.

### 조회 메서드

| 메서드 | 돌려주는 값 |
|---|---|
| `run(session, request=None, *, load_deleted=False, where=None)` | 행, 건수, 그룹을 담은 `TableResponse` |
| `rows(session, request=None, *, load_deleted=False, where=None)` | 행 목록. 그룹을 돌려줄 요청이면 빈 목록 |
| `get_by_idx(session, idx, *, load_deleted=False, load_deleted_children=False, where=None)` | 행 하나. 없으면 404 |
| `pivot(session, spec, request=None, *, meta=None, load_deleted=False, code_name_loader=None, where=None)` | `PivotLongResult` |
| `builder(session, request=None, *, load_deleted=False, paginate=True, where=None, pivot_paths=())` | `QueryBuilder` |

| 인자 | 뜻 |
|---|---|
| `request` | `TableRequest`. 생략하면 조건 없이 첫 페이지 10건 |
| `where` | 서버가 추가하는 조건 하나나 목록. 예: `Order.tenant_idx == 7` |
| `load_deleted` | `True`면 삭제 표시가 있는 행도 조회 |
| `load_deleted_children` | `True`면 삭제 표시가 있는 자식 행도 포함 |
| `paginate` | `False`면 페이지로 자르지 않음 |
| `meta` | 피벗의 행과 열 기준에 붙일 이름과 타입. 예: `{"status": {"label": "상태", "type": "enum"}}`. 값의 이름은 `ValueSpec`의 `alias`로 정합니다. |
| `code_name_loader` | `meta`에서 `type`이 `common_code`인 열의 번호를 이름으로 바꾸는 함수 |
| `pivot_paths` | `pivot`이 내부에서 넘기는 값. 직접 쓸 일은 없습니다. |

- **`where`는 호출할 때마다 넘겨야 합니다.** 표 선언에 저장되지 않습니다.
- `rows`도 건수를 구하는 쿼리를 실행합니다. 건수가 필요 없는 큰 조회에는 `builder`를 쓰세요.
- `get_by_idx`는 모델에 `idx` 열이 있어야 합니다.

### 내 SELECT를 표로 보여 주기

`TableQuery.from_selectable`에 서브쿼리나 CTE를 넘깁니다. 요청의 필터와 정렬이 서브쿼리의 결과 열에 적용됩니다. 고객별 매출을 표로 보여 주는 예입니다.

```python
from sqlmodel import func, select

sales = (
    select(Customer.idx, Customer.name, func.sum(Order.amount).label("total"))
    .join(Order, Order.customer_idx == Customer.idx)
    .group_by(Customer.idx, Customer.name)
    .subquery()
)
customer_sales = TableQuery.from_selectable(sales)
```

- 옵션은 `response_model`, `global_filter_columns`, `row_transform`, `allowed_paths`, `extra_paths`, `limits`입니다. `aggregations`는 받지 않습니다.
- 삭제 표시를 자동으로 처리하지 않습니다. 서브쿼리 안에서 직접 빼세요.
- `idx` 열이 없으면 기본 키 정렬도 붙지 않습니다. 페이지마다 순서가 바뀌지 않도록 `idx`를 넣으세요.

## 쿼리만 받기 — builder

`builder`는 요청의 조건을 모두 적용한 `QueryBuilder`를 돌려줍니다. 아직 실행하지 않은 상태입니다.

```python
matched = orders.builder(session, request, paginate=False, where=scope).subquery()
total = session.exec(select(func.sum(matched.c.amount))).one()
```

| 메서드나 속성 | 결과 |
|---|---|
| `subquery()` | 다른 쿼리에 넣을 서브쿼리. 열은 `matched.c.amount`처럼 읽습니다. |
| `build()` | 실행할 수 있는 `SELECT`. 연결된 행을 읽는 설정이 들어 있습니다. |
| `query` | 연결된 행을 읽는 설정이 없는 `SELECT` |
| `get_row_count_query()` | 건수를 구하는 `SELECT` |
| `execute_query(session)` | 데이터베이스 모델의 목록 |
| `execute(session)` | `QueryResult(total_count, rows, groups)`. 그룹 요청이면 `rows`가 `None`입니다. |
| `count(session)` | 페이지로 자르기 전의 건수 |
| `get_compiled_query` | 값을 채운 SQL 문자열. 괄호 없이 읽습니다. 확인할 때만 쓰세요. |

조건은 `where=`로 넘기세요. `builder`가 돌려준 뒤에 `add_column_filter`를 호출해도 목록과 건수에 적용됩니다. 다만 그룹 요청에서는 그룹 쿼리가 이미 만들어져 있어 `RuntimeError`가 납니다.

### 전체 행 내보내기

`build()`의 결과를 `yield_per`로 나눠 읽으면 모든 행을 한꺼번에 메모리에 올리지 않습니다.

```python
statement = orders.builder(session, request, paginate=False, where=scope).build()
for order in session.scalars(statement.execution_options(yield_per=500)):
    writer.writerow([order.order_no, order.amount])
```

나오는 값은 응답 모델이 아니라 데이터베이스 모델(`Order`)입니다. 숨긴 열도 읽을 수 있으니 내보낼 열을 직접 고르세요. 요청에 식 열이 있어도 그 값은 들어 있지 않습니다.

### QueryBuilder를 직접 만들기

표 선언 없이 모델 하나를 조회하거나, 서버 코드에서 조건을 하나씩 추가할 때 씁니다. 조건을 먼저 추가하고 `apply_table_request`로 적용한 다음 실행합니다.

```python
from kokotable_server import QueryBuilder

result = (
    QueryBuilder(Order, request=request)
    .add_column_filter("customer_idx", "equals", 1)
    .add_sorting("amount", descending=True)
    .apply_table_request()
    .execute(session)
)
print(result.total_count, len(result.rows))
```

생성자는 `TableQuery`의 `deleted_column`, `relationship_deleted_columns`, `allowed_paths`, `extra_paths`, `limits`를 그대로 받습니다. 호출할 때 넘기던 `request`, `session`, `where`, `load_deleted`도 여기에 적습니다. JSON 문자열을 넘기려면 `request_json`을 씁니다. 서브쿼리는 `QueryBuilder.from_selectable(subquery, request, session)`으로 넘깁니다.

| 조건 추가 | 뜻 |
|---|---|
| `add_column_filter(path, filter_fn, value)` | 열 필터 추가 |
| `add_sorting(column_path, descending=False)` | 정렬 추가 |
| `set_global_filter(global_filter, filter_fn="contains")` | 검색어 바꾸기 |
| `set_pagination(page_index, page_size)` | 페이지 바꾸기 |

`add_column_filter`와 `add_sorting`은 서버 코드의 조건으로 보고 허용한 열인지 검사하지 않습니다. 사용자가 보낸 열 이름을 넘기지 마세요.

| 적용 | 뜻 |
|---|---|
| `apply_table_request(apply_pagination=True, global_filter_columns=None, response_model=None)` | 요청 전체를 순서대로 적용. 보통 이것만 씁니다. |
| `register_columns(response_model=None)` | 식 열과 응답 모델의 계산 열을 등록 |
| `apply_server_conditions()` | 삭제 표시와 `add_column_filter`로 추가한 조건만 적용 |
| `apply_global_filter(columns=None)` | 전역 검색만 적용 |
| `apply_column_filter()` | 열 필터와 단계별 필터만 적용 |
| `apply_grouping(grouping=None, pagination=None)` | 그룹만 적용 |
| `apply_sorting()` · `apply_pagination()` | 정렬이나 페이지만 적용 |

> **사용자가 보낸 요청에는 `apply_table_request`나 `TableQuery`의 `builder`를 쓰세요.** 하나씩 적용하면 빠뜨린 단계는 오류 없이 넘어갑니다. `apply_column_filter`만 호출하면 검색어와 정렬은 적용되지 않습니다.

나머지는 특별한 경우에만 필요합니다.

| 이름 | 뜻 |
|---|---|
| `project(paths)` | `customer.name` 같은 연결된 열을 `subquery()`의 결과에 추가. `apply_table_request` 전에 호출 |
| `resolve_column(path)` | 경로를 SQLAlchemy 열로 바꿈. 필요한 `LEFT JOIN`을 추가 |
| `authorize_path(path, origin="path")` | 허용한 열이 아니면 400 |
| `virtual_row_values(session, rows)` · `fill_virtual_columns(rows, sql_values=None)` | 읽은 행에 식 열의 값을 채움 |
| `wants_pagination()` | 전체 행 요청(`pageSize`가 999999 이상)이 아니면 `True` |
| `execute_group(session)` | 그룹 쿼리만 실행. 보통 `execute`를 씁니다. |
| `pagination` · `sorting` · `column_filters` · `global_filter` | 지금 적용할 조건을 읽는 속성 |

## 계산 열 추가하기

테이블에 없는 값을 열로 보여 주고, 필터와 정렬에도 쓰는 방법입니다.

**같은 행의 사칙연산**이면 응답 모델에 `computed_field`를 추가합니다. 파이썬 식을 SQL로도 바꾸므로 `sorting: [{ "id": "line_total" }]`이 동작합니다.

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

**SQL 식을 직접 쓰려면** 데이터베이스 모델에 SQLAlchemy의 `hybrid_property`를 추가하고, 응답 모델에 같은 이름의 필드를 둡니다. SQLModel에서는 모델에 `model_config = {"ignored_types": (hybrid_property,)}`가 필요합니다.

**다른 테이블의 값이 필요하면** [`from_selectable`](#내-select를-표로-보여-주기)에 조인한 `SELECT`를 넘기세요.

## 직접 만든 집계 — GroupAggregation

`GroupAggregation(id, types, compute)`를 만들어 `TableQuery`의 `aggregations`에 넘깁니다. 코드 예는 [직접 만든 집계](../server/README.md#직접-만든-집계)에 있습니다.

| 인자 | 뜻 |
|---|---|
| `id` | 요청에 쓸 이름. 영문자로 시작하고 영문자, 숫자, `_`만 씁니다. `__`와 내장 집계의 이름은 쓸 수 없습니다. |
| `types` | 쓸 수 있는 열의 타입. `number` · `datetime` · `boolean` · `text`에서 고릅니다. |
| `compute` | 그룹에 속한 값의 목록을 받아 결과 하나를 돌려주는 함수. 빈 값(`None`)도 들어오며 순서는 정해져 있지 않습니다. |

## 한 건 읽기와 저장

`Records`는 주문 한 건을 거기에 딸린 줄(품목)까지 함께 읽고, 등록하고, 고치고, 지웁니다. `TableQuery`가 여러 건을 읽는다면 `Records`는 한 건을 다룹니다. 화면의 `onCommit`, `onSave`, `onCreate`, `onDelete`가 부를 주소를 만들 때 씁니다. 화면 쪽 코드는 [편집](editing.md#서버에-저장하기)에 있습니다.

아래 코드는 저장소의 [`edit_app.py`](../../../servers/python/examples/edit_app.py)에서 가져왔습니다. `servers/python`에서 `python -m uvicorn examples.edit_app:app --port 8000`을 실행하면 그대로 돕니다.

### 모델

주문과 줄에 삭제 표시를 답니다. `version`은 저장할 때마다 1씩 오르는 번호입니다.

```python file=servers/python/examples/edit_app.py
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
    order_idx: int = Field(foreign_key="orders.idx")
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

문서번호 붙이기나 상태를 바꿔도 되는지 확인하는 일은 `Records`를 물려받아 감쌉니다.

```python
class Orders(Records[Order]):
    def patch(self, session, key, data, **options):
        if self.get(session, key, where=options.get("where")).memo == "마감":
            raise HTTPException(status_code=400, detail="마감한 주문은 고칠 수 없습니다")
        return super().patch(session, key, data, **options)

records = Orders(Order, version="version")
```

### 메서드

| 메서드 | 하는 일 |
|---|---|
| `Records(model, version=None)` | 만들기. `version`에는 정수 열의 이름을 적습니다. 생략하면 동시에 고친 것을 확인하지 않습니다. |
| `get(session, key, where=None, with_deleted=False)` | 한 건을 줄까지 읽기 |
| `create(session, data)` | 등록 |
| `patch(session, key, data, where=None, version=None)` | 보낸 칸만 고치기 |
| `update(session, key, data, where=None, version=None)` | 통째로 바꾸기. `Records`에 `version`을 적었으면 여기서도 꼭 넘깁니다. |
| `delete(session, key, where=None, version=None)` | 삭제 |
| `restore(session, key, where=None, version=None)` | 삭제한 것을 되돌리기. 삭제 표시가 있는 모델에서만 됩니다. |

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
    model, session_dep, *,
    response_model=None, path="/query", prefix="", tags=None,
    table=None, scope=None, allow_get=True, **table_kwargs,
)
```

| 인자 | 뜻 |
|---|---|
| `model` · `response_model` | 표를 따로 선언하지 않을 때 쓰는 모델 |
| `session_dep` | 데이터베이스 세션을 제공하는 함수. `Depends` 없이 넘깁니다. |
| `path` · `prefix` · `tags` | 주소와 API 문서의 태그 |
| `table` | 이미 만든 `TableQuery`. 넘기면 `response_model`과 `table_kwargs`는 쓰지 않습니다. |
| `scope` | 사용자별 행 조건을 돌려주는 함수. `Depends` 없이 넘깁니다. |
| `allow_get` | `False`면 POST만 엽니다. |
| `table_kwargs` | `limits`처럼 `TableQuery`에 넘길 옵션 |

`QueryBody`와 `SourceBody`는 직접 만든 주소의 본문 타입입니다. 목록 요청은 `QueryBody`, 피벗의 `request`는 `SourceBody`로 받습니다. 형식이 틀린 요청에 라우터와 같은 상태 코드를 돌려줍니다.

## 요청

프런트엔드가 보낸 JSON은 `TableRequest.model_validate(dict)`로 바꿉니다. 필드의 뜻은 [서버 모드](server-mode.md#요청--tablerequest)에 있습니다.

| 타입 | 필드와 기본값 |
|---|---|
| `SourceRequest` | 필터와 검색어, 식 열만 담은 요청. 피벗에 씁니다. |
| `TableRequest` | `SourceRequest`에 페이지, 정렬, 그룹, 집계를 더한 요청 |
| `StrictTableRequest` | 모르는 키를 오류로 처리하는 `TableRequest` |
| `Pagination` | `pageIndex=0`, `pageSize=10` |
| `Sorting` | `id`, `desc=False`, `key=None` |
| `ColumnFilter` | `id`, `value` |
| `FilterStage` | `columnFilters`(하나 이상), `columnFilterFns={}` |
| `GroupExpansion` | `path=[]`, `offset=0`, `limit=250` |
| `GroupPathItem` | `key`, `value` |
| `VirtualColumnDef` | `expr`, `type="number"`. `string`이나 `boolean`도 됩니다. |
| `FilterFns` · `ColumnFilterFns` | 필터 연산자 이름의 타입, 열마다 연산자를 적은 딕셔너리의 타입 |

| 함수 | 뜻 |
|---|---|
| `interpret(request_json)` | JSON 문자열을 `TableRequest`로 바꿉니다. 빈 값이면 `None`, JSON이 아니면 400, 형식이 틀리면 422입니다. |
| `RequestInterpreter()` | `interpret(문자열)`과 `interpretDict(딕셔너리)`가 있는 클래스. 오류는 위와 같고, 빈 문자열은 `None` 대신 조건 없는 기본 요청이 됩니다. |
| `contract.validate_strict(payload)` | 모르는 키가 있으면 Pydantic의 `ValidationError`를 냅니다. `kokotable_server.contract`에서 불러옵니다([엄격 검증](../server/README.md#엄격-검증)). |

전체 행을 뜻하는 `PAGE_SIZE_ALL`(999999)은 `kokotable_server.request`에 있습니다.

## 응답

| 타입 | 필드 |
|---|---|
| `TableResponse` | `success`, `message`, `data`, `meta`, `groups`. `StandardResponse`도 같은 클래스입니다. |
| `TableResponseMeta` | `total_count`, `failed_count`, `success_count`, `globalFilterFields`. `StandardResponseMeta`도 같은 클래스입니다. |
| `GroupsResult` | `nodes`, `headers`. 그룹 목록은 `nodes`에 있습니다. |
| `GroupNode` | `group_key`, `group_value`, `count`, `aggregates` |
| `GroupHeader` · `GroupHeaderValue` | `headers`에 들어가는 타입. 지금은 늘 비어 있습니다. |
| `QueryResult` | `QueryBuilder.execute`의 결과. `total_count`, `rows`, `groups` |

`response_to_json(response)`는 `run`의 결과를 JSON으로 보낼 수 있는 딕셔너리로 바꿉니다. 날짜와 식 열의 값도 함께 바꾸므로 직접 만든 주소에서는 이 함수를 쓰세요.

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

`having`은 형식만 확인하고 결과를 거르지 않습니다. 거르는 일은 화면이 합니다.

직접 만든 `SELECT`를 피벗하려면 `PivotBuilder`를 씁니다.

```python
from kokotable_server import PivotBuilder

result = PivotBuilder(session).from_query(select(sales)).pivot(spec).execute_long()
```

| 메서드 | 뜻 |
|---|---|
| `PivotBuilder(session, meta=None, code_name_loader=None)` | 만들기 |
| `from_model(model)` · `from_query(query, model=None)` · `from_cte(cte)` | 집계할 대상 정하기. 셋 중 하나를 씁니다. |
| `with_meta(meta)` | 열 이름과 타입 넣기 |
| `pivot(spec)` | 피벗 설정 넣기 |
| `execute_long()` | 실행해 `PivotLongResult` 받기 |
| `execute()` | 같은 결과를 `data`, `columns` 속성이 있는 객체로 받기 |
| `include_totals()` · `debug()` | 아무 일도 하지 않습니다. 소계는 `PivotSpec`의 `subtotals`로 요청하세요. |

`PivotBuilder`는 허용한 열을 검사하지 않습니다. 사용자별 행 조건과 삭제 표시도 적용하지 않습니다. 사용자가 보낸 `spec`을 받는다면 `orders.pivot`을 쓰세요.

## 허용한 열 확인하기

`PathPolicy`는 요청에 써도 되는 열의 목록입니다. `TableQuery`가 선언할 때 만들어 `path_policy` 속성에 둡니다.

| 이름 | 뜻 |
|---|---|
| `orders.path_policy.allows("customer.name")` | 허용한 열이면 `True` |
| `orders.path_policy.exact` · `allow_all` | 허용한 열의 집합, 모두 허용했는지 여부 |
| `orders.path_policy.too_deep(path)` | `max_path_depth`보다 많은 관계를 거치면 `True` |
| `PathPolicy.build(model, response_model=None, *, allowed_paths=None, extra_paths=None, max_depth=3)` | 표 선언 없이 목록만 만들기 |
| `ALLOW_ALL_PATHS` | `allowed_paths`에 넘기면 관계로 이어지는 열까지 모두 허용. 비밀번호 같은 열도 조회할 수 있게 되므로 외부에 공개하는 주소에는 쓰지 마세요. |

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

주문의 고객처럼 하나만 연결된 행은 모델의 `lazy` 설정대로 읽습니다. 기본값이면 고객이 바뀔 때마다 쿼리를 하나씩 실행합니다. 한 페이지에 고객이 50명이면 쿼리가 50개 늘어납니다. 관계에 `lazy="selectin"`을 적으면 쿼리 하나로 읽습니다.

```python
class Order(SQLModel, table=True):
    # …
    customer: Customer = Relationship(sa_relationship_kwargs={"lazy": "selectin"})
```

주문의 품목처럼 여러 개 연결된 행은 이 설정 없이도 관계마다 쿼리 하나로 읽습니다. 응답 모델에 없는 관계는 읽지 않습니다. 다만 `row_transform`을 쓰면 응답 모델에 없는 관계도 모두 읽습니다. 품목이 아주 많아 느리다면, 그 관계가 없는 응답 모델로 표를 따로 선언하세요.
