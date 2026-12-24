"""Unresolvable column paths are 400 - never silently dropped.

잘못된 필터를 무시하면 전량을 내보내고 정렬을 무시하면 순서 없이 페이지를 나누게 된다.
"""

import pytest
from pydantic import ValidationError

from koko_table_server import ALLOW_ALL_PATHS
from koko_table_server.errors import HTTPException
from koko_table_server.query.builder import QueryBuilder
from koko_table_server.request import ColumnFilter, Pagination, Sorting, TableRequest

from .models import Order


def _request(**kw) -> TableRequest:
    return TableRequest(
        columnFilterFns=kw.get("fns", {}),
        columnFilters=kw.get("filters", []),
        pagination=Pagination(pageIndex=0, pageSize=5),
        sorting=kw.get("sorting", []),
        globalFilter=kw.get("global_filter", ""),
    )


def _build(request: TableRequest) -> QueryBuilder:
    return QueryBuilder(Order, request=request).apply_table_request()


def test_valid_filter_passes() -> None:
    builder = _build(_request(fns={"name": "contains"}, filters=[ColumnFilter(id="name", value="SO")]))
    assert builder.invalid_paths == []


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
    assert _build(_request()).invalid_paths == []


# --- enum values -----------------------------------------------------------------
#
# List operators go to the database as a plain ``IN`` without a cast, so a label the
# enum does not know produced a 500 from the driver. A wrong request is not a server
# error. ``Order.status`` stores the *value* ("완료"); the member name ("DONE") is the
# other notation and must be accepted as well.


def test_enum_value_label_passes() -> None:
    builder = _build(_request(fns={"status": "inArray"}, filters=[ColumnFilter(id="status", value=["완료"])]))
    assert builder.invalid_paths == []


def test_enum_member_name_passes() -> None:
    builder = _build(_request(fns={"status": "inArray"}, filters=[ColumnFilter(id="status", value=["DONE"])]))
    assert builder.invalid_paths == []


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
        builder = _build(_request(fns={"status": filter_fn}, filters=[ColumnFilter(id="status", value="완")]))
        assert builder.invalid_paths == [], filter_fn


def test_empty_sentinel_is_not_rejected() -> None:
    builder = _build(_request(fns={"status": "inArray"}, filters=[ColumnFilter(id="status", value=["EMPTY", "완료"])]))
    assert builder.invalid_paths == []


def test_non_enum_column_is_unaffected() -> None:
    builder = _build(_request(fns={"name": "inArray"}, filters=[ColumnFilter(id="name", value=["SO-20240115-003"])]))
    assert builder.invalid_paths == []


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
        QueryBuilder(Order, request=request, allowed_paths=ALLOW_ALL_PATHS).apply_table_request()
    assert exc.value.status_code == 400
    assert "nam" in str(exc.value.detail)


@pytest.mark.parametrize("leave", [lambda b: b.build(), lambda b: b.subquery(), lambda b: b.get_row_count_query()])
def test_applying_filters_one_by_one_still_rejects_bad_values(leave) -> None:
    """`apply_column_filter` 만 부른 빌더도 틀린 조건을 버린 채 전량을 내보내지 않는다."""
    builder = QueryBuilder(Order, request=_request(fns={"amount": "equals"}, filters=[ColumnFilter(id="amount", value="abc")]))
    with pytest.raises(HTTPException) as exc:
        leave(builder.apply_column_filter())
    assert exc.value.status_code == 400
    assert "amount" in str(exc.value.detail)


def test_server_filter_reaches_the_query_without_apply_table_request() -> None:
    """모듈 설명의 `QueryBuilder(Sales).add_column_filter(...).build()` 가 정말 거른다."""
    sql = str(QueryBuilder(Order).add_column_filter("region", "equals", "서울").build())
    assert "region" in sql.split("WHERE")[1] and "deleted" in sql.split("WHERE")[1]
