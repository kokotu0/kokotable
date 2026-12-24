"""테스트용 주문을 담은 메모리 SQLite 데이터베이스."""

from __future__ import annotations

import json
import os
from datetime import datetime
from pathlib import Path
from typing import Dict, Iterator, List

import pytest
import sqlmodel
from sqlalchemy import create_engine
from sqlalchemy.pool import StaticPool
from sqlmodel import Session, SQLModel

from kokotable_server.sqlite_compat import register_sqlite_functions

from .models import Article, Order, OrderItem, OrderStatus, Setting  # noqa: F401 - registers tables

# The frontend lives in the same repository, two levels up from ``servers/python/``. Resolve it from this
# file so the contract tests run from any checkout or worktree; ``KOKO_FRONTEND_ROOT`` overrides it
# for an out-of-tree frontend. These paths are *required*: a missing fixture directory used to make
# the contract tests skip silently, which is how the backend drifted away from the frontend unseen.
FRONTEND_ROOT = Path(os.environ.get("KOKO_FRONTEND_ROOT") or Path(__file__).resolve().parents[3])
CONTRACT_SCHEMA = FRONTEND_ROOT / "contract/table-request.schema.json"
REQUEST_DIR = FRONTEND_ROOT / "tests/contract/requests"
NEGATIVE_DIR = REQUEST_DIR / "negative"


def require_frontend_fixtures() -> None:
    """Fail loudly when the frontend half of the contract is not where we expect it."""
    missing = [p for p in (CONTRACT_SCHEMA, REQUEST_DIR, NEGATIVE_DIR) if not p.exists()]
    if missing:
        raise RuntimeError(
            "frontend contract files not found: "
            + ", ".join(str(p) for p in missing)
            + f"\n  frontend root: {FRONTEND_ROOT}"
            + "\n  run `npm run contract:check` at the repository root to regenerate the request fixtures,"
            " or set KOKO_FRONTEND_ROOT."
        )


def load_request_cases(directory: Path) -> Dict[str, dict]:
    """``{case name: request dict}`` from the frontend fixture directory."""
    cases: Dict[str, dict] = {}
    for path in sorted(directory.glob("*.json")):
        payload = json.loads(path.read_text(encoding="utf-8"))
        cases[payload.get("case", path.stem)] = payload["request"]
    return cases


#: SQLModel 0.0.45 부터 `datetime` 열이 UTC 로 저장되고 `NaiveDatetime` 열을 만들 수 있다 — 그 뜻을 묻는 시험에 단다
needs_utc_datetime = pytest.mark.skipif(
    tuple(map(int, sqlmodel.__version__.split("."))) < (0, 0, 45), reason="SQLModel 0.0.45 부터 datetime 열이 UTC 다"
)


@pytest.fixture(scope="session")
def engine():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    register_sqlite_functions(engine)
    SQLModel.metadata.create_all(engine)
    with Session(engine) as session:
        _seed(session)
        session.commit()
    return engine


@pytest.fixture()
def session(engine) -> Iterator[Session]:
    with Session(engine) as session:
        yield session
        session.rollback()


def _seed(session: Session) -> None:
    orders: List[Order] = [
        Order(
            idx=1,
            name="김철수 주문",
            status=OrderStatus.DONE,
            amount=1500,
            region="서울",
            created_at=datetime(2026, 1, 10, 9, 0),
            planned_process_date=datetime(2026, 1, 11),
            items=[OrderItem(sku="A", quantity=2), OrderItem(sku="B", quantity=1)],
        ),
        Order(
            idx=2,
            name="김영희 주문",
            status=OrderStatus.DONE,
            amount=800,
            region="부산",
            created_at=datetime(2026, 1, 20, 9, 0),
            planned_process_date=datetime(2026, 1, 21),
            items=[OrderItem(sku="A", quantity=5)],
        ),
        Order(
            idx=3,
            name="이민수 주문",
            status=OrderStatus.PENDING,
            amount=3000,
            region="서울",
            created_at=datetime(2026, 2, 1, 9, 0),
            planned_process_date=datetime(2026, 2, 2),
            items=[],
        ),
        Order(
            idx=4,
            name="김 철 수 재주문",
            status=OrderStatus.DONE,
            amount=12000,
            region="서울",
            created_at=datetime(2026, 1, 25, 9, 0),
            planned_process_date=datetime(2026, 1, 26),
            items=[OrderItem(sku="C", quantity=3)],
        ),
        Order(
            idx=5,
            name="박지훈 주문",
            status=OrderStatus.CANCELLED,
            amount=500,
            region=None,
            created_at=datetime(2025, 12, 31, 9, 0),
            items=[OrderItem(sku="A", quantity=1, deleted=True)],
        ),
        Order(
            idx=6,
            name="삭제된 김씨 주문",
            status=OrderStatus.DONE,
            amount=99999,
            region="서울",
            created_at=datetime(2026, 1, 15, 9, 0),
            deleted=True,
            items=[],
        ),
    ]
    session.add_all(orders)
    session.add(Article(idx=1, title="hello", body="world"))
    session.add_all(
        [
            Setting(key="alpha", enabled=True),
            Setting(key="beta", enabled=False),
            Setting(key="gamma", enabled=None),
        ]
    )
