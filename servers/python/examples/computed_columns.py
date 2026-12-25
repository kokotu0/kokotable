"""계산 열 레시피 — 응답 모델의 산술식과 관계를 포함한 SQL 투영.

demo_shop 의 모델을 재사용한다. DB 생성·시드·HTTP 서버는 이 모듈을 읽는 쪽이 맡는다.
"""

from pydantic import computed_field
from sqlalchemy import func
from sqlmodel import SQLModel, select

from kokotable_server import TableQuery

from .demo_shop.models import Customer, Order, OrderItem


class ArithmeticLineRow(SQLModel):
    idx: int
    unit_price: int
    quantity: int

    @computed_field
    @property
    def lineTotal(self) -> int:
        return self.unit_price * self.quantity


# 단순 산술 getter 는 응답 값을 만들고 필터·정렬용 SQL 로도 자동 발견된다.
arithmetic_lines = TableQuery(select(OrderItem), request=ArithmeticLineRow, response=ArithmeticLineRow)


class ProjectedLineRow(SQLModel):
    idx: int
    unit_price: int
    quantity: int
    lineTotal: int
    customerLabel: str


# 관계를 건너는 문자열 계산은 Python getter 자동 변환에 맡기지 않고 SQL 로 정한다.
line_source = (
    select(
        OrderItem.idx,
        OrderItem.unit_price,
        OrderItem.quantity,
        (OrderItem.unit_price * OrderItem.quantity).label("lineTotal"),
        (func.coalesce(Customer.name, "") + " (" + func.coalesce(Customer.grade, "") + ")").label("customerLabel"),
    )
    .join(Order, Order.idx == OrderItem.order_idx)
    .outerjoin(Customer, Customer.idx == Order.customer_idx)
)

projected_lines = TableQuery(line_source, response=ProjectedLineRow)
