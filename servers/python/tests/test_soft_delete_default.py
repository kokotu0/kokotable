"""Soft-delete default: **having the column is the declaration.**

deleted 열이 있으면 기본으로 삭제된 행을 제외한다. deleted_column=None으로 해제할 수 있다.
"""

import pytest

from koko_table_server.query import QueryBuilder

from .models import Article, Order


def where_of(**kwargs) -> str:
    qb = QueryBuilder(Order, **kwargs).apply_table_request()
    return str(qb.build().compile(compile_kwargs={"literal_binds": True})).partition("WHERE ")[2]


class TestAutoDetect:
    def test_unspecified_filters_deleted(self):
        assert "deleted = false" in where_of().lower()

    def test_explicit_none_opts_out(self):
        assert "deleted" not in where_of(deleted_column=None).lower()

    def test_load_deleted_includes_everything(self):
        assert "deleted" not in where_of(load_deleted=True).lower()

    def test_explicit_column_still_works(self):
        assert "deleted = false" in where_of(deleted_column="deleted").lower()

    def test_model_without_the_column_is_untouched(self):
        qb = QueryBuilder(Article).apply_table_request()
        assert qb.deleted_column is None

    def test_naming_a_missing_column_is_an_error(self):
        with pytest.raises(ValueError, match="soft delete"):
            QueryBuilder(Article, deleted_column="없는컬럼")

    def test_property_is_not_mistaken_for_a_column(self):
        from koko_table_server.query.builder import _has_column

        assert _has_column(Order, "deleted")
        assert not _has_column(Order, "__class__")
        assert not _has_column(Order, "items")


class TestLateServerFilter:
    """서버 조건은 거는 순서와 상관없이 주 쿼리와 server_query 양쪽에 남는다."""

    @staticmethod
    def _wheres(qb: QueryBuilder) -> tuple:
        def where(query) -> str:
            return str(query.compile(compile_kwargs={"literal_binds": True})).partition("WHERE ")[2].lower()

        return where(qb.build()), where(qb.server_query)

    def test_add_after_global_filter(self):
        qb = QueryBuilder(Order)
        qb.apply_global_filter()
        qb.add_column_filter("region", "equals", "서울")
        qb.apply_column_filter()
        for where in self._wheres(qb):
            assert "deleted = false" in where and "'서울'" in where

    def test_add_between_column_filters(self):
        qb = QueryBuilder(Order)
        qb.apply_column_filter()
        qb.add_column_filter("region", "equals", "서울")
        qb.apply_column_filter()
        for where in self._wheres(qb):
            assert "deleted = false" in where and "'서울'" in where
