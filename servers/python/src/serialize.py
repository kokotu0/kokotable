"""응답 행 직렬화 — 가상 컬럼(pydantic extra)까지 포함한 평범한 dict 로.

`ColumnInspector.fill_virtual_columns` 는 응답 모델에 없는 alias 를 `__pydantic_extra__` 에
넣는다. 그대로 FastAPI 에 넘기면 pydantic 이 선언 필드만 내보내 가상 컬럼 값이 응답에서
사라진다(실서버 왕복에서 확인). 라우터는 이 함수로 행을 dict 로 바꿔 돌려준다.
"""

from __future__ import annotations

from typing import Any, Dict, Generic, Iterable, List, Optional, TypeVar

from pydantic import BaseModel, model_serializer
from pydantic_core import to_jsonable_python

T = TypeVar("T")


class StandardResponseMeta(BaseModel):
    total_count: Optional[int] = 0
    failed_count: Optional[int] = 0
    success_count: Optional[int] = 0
    # 전역 검색이 실제로 본 열 — 요청에 `globalFilterFields` 가 있고 검색어가 있을 때만 싣는다
    globalFilterFields: Optional[List[str]] = None

    @model_serializer(mode="wrap")
    def _drop_absent_fields(self, handler):
        data = handler(self)
        if self.globalFilterFields is None:
            data.pop("globalFilterFields", None)
        return data

    @classmethod
    def from_dict(cls, data: dict) -> "StandardResponseMeta":
        return cls(**data)


class GroupHeaderValue(BaseModel):
    """A single key/value pair of a group header."""

    key: str
    value: Any
    label: Optional[str] = None


class GroupHeader(BaseModel):
    """One group header row (with aggregates) - legacy multi-level flat header mode."""

    group_values: List[GroupHeaderValue]
    count: int
    aggregates: Dict[str, Dict[str, Any]] = {}


class GroupNode(BaseModel):
    """A single node of a ``groupExpansion`` response."""

    group_key: str
    group_value: Any
    count: int
    aggregates: Dict[str, Dict[str, Any]] = {}


class GroupsResult(BaseModel):
    """Container for group responses.

    Exactly one of the two is populated depending on the mode:
    - ``headers``: legacy flat multi-level headers
    - ``nodes``: one level of ``groupExpansion`` nodes
    """

    headers: Optional[List[GroupHeader]] = None
    nodes: Optional[List[GroupNode]] = None


class StandardResponse(BaseModel, Generic[T]):
    success: bool
    message: str
    data: T
    meta: Optional[StandardResponseMeta] = None
    groups: Optional[GroupsResult] = None


#: 클라이언트와 같은 이름으로 응답을 참조할 수 있게 한다.
TableResponse = StandardResponse
TableResponseMeta = StandardResponseMeta


def row_to_dict(row: Any) -> Any:
    """SQLModel/pydantic 행 → dict(선언 필드 + extra). dict·스칼라는 그대로."""
    if isinstance(row, dict) or row is None:
        return row
    dump = getattr(row, "model_dump", None)
    if dump is None:
        return row
    data: Dict[str, Any] = dump(mode="json")
    extra = getattr(row, "__pydantic_extra__", None)
    if extra:
        for key, value in extra.items():
            data[key] = value
    return data


def rows_to_dicts(rows: Iterable[Any]) -> List[Any]:
    return [row_to_dict(row) for row in rows]


def _row_to_jsonable(row: Any) -> Any:
    """행 하나 → JSON 으로 바로 보낼 수 있는 값. selectable 행(`Row`)은 컬럼 이름 dict 로."""
    if hasattr(row, "model_dump") or isinstance(row, dict) or row is None:
        value = row_to_dict(row)
    elif hasattr(row, "_mapping"):
        value = dict(row._mapping)
    else:
        value = row
    # extra(가상 컬럼)·selectable 값에는 date·Decimal·Enum 이 그대로 남아 있을 수 있다
    return to_jsonable_python(value, serialize_unknown=True)


def response_to_json(response: "StandardResponse") -> Dict[str, Any]:
    """`TableQuery.run()` 결과 → **전송 방식과 무관한 JSON 봉투** (dict).

    REST 라우터(`table_query_router`)는 FastAPI 가 JSON 으로 바꿔 주지만, GraphQL 의 `JSON` 스칼라·
    웹소켓·메시지 큐처럼 dict 를 그대로 넘기는 자리에서는 날짜·Decimal·Enum·selectable 행이 그대로 남는다.
    이 함수가 REST 응답과 **같은 모양**(`data` · `meta` · `groups` …, 가상 컬럼 값 포함)을 만든다::

        @strawberry.field
        def orders_table(self, info, request: JSON) -> JSON:
            return response_to_json(orders.run(session, TableRequest.model_validate(request)))
    """
    payload: Dict[str, Any] = response.model_dump(mode="json", exclude={"data"})
    payload["data"] = [_row_to_jsonable(row) for row in (response.data or [])]
    return payload


__all__ = [
    "GroupHeader",
    "GroupHeaderValue",
    "GroupNode",
    "GroupsResult",
    "StandardResponse",
    "StandardResponseMeta",
    "TableResponse",
    "TableResponseMeta",
    "response_to_json",
    "row_to_dict",
    "rows_to_dicts",
]
