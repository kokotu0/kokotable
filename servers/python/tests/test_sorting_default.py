"""Default sort when the request has none: the primary key, descending.

Pages need an order. A model keyed by something other than ``idx`` is ordered by that key.
"""

from __future__ import annotations

from sqlmodel import Session, select

from kokotable_server import TableQuery, TableRequest

from .models import Order, Setting


def _order_by(model) -> str:
    sql = str(TableQuery(select(model)).select().compile(compile_kwargs={"literal_binds": True}))
    return sql.partition("ORDER BY")[2]


def test_model_without_idx_is_ordered_by_its_key(session: Session) -> None:
    response = TableQuery(select(Setting)).run(session, TableRequest())
    assert response.success
    assert response.meta.total_count == 3
    assert [row.key for row in response.data] == ["gamma", "beta", "alpha"]
    assert "key DESC" in _order_by(Setting)


def test_model_with_idx_still_defaults_to_newest_first(session: Session) -> None:
    assert "idx DESC" in _order_by(Order)
    response = TableQuery(select(Order)).run(session, TableRequest())
    assert [row.idx for row in response.data] == [5, 4, 3, 2, 1]


def test_explicit_sort_on_a_model_without_idx(session: Session) -> None:
    request = TableRequest.model_validate({"sorting": [{"id": "key", "desc": True}]})
    response = TableQuery(select(Setting)).run(session, request)
    assert [row.key for row in response.data] == ["gamma", "beta", "alpha"]
