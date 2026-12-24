from fastapi import FastAPI

from kokotable_server import ALL_ROWS
from kokotable_server.fastapi import table_query_router

from ..demo_shop.tablequery import orders


# 앱을 만들 때 한 번 부른다. POST 와 GET /orders/query 가 열린다
def connect(app: FastAPI, get_session) -> None:
    app.include_router(table_query_router(orders, get_session, scope=ALL_ROWS, prefix="/orders"))
