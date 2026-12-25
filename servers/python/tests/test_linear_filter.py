"""Linear (combination) filter: the default target key is ``idx``, the same as the client.

요청과 서버 설정 모두 target_fk를 지정하지 않으면 클라이언트의 matchLinear처럼 idx를 읽는다.

Seed items (idx, order_idx, sku): (1, 1, A) (2, 1, B) (3, 2, A) (4, 4, C) (5, 5, A, deleted).
"""

from __future__ import annotations

import pytest
from sqlmodel import Session, select

from kokotable_server import HTTPException, TableQuery, TableRequest
from kokotable_server.query.filters.linear import DEFAULT_TARGET_FK, LinearFilter

from .fields import fields
from .models import Order

ORDERS = TableQuery(select(Order), request=fields(Order, "*", "items.idx", "items.sku", "items.quantity"))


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


@pytest.mark.parametrize("field", ["target_idx", "quantity"])
@pytest.mark.parametrize("number", [2**63, -(2**63) - 1])
def test_a_number_beyond_64_bits_is_400(session: Session, field: str, number: int) -> None:
    """드라이버가 묶지 못하는 정수는 500 이 아니라 400 이다."""
    linear = {"relation": "items", "terms": [{"target_idx": 3, "quantity": 1, field: number}]}
    request = TableRequest.model_validate(
        {"columnFilterFns": {"items": "linearContains"}, "columnFilters": [{"id": "items", "value": linear}]}
    )
    with pytest.raises(HTTPException) as error:
        ORDERS.run(session, request)
    assert error.value.status_code == 400


@pytest.mark.parametrize("operator", ["linearExists", "linearContains", "linearExact"])
@pytest.mark.parametrize("relation", [{}, {"relation": None}, {"relation": ""}, {"relation": 3}])
@pytest.mark.parametrize("terms", [[{"target_idx": 3}], []])
def test_a_value_without_a_relation_is_400(session: Session, operator: str, relation: dict, terms: list) -> None:
    """어느 관계인지 모르는 조건은 걸 수 없다 — 모든 행이 나왔다."""
    request = TableRequest.model_validate(
        {"columnFilterFns": {"items": operator}, "columnFilters": [{"id": "items", "value": {**relation, "terms": terms}}]}
    )
    with pytest.raises(HTTPException) as error:
        ORDERS.run(session, request)
    assert error.value.status_code == 400
    assert "선형결합 필터에는 relation 과 terms 가 필요하다" in error.value.detail


def test_no_terms_is_no_condition(session: Session) -> None:
    request = TableRequest.model_validate(
        {"columnFilterFns": {"items": "linearContains"}, "columnFilters": [{"id": "items", "value": value(terms=[])}]}
    )
    assert len(ORDERS.run(session, request).data) == 5
