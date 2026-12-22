"""GraphQL 로 붙이기 — koko-table 서버 모드를 GraphQL 필드 하나로 낸다 (Strawberry + FastAPI).

    pip install "strawberry-graphql[fastapi]"
    .venv/bin/python -m uvicorn examples.graphql_app:app --port 8766     # servers/python/ 에서

요청(`TableRequest`)은 변수로, 결과(`TableResponse` 봉투)는 `JSON` 스칼라로 주고받는다. 계약은 REST
(`table_query_router`)와 같고 같은 `TableQuery` 를 쓰므로 경로 경계·스코프·요청 상한도 똑같이 걸린다.
프런트는 `demo-site/docs/graphql.md` 의 `queryFn` 을 쓴다.

    query OrdersTable($request: JSON!) { ordersTable(request: $request) }
"""

from __future__ import annotations

from typing import Any, List, Optional
from urllib.parse import unquote

import strawberry
from fastapi import Depends, FastAPI, Header
from fastapi.middleware.cors import CORSMiddleware
from graphql import GraphQLError
from pydantic import ValidationError
from sqlmodel import Session
from strawberry.fastapi import GraphQLRouter
from strawberry.scalars import JSON

from examples.demo_app import engine  # 시드된 SQLite 메모리 DB (주문 300건) — REST 데모와 같은 데이터
from koko_table_server import HTTPException, TableQuery, TableRequest, response_to_json
from tests.models import Order

# REST 데모와 같은 선언 — 응답 모델이 없으니 경계는 Order 의 컬럼이고, 관계 열 "품목" 이 쓰는 두 경로만 더 연다
orders = TableQuery(Order, extra_paths=["items.sku", "items.quantity"])


def run_table(table: TableQuery, info: strawberry.Info, request: Any) -> Any:
    """GraphQL 필드 공통 — 요청 검증 → `TableQuery.run` → JSON 봉투.

    요청 오류(형식·허용되지 않은 경로·상한 초과)는 GraphQL 오류로 바꾼다. GraphQL 은 HTTP 200 에 `errors` 로
    실어 보내므로 상태는 `extensions.status` 에 둔다 — 프런트 `queryFn` 이 그 값을 `error.status` 로 옮기면
    표가 REST 의 400 과 같은 "필터를 해석할 수 없습니다" 화면을 그린다.
    """
    try:
        parsed = TableRequest.model_validate(request)
    except ValidationError as error:
        raise GraphQLError(
            "TableRequest 형식이 맞지 않습니다",
            extensions={
                "code": "BAD_USER_INPUT",
                "status": 422,
                "errors": error.errors(include_url=False, include_context=False),
            },
        ) from error
    try:
        response = table.run(info.context["session"], parsed, where=info.context.get("where"))
    except HTTPException as error:
        raise GraphQLError(
            str(error.detail), extensions={"code": "BAD_USER_INPUT", "status": error.status_code}
        ) from error
    return response_to_json(response)


@strawberry.type
class Query:
    @strawberry.field(description="주문 표 — koko-table TableRequest 를 받아 TableResponse 봉투를 돌려준다")
    def orders_table(self, info: strawberry.Info, request: JSON) -> JSON:  # GraphQL 이름은 ordersTable
        return run_table(orders, info, request)


def get_session():
    with Session(engine) as session:
        yield session


def region_scope(x_region: Optional[str] = Header(default=None)) -> List[Any]:
    """서버 스코프 예 — 헤더의 지역만 보게 한다(헤더는 ASCII 라 `encodeURIComponent("서울")` 로 보낸다).
    실제 앱은 클라이언트가 고르는 헤더가 아니라 **인증된 사용자**에서 테넌트·권한 조건을 만든다.

    목록·총건수·그룹 노드·집계에 모두 걸린다(`TableQuery.run(..., where=...)`).
    """
    return [Order.region == unquote(x_region)] if x_region else []


async def get_context(session: Session = Depends(get_session), where: List[Any] = Depends(region_scope)) -> dict:
    return {"session": session, "where": where}


schema = strawberry.Schema(query=Query)

app = FastAPI(title="koko-table-server GraphQL demo")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])
app.include_router(GraphQLRouter(schema, context_getter=get_context), prefix="/graphql")
