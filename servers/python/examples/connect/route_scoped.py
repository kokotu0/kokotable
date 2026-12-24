from fastapi import Depends, FastAPI, Header
from sqlmodel import Session

from ..demo_shop.models import Order
from ..demo_shop.tablequery import orders


# 이 사람이 볼 수 있는 행의 조건. 행 · 건수 · 그룹 · 집계에 모두 걸린다.
# 머리글은 누구나 적어 보낼 수 있다. 앱에서는 로그인한 사용자에게서 고객 번호를 얻는다
def my_orders(x_customer: int = Header()):
    return Order.customer_idx == x_customer


# 앱을 만들 때 한 번 부른다
def connect(app: FastAPI, get_session) -> None:
    @app.post("/orders/query", response_model=orders.response)
    def query_orders(
        request: orders.request,
        session: Session = Depends(get_session),
        where=Depends(my_orders),
    ):
        return orders.run(session, request, where=where)
