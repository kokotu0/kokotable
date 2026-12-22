"""A ``None`` filter value adds no condition.

None을 건너뛰지 않으면 형식에 따라 빈 검색, NULL 비교, 열거형 오류로 갈린다.
NULL 행은 EMPTY로 찾는다. 데이터베이스 없이 WHERE 절을 검사한다.
"""

from __future__ import annotations

import pytest

from koko_table_server.errors import HTTPException
from koko_table_server.query.builder import QueryBuilder
from koko_table_server.request import ColumnFilter, FilterFns, Pagination, TableRequest

from .models import Order


def _where(model, column: str, filter_fn: FilterFns, value) -> str:
    request = TableRequest(
        columnFilterFns={column: filter_fn},
        columnFilters=[ColumnFilter(id=column, value=value)],
        pagination=Pagination(pageIndex=0, pageSize=10),
        sorting=[],
        globalFilter="",
    )
    builder = QueryBuilder(model, request=request).apply_table_request()
    sql = str(builder.query.compile(compile_kwargs={"literal_binds": True}))
    if "WHERE" not in sql:
        return ""
    where = sql.split("WHERE")[1].split("ORDER BY")[0]
    return " ".join(where.split()).replace("kts_order.deleted = false", "").replace("AND", "").strip()


TEXT_MATCH_ALL: list[FilterFns] = ["contains", "fuzzy", "startsWith"]
_EQUALITY: list[FilterFns] = ["equals", "notEquals"]
_NUMBER_OPS: list[FilterFns] = ["equals", "between", "betweenInclusive"]
_DATE_OPS: list[FilterFns] = ["equals", "greaterThan"]

CRASHERS: list[tuple[type, str, FilterFns]] = [
    (Order, "amount", "greaterThan"),
    (Order, "status", "inArray"),
]


class TestNoneAddsNoCondition:
    @pytest.mark.parametrize("filter_fn", TEXT_MATCH_ALL)
    def test_text_operators_no_longer_match_everything(self, filter_fn: FilterFns) -> None:
        where = _where(Order, "name", filter_fn, None)
        assert where == "", f"{filter_fn} produced a condition: {where}"
        assert "LIKE" not in where

    @pytest.mark.parametrize("filter_fn", _EQUALITY)
    def test_text_equality_no_longer_compares_to_empty_string(self, filter_fn: FilterFns) -> None:
        assert _where(Order, "name", filter_fn, None) == ""

    @pytest.mark.parametrize("filter_fn", _NUMBER_OPS)
    def test_number_no_longer_becomes_is_null(self, filter_fn: FilterFns) -> None:
        where = _where(Order, "amount", filter_fn, None)
        assert where == ""
        assert "IS NULL" not in where

    @pytest.mark.parametrize("filter_fn", _DATE_OPS)
    def test_date_no_longer_becomes_is_null(self, filter_fn: FilterFns) -> None:
        where = _where(Order, "planned_process_date", filter_fn, None)
        assert where == ""

    def test_enum_equals_no_longer_compares_to_empty_string(self) -> None:
        assert _where(Order, "status", "equals", None) == ""

    @pytest.mark.parametrize("model,column,filter_fn", CRASHERS, ids=[f"{c}:{f}" for _, c, f in CRASHERS])
    def test_operators_that_used_to_raise_now_pass_through(self, model, column: str, filter_fn: FilterFns) -> None:
        assert _where(model, column, filter_fn, None) == ""


class TestEmptySentinelStillWorks:
    def test_empty_sentinel_still_looks_at_null(self) -> None:
        where = _where(Order, "status", "inArray", ["EMPTY"])
        assert "IS NULL" in where

    def test_empty_sentinel_mixed_with_real_values_still_works(self) -> None:
        where = _where(Order, "status", "inArray", ["EMPTY", "완료"])
        assert "IS NULL" in where
        assert "IN (" in where

    def test_enum_column_never_compares_to_empty_string(self) -> None:
        assert "= ''" not in _where(Order, "status", "inArray", ["EMPTY"])

    def test_text_column_still_matches_empty_string(self) -> None:
        where = _where(Order, "region", "inArray", ["EMPTY"])
        assert "IS NULL" in where and "= ''" in where


class TestAllSelectedIsUnchanged:
    def test_all_selected_still_skips(self) -> None:
        assert _where(Order, "name", "contains", "_ALL_SELECTED") == ""

    def test_all_selected_inside_list_still_skips(self) -> None:
        assert _where(Order, "status", "inArray", ["_ALL_SELECTED", "완료"]) == ""


class TestRealValuesAreUntouched:
    def test_text_contains_still_filters(self) -> None:
        where = _where(Order, "name", "contains", "홍길동")
        assert "LIKE" in where and "홍길동" in where

    def test_number_equals_still_filters(self) -> None:
        assert "1000" in _where(Order, "amount", "equals", 1000)

    def test_empty_string_is_unset_like_the_client(self) -> None:
        # 빈 글자도 '값 없음' — 클라이언트 모드(`isUnsetFilterValue`)와 같다. 빈 칸을 찾는 것은 `EMPTY` 의 몫
        assert _where(Order, "name", "equals", "") == ""
        assert _where(Order, "name", "contains", "") == ""


class TestDateRangeStillRejectsBadShape:
    def test_non_pair_value_is_still_rejected(self) -> None:
        with pytest.raises(HTTPException) as exc:
            _where(Order, "planned_process_date", "betweenInclusive", "2026-01-01")
        assert exc.value.status_code == 400

    def test_none_no_longer_reaches_the_date_filter(self) -> None:
        assert _where(Order, "planned_process_date", "betweenInclusive", None) == ""
