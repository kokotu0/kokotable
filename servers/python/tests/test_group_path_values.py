"""펼친 그룹의 값이 열의 타입에 맞지 않으면 그런 그룹이 없는 것이다 — PostgreSQL 이 500 을 내지 않는다.

SQLite 는 늘, PostgreSQL 은 KOKO_CONFORMANCE_PG_URL 이 있을 때 돈다. 진짜 enum 열은 공통 시험의 표에 없어 여기서 본다.
"""

import enum
import os
from datetime import date
from typing import Iterator, Optional
from uuid import uuid4

import pytest
from sqlalchemy import Engine, create_engine, text
from sqlalchemy.pool import StaticPool
from sqlmodel import Session, SQLModel

from kokotable_server import Field, TableQuery, TableRequest
from kokotable_server.sqlite_compat import register_sqlite_functions

PG_URL = os.environ.get("KOKO_CONFORMANCE_PG_URL")


class Grade(enum.Enum):
    GOOD = "좋음"
    BAD = "나쁨"


class Size(enum.Enum):
    SMALL = 1
    BIG = 2


class Sample(SQLModel, table=True):
    __tablename__ = "kts_path_sample"

    idx: Optional[int] = Field(default=None, primary_key=True)
    name: str = "가"
    grade: Grade = Grade.GOOD
    size: Size = Size.SMALL
    day: date = date(2026, 2, 1)


@pytest.fixture(params=["sqlite", "postgres"])
def db(request) -> Iterator[Session]:
    if request.param == "sqlite":
        engine = register_sqlite_functions(create_engine("sqlite://", poolclass=StaticPool))
    elif not PG_URL:
        pytest.skip("KOKO_CONFORMANCE_PG_URL 이 없다")
    else:
        engine = _own_schema(PG_URL.replace("postgresql://", "postgresql+psycopg://"))
    SQLModel.metadata.create_all(engine, tables=[Sample.__table__])
    with Session(engine) as session:
        session.add_all([Sample(idx=1), Sample(idx=2, grade=Grade.BAD, size=Size.BIG, name="5", day=date(2026, 2, 2))])
        session.commit()
        yield session
    if request.param == "postgres":
        SQLModel.metadata.drop_all(engine, tables=[Sample.__table__])
    engine.dispose()


def _own_schema(url: str) -> Engine:
    """시험 일꾼 여럿이 한 DB 를 쓴다 — 저마다 제 스키마에 표를 만든다."""
    schema = f"path_{uuid4().hex}"
    engine = create_engine(url, connect_args={"options": f"-csearch_path={schema}"})
    with engine.begin() as connection:
        connection.execute(text(f"CREATE SCHEMA {schema}"))
    return engine


@pytest.mark.parametrize(
    "key, value, expected",
    [
        ("grade", "좋음", [1]),
        ("grade", "GOOD", [1]),
        ("size", 2, [2]),
        ("name", 5, [2]),
        ("day", "2026-02-02", [2]),
        *[("grade", value, []) for value in ("없음", "", "EMPTY", 5, True)],
        *[("size", value, []) for value in (3, "2")],
        *[("name", value, []) for value in (True, 1.5)],
        *[("day", value, []) for value in ("abc", 5, False)],
        *[("label", value, []) for value in (True, 5)],
    ],
)
def test_opening_a_group(db: Session, key, value, expected) -> None:
    request = TableRequest.model_validate(
        {
            "virtualColumns": {"label": {"expr": "[{name}]", "type": "string"}},
            "grouping": [key],
            "groupExpansion": {"path": [{"key": key, "value": value}], "offset": 0, "limit": 10},
        }
    )
    page = TableQuery(Sample).run(db, request)
    assert ([row.idx for row in page.data], page.meta.total_count) == (expected, len(expected))
