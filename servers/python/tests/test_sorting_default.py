"""Default sort when the request has none: ``idx`` descending - only if the source has ``idx``.

A model keyed by something else used to raise ``AttributeError`` on ``Model.idx`` (500).
It now gets no default ``ORDER BY``, the same rule selectable sources already followed.
"""

from __future__ import annotations

from sqlmodel import Session

from koko_table_server import QueryBuilder, TableQuery, TableRequest

from .models import Order, Setting


def _order_by(model) -> str:
    builder = QueryBuilder(model, request=TableRequest()).apply_table_request()
    sql = str(builder.build().compile(compile_kwargs={"literal_binds": True}))
    return sql.partition("ORDER BY")[2]


def test_model_without_idx_answers_without_a_default_sort(session: Session) -> None:
    response = TableQuery(Setting).run(session, TableRequest())
    assert response.success
    assert response.meta.total_count == 3
    assert sorted(row.key for row in response.data) == ["alpha", "beta", "gamma"]


def test_model_without_idx_gets_no_order_by() -> None:
    assert _order_by(Setting) == ""


def test_model_with_idx_still_defaults_to_newest_first(session: Session) -> None:
    assert "idx DESC" in _order_by(Order)
    response = TableQuery(Order).run(session, TableRequest())
    assert [row.idx for row in response.data] == [5, 4, 3, 2, 1]


def test_explicit_sort_on_a_model_without_idx(session: Session) -> None:
    request = TableRequest.model_validate({"sorting": [{"id": "key", "desc": True}]})
    response = TableQuery(Setting).run(session, request)
    assert [row.key for row in response.data] == ["gamma", "beta", "alpha"]
