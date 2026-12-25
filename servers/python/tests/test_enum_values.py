"""An enum value the column does not know is 400; the member name is accepted like the value."""

import pytest
from sqlmodel import select

from kokotable_server import TableQuery
from kokotable_server.errors import HTTPException
from kokotable_server.request import TableRequest

from .models import Order

ORDERS = TableQuery(select(Order))


def _where(*statuses: str) -> str:
    request = TableRequest.model_validate(
        {"columnFilterFns": {"status": "inArray"}, "columnFilters": [{"id": "status", "value": list(statuses)}]}
    )
    return str(ORDERS.select(request)).partition("WHERE ")[2]


def test_enum_member_name_passes() -> None:
    # ``Order.status`` stores the value ("완료"); "DONE" is the member name
    assert "kts_order.status" in _where("DONE")


@pytest.mark.parametrize("statuses", [["없는상태"], ["완료", "없는상태"]])
def test_unknown_enum_value_is_rejected(statuses) -> None:
    """``IN`` has no cast, so an unknown label would be a 500 from the driver."""
    with pytest.raises(HTTPException) as exc:
        _where(*statuses)
    assert exc.value.status_code == 400
    assert "없는상태" in str(exc.value.detail)
