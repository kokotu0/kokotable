"""Group nodes: the NULL group comes last in both directions.

Left to the database, SQLite put NULL first on ascending and PostgreSQL last, so the first
page of groups differed by backend. Row sorting already puts NULL last
(``SortingMixin._apply_sorting``); group ordering follows the same rule.

Seed regions (live orders): 서울 ×3, 부산 ×1, NULL ×1.
"""

from __future__ import annotations

import pytest
from sqlalchemy.dialects import postgresql
from sqlmodel import Session

from koko_table_server import QueryBuilder, TableQuery, TableRequest

from .models import Order

ORDERS = TableQuery(Order)


def group_values(session: Session, desc: bool) -> list:
    request = TableRequest.model_validate({"grouping": ["region"], "sorting": [{"id": "region", "desc": desc}]})
    return [node.group_value for node in ORDERS.run(session, request).groups.nodes]


def test_ascending_puts_null_last(session: Session) -> None:
    assert group_values(session, desc=False) == ["부산", "서울", None]


def test_descending_puts_null_last(session: Session) -> None:
    assert group_values(session, desc=True) == ["서울", "부산", None]


def test_no_sort_puts_null_last(session: Session) -> None:
    request = TableRequest.model_validate({"grouping": ["region"]})
    assert [node.group_value for node in ORDERS.run(session, request).groups.nodes][-1] is None


@pytest.mark.parametrize("desc", [False, True])
def test_postgres_sql_says_nulls_last(desc: bool) -> None:
    request = TableRequest.model_validate({"grouping": ["region"], "sorting": [{"id": "region", "desc": desc}]})
    builder = QueryBuilder(Order, request=request).apply_table_request()
    sql = str(builder.group_expansion_query.compile(dialect=postgresql.dialect()))
    assert "NULLS LAST" in sql.partition("ORDER BY")[2]
