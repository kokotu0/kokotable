"""응답 봉투 — `TableResponse[OrderRow]` 는 `OrderRow` 의 칸과 요청이 이름 붙인 식 열만 내보낸다.

`TableQuery.run()` 은 읽은 행을 그대로 담아 돌려준다. 어떤 칸이 나가는지는 라우트가 적은 응답 모델이 정하고,
라우트가 적지 않았으면 표의 `response=` 가 정한다.
"""

from __future__ import annotations

from typing import Any, Dict, Generic, Iterable, List, Optional, TypeVar

from pydantic import BaseModel, ConfigDict, PrivateAttr, SerializationInfo, model_serializer, model_validator
from pydantic_core import to_jsonable_python

from kokotable_server.marks import Secret, marked

T = TypeVar("T")


class TableResponseMeta(BaseModel):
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


class GroupNode(BaseModel):
    """A single node of a ``groupExpansion`` response."""

    group_key: str
    group_value: Any
    count: int
    aggregates: Dict[str, Dict[str, Any]] = {}


class GroupsResult(BaseModel):
    """그룹 응답. `nodes` 는 `groupExpansion` 한 단계의 그룹이다."""

    headers: None = None  # 늘 null — 응답의 모양을 지키는 자리
    nodes: Optional[List[GroupNode]] = None


class LabelledRow:
    """모델 행에, 앱이 `select` 에 라벨을 붙여 더 고른 열을 얹은 것. 응답 모델이 둘을 한 객체처럼 읽는다."""

    def __init__(self, row: Any, labels: Dict[str, Any]) -> None:
        self.__dict__.update(labels)
        self._row, self._labels, self.__pydantic_extra__ = row, labels, {}

    def __getattr__(self, name: str) -> Any:
        return getattr(self._row, name)


class TableResponse(BaseModel, Generic[T]):
    model_config = ConfigDict(from_attributes=True)

    success: bool
    message: str
    data: List[T]
    meta: Optional[TableResponseMeta] = None
    groups: Optional[GroupsResult] = None

    # 라우트가 응답 모델을 적지 않았을 때 행의 모양 — 표의 `response=`
    _shape: Optional[type] = PrivateAttr(default=None)
    # 행마다 요청의 식 열 값 — 응답 모델에 없는 이름이라 따로 들고 가서 내보낼 때 얹는다
    _formulas: List[Dict[str, Any]] = PrivateAttr(default_factory=list)

    @model_validator(mode="wrap")
    @classmethod
    def _keep_formulas(cls, value: Any, handler: Any) -> Any:
        made = handler(value)
        if isinstance(value, TableResponse):
            made._formulas = value._formulas
        return made

    # 돌려주는 타입을 적지 않는다 — 적으면 OpenAPI 에서 행의 모양이 사라진다
    @model_serializer(mode="wrap")
    def _dump(self, handler: Any, info: SerializationInfo):
        rows: List[Any] = self.data
        if self._shape is not None:
            rows = [self._shape.model_validate(row, from_attributes=True) for row in rows]
        elif any(isinstance(row, LabelledRow) or hasattr(row, "_mapping") for row in rows):
            rows = [_named(row, info.mode) for row in rows]
        out = handler(self if rows is self.data else self.model_copy(update={"data": rows}))
        dumped = out.get("data") or []
        for made, row in zip(dumped, rows):
            if hasattr(type(row), "__table__"):  # 응답 모델 없이 테이블의 행이 그대로 나가는 주소
                for name in marked(type(row), Secret):
                    made.pop(name, None)
        for made, values in zip(dumped, self._formulas):
            made.update(_jsonable(values, info.mode))
        return out


def _jsonable(values: Dict[str, Any], mode: str) -> Dict[str, Any]:
    return to_jsonable_python(values, serialize_unknown=True) if mode == "json" else values


def _named(row: Any, mode: str) -> Any:
    """열만 고른 행(`Row`)과 라벨을 얹은 행 → {이름: 값}."""
    if isinstance(row, LabelledRow):
        secret = set(marked(type(row._row), Secret))
        return row._row.model_dump(mode=mode, exclude=secret) | _jsonable(row._labels, mode)
    return _jsonable(dict(row._mapping), mode)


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


def response_to_json(response: TableResponse) -> Dict[str, Any]:
    """`TableQuery.run()` 결과 → **전송 방식과 무관한 JSON 봉투** (dict).

    REST 라우터(`table_query_router`)는 FastAPI 가 JSON 으로 바꿔 주지만, GraphQL 의 `JSON` 스칼라·
    웹소켓·메시지 큐처럼 dict 를 그대로 넘기는 자리에서 쓴다. 행은 표의 `response=` 모양이고,
    REST 응답과 **같은 모양**(`data` · `meta` · `groups` …, 가상 컬럼 값 포함)이다::

        @strawberry.field
        def orders_table(self, info, request: JSON) -> JSON:
            return response_to_json(orders.run(session, TableRequest.model_validate(request)))
    """
    return response.model_dump(mode="json")


__all__ = [
    "GroupNode",
    "GroupsResult",
    "TableResponse",
    "TableResponseMeta",
    "response_to_json",
    "row_to_dict",
    "rows_to_dicts",
]
