"""Request size limits — a client request must not be able to make the server do unbounded work.

`TableLimits` is configured once per `TableQuery` (or passed to `QueryBuilder`). Every limit
that a request exceeds is a **400**, never a 500 from the driver (`too many SQL variables`,
`LIKE pattern too complex`, `OFFSET must not be negative`).

    TableQuery(Order, OrderOut, limits=TableLimits(max_page_size=500))

Defaults are generous enough for the kokotable frontend; only `max_page_size` is off by
default, because the frontend's "fetch all rows" (export) sends `pageSize: PAGE_SIZE_ALL`.
Public endpoints should set it — export then needs its own, trusted endpoint.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import TYPE_CHECKING, Any, Optional

from kokotable_server.errors import HTTPException

if TYPE_CHECKING:
    from .pivot.types import PivotSpec
    from .request import TableRequest

#: 관계 hop 기본 상한 — `a.b.c.col` (점 3개) 까지.
DEFAULT_MAX_PATH_DEPTH = 3

#: OFFSET 상한 — 드라이버 정수 범위를 넘는 OFFSET 이 500(OverflowError)이 되지 않게.
MAX_OFFSET = 2**53

#: 피벗 값 하나에 함께 적을 수 있는 집계 수 — 함수가 여섯이다.
MAX_PIVOT_AGGS = 6

#: 요청 하나의 필터 목록 길이를 모두 더한 상한 — SQLite 는 SQL 하나에 변수 32,766개까지 받는다.
MAX_FILTER_VALUES = 30_000


@dataclass(frozen=True)
class TableLimits:
    """요청 하나가 시킬 수 있는 일의 상한. 넘으면 400.

    Attributes:
        max_page_size: `pagination.pageSize` 상한. None 이면 제한 없음 — `PAGE_SIZE_ALL`
            (전체 행)도 허용된다. 공개 엔드포인트는 값을 주는 것을 권장한다(예: 1000).
            값을 주면 `PAGE_SIZE_ALL` 요청도 400 이 된다.
        max_group_expansion_limit: `groupExpansion.limit` 상한. None 이면 `max_page_size` 를 따른다 —
            프런트는 그룹 펼치기 배치에 페이지 크기를 그대로 싣으므로(전체 행이면 `PAGE_SIZE_ALL`),
            따로 고정하면 "전체" 를 고른 그룹 표가 400 이 된다. 앱이 `grouping.batchSize`·`groupBatchSize` 로
            배치를 페이지 크기보다 크게 잡거나 limit 을 빼고 보내면(기본 250) 이 값도 함께 올린다.
        max_in_list: 필터 값 안의 리스트 길이 상한 (`in`/`inArray` 값, 관계 필터 그룹·조건,
            linear 항 등 필터 값 안의 모든 리스트).
        max_text_length: 문자열 길이 상한 — 필터 값 안의 문자열, `globalFilter`,
            가상 컬럼 수식.
        max_path_depth: 컬럼 경로의 관계 hop 상한 (`a.b.c.col` 이 3).
        max_filter_json_bytes: `GET ?filter_json=` / `QueryBuilder(request_json=...)` 의
            바이트 상한.
        max_column_filters: `columnFilters` 와 필터 단계 하나의 항목 수 상한.
        max_sorting · max_grouping: `sorting` · `grouping` 항목 수 상한.
        max_relation_groups · max_relation_conditions: 관계 조건 값의 그룹 수, 그룹 하나의 조건 수 상한.
        max_linear_terms: 선형 필터의 `terms` 항목 수 상한.
        max_relation_lookups: 연결된 행을 찾는 조건 수 상한 — 요청 전체에서 센다. `items.sku` 같은 점 경로 · 관계 · 선형 필터마다
            하나이고, 모두 맞아야 하는 `hasAll` 의 그룹과 선형 항목은 하나씩 더 센다. 목록 안의 목록(`details.parts`)에 건 관계 필터는
            지나는 관계 수만큼 센다.
        max_filter_id_columns: `name|memo` 처럼 필터 하나가 함께 보는 열 수 상한.
        max_virtual_columns: `virtualColumns` 항목 수 상한.
        max_pivot_axis_columns · max_pivot_value_columns: 피벗 축 하나의 열 수, 값으로 쓰는 열 수 상한.
        max_pivot_subtotals: 피벗 `subtotals` 의 조합 수 `(행 단계+1)×(열 단계+1)−1` 상한 — 조합마다
            조건에 맞는 행 전체를 다시 묶는 쿼리가 하나씩 돈다.
        max_pivot_cells: 피벗 응답의 칸 수 상한 — 소계까지 더한 줄 수 × (행 · 열 단계 + 값마다의 집계). 넘으면 그 자리에서 멈춘다.
    """

    max_page_size: Optional[int] = None
    max_group_expansion_limit: Optional[int] = None
    max_in_list: int = 10_000
    max_text_length: int = 1_000
    max_path_depth: int = DEFAULT_MAX_PATH_DEPTH
    max_filter_json_bytes: int = 64 * 1024
    max_column_filters: int = 100
    max_sorting: int = 20
    max_grouping: int = 10
    max_relation_groups: int = 20
    max_relation_conditions: int = 50
    max_linear_terms: int = 100
    max_relation_lookups: int = 30
    max_filter_id_columns: int = 20
    max_virtual_columns: int = 100
    max_pivot_axis_columns: int = 20
    max_pivot_value_columns: int = 20
    max_pivot_subtotals: int = 35
    max_pivot_cells: int = 5_000_000


DEFAULT_LIMITS = TableLimits()


def _reject(detail: str) -> HTTPException:
    return HTTPException(status_code=400, detail=detail)


def check_filter_json_size(request_json: Optional[str], limits: TableLimits) -> None:
    """쿼리 문자열 요청의 크기 — 파싱하기 전에 자른다."""
    if request_json is None:
        return
    size = len(request_json.encode("utf-8"))
    if size > limits.max_filter_json_bytes:
        raise _reject(f"filter_json 이 너무 크다 ({size} 바이트, 최대 {limits.max_filter_json_bytes})")


def _cap(size: int, where: str, cap: int) -> None:
    if size > cap:
        raise _reject(f"{where}: 항목이 너무 많다 ({size}개, 최대 {cap})")


def _count(items: Any, where: str, cap: int) -> None:
    """항목 수 상한 — 큰 목록은 SQL 이 감당하지 못한다(SQLite 는 식 깊이 · 변수 수에서 500)."""
    if isinstance(items, list):
        _cap(len(items), where, cap)


def _check_text(value: Any, where: str, depth: int = 0) -> None:
    """요청의 모든 글자 — NUL 은 PostgreSQL 이 글자에 받지 못하고, 짝 없는 서로게이트는 UTF-8 로 못 바꾼다(500)."""
    if depth > 64:
        raise _reject(f"{where}: 값이 너무 깊게 중첩돼 있다")
    if isinstance(value, str):
        if "\x00" in value:
            raise _reject(f"{where}: 문자열에 NUL 문자를 넣을 수 없다")
        if any("\ud800" <= ch <= "\udfff" for ch in value):
            raise _reject(f"{where}: 문자열에 짝 없는 서로게이트 문자를 넣을 수 없다")
    elif isinstance(value, dict):
        for key, item in value.items():
            _check_text(key, where, depth + 1)
            _check_text(item, where, depth + 1)
    elif isinstance(value, (list, tuple, set)):
        for item in value:
            _check_text(item, where, depth + 1)
    elif hasattr(value, "model_dump"):
        _check_text(value.model_dump(), where, depth + 1)


def _check_relation(column_filter: Any, operator: str, limits: TableLimits, where: str) -> int:
    """관계 · 선형 필터의 그룹 · 조건 · 항목 수. 이 필터가 그리고(AND)로 거는 `EXISTS` 수를 돌려준다.

    PostgreSQL 은 그리고로 이은 `EXISTS` 를 모두 조인으로 펴서, 50개면 행이 몇 없어도 계획을 세우는 데만 십수 초가 걸린다.
    """
    value = column_filter.value if isinstance(column_filter.value, dict) else {}
    groups, terms = (value[key] if isinstance(value.get(key), list) else [] for key in ("groups", "terms"))
    _count(groups, where, limits.max_relation_groups)
    _count(terms, where, limits.max_linear_terms)
    for group in groups:
        if isinstance(group, dict):
            _count(group.get("conditions"), where, limits.max_relation_conditions)
    # `a|b` 와 hasAny 의 그룹, 하나만 맞아도 되는 항목은 또는(OR)이라 조인으로 펴지지 않는다
    if not operator.startswith(("has", "linear")) and ("." not in column_filter.id or "|" in column_filter.id):
        return 0
    # 필터가 고르는 순서 그대로 — linearExists 는 저장된 값에 mode='exact' 가 남아 있어도 이긴다
    exists = operator == "linearExists" or value.get("mode") == "exists"
    exact = not exists and (operator == "linearExact" or value.get("mode") == "exact")
    any_term = value.get("match_all") is False and not exact
    levels = column_filter.id.count(".") + 1 if operator.startswith("has") else 1
    return levels * (1 + (len(groups) if operator == "hasAll" else 0 if any_term else len(terms)))


def _check_value(value: Any, limits: TableLimits, where: str, depth: int = 0) -> int:
    """필터 값 안의 리스트 길이·문자열 길이를 재귀로 본다 (관계·linear 값은 dict/list 중첩). 리스트 길이의 합을 돌려준다."""
    if depth > 8:
        raise _reject(f"{where}: 필터 값이 너무 깊게 중첩돼 있다")
    if isinstance(value, str):
        if len(value) > limits.max_text_length:
            raise _reject(f"{where}: 문자열이 너무 길다 ({len(value)}자, 최대 {limits.max_text_length})")
    elif isinstance(value, (list, tuple, set)):
        if len(value) > limits.max_in_list:
            raise _reject(f"{where}: 값 목록이 너무 길다 ({len(value)}개, 최대 {limits.max_in_list})")
        return len(value) + sum(_check_value(item, limits, where, depth + 1) for item in value)
    elif isinstance(value, dict):
        if len(value) > limits.max_in_list:
            raise _reject(f"{where}: 값이 너무 크다 ({len(value)}개 키, 최대 {limits.max_in_list})")
        return sum(_check_value(item, limits, where, depth + 1) for item in value.values())
    return 0


def enforce_request_limits(request: "TableRequest", limits: TableLimits) -> None:
    """클라이언트 요청 하나를 상한에 대어 본다 — 넘으면 HTTPException(400).

    서버 코드가 나중에 얹는 조건(soft delete, add_column_filter)은 대상이 아니다 — 이 함수는
    요청이 들어온 직후, 그것들이 붙기 전에 불린다.
    """
    pagination = request.pagination
    if pagination.pageIndex < 0 or pagination.pageSize < 0:
        raise _reject("pagination 의 pageIndex/pageSize 는 0 이상이어야 한다")
    if limits.max_page_size is not None and pagination.pageSize > limits.max_page_size:
        raise _reject(f"pageSize 가 너무 크다 ({pagination.pageSize}, 최대 {limits.max_page_size})")
    if pagination.pageIndex * pagination.pageSize > MAX_OFFSET:
        raise _reject("페이지 위치(pageIndex × pageSize)가 너무 크다")

    expansion = request.groupExpansion
    if expansion is not None:
        if expansion.offset < 0 or expansion.limit < 0:
            raise _reject("groupExpansion 의 offset/limit 은 0 이상이어야 한다")
        cap = limits.max_group_expansion_limit if limits.max_group_expansion_limit is not None else limits.max_page_size
        if cap is not None and expansion.limit > cap:
            raise _reject(f"groupExpansion.limit 이 너무 크다 ({expansion.limit}, 최대 {cap})")
        if expansion.offset > MAX_OFFSET or expansion.limit > MAX_OFFSET:
            raise _reject("groupExpansion 의 offset/limit 이 너무 크다")
        _count(expansion.path, "groupExpansion.path", limits.max_grouping)

    _count(request.columnFilters, "columnFilters", limits.max_column_filters)
    for stage in request.filterStages:
        _count(stage.columnFilters, "filterStages", limits.max_column_filters)
    _count(request.sorting, "sorting", limits.max_sorting)
    _count(request.grouping, "grouping", limits.max_grouping)
    _count(list(request.virtualColumns or {}), "virtualColumns", limits.max_virtual_columns)
    _check_text(request.globalFilter, "globalFilter")

    if len(request.globalFilter or "") > limits.max_text_length:
        raise _reject(f"globalFilter 가 너무 길다 ({len(request.globalFilter)}자, 최대 {limits.max_text_length})")

    lookups = values = 0
    for batch in (request, *request.filterStages):
        for column_filter in batch.columnFilters:
            where = f"columnFilters[{column_filter.id!s:.60}]"
            columns = column_filter.id.split("|")
            _count(columns, where, limits.max_filter_id_columns)
            lookups += _check_relation(column_filter, batch.columnFilterFns.get(column_filter.id, ""), limits, where)
            # 여러 열을 함께 보면 같은 목록이 열마다 SQL 에 실린다
            values += _check_value(column_filter.value, limits, where) * len(columns)
            _cap(values, "columnFilters 의 목록 값", max(limits.max_in_list, MAX_FILTER_VALUES))
            _check_text(column_filter.id, where)
            _check_text(column_filter.value, where)
    _cap(lookups, "columnFilters 의 연결된 행 조건", limits.max_relation_lookups)

    for alias, definition in (request.virtualColumns or {}).items():
        _check_text(alias, f"virtualColumns[{alias!s:.60}]")
        _check_text(definition, f"virtualColumns[{alias!s:.60}]")
        if len(definition.expr) > limits.max_text_length:
            raise _reject(f"virtualColumns[{alias!s:.60}]: 수식이 너무 길다 (최대 {limits.max_text_length}자)")

    # 위에서 이름을 붙이지 못한 나머지 칸(정렬 · 묶기 · 경로 등)
    for field in type(request).model_fields:
        if field not in ("globalFilter", "columnFilters", "filterStages", "virtualColumns"):
            _check_text(getattr(request, field), field)


def enforce_pivot_limits(spec: "PivotSpec", limits: TableLimits) -> None:
    """클라이언트가 보낸 피벗 스펙의 크기 — 넘으면 HTTPException(400). 쿼리를 하나도 돌리기 전에 불린다."""
    for i, axis in enumerate(spec.axes):
        _count(axis, f"spec.axes[{i}]", limits.max_pivot_axis_columns)
    # 같은 열은 한 번만 집계하므로 열로 센다
    _count(list({value.source for value in spec.values}), "spec.values", limits.max_pivot_value_columns)
    for i, value in enumerate(spec.values):
        _count(value.aggs, f"spec.values[{i}].aggs", MAX_PIVOT_AGGS)
    combinations = (len(spec.rows) + 1) * (len(spec.columns) + 1) - 1
    if spec.subtotals and combinations > limits.max_pivot_subtotals:
        raise _reject(
            f"spec.subtotals: 소계 조합이 너무 많다 ({combinations}개, 최대 {limits.max_pivot_subtotals}). "
            "행이나 열의 단계를 줄이세요"
        )


__all__ = [
    "DEFAULT_LIMITS",
    "MAX_OFFSET",
    "TableLimits",
    "check_filter_json_size",
    "enforce_pivot_limits",
    "enforce_request_limits",
]
