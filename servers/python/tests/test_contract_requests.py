"""Every request kokotable actually sends validates; every negative fixture is rejected.

Fixtures come from the frontend repository (``tests/contract/requests``): 19
requests dumped from the real hooks plus 4 negative cases with keys nobody knows.
"""

from __future__ import annotations

import pytest
from pydantic import ValidationError

from kokotable_server import TableRequest

from .conftest import NEGATIVE_DIR, REQUEST_DIR, load_request_cases, require_frontend_fixtures

require_frontend_fixtures()

POSITIVE = load_request_cases(REQUEST_DIR)
NEGATIVE = load_request_cases(NEGATIVE_DIR)


def test_fixture_counts() -> None:
    assert len(POSITIVE) == 19
    assert len(NEGATIVE) == 4


@pytest.mark.parametrize("case", sorted(POSITIVE))
def test_request_validates(case: str) -> None:
    request = TableRequest.model_validate(POSITIVE[case])
    assert TableRequest.model_validate_json(request.model_dump_json()) == request


@pytest.mark.parametrize("case", sorted(NEGATIVE))
def test_request_with_an_unknown_key_is_rejected(case: str) -> None:
    """걸리지 않은 조건을 걸렸다고 믿지 않게 — 모르는 칸은 말없이 버리지 않는다."""
    with pytest.raises(ValidationError):
        TableRequest.model_validate(NEGATIVE[case])
