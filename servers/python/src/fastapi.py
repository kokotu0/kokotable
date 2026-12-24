"""Minimal FastAPI glue (optional extra ``koko-table-server[fastapi]``).

The engine itself does not need FastAPI. This module offers one helper for the
common case - "expose model X as a koko-table endpoint" - and otherwise stays
out of the way: an application that already has its own router only needs::

    @router.post("/query")
    def query(request: TableRequest, session: Session = Depends(get_session)):
        return _table.run(session, request)

``table_query_router`` builds exactly that router. The request arrives either
as a JSON body (``POST``) or as the ``filter_json`` query string (``GET``).

Server-side scoping (tenant, permissions) is a dependency that returns WHERE
conditions; it is applied to every query the request runs (rows, count, group
nodes, aggregates)::

    def tenant_scope(user: User = Depends(current_user)):
        return [Order.tenant_idx == user.tenant_idx]

    app.include_router(table_query_router(Order, get_session, response_model=OrderOut, scope=tenant_scope))
"""

from __future__ import annotations

from typing import Annotated, Any, Callable, Optional, Sequence, Type

from pydantic import ValidationError, WrapValidator

try:
    from fastapi import APIRouter, Depends, HTTPException, Query
    from fastapi.routing import APIRoute
except ImportError as exc:  # pragma: no cover - import-time guard
    raise ImportError(
        "koko_table_server.fastapi requires the 'fastapi' extra: pip install 'koko-table-server[fastapi]'"
    ) from exc

from koko_table_server.limits import check_filter_json_size
from koko_table_server.request import SourceRequest, TableRequest
from koko_table_server.serialize import StandardResponse, rows_to_dicts
from koko_table_server.table import TableQuery, interpret
from sqlmodel import Session


def _validate_body(value, handler) -> SourceRequest:
    try:
        return handler(value)
    except ValidationError as exc:
        error = exc.errors()[0]
        loc = error["loc"]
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
        detail = f"request: 계약(table-request.schema.json)에 맞지 않는다 — /{path} must be {expected}"
        raise HTTPException(status_code=400, detail=detail) from exc


QueryBody = Annotated[TableRequest, WrapValidator(_validate_body)]
SourceBody = Annotated[SourceRequest, WrapValidator(_validate_body)]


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


def _no_scope() -> None:
    """스코프 의존성이 없을 때 — 조건 없음."""
    return None


def table_query_router(
    model: Type[Any],
    session_dep: Callable[..., Session],
    *,
    response_model: Optional[Type[Any]] = None,
    path: str = "/query",
    prefix: str = "",
    tags: Optional[Sequence[str]] = None,
    table: Optional[TableQuery] = None,
    scope: Optional[Callable[..., Any]] = None,
    allow_get: bool = True,
    **table_kwargs: Any,
) -> APIRouter:
    """Build an ``APIRouter`` exposing ``TableQuery(model).run`` at ``path``.

    Args:
        model: SQLModel table class to read.
        session_dep: dependency returning a ``sqlmodel.Session`` (``Depends`` is applied here).
        response_model: DTO for each row. ``None`` returns ORM rows as-is. It is also the
            default boundary of what a client may filter/sort/group on (see ``allowed_paths``).
        path: route path inside the router (default ``/query``).
        prefix, tags: passed to ``APIRouter``.
        table: an already-configured :class:`TableQuery` (overrides ``model``/``response_model``/``table_kwargs``).
        scope: a FastAPI dependency (``Depends`` is applied here) returning the WHERE condition(s)
            for the current request - e.g. the current user's tenant. ``None`` or an empty list
            means no extra condition. Applied to rows, count, group nodes and aggregates alike.
        allow_get: also serve ``GET ?filter_json=``. ``False`` leaves only ``POST`` (``GET`` is 405).
        **table_kwargs: forwarded to :class:`TableQuery` (``deleted_column``, ``global_filter_columns``,
            ``allowed_paths``, ``extra_paths``, ``limits``, ...).
    """
    query = table or TableQuery(model, response_model, **table_kwargs)
    router = APIRouter(prefix=prefix, tags=list(tags or []), route_class=_TableRoute)
    scope_dep = scope or _no_scope

    def _serialized(response: StandardResponse) -> StandardResponse:
        # 가상 컬럼은 pydantic extra 에 실려 있어 모델 직렬화에서 빠진다 — dict 로 내려보낸다
        response.data = rows_to_dicts(response.data or [])
        return response

    @router.post(path, response_model=StandardResponse[list])
    def query_post(
        request: QueryBody,
        session: Session = Depends(session_dep),
        where: Any = Depends(scope_dep),
    ) -> StandardResponse:
        return _serialized(query.run(session, request, where=where))

    if not allow_get:
        return router

    @router.get(path, response_model=StandardResponse[list])
    def query_get(
        session: Session = Depends(session_dep),
        where: Any = Depends(scope_dep),
        filter_json: Optional[str] = Query(default=None, description="TableRequest as a JSON string"),
    ) -> StandardResponse:
        # 크기를 먼저 자른다 — 파싱·검증 전에. 형식 오류는 400(JSON)/422(스키마)이지 500 이 아니다.
        check_filter_json_size(filter_json, query.limits)
        return _serialized(query.run(session, interpret(filter_json), where=where))

    return router


__all__ = ["QueryBody", "SourceBody", "table_query_router"]
