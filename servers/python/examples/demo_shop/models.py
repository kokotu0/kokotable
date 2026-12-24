"""데모 쇼핑몰의 모델 — 테이블(SQLModel)과 응답 모양(*Row).

    Customer 1 ──< Order 1 ──< OrderItem >── 1 Product

테이블 모델은 DB 에 있는 그대로이고, *Row 모델은 화면이 받는 모양이다. TableQuery 는
*Row 를 받아 그 필드(중첩된 customer.*, items[].product.* 포함)만 클라이언트가 필터·정렬·
그룹에 쓸 수 있게 연다 — 응답에 없는 컬럼(주문의 customer_idx 같은 외래 키)은 닫혀 있다.
"""

from datetime import datetime
from typing import List, Literal, Optional

from pydantic import NaiveDatetime, computed_field
from sqlalchemy.orm import registry
from sqlmodel import Field, Relationship, SQLModel

Grade = Literal["VIP", "GOLD", "NORMAL"]
OrderStatus = Literal["대기", "진행", "완료", "취소"]
Channel = Literal["온라인", "매장", "전화"]


# ── 테이블 ──────────────────────────────────────────────


class ShopTable(SQLModel, registry=registry()):
    """이 데모의 테이블만 담는 등록부 — 같은 프로세스의 다른 Order 모델과 이름이 섞이지 않는다."""


class Customer(ShopTable, table=True):
    __tablename__ = "customers"

    idx: Optional[int] = Field(default=None, primary_key=True)
    name: str
    grade: str = Field(index=True)  # VIP · GOLD · NORMAL
    region: str = Field(index=True)
    city: str = Field(index=True)  # 시·군 — region 아래 단계
    created_at: NaiveDatetime


class Product(ShopTable, table=True):
    __tablename__ = "products"

    idx: Optional[int] = Field(default=None, primary_key=True)
    name: str
    category: str = Field(index=True)
    price: int


class Order(ShopTable, table=True):
    __tablename__ = "orders"

    idx: Optional[int] = Field(default=None, primary_key=True)
    order_no: str = Field(unique=True)
    customer_idx: int = Field(foreign_key="customers.idx", index=True)
    status: str = Field(index=True)  # 대기 · 진행 · 완료 · 취소
    channel: str = Field(index=True)  # 온라인 · 매장 · 전화
    ordered_at: NaiveDatetime = Field(index=True)
    amount: int  # 품목 금액의 합
    quantity: int  # 품목 수량의 합
    memo: Optional[str] = None
    paid: bool = Field(index=True)  # 입금했는가

    # N:1 — 표를 거치지 않고 전체 행을 읽는 주소도 고객을 IN 한 번으로 읽는다. TableQuery 만 쓰면 lazy 는 적지 않아도 된다
    customer: Customer = Relationship(sa_relationship_kwargs={"lazy": "selectin"})
    # 1:N — TableQuery 가 응답에 있는 관계를 몇 층이든 스스로 미리 읽는다
    items: List["OrderItem"] = Relationship(back_populates="order")


class OrderItem(ShopTable, table=True):
    __tablename__ = "order_items"

    idx: Optional[int] = Field(default=None, primary_key=True)
    order_idx: int = Field(foreign_key="orders.idx", index=True)
    product_idx: int = Field(foreign_key="products.idx", index=True)
    quantity: int
    unit_price: int

    order: Optional[Order] = Relationship(back_populates="items")
    product: Product = Relationship(sa_relationship_kwargs={"lazy": "selectin"})


# ── 응답 모양 (프론트의 CustomerRow · ProductRow · OrderRow · OrderLineRow 와 같다) ──────


class CustomerRow(SQLModel):
    idx: int
    name: str
    grade: Grade
    region: str
    city: str
    created_at: datetime


class ProductRow(SQLModel):
    idx: int
    name: str
    category: str
    price: int


class CustomerRef(SQLModel):
    """주문 한 줄에 실리는 고객"""

    idx: int
    name: str
    grade: Grade
    region: str
    city: str


class ProductRef(SQLModel):
    """품목 한 줄에 실리는 상품"""

    idx: int
    name: str
    category: str


class OrderItemRow(SQLModel):
    idx: int
    # 평평한 외래 키 — 선형결합 필터가 "이 상품을 몇 개" 의 대상 id 를 여기서 읽는다
    product_idx: int
    product: ProductRef
    quantity: int
    unit_price: int


class OrderRow(SQLModel):
    idx: int
    order_no: str
    status: OrderStatus
    channel: Channel
    ordered_at: datetime
    amount: int
    quantity: int
    memo: Optional[str]
    paid: bool
    customer: CustomerRef
    items: List[OrderItemRow]


class OrderLineRow(SQLModel):
    """품목 한 줄을 행으로 — 계산 열 예제의 표(`/order_items`)."""

    idx: int
    order_idx: int
    product_idx: int
    product: ProductRef
    quantity: int
    unit_price: int

    # 계산 열 — DB 에 없고 응답 때 계산한다. 물리 필드 사이의 단순 산술이라 TableQuery 가 이 getter 에서
    # SQL 식(unit_price * quantity)을 찾아 필터 · 정렬 · 묶기 · 집계도 DB 에서 같은 값으로 한다.
    # 정수끼리의 곱이라 클라이언트의 accessorFn(`row.unit_price * row.quantity`)과 반올림 차이 없이 같다
    @computed_field
    @property
    def line_total(self) -> int:
        return self.unit_price * self.quantity
