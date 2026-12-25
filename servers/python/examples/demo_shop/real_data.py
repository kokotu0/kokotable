"""공용 실습 스키마로 DB와 같은 이름·타입의 읽기 전용 표를 선언한다."""

import json
from datetime import date
from pathlib import Path
from typing import Optional

from pydantic import create_model
from sqlalchemy.orm import foreign, registry, relationship
from sqlmodel import Field, Relationship, SQLModel, select

from kokotable_server import TableQuery

from .tablequery import LIMITS


class PracticeTable(SQLModel, registry=registry()):
    pass


SCHEMA = Path(__file__).resolve().parents[4] / "scripts/real-data/tables.json"
TYPES = {"text": str, "date": date, "integer": int, "number": float, "boolean": bool}
CHILDREN = {
    "seoul": ("estate", "complexes", "complex"),
    "complexes": ("transactions", "seoul", "complex"),
    "performers": ("tracks", "artist_tracks", "artistId"),
    "hits": ("entries", "spotify", "song"),
    "weekly_hits": ("entries", "gaon", "song"),
}


def define(name: str, columns: dict[str, str]) -> type[PracticeTable]:
    fields = {
        key: (int, Field(primary_key=True)) if key == "idx" else (Optional[TYPES[kind]], None)
        for key, kind in columns.items()
    }
    if name in CHILDREN:
        path, child, key = CHILDREN[name]
        # 집계 표에는 외래 키 제약이 없어 실제 집계 기준을 읽기 전용 연결로 명시한다.
        many = name != "seoul"
        parent, detail = (name, child) if many else (child, name)
        relation = relationship(
            child, primaryjoin=lambda: getattr(models[parent], key) == foreign(getattr(models[detail], key)),
            viewonly=True, lazy="raise", uselist=many,
        )
        fields[path] = (list[child] if many else Optional[child], Relationship(sa_relationship=relation))
    return create_model(name, __base__=PracticeTable, __cls_kwargs__={"table": True}, **fields)


def response(name: str) -> type[SQLModel]:
    # 테이블 자체를 응답 모델로 쓰면 SQLModel이 검증 중 필터 전용 관계까지 읽는다.
    fields = {key: (field.annotation, ...) for key, field in models[name].model_fields.items()}
    return create_model(name + "Row", __base__=SQLModel, **fields)


def request(name: str) -> type[SQLModel]:
    """응답의 열에, 거를 때만 쓰는 연결된 표의 열을 더한다."""
    linked = {CHILDREN[name][0]: (response(CHILDREN[name][1]), ...)} if name in CHILDREN else {}
    return create_model(name + "Fields", __base__=response(name), **linked)


schema = json.loads(SCHEMA.read_text())
models = {name: define(name, columns) for name, columns in schema.items()}
tables = {
    name: TableQuery(
        select(model), request=request(name), response=response(name),
        search=[key for key, kind in schema[name].items() if kind == "text"],
        limits=LIMITS,
    )
    for name, model in models.items() if name != "artist_tracks"
}
