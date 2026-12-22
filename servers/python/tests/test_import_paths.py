"""옛 모듈과 새 모듈이 등록 상태와 타입을 공유해야 한다."""

from importlib import import_module

import pytest


@pytest.mark.parametrize(
    ("previous", "current"),
    [
        ("schemas", "serialize"),
        ("query.interpreter", "request"),
        ("query.nan_literal", "query.expression"),
        ("query.grouping.ast_translator", "query.expression"),
        ("query.grouping.computed_enricher", "query.grouping.aggregate"),
        ("query.column_inspector", "query.scope"),
        ("query.relationship_loads", "query.scope"),
        ("query.path_resolver", "query.scope"),
        ("query.filters.period", "query.filters.date"),
        ("query.filters.base", "query.filters.common"),
        ("pivot.base", "pivot.types"),
        ("pivot.registry", "pivot.transforms"),
        ("pivot.none", "pivot.transforms"),
        ("querybuilder.types", "request"),
        ("querybuilder.interpreters.request_interpreter", "query.interpreter"),
        ("querybuilder.core.query_builder", "query.builder"),
        ("querybuilder.core.group.aggregate", "query.grouping.aggregate"),
        ("querybuilder.filters.number_filter", "query.filters.number"),
        ("querybuilder.filters.period", "query.filters.period"),
        ("tablequery.table_query", "table"),
        ("tablequery.serialize", "serialize"),
        ("pivotbuilder.builder", "pivot.builder"),
        ("pivotbuilder.transforms.registry", "pivot.transforms.registry"),
        ("pivot.transforms.registry", "pivot.registry"),
        ("pivotbuilder.transforms.number", "pivot.number"),
    ],
)
def test_import_paths(previous: str, current: str) -> None:
    assert import_module(f"koko_table_server.{previous}") is import_module(f"koko_table_server.{current}")
