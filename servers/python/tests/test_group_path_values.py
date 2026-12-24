"""펼친 그룹의 값이 열의 타입에 맞지 않으면 그런 그룹이 없는 것이다 — PostgreSQL 이 500 을 내지 않는다.

진짜 enum 열은 공통 시험의 표에 없다. 날짜 · 시각 · 수식의 값은 Java 서버가 아직 400 을 내어 공통 시험에 두지 않았다.
"""

import enum
from datetime import date, datetime, timezone
from typing import Iterator, Optional

import pytest
from sqlalchemy.orm import registry
from sqlmodel import Session, SQLModel, select

from kokotable_server import Field, TableQuery, TableRequest

from .lists import DATABASES, database


class Base(SQLModel, registry=registry()):
    """이 파일의 테이블만 담는 등록부"""


class Grade(enum.Enum):
    GOOD = "좋음"
    BAD = "나쁨"


class Size(enum.Enum):
    SMALL = 1
    BIG = 2


class Sample(Base, table=True):
    idx: Optional[int] = Field(default=None, primary_key=True)
    name: str = "가"
    grade: Grade = Grade.GOOD
    size: Size = Size.SMALL
    day: date = date(2026, 2, 1)
    at: datetime = datetime(2026, 2, 1, 9, tzinfo=timezone.utc)


@pytest.fixture(params=DATABASES)
def db(request: pytest.FixtureRequest) -> Iterator[Session]:
    with database(request.param, Base.metadata) as session:
        session.add_all([Sample(idx=1), Sample(idx=2, grade=Grade.BAD, size=Size.BIG, name="5", day=date(2026, 2, 2))])
        session.commit()
        yield session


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
        *[("at", value, []) for value in ("abc", 5, True)],
        *[("label", value, []) for value in (True, 5)],
        ("twice", 4, [2]),
        ("twice", "abc", []),
    ],
)
def test_opening_a_group(db: Session, key, value, expected) -> None:
    request = TableRequest.model_validate(
        {
            "virtualColumns": {"label": {"expr": "[{name}]", "type": "string"}, "twice": {"expr": "{idx} * 2", "type": "number"}},
            "grouping": [key],
            "groupExpansion": {"path": [{"key": key, "value": value}], "offset": 0, "limit": 10},
        }
    )
    page = TableQuery(select(Sample)).run(db, request)
    assert ([row.idx for row in page.data], page.meta.total_count) == (expected, len(expected))
