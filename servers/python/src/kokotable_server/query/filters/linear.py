"""
Linear Filter - 1:N 관계 + 수량 기반 필터링

SKU 조합 검색 등 선형결합 필터링을 위한 구현

예시:
- SKU A×1 + SKU B×3을 포함하는 ProductOption 검색
- Item A와 Item B를 모두 포함하는 Order 검색
"""

import logging
from typing import Any, Callable, Dict, Generic, List, Optional, Type, TypeVar

from kokotable_server.query.filters.common import BaseFilter
from kokotable_server.query.scope import attribute_kind
from kokotable_server.request import (
    LinearFilterTerm,
    LinearFilterValue,
    LinearOperator,
    LinearQuantityOp,
)
from sqlalchemy import ColumnElement, and_, or_
from sqlalchemy.inspection import inspect
from sqlmodel import SQLModel

from .coerce import _INT64, is_number_type, number_param, python_type

logger = logging.getLogger(__name__)


T = TypeVar("T", bound=SQLModel)

#: 값도 설정도 대상 키를 주지 않을 때 — 클라이언트 `matchLinear` 의 기본값과 같아야 두 모드가 같은 행을 고른다.
DEFAULT_TARGET_FK = "idx"

#: `live(관계 속성, 대상 엔티티)` → "살아있는 행만" 조건 또는 None (QueryBuilder._live_criteria)
LiveCriteria = Callable[[Any, Any], Optional[ColumnElement]]


def _any(relation: Any, condition: Any = None, live: Any = None) -> ColumnElement:
    """`relation.any(...)` — 1:N 대상의 soft delete 조건을 함께 건다.

    N:1 관계에는 `any()` 가 없어(InvalidRequestError → 500) `has()` 로 묻는다.
    """
    parts = [c for c in (condition, live) if c is not None]
    exists = relation.any if getattr(getattr(relation, "property", None), "uselist", True) else relation.has
    if not parts:
        return exists()
    return exists(and_(*parts) if len(parts) > 1 else parts[0])


def _mapped_column(model: Any, name: Any, what: str) -> Any:
    """클라이언트가 이름 댄 컬럼 — 매핑된 컬럼/hybrid 가 아니면 ValueError(→ 400)."""
    if not isinstance(name, str) or attribute_kind(model, name) not in ("column", "hybrid"):
        raise ValueError(f"linear 필터의 {what} 컬럼을 찾을 수 없습니다: {name!r}")
    column = getattr(model, name)
    # 정수와 견주는 자리다 — 글자 칸이면 PostgreSQL 이 `text = bigint` 로 500 을 낸다
    if python_type(column) is not None and not is_number_type(python_type(column)):
        raise ValueError(f"선형결합 필터의 열은 숫자 칸이어야 한다: {name}")
    return column


def _term(raw: Any) -> LinearFilterTerm:
    """항 하나 — 객체가 아니거나 대상 · 수량이 정수가 아니면 400 (드라이버까지 가면 500)."""
    if not isinstance(raw, dict):
        raise ValueError("선형결합 필터의 대상과 수량은 정수여야 한다")
    try:
        term = LinearFilterTerm(**raw)
    except (TypeError, ValueError) as e:
        raise ValueError("선형결합 필터의 대상과 수량은 정수여야 한다") from e
    if any(not -_INT64 <= number < _INT64 for number in (term.target_idx, term.quantity or 0)):
        raise ValueError("선형결합 필터의 대상과 수량이 너무 크다")
    return term


class LinearFilter(BaseFilter[LinearOperator], Generic[T]):
    """1:N 관계 + 수량 기반 필터링 구현

    지원 모드:
    - linearExists: 해당 항목이 존재하기만 하면 됨 (수량 무관)
    - linearContains: 해당 항목이 지정된 수량 조건으로 포함
    - linearExact: 정확히 이 조합만 가진 항목 (다른 항목 없음)

    필터 값 구조:
    {
        "relation": "option_skus",
        "mode": "contains",
        "terms": [
            {"target_idx": 1, "quantity": 1, "quantity_op": "gte"},
            {"target_idx": 2, "quantity": 3, "quantity_op": "eq"}
        ],
        "match_all": true
    }
    """

    def __init__(
        self,
        model: type[T],
        linear_filter_configs: Optional[Dict[str, Dict]] = None,
    ):
        """
        Args:
            model: 부모 모델 (예: ProductOption)
            linear_filter_configs: 관계별 설정
                {
                    "option_skus": {
                        "middle_table": "productoptionsku",
                        "parent_fk": "product_option_idx",
                        "target_fk": "sku_idx",
                        "quantity_field": "quantity",
                    }
                }
        """
        self.model = model
        self.configs = linear_filter_configs or {}

    def supports_operator(self, operator: str) -> bool:
        """지원하는 연산자인지 확인"""
        supported_ops = ["linearExact", "linearContains", "linearExists"]
        return operator in supported_ops

    def _fields_for(self, filter_value: LinearFilterValue) -> tuple:
        config = self.configs.get(filter_value.relation, {})
        target_fk, quantity_field = filter_value.target_fk, filter_value.quantity_field
        if target_fk is None:
            target_fk = config.get("target_fk", DEFAULT_TARGET_FK)
        if quantity_field is None:
            quantity_field = config.get("quantity_field", "quantity")
        return target_fk, quantity_field

    @staticmethod
    def _ignores_quantity(operator: str, filter_value: LinearFilterValue) -> bool:
        """항목이 있는지만 묻는가 — linearExists 는 값에 남은 mode 를 이긴다."""
        return operator == "linearExists" or filter_value.mode == "exists"

    def referenced_paths(self, value: Any, operator: str = "linearContains") -> List[str]:
        """이 값이 읽을 컬럼 경로 — 경로 허용 검사 대상 (`relation.target_fk` 등).

        클라이언트가 직접 이름 댄 `quantity_field` 는 늘 검사한다(없는 컬럼과 금지된 컬럼이 같은 답을 받게).
        기본 수량 컬럼은 수량을 묻는 항이 있을 때만 — 묻지 않으면 수량 칸이 없는 관계에도 건다.
        값 형식이 틀리면 빈 목록이고, apply() 가 400 을 낸다.
        """
        try:
            filter_value = self._normalize_value(value)
        except Exception:  # noqa: BLE001 — 형식 오류는 apply() 가 ValueError 로 다시 낸다
            return []
        relation = filter_value.relation
        if not filter_value.terms:
            return []
        target_fk, quantity_field = self._fields_for(filter_value)
        paths = [f"{relation}.{target_fk}"]
        if filter_value.quantity_field is not None:
            paths.append(f"{relation}.{filter_value.quantity_field}")
        elif not self._ignores_quantity(operator, filter_value) and any(t.quantity is not None for t in filter_value.terms):
            paths.append(f"{relation}.{quantity_field}")
        return paths

    def apply(  # type: ignore[override]
        self,
        column: Optional[ColumnElement],
        operator: LinearOperator,
        value: Dict,
        live: Optional[LiveCriteria] = None,
    ) -> Optional[ColumnElement]:
        """선형결합 필터의 조건 — 항이 없으면 None(조건 없음)

        `live` 가 오면 지나가는 1:N 관계마다 soft delete 된 행을 세지 않는다.
        """
        logger.debug(f"[LinearFilter] 적용 시작: operator={operator}")
        logger.debug(f"[LinearFilter] value: {value}")

        # 값 파싱
        filter_value = self._normalize_value(value)

        if not filter_value.terms:
            return None

        # 관계 속성 해석 — 점 표기 중첩 경로("composition.items") 지원.
        # 마지막 관계를 기준으로 조건을 만들고, 바깥 관계들은 아래에서 has()/any() 로 역순 래핑.
        # (미지원 시 ValueError 가 column_filter 의 except 에서 조용히 삼켜져
        #  필터가 통째로 무시된 채 전체 결과가 반환되는 함정이 있었음.)
        relation_name = filter_value.relation
        path_parts = relation_name.split(".")
        # (관계 속성, uselist, 살아있는 행 조건) — 마지막 제외
        outer_relations: list[tuple[ColumnElement, bool, Optional[ColumnElement]]] = []
        current_model = self.model
        relation_column: Optional[ColumnElement] = None
        relation_live: Optional[ColumnElement] = None
        for i, part in enumerate(path_parts):
            rel_prop = inspect(current_model).relationships.get(part) if not part.startswith("_") else None
            if rel_prop is None:
                raise ValueError(f"관계 속성 {relation_name}을 찾을 수 없습니다. ({current_model.__name__}.{part})")
            attr = getattr(current_model, part)
            hop_live = live(rel_prop, rel_prop.mapper.class_) if live else None
            if i < len(path_parts) - 1:
                outer_relations.append((attr, bool(rel_prop.uselist), hop_live))
            else:
                relation_column = attr
                relation_live = hop_live
            current_model = self._get_related_model_from_relationship(model=current_model, relationship_attr_name=part)
        related_model = current_model
        assert relation_column is not None  # path_parts 가 최소 1개라 마지막 반복에서 항상 할당됨

        logger.debug(f"  관계: {relation_name}, 모델: {related_model.__name__}")
        logger.debug(f"  모드: {filter_value.mode}, 항목: {len(filter_value.terms)}개")

        # 설정 가져오기 (filter_value에서 우선, 없으면 config에서)
        target_fk, quantity_field = self._fields_for(filter_value)
        if filter_value.quantity_field is not None:  # 요청이 적은 수량 칸은 쓰지 않는 모드에서도 확인한다
            _mapped_column(related_model, quantity_field, "수량")

        # 모드에 따른 필터 적용 (relation_column 사용)
        if self._ignores_quantity(operator, filter_value):
            condition = self._apply_exists(related_model, relation_column, filter_value, target_fk, relation_live)
        elif operator == "linearExact" or filter_value.mode == "exact":
            condition = self._apply_exact(
                related_model, relation_column, filter_value, target_fk, quantity_field, relation_live
            )
        else:  # linearContains 또는 contains
            condition = self._apply_contains(
                related_model, relation_column, filter_value, target_fk, quantity_field, relation_live
            )

        # 중첩 경로면 바깥 관계로 역순 래핑 (collection → any, 단일 → has)
        for outer_attr, uselist, hop_live in reversed(outer_relations):
            condition = _any(outer_attr, condition, hop_live) if uselist else outer_attr.has(condition)

        return condition

    def _get_related_model_from_relationship(self, model: type[T], relationship_attr_name: str) -> Type[T]:
        """관계 속성에서 연결된 모델 클래스를 추출"""
        mapper = inspect(model)
        relationship_prop = mapper.relationships.get(relationship_attr_name)

        if relationship_prop:
            return relationship_prop.mapper.class_
        else:
            raise ValueError(f"관계 속성 {relationship_attr_name}을 찾을 수 없습니다.")

    def _normalize_value(self, value: Dict) -> LinearFilterValue:
        """입력 값을 LinearFilterValue로 정규화"""
        if isinstance(value, LinearFilterValue):
            return value
        relation = value.get("relation") if isinstance(value, dict) else None
        if not relation or not isinstance(relation, str) or not isinstance(value.get("terms"), list):
            raise ValueError("선형결합 필터에는 relation 과 terms 가 필요하다")
        mode, match_all = value.get("mode", "contains"), value.get("match_all", True)
        if mode not in ("exact", "contains", "exists") or not isinstance(match_all, bool):
            raise ValueError("선형결합 필터의 mode 는 exact · contains · exists, match_all 은 참거짓이어야 한다")

        return LinearFilterValue(
            relation=relation,
            mode=mode,
            terms=[_term(t) for t in value["terms"]],
            match_all=match_all,
            target_fk=value.get("target_fk"),
            quantity_field=value.get("quantity_field"),
        )

    def _build_quantity_condition(
        self,
        quantity_column: ColumnElement,
        quantity: Optional[int],
        quantity_op: LinearQuantityOp,
    ) -> ColumnElement:
        """수량 조건 생성"""
        if quantity is None:
            return True  # type: ignore
        quantity = number_param(quantity)

        if quantity_op == "eq":
            return quantity_column == quantity
        elif quantity_op == "gte":
            return quantity_column >= quantity
        elif quantity_op == "lte":
            return quantity_column <= quantity
        elif quantity_op == "gt":
            return quantity_column > quantity
        elif quantity_op == "lt":
            return quantity_column < quantity
        else:
            return quantity_column >= quantity  # 기본값

    def _apply_exists(
        self,
        related_model: type[T],
        column: ColumnElement,
        filter_value: LinearFilterValue,
        target_fk: str,
        live: Optional[ColumnElement] = None,
    ) -> ColumnElement:
        """exists 모드: 해당 항목이 존재하기만 하면 됨 (수량 무관)

        match_all=True: 모든 항목이 존재해야 함 (AND)
        match_all=False: 하나라도 존재하면 됨 (OR)
        """
        target_column = _mapped_column(related_model, target_fk, "대상")

        term_conditions = []
        for term in filter_value.terms:
            # 해당 target_idx가 존재하는지 확인
            exists_condition = _any(column, target_column == number_param(term.target_idx), live)
            term_conditions.append(exists_condition)

        if not term_conditions:
            return _any(column, None, live)

        if filter_value.match_all:
            return and_(*term_conditions)
        else:
            return or_(*term_conditions)

    def _apply_contains(
        self,
        related_model: type[T],
        column: ColumnElement,
        filter_value: LinearFilterValue,
        target_fk: str,
        quantity_field: str,
        live: Optional[ColumnElement] = None,
    ) -> ColumnElement:
        """contains 모드: 해당 항목이 지정된 수량 조건으로 포함

        match_all=True: 모든 조건을 만족해야 함 (AND)
        match_all=False: 하나라도 만족하면 됨 (OR)
        """
        target_column = _mapped_column(related_model, target_fk, "대상")

        term_conditions = []
        for term in filter_value.terms:
            # target_idx 조건
            idx_condition = target_column == number_param(term.target_idx)

            # 수량 조건 (있는 경우)
            if term.quantity is not None:
                quantity_column = _mapped_column(related_model, quantity_field, "수량")
                qty_condition = self._build_quantity_condition(
                    quantity_column, term.quantity, term.quantity_op or "gte"
                )
                full_condition = _any(column, and_(idx_condition, qty_condition), live)
            else:
                full_condition = _any(column, idx_condition, live)

            term_conditions.append(full_condition)

        if not term_conditions:
            return _any(column, None, live)

        if filter_value.match_all:
            return and_(*term_conditions)
        else:
            return or_(*term_conditions)

    def _apply_exact(
        self,
        related_model: type[T],
        column: ColumnElement,
        filter_value: LinearFilterValue,
        target_fk: str,
        quantity_field: str,
        live: Optional[ColumnElement] = None,
    ) -> ColumnElement:
        """exact 모드: 정확히 이 조합만 가진 항목

        1. 모든 지정된 항목이 정확한 수량으로 존재해야 함
        2. 다른 항목이 없어야 함 (총 항목 수가 같아야 함) — 삭제된 행은 "다른 항목" 이 아니다
        """
        target_column = _mapped_column(related_model, target_fk, "대상")

        conditions = []

        # 1. 각 항목이 정확한 수량으로 존재해야 함
        for term in filter_value.terms:
            idx_condition = target_column == number_param(term.target_idx)

            if term.quantity is not None:
                quantity_column = _mapped_column(related_model, quantity_field, "수량")
                # exact 모드에서는 수량도 정확히 일치해야 함
                qty_condition = quantity_column == number_param(term.quantity)
                full_condition = _any(column, and_(idx_condition, qty_condition), live)
            else:
                full_condition = _any(column, idx_condition, live)

            conditions.append(full_condition)

        if not conditions:
            return _any(column, None, live)

        # 2. 다른 항목이 없어야 함 — terms 에 없는 target 을 가진 행이 하나라도 있으면 제외
        #    (중간 테이블에 같은 target 이 중복 행으로 존재하는 경우는 걸러내지 못함 —
        #     (parent, target) 유니크를 전제로 함)
        term_idxs = [number_param(term.target_idx) for term in filter_value.terms]
        conditions.append(~_any(column, target_column.not_in(term_idxs), live))

        return and_(*conditions)
