"""주문 1 : 줄 N : 부품 M 의 시험 표와 씨앗. SQLite 는 늘, PostgreSQL 은 KOKO_CONFORMANCE_PG_URL 이 있을 때 연다."""

import os
from contextlib import contextmanager
from typing import Iterator, List, Optional
from uuid import uuid4

import pytest
from sqlalchemy import MetaData, create_engine, event
from sqlalchemy.orm import registry
from sqlalchemy.pool import NullPool, StaticPool
from sqlmodel import Relationship, Session, SQLModel

from kokotable_server import Field, TableRequest
from kokotable_server.sqlite_compat import register_sqlite_functions

PG_URL = os.environ.get("KOKO_CONFORMANCE_PG_URL")
DATABASES = ["sqlite", "postgres"]


@contextmanager
def database(name: str, metadata: MetaData) -> Iterator[Session]:
    if name == "sqlite":
        engine = register_sqlite_functions(create_engine("sqlite://", poolclass=StaticPool))
    elif not PG_URL:
        pytest.skip("KOKO_CONFORMANCE_PG_URL 이 없다 — tests/conformance/conformance-pg.sh 가 Postgres 를 띄워 넘긴다")
    else:
        # 시험 일꾼 여럿이 한 DB 를 쓴다 — 저마다 제 스키마에 표를 만든다
        url, schema = PG_URL.replace("postgresql://", "postgresql+psycopg://"), f"lists_{uuid4().hex}"
        engine = create_engine(url, poolclass=NullPool, connect_args={"options": f"-csearch_path={schema}"})
        with engine.begin() as connection:
            connection.exec_driver_sql(f"CREATE SCHEMA {schema}")
    metadata.create_all(engine)
    with Session(engine) as session:
        yield session
    if name == "postgres":
        with engine.begin() as connection:
            connection.exec_driver_sql(f"DROP SCHEMA {schema} CASCADE")
    engine.dispose()


class Base(SQLModel, registry=registry()):
    """이 파일의 테이블만 담는 등록부"""


class Buyer(Base, table=True):
    idx: Optional[int] = Field(default=None, primary_key=True)
    name: str
    balance: int = 0


class Shipment(Base, table=True):
    idx: Optional[int] = Field(default=None, primary_key=True)
    status: str
    amount: int
    buyer_idx: Optional[int] = Field(default=None, foreign_key="buyer.idx")
    deleted: bool = Field(default=False, deleted=True)

    buyer: Optional[Buyer] = Relationship()
    lines: List["Line"] = Relationship(back_populates="shipment")
    notes: List["Note"] = Relationship()


class Line(Base, table=True):
    idx: Optional[int] = Field(default=None, primary_key=True)
    shipment_idx: int = Field(foreign_key="shipment.idx", index=True)
    product: str
    qty: int
    deleted: bool = Field(default=False, deleted=True)

    shipment: Optional[Shipment] = Relationship(back_populates="lines")
    parts: List["Part"] = Relationship()


class Part(Base, table=True):
    idx: Optional[int] = Field(default=None, primary_key=True)
    line_idx: int = Field(foreign_key="line.idx", index=True)
    code: str
    qty: int
    deleted: bool = Field(default=False, deleted=True)


class Note(Base, table=True):
    idx: Optional[int] = Field(default=None, primary_key=True)
    shipment_idx: int = Field(foreign_key="shipment.idx", index=True)
    kind: str


def part(code: str, qty: int, deleted: bool = False) -> Part:
    return Part(code=code, qty=qty, deleted=deleted)


def line(product: str, qty: int, *parts: Part, deleted: bool = False) -> Line:
    return Line(product=product, qty=qty, parts=list(parts), deleted=deleted)


def seed(session: Session) -> None:
    """1 과 2 는 완료, 3 과 4 는 대기. 3 의 부품은 줄이나 부품이 지워졌고, 4 는 줄이 없고, 5 는 지운 주문이다."""
    buyer = Buyer(name="가람", balance=100)
    session.add_all(
        [
            Shipment(
                idx=1, status="완료", amount=1, buyer=buyer,
                lines=[line("의자", 1, part("다리", 4), part("못", 1), part("못", 500, True)), line("책상", 9, part("상판", 9))],
            ),
            Shipment(idx=2, status="완료", amount=2, buyer=buyer, lines=[line("의자", 5, part("다리", 1)), line("의자", 6, part("다리", 9))]),
            Shipment(idx=3, status="대기", amount=3, lines=[line("선반", 3, part("다리", 8, True)), line("의자", 99, part("판", 700), deleted=True)]),
            Shipment(idx=4, status="대기", amount=4),
            Shipment(idx=5, status="완료", amount=1000, deleted=True, lines=[line("의자", 1000, part("다리", 1000))]),
        ]
    )
    session.commit()
    session.expunge_all()


@pytest.fixture(params=DATABASES, name="db")
def shipments_db(request: pytest.FixtureRequest) -> Iterator[Session]:
    with database(request.param, Base.metadata) as session:
        seed(session)
        yield session


@pytest.fixture(name="statements")
def shipments_statements(db: Session) -> Iterator[List[str]]:
    seen: List[str] = []

    def record(_conn, _cursor, statement, *_rest) -> None:
        seen.append(statement)

    event.listen(db.get_bind(), "before_cursor_execute", record)
    yield seen
    event.remove(db.get_bind(), "before_cursor_execute", record)


def request(**fields) -> TableRequest:
    return TableRequest.model_validate({"pagination": {"pageIndex": 0, "pageSize": 1000}, **fields})


def filters(*wanted) -> dict:
    """`filters(("lines.qty", "greaterThan", 8))` → 요청의 필터 칸."""
    return {
        "columnFilters": [{"id": path, "value": value} for path, _, value in wanted],
        "columnFilterFns": {path: operator for path, operator, _ in wanted},
    }
