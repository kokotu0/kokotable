"""
GroupMixin - 그룹 레벨 페이지네이션 Mixin

MRT의 grouping 상태를 받아 서버사이드 그룹 페이지네이션을 처리합니다.
집계 로직은 AggMixin(aggregate.py)으로 분리되어 있습니다.

흐름:
  apply_grouping()
    1. 컬럼 검증 + 서브쿼리 생성
    2. path 조건 필터 (expansion인 경우)
    3. depth 판단:
       - depth < grouping 깊이 -> 그룹 노드 쿼리 (GROUP BY + 집계)
       - depth == grouping 깊이 -> 말단 행 쿼리

  execute_group(session)
    - groups 모드 -> 쿼리 실행 + GroupNode 파싱
    - rows 모드  -> 쿼리 실행 + raw rows 반환

groupExpansion이 없으면 path=[], offset=0, limit=pageSize로 동작합니다.
"""

from __future__ import annotations

import logging
from datetime import date, datetime
from decimal import Decimal
from typing import TYPE_CHECKING, List, Optional, Tuple, cast

from sqlalchemy import asc, desc, false, func
from sqlalchemy.orm import RelationshipProperty
from sqlmodel import select
from sqlmodel.sql._expression_select_cls import SelectOfScalar

if TYPE_CHECKING:
    from koko_table_server.query.builder import QueryBuilder

from koko_table_server.errors import HTTPException
from koko_table_server.request import GroupExpansion, GroupState, Pagination
from koko_table_server.serialize import GroupNode, GroupsResult

from ..filters.coerce import UTC_DATETIME, coerce_value, datetime_param, is_number_type, number_param, python_type
from ..filters.column import _coerce_enum_filter_value
from .aggregate import AggMixin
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


class GroupMixin(AggMixin):
    """그룹 레벨 페이지네이션 Mixin (QueryBuilder에 상속)"""

    # ====================================================================
    # 공통 유틸
    # ====================================================================

    def _validate_group_columns(
        self: "QueryBuilder",
        grouping: List[str],  # pyright: ignore[reportGeneralTypeIssues]
    ) -> Tuple[List[str], dict, list, dict]:
        """
        그룹 컬럼 유효성 검증 + PathResolver로 경로 해석

        Returns:
            (group_labels, original_name_map, extra_columns, column_elements)
        """
        physical_col_names = _source_column_names(self.model)
        transforms = self.request.groupingTransforms or {}
        for key in transforms:
            if key not in grouping:
                raise HTTPException(status_code=400, detail=f"groupingTransforms: 묶지 않는 열 — '{key}'")

        group_labels: List[str] = []
        original_name_map: dict = {}
        extra_columns: list = []
        column_elements: dict = {}
        taken = physical_col_names | set(self._extra_computed_cols)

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
            projected = self._extra_computed_cols.get(col_name)
            if projected is not None and col_name in transforms:
                label = free_label(f"{col_name}__by", col_name)
                expr = transform_expr(
                    col_name, projected, transforms[col_name]
                )
                group_labels.append(label)
                original_name_map[label] = col_name
                column_elements[label] = expr
                extra_columns.append((expr, label))
                continue
            if projected is not None:
                group_labels.append(col_name)
                original_name_map[col_name] = col_name
                column_elements[col_name] = projected
                if col_name not in physical_col_names:
                    extra_columns.append((projected, col_name))
                continue

            try:
                column, aliases_needed = self.path_resolver.resolve_nested_path(col_name)
                if _is_relationship(column):
                    if col_name in transforms:
                        raise unit_mismatch(col_name)
                    raise ValueError("관계 자체로는 그룹할 수 없다 — 관계 대상의 컬럼을 고른다")

                self._join_aliases(aliases_needed)
                self._join_server_path(col_name)

                label = free_label(col_name.replace(".", "__"), col_name) if "." in col_name else col_name
                if col_name in transforms:
                    # 변환한 값은 원래 열과 다른 라벨로 싣는다 — 물리 열 라벨과 겹치면 서브쿼리가 원래 값을 쓴다
                    label = free_label(f"{label}__by", col_name)
                    column = transform_expr(
                        col_name, column, transforms[col_name]
                    )

                group_labels.append(label)
                original_name_map[label] = col_name
                column_elements[label] = column

                if label not in physical_col_names:
                    extra_columns.append((column, label))

            except ValueError as e:
                # 건너뛰면 묶이지 않은 행이 200 으로 나간다 — 해석 못 한 경로로 400
                self.invalid_paths.append(col_name if col_name in transforms else f"{col_name}: {e}")

        return group_labels, original_name_map, extra_columns, column_elements

    def _build_filtered_subquery(self: "QueryBuilder", extra_columns: list):  # pyright: ignore[reportGeneralTypeIssues]
        """필터링된 쿼리를 서브쿼리로 변환 (extra_columns + computed/가상 컬럼 포함).

        **라벨은 서브쿼리 안에서 유일해야 한다.** 같은 이름이 두 번 실리면 SQLAlchemy 가
        익명 라벨로 바꾸며 `InvalidRequestError` 를 낸다. 겹치는 경로가 둘 있다:

        1. 물리 컬럼과 같은 라벨 — `select(Model)` 이 이미 그 이름으로 싣고 있다.
           그래서 `project({"order_quantity": "order_quantity"})` 같은 선언은 no-op 다
           (평범한 컬럼은 애초에 선언할 필요가 없다).
        2. 그룹 축으로 쓰인 파생 컬럼 — 그룹 기계장치가 `extra_columns` 로 한 번,
           `_extra_computed_cols` 가 또 한 번 올린다.

        먼저 온 쪽(물리 컬럼 → 그룹 축 → 파생)을 남긴다.
        """
        base_query = self.query
        seen: set[str] = _source_column_names(self.model)
        names = {name.lower() for name in seen}
        # 뒤쪽은 computed_field / SQL 로 내려간 가상 컬럼
        for label, expr in [*((label, expr) for expr, label in extra_columns), *self._extra_computed_cols.items()]:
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
            base_query = base_query.add_columns(column)
        subquery = base_query.subquery()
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
        group_labels, original_name_map, extra_columns, column_elements = self._validate_group_columns(grouping)

        if not group_labels:
            logger.warning("유효한 그룹 컬럼이 없음. 일반 모드로 폴백.")
            return self

        # 정렬 방향 추출
        group_sort_desc, _ = self._extract_group_sort_info(original_name_map)

        # expansion 결정: 없으면 기본값 (초기 로딩 = depth 0)
        expansion = self.request.groupExpansion or GroupExpansion(
            path=[], offset=pagination.pageIndex * pagination.pageSize, limit=pagination.pageSize
        )

        # _group_state 저장 (SortingMixin/PaginationMixin이 참조)
        self._group_state = GroupState(
            mode="groups",  # _build_group_query에서 "rows"로 변경될 수 있음
            labels=group_labels,
            original_name_map=original_name_map,
            column_elements=column_elements,
            sort_desc=group_sort_desc,
            extra_columns=extra_columns,
        )

        logger.debug(f"그룹핑 적용: labels={group_labels}, path_depth={len(expansion.path)}")

        self._build_group_query(expansion)

        # mode 동기화: _build_group_query에서 결정된 mode를 반영
        self._group_state.mode = self.group_expansion_meta["mode"]  # type: ignore[index]

        return self

    # ====================================================================
    # 쿼리 조립
    # ====================================================================

    def _build_group_query(
        self: "QueryBuilder",  # pyright: ignore[reportGeneralTypeIssues]
        expansion: GroupExpansion,
    ) -> SelectOfScalar | None:
        """
        그룹 쿼리 조립

        depth < grouping 깊이 -> 다음 레벨 그룹 노드 (GROUP BY + AggMixin 집계)
        depth == grouping 깊이 -> 말단 행 데이터 (집계 불필요)
        """
        gs = cast(GroupState, self._group_state)
        current_depth = len(expansion.path)

        # path 조건으로 데이터 필터링 — 키마다 "그 값인가" 를 묻는 조건이라 경로 정책을 지난다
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
                column = self._extra_computed_cols.get(path_item.key) if transform is not None else None
                if column is None:
                    column, aliases_needed = self.path_resolver.resolve_nested_path(path_item.key)
                    if _is_relationship(column):
                        raise ValueError("관계 자체는 그룹 경로가 될 수 없다")
                    self._join_aliases(aliases_needed)
                    self._join_server_path(path_item.key)
                if transform is not None:
                    # 묶는 단위가 있으면 그 단위의 값으로 펼친다 — 빈 그룹은 원래 열이 NULL 인 행이다
                    self.query = self.query.where(
                        column.is_(None)
                        if path_item.value is None
                        else transform_expr(path_item.key, column, transform)
                        == number_param(path_item.value)
                    )
                    continue
                # 응답의 group_value 는 enum 의 **값**으로 직렬화돼 돌아온다 — 필터와 같은
                # 저장형 정규화를 거쳐야 이름 저장 컬럼에서도 경로가 맞는다.
                value = _coerce_enum_filter_value(column, path_item.value)
                # 응답의 ISO 문자열을 열 타입에 맞춰 묶어야 SQLite 에 저장한 공백 구분 시각과도 일치한다.
                if isinstance(value, str):
                    try:
                        if python_type(column) is datetime:
                            value = datetime.fromisoformat(value)
                            if value.tzinfo is None or isinstance(column.type, UTC_DATETIME):
                                value = datetime_param(column, value)
                        elif python_type(column) is date:
                            value = date.fromisoformat(value)
                    except ValueError as exc:
                        raise HTTPException(status_code=400, detail="그룹 날짜를 해석할 수 없습니다.") from exc
                # Decimal 의 그룹 값은 글자('5.00')로 나갔다가 그대로 돌아온다
                if value is not None and (is_number_type(python_type(column)) or python_type(column) in (bool, str)):
                    try:
                        value = coerce_value(column, value)
                    except ValueError:
                        value = None
                    if value is None:
                        # 그 열에 들어갈 수 없는 값의 그룹은 없다
                        self.query = self.query.where(false())
                        continue
                self.query = self.query.where(column == value)
            except ValueError as e:
                if transform is not None:
                    self.invalid_paths.append(path_item.key)
                    continue
                logger.warning(f"path 컬럼 '{path_item.key}'이 모델에 없음: {e}. 건너뜀.")

        if current_depth < len(gs.labels):
            # -- 그룹 노드: 다음 레벨 컬럼의 고유값 + 집계 --
            next_label = gs.labels[current_depth]

            relevant_extras = [(col, label) for col, label in gs.extra_columns if label == next_label]
            filtered_subquery = self._build_filtered_subquery(relevant_extras)
            sub_col = filtered_subquery.c[next_label]

            # 정렬 — 빈 그룹(NULL)은 방향과 상관없이 맨 뒤. DB 기본에 맡기면 SQLite 는
            # 오름차순에서 앞, PostgreSQL 은 뒤라 같은 요청의 첫 그룹 페이지가 DB 마다 달랐다.
            # 행 정렬(`SortingMixin._apply_sorting`)과 같은 규칙이다.
            sort_desc = gs.sort_desc.get(next_label, False)
            order = desc(sub_col).nulls_last() if sort_desc else asc(sub_col).nulls_last()

            # 집계 (AggMixin) — 타입 안전 검증 포함
            # 묶는 단위로 묶었으면 원래 열도 이 단계의 집계에서 뺀다 — 클라이언트처럼 묶은 열 자신은 집계하지 않는다
            skipped = {next_label, gs.original_name_map[next_label]}
            agg_exprs = self._build_aggregate_expressions(filtered_subquery, skipped)

            self.group_expansion_query: SelectOfScalar = (
                select(
                    sub_col,
                    func.count().label("_count"),
                    func.count().over().label("_total"),  # LIMIT 전 전체 그룹 수 (윈도우)
                    *agg_exprs,
                )
                .group_by(sub_col)
                .order_by(order)
                .offset(expansion.offset)
                .limit(expansion.limit)
            )

            # fallback count (0행 응답 시): NULL 그룹 포함 고유 그룹 수
            self.row_count_query = select(func.count()).select_from(select(sub_col).group_by(sub_col).subquery())

            self.group_expansion_meta = {
                "mode": "groups",
                "group_col_name": next_label,
                "original_name": gs.original_name_map.get(next_label, next_label),
                "offset": expansion.offset,
                "limit": expansion.limit,
            }
            return self.group_expansion_query

        else:
            # -- 말단: 필터된 행 데이터 (집계 불필요) --
            # sorting/pagination은 파이프라인에서 처리
            self.group_expansion_meta = {
                "mode": "rows",
                "offset": expansion.offset,
                "limit": expansion.limit,
            }
            return self.query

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
        meta = self.group_expansion_meta
        if meta is None:
            return None

        from koko_table_server.request import QueryResult

        if meta["mode"] == "groups":
            if logger.isEnabledFor(logging.DEBUG):
                logger.debug(
                    f"[GroupMixin] groups 쿼리: "
                    f"{self.group_expansion_query.compile(compile_kwargs={'literal_binds': True})}"  # pyright: ignore[reportOptionalMemberAccess]
                )
            group_rows = session.exec(self.group_expansion_query).all()

            # _total 윈도우 컬럼 = LIMIT 전 전체 그룹 수. 0행이면 fallback count.
            if group_rows:
                total_count = getattr(group_rows[0], "_total", 0)
            else:
                total_count = session.exec(self.row_count_query).one()

            original_name = meta["original_name"]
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
            # mode == "rows": 말단 레벨
            total_count = self.count(session)
            query = self.build()
            if logger.isEnabledFor(logging.DEBUG):
                logger.debug(f"[GroupMixin] rows 쿼리: {query.compile(compile_kwargs={'literal_binds': True})}")
            rows = session.exec(query).all()

            return QueryResult(
                total_count=total_count,
                rows=rows,
            )
