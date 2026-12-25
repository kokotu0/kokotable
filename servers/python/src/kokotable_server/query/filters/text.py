import re
from typing import Any

from kokotable_server.query.filters.common import BaseFilter
from kokotable_server.request import TEXT_OPERATORS, TextLogicValue, TextOperator
from sqlalchemy import ColumnElement, String, and_, cast, func, or_

# 값을 소비하지 않는 연산자 — 글리프가 와도 파싱하지 않는다
VALUELESS_OPERATORS = ("empty", "notEmpty")
# `empty` 의 값이 이 글자면 방향이 뒤집힌다
FALSE_TEXTS = ("False", "false", "0")

#: LIKE 이스케이프 문자(백슬래시 한 글자). SQLite 에는 기본 이스케이프가 없고 PostgreSQL 은
#: 백슬래시가 기본이라, 명시해야 양쪽이 같은 뜻이 된다 (`ilike(pattern, escape=LIKE_ESCAPE)`).
LIKE_ESCAPE = chr(92)


def escape_like(text: str) -> str:
    """검색어를 LIKE 패턴의 **글자 그대로** 로 — `%`·`_`·이스케이프 문자를 이스케이프한다.

    클라이언트의 contains/startsWith 는 부분 문자열 일치다. 이스케이프하지 않으면 `_` 가
    "아무 한 글자", `%` 가 "아무 문자열" 이 되어 프론트(클라이언트 모드)와 서버의 결과가
    달라지고, 값을 한 글자씩 캐는 오라클의 비용이 크게 줄어든다.
    """
    return (
        text.replace(LIKE_ESCAPE, LIKE_ESCAPE + LIKE_ESCAPE)
        .replace("%", LIKE_ESCAPE + "%")
        .replace("_", LIKE_ESCAPE + "_")
    )


def normalize_search_text(text: str) -> str:
    """검색어 정규화: 모든 공백 제거 + 소문자 (fuzzy / global filter 공통)."""
    if not text:
        return ""
    return re.sub(r"\s+", "", text).lower()


def column_text_no_space(column: ColumnElement) -> ColumnElement:
    """컬럼 값을 소문자 + 공백 제거한 표현식 (PostgreSQL regexp_replace)."""
    return func.lower(func.regexp_replace(cast(column, String), r"\s+", "", "g"))


def create_fuzzy_conditions(column: ColumnElement, search_text: str) -> list:
    """
    Fuzzy 검색: 검색어·컬럼 양쪽 공백을 제거하고 부분 일치.
    예) DB "도 담", 검색 "도담" / "도 담" 모두 매칭.
    """
    needle = normalize_search_text(search_text)
    if not needle:
        return []
    return [column_text_no_space(column).ilike(f"%{escape_like(needle)}%", escape=LIKE_ESCAPE)]


class TextFilter(BaseFilter[TextOperator]):
    """텍스트 필터 구현"""

    def supports_operator(self, operator: str) -> bool:
        return operator in TEXT_OPERATORS

    def apply(self, column: ColumnElement, operator: TextOperator, value: Any) -> ColumnElement:
        """텍스트 필터 적용. 글리프(∨·∧·¬)가 든 str 값만 논리식으로 해석한다."""
        if not isinstance(operator, str) or operator not in TEXT_OPERATORS:
            operator = "contains"  # 기본값

        if isinstance(value, str) and operator not in VALUELESS_OPERATORS:
            logic = TextLogicValue.parse(value)
            if logic is not None:
                conditions = [
                    ~self._apply_term(column, operator, term.text)
                    if term.not_
                    else self._apply_term(column, operator, term.text)
                    for term in logic.terms
                ]
                return or_(*conditions) if logic.op == "or" else and_(*conditions)

        return self._apply_term(column, operator, str(value) if value is not None else "")

    def _apply_term(self, column: ColumnElement, operator: TextOperator, str_value: str) -> ColumnElement:
        """단일 검색어에 대한 조건 생성"""
        column_str = cast(column, String)

        if operator == "equals" or operator == "equals2":
            return column_str == str_value
        elif operator == "notEquals":
            return column_str != str_value
        elif operator == "empty" and str_value not in FALSE_TEXTS:
            # NULL이거나 빈 문자열이거나 공백만 있는 경우
            return or_(column == None, column_str == "", func.trim(column_str) == "")
        elif operator == "notEmpty" or operator == "empty":
            # NULL이 아니고 빈 문자열이 아니고 공백만 있지 않은 경우
            return and_(column != None, column_str != "", func.trim(column_str) != "")
        needle = escape_like(str_value.lower())
        if operator == "contains":
            return func.lower(column_str).ilike(f"%{needle}%", escape=LIKE_ESCAPE)
        elif operator == "notContains":
            return ~func.lower(column_str).ilike(f"%{needle}%", escape=LIKE_ESCAPE)
        elif operator == "startsWith":
            return func.lower(column_str).ilike(f"{needle}%", escape=LIKE_ESCAPE)
        elif operator == "endsWith":
            return func.lower(column_str).ilike(f"%{needle}", escape=LIKE_ESCAPE)
        elif operator == "fuzzy":
            fuzzy_conditions = create_fuzzy_conditions(column, str_value)
            if fuzzy_conditions:
                return or_(*fuzzy_conditions)
            return column_str.ilike(f"%{escape_like(str_value)}%", escape=LIKE_ESCAPE)  # fallback
        else:
            return func.lower(column_str).ilike(f"%{needle}%", escape=LIKE_ESCAPE)  # 기본값
