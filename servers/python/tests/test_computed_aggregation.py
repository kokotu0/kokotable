"""계산 열의 스칼라·튜플·사전 표현을 SQL로 옮기고 집계하는 과정."""

from pydantic import computed_field
from sqlalchemy import func
from sqlmodel import SQLModel, select

from koko_table_server.query.expression import translate_computed_field
from koko_table_server.query.grouping.aggregate import enrich_computed_fields
from koko_table_server.request import TableRequest

from .models import OrderItem


class Line(SQLModel):
    quantity: int
    order_idx: int

    @computed_field
    @property
    def pair(self) -> tuple[int, int]:
        return (self.quantity or 0) + (self.order_idx or 0), (self.quantity or 0) - (self.order_idx or 0)

    @computed_field
    @property
    def bounds(self) -> dict[str, int]:
        return {"low": self.quantity or 0, "high": self.order_idx or 0}

    @computed_field
    @property
    def double(self) -> int:
        return self.quantity * 2

    @computed_field
    @property
    def ratio(self) -> float:
        return (self.quantity or 0) / (self.order_idx or 1)

    @computed_field
    @property
    def missing(self) -> int:
        return self.unknown or 0  # type: ignore[attr-defined]


def test_translated_fields():
    def translate(field):
        return translate_computed_field(field.fget, OrderItem)

    pair = translate(Line.pair)
    assert len(pair) == 2
    assert "+" in str(pair[0]) and "-" in str(pair[1])
    assert all("coalesce" in str(expr) for expr in pair)
    bounds = translate(Line.bounds)
    assert list(bounds) == ["low", "high"]
    assert all("coalesce" in str(expr) for expr in bounds.values())
    assert "*" in str(translate(Line.double))
    assert "/" in str(translate(Line.ratio))
    assert translate(Line.missing) is None


def test_aggregate_components(session):
    req = TableRequest(aggregation={
        "quantity": ["sum"], "pair": ["sum", "min"], "bounds": ["sum"], "double": ["sum"],
    })
    extra, mapping = enrich_computed_fields(Line, OrderItem, req)
    assert req.aggregation == {
        "quantity": ["sum"], "pair__0": ["sum", "min"], "pair__1": ["sum", "min"],
        "bounds__low": ["sum"], "bounds__high": ["sum"], "double": ["sum"],
    }
    assert mapping == {
        "pair": {"result_type": "list", "components": ["pair__0", "pair__1"], "fns": ["sum", "min"]},
        "bounds": {
            "result_type": "dict", "keys": ["low", "high"],
            "components": ["bounds__low", "bounds__high"], "fns": ["sum"],
        },
    }
    sub = select(*(expr.label(key) for key, expr in extra.items())).subquery()
    assert set(sub.c.keys()) == set(req.aggregation) - {"quantity"}
    assert session.exec(select(func.sum(sub.c.double))).one() == 2 * session.exec(select(func.sum(OrderItem.quantity))).one()


def test_plain_columns():
    for req in (TableRequest(), TableRequest(aggregation={"quantity": ["sum"]})):
        before = req.model_copy(deep=True)
        assert enrich_computed_fields(Line, OrderItem, req) == ({}, {})
        assert req == before
