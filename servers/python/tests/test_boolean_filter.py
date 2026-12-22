"""Boolean filter on a three-state column (true / false / NULL).

The select input offers "(비어 있음)" as the ``EMPTY`` sentinel (``EMPTY_FILTER_VALUE``). It
means "no value" - ``IS NULL`` - not the string ``'EMPTY'``, which matched nothing. Choice
values arrive as strings (``"true"``/``"false"``) as well as JSON booleans.
"""

from __future__ import annotations

from typing import Any, List

import pytest
from sqlmodel import Session

from koko_table_server import HTTPException, TableQuery, TableRequest

from .models import Setting

SETTINGS = TableQuery(Setting)


def keys(session: Session, value: Any) -> List[str]:
    request = TableRequest.model_validate(
        {
            "columnFilterFns": {"enabled": "equals"},
            "columnFilters": [{"id": "enabled", "value": value}],
            "sorting": [{"id": "key", "desc": False}],
        }
    )
    return [row.key for row in SETTINGS.run(session, request).data]


def test_empty_sentinel_means_null(session: Session) -> None:
    assert keys(session, "EMPTY") == ["gamma"]


@pytest.mark.parametrize("value", [True, "true"])
def test_true(session: Session, value: Any) -> None:
    assert keys(session, value) == ["alpha"]


@pytest.mark.parametrize("value", [False, "false"])
def test_false(session: Session, value: Any) -> None:
    assert keys(session, value) == ["beta"]


def test_empty_sentinel_with_a_value_is_or(session: Session) -> None:
    assert keys(session, ["EMPTY", "true"]) == ["alpha", "gamma"]


def test_unknown_value_is_400(session: Session) -> None:
    with pytest.raises(HTTPException) as exc:
        keys(session, "maybe")
    assert exc.value.status_code == 400
