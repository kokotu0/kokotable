"""Small SQLModel schema used by the package tests.

The column names mirror the ones the koko-table contract fixtures use
(``tests/contract/requests/*.json``): idx, name, status, amount, region,
created_at, items (1:N), planned/actual process/finish dates.
"""

import enum
from datetime import date, datetime
from typing import List, Optional

from pydantic import NaiveDatetime
from sqlalchemy import Column, Enum
from sqlmodel import Relationship, SQLModel

from koko_table_server import Field


class OrderStatus(str, enum.Enum):
    PENDING = "대기"
    DONE = "완료"
    CANCELLED = "취소"


class Order(SQLModel, table=True):
    __tablename__ = "kts_order"

    idx: Optional[int] = Field(default=None, primary_key=True)
    name: str
    # 그룹 확장 경로와 inArray 필터가 돌려주는 값("완료")을 그대로 저장한다.
    status: OrderStatus = Field(
        default=OrderStatus.PENDING,
        sa_column=Column(Enum(OrderStatus, values_callable=lambda e: [m.value for m in e], name="kts_order_status")),
    )
    amount: float = 0
    region: Optional[str] = None
    # sqlmodel >= 0.0.43에서 시간대 없는 시각을 쓰려면 필드에 명시해야 한다.
    created_at: NaiveDatetime = Field(default_factory=datetime.now)
    planned_process_date: Optional[NaiveDatetime] = None
    planned_finish_date: Optional[NaiveDatetime] = None
    actual_process_date: Optional[NaiveDatetime] = None
    actual_finish_date: Optional[NaiveDatetime] = None
    deleted: bool = Field(default=False, deleted=True)

    items: List["OrderItem"] = Relationship(back_populates="order")


class OrderItem(SQLModel, table=True):
    __tablename__ = "kts_order_item"

    idx: Optional[int] = Field(default=None, primary_key=True)
    order_idx: int = Field(foreign_key="kts_order.idx")
    sku: str
    quantity: int = 1
    deleted: bool = Field(default=False, deleted=True)

    order: Optional[Order] = Relationship(back_populates="items")


class Setting(SQLModel, table=True):
    """A table keyed by ``key`` with no ``idx`` column, and a nullable boolean.

    The default sort falls back to ``idx``; this model checks that a source without it still
    answers. ``enabled`` is three-state (true / false / NULL) for the boolean filter.
    """

    __tablename__ = "kts_setting"

    key: str = Field(primary_key=True)
    enabled: Optional[bool] = None


class Article(SQLModel, table=True):
    """A table without a ``deleted`` column - soft delete auto-detection must stay off."""

    __tablename__ = "kts_article"

    idx: Optional[int] = Field(default=None, primary_key=True)
    title: str
    body: Optional[str] = None


class Trip(SQLModel, table=True):
    __tablename__ = "kts_trip"

    idx: Optional[int] = Field(default=None, primary_key=True)
    stops: List["TripStop"] = Relationship()


class TripStop(SQLModel, table=True):
    __tablename__ = "kts_trip_stop"

    idx: Optional[int] = Field(default=None, primary_key=True)
    trip_idx: int = Field(foreign_key="kts_trip.idx")
    day: Optional[date] = None
    weight: Optional[int] = None
