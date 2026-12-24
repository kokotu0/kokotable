"""
SortingMixin - 정렬 관련 메서드

QueryBuilder에서 정렬을 추가하고 적용하는 기능을 담당합니다.
가상 컬럼 매핑, 중첩 경로 JOIN을 포함합니다.
"""

from __future__ import annotations

import logging
from typing import TYPE_CHECKING, Optional

from sqlalchemy import UnaryExpression, asc, desc

from ..request import GroupState
from .filters.column import ANY_OF_SEPARATOR
from .scope import attribute_kind

if TYPE_CHECKING:
    from .builder import QueryBuilder

logger = logging.getLogger(__name__)


class SortingMixin:
    """정렬 관련 메서드"""

    def add_sorting(self: QueryBuilder, column_path: str, descending: bool = False) -> QueryBuilder:
        """TableRequest에 정렬 추가 (중복 가능) — 서버 코드의 정렬이라 경로 정책을 거치지 않는다."""
        from ..request import Sorting

        server_sort = Sorting(id=column_path, desc=descending)
        self.request.sorting.append(server_sort)
        self._trusted_sorts.append(server_sort)
        logger.debug(f"정렬 추가: {column_path} ({'내림차순' if descending else '오름차순'})")
        return self

    def apply_sorting(self: "QueryBuilder") -> "QueryBuilder":  # pyright: ignore[reportGeneralTypeIssues]
        """TableRequest의 정렬을 차례 목록에 싣는다 - _group_state 참조"""
        group_state: Optional[GroupState] = self._group_state

        # groups 모드의 차례는 그룹 문장이 스스로 정한다 (rows 모드는 통과)
        if group_state and group_state.mode == "groups":
            return self

        for sort in self.request.sorting or ():
            trusted = any(sort is server_sort for server_sort in self._trusted_sorts)
            order = self._order_of(sort.id, sort.desc, sort.key, trusted=trusted)
            if order is not None:
                self.order.append(order)
        # 정렬이 없으면 이것이 곧 최신순이다. 있으면 끝에 붙어 동점의 순서를 정한다 — 그룹 말단 행의 쪽,
        # 클라이언트 모드(같은 기본 차례로 받은 행의 안정 정렬)와 같은 순서가 된다
        self.order.extend(self._default_order())
        return self

    def _default_order(self: QueryBuilder) -> list:
        """기본 정렬 — `idx` 컬럼이 있을 때만 그 내림차순. 모델이든 selectable(subquery/CTE)이든 같다.
        앱이 `select(모델)` 로 준 표는 그 `select` 의 차례, 그다음 기본 키의 내림차순이다.

        `idx` 가 없는 소스도 있다. 없으면 정렬을 걸지 않는다: 여기서
        AttributeError 로 죽는 것(500)보다, 요청이 정렬을 안 준 그대로 두는 편이 정직하다.
        """
        if self._root:
            return [*self.base_order, *(desc(getattr(self.model, name)) for name in self._root.key)]
        columns = getattr(self.model, "c", None)
        if columns is not None:
            return [desc(columns["idx"])] if "idx" in columns else []
        return [desc(self.model.idx)] if attribute_kind(self.model, "idx") == "column" else []

    def _order_of(
        self: QueryBuilder,
        column_path: str,
        descending: bool = False,
        key: Optional[str] = None,
        trusted: bool = False,
    ) -> Optional[UnaryExpression]:
        """정렬 하나의 차례. 해석하지 못한 경로는 `invalid_paths` 에 남기고 None 이다.

        `id`·`key` 모두 클라이언트 경로라 **해석 전에** 경로 정책을 지난다. `key` 가
        허용되지 않으면 무시하지 않고 400 이다 — 조용히 id 로 바꾸면 "그 컬럼이 있는가" 가
        응답 차이로 샌다.
        """
        if not trusted and key:
            self._authorize(key, "sorting.key")
        try:
            # 여러 컬럼을 함께 보는 필터(`a|b|c`)의 id 로 정렬이 들어오면 **첫 경로**로 읽는다.
            # 그 칸의 대표값이 첫 경로이기 때문이다(발송처 = 업체명·연락처·주소 → 업체명).
            # 정렬은 OR 로 묶을 수 없으니 여기서 하나를 고르는 것이 유일한 뜻이다 —
            # 화면이 정렬 펼치기(프론트 `setSort({ expandsTo })`)를 빠뜨려도 400 이 아니라
            # 상식대로 정렬된다.
            if ANY_OF_SEPARATOR in column_path:
                head = next((part.strip() for part in column_path.split(ANY_OF_SEPARATOR) if part.strip()), "")
                logger.debug(f"다중 경로 정렬: {column_path} -> {head}")
                column_path = head

            # key가 있으면 실제 정렬 컬럼으로 대체 (가상 컬럼 지원) — 매핑된 속성일 때만
            if key and attribute_kind(self.model, key) is not None:
                logger.debug(f"가상 컬럼 매핑: {column_path} -> {key}")
                column_path = key

            if not trusted:
                self._authorize(column_path, "sorting")

            # 경로 분석
            path_info = self.column_inspector.analyze_path(column_path)

            # 관계 컬럼은 정렬할 수 없음
            if path_info.column_type == "relation":
                raise ValueError(f"관계 컬럼 {column_path}는 정렬할 수 없습니다.")
            # 1:N 관계의 열 — JOIN 하면 부모 행이 자식 수만큼 겹친다(Node · Rust 와 같은 400)
            if path_info.crosses_to_many:
                raise ValueError("1:N 관계의 열로는 정렬할 수 없다")

            column = self._column(column_path)
            # 빈 값은 항상 뒤로 — PostgreSQL 기본은 내림차순에서 NULL 이 앞이라
            # "최신순" 을 눌렀는데 값 없는 행이 첫 페이지를 채운다.
            return (desc(column) if descending else asc(column)).nulls_last()

        except (ValueError, AttributeError) as e:
            error_msg = f"정렬 경로 오류 - {column_path}: {str(e)}"
            self.invalid_paths.append(error_msg)
            logger.error(f"  ✗ {error_msg}")
            return None
