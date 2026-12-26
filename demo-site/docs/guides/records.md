# 한 건 읽기와 저장 — Records

`Records`는 주문 한 건을 거기에 딸린 줄(품목)까지 함께 읽고, 등록하고, 고치고, 지우는 Python 클래스입니다. 표의 `onCommit`, `onSave`, `onCreate`, `onDelete`가 부를 주소를 만들 때 씁니다. 화면 쪽 코드는 [편집](editing.md#서버에-저장하기)에 있습니다.

모델에 표시를 달고 `Records(Order)`를 만들면 다음을 맡습니다.

- 줄 목록을 받아 새 줄은 넣고, 있던 줄은 고치고, 뺀 줄은 지웁니다.
- 볼 수 없는 주문은 없는 주문과 똑같이 404로 답하고, 저장해서 그 범위를 벗어나는 값은 거절합니다.
- 두 사람이 같은 주문을 고치면 나중 사람에게 409로 알립니다.
- 삭제 표시가 있으면 지운 것을 되돌릴 수 있습니다.

## 언제 쓰나요

| 하려는 일 | 쓸 것 |
|---|---|
| 주문과 품목처럼 한 문서를 읽고 저장하기 | `Records` |
| 여러 건을 거르고 정렬해 표에 보여 주기 | [`TableQuery`](../server/README.md) |
| 여러 행을 한꺼번에 바꾸기(500건의 상태를 ‘완료’로) | SQLAlchemy의 `update`. `Records`는 한 건씩 읽고 잠그고 씁니다. |
| 재고 차감처럼 여러 문서를 함께 바꾸는 일 | 앱의 함수. 그 안에서 `Records`를 여러 번 불러도 됩니다. `commit`을 앱이 하므로 모두 저장되거나 모두 취소됩니다. |
| N:M 연결 바꾸기, 고객처럼 하나만 연결된 행 고치기 | 앱의 함수. `Records`는 읽기만 합니다. |

## 예제 실행하기

저장소의 [`edit_app.py`](../../../servers/python/examples/edit_app.py)는 주문을 저장하는 완성된 서버입니다. Python 3.12 이상이 필요합니다. 빈 폴더에서 저장소를 내려받아 설치하고 실행합니다.

```bash
git clone https://github.com/kokotu0/kokotable.git
cd kokotable/servers/python
python3 -m venv .venv
. .venv/bin/activate
pip install ".[fastapi]" uvicorn
python -m uvicorn examples.edit_app:app --port 8000
```


다른 터미널에서 주문을 등록하고 읽습니다. 등록하면 번호 `1`이 돌아옵니다.

```bash
curl -s localhost:8000/api/orders -H 'content-type: application/json' \
  -d '{"order_no": "ORD-1", "lines": [{"product": "의자", "qty": 2}, {"product": "책상"}]}'
curl -s localhost:8000/api/orders/1
```

```json
{"idx":1,"order_no":"ORD-1","memo":null,"version":1,"lines":[{"idx":1,"product":"의자","qty":2},{"idx":2,"product":"책상","qty":1}]}
```

메모를 적고, 1번 줄의 수량을 고치고, 새 줄을 넣고, 2번 줄을 지웁니다. 요청 하나로 됩니다.

```bash
curl -s -X PATCH 'localhost:8000/api/orders/1?version=1' -H 'content-type: application/json' \
  -d '{"memo": "급함", "lines": [{"idx": 1, "qty": 5}, {"product": "선반"}, {"idx": 2, "deleted": true}]}'
curl -s localhost:8000/api/orders/1
```

```json
{"idx":1,"order_no":"ORD-1","memo":"급함","version":2,"lines":[{"idx":1,"product":"의자","qty":5},{"idx":3,"product":"선반","qty":1}]}
```

자료는 실행한 폴더의 `orders.db`에 남습니다. 처음부터 다시 하려면 서버를 끄고 이 파일을 지우세요.

같은 `PATCH`를 `version=1`로 한 번 더 보내면 409입니다. `curl -s -X DELETE localhost:8000/api/orders/1`로 지우고 `curl -s -X POST localhost:8000/api/orders/1/restore`로 되돌립니다.

아래 네 블록은 이 파일의 코드입니다. 차례로 한 파일에 붙이면 그대로 돕니다.

## 모델

**`Field`는 `sqlmodel`이 아니라 `kokotable_server`에서 불러옵니다.** `deleted=True`와 `version=True`는 그쪽에만 있습니다.

```python file=servers/python/examples/edit_app.py
from typing import Annotated, List, Optional

from fastapi import Depends, FastAPI, Header
from pydantic import ConfigDict
from sqlalchemy import create_engine, event
from sqlalchemy.orm import registry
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
    version: int = Field(default=1, version=True)  # 저장할 때마다 Records 가 1 올린다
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

| 표시 | 뜻 |
|---|---|
| `version=True` | 저장할 때마다 `Records`가 1씩 올리는 번호. 비울 수 없고 기본값이 있는 정수 열에, 모델마다 하나만 답니다. 없으면 [동시에 고친 것](#동시에-고칠-때--version)을 확인하지 않습니다. |
| `deleted=True` | 지워도 행을 남기고 표시만 합니다. 표에서도 [빠집니다](../server/README.md#삭제-표시가-있는-행). |

`Records(Order)`를 만들기 전에 관계로 이어진 모델을 모두 import하세요. 위의 `Order`는 `OrderLine`이 있어야 합니다.

## 입력 모델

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
```

- `extra="forbid"`는 모르는 칸을 오류로 만듭니다. 이 줄이 없으면 철자가 틀린 칸이나 본문에 잘못 넣은 `version`이 조용히 버려집니다.
- `partial`은 모든 칸을 생략할 수 있는 모델을 만듭니다. 안 보낸 칸은 고치지 않습니다.
- `partial`은 테이블을 보지 않습니다. JSON 열에 모델의 목록을 담는다면 그 칸은 고치는 모델을 직접 적으세요.

## 응답 모델과 데이터베이스

화면이 고칠 때 돌려보낼 `idx`와 `version`을 응답에 넣습니다. **응답 모델은 꼭 적으세요.** 없이 `get`의 결과를 그대로 돌려주면 줄은 빠지고 회사 번호는 나갑니다.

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
# 파일 DB 라야 요청마다 연결이 따로 열린다. 연결을 나눠 쓰면 한 요청의 commit 이 다른 요청의 저장까지 확정한다
engine = create_engine("sqlite:///orders.db")
# SQLite 는 켜야 외래 키를 지킨다. PostgreSQL 은 필요 없다
event.listen(engine, "connect", lambda connection, _: connection.execute("PRAGMA foreign_keys=ON"))
Base.metadata.create_all(engine)
```

## 주소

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
records = Records(Order)


@app.get("/api/orders/{idx}", response_model=OrderRow)
def read_order(idx: int, session: Db, where=Depends(mine)):
    return records.get(session, idx, where=where)


@app.post("/api/orders")
def create_order(data: OrderIn, session: Db, tenant: Tenant) -> int:
    key = records.create(session, data, tenant_idx=tenant)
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

- **`get`으로 읽은 행을 돌려주기 전에 `commit`하지 마세요.** 다시 읽으면서 지운 줄까지 나갑니다. 저장한 문서를 돌려줄 때는 `commit`하고 나서 `get`을 부르세요([까닭과 다른 방법](../server/README.md#조회한-행을-돌려주기-전에-commit하지-않기)).
- **`get`은 줄과 그 아래의 줄, 고객처럼 하나만 연결된 행을 읽습니다.** 고객의 다른 주문처럼 하나만 연결된 행이 가진 목록은 읽지 않으며, 꺼내면 [오류가 납니다](../server/README.md#is-not-available-due-to-lazy). 필요하면 앱에서 따로 조회하세요.
- **세션을 닫은 뒤 `get`이 준 행을 다른 세션의 `merge`에 넘기지 마세요.** 숨겨 둔 삭제된 줄이 데이터베이스에서 정말로 지워집니다([까닭](../server/README.md#merge)). 저장은 `patch`나 `update`로 하세요.
- **`commit`은 앱이 합니다.** 거절된 쓰기는 하나도 남지 않으므로, 오류를 잡고 `commit`해도 그 앞에 앱이 한 일만 저장됩니다. 오류 뒤에는 세션을 바로 닫거나 `commit`, `rollback`으로 끝내세요. 그 앞에 저장한 것이 있는 채로 열어 두면 잠금이 남아 다른 저장이 기다립니다.
- **SQLAlchemy의 `after_commit` 이벤트는 앱이 `commit`하기 전에도 불립니다.** `Records`가 쓰기마다 세이브포인트를 쓰기 때문입니다. 메일이나 알림을 보내는 함수라면 첫 줄에 `if session.in_nested_transaction(): return`을 적어 앱의 `commit`에서만 보내세요.
- 쓰는 메서드는 번호만 돌려줍니다. 저장한 결과가 필요하면 `get`으로 다시 읽으세요.
- 예제의 `x-tenant` 헤더는 로그인을 대신한 것입니다. 실제 앱에서는 로그인한 사용자에게서 회사 번호를 얻으세요.

## 볼 수 있는 주문 — where

`where`에는 이 사람이 다룰 수 있는 행의 조건을 넘깁니다. 위의 `mine`이 그 조건입니다. 조건 하나나 조건의 목록을 받습니다.

- **읽고 쓰는 주소에 모두 넘기세요.** 빠뜨리면 다른 회사의 주문까지 열립니다. 빠뜨린 것을 `Records`가 알려 주지는 못합니다.
- 조건에 맞지 않는 주문은 404 `찾을 수 없습니다`입니다. 없는 주문과 문구가 같아 그런 주문이 있는지 드러나지 않습니다.
- `create`, `patch`, `update`는 **저장한 뒤의 값도** 이 조건에 맞는지 봅니다. 벗어나면 403입니다. 입력 모델에 실수로 `tenant_idx`를 적어도 주문을 남의 회사로 옮길 수 없습니다.
- **`where`는 주문만 봅니다.** 줄의 칸이나 `customer_idx` 같은 외래 키가 남의 회사 자료를 가리키는지는 앱이 [업무 규칙](#업무-규칙-더하기)에서 확인하세요.
- 등록할 때 서버가 정하는 값은 위의 `create_order`처럼 `tenant_idx=tenant`로 넘깁니다. 입력 모델에 같은 칸이 있어도 이 값이 들어갑니다.
- 저장하면서 바뀌는 값으로는 거르지 마세요. `where=Order.status == "대기"`를 넘기면 상태를 ‘완료’로 바꾸는 저장이 403이 됩니다. 그런 확인은 [업무 규칙](#업무-규칙-더하기)에 적습니다.

## 동시에 고칠 때 — version

두 사람이 같은 주문을 열어 두고 차례로 저장하면 나중 사람이 앞사람의 값을 모르고 덮어씁니다. 읽을 때 받은 `version`을 함께 보내면 막을 수 있습니다.

1. 갑과 을이 주문을 엽니다. 둘 다 `version`이 1입니다.
2. 갑이 `?version=1`로 저장합니다. 주문의 `version`이 2가 됩니다.
3. 을이 `?version=1`로 저장합니다. 409 `다른 사람이 먼저 고쳤습니다. 다시 불러온 뒤 고치세요`가 납니다.

- `patch`, `delete`, `restore`는 `version`을 보냈을 때만 견줍니다. 셀 하나를 고치는 저장은 보내지 않는 편이 낫습니다([이유](editing.md#서버에-저장하기)).
- **`update`에는 꼭 보내야 합니다.** 안 보낸 칸을 비우고 빠진 줄을 지우므로, 낡은 화면에서 보내면 남이 넣은 것까지 사라집니다.
- 줄만 고쳐도 주문의 `version`이 오릅니다. 줄의 모델에도 `version=True`를 달면 그 줄의 번호도 함께 오릅니다.
- 주문에 `version`이 있으면 줄도 주문을 거쳐 저장하세요. `Records(OrderLine)`으로 줄만 저장하면 주문의 `version`이 오르지 않아, 주문을 열어 둔 사람이 409 없이 덮어씁니다.
- 저장을 시작해 `commit`할 때까지 그 주문을 잠급니다. SQLite는 데이터베이스 전체를 잠그므로 여러 사람이 함께 고치는 앱에는 PostgreSQL을 쓰세요.

## SQLite를 쓸 때

- **파일 DB를 쓰고 요청마다 연결을 따로 여세요.** 위의 `create_engine("sqlite:///orders.db")`면 됩니다. 메모리 DB(`sqlite://`)를 `StaticPool`로 열면 모든 요청이 연결 하나를 나눠 써서, 한 요청의 `commit`이 다른 요청의 저장까지 확정하고 `rollback`도 함께 취소합니다. 한 번에 하나씩 도는 시험에서만 쓰세요.
- `connect_args`에 `"autocommit": True`를 넣지 마세요. `commit`이 아무 일도 하지 않습니다. `Records`는 이 연결에서 저장하지 않고 `ValueError`를 냅니다.
- 앱의 `session.begin_nested()` 안에서 저장하면 `ValueError`가 납니다. 파이썬의 SQLite 드라이버가 트랜잭션을 늦게 열어 `rollback`해도 저장이 남을 수 있기 때문입니다. 쓰기 하나하나는 `Records`가 이미 되돌리므로 대개 `begin_nested()`를 빼면 됩니다. 꼭 필요하면 엔진을 이렇게 여세요.

```python
engine = create_engine("sqlite:///orders.db", connect_args={"autocommit": False})

@event.listens_for(engine, "connect")
def keep_foreign_keys(connection, _):
    connection.autocommit = True  # 트랜잭션 안에서는 이 PRAGMA가 말없이 무시됩니다
    connection.execute("PRAGMA foreign_keys=ON")
    connection.autocommit = False
```

이렇게 열면 두 사람이 같은 때 저장할 때 한쪽이 기다리지 않고 `database is locked` 오류를 받을 수 있습니다. 그때는 다시 저장하게 하세요.

## 줄을 저장하는 규칙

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
- 여러 개 연결된 관계(1:N)만 저장합니다. 고객처럼 하나만 연결된 행과 N:M 관계는 읽기만 합니다.
- 줄 번호를 사람이 정하는 테이블에서는, 지운 번호를 다시 보내면 그 줄이 되살아납니다.

## 삭제와 되돌리기

| 모델 | `delete`가 하는 일 | `restore` |
|---|---|---|
| `deleted=True` 표시가 있음 | 표시만 합니다. | 됩니다. |
| 표시가 없음 | 행을 정말로 지웁니다. 다른 자료가 이어져 있으면 409입니다. | `ValueError` |

- 주문을 삭제해도 줄에는 표시하지 않습니다. 되돌리면 따로 지웠던 줄은 지워진 채로 돌아옵니다.
- 지운 주문도 읽으려면 `get`에 `with_deleted=True`를 넘깁니다. `with_deleted=[Order]`는 지운 주문은 보이고 지운 줄은 뺍니다.
- **SQLite에서 삭제 표시가 없는 행을 지우려면** 모델에 `__table_args__ = {"sqlite_autoincrement": True}`를 적고 테이블을 다시 만드세요. SQLite는 지운 번호를 다음 새 행에 다시 주므로, 지운 줄을 고치려던 늦은 요청이 새 줄을 고칩니다. 적지 않으면 지울 때 `ValueError`가 납니다. 번호를 직접 정하거나 UUID를 쓰는 테이블과 PostgreSQL에는 필요 없습니다. 모델에 관계를 적지 않고 DB의 `ON DELETE CASCADE`로만 이어진 테이블은 확인하지 못하니 직접 챙기세요.

```python
class Tag(SQLModel, table=True):
    __table_args__ = {"sqlite_autoincrement": True}

    idx: Optional[int] = Field(default=None, primary_key=True)
    name: str

tags = Records(Tag)
```

## 목록과 함께 쓰기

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
- [서버에 연결하기](server-quickstart.md)의 `app.py`에 붙인다면 그 글의 메모리 DB를 [파일 DB](#sqlite를-쓸-때)로 바꾸고, `Order`에 `version`, `deleted`, `lines`를, `OrderRow`에 `version`과 `lines`를 더하세요. `customer_idx`와 `ordered_at`처럼 비울 수 없는 열은 입력 모델에 적거나 `create`에 `tenant_idx`처럼 넘깁니다. 빠뜨리면 400 `customer_idx: 값이 필요합니다`가 납니다.

## 업무 규칙 더하기

문서번호 붙이기나 상태를 바꿔도 되는지 확인하는 일은 `Records`를 물려받아 감쌉니다.

```python
from fastapi import HTTPException

class Orders(Records[Order]):
    def patch(self, session, key, data, *, version=None, **options):
        order = self.get(session, key, **options)
        if order.memo == "마감":
            raise HTTPException(status_code=400, detail="마감한 주문은 고칠 수 없습니다")
        checked = order.version if version is None else version
        return super().patch(session, key, data, version=checked, **options)

records = Orders(Order)
```

**확인한 `version`을 꼭 함께 넘기세요.** 확인한 뒤 저장하기 전에 다른 사람이 마감하면 409가 나고 저장되지 않습니다. 넘기지 않으면 마감한 주문이 고쳐집니다.

`update`와 `delete`에는 이 규칙이 걸리지 않습니다. 그 주소도 연다면 같은 방법으로 감싸세요.

## 메서드

| 메서드 | 하는 일 |
|---|---|
| `Records(model)` | 만들기. 표시를 잘못 달았으면 `ValueError`입니다. |
| `get(session, key, where=ALL_ROWS, with_deleted=False)` | 한 건을 줄까지 읽기 |
| `create(session, data, where=ALL_ROWS, **values)` | 등록. `values`는 서버가 정하는 칸입니다. |
| `patch(session, key, data, where=ALL_ROWS, version=None)` | 보낸 칸만 고치기 |
| `update(session, key, data, where=ALL_ROWS, version=None)` | 통째로 바꾸기. 모델에 `version=True`가 있으면 여기서도 꼭 넘깁니다. |
| `delete(session, key, where=ALL_ROWS, version=None)` | 삭제 |
| `restore(session, key, where=ALL_ROWS, version=None)` | 삭제한 것을 되돌리기 |

기본 키가 여러 열이면 `key`에 튜플을 넘깁니다.

## 저장이 거절될 때

`HTTPException`이 나고, `detail`은 화면에 그대로 보여 줘도 됩니다.

| 상태 | 원인 |
|---|---|
| 400 | 이 주문에 없는 줄 번호, 이미 지운 줄, 같은 줄을 두 번 보냄, 비울 수 없는 칸에 `null`, 너무 긴 값, 고칠 칸이 없는 `patch` |
| 403 | 저장하면 `where`를 벗어나는 값 |
| 404 | 없는 주문, 지운 주문, `where` 밖의 주문 |
| 409 | 다른 사람이 먼저 고침(`version`이 다름), 겹치면 안 되는 값이 이미 있음, 다른 자료가 이어져 있어 지울 수 없음 |

입력 모델의 형식이 틀리면 FastAPI가 422를 돌려줍니다. 입력 모델에 테이블에 없는 열이 있는 것 같은 코드의 실수는 `ValueError`입니다.
