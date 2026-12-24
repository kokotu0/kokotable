"""
PaginationMixin - 페이지네이션 관련 메서드

QueryBuilder에서 페이지네이션을 설정하고 적용하는 기능을 담당합니다.
"""

from __future__ import annotations

import logging
from typing import TYPE_CHECKING, Optional

from ..request import PAGE_SIZE_ALL, GroupState

if TYPE_CHECKING:
    from .builder import QueryBuilder

logger = logging.getLogger(__name__)


class PaginationMixin:
    """페이지네이션 관련 메서드"""

    def set_pagination(self: QueryBuilder, page_index: int, page_size: int) -> QueryBuilder:
        """TableRequest의 페이지네이션을 설정 (기존 값 대체)"""
        self.request.pagination.pageIndex = page_index
        self.request.pagination.pageSize = page_size
        logger.debug(f"페이지네이션 설정: 페이지 {page_index}, {page_size}개/페이지")
        return self

    def apply_pagination(self: "QueryBuilder") -> "QueryBuilder":  # pyright: ignore[reportGeneralTypeIssues]
        """페이지네이션 적용 - _group_state 참조"""
        group_state: Optional[GroupState] = self._group_state

        if group_state is None:
            if self.wants_pagination():
                pagination = self.request.pagination
                self.page = (pagination.pageIndex * pagination.pageSize, pagination.pageSize)
        elif group_state.mode == "rows":
            self.page = (group_state.expansion.offset, group_state.expansion.limit)
        # groups 모드의 쪽은 그룹 문장이 스스로 자른다
        return self

    def wants_pagination(self: "QueryBuilder") -> bool:  # pyright: ignore[reportGeneralTypeIssues]
        """요청이 페이지를 자르라고 했는가.

        `pagination` 미지정은 **기본값(pageSize 10)** 이다 — 프론트는 "전체"를
        `pageSize: PAGE_SIZE_ALL` 로 명시해 보낸다. 그 값 이상이면 LIMIT 을 생략한다(LIMIT
        999999 와 같은 결과). `pageSize: 0` 은 LIMIT 0 — 0건 — 이며 "전체"가 아니다.
        """
        return self.request.pagination.pageSize < PAGE_SIZE_ALL
