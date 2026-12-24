from fastapi import FastAPI, Header

from kokotable_server.fastapi import table_query_router

from ..demo_shop.models import Order
from ..demo_shop.tablequery import orders


# 이 사람이 볼 수 있는 행의 조건. 행 · 건수 · 그룹 · 집계에 모두 걸린다.
# 머리글은 누구나 적어 보낼 수 있다. 앱에서는 로그인한 사용자에게서 고객 번호를 얻는다
def my_orders(x_customer: int = Header()):
    return Order.customer_idx == x_customer


# 앱을 만들 때 한 번 부른다. POST 와 GET /orders/query 가 열린다
def connect(app: FastAPI, get_session) -> None:
    app.include_router(table_query_router(orders, get_session, scope=my_orders, prefix="/orders"))
