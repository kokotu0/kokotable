import logging
from dataclasses import dataclass, field
from operator import eq, ge, gt, le, lt, ne
from typing import Any, Dict, Generic, List, Literal, Optional, TypeVar

from kokotable_server.query.filters.common import BaseFilter
from kokotable_server.query.filters.text import FALSE_TEXTS, VALUELESS_OPERATORS, TextFilter
from kokotable_server.query.scope import attribute_kind, relationship_property
from kokotable_server.request import RelationOperator

from .coerce import coerce_value, compare as compare_value, python_type
from .column import _coerce_enum_filter_value, _reject_unknown_enum_value
from .linear import LiveCriteria, _any
from sqlalchemy import ColumnElement, and_, case, false, or_, true
from sqlalchemy.orm import RelationshipProperty, aliased
from sqlmodel import SQLModel

logger = logging.getLogger(__name__)

_COMPARISONS = {
    "equals": eq, "notEquals": ne, "greaterThan": gt, "lessThan": lt, "greaterThanOrEqual": ge, "lessThanOrEqual": le,
}

_TEXT_OPERATORS = ("contains", "notContains", "startsWith", "endsWith", *VALUELESS_OPERATORS)


@dataclass
class RelationCondition:
    """단일 조건"""

    column: str  # 관련 테이블의 컬럼명
    operator: Literal[
        "equals",
        "notEquals",
        "contains",
        "notContains",
        "startsWith",
        "endsWith",
        "empty",
        "notEmpty",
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
        if not isinstance(self.column, str):
            raise ValueError("관계 필터 조건의 column 은 문자열이어야 합니다")


@dataclass
class RelationConditionGroup:
    """조건 그룹 - 같은 row에서 모든 조건을 만족해야 함"""

    conditions: List[RelationCondition] = field(default_factory=list)

    @classmethod
    def from_dict(cls, data: Dict) -> "RelationConditionGroup":
        """Dict에서 그룹 생성 — 형식이 틀리면 ValueError(→ 400). TypeError 로 새면 500 이었다."""
        if not isinstance(data, dict) or not isinstance(data.get("conditions"), list):
            raise ValueError("관계 필터 그룹 형식이 올바르지 않습니다 (conditions 목록 필요)")
        try:
            conditions = [RelationCondition(**cond) for cond in data["conditions"]]
        except TypeError as e:
            raise ValueError("관계 필터 조건 형식이 올바르지 않습니다: column · operator · value 가 필요하다") from e
        return cls(conditions=conditions)


@dataclass
class RelationFilterValue:
    """관계 필터 전체 값 - groups 구조"""

    groups: List[RelationConditionGroup] = field(default_factory=list)

    @classmethod
    def from_dict(cls, data: Any) -> "RelationFilterValue":
        """요청의 값에서 생성 — 모양이 틀리면 ValueError(→ 400). 조건 없음으로 읽으면 자식이 있는 모든 행이 나간다."""
        if not isinstance(data, dict) or not isinstance(data.get("groups"), list):
            raise ValueError("관계 필터 값은 groups 목록이 있는 객체여야 합니다")
        groups = [RelationConditionGroup.from_dict(group) for group in data["groups"]]
        return cls(groups=groups)


T = TypeVar("T", bound=SQLModel)


def _matches_missing(condition: RelationCondition) -> bool:
    """이어진 행이 없어 값이 없을 때도 맞는 조건인가"""
    if condition.operator == "empty":
        return str(condition.value) not in FALSE_TEXTS
    return condition.operator == "isNull" and condition.value is True


class RelationFilter(BaseFilter[RelationOperator], Generic[T]):
    """1:N 관계 필터링 구현 — 목록 안의 목록(`details.parts`)에도 건다

    값의 groups 구조:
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

    def conditions(self, value: Any) -> List[RelationCondition]:
        """hasAny · hasAll 의 조건 전부 — 이름 댄 컬럼(관계 대상 기준)이 경로 허용 검사 대상이다. 형식이 틀리면 ValueError."""
        return [condition for group in RelationFilterValue.from_dict(value).groups for condition in group.conditions]

    def apply(  # type: ignore
        self,
        hops: List[RelationshipProperty],
        operator: RelationOperator,
        value: Any,
        live: Optional[LiveCriteria] = None,
    ) -> ColumnElement:
        """관계 필터의 조건

        `hops` 는 필터의 경로가 지나는 관계들이다. 목록 안의 목록이면 모든 줄의 것을 한데 놓고 본다 — hasNotChild 는
        어느 줄에도 없다는 뜻이고, 한 그룹의 조건은 마지막 목록의 같은 행 하나가 모두 만족해야 한다.
        `live` 는 지나는 1:N 마다 "살아있는 행만" 조건을 준다 — 모든 EXISTS 에 함께 걸린다.
        """

        def exists(group: Optional[RelationConditionGroup] = None) -> ColumnElement:
            return self._exists(self.model, hops, [(c.column.split("."), c) for c in group.conditions] if group else [], live)

        if operator == "hasChild":
            return exists()
        if operator == "hasNotChild":
            return ~exists()
        # 조건이 빈 그룹은 거르지 않는다 — 남는 그룹이 없으면 자식이 있는지만 본다
        matched = [exists(group) for group in RelationFilterValue.from_dict(value).groups if group.conditions] or [exists()]
        return and_(*matched) if operator == "hasAll" else or_(*matched)

    def _exists(
        self,
        entity: Any,
        hops: List[RelationshipProperty],
        conditions: List[tuple[List[str], RelationCondition]],
        live: Optional[LiveCriteria],
    ) -> ColumnElement:
        """`hops` 끝에 조건을 모두 만족하는 행이 있는가 — 관계마다 EXISTS 하나."""
        hop, *rest = hops
        # 건너갈 때마다 별칭을 준다 — 같은 테이블을 다시 지나면 안쪽 조건이 바깥 행에 걸린다
        target = aliased(hop.mapper.class_)
        inside = None
        if rest:
            inside = self._exists(target, rest, conditions, live)
        elif conditions:
            inside = self._row_condition(hop.mapper.class_, target, conditions, live)
        return _any(getattr(entity, hop.key).of_type(target), inside, live(hop, target) if live else None)

    def _row_condition(
        self,
        model: type,
        entity: Any,
        conditions: List[tuple[List[str], RelationCondition]],
        live: Optional[LiveCriteria] = None,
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
            target_model = relationship.mapper.class_
            target = aliased(target_model)
            attr = getattr(entity, relationship.key).of_type(target)
            matched = self._row_condition(target_model, target, inner, live)
            if not relationship.uselist and all(_matches_missing(c) for _, c in inner):
                # 이어진 행이 없으면 값도 없다 — "값 없음" 은 맞지 않는 행이 이어져 있지 않으면 참이다
                parts.append(~attr.has(~matched))
            else:
                exists = _any(attr, matched, live(relationship, target) if live else None)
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
        if operator not in ("isNull", *VALUELESS_OPERATORS) and condition.value is None:
            raise ValueError("비교 값이 비어 있다")  # 빈 칸은 isNull 로 찾는다
        if operator in _TEXT_OPERATORS:
            # 글자 열의 필터와 같다 — 숫자 칸도 글자로 보고 대소문자를 가리지 않는다
            return TextFilter()._apply_term(inner_column, operator, str(condition.value))
        if operator == "isNull":
            return inner_column.is_(None) if condition.value is True else inner_column.isnot(None)
        compare = _COMPARISONS.get(operator)
        if compare is None:
            raise ValueError(f"Unsupported operator: {operator}")
        # 비교는 자식 칸의 타입으로 — 글자로 온 숫자 · 날짜 · enum 의 값, 못 읽으면 400
        value = _coerce_enum_filter_value(inner_column, condition.value)
        _reject_unknown_enum_value(inner_column, "equals", value)
        value = coerce_value(inner_column, value)
        # 숫자 칸에 준 빈 글자는 값이 아니다 — 같은 칸도, 다르거나 크거나 작은 칸도 없다
        return false() if value is None else compare_value(inner_column, compare, value)
