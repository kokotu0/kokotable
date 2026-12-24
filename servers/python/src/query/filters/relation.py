import logging
from dataclasses import dataclass, field
from typing import Any, Dict, Generic, List, Literal, Optional, TypeVar

from koko_table_server.query.filters.common import BaseFilter
from koko_table_server.query.filters.text import LIKE_ESCAPE, escape_like
from koko_table_server.query.scope import attribute_kind, relationship_property
from koko_table_server.request import RelationOperator

from .coerce import coerce_value, python_type
from .column import _coerce_enum_filter_value, _reject_unknown_enum_value
from .linear import LiveCriteria
from sqlalchemy import ColumnElement, String, and_, case, cast, false, func, or_, true
from sqlalchemy.orm import aliased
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
        nested_live: Optional[LiveCriteria] = None,
    ) -> SelectOfScalar[T]:
        """관계 필터 적용 - 기존 쿼리에 조건 추가

        `live` 는 자식의 "살아있는 행만" 조건이다 — 모든 EXISTS 에 함께 걸린다.
        hasChild 가 삭제된 자식만 가진 부모를 "자식 있음" 으로 세지 않게.
        `nested_live` 는 조건의 열이 자식에서 더 건너가는 관계마다 같은 조건을 만든다.
        """
        logger.debug(f"RelationFilter 적용: operator={operator}")

        # 이름이 아니라 해석된 관계에서 읽는다 — `entry.lines` 의 `lines` 는 루트 모델에 없다
        related_model = column.property.mapper.class_

        # 관계 필터 적용
        if operator == "hasAny":
            logger.debug("hasAny 연산자 적용")
            condition = self._apply_has_any(related_model, column, value, live, nested_live)
            return current_query.where(condition)
        elif operator == "hasAll":
            logger.debug("hasAll 연산자 적용")
            condition = self._apply_has_all(related_model, column, value, live, nested_live)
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
        nested_live: Optional[LiveCriteria] = None,
    ) -> ColumnElement:
        """그룹 내 모든 조건을 AND로 결합한 조건 생성"""
        if not group.conditions:
            # 빈 그룹은 True 반환 (항상 참)
            return True  # type: ignore

        if not all(isinstance(condition.column, str) for condition in group.conditions):
            raise ValueError("관계 필터 조건의 column 은 문자열이어야 합니다")
        conditions = [(condition.column.split("."), condition) for condition in group.conditions]
        return self._row_condition(related_model, related_model, conditions, nested_live)

    def _row_condition(
        self,
        model: type,
        entity: Any,
        conditions: List[tuple[List[str], RelationCondition]],
        nested_live: Optional[LiveCriteria] = None,
        walked: tuple[str, ...] = (),
    ) -> ColumnElement:
        """한 행이 `(남은 경로, 조건)` 을 모두 만족하는 조건 — 경로가 더 건너가는 관계는 EXISTS 로 잇는다.

        같은 N:1 을 건너는 조건은 EXISTS 하나에 모은다. 건너간 행이 하나뿐이라 뜻이 같고, 조건마다 따로 쓰면
        PostgreSQL 이 모두 조인으로 펴서 조건 50개의 계획을 세우는 데만 1분이 넘게 걸린다.
        1:N 은 조건마다 다른 행이 맞아도 되므로 따로 묻는다.
        """
        parts: List[ColumnElement] = []
        crossed: Dict[tuple, list] = {}
        for index, (path, condition) in enumerate(conditions):
            if len(path) > 1:
                relationship = relationship_property(model, path[0])
                if relationship is None:
                    raise ValueError(f"관계 필터 조건의 관계를 찾을 수 없습니다: {path[0]!r}")
                crossed.setdefault((relationship, relationship.uselist and index), []).append((path[1:], condition))
            elif attribute_kind(model, path[0]) in ("column", "hybrid"):  # 매핑된 컬럼만 — getattr 에 맡기지 않는다
                parts.append(self._create_operator_condition(getattr(entity, path[0]), condition))
            else:
                raise ValueError(f"관계 필터 조건의 컬럼을 찾을 수 없습니다: {condition.column!r}")

        lists = False
        for (relationship, _), inner in crossed.items():
            # 건너갈 때마다 별칭을 준다 — 같은 테이블을 다시 지나면 안쪽 조건이 바깥 행에 걸린다
            target_model = relationship.mapper.class_
            target = aliased(target_model)
            attr = getattr(entity, relationship.key).of_type(target)
            here = (*walked, relationship.key)
            matched = self._row_condition(target_model, target, inner, nested_live, here)
            if not relationship.uselist and all(c.operator == "isNull" and c.value is True for _, c in inner):
                # 이어진 행이 없으면 값도 없다 — "값 없음" 은 맞지 않는 행이 이어져 있지 않으면 참이다
                parts.append(~attr.has(~matched))
            else:
                exists = _any(attr, matched, nested_live(relationship, target, ".".join(here)) if nested_live else None)
                # 둘째 1:N 부터는 CASE 로 감싼다 — PostgreSQL 이 조인으로 펴지 않아 조건이 많아도 계획이 금방 선다
                parts.append(case((exists, true()), else_=false()) if relationship.uselist and lists else exists)
                lists = lists or relationship.uselist
        return and_(*parts) if len(parts) > 1 else parts[0]

    def _create_operator_condition(
        self,
        inner_column: ColumnElement,
        condition: RelationCondition,
    ) -> ColumnElement:
        """연산자에 따른 필터 조건 생성"""
        operator = condition.operator
        if isinstance(condition.value, (list, dict)) and python_type(inner_column) not in (list, dict):
            raise ValueError("관계 필터 조건의 값은 목록이나 객체일 수 없습니다")
        if operator in ("contains", "notContains"):
            # 부분 일치는 글자로 본다(숫자 칸 포함) — 대소문자를 가리지 않는다
            needle = escape_like(str(condition.value).lower())
            matched = func.lower(cast(inner_column, String)).like(f"%{needle}%", escape=LIKE_ESCAPE)
            return matched if operator == "contains" else ~matched
        if operator == "isNull":
            return inner_column.is_(None) if condition.value is True else inner_column.isnot(None)
        # 비교는 자식 칸의 타입으로 — 글자로 온 숫자 · 날짜 · enum 의 값, 못 읽으면 400
        value = _coerce_enum_filter_value(inner_column, condition.value)
        _reject_unknown_enum_value(inner_column, "equals", value)
        value = coerce_value(inner_column, value)
        if value is None and operator in ("equals", "greaterThan", "lessThan", "greaterThanOrEqual", "lessThanOrEqual"):
            # 빈 값과 같거나, 크거나 작은 값은 없다(빈 칸은 isNull 로 찾는다) — `column > None` 은 ArgumentError(500)였다
            return false()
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
        nested_live: Optional[LiveCriteria] = None,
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
            group_condition = self._build_group_condition(related_model, group, nested_live)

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
        nested_live: Optional[LiveCriteria] = None,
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
            group_condition = self._build_group_condition(related_model, group, nested_live)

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
