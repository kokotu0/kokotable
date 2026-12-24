"""
GroupMixin - 그룹 레벨 페이지네이션 Mixin

MRT의 grouping 상태를 받아 서버사이드 그룹 페이지네이션을 처리합니다.
집계 로직은 AggMixin(aggregate.py)으로 분리되어 있습니다.

흐름:
  apply_grouping()
    1. 컬럼 검증 + 그룹 상태(`GroupState`)
    2. path 조건을 조건 목록에 싣는다 (expansion인 경우)

  execute_group(session) - 펼친 깊이(depth)로 갈린다
    - depth < grouping 깊이  -> `group_expansion_query`(GROUP BY + 집계) 실행 + GroupNode 파싱
    - depth == grouping 깊이 -> 말단 행. 묶지 않은 목록과 같은 문장이다

groupExpansion이 없으면 path=[], offset=0, limit=pageSize로 동작합니다.
"""

from __future__ import annotations

import logging
from datetime import datetime
from decimal import Decimal
from typing import TYPE_CHECKING, List, Optional, Tuple, cast

from sqlalchemy import Select, and_, asc, desc, false, func
from sqlalchemy.orm import RelationshipProperty
from sqlalchemy.sql.selectable import Subquery
from sqlmodel import select

if TYPE_CHECKING:
    from kokotable_server.query.builder import QueryBuilder

from kokotable_server.errors import HTTPException
from kokotable_server.request import GroupExpansion, GroupState, Pagination
from kokotable_server.serialize import GroupNode, GroupsResult

from ..filters.coerce import UTC_DATETIME, coerce_value, datetime_param, number_param, python_type, to_datetime
from ..filters.column import ANY_OF_SEPARATOR, _coerce_enum_filter_value
from .aggregate import ADDED, AGGREGATION_SKIPPED_KEYS, AggMixin, Once
from .transforms import path_value_fits, transform_expr, unit_mismatch

logger = logging.getLogger(__name__)


def _source_column_names(model) -> set:
    """소스가 `select()` 로 싣는 컬럼 이름 — 모델은 테이블 컬럼, selectable 은 `.c`.

    selectable(subquery/CTE) 소스에는 `__table__` 이 없다. 여기서 AttributeError 가 나면
    selectable 소스의 그룹·집계가 통째로 500 이었다.
    """
    columns = getattr(model, "c", None)
    if columns is not None:
        return set(columns.keys())
    return {c.name for c in model.__table__.columns}


def _is_relationship(column) -> bool:
    """해석 결과가 관계 속성인가 — 그룹 축·경로 값으로 쓰면 SQL 이 깨진다."""
    return isinstance(getattr(column, "property", None), RelationshipProperty)


def _path_value(column, value):
    """펼친 그룹의 값을 열 타입으로 — 그 열에 들어갈 수 없으면 None. 그대로 묶으면 PostgreSQL 이 500 을 낸다."""
    labels = getattr(column.type, "enums", None)
    if labels:
        # 응답의 group_value 는 enum 의 **값**이다 — 이름을 저장한 열에서도 경로가 맞게 저장 꼴로 바꾼다
        value = _coerce_enum_filter_value(column, value)
        if value in labels:
            return value
        return next((member for member in getattr(column.type, "enum_class", None) or () if member.value == value), None)
    try:
        # 응답의 ISO 글자를 시각으로 — SQLite 에 저장한 공백 구분 시각과도 일치한다
        value = to_datetime(value) if python_type(column) is datetime else coerce_value(column, value)
    except ValueError:
        return None
    if isinstance(value, datetime) and (value.tzinfo is None or isinstance(column.type, UTC_DATETIME)):
        return datetime_param(column, value)
    return value


class GroupMixin(AggMixin):
    """그룹 레벨 페이지네이션 Mixin (QueryBuilder에 상속)"""

    # ====================================================================
    # 공통 유틸
    # ====================================================================

    def _validate_group_columns(
        self: "QueryBuilder",
        grouping: List[str],  # pyright: ignore[reportGeneralTypeIssues]
    ) -> Tuple[List[str], dict, list]:
        """
        그룹 컬럼 유효성 검증 + PathResolver로 경로 해석

        Returns:
            (group_labels, original_name_map, extra_columns)
        """
        physical_col_names = _source_column_names(self.model)
        transforms = self.request.groupingTransforms or {}
        for key in transforms:
            if key not in grouping:
                raise HTTPException(status_code=400, detail=f"groupingTransforms: 묶지 않는 열 — '{key}'")

        group_labels: List[str] = []
        original_name_map: dict = {}
        extra_columns: list = []
        taken = physical_col_names | set(self.extras)

        def free_label(name: str, col_name: str) -> str:
            # 물리 열과 겹치는 라벨은 서브쿼리에서 그 열을 읽는다 — 숨긴 `at__by` 의 값이 그룹 값으로 나갔다
            while name in taken or original_name_map.get(name, col_name) != col_name:
                name += "_"
            return name

        for col_name in grouping:
            if not col_name or not col_name.strip():
                continue
            # 그룹 축은 group_value 로 값이 그대로 나간다 — 해석 전에 경로 정책을 지난다.
            self._authorize(col_name, "grouping")

            # 투영 라벨(project())·SQL 로 내려간 vc 는 모델 속성이 아니다 —
            # 이미 해석돼 서브쿼리에 실릴 표현식이므로 경로 해석을 건너뛴다.
            projected = self.extras.get(col_name)
            if projected is not None and col_name in transforms:
                label = free_label(f"{col_name}__by", col_name)
                expr = transform_expr(
                    col_name, projected, transforms[col_name]
                )
                group_labels.append(label)
                original_name_map[label] = col_name
                extra_columns.append((expr, label))
                continue
            if projected is not None:
                group_labels.append(col_name)
                original_name_map[col_name] = col_name
                if col_name not in physical_col_names:
                    extra_columns.append((projected, col_name))
                continue

            try:
                column = self._column(col_name)
                if _is_relationship(column):
                    if col_name in transforms:
                        raise unit_mismatch(col_name)
                    raise ValueError("관계 자체로는 그룹할 수 없다 — 관계 대상의 컬럼을 고른다")

                label = free_label(col_name.replace(".", "__"), col_name) if "." in col_name else col_name
                if col_name in transforms:
                    # 변환한 값은 원래 열과 다른 라벨로 싣는다 — 물리 열 라벨과 겹치면 서브쿼리가 원래 값을 쓴다
                    label = free_label(f"{label}__by", col_name)
                    column = transform_expr(
                        col_name, column, transforms[col_name]
                    )

                group_labels.append(label)
                original_name_map[label] = col_name
                if label not in physical_col_names:
                    extra_columns.append((column, label))

            except ValueError as e:
                # 건너뛰면 묶이지 않은 행이 200 으로 나간다 — 해석 못 한 경로로 400
                self.invalid_paths.append(col_name if col_name in transforms else f"{col_name}: {e}")

        return group_labels, original_name_map, extra_columns

    def _build_filtered_subquery(
        self: "QueryBuilder", query: Select, extra_columns: list  # pyright: ignore[reportGeneralTypeIssues]
    ) -> Subquery:
        """필터링된 쿼리를 서브쿼리로 변환 (extra_columns + computed/가상 컬럼 포함).

        **라벨은 서브쿼리 안에서 유일해야 한다.** 같은 이름이 두 번 실리면 SQLAlchemy 가
        익명 라벨로 바꾸며 `InvalidRequestError` 를 낸다. 겹치는 경로가 둘 있다:

        1. 물리 컬럼과 같은 라벨 — `select(Model)` 이 이미 그 이름으로 싣고 있다.
           그래서 `project({"order_quantity": "order_quantity"})` 같은 선언은 no-op 다
           (평범한 컬럼은 애초에 선언할 필요가 없다).
        2. 그룹 축으로 쓰인 파생 컬럼 — 그룹 기계장치가 `extra_columns` 로 한 번,
           `extras` 가 또 한 번 올린다.

        먼저 온 쪽(물리 컬럼 → 그룹 축 → 파생)을 남긴다.
        """
        columns = []
        seen: set[str] = _source_column_names(self.model)
        names = {name.lower() for name in seen}
        # 뒤쪽은 computed_field / SQL 로 내려간 가상 컬럼
        for label, expr in [*((label, expr) for expr, label in extra_columns), *self.extras.items()]:
            if label in seen:
                continue
            seen.add(label)
            # SQLite 는 대소문자만 다른 이름을 같은 열로 읽는다 — SQL 의 이름만 바꾸고 `.c` 의 키는 그대로 둔다
            name = label
            while name.lower() in names:
                name += "_"
            names.add(name.lower())
            column = expr.label(name)
            column.key = label
            columns.append(column)
        subquery = query.add_columns(*columns).subquery()
        for label, column in subquery.c.items():
            # 피벗은 이것을 한 번 더 감싼다 — 열에도 적어야 바깥 `.c` 가 같은 키를 쓴다
            column.key = label
        return subquery

    def _extract_group_sort_info(
        self: "QueryBuilder",
        original_name_map: dict,  # pyright: ignore[reportGeneralTypeIssues]
    ) -> Tuple[dict, list]:
        """요청의 sorting에서 그룹 컬럼 정렬 방향 추출"""
        sorting = self.request.sorting
        original_to_label = {v: k for k, v in original_name_map.items()}

        group_sort_desc = {}
        non_group_sorting = []

        for s in sorting:
            label = original_to_label.get(s.id)
            if label:
                group_sort_desc[label] = s.desc
            else:
                non_group_sorting.append(s)

        return group_sort_desc, non_group_sorting

    # ====================================================================
    # 진입점
    # ====================================================================

    def apply_grouping(
        self: "QueryBuilder",  # pyright: ignore[reportGeneralTypeIssues]
        grouping: Optional[List[str]] = None,
        pagination: Optional[Pagination] = None,
    ) -> "QueryBuilder":
        """
        그룹핑 적용

        groupExpansion이 있으면 해당 path/offset/limit 사용.
        없으면 path=[], offset=0, limit=pageSize로 동작 (초기 로딩).
        """
        grouping = grouping or self.request.grouping
        pagination = pagination or self.request.pagination

        if not grouping:
            return self

        # 컬럼 검증
        group_labels, original_name_map, extra_columns = self._validate_group_columns(grouping)

        if not group_labels:
            logger.warning("유효한 그룹 컬럼이 없음. 일반 모드로 폴백.")
            return self

        # 정렬 방향 추출
        group_sort_desc, _ = self._extract_group_sort_info(original_name_map)

        # expansion 결정: 없으면 기본값 (초기 로딩 = depth 0)
        expansion = self.request.groupExpansion or GroupExpansion(
            path=[], offset=pagination.pageIndex * pagination.pageSize, limit=pagination.pageSize
        )

        # 정렬 · 쪽 · 그룹 문장이 참조한다
        self._group_state = GroupState(
            expansion=expansion,
            labels=group_labels,
            original_name_map=original_name_map,
            sort_desc=group_sort_desc,
            extra_columns=extra_columns,
        )
        logger.debug(f"그룹핑 적용: labels={group_labels}, path_depth={len(expansion.path)}")

        # apply_table_request 를 거치지 않고 바로 부른 경우에도 집계 키는 클라이언트 경로다 —
        # 그룹의 서브쿼리에는 응답에 없는 물리 컬럼까지 실려 있다.
        for key in self.request.aggregation or {}:
            if key not in AGGREGATION_SKIPPED_KEYS and key not in self._aggregation_keys_checked:
                self._authorize(key, "aggregation")
        self._collect_group_path(expansion)
        if self._group_state.mode == "groups":
            self._expand_aggregated_lists()
        return self

    def _expand_aggregated_lists(self: "QueryBuilder") -> None:  # pyright: ignore[reportGeneralTypeIssues]
        """집계가 읽는 목록을 붙인다 — 줄이 없는 주문도 남게 LEFT 로.

        그 목록에 건 필터는 맞는 줄의 값만 더하게도 한다(피벗의 값과 같다). 어느 주문을 셀지는 이미 건 조건이 정하므로
        집계를 더해도 건수가 바뀌지 않는다.
        """
        aggregated = [key for key in self.request.aggregation or {} if "." in key and key not in self.extras]
        before = set(self.joins)
        for key in aggregated:
            self.extras[key] = self._column(key, isouter=True)
        added = [path for path in self._lists() if path not in before]
        if not added or self.invalid_paths:
            return
        self._expanded_paths = (*self._expanded_paths, *aggregated)
        chosen, self.conditions = self.conditions, []
        for batch in (self.request, *self.request.filterStages):
            on_lists = [
                column_filter
                for column_filter in batch.columnFilters
                if any(part.strip().startswith(f"{path}.") for path in added for part in column_filter.id.split(ANY_OF_SEPARATOR))
            ]
            self._collect_filters(batch, on_lists)
        self._line_conditions, self.conditions = self.conditions, chosen

    def _collect_group_path(
        self: "QueryBuilder",  # pyright: ignore[reportGeneralTypeIssues]
        expansion: GroupExpansion,
    ) -> None:
        """펼친 그룹의 조건 — 키마다 "그 값인가" 를 묻는 조건이라 경로 정책을 지난다."""
        for path_item in expansion.path:
            self._authorize(path_item.key, "groupExpansion.path")
            if isinstance(path_item.value, (dict, list, tuple, set)):
                # 그룹 값은 스칼라다 — 그대로 바인딩하면 드라이버 오류(500)였다
                raise HTTPException(status_code=400, detail="groupExpansion.path: 그룹 값은 스칼라여야 한다")
            transform = (self.request.groupingTransforms or {}).get(path_item.key)
            if transform is not None and not path_value_fits(transform, path_item.value):
                # 단위와 타입이 다른 값을 묶으면 PostgreSQL 이 비교에서 500 을 낸다
                raise HTTPException(
                    status_code=400, detail=f"groupExpansion: 묶는 단위에 맞지 않는 경로 값 — '{path_item.key}'"
                )
            try:
                # 묶는 단위를 준 투영 · 가상 열은 그룹 축과 같은 식으로 펼친다
                column = self.extras.get(path_item.key) if transform is not None else None
                if column is None:
                    column = self._column(path_item.key)
                    if _is_relationship(column):
                        raise ValueError("관계 자체로는 그룹할 수 없다 — 관계 대상의 컬럼을 고른다")
                if transform is not None:
                    # 묶는 단위가 있으면 그 단위의 값으로 펼친다 — 빈 그룹은 원래 열이 NULL 인 행이다
                    self.conditions.append(
                        column.is_(None)
                        if path_item.value is None
                        else transform_expr(path_item.key, column, transform)
                        == number_param(path_item.value)
                    )
                    continue
                value = None if path_item.value is None else _path_value(column, path_item.value)
                if value is None and path_item.value is not None:
                    self.conditions.append(false())  # 그 열에 들어갈 수 없는 값의 그룹은 없다
                    continue
                self.conditions.append(column == value)
            except ValueError as e:
                # 건너뛰면 펼치지 않은 그룹의 행까지 200 으로 나간다 — 그룹 축과 같은 400
                self.invalid_paths.append(path_item.key if transform is not None else f"{path_item.key}: {e}")

    # ====================================================================
    # 쿼리 조립
    # ====================================================================

    @property
    def group_expansion_query(self: "QueryBuilder") -> Optional[Select]:  # pyright: ignore[reportGeneralTypeIssues]
        """다음 레벨 그룹 노드(값 · 건수 · 집계)의 문장 — 그룹 노드를 읽는 요청이 아니면 None."""
        gs = self._group_state
        if gs is None or gs.mode != "groups":
            return None
        next_label = gs.labels[len(gs.expansion.path)]

        extras = [(col, label) for col, label in gs.extra_columns if label == next_label] + self._row_keys()
        if self._line_conditions:
            extras.append((and_(*self._line_conditions), ADDED))
        filtered_subquery = self._build_filtered_subquery(self._statement(), extras)
        once = Once(filtered_subquery, [filtered_subquery.c[next_label]])
        sub_col = once.columns[next_label]

        # 정렬 — 빈 그룹(NULL)은 방향과 상관없이 맨 뒤. DB 기본에 맡기면 SQLite 는
        # 오름차순에서 앞, PostgreSQL 은 뒤라 같은 요청의 첫 그룹 페이지가 DB 마다 달랐다.
        # 행 정렬(`SortingMixin._order_of`)과 같은 규칙이다.
        sort_desc = gs.sort_desc.get(next_label, False)
        order = desc(sub_col).nulls_last() if sort_desc else asc(sub_col).nulls_last()

        # 집계 (AggMixin) — 타입 안전 검증 포함
        # 묶는 단위로 묶었으면 원래 열도 이 단계의 집계에서 뺀다 — 클라이언트처럼 묶은 열 자신은 집계하지 않는다
        skipped = {next_label, gs.original_name_map[next_label]}
        agg_exprs = self._build_aggregate_expressions(once, skipped)

        return (
            select(
                sub_col,
                once.count().label("_count"),  # 건수는 표의 행(주문)의 수다
                func.count().over().label("_total"),  # LIMIT 전 전체 그룹 수 (윈도우)
                *agg_exprs,
            )
            .group_by(sub_col)
            .order_by(order)
            .offset(gs.expansion.offset)
            .limit(gs.expansion.limit)
        )

    def _group_count_query(self: "QueryBuilder") -> Select:  # pyright: ignore[reportGeneralTypeIssues]
        """이 단계의 그룹 수 — NULL 그룹 포함. 행이 없는 쪽에서는 `_total` 을 읽을 수 없다."""
        nodes = cast(Select, self.group_expansion_query).order_by(None).offset(None).limit(None)
        return select(func.count()).select_from(nodes.with_only_columns(nodes.selected_columns[0]).subquery())

    # ====================================================================
    # 실행
    # ====================================================================

    def execute_group(
        self: "QueryBuilder",  # pyright: ignore[reportGeneralTypeIssues]
        session,
    ):
        """
        조립된 그룹 쿼리 실행 + 결과 파싱.

        Returns:
            QueryResult | None
            None 이면 그룹 모드가 아님 — 일반 플로우는 execute() 가 잇는다.
        """
        gs = self._group_state
        if gs is None:
            return None
        self._settle()

        from kokotable_server.request import QueryResult

        if gs.mode == "groups":
            group_query = self.group_expansion_query
            if logger.isEnabledFor(logging.DEBUG):
                logger.debug(f"[GroupMixin] groups 쿼리: {group_query.compile(compile_kwargs={'literal_binds': True})}")
            group_rows = session.exec(group_query).all()

            # _total 윈도우 컬럼 = LIMIT 전 전체 그룹 수. 0행이면 fallback count.
            if group_rows:
                total_count = getattr(group_rows[0], "_total", 0)
            else:
                total_count = self.count(session)

            original_name = gs.original_name_map[gs.labels[len(gs.expansion.path)]]
            nodes = []
            for row in group_rows:
                aggregates: dict = {}
                row_keys = getattr(row, "_fields", [])
                for key in row_keys[1:]:  # 첫 칸은 그룹 값이다
                    if key.startswith("_"):
                        continue
                    if "__" not in key:
                        continue
                    col_name, func_name = key.rsplit("__", 1)
                    if col_name not in aggregates:
                        aggregates[col_name] = {}
                    val = getattr(row, key, None)
                    custom = self.group_aggregations.get(func_name)
                    if custom is not None:
                        val = custom.compute(val)
                    if val is not None and isinstance(val, Decimal):
                        val = float(val)
                    aggregates[col_name][func_name] = val

                nodes.append(
                    GroupNode(
                        group_key=original_name,
                        group_value=row[0],  # 이름으로 읽으면 `t` 같은 열이 Row 의 속성과 겹친다
                        count=getattr(row, "_count", 0),
                        aggregates=aggregates,
                    )
                )

            # computed_field collapse: components → list(tuple) or dict
            # 주의: 이 블록은 1회만 실행되어야 한다. 두 번 실행하면 첫 실행에서
            # pop된 component를 다시 읽어 virtual field 값이 전부 None으로 덮인다.
            virtual_agg_map = self._virtual_agg_map
            if virtual_agg_map:
                for node in nodes:
                    for virtual_field, info in virtual_agg_map.items():
                        components = info["components"]
                        fns = info["fns"]
                        result_type = info.get("result_type", "list")
                        for fn in fns:
                            if result_type == "dict":
                                keys = info["keys"]
                                value = {k: node.aggregates.get(comp, {}).get(fn) for k, comp in zip(keys, components)}
                            else:
                                value = [node.aggregates.get(comp, {}).get(fn) for comp in components]
                            for comp in components:
                                node.aggregates.pop(comp, None)
                            node.aggregates.setdefault(virtual_field, {})[fn] = value

            return QueryResult(
                total_count=total_count,
                groups=GroupsResult(nodes=nodes),
            )

        else:
            return self._execute_rows(session)
