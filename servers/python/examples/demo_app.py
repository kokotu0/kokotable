"""실서버 데모 — koko-table 프론트를 붙여 서버 모드 왕복을 눈으로 확인한다.

    .venv/bin/python -m uvicorn examples.demo_app:app --port 8765

sqlite 메모리 DB 에 결정적 시드(주문 300건 + 품목)를 넣고 `POST /orders/query` 를 연다.
CORS 는 전부 허용(데모 전용). 프론트: koko-table 스토리 "서버 모드 기능/실서버_연결",
또는 `KOKO_LIVE_URL=http://localhost:8765 npx vitest run packages/query/src/live.test.ts`.
"""

from __future__ import annotations

import random
from datetime import datetime, timedelta

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import create_engine
from sqlalchemy.pool import StaticPool
from sqlmodel import Session, SQLModel

from koko_table_server import CONTRACT_VERSION
from koko_table_server.fastapi import table_query_router
from koko_table_server.sqlite_compat import register_sqlite_functions
from tests.models import Order, OrderItem, OrderStatus

REGIONS = ["서울", "부산", "대구", "광주", None]
NAMES = ["김철수", "김영희", "이민수", "박지훈", "도 담 상사", "ACME Corp", "무진상사", "한빛물산"]
SKUS = ["볼트", "너트", "와셔", "브라켓"]


def seed(session: Session, count: int = 300) -> None:
    rng = random.Random(20260907)
    base = datetime(2026, 1, 1, 9, 0)
    for i in range(1, count + 1):
        created = base + timedelta(days=rng.randint(0, 180), hours=rng.randint(0, 12))
        status = rng.choice([OrderStatus.DONE, OrderStatus.DONE, OrderStatus.PENDING, OrderStatus.CANCELLED])
        items = [OrderItem(sku=rng.choice(SKUS), quantity=rng.randint(1, 10)) for _ in range(rng.randint(0, 3))]
        session.add(
            Order(
                idx=i,
                name=f"{rng.choice(NAMES)} 주문 {i}",
                status=status,
                amount=rng.choice([0, 500, 1500, 3000, 12000, 48000, 99000]) + rng.randint(0, 999),
                region=rng.choice(REGIONS),
                created_at=created,
                planned_process_date=created + timedelta(days=1),
                planned_finish_date=created + timedelta(days=5),
                actual_process_date=created + timedelta(days=1) if rng.random() < 0.5 else None,
                deleted=rng.random() < 0.03,
                items=items,
            )
        )


engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
register_sqlite_functions(engine)
SQLModel.metadata.create_all(engine)
with Session(engine) as _s:
    seed(_s)
    _s.commit()


def get_session():
    with Session(engine) as session:
        yield session


app = FastAPI(title="koko-table-server demo")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])
# 응답 모델 없이 ORM 행을 그대로 내보내므로 기본 경계는 Order 의 컬럼이다. 데모 화면(관계 열
# "품목")이 쓰는 items.sku / items.quantity 만 더 연다 — 관계 필터 hasChild/hasAny 가 그 경로다.
app.include_router(
    table_query_router(
        Order, get_session, prefix="/orders", tags=["orders"], extra_paths=["items.sku", "items.quantity"]
    )
)


@app.get("/health")
def health() -> dict:
    return {"ok": True, "contractVersion": CONTRACT_VERSION, "rows": 300}
