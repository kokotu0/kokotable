"""모델의 열에 다는 표시. 읽기(TableQuery)와 쓰기(Records)가 같은 표시를 본다.

    order_no: str = Field(search=True)
    deleted: Annotated[bool, Deleted] = False
"""

from enum import Enum
from typing import Any

from pydantic_core import PydanticUndefined
from sqlmodel import Field as _Field


class Mark(Enum):
    """pydantic 이 필드를 복사해도 같은 객체로 남도록 Enum 으로 둔다."""

    Deleted = "Deleted"  # 참이면 없는 행으로 친다
    Search = "Search"  # 전체 검색이 보는 열
    Secret = "Secret"  # 요청이 이름을 댈 수 없는 열
    Version = "Version"  # Records 가 저장할 때마다 1 올리는 정수 열. 먼저 고친 사람이 있으면 409 로 멈춘다


Deleted, Search, Secret, Version = Mark


def Field(
    default: Any = PydanticUndefined,
    *,
    deleted: bool = False,
    search: bool = False,
    secret: bool = False,
    version: bool = False,
    **kwargs: Any,
) -> Any:
    """SQLModel 의 `Field` 에 표시 넷을 더한 것. 나머지 인자는 그대로 넘긴다."""
    info = _Field(default, **kwargs)
    marks = ((Deleted, deleted), (Search, search), (Secret, secret), (Version, version))
    info.metadata += [mark for mark, on in marks if on]
    return info


def marked(model: Any, mark: Mark) -> tuple[str, ...]:
    """그 표시가 달린 필드의 이름. 물려받은 필드도 센다."""
    return tuple(name for name, info in model.model_fields.items() if mark in info.metadata)
