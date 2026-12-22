"""
GlobalFilterMixin - 전역 필터링 관련 메서드

QueryBuilder에서 전역 필터(글로벌 검색)를 설정하고 적용하는 기능을 담당합니다.
명시적 컬럼 지정 모드와 자동탐색 모드를 지원합니다.
"""

from __future__ import annotations

import enum as py_enum
import logging
from typing import TYPE_CHECKING, List, Optional

from sqlalchemy import and_, or_
from sqlalchemy.inspection import inspect

from ...request import FILTER_OPERATOR, FilterFns
from ..scope import attribute_kind, relationship_property
from .text import LIKE_ESCAPE, column_text_no_space, escape_like, normalize_search_text

if TYPE_CHECKING:
    from ..builder import QueryBuilder

logger = logging.getLogger(__name__)


class GlobalFilterMixin:
    """전역 필터 관련 메서드"""

    def set_global_filter(
        self: QueryBuilder,
        global_filter: str,
        filter_fn: FilterFns = "contains",  # pyright: ignore[reportGeneralTypeIssues]
    ) -> QueryBuilder:
        """TableRequest의 전역 필터를 설정 (기존 값 대체)"""
        FILTER_OPERATOR.validate_python(filter_fn)
        self.request.globalFilter = global_filter
        self.request.globalfilterFns = filter_fn
        logger.debug(f"전역 필터 설정: '{global_filter}' ({filter_fn})")
        return self

    def _apply_global_filter(
        self: QueryBuilder,
        global_filter: str,
        filter_fn: FilterFns = "fuzzy",  # pyright: ignore[reportGeneralTypeIssues]
        columns: Optional[List[str]] = None,
    ) -> QueryBuilder:
        """
        Query에 전역 필터를 직접 적용 (내부용)

        Args:
            global_filter: 검색어
            filter_fn: 필터 함수
            columns: 검색 대상 컬럼 경로 목록.
                     None이면 자동탐색 (텍스트 컬럼과 관계 경로)
                     예: ["name", "code", "supplier.name"]
        """
        if not global_filter:
            return self

        logger.debug(f"전역 필터 적용: '{global_filter}' ({filter_fn})")

        needle = normalize_search_text(global_filter)
        if not needle:
            return self

        # 프론트가 보낸 대상 열 — 서버가 허용한 열(선언 목록 또는 자동 탐색 경계)과 겹치는 것만 본다.
        # 허용 밖 이름은 조용히 버린다: 오류로 알리면 숨은 열이 있는지 떠보는 통로가 된다.
        requested = list(dict.fromkeys(self.request.globalFilterFields)) if self.request.globalFilterFields is not None else None
        if columns is not None:
            if requested is not None:
                allowed = set(columns)
                columns = [path for path in requested if path in allowed]
            conditions, joins, searched = self._collect_explicit_columns(needle, columns)
        else:
            conditions, joins, searched = self._collect_auto_columns(needle, only=None if requested is None else set(requested))
        if requested is not None:
            self.global_filter_searched = [path for path in requested if path in searched]

        # JOIN 적용
        for join_key, join_fn in joins.items():
            if join_key not in self.applied_joins:
                join_fn()
                self.applied_joins.add(join_key)

        if conditions:
            self.query = self.query.where(or_(*conditions))
            logger.debug(f"  [OK] {len(conditions)}개 조건에 전역 필터 적용")
        else:
            logger.debug("  [SKIP] 적용 가능한 컬럼이 없음")

        return self

    def _add_text_conditions(
        self: "QueryBuilder",
        column,
        needle: str,
    ) -> List:
        """텍스트 컬럼: 검색어·컬럼 값 모두 공백 제거 후 부분 일치 (`%`·`_` 는 글자 그대로)."""
        if not needle:
            return []
        return [column_text_no_space(column).ilike(f"%{escape_like(needle)}%", escape=LIKE_ESCAPE)]

    def _add_enum_conditions(
        self: "QueryBuilder",
        column,
        needle: str,
        enum_type: type[py_enum.Enum],  # pyright: ignore[reportGeneralTypeIssues]
    ) -> List:
        """Enum 컬럼: value(한글)로 검색 → 매칭되는 key(DB 저장값)로 equals 조건 생성."""
        conditions = []
        for member in enum_type:
            member_value = normalize_search_text(str(member.value))
            if needle in member_value or member_value in needle:
                conditions.append(column == member)
        return conditions

    def _collect_explicit_columns(
        self: "QueryBuilder",
        needle: str,
        columns: List[str],  # pyright: ignore[reportGeneralTypeIssues]
    ) -> tuple:
        """명시적으로 지정된 컬럼 경로에서 조건 수집

        컬럼 목록은 서버 설정이다 — 경로 정책 안인지는 `apply_table_request` 가 먼저 본다
        (`_check_global_filter_columns`, 밖이면 설정 오류).
        """
        conditions = []
        joins = {}  # {join_key: join_fn}
        searched = set()

        for col_path in columns:
            try:
                # 1:N 을 지나는 경로는 JOIN 이 아니라 EXISTS 다 — JOIN 은 자식 수만큼 부모 행을
                # 복제해 목록과 count 가 함께 부푼다.
                to_many = self._to_many_exists_condition(col_path, lambda col: self._add_text_conditions(col, needle))
                if to_many is not None:
                    conditions.append(to_many)
                    searched.add(col_path)
                    logger.debug(f"  명시적 컬럼 '{col_path}' EXISTS 검색 추가 (1:N 경로)")
                    continue

                column, aliases_needed = self.path_resolver.resolve_nested_path(col_path)

                # 중첩 경로인 경우 JOIN 등록 (LEFT — 검색은 행을 지우는 조인이 아니다)
                for needed in aliases_needed:
                    jk = f"global_filter_{needed[2]}"
                    if jk not in joins:
                        joins[jk] = lambda needed=needed: self._join_aliases([needed], key_prefix="global_filter_")

                conditions.extend(self._add_text_conditions(column, needle))
                searched.add(col_path)
                logger.debug(f"  명시적 컬럼 '{col_path}' 검색 추가")
            except Exception as e:
                logger.debug(f"  명시적 컬럼 '{col_path}' 처리 중 오류: {e}")
                continue

        return conditions, joins, searched

    def _to_many_exists_condition(
        self: "QueryBuilder",
        col_path: str,
        conditions_for,
        *,
        expanded: tuple[str, ...] = (),
    ):
        """펼치지 않은 1:N 관계가 있으면 `rel.any(...)`/`rel.has(...)` 로 접은 EXISTS 조건.

        1:N 이 없으면 None — 그 경로는 기존대로 JOIN 으로 간다. 관계가 아니거나 없는
        속성이면 ValueError 를 그대로 올려 호출자가 건너뛰게 둔다. 1:N hop 은 soft delete 된
        자식을 세지 않는다 (`_live_criteria`).
        """
        parts = col_path.split(".")
        if len(parts) < 2:
            return None
        hops = []
        model = self.model
        for i, part in enumerate(parts[:-1]):
            prop = relationship_property(model, part)
            if prop is None:
                raise ValueError(f"관계 '{part}'가 모델 '{getattr(model, '__name__', model)}'에 존재하지 않습니다")
            target = prop.mapper.class_
            join_path = ".".join(parts[: i + 1])
            if prop.uselist and any(p.startswith(join_path + ".") for p in expanded):
                # 묶기·피벗이 펼친 자식은 그 행 자체를 거른다. 그 아래의 EXISTS 도 이 행에 연결한다.
                hops.clear()
            else:
                attr = getattr(model, part)
                if i and not hops:
                    attr, joins = self.path_resolver.resolve_nested_path(join_path)
                    self._join_aliases(joins)
                live = self._live_criteria(prop, target, join_path)
                hops.append((attr, bool(prop.uselist), live))
            model = target
        if not any(uselist for _, uselist, _ in hops):
            return None
        if attribute_kind(model, parts[-1]) not in ("column", "hybrid"):
            raise ValueError(f"속성 '{parts[-1]}'가 모델 '{model.__name__}'에 존재하지 않습니다")
        final = getattr(model, parts[-1])
        inner = conditions_for(final)
        if not inner:
            return None
        condition = or_(*inner) if len(inner) > 1 else inner[0]
        # 안쪽부터 감싼다 — `a.any(b.has(cond))`
        for attr, uselist, live in reversed(hops):
            if uselist:
                condition = attr.any(and_(condition, live) if live is not None else condition)
            else:
                condition = attr.has(condition)
        return condition

    def _collect_auto_columns(
        self: "QueryBuilder",
        needle: str,  # pyright: ignore[reportGeneralTypeIssues]
        only: Optional[set] = None,
    ) -> tuple:
        """자동탐색으로 검색 가능한 컬럼에서 조건 수집

        1. 현재 모델의 텍스트 컬럼 직접 검색
        2. FK가 있으면 대상 테이블의 텍스트 컬럼을 LEFT JOIN으로 검색

        **경로 정책 안의 컬럼만** 훑는다. 전역검색은 검색어로 행을 거르는 조건이라, 허용 밖
        컬럼(비밀번호 해시·내부 메모)이 섞이면 검색어가 그 값을 캐는 오라클이 된다. FK 대상
        컬럼은 그 FK 를 쓰는 N:1 관계 경로(`supplier.name`)가 허용될 때만이고, 그런 관계가
        없으면 `ALLOW_ALL_PATHS` 일 때만이다.

        `only` 를 주면(요청의 `globalFilterFields`) 위 경계 안에서 그 경로만 본다 — 이름 없는
        FK 대상(관계가 없는 FK)은 프론트가 이름 댈 수 없으므로 빠진다.
        """
        conditions = []
        joins = {}  # {join_key: join_fn}
        searched = set()

        from koko_table_server.query.scope import PathInfo
        from sqlalchemy.orm import aliased

        policy = self._policy()

        for column in inspect(self.model).columns:
            try:
                column_type_str = str(column.type).lower()
                is_searchable_text = any(t in column_type_str for t in ["varchar", "text", "string", "char", "enum"])
                path_info = PathInfo(
                    column.name,
                    self.column_inspector._get_sqlalchemy_column_type(column),
                )

                # Python Enum 컬럼: value(한글)로 검색 → key로 매칭
                col_type = column.type
                if not policy.allows(column.name) or (only is not None and column.name not in only):
                    pass  # 컬럼 자체는 허용 밖(또는 요청 목록 밖) — FK 대상 탐색만 아래에서 본다
                elif hasattr(col_type, "enum_class") and col_type.enum_class is not None:
                    model_col = getattr(self.model, column.name)
                    conditions.extend(self._add_enum_conditions(model_col, needle, col_type.enum_class))
                    searched.add(column.name)
                    logger.debug(f"  Enum 컬럼 '{column.name}' value 검색 추가")
                # 텍스트 컬럼 직접 검색
                elif is_searchable_text or path_info.column_type in ["text"]:
                    model_col = getattr(self.model, column.name)
                    conditions.extend(self._add_text_conditions(model_col, needle))
                    searched.add(column.name)
                    logger.debug(f"  텍스트 컬럼 '{column.name}' 검색 추가")

                # FK → 대상 테이블의 텍스트 컬럼 JOIN 검색
                if column.foreign_keys:
                    for fk in column.foreign_keys:
                        try:
                            target_table = fk.column.table
                            target_col_name = fk.column.name

                            # FK 대상의 매핑된 클래스 찾기
                            mapped_class = None
                            for mapper in inspect(self.model).registry.mappers:
                                if mapper.local_table is target_table:
                                    mapped_class = mapper.class_
                                    break

                            if not mapped_class:
                                continue

                            # 이 FK 를 쓰는 N:1 관계 — 대상 컬럼의 허용 여부를 그 경로로 묻는다
                            relation_name = self._relationship_for_fk(column, target_table)

                            alias_name = f"fk_{column.name}"
                            fk_alias = aliased(mapped_class, name=alias_name)

                            # 대상 모델의 텍스트 컬럼 수집
                            has_searchable = False
                            for fk_col_info in inspect(mapped_class).columns:
                                if relation_name is None:
                                    if not policy.allow_all or only is not None:
                                        continue
                                elif not policy.allows(f"{relation_name}.{fk_col_info.name}"):
                                    continue
                                elif only is not None and f"{relation_name}.{fk_col_info.name}" not in only:
                                    continue
                                fk_col_type = str(fk_col_info.type).lower()
                                if any(t in fk_col_type for t in ["varchar", "text", "string", "char"]):
                                    fk_col = getattr(fk_alias, fk_col_info.name)
                                    conditions.extend(self._add_text_conditions(fk_col, needle))
                                    if relation_name is not None:
                                        searched.add(f"{relation_name}.{fk_col_info.name}")
                                    logger.debug(
                                        f"  FK '{column.name}' -> {mapped_class.__name__}.{fk_col_info.name} 검색 추가"
                                    )
                                    has_searchable = True

                            if has_searchable:
                                jk = f"global_filter_{alias_name}"
                                if jk not in joins:
                                    mc = getattr(self.model, column.name)
                                    joins[jk] = lambda m=mc, a=fk_alias, tcn=target_col_name: setattr(
                                        self, "query", self.query.outerjoin(a, m == getattr(a, tcn))
                                    )
                        except Exception as e:
                            logger.debug(f"  FK '{column.name}' 대상 탐색 실패: {e}")
                            continue
            except Exception as e:
                logger.debug(f"  컬럼 '{column.name}' 처리 중 오류: {e}")
                continue

        return conditions, joins, searched

    def _relationship_for_fk(self: "QueryBuilder", fk_column, target_table) -> Optional[str]:
        """FK 컬럼을 로컬 컬럼으로 쓰고 대상 테이블로 가는 N:1 관계 이름 — 없으면 None."""
        for prop in getattr(inspect(self.model), "relationships", ()):
            if prop.uselist or prop.key.startswith("_"):
                continue
            if prop.mapper.local_table is not target_table:
                continue
            if any(local is fk_column or getattr(local, "key", None) == fk_column.key for local in prop.local_columns):
                return prop.key
        return None
