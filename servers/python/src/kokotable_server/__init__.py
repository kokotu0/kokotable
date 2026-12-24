"""kokotable-server - server-side table query engine for kokotable.

Turns a kokotable ``TableRequest`` (column filters, global search, sorting,
pagination, server-side grouping with expansion, aggregation, virtual columns)
into SQLAlchemy queries over SQLModel models and returns the ``TableResponse``
envelope the frontend expects.

    from kokotable_server import TableQuery, TableRequest

    orders = TableQuery(Order, OrderResponse)
    response = orders.run(session, TableRequest(...))
"""

from kokotable_server.contract import (
    CONTRACT_VERSION,
    StrictTableRequest,
    export_table_request_schema,
    export_table_request_schema_json,
)
from kokotable_server.errors import HTTPException
from kokotable_server.limits import TableLimits
from kokotable_server.marks import Deleted, Field, Search, Secret
from kokotable_server.pivot import PivotBuilder
from kokotable_server.pivot.types import (
    AggFunc,
    ColumnSpec,
    ColumnTransform,
    GroupPaginationSpec,
    PivotLongResult,
    PivotSortSpec,
    PivotSpec,
    RowGroupingSpec,
    ValueSpec,
)
from kokotable_server.query import QueryBuilder, RequestInterpreter
from kokotable_server.query.grouping.aggregate import GroupAggregation
from kokotable_server.query.scope import ALLOW_ALL_PATHS, PathPolicy
from kokotable_server.records import Records, partial
from kokotable_server.request import (
    ColumnFilter,
    ColumnFilterFns,
    FilterFns,
    FilterStage,
    GroupExpansion,
    GroupPathItem,
    Pagination,
    QueryResult,
    Sorting,
    SourceRequest,
    TableRequest,
    VirtualColumnDef,
)
from kokotable_server.serialize import (
    GroupHeader,
    GroupHeaderValue,
    GroupNode,
    GroupsResult,
    StandardResponse,
    StandardResponseMeta,
    TableResponse,
    TableResponseMeta,
    response_to_json,
)
from kokotable_server.sqlite_compat import register_sqlite_functions
from kokotable_server.table import TableQuery, interpret

#: 패키지 릴리스 버전 — 저장소의 릴리스 열차를 프론트(`package.json`)와 같이 탄다.
#: 계약 버전(`CONTRACT_VERSION`)과는 **다른 수**다: wire 스키마가 안 바뀐 릴리스에서도
#: 이쪽은 올라간다. 프론트도 같은 모양이다(0.100.0 패키지 / 0.98.0 계약).
__version__ = "0.102.0"

__all__ = [
    "ALLOW_ALL_PATHS",
    "CONTRACT_VERSION",
    # 모델의 열에 다는 표시 — Field(search=True) 나 Annotated[str, Search]
    "Deleted",
    "Field",
    "Search",
    "Secret",
    "ColumnFilter",
    "ColumnFilterFns",
    "FilterFns",
    "GroupAggregation",
    "GroupExpansion",
    "GroupHeader",
    "GroupHeaderValue",
    "GroupNode",
    "FilterStage",
    "GroupPathItem",
    "GroupsResult",
    "HTTPException",
    "Pagination",
    "PathPolicy",
    "PivotBuilder",
    "PivotLongResult",
    # 피벗 스펙을 만드는 데 필요한 조각 — PivotSpec 만 열려 있으면 쓸 수 없다
    "PivotSpec",
    "PivotSortSpec",
    "RowGroupingSpec",
    "GroupPaginationSpec",
    "ColumnSpec",
    "ValueSpec",
    "AggFunc",
    "ColumnTransform",
    "QueryBuilder",
    "QueryResult",
    "Records",
    "RequestInterpreter",
    "Sorting",
    "SourceRequest",
    "StandardResponse",
    "StandardResponseMeta",
    "StrictTableRequest",
    "TableLimits",
    "TableQuery",
    "TableRequest",
    "TableResponse",
    "TableResponseMeta",
    "VirtualColumnDef",
    "__version__",
    "export_table_request_schema",
    "export_table_request_schema_json",
    "interpret",
    "partial",
    "response_to_json",
    "register_sqlite_functions",
]
