"""가장 작은 kokotable 백엔드 — 이 파일 하나로 서버 모드 표가 붙는다.

    pip install "kokotable-server[fastapi] @ git+https://github.com/kokotu0/kokotable.git@server-v0.103.0#subdirectory=servers/python" uvicorn
    uvicorn app:app --reload --port 8000        # 이 폴더에서

    curl -s localhost:8000/api/orders/query -H 'content-type: application/json' \\
      -d '{"pagination": {"pageIndex": 0, "pageSize": 3}, "sorting": [{"id": "amount", "desc": true}]}'

모델 둘(고객 1 ──< 주문), 응답 모양(OrderRow) 하나, 표 선언 하나, 라우터 한 줄이다. 프론트는 시작하기의
`Order` 타입·열과 같은 모양을 받는다(demo-site/docs/getting-started.md).
"""

from __future__ import annotations

import random
from datetime import datetime, timedelta
from typing import Literal, Optional

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import NaiveDatetime
from sqlalchemy import create_engine
from sqlalchemy.orm import registry
from sqlalchemy.pool import StaticPool
from sqlmodel import Field, Relationship, Session, SQLModel, select

from kokotable_server import ALL_ROWS, TableQuery
from kokotable_server.fastapi import table_query_router
from kokotable_server.sqlite_compat import register_sqlite_functions


# ── 테이블 ──────────────────────────────────────────────
# 앱에서는 SQLModel 을 바로 상속하면 된다. 여기서는 같은 프로세스에서 도는 다른 예제의
# `Order` 와 이름이 섞이지 않게 이 파일만의 등록부를 둔다.
class Base(SQLModel, registry=registry()):
    pass


class Customer(Base, table=True):
    __tablename__ = "customers"

    idx: Optional[int] = Field(default=None, primary_key=True)
    name: str
    grade: str  # VIP · GOLD · NORMAL


class Order(Base, table=True):
    __tablename__ = "orders"

    idx: Optional[int] = Field(default=None, primary_key=True)
    order_no: str
    customer_idx: int = Field(foreign_key="customers.idx")
    status: str  # 대기 · 진행 · 완료 · 취소
    amount: Optional[int] = None
    ordered_at: NaiveDatetime

    # N:1 — 응답의 customer 필드가 이 관계에서 나온다
    customer: Customer = Relationship(sa_relationship_kwargs={"lazy": "selectin"})


# ── 응답 모양 ───────────────────────────────────────────
# 프론트의 `Order` 타입과 같은 모양.
class CustomerRef(SQLModel):
    idx: int
    name: str
    grade: Literal["VIP", "GOLD", "NORMAL"]


class OrderRow(SQLModel):
    idx: int
    order_no: str
    status: Literal["대기", "진행", "완료", "취소"]
    amount: Optional[int]
    ordered_at: datetime
    customer: CustomerRef


# ── 표 선언 ─────────────────────────────────────────────
# request 에 있는 열만 클라이언트가 필터·정렬·그룹에 쓸 수 있다. 여기서는 보내는 모양과 같게 둔다
# (customer.name · customer.grade 는 되고, 거기 없는 customer_idx 는 400).
orders = TableQuery(select(Order), request=OrderRow, response=OrderRow)


# ── DB 와 세션 ──────────────────────────────────────────
# 메모리 SQLite. 실제 앱에서는 create_engine("postgresql+psycopg://…") 하나만 바뀐다.
engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
register_sqlite_functions(engine)  # SQLite 에 없는 함수(regexp_replace · trunc)를 채운다. PostgreSQL 은 필요 없다


def seed(session: Session, count: int = 200) -> None:
    rng = random.Random(7)
    customers = [
        Customer(name=name, grade=grade)
        for name, grade in [("김하늘", "VIP"), ("이바다", "GOLD"), ("박구름", "NORMAL"), ("최들판", "NORMAL")]
    ]
    session.add_all(customers)
    session.flush()
    start = datetime(2026, 11, 1, 9, 0)
    for i in range(1, count + 1):
        session.add(
            Order(
                order_no=f"ORD-{i:04d}",
                customer_idx=rng.choice(customers).idx,
                status=rng.choice(["대기", "진행", "완료", "완료", "취소"]),
                amount=None if i % 25 == 0 else rng.randint(1, 500) * 1000,
                ordered_at=start + timedelta(hours=i * 3),
            )
        )


Base.metadata.create_all(engine)
with Session(engine) as _session:
    seed(_session)
    _session.commit()


def get_session():
    with Session(engine) as session:
        yield session


# ── 앱 ──────────────────────────────────────────────────
app = FastAPI(title="kokotable minimal")

# 프론트 개발 서버가 다른 포트(예: Vite 5173)에서 직접 부를 때만 필요하다.
# Vite 프록시로 같은 주소처럼 부르면 CORS 는 없어도 된다(demo-site/docs/getting-started.md 5절).
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["POST"],
    allow_headers=["content-type", "authorization"],
)

# POST /api/orders/query — 본문 TableRequest, 응답 TableResponse({ data, meta: { total_count }, groups })
# scope 는 이 사람이 볼 수 있는 행의 조건을 돌려주는 의존성이다. 이 예제는 모두에게 다 보여 준다
app.include_router(table_query_router(orders, get_session, scope=ALL_ROWS, prefix="/api/orders"))
