"""Unresolvable column paths are 400 - never silently dropped.

잘못된 필터를 무시하면 전량을 내보내고 정렬을 무시하면 순서 없이 페이지를 나누게 된다.
"""

import pytest
from pydantic import ValidationError
from sqlmodel import select

from kokotable_server import TableQuery
from kokotable_server.errors import HTTPException
from kokotable_server.request import ColumnFilter, Pagination, Sorting, TableRequest

from .models import Order

ORDERS = TableQuery(select(Order))


def _request(**kw) -> TableRequest:
    return TableRequest(
        columnFilterFns=kw.get("fns", {}),
        columnFilters=kw.get("filters", []),
        pagination=Pagination(pageIndex=0, pageSize=5),
        sorting=kw.get("sorting", []),
        globalFilter=kw.get("global_filter", ""),
    )


def _build(request: TableRequest) -> str:
    """거절하지 않은 요청의 WHERE 절."""
    return str(ORDERS.select(request)).partition("WHERE ")[2]


def test_valid_filter_passes() -> None:
    assert "kts_order.name" in _build(_request(fns={"name": "contains"}, filters=[ColumnFilter(id="name", value="SO")]))


def test_unknown_column_filter_is_rejected() -> None:
    with pytest.raises(HTTPException) as exc:
        _build(_request(fns={"nam": "contains"}, filters=[ColumnFilter(id="nam", value="SO")]))
    assert exc.value.status_code == 400
    assert "nam" in str(exc.value.detail)


def test_unknown_relationship_path_is_rejected() -> None:
    with pytest.raises(HTTPException) as exc:
        _build(_request(fns={"foo.bar": "contains"}, filters=[ColumnFilter(id="foo.bar", value="X")]))
    assert exc.value.status_code == 400


def test_unknown_sort_column_is_rejected() -> None:
    """Sorting matters most - without ORDER BY there is no page-order guarantee."""
    with pytest.raises(HTTPException) as exc:
        _build(_request(sorting=[Sorting(id="nam", desc=True)]))
    assert exc.value.status_code == 400
    assert "nam" in str(exc.value.detail)


def test_empty_request_passes() -> None:
    assert "kts_order.name" not in _build(_request())


# --- enum values -----------------------------------------------------------------
#
# List operators go to the database as a plain ``IN`` without a cast, so a label the
# enum does not know produced a 500 from the driver. A wrong request is not a server
# error. ``Order.status`` stores the *value* ("완료"); the member name ("DONE") is the
# other notation and must be accepted as well.


def test_enum_value_label_passes() -> None:
    assert "kts_order.status" in _build(_request(fns={"status": "inArray"}, filters=[ColumnFilter(id="status", value=["완료"])]))


def test_enum_member_name_passes() -> None:
    assert "kts_order.status" in _build(_request(fns={"status": "inArray"}, filters=[ColumnFilter(id="status", value=["DONE"])]))


def test_unknown_enum_value_is_rejected() -> None:
    with pytest.raises(HTTPException) as exc:
        _build(_request(fns={"status": "inArray"}, filters=[ColumnFilter(id="status", value=["없는상태"])]))
    assert exc.value.status_code == 400
    assert "없는상태" in str(exc.value.detail)


def test_one_bad_value_among_valid_ones_is_rejected() -> None:
    with pytest.raises(HTTPException) as exc:
        _build(_request(fns={"status": "inArray"}, filters=[ColumnFilter(id="status", value=["완료", "없는상태"])]))
    assert exc.value.status_code == 400


def test_equals_with_unknown_enum_value_is_rejected() -> None:
    with pytest.raises(HTTPException) as exc:
        _build(_request(fns={"status": "equals"}, filters=[ColumnFilter(id="status", value="완료됨")]))
    assert exc.value.status_code == 400


def test_partial_match_operators_are_not_checked() -> None:
    for filter_fn in ("contains", "fuzzy", "startsWith"):
        assert "kts_order.status" in _build(_request(fns={"status": filter_fn}, filters=[ColumnFilter(id="status", value="완")]))


def test_empty_sentinel_is_not_rejected() -> None:
    assert "kts_order.status" in _build(_request(fns={"status": "inArray"}, filters=[ColumnFilter(id="status", value=["EMPTY", "완료"])]))


def test_non_enum_column_is_unaffected() -> None:
    assert "kts_order.name" in _build(_request(fns={"name": "inArray"}, filters=[ColumnFilter(id="name", value=["SO-20240115-003"])]))


def test_number_column_rejects_uncastable_text() -> None:
    with pytest.raises(HTTPException) as exc:
        _build(_request(fns={"amount": "inArray"}, filters=[ColumnFilter(id="amount", value=["쿠팡"])]))
    assert exc.value.status_code == 400


# --- text logic glyphs (∨ ∧ ¬) ----------------------------------------------------


def test_text_logic_mixed_glyphs_is_rejected() -> None:
    with pytest.raises(HTTPException) as exc:
        _build(_request(fns={"name": "contains"}, filters=[ColumnFilter(id="name", value="배추∨김치∧무")]))
    assert exc.value.status_code == 400
    assert "name" in str(exc.value.detail)
    # 경로는 맞고 값이 틀렸다 — "해석할 수 없는 컬럼 경로" 로 알리지 않는다
    assert str(exc.value.detail).startswith("name: 텍스트 논리식이 올바르지 않습니다 — ")
    assert "컬럼 경로" not in str(exc.value.detail)


def test_text_logic_leading_chain_op_is_rejected() -> None:
    with pytest.raises(HTTPException) as exc:
        _build(_request(fns={"name": "contains"}, filters=[ColumnFilter(id="name", value="∨배추∨김치")]))
    assert exc.value.status_code == 400


def test_text_logic_trailing_chain_op_is_rejected() -> None:
    with pytest.raises(HTTPException) as exc:
        _build(_request(fns={"name": "contains"}, filters=[ColumnFilter(id="name", value="배추∨김치∨")]))
    assert exc.value.status_code == 400


def test_removed_grouping_transform_is_rejected() -> None:
    with pytest.raises(ValidationError, match="groupingTransforms"):
        TableRequest.model_validate({"grouping": ["amount"], "groupingTransforms": {"amount": "quantile:4"}})


@pytest.mark.parametrize("grouping", [["nam"], ["name", "nam"]])
@pytest.mark.parametrize("transforms", [{}, {"nam": "range:2000"}])
def test_unknown_grouping_column_is_rejected(grouping, transforms) -> None:
    """그룹 열을 해석하지 못하면 묶이지 않은 행이나 한 단계 빠진 그룹(200)이 아니라 400 이다."""
    request = _request()
    request.grouping = grouping
    request.groupingTransforms = transforms
    with pytest.raises(HTTPException) as exc:
        ORDERS.select(request)
    assert exc.value.status_code == 400
    assert "nam" in str(exc.value.detail)
