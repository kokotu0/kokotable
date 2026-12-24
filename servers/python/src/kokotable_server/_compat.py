"""기존 경로로도 같은 모듈을 읽어 등록 상태와 클래스의 동일성을 유지한다."""

import sys
from importlib import import_module


def _alias(name: str, target: str) -> None:
    module = import_module(f".{target}", __package__)
    path = f"{__package__}.{name}"
    sys.modules[path] = module
    parent, _, attr = path.rpartition(".")
    setattr(sys.modules[parent], attr, module)


def alias_modules() -> None:
    # import 문이 상위 모듈의 속성도 따라가므로 부모부터 연결한다.
    _alias("schemas", "serialize")
    _alias("query.interpreter", "request")
    _alias("query.nan_literal", "query.expression")
    _alias("query.grouping.ast_translator", "query.expression")
    _alias("query.grouping.computed_enricher", "query.grouping.aggregate")
    _alias("query.column_inspector", "query.scope")
    _alias("query.relationship_loads", "query.scope")
    _alias("query.path_resolver", "query.scope")
    _alias("query.filters.period", "query.filters.date")
    _alias("query.filters.base", "query.filters.common")
    _alias("pivot.base", "pivot.types")
    _alias("pivot.registry", "pivot.transforms")
    _alias("pivot.none", "pivot.transforms")

    _alias("querybuilder", "query")
    _alias("querybuilder.types", "request")
    _alias("querybuilder.limits", "limits")
    _alias("querybuilder.interpreters", "query.interpreter")
    _alias("querybuilder.interpreters.request_interpreter", "query.interpreter")
    _alias("querybuilder.core", "query")
    for name, target in {
        "column_filter": "filters.column",
        "column_inspector": "column_inspector",
        "expression_parser": "expression",
        "global_filter": "filters.global_search",
        "group": "grouping",
        "nan_literal": "nan_literal",
        "pagination": "pagination",
        "path_policy": "scope",
        "path_resolver": "path_resolver",
        "query_builder": "builder",
        "relationship_loads": "relationship_loads",
        "sorting": "sorting",
    }.items():
        _alias(f"querybuilder.core.{name}", f"query.{target}")
    for name in ("aggregate", "ast_translator", "computed_enricher", "group"):
        _alias(f"querybuilder.core.group.{name}", f"query.grouping.{name}")

    _alias("querybuilder.filters", "query.filters")
    for name in ("base", "period"):
        _alias(f"querybuilder.filters.{name}", f"query.filters.{name}")
    for name in ("boolean", "date", "linear", "list", "number", "relation", "text"):
        _alias(f"querybuilder.filters.{name}_filter", f"query.filters.{name}")

    _alias("tablequery", "table")
    _alias("tablequery.table_query", "table")
    _alias("tablequery.serialize", "serialize")

    _alias("pivotbuilder", "pivot")
    for name in ("builder", "types", "transforms"):
        _alias(f"pivotbuilder.{name}", f"pivot.{name}")
    for name in ("base", "date", "none", "number", "registry"):
        _alias(f"pivot.transforms.{name}", f"pivot.{name}")
        _alias(f"pivotbuilder.transforms.{name}", f"pivot.{name}")
