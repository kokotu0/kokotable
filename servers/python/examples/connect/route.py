from fastapi import Depends, FastAPI
from sqlmodel import Session

from ..demo_shop.tablequery import orders


# 앱을 만들 때 한 번 부른다
def connect(app: FastAPI, get_session) -> None:
    @app.post("/orders/query", response_model=orders.response)
    def query_orders(request: orders.request, session: Session = Depends(get_session)):
        return orders.run(session, request)
