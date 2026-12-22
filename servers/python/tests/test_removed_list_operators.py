"""``arrIncludes`` / ``arrIncludesSome`` / ``arrIncludesAll`` are not server operators.

On the server they were plain ``IN`` - the same as ``inArray`` (and the relation operator
``hasAny`` covers "any of these items"). They are gone from the operator literal, so a request
naming them fails validation instead of silently meaning something else, and the exported
contract schema no longer lists them.
"""

from __future__ import annotations

import json

import pytest
from pydantic import ValidationError

from koko_table_server import TableRequest
from koko_table_server.query.filters.list import ListFilter
from koko_table_server.request import LIST_OPERATORS

from .conftest import CONTRACT_SCHEMA

REMOVED = ["arrIncludes", "arrIncludesSome", "arrIncludesAll"]


@pytest.mark.parametrize("operator", REMOVED)
def test_request_naming_a_removed_operator_is_rejected(operator: str) -> None:
    with pytest.raises(ValidationError):
        TableRequest.model_validate(
            {"columnFilterFns": {"status": operator}, "columnFilters": [{"id": "status", "value": ["완료"]}]}
        )


@pytest.mark.parametrize("operator", REMOVED)
def test_global_filter_fn_rejects_a_removed_operator(operator: str) -> None:
    with pytest.raises(ValidationError):
        TableRequest.model_validate({"globalfilterFns": operator})


@pytest.mark.parametrize("operator", REMOVED)
def test_list_filter_no_longer_supports_it(operator: str) -> None:
    assert operator not in LIST_OPERATORS
    assert not ListFilter().supports_operator(operator)


def test_equivalent_operators_remain() -> None:
    assert "inArray" in LIST_OPERATORS
    TableRequest.model_validate({"columnFilterFns": {"status": "inArray", "items": "hasAny"}})


def test_contract_schema_does_not_list_them() -> None:
    text = CONTRACT_SCHEMA.read_text(encoding="utf-8")
    for operator in REMOVED:
        assert f'"{operator}"' not in text
    json.loads(text)
