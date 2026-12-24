"""FastAPI 도우미 (`kokotable-server[fastapi]`). 엔진은 FastAPI 없이도 돈다.

주소 하나를 통째로 만들 때::

    def my_tenant(user: User = Depends(current_user)):
        return Order.tenant_idx == user.tenant_idx

    app.include_router(table_query_router(orders, get_session, scope=my_tenant, prefix="/api/orders"))

경로 함수를 직접 쓸 때는 `orders.request` 로 받고 `TableResponse[OrderRow]` 로 돌려준다 (`kokotable_server.table`).
"""

from __future__ import annotations

import json
from typing import Annotated, Any, Callable, Optional, Sequence

from pydantic import TypeAdapter, ValidationError, WrapValidator

try:
    from fastapi import APIRouter, Depends, HTTPException, Query
    from fastapi.routing import APIRoute
except ImportError as exc:  # pragma: no cover - import-time guard
    raise ImportError(
        "kokotable_server.fastapi requires the 'fastapi' extra: pip install 'kokotable-server[fastapi]'"
    ) from exc

from kokotable_server.limits import check_filter_json_size
from kokotable_server.request import TableRequest
from kokotable_server.table import TableQuery
from sqlmodel import Session


def _validate_body(value: Any, handler: Any) -> TableRequest:
    try:
        return handler(value)
    except ValidationError as exc:
        error = exc.errors()[0]
        loc = error["loc"]
        contract = "request: 계약(table-request.schema.json)에 맞지 않는다 — "
        if error["type"] in ("extra_forbidden", "unexpected_keyword_argument"):
            where = "/" + "/".join(map(str, loc[:-1]))
            detail = f"{contract}{where} must NOT have additional properties ('{loc[-1]}')"
            raise HTTPException(status_code=400, detail=detail) from exc
        path = loc[2:] if loc[:1] == ("filterStages",) else loc
        if path[:1] in (("columnFilterFns",), ("globalfilterFns",)):
            raise HTTPException(status_code=400, detail="지원하지 않는 필터 연산자입니다") from exc
        # 모르는 단위만 400 이다 — 목록이나 숫자처럼 모양이 틀린 것은 다른 칸과 같이 422 로 둔다
        if loc[:1] == ("groupingTransforms",) and len(loc) > 1 and isinstance(error["input"], str):
            raise HTTPException(status_code=400, detail="groupingTransforms: 지원하지 않는 묶는 단위입니다") from exc
        if loc[:1] != ("sorting",):
            raise
        expected = {1: "array", 2: "object"}.get(len(loc))
        if not expected:
            expected = {"id": "string", "desc": "boolean", "key": "string or null"}[loc[-1]]
        path = "/".join(map(str, loc))
        raise HTTPException(status_code=400, detail=f"{contract}/{path} must be {expected}") from exc


#: 직접 만든 주소의 본문 타입. 모양이 틀린 요청에 라우터와 같은 상태(400 · 422)와 글로 답한다
QueryBody = Annotated[TableRequest, WrapValidator(_validate_body)]
#: 피벗의 `request`. 화면은 표의 요청을 통째로 보내므로 받기는 다 받고, 피벗이 쪽 · 정렬 · 묶기를 보지 않는다
SourceBody = QueryBody


def _parse(filter_json: Optional[str]) -> TableRequest:
    """GET 의 `filter_json` 도 POST 본문과 같은 답을 받는다. 본문이 아니라서 422 를 여기서 만든다."""
    try:
        body = json.loads(filter_json or "{}")
    except (ValueError, RecursionError) as exc:
        raise HTTPException(status_code=400, detail="filter_json 이 올바른 JSON 이 아니다") from exc
    if not isinstance(body, dict):
        raise HTTPException(status_code=400, detail="요청은 JSON 객체여야 한다")
    try:
        return TypeAdapter(QueryBody).validate_python(body)
    except ValidationError as exc:
        detail = exc.errors(include_url=False, include_context=False, include_input=False)
        raise HTTPException(status_code=422, detail=detail) from exc


class _TableRoute(APIRoute):
    """너무 깊게 중첩된 JSON 본문은 400 — 본문을 읽다 RecursionError 가 나면 500 이었다."""

    def get_route_handler(self) -> Callable[..., Any]:
        handler = super().get_route_handler()

        async def route(request: Any) -> Any:
            try:
                return await handler(request)
            except RecursionError as exc:
                raise HTTPException(status_code=400, detail="request: 값이 너무 깊게 중첩돼 있다") from exc

        return route


def table_query_router(
    orders: TableQuery,
    session_dep: Callable[..., Session],
    *,
    scope: Callable[..., Any],
    path: str = "/query",
    prefix: str = "",
    tags: Optional[Sequence[str]] = None,
    allow_get: bool = True,
) -> APIRouter:
    """`orders` 를 `POST path`(JSON 본문)와 `GET path?filter_json=` 로 여는 라우터.

    Args:
        orders: 여는 표.
        session_dep: 세션을 주는 의존성.
        scope: 이 사람이 볼 수 있는 행의 조건을 돌려주는 의존성. 행 · 건수 · 그룹 · 집계에 모두 걸린다. 빠뜨리면 남의 행이 나가므로
            꼭 적는다. 누구에게나 다 보여 줄 표는 `scope=ALL_ROWS` 다.
        path, prefix, tags: `APIRouter` 의 것과 같다.
        allow_get: False 면 `POST` 만 연다 (`GET` 은 405).
    """
    router = APIRouter(prefix=prefix, tags=list(tags or []), route_class=_TableRoute)
    # 칸의 이름은 요청이 부르는 이름이어야 한다 — 화면은 받은 이름으로 거르고 정렬한다
    answer = {"response_model": orders.response, "response_model_by_alias": False}

    @router.post(path, **answer)
    def query_post(
        request: QueryBody,
        session: Session = Depends(session_dep),
        where: Any = Depends(scope),
    ) -> Any:
        return orders.run(session, request, where=where)

    if not allow_get:
        return router

    @router.get(path, **answer)
    def query_get(
        session: Session = Depends(session_dep),
        where: Any = Depends(scope),
        filter_json: Optional[str] = Query(default=None, description="TableRequest as a JSON string"),
    ) -> Any:
        check_filter_json_size(filter_json, orders.limits)  # 읽기 전에 크기부터 자른다
        return orders.run(session, _parse(filter_json), where=where)

    return router


__all__ = ["QueryBody", "SourceBody", "table_query_router"]
