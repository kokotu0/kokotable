"""점 경로 목록으로 `TableQuery(request=)` 모델을 만든다 — 시험이 경계를 한 줄로 적게."""

from typing import Any, Dict

from pydantic import BaseModel, create_model
from sqlalchemy import inspect


def fields(model: Any, *paths: str) -> type[BaseModel]:
    """`fields(Order, "*", "items.sku")` — 주문의 열 전부와 품목의 sku. `*` 는 그 자리 모델의 열 전부다."""
    mapper = inspect(model)
    own: Dict[str, Any] = {}
    linked: Dict[str, list] = {}
    for path in paths:
        head, _, rest = path.partition(".")
        if rest:
            linked.setdefault(head, []).append(rest)
        else:
            own.update(dict.fromkeys(mapper.column_attrs.keys() if head == "*" else [head], (Any, None)))
    for name, rest in linked.items():
        own[name] = (fields(mapper.relationships[name].mapper.class_, *rest), None)
    return create_model(f"{model.__name__}Fields", **own)
