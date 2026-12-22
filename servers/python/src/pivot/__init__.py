"""
PivotBuilder - Query를 Pivot Query로 변환

Usage:
    from koko_table_server.pivot import PivotBuilder

    # 1. Model만 사용 (filter 없이)
    result = (
        PivotBuilder(session)
        .from_model(Sales)
        .pivot(spec)
        .execute()
    )

    # 2. QueryBuilder로 만든 query 사용
    query = QueryBuilder(Sales).add_column_filter("region", "equals", "서울").build()
    result = (
        PivotBuilder(session)
        .from_query(query)
        .pivot(spec)
        .execute()
    )

    # 3. 화면이 읽는 long 결과
    result = PivotBuilder(session).from_model(Sales).pivot(spec).execute_long()
"""

from .builder import PivotBuilder
from .types import (
    COLUMN_TYPE_AGG_FUNCS,
    COLUMN_TYPE_TRANSFORMS,
    TRANSFORM_LABELS,
    AggFunc,
    ColumnMetaInfo,
    ColumnSpec,
    ColumnTransform,
    DimensionMeta,
    DimensionValue,
    Fact,
    GroupPaginationSpec,
    HavingCondition,
    HavingOperator,
    ModelColumnInfo,
    ModelInfo,
    PivotLongResult,
    PivotSortSpec,
    PivotSpec,
    RowGroupingSpec,
    ValueMeta,
    ValueSpec,
)

__all__ = [
    # Main
    "PivotBuilder",
    # Types
    "AggFunc",
    "ColumnTransform",
    "HavingOperator",
    "HavingCondition",
    "ColumnSpec",
    "ValueSpec",
    "PivotSpec",
    "PivotSortSpec",
    "RowGroupingSpec",
    "GroupPaginationSpec",
    "PivotLongResult",
    "DimensionMeta",
    "DimensionValue",
    "ValueMeta",
    "Fact",
    "ColumnMetaInfo",
    "ModelColumnInfo",
    "ModelInfo",
    # Constants
    "COLUMN_TYPE_TRANSFORMS",
    "COLUMN_TYPE_AGG_FUNCS",
    "TRANSFORM_LABELS",
]
