"""
AggMixin - 집계 expression 생성 Mixin

GroupMixin에서 집계 로직을 분리.
타입 안전: SQLAlchemy 컬럼 타입을 검사하여 허용되지 않는 함수 조합은 skip.

타입별 허용 함수:
  number   → sum, avg, min, max, count, count_distinct
  datetime → min, max, count, count_distinct
  boolean  → count_true, count, count_distinct
  text     → min, max, count, count_distinct

`count` 는 네 타입 모두에 있다 — 프론트의 "개수" 집계가 보내는 함수다. 없으면 텍스트·날짜
컬럼의 개수 집계가 타입 검사에서 조용히 버려진다.
`count` 는 NULL 을 세지 않고(`COUNT(col)`), 중복은 센다 — 중복을 접는 쪽은 `count_distinct` 다.
`count_true` 는 boolean 전용이며 참인 행만 센다.

목록을 지나는 열(`details.quantity`)도 집계한다. 목록을 펼친 문장에서 값을 한 번씩만 더하는 일은 `Once` 가 한다.
"""

from __future__ import annotations

import logging
import re
import typing
from collections.abc import Callable, Iterable, Mapping, Sequence, Set
from dataclasses import dataclass
from datetime import datetime
from types import MappingProxyType
from typing import TYPE_CHECKING, Any

from sqlalchemy import JSON, and_, case, func, select, type_coerce
from sqlalchemy import cast as sa_cast
from sqlalchemy.sql import visitors
from sqlalchemy.types import Boolean, Date, DateTime, Float, Integer, Numeric, TypeDecorator

from ..expression import translate_computed_field
from ..scope import reduced

if TYPE_CHECKING:
    from kokotable_server.query.builder import QueryBuilder

logger = logging.getLogger(__name__)


def _classify_column_type(sa_type) -> str:
    """SQLAlchemy 컬럼 타입 → 논리 타입 분류"""
    if isinstance(sa_type, (DateTime, Date)):
        return "datetime"
    if isinstance(sa_type, (Integer, Float, Numeric)):
        return "number"
    if isinstance(sa_type, Boolean):
        return "boolean"
    return "text"


# 타입별 허용 집계 함수
_VALID_AGG_BY_TYPE: dict[str, set[str]] = {
    "number": {"sum", "avg", "min", "max", "count", "count_distinct"},
    "datetime": {"min", "max", "count", "count_distinct"},
    "boolean": {"count_true", "count", "count_distinct"},
    "text": {"min", "max", "count", "count_distinct"},
}

#: 집계가 항상 건너뛰는 키 — 식별자·soft delete 플래그는 집계 대상이 아니다.
AGGREGATION_SKIPPED_KEYS = frozenset({"idx", "deleted"})

# 집계 함수명 → SQL expression 빌더
_AGG_FN_MAP = {
    "count": lambda col: func.count(col),
    "sum": lambda col: func.sum(col),
    "avg": lambda col: func.avg(col),
    "min": lambda col: func.min(col),
    "max": lambda col: func.max(col),
    "count_distinct": lambda col: func.count(func.distinct(col)),
    # 참이 하나도 없는 그룹(값이 모두 NULL 이어도)은 0 이다 — SUM 만 두면 NULL 이 나가 클라이언트 모드(0)와 갈렸다
    "count_true": lambda col: func.coalesce(func.sum(sa_cast(col, Integer)), 0),
}


@dataclass(frozen=True)
class GroupAggregation:
    """앱에서 등록하는 그룹 집계. compute 는 NULL 포함, 순서가 정해지지 않은 한 그룹의 값 목록을 받는다."""

    id: str
    types: Set[str]
    compute: Callable[[list[Any]], Any]

    def __post_init__(self) -> None:
        if not re.fullmatch(r"[A-Za-z][A-Za-z0-9_]*", self.id) or "__" in self.id:
            raise ValueError(f"잘못된 집계 이름: {self.id}")
        if self.id in _AGG_FN_MAP:
            raise ValueError(f"내장 집계와 이름이 겹칩니다: {self.id}")
        if not self.types or not set(self.types) <= _VALID_AGG_BY_TYPE.keys():
            raise ValueError(f"잘못된 집계 열 타입: {self.types}")
        if not callable(self.compute):
            raise TypeError("compute 에는 함수를 등록하세요.")
        object.__setattr__(self, "types", frozenset(self.types))


def group_registry(entries: Iterable[GroupAggregation]) -> Mapping[str, GroupAggregation]:
    registered: dict[str, GroupAggregation] = {}
    for entry in entries:
        if entry.id in registered:
            raise ValueError(f"집계 이름이 겹칩니다: {entry.id}")
        registered[entry.id] = entry
    return MappingProxyType(registered)


class _GroupValues(TypeDecorator):
    """JSON 집계에서는 열마다 적용되던 SQLAlchemy 결과 변환을 거치지 않는다."""

    impl = JSON
    cache_ok = True

    def __init__(self, column_type):
        super().__init__()
        self.column_type = column_type

    def process_result_value(self, values, dialect):
        values = values or []  # 더할 줄이 하나도 없는 그룹 — PostgreSQL 은 NULL 을 준다
        if isinstance(self.column_type, Boolean):
            return [bool(v) if v is not None else None for v in values]
        if isinstance(self.column_type, DateTime):
            return [datetime.fromisoformat(v).isoformat() if v is not None else None for v in values]
        return values


#: 목록을 펼친 원본에 함께 싣는 기본 키 — 뒤에 순번과 목록의 경로가 붙는다(`__koko_key1.lines`). 표의 행은 경로가 비었다
ROW_KEY = "__koko_key"
#: 이 줄의 값을 더하는가 — 집계가 읽는 목록에 필터를 걸었을 때만, 목록마다 싣는다(`__koko_added.lines`)
ADDED = "__koko_added"


def row_keys(columns: Mapping[str, Any]) -> dict[str, list]:
    """{펼친 목록의 경로: 기본 키 열}. 펼친 목록이 없는 원본이면 비어 있다."""
    keys: dict[str, list] = {}
    for name, column in columns.items():
        if name.startswith(ROW_KEY):
            keys.setdefault(name.partition(".")[2], []).append(column)
    return keys


def inside(path: str, outer: str) -> bool:
    return not outer or path == outer or path.startswith(f"{outer}.")


class Once:
    """목록을 펼친 원본에서 값마다 그 값이 속한 행을 한 번만 세게 한다.

    줄로 펼치면 주문 한 건이 줄 수만큼 놓여, 그대로 더하면 주문의 금액이 줄 수만큼 불어난다. 값이 속한 행은 경로가 지나는
    마지막 목록의 행이고, 지나는 목록이 없으면 표의 행이다. 묶는 값(`by`)마다 그 행의 첫 줄에만 값을 남긴다. 그래서
    소계처럼 묶는 값이 다른 문장은 저마다 새로 만들고, 행을 줄이는 조건(`where`)은 첫 줄을 고르기 전에 건다.
    첫 줄은 `values`(집계할 열)가 속한 행만 고르고, 그 일에 필요한 열만 싣는다. 줄 자신의 값과 건수에는 고를 것이 없다.
    고를 것이 없으면 원본을 그대로 쓴다 — `where` 는 부르는 쪽이 건다.
    """

    def __init__(self, source: Any, by: Sequence[Any], values: Iterable[str], where: Any = None):
        self.rows, self.columns = source, source.c
        self._first: dict[str, Any] = {}  # {값이 속한 행의 경로: 그 값을 더할 줄의 조건}
        self._keys = keys = row_keys(source.c)
        values = {name for name in values if name in source.c}
        owners = {self._owner(name) for name in values}
        numbers = {}
        for path in keys:
            if all(inside(path, other) for other in keys):
                continue  # 가장 안쪽 목록의 행은 겹치지 않는다
            # 열이 여럿인 기본 키는 COUNT(DISTINCT) 로 셀 수 없어 건수도 첫 줄로 센다
            if path not in owners and (path or len(keys[path]) == 1):
                continue
            owner = [key for outer, found in keys.items() if inside(path, outer) for key in found]
            if f"{ADDED}.{path}" in source.c:
                owner.append(source.c[f"{ADDED}.{path}"])
            numbers[path] = func.row_number().over(partition_by=[*by, *owner]).label(f"__koko_first{len(numbers)}")
        first: dict[str, Any] = {}
        if numbers:
            used = {element for clause in by for element in visitors.iterate(clause)}
            kept = {
                name: column
                for name, column in source.c.items()
                if column in used or name in values or name.startswith((ROW_KEY, ADDED))
            }
            rows = select(*kept.values(), *numbers.values())
            self.rows = (rows if where is None else rows.where(where)).subquery()
            selected = list(self.rows.c)
            self.columns = dict(zip(kept, selected))
            first = dict(zip(numbers, selected[len(kept) :]))
            self._keys = row_keys(self.columns)
        for path, found in self._keys.items():
            if path not in owners and path not in first:
                continue
            conditions = [first[path] == 1] if path in first else []
            if path:
                conditions.append(found[0].is_not(None))  # 줄이 없는 주문의 빈 줄은 값이 아니다
                if f"{ADDED}.{path}" in self.columns:
                    conditions.append(self.columns[f"{ADDED}.{path}"])
            self._first[path] = and_(*conditions)

    def _owner(self, name: str) -> str | None:
        """열 `name` 의 값을 가진 행의 경로 — 펼친 목록이 없으면 None."""
        owners = [path for path in self._keys if not path or (name.startswith(f"{path}.") and not reduced(name))]
        return max(owners, key=len) if owners else None

    def first(self, name: str) -> Any:
        """열 `name` 의 값을 더할 줄의 조건 — 펼친 목록이 없으면 None."""
        owner = self._owner(name)
        return None if owner is None else self._first[owner]

    def value(self, name: str) -> Any:
        """집계할 열 — 더하지 않을 줄에서는 NULL 이라 내장 집계가 모두 건너뛴다."""
        first = self.first(name)
        return self.columns[name] if first is None else case((first, self.columns[name]))

    def count(self) -> Any:
        """표의 행(주문)의 수 — 펼친 줄의 수가 아니다."""
        if not self._keys:
            return func.count()
        return func.count(case((self._first[""], 1)) if "" in self._first else func.distinct(self._keys[""][0]))


class AggMixin:
    """집계 expression 생성 Mixin (GroupMixin에 상속)"""

    def _build_aggregate_expressions(
        self: "QueryBuilder",  # pyright: ignore[reportGeneralTypeIssues]
        once: Once,
        group_column_labels: set,
    ) -> list:
        """
        집계 expression 생성 (타입 안전)

        request.aggregation이 없으면 빈 리스트 반환.
        컬럼 타입에 맞지 않는 함수 → skip + warning.
        지원하지 않는 함수명 → skip + warning.

        request.aggregation 형식:
            { "col_name": ["sum", "avg"], ... }

        반환되는 레이블 형식:
            "{col_name}__{fn}"  (예: "planned_quantity__sum")
        """
        aggregation = getattr(self.request, "aggregation", None)
        if not aggregation:
            return []

        agg_exprs = []
        # 그 단계에서 묶은 열은 그룹 행에서 그룹 값을 보인다 — 집계하지 않는다(윗 단계 그룹 열은 집계).
        # 클라이언트 `groupRows`(packages/core/src/grouping/groupRows.ts)도 같은 열을 뺀다.
        skip_columns = group_column_labels | AGGREGATION_SKIPPED_KEYS

        for col_name, agg_fns in aggregation.items():
            if col_name in skip_columns:
                continue
            if col_name not in once.columns:
                logger.warning(f"집계 대상 컬럼 '{col_name}'이 서브쿼리에 없음. 건너뜀.")
                continue

            sa_col = once.value(col_name)
            col_type = _classify_column_type(sa_col.type)
            valid_fns = _VALID_AGG_BY_TYPE.get(col_type, set())

            for agg_fn in dict.fromkeys(agg_fns):
                custom = self.group_aggregations.get(agg_fn)
                if custom is not None:
                    if col_type not in custom.types:
                        logger.warning("타입 불일치: '%s'은 %s 컬럼 '%s'에 적용 불가.", agg_fn, col_type, col_name)
                        continue
                    # 쪽을 자르기 전 같은 GROUP BY 에서 모아야 필터와 데이터 범위가 내장 집계와 일치한다.
                    sqlite = self.session is not None and self.session.get_bind().dialect.name == "sqlite"
                    collect = func.json_group_array if sqlite else func.json_agg
                    collected = collect(once.columns[col_name])
                    first = once.first(col_name)
                    if first is not None:
                        collected = collected.filter(first)
                    values = type_coerce(collected, _GroupValues(sa_col.type))
                    agg_exprs.append(values.label(f"{col_name}__{agg_fn}"))
                    continue
                if agg_fn not in _AGG_FN_MAP:
                    logger.warning(
                        f"지원하지 않는 집계 함수: '{agg_fn}' (컬럼: {col_name}). 지원 목록: {list(_AGG_FN_MAP.keys())}"
                    )
                    continue
                if agg_fn not in valid_fns:
                    logger.warning(
                        f"타입 불일치: '{agg_fn}'은 {col_type} 컬럼 '{col_name}'에 적용 불가. 허용 함수: {valid_fns}"
                    )
                    continue

                try:
                    agg_exprs.append(_AGG_FN_MAP[agg_fn](sa_col).label(f"{col_name}__{agg_fn}"))
                except Exception as e:
                    logger.warning(f"집계 expression 생성 실패 ({col_name}, {agg_fn}): {e}")

        return agg_exprs


# (model, computed_field명) → AST 번역 결과 (실패 None 포함)
_translation_cache: dict[tuple[type, str], Any] = {}


def _tuple_length(annotation) -> int | None:
    """tuple[float, float, float] → 3 / tuple[float, ...] or non-tuple → None"""
    origin = typing.get_origin(annotation)
    if origin is tuple:
        args = typing.get_args(annotation)
        if args and args[-1] is not Ellipsis:
            return len(args)
    return None


def enrich_computed_fields(
    response_model,
    model,
    request,
) -> tuple[dict[str, Any], dict[str, dict]]:
    """
    Returns:
        extra_cols      {label: SA_expr}  → _build_filtered_subquery에 추가
        virtual_agg_map {virtual_field: {"components": [...], "fns": [...]}}
                        → execute_group에서 collapse

    Side effect:
        request.aggregation 변환 (in-place):
          tuple field "progress_vector": ["sum"]
            → "progress_vector__0": ["sum"], ..., "progress_vector__4": ["sum"]
          scalar field: 그대로
    """
    aggregation: dict | None = getattr(request, "aggregation", None)
    if not aggregation:
        return {}, {}

    computed_fields = getattr(response_model, "model_computed_fields", {})
    if not computed_fields:
        return {}, {}

    try:
        type_hints = typing.get_type_hints(response_model)
    except Exception:
        type_hints = {}

    extra_cols: dict[str, Any] = {}
    virtual_agg_map: dict[str, dict] = {}
    new_aggregation: dict[str, list[str]] = {}

    for col_name, fns in aggregation.items():
        if col_name not in computed_fields:
            new_aggregation[col_name] = fns
            continue

        cache_key = (model, col_name)
        if cache_key in _translation_cache:
            result = _translation_cache[cache_key]
        else:
            field_info = computed_fields[col_name]
            try:
                fget = field_info.wrapped_property.fget
            except AttributeError:
                logger.warning(f"computed_field '{col_name}': fget 접근 실패. 제외.")
                continue

            result = translate_computed_field(fget, model)
            _translation_cache[cache_key] = result

        if result is None:
            logger.warning(f"computed_field '{col_name}' 번역 실패. 집계에서 제외.")
            continue

        return_annotation = type_hints.get(col_name)
        tlen = _tuple_length(return_annotation) if return_annotation else None

        if isinstance(result, list):
            # tuple return → positional components
            if tlen is not None and len(result) != tlen:
                logger.warning(f"'{col_name}': 번역 원소 수({len(result)}) ≠ tuple 선언({tlen}). 제외.")
                continue
            components = [f"{col_name}__{i}" for i in range(len(result))]
            for label, expr in zip(components, result):
                extra_cols[label] = expr
            for comp in components:
                new_aggregation[comp] = list(fns)
            virtual_agg_map[col_name] = {
                "result_type": "list",
                "components": components,
                "fns": list(fns),
            }
        elif isinstance(result, dict):
            # dict return → named components
            keys = list(result.keys())
            components = [f"{col_name}__{k}" for k in keys]
            for label, expr in zip(components, result.values()):
                extra_cols[label] = expr
            for comp in components:
                new_aggregation[comp] = list(fns)
            virtual_agg_map[col_name] = {
                "result_type": "dict",
                "components": components,
                "keys": keys,
                "fns": list(fns),
            }
        else:
            # scalar return — extra_cols에 추가, aggregation 키는 그대로
            extra_cols[col_name] = result
            new_aggregation[col_name] = list(fns)

    request.aggregation = new_aggregation
    return extra_cols, virtual_agg_map
