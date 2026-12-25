"""한 건 읽기 · 등록 · 수정 · 삭제 · 복원 — 주문과 그 줄을 `Records` 로 저장한다.

    cd servers/python && python -m uvicorn examples.edit_app:app --port 8000

    curl -s localhost:8000/api/orders -H 'content-type: application/json' \\
      -d '{"order_no": "ORD-1", "lines": [{"product": "의자", "qty": 2}]}'
    curl -s localhost:8000/api/orders/1

표의 `onCreate` 는 POST, `onCommit` · `onSave` 는 PATCH, `onDelete` 는 DELETE 를 부르면 된다.
"""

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


# ── 입력 모델 — 여기 적은 칸은 모두 클라이언트가 쓸 수 있다 ──
# tenant_idx 는 서버가 정하므로 적지 않는다.
# 모르는 칸은 오류로 답한다. 버리면 본문에 잘못 넣은 version 이나 철자가 틀린 칸이 말없이 사라진다.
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


# ── 응답 모양 ───────────────────────────────────────────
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
