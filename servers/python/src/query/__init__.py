"""
QueryBuilder - Material React Table 호환 쿼리 빌더

이 패키지는 Material React Table의 상태를 SQLAlchemy 쿼리로 변환하는 기능을 제공합니다.
모듈화된 구조로 설계되어 유지보수와 확장이 용이합니다.

사용 예시:
    from koko_table_server.query import QueryBuilder

    from myapp.models import User  # any SQLModel table class

    # MRT 요청 JSON으로 쿼리 빌드
    builder = QueryBuilder(User, mrt_request_json).apply_table_request()
    results = builder.execute(session)

    # 또는 서버 코드에서 조건을 더한다
    builder = (QueryBuilder(User)
        .add_column_filter("name", "contains", "john")
        .add_column_filter("age", "between", [20, 30])
        .add_sorting("created_at", descending=True)
        .set_pagination(0, 10)
        .apply_table_request())
    results = builder.execute(session)
"""

from ..request import (
    DATE_OPERATORS,
    LIST_OPERATORS,
    NUMBER_OPERATORS,
    RELATION_OPERATORS,
    TEXT_OPERATORS,
    ColumnFilter,
    ColumnFilterFns,
    DateOperator,
    FilterFns,
    ListOperator,
    NumberOperator,
    Pagination,
    RelationOperator,
    RequestInterpreter,
    Sorting,
    TableRequest,
    TextOperator,
)
from .builder import QueryBuilder
from .filters import BaseFilter, DateFilter, ListFilter, NumberFilter, RelationFilter, TextFilter
from .grouping import GroupMixin
from .scope import ColumnInspector, PathResolver

__version__ = "1.0.0"

__all__ = [
    # 메인 클래스
    "QueryBuilder",
    "ColumnInspector",
    "GroupMixin",
    "PathResolver",
    # 모델들
    "TextOperator",
    "NumberOperator",
    "DateOperator",
    "ListOperator",
    "RelationOperator",
    "FilterFns",
    "ColumnFilterFns",
    "TEXT_OPERATORS",
    "NUMBER_OPERATORS",
    "DATE_OPERATORS",
    "LIST_OPERATORS",
    "RELATION_OPERATORS",
    "ColumnFilter",
    "Pagination",
    "Sorting",
    "TableRequest",
    # 필터들
    "BaseFilter",
    "TextFilter",
    "NumberFilter",
    "DateFilter",
    "ListFilter",
    "RelationFilter",
    # 인터프리터
    "RequestInterpreter",
]
