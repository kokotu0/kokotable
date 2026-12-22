"""Every request koko-table actually sends validates; every negative fixture is rejected.

Fixtures come from the frontend repository (``tests/contract/requests``): 19
requests dumped from the real hooks plus 4 negative cases that must fail on
the ``extra="forbid"`` contract model.
"""

from __future__ import annotations

import pytest
from pydantic import ValidationError

from koko_table_server import TableRequest
from koko_table_server.contract import StrictTableRequest, validate_strict
from koko_table_server.query import RequestInterpreter

from .conftest import NEGATIVE_DIR, REQUEST_DIR, load_request_cases, require_frontend_fixtures

require_frontend_fixtures()

POSITIVE = load_request_cases(REQUEST_DIR)
NEGATIVE = load_request_cases(NEGATIVE_DIR)


def test_fixture_counts() -> None:
    assert len(POSITIVE) == 19
    assert len(NEGATIVE) == 4


@pytest.mark.parametrize("case", sorted(POSITIVE))
def test_request_validates_with_runtime_model(case: str) -> None:
    request = TableRequest.model_validate(POSITIVE[case])
    assert isinstance(request, TableRequest)
    # round trip through the JSON interpreter the routers use
    import json

    again = RequestInterpreter().interpret(json.dumps(POSITIVE[case], ensure_ascii=False))
    assert again.filterStages == request.filterStages
    assert again.grouping == request.grouping
    assert again.pagination.pageSize == request.pagination.pageSize


@pytest.mark.parametrize("case", sorted(POSITIVE))
def test_request_validates_with_strict_contract_model(case: str) -> None:
    strict = validate_strict(POSITIVE[case])
    assert isinstance(strict, StrictTableRequest)


@pytest.mark.parametrize("case", sorted(NEGATIVE))
def test_negative_request_is_rejected_by_strict_model(case: str) -> None:
    with pytest.raises(ValidationError):
        validate_strict(NEGATIVE[case])


def test_runtime_model_ignores_unknown_keys() -> None:
    """The runtime model stays lenient - that is exactly why the strict view exists."""
    request = TableRequest.model_validate(NEGATIVE["legacy-groupHeaderOnly"])
    assert request.grouping == ["status"]
    assert not hasattr(request, "groupHeaderOnly")
