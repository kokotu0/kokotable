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

        # groups 모드: 내부 쿼리에 이미 포함 (rows 모드는 통과)
        if group_state and group_state.mode == "groups":
            return self

        # rows 모드: expansion의 offset/limit 사용
        if group_state and group_state.mode == "rows":
            meta = getattr(self, "group_expansion_meta", None)
            if meta:
                self._apply_pagination_raw(meta["offset"], meta["limit"])
            return self

        # 일반 모드
        if not self.wants_pagination():
            logger.debug("페이지네이션 생략: pageSize >= PAGE_SIZE_ALL (전체)")
            return self
        self._apply_pagination(
            self.request.pagination.pageIndex,
            self.request.pagination.pageSize,
        )
        return self

    def wants_pagination(self: "QueryBuilder") -> bool:  # pyright: ignore[reportGeneralTypeIssues]
        """요청이 페이지를 자르라고 했는가.

        `pagination` 미지정은 **기본값(pageSize 10)** 이다 — 프론트는 "전체"를
        `pageSize: PAGE_SIZE_ALL` 로 명시해 보낸다. 그 값 이상이면 LIMIT 을 생략한다(LIMIT
        999999 와 같은 결과). `pageSize: 0` 은 LIMIT 0 — 0건 — 이며 "전체"가 아니다.
        """
        return self.request.pagination.pageSize < PAGE_SIZE_ALL

    def _apply_pagination(self: QueryBuilder, page_index: int, page_size: int) -> QueryBuilder:
        """Query에 페이지네이션을 직접 적용 (내부용)"""
        offset = page_index * page_size
        self.query = self.query.offset(offset).limit(page_size)

        logger.debug(f"페이지네이션 적용: 페이지 {page_index}, {page_size}개/페이지 (오프셋: {offset})")
        return self

    def _apply_pagination_raw(self: QueryBuilder, offset: int, limit: int) -> QueryBuilder:
        """Query에 offset/limit을 직접 적용 (groupExpansion용)"""
        self.query = self.query.offset(offset).limit(limit)
        logger.debug(f"페이지네이션 적용 (raw): offset={offset}, limit={limit}")
        return self
