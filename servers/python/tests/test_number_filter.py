"""NumberFilter의 범위 안/밖 계약을 DB 없이 SQL 표현식으로 검증한다."""

import pytest
from sqlalchemy import Column, Integer, MetaData, Table

from koko_table_server.query.filters.number import NumberFilter


_table = Table("number_filter_test", MetaData(), Column("value", Integer))
COLUMN = _table.c.value


def compile_filter(operator, value) -> str:
    return str(NumberFilter().apply(COLUMN, operator, value).compile(compile_kwargs={"literal_binds": True}))


@pytest.mark.parametrize("operator", ["topPercent", "bottomPercent", "unknownOperator"])
def test_unsupported_operator_is_not_equality(operator):
    with pytest.raises(ValueError):
        compile_filter(operator, 10)


def test_between_inclusive_includes_both_bounds():
    sql = compile_filter("betweenInclusive", [10, 20])
    assert "value >= 10" in sql
    assert "value <= 20" in sql


def test_outside_range_uses_or_and_excludes_both_bounds():
    sql = compile_filter("outsideRange", [10, 20])
    assert "value < 10" in sql
    assert "value > 20" in sql
    assert " OR " in sql


def test_outside_range_with_one_bound_is_the_complement_of_in_range():
    # 범위 안의 한쪽 경계가 `>= lo` · `<= hi` 이니 범위 밖은 `< lo` · `> hi` (프론트 `matchRange` 와 같다)
    assert compile_filter("outsideRange", [10, None]).strip() == "number_filter_test.value < 10"
    assert compile_filter("outsideRange", [None, 20]).strip() == "number_filter_test.value > 20"


def test_range_with_no_bounds_is_not_applied():
    # `column = column` 은 NULL 행을 떨어뜨린다 — 프론트처럼 조건 없음(true)이어야 한다
    for operator in ("between", "betweenInclusive", "outsideRange"):
        assert compile_filter(operator, [None, None]).strip() == "true"


def test_is_empty_matches_null_only():
    assert "value IS NULL" in compile_filter("isEmpty", True)


def test_is_empty_false_means_not_empty():
    # 클라이언트 `matchIsEmpty`·텍스트 `empty` 와 같은 방향 규약
    assert "value IS NOT NULL" in compile_filter("isEmpty", False)


def test_is_empty_zero_is_not_false():
    # 0 == False 이지만 숫자 0 은 방향을 뒤집는 값이 아니다 (클라이언트도 `=== false` 만 본다)
    assert "value IS NULL" in compile_filter("isEmpty", 0)
