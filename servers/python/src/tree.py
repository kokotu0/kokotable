"""모델의 관계 나무. 읽기(TableQuery)와 쓰기(Records)가 같이 본다.

관계의 끝은 정해져 있지 않으므로 마디는 볼 때 만든다. 모든 관계를 한꺼번에 훑지 않는다.
"""

from dataclasses import dataclass
from functools import cached_property, lru_cache
from typing import Any, Callable, List, Optional

from sqlalchemy import Boolean, Column, inspect
from sqlalchemy.orm import ONETOMANY, RelationshipProperty, selectinload
from sqlalchemy.sql import ClauseElement

from koko_table_server.marks import Deleted, marked


def as_conditions(where: Any) -> List[Any]:
    """`where=` 인자 정규화 — 조건 하나든 목록이든 None 이든 리스트로.

    SQLAlchemy 표현식은 반복 가능하지 않고 진릿값도 없어서, `if where:` 나 `list(where)` 에
    그대로 넣으면 TypeError 가 된다.
    """
    if where is None:
        return []
    if isinstance(where, ClauseElement):
        return [where]
    return [condition for condition in where if condition is not None]


@dataclass(frozen=True)
class Node:
    model: type
    link: Optional[RelationshipProperty] = None  # 부모에서 여기로 오는 관계. 맨 위는 None
    above: tuple[type, ...] = ()  # 지나온 모델
    path: str = ""

    @cached_property
    def columns(self) -> dict[str, Column]:
        """{필드 이름: 테이블 열}. DB 의 열 이름이 달라도 필드 이름으로 찾는다."""
        attrs = inspect(self.model).column_attrs
        return {attr.key: attr.columns[0] for attr in attrs if isinstance(attr.columns[0], Column)}

    @cached_property
    def key(self) -> tuple[str, ...]:
        mapper = inspect(self.model)
        return tuple(mapper.get_property_by_column(column).key for column in mapper.primary_key)

    @cached_property
    def parent(self) -> dict[str, str]:
        """{여기 열: 부모 열} — 부모를 가리키는 외래 키"""
        if self.link is None:
            return {}
        up, here = self.link.parent, self.link.mapper
        return {
            here.get_property_by_column(remote).key: up.get_property_by_column(local).key
            for local, remote in self.link.local_remote_pairs
        }

    @cached_property
    def deleted(self) -> Optional[str]:
        """삭제 표시가 달린 필드. 표시를 잘못 달았으면 ValueError 다."""
        names = marked(self.model, Deleted)
        if len(names) > 1:
            raise ValueError(f"{self.model.__name__}: Deleted 표시가 둘 이상입니다 — {', '.join(names)}")
        if not names:
            if "deleted" in self.columns:
                raise ValueError(
                    f"{self.model.__name__}.deleted: Deleted 표시가 없습니다. Field(default=False, deleted=True) 로 답니다"
                )
            return None
        column = self.columns.get(names[0])
        if column is None or not isinstance(column.type, Boolean) or column.nullable:
            raise ValueError(f"{self.model.__name__}.{names[0]}: Deleted 는 비울 수 없는 참거짓 열에만 답니다")
        return names[0]

    @cached_property
    def children(self) -> dict[str, "Node"]:
        """아래로 가는 관계. 지나온 모델로 되돌아가는 관계는 빼고, 자기 자신을 가리키는 관계는 한 층만 간다."""
        return {
            link.key: Node(link.mapper.class_, link, (*self.above, self.model), f"{self.path}.{link.key}".lstrip("."))
            for link in inspect(self.model).relationships
            if link.mapper.class_ not in self.above
        }

    @property
    def many(self) -> bool:
        return self.link is not None and bool(self.link.uselist)

    @cached_property
    def lists(self) -> dict[str, "Node"]:
        """쓸 수 있는 하위 목록 — 1:N 만. N:M · 보기 전용 · 1:1 은 뺀다."""
        return {
            name: child
            for name, child in self.children.items()
            if child.many and child.link.direction is ONETOMANY and not child.link.viewonly
        }

    def live(self, entity: Any) -> list:
        """지우지 않은 행만 남기는 조건. `entity` 는 모델이나 그 별칭이다."""
        return [getattr(entity, self.deleted) == False] if self.deleted else []


@lru_cache(maxsize=None)
def tree(model: type) -> Node:
    return Node(model)


def loads(node: Node, shown: Callable[[type], bool] = lambda model: False) -> list:
    """목록을 몇 층이든 미리 읽는다. `shown(모델)` 이 참이면 그 모델의 지운 줄도 싣는다."""
    return [
        selectinload(
            getattr(node.model, name).and_(*([] if shown(child.model) else child.live(child.model)))
        ).options(*loads(child, shown))
        for name, child in node.children.items()
        if child.many
    ]
