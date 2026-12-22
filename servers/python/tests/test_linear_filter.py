"""Linear (combination) filter: the default target key is ``idx``, the same as the client.

요청과 서버 설정 모두 target_fk를 지정하지 않으면 클라이언트의 matchLinear처럼 idx를 읽는다.

Seed items (idx, order_idx, sku): (1, 1, A) (2, 1, B) (3, 2, A) (4, 4, C) (5, 5, A, deleted).
"""

from __future__ import annotations

import pytest
from sqlmodel import Session

from koko_table_server import TableQuery, TableRequest
from koko_table_server.query.filters.linear import DEFAULT_TARGET_FK, LinearFilter

from .models import Order

ORDERS = TableQuery(Order, extra_paths=["items.idx", "items.sku", "items.quantity"])


def value(**extra):
    return {
        "relation": "items",
        "mode": "exists",
        "terms": [{"target_idx": 3, "quantity": 5, "quantity_op": "gte"}],
        **extra,
    }


def test_default_target_key_is_idx() -> None:
    assert DEFAULT_TARGET_FK == "idx"
    assert LinearFilter(Order).referenced_paths(value())[0] == "items.idx"


def test_explicit_target_key_still_wins() -> None:
    assert LinearFilter(Order).referenced_paths(value(target_fk="sku"))[0] == "items.sku"


def test_config_target_key_still_wins() -> None:
    linear = LinearFilter(Order, {"items": {"target_fk": "order_idx"}})
    assert linear.referenced_paths(value())[0] == "items.order_idx"


@pytest.mark.parametrize("operator", ["linearExists", "linearContains"])
def test_default_key_matches_item_idx(session: Session, operator: str) -> None:
    request = TableRequest.model_validate(
        {"columnFilterFns": {"items": operator}, "columnFilters": [{"id": "items", "value": value()}]}
    )
    assert [row.idx for row in ORDERS.run(session, request).data] == [2]
