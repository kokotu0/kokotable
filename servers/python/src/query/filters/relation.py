import logging
from dataclasses import dataclass, field
from typing import Any, Dict, Generic, List, Literal, Optional, Type, TypeVar

from koko_table_server.query.filters.common import BaseFilter
from koko_table_server.query.filters.text import LIKE_ESCAPE, escape_like
from koko_table_server.query.scope import attribute_kind, relationship_property
from koko_table_server.request import RelationOperator

from .coerce import coerce_value
from sqlalchemy import ColumnElement, String, and_, cast, func, inspect, or_
from sqlmodel import SQLModel
from sqlmodel.sql._expression_select_cls import SelectOfScalar

logger = logging.getLogger(__name__)


def _any(relation: Any, condition: Any = None, live: Any = None) -> ColumnElement:
    """`relation.any(...)` — 1:N 대상의 soft delete 조건(`live`)을 함께 건다.

    N:1 관계에는 `any()` 가 없어(InvalidRequestError → 500) `has()` 로 묻는다.
    """
    parts = [c for c in (condition, live) if c is not None]
    exists = relation.any if getattr(getattr(relation, "property", None), "uselist", True) else relation.has
    if not parts:
        return exists()
    return exists(and_(*parts) if len(parts) > 1 else parts[0])


@dataclass
class RelationCondition:
    """단일 조건"""

    column: str  # 관련 테이블의 컬럼명
    operator: Literal[
        "equals",
        "notEquals",
        "contains",
        "notContains",
        "greaterThan",
        "lessThan",
        "greaterThanOrEqual",
        "lessThanOrEqual",
        "isNull",
    ]
    value: str | int | float | bool | list[str | int | float | bool]

    def __post_init__(self):
        """유효성 검증"""
        if not self.column:
            raise ValueError("관계 필터에서 column은 필수입니다.")


@dataclass
class RelationConditionGroup:
    """조건 그룹 - 같은 row에서 모든 조건을 만족해야 함"""

    conditions: List[RelationCondition] = field(default_factory=list)

    @classmethod
    def from_dict(cls, data: Dict) -> "RelationConditionGroup":
        """Dict에서 그룹 생성 — 형식이 틀리면 ValueError(→ 400). TypeError 로 새면 500 이었다."""
        if not isinstance(data, dict) or not isinstance(data.get("conditions", []), list):
            raise ValueError("관계 필터 그룹 형식이 올바르지 않습니다 (conditions 목록 필요)")
        try:
            conditions = [RelationCondition(**cond) for cond in data.get("conditions", [])]
        except TypeError as e:
            raise ValueError(f"관계 필터 조건 형식이 올바르지 않습니다: {e}") from e
        return cls(conditions=conditions)


@dataclass
class RelationFilterValue:
    """관계 필터 전체 값 - groups 구조"""

    groups: List[RelationConditionGroup] = field(default_factory=list)

    @classmethod
    def from_dict(cls, data: Dict) -> "RelationFilterValue":
        """Dict에서 필터 값 생성"""
        if not isinstance(data.get("groups", []), list):
            raise ValueError("관계 필터 groups 는 목록이어야 합니다")
        groups = [RelationConditionGroup.from_dict(group) for group in data.get("groups", [])]
        return cls(groups=groups)


T = TypeVar("T", bound=SQLModel)


class RelationFilter(BaseFilter[RelationOperator], Generic[T]):
    """1:N 관계 필터링 구현

    새로운 groups 구조:
    {
        "groups": [
            {
                "conditions": [
                    {"column": "name", "operator": "contains", "value": "도담"},
                    {"column": "quantity", "operator": "greaterThan", "value": 10}
                ]
            },
            {
                "conditions": [
                    {"column": "name", "operator": "contains", "value": "정수키트"}
                ]
            }
        ]
    }

    hasAny: 그룹 내 AND, 그룹 간 OR
        - EXISTS(cond1 AND cond2) OR EXISTS(cond3)

    hasAll: 그룹 내 AND, 그룹 간 AND
        - EXISTS(cond1 AND cond2) AND EXISTS(cond3)
    """

    def __init__(
        self,
        model: type[T],
    ):
        self.model = model

    def supports_operator(self, operator: str) -> bool:
        """지원하는 연산자인지 확인"""
        supported_ops = ["hasAny", "hasAll", "hasChild", "hasNotChild"]
        return operator in supported_ops

    def condition_columns(self, value: Any) -> List[str]:
        """조건들이 이름 댄 컬럼(관계 대상 기준) — 경로 허용 검사 대상. 형식이 틀리면 ValueError."""
        if not isinstance(value, dict):
            return []
        return [condition.column for group in self._normalize_value(value).groups for condition in group.conditions]

    def apply(  # type: ignore
        self,
        column: ColumnElement,
        operator: RelationOperator,
        value: Dict,
        current_query: SelectOfScalar[T],
        live: Optional[ColumnElement] = None,
    ) -> SelectOfScalar[T]:
        """관계 필터 적용 - 기존 쿼리에 조건 추가

        `live` 는 자식의 "살아있는 행만" 조건이다 — 모든 EXISTS 에 함께 걸린다.
        hasChild 가 삭제된 자식만 가진 부모를 "자식 있음" 으로 세지 않게.
        """
        logger.debug(f"RelationFilter 적용: operator={operator}")

        related_model = self._get_related_model_from_relationship(
            model=self.model, relationship_attr_name=str(column).split(".")[-1]
        )

        if not related_model:
            raise ValueError(f"관계 속성 {related_model}을 찾을 수 없습니다.")

        # 관계 필터 적용
        if operator == "hasAny":
            logger.debug("hasAny 연산자 적용")
            condition = self._apply_has_any(related_model, column, value, live)
            return current_query.where(condition)
        elif operator == "hasAll":
            logger.debug("hasAll 연산자 적용")
            condition = self._apply_has_all(related_model, column, value, live)
            return current_query.where(condition)
        elif operator == "hasChild":
            logger.debug("hasChild 연산자 적용")
            condition = self._apply_has_child(column, live)
            return current_query.where(condition)
        elif operator == "hasNotChild":
            logger.debug("hasNotChild 연산자 적용")
            condition = self._apply_has_not_child(column, live)
            return current_query.where(condition)
        else:
            raise ValueError(f"지원하지 않는 연산자: {operator}")

    def _get_related_model_from_relationship(self, model: type[T], relationship_attr_name: str) -> Type[T]:
        """관계 속성에서 연결된 모델 클래스를 추출"""

        mapper = inspect(model)
        relationship_prop = mapper.relationships.get(relationship_attr_name)

        if relationship_prop:
            return relationship_prop.mapper.class_
        else:
            raise ValueError(f"관계 속성 {relationship_attr_name}을 찾을 수 없습니다.")

    def _normalize_value(self, value: Dict) -> RelationFilterValue:
        """입력 값을 RelationFilterValue로 정규화"""
        if not isinstance(value, dict):
            # hasChild/hasNotChild 는 값이 true 다 — 조건 없음
            return RelationFilterValue(groups=[])
        if "groups" in value:
            # 새로운 groups 구조
            return RelationFilterValue.from_dict(value)
        else:
            # 빈 필터
            return RelationFilterValue(groups=[])

    def _build_group_condition(
        self,
        related_model: type[T],
        group: RelationConditionGroup,
    ) -> ColumnElement:
        """그룹 내 모든 조건을 AND로 결합한 조건 생성"""
        if not group.conditions:
            # 빈 그룹은 True 반환 (항상 참)
            return True  # type: ignore

        conditions = []
        for condition in group.conditions:
            cond = self._create_condition_for_column(related_model, condition)
            conditions.append(cond)

        return and_(*conditions) if len(conditions) > 1 else conditions[0]

    def _create_condition_for_column(
        self,
        related_model: type[T],
        condition: RelationCondition,
    ) -> ColumnElement:
        """단일 조건에 대한 SQL 조건 생성"""

        if not isinstance(condition.column, str):
            raise ValueError("관계 필터 조건의 column 은 문자열이어야 합니다")
        split_column = condition.column.split(".")

        if len(split_column) == 1:
            # 단일 컬럼인 경우 - related_model의 컬럼 직접 사용 (매핑된 컬럼만 — getattr 에 맡기지 않는다)
            if attribute_kind(related_model, condition.column) not in ("column", "hybrid"):
                raise ValueError(f"관계 필터 조건의 컬럼을 찾을 수 없습니다: {condition.column!r}")
            inner_column = getattr(related_model, condition.column)
            return self._create_operator_condition(inner_column, condition)
        else:
            # 중첩된 관계인 경우
            current_model = related_model
            current_attr = None

            # 관계 경로를 따라가기
            for i, path_part in enumerate(split_column[:-1]):
                relationship = relationship_property(current_model, path_part)
                if relationship is None:
                    raise ValueError(f"관계 필터 조건의 관계를 찾을 수 없습니다: {path_part!r}")
                current_model = relationship.mapper.class_
                # 첫 번째 관계 속성 저장
                if i == 0:
                    current_attr = getattr(related_model, path_part)

            # 최종 컬럼
            final_column_name = split_column[-1]
            if attribute_kind(current_model, final_column_name) not in ("column", "hybrid"):
                raise ValueError(f"관계 필터 조건의 컬럼을 찾을 수 없습니다: {condition.column!r}")
            final_column = getattr(current_model, final_column_name)

            # 중첩된 관계인 경우 has()를 사용하여 올바른 JOIN 조건 생성
            if current_attr is not None:
                # 중첩 관계 - has() 사용하여 중간 테이블 JOIN 조건 포함
                nested_condition = self._create_operator_condition(final_column, condition)
                return current_attr.has(nested_condition)
            else:
                # 중첩 관계 속성을 찾지 못한 경우 - 최종 컬럼으로 직접 조건 생성
                return self._create_operator_condition(final_column, condition)

    def _create_operator_condition(
        self,
        inner_column: ColumnElement,
        condition: RelationCondition,
    ) -> ColumnElement:
        """연산자에 따른 필터 조건 생성"""
        operator = condition.operator
        if operator in ("contains", "notContains"):
            # 부분 일치는 글자로 본다(숫자 칸 포함) — 대소문자를 가리지 않는다
            needle = escape_like(str(condition.value).lower())
            matched = func.lower(cast(inner_column, String)).like(f"%{needle}%", escape=LIKE_ESCAPE)
            return matched if operator == "contains" else ~matched
        if operator == "isNull":
            return inner_column.is_(None) if condition.value is True else inner_column.isnot(None)
        # 비교는 자식 칸의 타입으로 — 글자로 온 숫자 · 날짜, 못 읽으면 400
        value = coerce_value(inner_column, condition.value)
        if operator == "equals":
            return inner_column == value
        elif operator == "notEquals":
            return inner_column != value
        elif operator == "greaterThan":
            return inner_column > value
        elif operator == "lessThan":
            return inner_column < value
        elif operator == "greaterThanOrEqual":
            return inner_column >= value
        elif operator == "lessThanOrEqual":
            return inner_column <= value
        else:
            raise ValueError(f"Unsupported operator: {condition.operator}")

    def _apply_has_any(
        self,
        related_model: type[T],
        column: ColumnElement,
        value: Dict,
        live: Optional[ColumnElement] = None,
    ) -> ColumnElement:
        """hasAny 연산자 적용

        그룹 내 조건: AND (같은 row에서 모두 만족)
        그룹 간 관계: OR (어느 한 그룹이라도 만족하는 자식이 있으면)

        SQL: EXISTS(cond1 AND cond2) OR EXISTS(cond3)
        """
        filter_value = self._normalize_value(value)

        if not filter_value.groups:
            # 빈 필터는 항상 True
            return _any(column, None, live)

        logger.debug(f"hasAny: {len(filter_value.groups)}개 그룹")

        group_exists_conditions = []
        for i, group in enumerate(filter_value.groups):
            if not group.conditions:
                continue

            # 그룹 내 조건들을 AND로 결합
            group_condition = self._build_group_condition(related_model, group)

            # EXISTS (그룹 조건)
            exists_condition = _any(column, group_condition, live)
            group_exists_conditions.append(exists_condition)

            logger.debug(f"  그룹 {i + 1}: {len(group.conditions)}개 조건")

        if not group_exists_conditions:
            # 유효한 그룹이 없으면 자식 존재 여부만 확인
            return _any(column, None, live)

        # 그룹들을 OR로 결합
        return or_(*group_exists_conditions) if len(group_exists_conditions) > 1 else group_exists_conditions[0]

    def _apply_has_all(
        self,
        related_model: type[T],
        column: ColumnElement,
        value: Dict,
        live: Optional[ColumnElement] = None,
    ) -> ColumnElement:
        """hasAll 연산자 적용

        그룹 내 조건: AND (같은 row에서 모두 만족)
        그룹 간 관계: AND (모든 그룹을 각각 만족하는 자식들이 있어야)

        SQL: EXISTS(cond1 AND cond2) AND EXISTS(cond3)
        """
        filter_value = self._normalize_value(value)

        if not filter_value.groups:
            # 빈 필터는 자식 존재 여부만 확인
            return _any(column, None, live)

        logger.debug(f"hasAll: {len(filter_value.groups)}개 그룹")

        group_exists_conditions = [_any(column, None, live)]  # 자식이 존재해야 함

        for i, group in enumerate(filter_value.groups):
            if not group.conditions:
                continue

            # 그룹 내 조건들을 AND로 결합
            group_condition = self._build_group_condition(related_model, group)

            # EXISTS (그룹 조건)
            exists_condition = _any(column, group_condition, live)
            group_exists_conditions.append(exists_condition)

            logger.debug(f"  그룹 {i + 1}: {len(group.conditions)}개 조건")

        # 그룹들을 AND로 결합
        return and_(*group_exists_conditions)

    def _apply_has_child(self, column: ColumnElement, live: Optional[ColumnElement] = None) -> ColumnElement:
        """hasChild 연산자 적용 - (살아있는) 자식이 있는 경우"""
        return _any(column, None, live)

    def _apply_has_not_child(self, column: ColumnElement, live: Optional[ColumnElement] = None) -> ColumnElement:
        """hasNotChild 연산자 적용 - (살아있는) 자식이 없는 경우"""
        return ~_any(column, None, live)
