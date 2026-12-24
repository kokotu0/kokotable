"""Path authorization — **which column paths may a client name?**

Every path the client sends (`columnFilters[].id`, `sorting[].id/key`, `grouping`,
`groupExpansion.path[].key`, `aggregation` keys, identifiers inside `virtualColumns`
expressions, relation/linear filter sub-paths, pivot spec sources) reaches the
database through the same resolver. `PathPolicy` is the single answer to "is this path
allowed". `QueryBuilder.authorize_path()` asks it for every client path, before the path is
resolved or joined; global search auto-discovery asks it for every candidate column.

What `PathPolicy.declare` opens:

- **with `request=`** - exactly the fields of that model. A nested model is the linked table:
  `customer: CustomerFields` opens `customer` and its fields.
- **without it** - every column of the table itself, and of the linked tables only what
  `response=` shows. Linked tables stay closed otherwise: filtering again and again is enough
  to read a value that never goes out.
- a column marked `Secret` is closed in both cases; only `unlock=` in server code opens it.

Paths with a segment starting with `_` are never allowed (`__class__`, `_sa_instance_state`).
"""

from __future__ import annotations

import logging
import math
import typing
from dataclasses import dataclass, field
from decimal import Decimal
from functools import cached_property
from typing import (
    Any,
    Dict,
    FrozenSet,
    Iterable,
    Iterator,
    List,
    Literal,
    Mapping,
    Optional,
    Sequence,
    Set,
    Tuple,
    Type,
    Union,
    cast,
)

from kokotable_server.marks import Secret, marked
from kokotable_server.tree import Node
from pydantic import BaseModel
from sqlalchemy import ColumnElement, func
from sqlalchemy.exc import NoInspectionAvailable
from sqlalchemy.ext.hybrid import HybridExtensionType
from sqlalchemy.inspection import inspect as sa_inspect
from sqlalchemy.orm import MANYTOONE, ONETOMANY, aliased, selectinload
from sqlalchemy.orm.interfaces import ORMOption
from sqlalchemy.sql import ClauseElement, visitors
from sqlalchemy.sql.functions import coalesce
from sqlmodel import SQLModel

from ..limits import DEFAULT_MAX_PATH_DEPTH
from ..request import VirtualColumnDef
from .expression import nan_float


AllowedPaths = Union[None, Iterable[str], "PathPolicy"]


# ============================================================
# 모델 검사 — 문자열이 getattr 로 내려가기 전에 "매핑된 속성인가" 를 판정한다
# ============================================================


def is_selectable(model: Any) -> bool:
    """subquery/CTE 소스인가 — 컬럼이 속성이 아니라 `.c` 에 있다."""
    return getattr(model, "c", None) is not None


def _mapper(model: Any):
    try:
        return sa_inspect(model)
    except NoInspectionAvailable:
        return None


def attribute_kind(model: Any, name: str) -> Optional[str]:
    """`model.name` 이 무엇인가: "column" / "hybrid" / "relationship" / None.

    `hasattr` 로 판정하지 않는다 — `hasattr(Model, "__class__")`·`metadata`·메서드가 전부
    참이라, 그 결과가 SQL 표현식 자리에 들어가 500 이 되거나 의도치 않은 객체가 새었다.
    밑줄로 시작하는 이름은 매핑돼 있어도 거부한다.
    """
    if not name or name.startswith("_"):
        return None
    if is_selectable(model):
        return "column" if name in model.c else None
    mapper = _mapper(model)
    if mapper is None or not hasattr(mapper, "relationships"):
        return None
    if name in mapper.relationships:
        return "relationship"
    if name in mapper.column_attrs:
        return "column"
    descriptor = mapper.all_orm_descriptors.get(name)
    if descriptor is not None and getattr(descriptor, "extension_type", None) is HybridExtensionType.HYBRID_PROPERTY:
        return "hybrid"
    return None


def relationship_property(model: Any, name: str):
    """관계 속성(RelationshipProperty) — 없거나 관계가 아니면 None."""
    if is_selectable(model) or not name or name.startswith("_"):
        return None
    mapper = _mapper(model)
    if mapper is None or not hasattr(mapper, "relationships"):
        return None
    return mapper.relationships.get(name)


def column_names(model: Any) -> Set[str]:
    """루트에서 "컬럼" 으로 쓸 수 있는 이름 — 물리 컬럼(column_property 포함) + hybrid_property."""
    if is_selectable(model):
        return {key for key in model.c.keys() if not key.startswith("_")}
    mapper = _mapper(model)
    if mapper is None or not hasattr(mapper, "column_attrs"):
        return set()
    names = {prop.key for prop in mapper.column_attrs if not prop.key.startswith("_")}
    for key, descriptor in mapper.all_orm_descriptors.items():
        if key.startswith("_"):
            continue
        if getattr(descriptor, "extension_type", None) is HybridExtensionType.HYBRID_PROPERTY:
            names.add(key)
    return names


def path_depth(path: str) -> int:
    """관계 hop 수 — 점의 개수."""
    return path.count(".")


def has_private_segment(path: str) -> bool:
    return any(not part or part.startswith("_") for part in path.split("."))


def resolve_relationship_path(model: Any, parts: Iterable[str]):
    """`["author", "tenant"]` → 마지막 관계의 대상 모델. 관계가 아닌 hop 이 있으면 None."""
    current = model
    for part in parts:
        prop = relationship_property(current, part)
        if prop is None:
            return None
        current = prop.mapper.class_
    return current


def path_kind(model: Any, path: str) -> Optional[str]:
    """점 경로 전체의 종류 — 앞 hop 은 전부 관계여야 하고, 마지막은 attribute_kind."""
    parts = path.split(".")
    target = resolve_relationship_path(model, parts[:-1])
    if target is None:
        return None
    return attribute_kind(target, parts[-1])


# ============================================================
# 응답 모델에서 기본 허용 경로를 뽑는다
# ============================================================


def _nested_model(annotation: Any) -> Optional[type]:
    """`Optional[List[ItemOut]]` → ItemOut. pydantic 모델이 없으면 None."""
    if isinstance(annotation, type) and issubclass(annotation, BaseModel):
        return annotation
    for arg in typing.get_args(annotation):
        found = _nested_model(arg)
        if found is not None:
            return found
    return None


def _source_attribute(model: Any, name: str, info: Any) -> Optional[str]:
    """응답 필드가 읽는 모델 속성 이름 — 필드명, 아니면 문자열 alias(from_attributes 가 읽는 쪽)."""
    if attribute_kind(model, name) is not None:
        return name
    for alias in (getattr(info, "validation_alias", None), getattr(info, "alias", None)):
        if isinstance(alias, str) and attribute_kind(model, alias) is not None:
            return alias
    return None


def _excluded_fields(model: Any) -> Set[str]:
    """`Field(exclude=True)` 필드 — 응답에 실리지 않으니 필터 · 정렬 · 식으로도 값을 캘 수 없어야 한다."""
    return {name for name, info in (getattr(model, "model_fields", None) or {}).items() if info.exclude}


def _derive(
    model: Any,
    response_model: Optional[type],
    prefix: str,
    hops_left: int,
    out: Set[str],
    known: Optional[Set[str]] = None,
) -> None:
    """`known` 을 주면 모델에도 거기에도 없는 이름은 ValueError 다. 파이썬 속성처럼 열이 아닌 것은 넘어간다."""
    if response_model is None:
        out.update(prefix + name for name in column_names(model) - _excluded_fields(model))
        return
    for name, info in (getattr(response_model, "model_fields", None) or {}).items():
        if info.exclude:
            continue
        attr = _source_attribute(model, name, info)
        if attr is None:
            if known is not None and prefix + name not in known and not hasattr(model, name):
                raise ValueError(f"request={response_model.__name__}: '{prefix}{name}' 는 {_name_of(model)} 에 없는 열입니다")
            continue
        kind = attribute_kind(model, attr)
        path = prefix + attr
        if kind in ("column", "hybrid"):
            out.add(path)
        elif kind == "relationship":
            out.add(path)
            nested = _nested_model(getattr(info, "annotation", None))
            prop = relationship_property(model, attr)
            if nested is not None and prop is not None and hops_left > 0:
                _derive(prop.mapper.class_, nested, path + ".", hops_left - 1, out, known)


def response_computed_names(response_model: Optional[type]) -> Set[str]:
    """응답 모델의 computed_field 이름 — 응답에 이미 실리는 값이라 언제나 허용한다."""
    if response_model is None:
        return set()
    return {name for name in (getattr(response_model, "model_computed_fields", None) or {}) if not name.startswith("_")}


def response_field_names(response_model: Optional[type]) -> Set[str]:
    """응답에 실리는 선언 필드 + computed_field 이름."""
    if response_model is None:
        return set()
    names = set(getattr(response_model, "model_fields", None) or {}) - _excluded_fields(response_model)
    return names | response_computed_names(response_model)


# ============================================================
# 정책
# ============================================================


@dataclass(frozen=True)
class PathPolicy:
    """허용 경로 집합. `allows(path)` 가 유일한 판정이다.

    `exact` 는 컬럼·hybrid·관계의 전체 경로다. 그 경로들의 **앞 마디**(관계 노드)는
    따로 적지 않아도 허용된다 — `items.sku` 를 볼 수 있으면 `items` 가 있는지
    (hasChild)도 볼 수 있다.
    """

    exact: FrozenSet[str] = frozenset()
    allow_all: bool = False
    max_depth: int = DEFAULT_MAX_PATH_DEPTH
    _prefixes: FrozenSet[str] = field(default=frozenset(), repr=False, compare=False)

    def __post_init__(self) -> None:
        prefixes = set()
        for path in self.exact:
            parts = path.split(".")
            for i in range(1, len(parts)):
                prefixes.add(".".join(parts[:i]))
        object.__setattr__(self, "_prefixes", frozenset(prefixes))

    def too_deep(self, path: str) -> bool:
        return path_depth(path) > self.max_depth

    def allows(self, path: str) -> bool:
        if not path or has_private_segment(path) or self.too_deep(path):
            return False
        if self.allow_all:
            return True
        return path in self.exact or path in self._prefixes

    # ---------------------------------------------------------------- 생성

    @classmethod
    def declare(
        cls,
        model: Any,
        request: Optional[type] = None,
        response: Optional[type] = None,
        *,
        labels: Iterable[str] = (),
        secret: Iterable[str] = (),
        unlock: Iterable[str] = (),
        max_depth: int = DEFAULT_MAX_PATH_DEPTH,
    ) -> "PathPolicy":
        """표의 선언(`request=` · `response=`)으로 정책을 만든다. `request` 에 없는 열을 적었으면 ValueError.

        `labels` 는 앱이 `select` 에 더 고른 열, `secret` 은 그 가운데 `Secret` 열을 그대로 옮긴 것이다.
        """
        if max_depth < 0:
            raise ValueError("max_path_depth 는 0 이상이어야 한다")
        made = {*labels, *response_computed_names(response), *response_computed_names(model)}
        if request is None:
            exact = column_names(model) - _excluded_fields(model) | made
            if response is not None:
                _derive(model, response, "", max_depth, exact)
        else:
            exact = made & response_field_names(request)
            _derive(model, request, "", max_depth, exact, known=made | response_field_names(response))
        exact = {path for path in exact - set(secret) if not is_secret(model, path)}
        return cls(frozenset(exact | set(unlock)), max_depth=max_depth)

    @classmethod
    def build(
        cls,
        model: Any,
        response_model: Optional[type] = None,
        *,
        allowed_paths: AllowedPaths = None,
        extra_paths: Optional[Iterable[str]] = None,
        max_depth: int = DEFAULT_MAX_PATH_DEPTH,
    ) -> "PathPolicy":
        """모델·응답 모델·선언으로 정책을 만든다. 선언이 모델에서 해석되지 않으면 ValueError.

        `response_model` 이 테이블 모델 자신이면 그 컬럼들이 된다(관계는 SQLModel 의
        `model_fields` 에 없다).
        """
        if isinstance(allowed_paths, PathPolicy):
            if not extra_paths:
                return allowed_paths
            extra = _expand(model, response_model, extra_paths, allowed_paths.max_depth)
            return cls(allowed_paths.exact | extra, allowed_paths.allow_all, allowed_paths.max_depth)
        if max_depth < 0:
            raise ValueError("max_path_depth 는 0 이상이어야 한다")
        computed = response_computed_names(response_model)
        exact: Set[str] = set(computed)
        if allowed_paths is None:
            _derive(model, response_model, "", max_depth, exact)
        else:
            exact |= _expand(model, response_model, allowed_paths, max_depth)
        if extra_paths:
            exact |= _expand(model, response_model, extra_paths, max_depth)
        return cls(frozenset(exact), allow_all=False, max_depth=max_depth)


def is_secret(model: Any, path: str) -> bool:
    *steps, name = path.split(".")
    target = resolve_relationship_path(model, steps)
    return target is not None and not is_selectable(target) and name in marked(target, Secret)


def secret_columns(statement: ClauseElement, columns: Mapping[str, ColumnElement]) -> Dict[str, Tuple[type, str]]:
    """`columns` 가운데 `Secret` 열을 그대로 옮긴 것 — {이름: (모델, 필드)}. 라벨로 이름을 바꿔도 찾는다."""
    models = {
        element._annotations["parententity"].class_: element._annotations["parententity"]
        for element in visitors.iterate(statement)
        if "parententity" in element._annotations and hasattr(element._annotations["parententity"], "class_")
    }
    sources = {
        mapper.mapper.column_attrs[name].columns[0]: (model, name)
        for model, mapper in models.items()
        for name in marked(model, Secret)
    }
    return {
        name: sources[source]
        for name, column in columns.items()
        for source in column.base_columns
        if source in sources
    }


def _expand(model: Any, response_model: Optional[type], entries: Iterable[str], max_depth: int) -> Set[str]:
    """선언 목록 → 정확한 경로 집합. `rel.*` 은 그 관계 대상의 컬럼 전부, `*` 는 루트 컬럼 전부."""
    if isinstance(entries, str):
        raise TypeError("허용 경로는 문자열 목록이어야 한다 (문자열 하나가 아니라) — 예: ['name', 'items.sku']")
    computed = response_computed_names(response_model)
    out: Set[str] = set()
    for raw in entries:
        entry = (raw or "").strip()
        if not entry:
            continue
        if entry == "*":
            out.update(column_names(model))
            continue
        if entry.endswith(".*"):
            rel_path = entry[:-2]
            if has_private_segment(rel_path) or path_depth(rel_path) + 1 > max_depth:
                raise ValueError(f"허용 경로 '{entry}' 가 너무 깊거나 비공개 속성을 가리킨다 (최대 {max_depth} 단계)")
            target = resolve_relationship_path(model, rel_path.split("."))
            if target is None:
                raise ValueError(f"허용 경로 '{entry}': '{rel_path}' 는 관계 경로가 아니다")
            out.add(rel_path)
            out.update(f"{rel_path}.{name}" for name in column_names(target))
            continue
        if entry in computed:
            out.add(entry)
            continue
        if has_private_segment(entry) or path_depth(entry) > max_depth:
            raise ValueError(f"허용 경로 '{entry}' 가 너무 깊거나 비공개 속성을 가리킨다 (최대 {max_depth} 단계)")
        if path_kind(model, entry) is None:
            raise ValueError(f"허용 경로 '{entry}' 가 모델에서 해석되지 않는다")
        out.add(entry)
    return out


__all__ = [
    "ColumnInspector",
    "PathInfo",
    "PathResolver",
    "deleted_filtered_loads",
    "ReadNode",
    "is_secret",
    "secret_columns",
    "DEFAULT_MAX_PATH_DEPTH",
    "ColumnType",
    "PathPolicy",
    "attribute_kind",
    "column_names",
    "has_private_segment",
    "is_selectable",
    "path_depth",
    "path_kind",
    "relationship_property",
    "resolve_relationship_path",
    "response_computed_names",
    "response_field_names",
]


logger = logging.getLogger(__name__)

ColumnType = Literal["text", "number", "date", "boolean", "relation"]


class _SqlProxy:
    """response model의 hybrid_property를 테이블 모델의 SQL expression으로 변환하기 위한 프록시.

    proxy.quantity → coalesce(nullif(Model.quantity, 'NaN'::float), 0)
    proxy.quantity * proxy.unit_price → SQLAlchemy ColumnElement (산술 연산)
    """

    def __init__(self, table_model: type[SQLModel]):
        self._model = table_model
        self._table_columns = {col.name for col in sa_inspect(table_model).columns}
        self._accessed_non_columns: set[str] = set()

    def __getattr__(self, name: str) -> Any:
        if name.startswith("_"):
            raise AttributeError(name)
        if name in self._table_columns:
            col = getattr(self._model, name)
            return coalesce(func.nullif(col, nan_float()), 0)
        # 테이블에 없는 속성 접근 (다른 computed_field 참조 등) → 추적
        self._accessed_non_columns.add(name)
        return 0


class PathInfo:
    """경로 분석 결과를 담는 클래스"""

    def __init__(self, path: str, column_type: ColumnType, is_nested: bool = False):
        self.path = path
        self.column_type = column_type
        self.is_nested = is_nested
        self.relationships: List[Dict] = []
        self.final_model: Optional[type] = None
        self.final_attribute: Optional[str] = None
        self.sqlalchemy_column: Optional[ColumnElement] = None

    @property
    def crosses_to_many(self) -> bool:
        """경로가 1:N(또는 N:N) 관계를 지나는가 — 그 열로 정렬 · 묶기를 하면 JOIN 이 부모 행을 자식 수만큼 겹친다."""
        return any(rel.get("cardinality") in ("1:N", "N:N") for rel in self.relationships)


def _source_name(model) -> str:
    """오류 메시지용 소스 이름. selectable(subquery/CTE)에는 __name__ 이 없다."""
    return getattr(model, "__name__", None) or getattr(model, "name", None) or "source"


def _plain_sql_value(value: Any, vc_type: str) -> Any:
    """SQL 이 돌려준 vc 값을 응답 값으로 — PostgreSQL 의 EXTRACT 는 numeric(Decimal), SQLite 의 참거짓은 0/1 이다."""
    if value is None:
        return None
    if vc_type == "boolean":
        return bool(value)
    if isinstance(value, Decimal):
        return int(value) if value == value.to_integral_value() else float(value)
    if isinstance(value, float) and not math.isfinite(value):
        return None  # 무한대도 JSON 에 실을 수 없다 — 응답을 만들다 500 이었다
    return value


class ColumnInspector:
    """컬럼 타입 감지 및 경로 분석 클래스"""

    def __init__(self, model: type[SQLModel]):
        self.model = model
        self.columns = {col.name: col for col in sa_inspect(model).columns}
        # 관계는 SQLModel 클래스에만 있다. selectable(subquery/CTE)을 소스로 주면
        # 관계가 없는 것이 **정상**이고, 그때 점 경로는 invalid_paths → 400 으로 떨어진다
        # (이미 정해진 계약). 여기서 AttributeError 로 죽으면 그 계약에 닿지도 못한다.
        self.relations = dict(getattr(model, "__sqlmodel_relationships__", {}))
        self._inspector = sa_inspect(model)

        # hybrid_property 감지 (Tier 1) — selectable 에는 ORM 디스크립터가 없다
        self._hybrid_properties: Dict[str, object] = {}
        for name, descriptor in getattr(self._inspector, "all_orm_descriptors", {}).items():
            if descriptor.extension_type is HybridExtensionType.HYBRID_PROPERTY:
                self._hybrid_properties[name] = descriptor

        # 동적 가상 컬럼 레지스트리 (Tier 2: hybrid_method용)
        self._virtual_columns: Dict[str, VirtualColumnDef] = {}  # {alias: VirtualColumnDef}
        # 그중 SQL 로 번역된 것 — 등록 시 1회 계산 (조회 경로에서 재번역하지 않는다)
        self._sql_virtual: Dict[str, ColumnElement] = {}

        # Tier 3: response model computed_field에서 자동 추출된 SQL expression
        self._prebuilt_sql: Dict[str, ColumnElement] = {}  # {field_name: ColumnElement}
        self._prebuilt_types: Dict[str, ColumnType] = {}  # {field_name: column_type}

    def add_sql_columns(self, columns: Mapping[str, ColumnElement]) -> None:
        """앱이 `select` 에 라벨을 붙여 더한 열 — 표의 열처럼 거르고 정렬하고 묶는다."""
        for name, expr in columns.items():
            self._prebuilt_sql[name] = expr
            self._prebuilt_types[name] = self._get_sqlalchemy_column_type(expr)

    def sql_virtual_columns(self) -> Dict[str, ColumnElement]:
        """SQL 로 내려갈 수 있는 Tier 2 vc 만 {alias: expr}.

        vc 문법은 애초에 SQL 로 번역 가능하게 좁혀져 있다 — 사칙연산·괄호·숫자
        리터럴·`{col}` 템플릿·화이트리스트 함수(DATE_TRUNC/EXTRACT)가 전부고,
        비교연산자는 토크나이즈 단계에서 거부된다. 그래서 실패는 예외적이다:
        주로 `register_virtual_columns` 가 `extra_names` 로 허용한 **응답 모델 전용
        필드**(물리 컬럼이 아님)를 참조한 경우다.

        실패분은 여기서 빠지고 `fill_virtual_columns` 가 파이썬으로 계산한다.
        판정을 예외로 하는 이유: 번역기(`to_sql`)가 곧 가능 여부의 단일 출처다.
        """
        return self._sql_virtual

    def sql_row_virtuals(self) -> Dict[str, ColumnElement]:
        """행 값을 SQL 에서 읽을 Tier 2 vc — 번역된 것 중 Tier 3 와 겹치지 않는 것."""
        return {alias: expr for alias, expr in self._sql_virtual.items() if alias not in self._prebuilt_sql}

    def fill_virtual_columns(self, rows: Sequence[Any], sql_values: Optional[List[Dict[str, Any]]] = None) -> None:
        """Tier 2 가상 컬럼 값을 응답 객체에 채운다.

        `sql_values` 는 행마다 SQL 로 읽은 값이다(`QueryResult.values`) — 번역된 vc 는
        거르고 정렬한 그 식의 값을 그대로 쓴다. 번역되지 않은 vc(응답 모델 전용 필드를 쓰는 식)와
        SQL 로 읽은 값이 없는 행만 파이썬으로 계산한다.
        Tier 3 는 쿼리가 이미 값을 실어 왔으므로 건너뛴다 — **어느 티어가 남았는지
        판정하는 것이 이 클래스의 일이다.** 예전에는 이 루프가 query_executor 에
        있어서, 밖에서 `get_sql_resolved_columns()` 로 내부 상태를 캐물어 조율했다
        (그 접근자는 이 메서드가 들어오면서 소비자가 0이 돼 함께 제거).

        alias 오름차순으로 계산한다. 가상 컬럼끼리의 참조는 등록 단계에서 거부되므로
        (`register_virtual_columns` → ExpressionParser.validate) 보통은 순서가 무의미
        하지만, **alias 가 응답 모델의 선언 필드와 겹치면 실제로 결과가 달라진다** —
        그 칸은 setattr 로 덮여서 뒤 수식이 덮인 값을 읽는다. 실측: alias `buyer` 를
        덮어쓰면 뒤 alias 의 `{buyer}` 가 덮인 값을 본다.

        실패는 칸 단위로 삼키고 경고만 남긴다: 수식 하나가 특정 행에서 터졌다고 표
        전체가 500 나는 것보다 그 칸이 비는 게 낫다 (수식 자체의 오류는 등록 단계에서
        이미 400 으로 걸러진다).
        """
        # 건너뛰는 것은 Tier 3(_prebuilt_sql) 뿐이다 — 쿼리가 이미 값을 실어 왔다.
        pending = sorted(
            (alias, vc_def) for alias, vc_def in self._virtual_columns.items() if alias not in self._prebuilt_sql
        )
        if not pending:
            return

        from .expression import ExpressionParser

        for index, row in enumerate(rows):
            declared = getattr(type(row), "model_fields", {})
            for alias, vc_def in pending:
                try:
                    # SQL 로 읽은 값이 없으면 파이썬으로 계산한다
                    if sql_values is not None and alias in sql_values[index]:
                        val = _plain_sql_value(sql_values[index][alias], vc_def.type)
                    elif vc_def.type == "string":
                        val = ExpressionParser.evaluate_template(row, vc_def.expr)
                    else:
                        val = ExpressionParser.evaluate(row, vc_def.expr)
                        if isinstance(val, float) and not math.isfinite(val):
                            val = None
                        if val is not None and vc_def.type == "boolean":
                            val = bool(val)
                    if alias in declared:
                        setattr(row, alias, val)
                    else:
                        # 응답 모델에 없는 alias 는 pydantic extra 로 흘려보낸다
                        if getattr(row, "__pydantic_extra__", None) is None:
                            object.__setattr__(row, "__pydantic_extra__", {})
                        row.__pydantic_extra__[alias] = val  # type: ignore[index]
                except Exception as e:
                    logger.warning(f"가상 컬럼 '{alias}' 계산 실패: {e}")

    def analyze_path(self, path: str) -> PathInfo:
        """경로를 분석하여 PathInfo 반환"""
        path_parts = path.split(".")

        if len(path_parts) == 1:
            # 단일 속성
            return self._analyze_single_attribute(path_parts[0])
        else:
            # 중첩 경로
            return self._analyze_nested_path(path_parts)

    def register_virtual_columns(
        self,
        mapping: Dict[str, VirtualColumnDef],
        response_model: type | None = None,
        resolve=None,
        authorize=None,
    ) -> None:
        """프론트에서 전달된 가상 컬럼 등록

        `authorize` 는 식별자 하나를 경로 정책에 대어 보는 콜백이다(허용 밖이면 예외).
        **검증·해석보다 먼저** 부른다 — 해석기(`resolve`)는 관계 경로에 조인을 걸기 때문에,
        허용 검사가 뒤에 있으면 거절할 경로의 조인이 이미 쿼리에 붙어 있다.

        response_model이 주어지면 해당 모델의 model_fields + computed_fields도 허용 식별자에 포함.
        (model_validate 후 Python 레벨에서 평가하므로 response model 속성 참조 가능)

        `resolve` 는 관계 경로 해석기(QueryBuilder.resolve_column)다. 주면 수식이
        `{item.code}` 처럼 관계를 참조할 수 있다 — 라벨 축(`[{item.code}]{item.name}`)이
        이 경로로 성립한다.
        """
        from .expression import ExpressionParser

        extra_names = response_field_names(response_model)
        relationships = set(getattr(getattr(self._inspector, "relationships", None), "keys", lambda: [])())
        for alias, vc_def in mapping.items():
            # 표의 열 · 관계와 같은 이름이면 그 이름이 가상 열을 가리킨다 — soft delete 열(`deleted`)을
            # 덮으면 지운 행이 샜다. 숨긴 열도 막는다(응답에 없을 뿐 표의 열이다).
            if alias in self.columns or alias in self.relations or alias in relationships:
                raise ValueError(f"'{alias:.60}': 표의 열 이름과 겹친다")
            try:
                if authorize is not None:
                    for identifier in ExpressionParser.referenced_identifiers(vc_def.expr, vc_def.type):
                        authorize(identifier)
                if vc_def.type == "string":
                    ExpressionParser.validate_template(
                        self.model, vc_def.expr, extra_names=extra_names, resolve=resolve
                    )
                else:
                    ExpressionParser.validate(self.model, vc_def.expr, extra_names=extra_names, resolve=resolve)
            except ValueError as e:
                raise ValueError(f"'{alias:.60}': {e}") from e
            self._virtual_columns[alias] = vc_def
            # 등록 즉시 SQL 번역을 시도해 결과를 고정한다 — 이후 조회 경로는 이 dict 만 본다.
            try:
                if vc_def.type == "string":
                    sql = ExpressionParser.template_to_sql(self.model, vc_def.expr, resolve=resolve)
                else:
                    sql = ExpressionParser.to_sql(self.model, vc_def.expr, resolve=resolve)
                    if vc_def.type == "boolean":
                        # 수식은 산술뿐이라 숫자가 나온다 — 행 값(`bool(val)`)과 클라이언트처럼
                        # '0 이 아니면 참'. 그냥 두면 필터 `equals true` 가 `expr = 1` 로
                        # 번역돼 2 · -1 같은 값을 놓치고, 정렬 · 그룹 · count_true 도 숫자로 돈다.
                        # NULL(0 으로 나눔)은 `NULL <> 0` 이 NULL 이라 참도 거짓도 아니다.
                        sql = sql != 0
                self._sql_virtual[alias] = sql
            except Exception as e:  # noqa: BLE001 — 번역 실패는 폴백 신호일 뿐이다
                logger.debug("가상 컬럼 '%s' SQL 번역 불가 — 파이썬 폴백: %s", alias, e)

    def auto_discover_computed_fields(self, response_model: type) -> None:
        """response model의 computed_field를 자동으로 SQL expression으로 변환.

        proxy 객체로 hybrid_property를 호출하여 ColumnElement를 추출.
        단순 산술식만 자동 변환 가능. 조건문/문자열 포매팅은 건너뜀.
        이미 _virtual_columns에 등록된 필드는 건너뜀 (프론트 요청 우선).
        """
        computed = getattr(response_model, "model_computed_fields", {})
        if not computed:
            return

        # group 패키지가 이 모듈을 거꾸로 import 하므로 여기서 늦게 부른다
        from kokotable_server.query.expression import translate_computed_field, uses_python_floor_ops

        table_columns = set(self.columns.keys())
        proxy = _SqlProxy(self.model)

        for name, info in computed.items():
            # 이미 등록된 것은 건너뜀
            if name in self._virtual_columns or name in self._prebuilt_sql:
                continue
            # 테이블에 이미 있는 물리 컬럼이면 건너뜀
            if name in table_columns:
                continue

            # fget 추출
            prop = getattr(info, "wrapped_property", None)
            if prop is None:
                continue
            fget = getattr(prop, "fget", None)
            if fget is None:
                continue

            # proxy로 호출하여 SQL expression 추출 시도
            try:
                proxy._accessed_non_columns.clear()
                result = fget(proxy)
            except Exception:
                continue

            # 비-컬럼 속성 참조 시 (다른 computed_field 등) 건너뜀
            if proxy._accessed_non_columns:
                logger.debug(f"computed_field '{name}' 자동변환 건너뜀: 비-컬럼 참조 {proxy._accessed_non_columns}")
                continue

            # `//` · `%` 는 SQLAlchemy 기본 연산이 SQL 의 0 쪽 자름이라, 파이썬 뜻(내림)으로 다시 번역한다
            if isinstance(result, ColumnElement) and uses_python_floor_ops(fget):
                try:
                    result = translate_computed_field(
                        fget, self.model, wrap_column=lambda c: coalesce(func.nullif(c, nan_float()), 0)
                    )
                except Exception:
                    result = None
                if not isinstance(result, ColumnElement):
                    logger.debug(f"computed_field '{name}' 자동변환 건너뜀: // · % 를 파이썬 뜻으로 옮기지 못함")
                    continue

            # ColumnElement가 아니면 건너뜀 (if문 등으로 스칼라 반환된 경우)
            if not isinstance(result, ColumnElement):
                logger.debug(
                    f"computed_field '{name}' 자동변환 건너뜀: 결과가 ColumnElement가 아님 ({type(result).__name__})"
                )
                continue

            # 반환 타입에서 column_type 추론
            return_type = getattr(fget, "__annotations__", {}).get("return")
            col_type: ColumnType = "number"
            if return_type is str:
                col_type = "text"
            elif return_type is bool:
                col_type = "boolean"

            self._prebuilt_sql[name] = result
            self._prebuilt_types[name] = col_type
            logger.debug(f"computed_field '{name}' 자동변환 성공 (type={col_type})")

    def _infer_hybrid_type(self, attr_name: str) -> ColumnType:
        """hybrid_property의 반환 타입 추론"""
        # hybrid_property의 expression을 호출해서 타입 확인 시도
        try:
            expr = getattr(self.model, attr_name)
            if hasattr(expr, "type"):
                return self._get_sqlalchemy_column_type(expr)
        except Exception:
            pass
        return "number"  # 기본값: 대부분 계산 컬럼은 숫자

    def _analyze_single_attribute(self, attr_name: str) -> PathInfo:
        """단일 속성 분석"""
        # 일반 컬럼인 경우
        if attr_name in self.columns:
            column = self.columns[attr_name]
            column_type = self._get_sqlalchemy_column_type(column)

            path_info = PathInfo(attr_name, column_type, False)
            path_info.sqlalchemy_column = column
            path_info.final_model = self.model
            path_info.final_attribute = attr_name
            return path_info

        # Tier 1: hybrid_property
        elif attr_name in self._hybrid_properties:
            column_type = self._infer_hybrid_type(attr_name)
            path_info = PathInfo(attr_name, column_type, False)
            path_info.final_model = self.model
            path_info.final_attribute = attr_name
            return path_info

        # Tier 2: 동적 가상 컬럼 (hybrid_method)
        elif attr_name in self._virtual_columns:
            vc_def = self._virtual_columns[attr_name]
            vc_type: ColumnType = "number"
            if vc_def.type == "string":
                vc_type = "text"
            elif vc_def.type == "boolean":
                vc_type = "boolean"
            path_info = PathInfo(attr_name, vc_type, False)
            path_info.final_model = self.model
            path_info.final_attribute = attr_name
            return path_info

        # Tier 3: response model computed_field 자동 추출
        elif attr_name in self._prebuilt_sql:
            col_type = self._prebuilt_types.get(attr_name, "number")
            path_info = PathInfo(attr_name, col_type, False)
            path_info.final_model = self.model
            path_info.final_attribute = attr_name
            return path_info

        # 관계인 경우
        elif attr_name in self.relations:
            cardinality = self._get_relation_cardinality(attr_name)

            path_info = PathInfo(attr_name, "relation", False)
            path_info.relationships = [
                {"name": attr_name, "cardinality": cardinality, "model": _source_name(self.model)}
            ]
            path_info.final_model = self._get_related_model(attr_name)
            path_info.final_attribute = attr_name
            return path_info

        else:
            raise ValueError(f"속성 {attr_name}가 {_source_name(self.model)}에 존재하지 않습니다.")

    def _analyze_nested_path(self, path_parts: List[str]) -> PathInfo:
        """중첩 경로 분석"""
        current_model = self.model
        current_inspector = self
        relationships = []

        # 마지막 속성을 제외한 모든 경로는 관계여야 함
        for i, part in enumerate(path_parts[:-1]):
            if part not in current_inspector.relations:
                raise ValueError(f"관계 {part}가 {_source_name(current_model)}에 존재하지 않습니다.")

            # 관계 정보 수집
            cardinality = current_inspector._get_relation_cardinality(part)
            relationships.append({"name": part, "cardinality": cardinality, "model": _source_name(current_model)})

            # 다음 모델로 이동
            try:
                current_model = current_inspector._get_related_model(part)
                current_inspector = ColumnInspector(current_model)
            except Exception as e:
                raise ValueError(f"관계 {part}의 대상 모델을 찾을 수 없습니다: {e}")

        # 마지막 속성 분석
        final_attr = path_parts[-1]
        final_path_info = current_inspector._analyze_single_attribute(final_attr)

        # 중첩 경로 정보 구성
        full_path = ".".join(path_parts)
        column_type = cast(ColumnType, final_path_info.column_type)
        path_info = PathInfo(full_path, column_type, True)
        path_info.relationships = relationships
        path_info.final_model = current_model
        path_info.final_attribute = final_attr
        path_info.sqlalchemy_column = final_path_info.sqlalchemy_column

        return path_info

    def _get_sqlalchemy_column_type(self, column) -> ColumnType:
        """SQLAlchemy 컬럼의 타입을 분석"""
        column_type_str = str(column.type).lower()

        # 정수형
        if any(t in column_type_str for t in ["integer", "int", "bigint", "smallint"]):
            return "number"
        # 실수형
        elif any(t in column_type_str for t in ["float", "real", "double", "decimal", "numeric"]):
            return "number"
        # 날짜/시간형
        elif any(t in column_type_str for t in ["datetime", "date", "time", "timestamp"]):
            return "date"
        # 불린형
        elif any(t in column_type_str for t in ["boolean", "bool"]):
            return "boolean"
        # 기본값은 텍스트
        else:
            return "text"

    def _get_relation_cardinality(self, relation_name: str) -> str:
        """관계의 카디널리티를 반환"""
        if relation_name not in self.relations:
            raise ValueError(f"관계 {relation_name}가 존재하지 않습니다.")

        relationship = self.relations[relation_name]

        # 1. 일반적인 SQLModel Relationship 처리
        if hasattr(relationship, "sa_relationship") and relationship.sa_relationship is not None:
            sa_rel = relationship.sa_relationship
            current_is_list = sa_rel.uselist

            # back_populates 확인
            if hasattr(sa_rel, "back_populates") and sa_rel.back_populates:
                try:
                    related_model = sa_rel.entity.class_
                    if hasattr(related_model, "__sqlmodel_relationships__"):
                        back_rel_name = sa_rel.back_populates
                        if back_rel_name in related_model.__sqlmodel_relationships__:
                            back_relationship = related_model.__sqlmodel_relationships__[back_rel_name]
                            if hasattr(back_relationship, "sa_relationship") and back_relationship.sa_relationship:
                                back_sa_rel = back_relationship.sa_relationship
                                back_is_list = back_sa_rel.uselist

                                if not current_is_list and not back_is_list:
                                    return "1:1"
                                elif not current_is_list and back_is_list:
                                    return "N:1"
                                elif current_is_list and not back_is_list:
                                    return "1:N"
                                else:
                                    return "N:N"
                except Exception as e:
                    logger.warning(f"back_populates 분석 실패: {e}")

            # fallback
            return "1:N" if current_is_list else "N:1"

        # 2. sa_relationship_kwargs를 사용한 경우의 fallback
        try:
            mapper = sa_inspect(self.model)
            if hasattr(mapper, "relationships") and relation_name in mapper.relationships:
                sa_relationship = mapper.relationships[relation_name]
                current_is_list = sa_relationship.uselist

                # 외래키를 통한 추정
                if hasattr(sa_relationship, "direction"):
                    try:
                        from sqlalchemy.orm import MANYTOMANY, MANYTOONE, ONETOMANY

                        # ONETOONE은 최신 버전에만 있으므로 제외
                        direction = sa_relationship.direction

                        if direction == MANYTOONE:
                            return "N:1"
                        elif direction == ONETOMANY:
                            return "1:N" if current_is_list else "1:1"
                        elif direction == MANYTOMANY:
                            return "N:N"
                        # ONETOONE 처리는 다른 방식으로
                        elif str(direction).endswith("ONETOONE"):
                            return "1:1"
                    except ImportError:
                        # direction 상수들을 import할 수 없는 경우
                        pass

                # uselist로 추정
                return "1:N" if current_is_list else "N:1"

        except Exception as e:
            logger.warning(f"SQLAlchemy mapper로 카디널리티 분석 실패: {e}")
            pass  # 에러 메시지만 출력하고 계속 진행
        # 3. 타입 힌트로 추정
        try:
            if hasattr(self.model, "__annotations__"):
                annotation = self.model.__annotations__.get(relation_name)
                if annotation:
                    if hasattr(annotation, "__origin__") and annotation.__origin__ in (list, List):
                        return "1:N"
                    else:
                        return "N:1"  # 단일 객체로 추정
        except Exception as e:
            logger.warning(f"타입 힌트로 카디널리티 분석 실패: {e}")

        # 4. 외래키 필드 존재 여부로 추정
        try:
            # 현재 모델에 {relation_name}_idx 또는 {relation_name}_id 필드가 있으면 N:1
            fk_field_names = [f"{relation_name}_idx", f"{relation_name}_id", f"{relation_name.rstrip('s')}_id"]
            for fk_name in fk_field_names:
                if fk_name in self.columns:
                    return "N:1"
        except Exception:
            pass

        logger.warning(f"관계 {relation_name}의 카디널리티를 확정할 수 없음, N:1로 추정")
        return "N:1"  # 기본값

    def _get_related_model(self, relation_name: str) -> type[SQLModel]:
        """관계의 대상 모델을 반환"""
        if relation_name not in self.relations:
            raise ValueError(f"관계 {relation_name}가 존재하지 않습니다.")

        relationship = self.relations[relation_name]

        # 일반적인 SQLModel Relationship
        if hasattr(relationship, "sa_relationship") and relationship.sa_relationship is not None:
            if hasattr(relationship.sa_relationship, "entity"):
                return relationship.sa_relationship.entity.class_

        # sa_relationship_kwargs를 사용한 경우의 fallback
        # SQLAlchemy inspector를 통해 관계 정보 확인
        try:
            mapper = sa_inspect(self.model)
            if hasattr(mapper, "relationships") and relation_name in mapper.relationships:
                sa_relationship = mapper.relationships[relation_name]
                if hasattr(sa_relationship, "entity"):
                    return sa_relationship.entity.class_
        except Exception as e:
            logger.warning(f"SQLAlchemy inspector로 관계 분석 실패: {e}")

        # 타입 힌트에서 추출 시도
        try:
            if hasattr(self.model, "__annotations__"):
                annotation = self.model.__annotations__.get(relation_name)
                if annotation and hasattr(annotation, "__origin__"):
                    # List[Model] 형태인 경우
                    if annotation.__origin__ in (list, List):
                        return annotation.__args__[0]
                elif annotation and isinstance(annotation, type):
                    # 직접 Model 타입인 경우
                    return annotation
        except Exception as e:
            logger.warning(f"타입 힌트에서 관계 모델 추출 실패: {e}")

        raise ValueError(
            f"관계 {relation_name}의 대상 모델을 찾을 수 없습니다: sa_relationship이 None이거나 접근할 수 없습니다."
        )


def _name_of(model) -> str:
    return getattr(model, "__name__", None) or getattr(model, "name", None) or "source"


@dataclass(frozen=True)
class Join:
    """경로가 지나는 관계 하나의 조인 — 문장을 만들 때 건다."""

    alias: Any
    on: Tuple  # `Select.join` 의 인자
    isouter: bool
    to_one: bool = False  # 대상의 기본 키로 잇는 LEFT 조인 — 걸어도 행 수가 그대로라, 건수는 조건이 읽을 때만 건다


def primary_key(entity: Any) -> List[ColumnElement]:
    """모델이나 그 별칭의 기본 키 — 열 이름이 필드 이름과 달라도 찾는다."""
    mapper = sa_inspect(entity).mapper
    return [getattr(entity, mapper.get_property_by_column(column).key) for column in mapper.primary_key]


class PathResolver:
    """중첩 경로 해석 클래스

    **매핑된 속성만 해석한다** (컬럼·hybrid_property·관계 — `path_policy.attribute_kind`).
    예전에는 `hasattr`/`getattr` 로 판정해서 `__class__`·`metadata`·메서드 같은 이름이
    SQL 표현식 자리까지 내려갔다. 경로 **허용 여부**는 여기가 아니라
    `QueryBuilder.authorize_path()` 가 먼저 판정한다 — 이 클래스는 "해석 가능한가" 만 본다.
    """

    def __init__(self, model: type[SQLModel], column_inspector: Optional["ColumnInspector"] = None):
        self.model = model
        self.column_inspector = column_inspector
        self.joins = {}  # 조인 정보 저장 {join_path: alias}
        self.join_counter = 0  # 별칭 생성용 카운터

    def resolve_nested_path(self, path: str) -> Tuple[ColumnElement, List[Tuple]]:
        """중첩된 경로를 해석하여 최종 컬럼과 필요한 조인들을 반환

        조인 목록의 각 항목은 `(관계 속성, 대상 별칭, 조인 경로)` 이고, 관계 속성은 **왼쪽
        엔티티(루트 또는 앞 hop 의 별칭)에 묶인** 속성이다 — 그래야 `a.b.c` 의 두 번째
        조인이 `alias_0.b` 에서 출발한다.
        """
        if "." not in path:
            # Tier 3: response model computed_field 자동 추출 (prebuilt SQL)
            if self.column_inspector and path in self.column_inspector._prebuilt_sql:
                return self.column_inspector._prebuilt_sql[path], []

            # Tier 2: 동적 가상 컬럼 — 등록 시 번역해 둔 표현식을 그대로 쓴다.
            # 여기서 다시 번역하면 관계 경로 해석기(resolve)가 없어 `{item.code}` 를
            # 참조하는 수식이 깨진다. 조인도 등록 시점에 이미 걸려 있다.
            if self.column_inspector and path in self.column_inspector._sql_virtual:
                return self.column_inspector._sql_virtual[path], []

            if attribute_kind(self.model, path) is None:
                raise ValueError(f"속성 '{path}'가 모델에 존재하지 않습니다")
            # selectable(subquery/CTE) 소스는 컬럼이 속성이 아니라 `.c` 에 있다.
            # 모델은 `Model.attr`, selectable 은 `sub.c[attr]` — 여기가 그 차이를 흡수하는
            # 유일한 자리다 (관계는 없으므로 점 경로는 아래 분기에서 그대로 거절된다).
            if is_selectable(self.model):
                return self.model.c[path], []
            return getattr(self.model, path), []

        parts = path.split(".")
        current_model = self.model
        current_entity = self.model  # 다음 hop 의 왼쪽 — 루트 또는 앞 hop 의 별칭
        join_path_parts: List[str] = []
        planned: List[Tuple] = []  # 끝까지 해석된 뒤에만 self.joins 에 등록한다

        for part in parts[:-1]:
            prop = relationship_property(current_model, part)
            if prop is None:
                raise ValueError(f"관계 '{part}'가 모델 '{_name_of(current_model)}'에 존재하지 않습니다")
            join_path_parts.append(part)
            join_path = ".".join(join_path_parts)
            target_model = prop.mapper.class_
            alias = self.joins.get(join_path)
            if alias is None:
                alias = next((a for p, a, _ in planned if p == join_path), None)
            if alias is None:
                alias = aliased(target_model, name=f"alias_{self.join_counter + len(planned)}")
                planned.append((join_path, alias, getattr(current_entity, part)))
            current_entity = alias
            current_model = target_model

        final_attr = parts[-1]
        if attribute_kind(current_model, final_attr) is None:
            raise ValueError(f"속성 '{final_attr}'가 모델 '{_name_of(current_model)}'에 존재하지 않습니다")

        # 해석이 끝났다 — 이제서야 별칭을 등록한다. 중간에 실패한 경로가 별칭만 남기면
        # 같은 앞마디를 쓰는 다음 경로가 조인 없이 그 별칭을 참조해 SQL 이 깨진다.
        aliases_needed = []
        for join_path, alias, relationship_attr in planned:
            self.joins[join_path] = alias
            self.join_counter += 1
            aliases_needed.append((relationship_attr, alias, join_path))

        return getattr(current_entity, final_attr), aliases_needed


def check_relationship_deleted_columns(model: Type[SQLModel], mapping: Mapping[str, Optional[str]]) -> None:
    """`relationship_deleted_columns` 의 관계나 컬럼 이름이 틀렸으면 ValueError — 그냥 두면 삭제된 자식이 응답에 나간다.

    N:1 도 받지 않는다. 살아 있는 행이 가리키는 부모는 삭제됐어도 보여 준다(`QueryBuilder._live_criteria`).
    """
    for path, column in mapping.items():
        *parents, name = path.split(".")
        parent = resolve_relationship_path(model, parents)
        prop = None if parent is None else relationship_property(parent, name)
        if prop is None or prop.direction is MANYTOONE:
            raise ValueError(f"relationship_deleted_columns: {_name_of(model)} 에 1:N 관계 '{path}' 가 없습니다")
        child = prop.mapper.class_
        if column is not None and attribute_kind(child, column) not in ("column", "hybrid"):
            raise ValueError(f"relationship_deleted_columns: '{path}' 의 {child.__name__} 에 컬럼 '{column}' 가 없습니다")


def _response_relations(model: Type[SQLModel], response: type) -> Optional[Dict[str, Optional[type]]]:
    """응답 모델이 행에서 읽는 관계와 그 안의 모델 — 알 수 없으면 None(전부 미리 읽는다).

    모델의 파이썬 속성 · hybrid 를 읽는 필드나 행 전체를 받는 검증기가 있으면 그 안에서 어떤 관계를 쓸지 모른다.
    빼 버리면 행마다 따로 읽어(N+1) 오히려 느려진다.
    """
    validators = response.__pydantic_decorators__.model_validators.values()
    if any(validator.info.mode != "after" for validator in validators):
        return None
    relations: Dict[str, Optional[type]] = {}
    for name, info in response.model_fields.items():
        source = name if info.validation_alias is None else info.validation_alias
        if not isinstance(source, str):
            return None
        kind = attribute_kind(model, source)
        if kind == "relationship":
            relations[source] = _nested_model(info.annotation)
        elif kind != "column" and hasattr(model, source):
            return None
    return relations


@dataclass(frozen=True)
class ReadNode(Node):
    """표가 읽는 만큼만 남긴 관계 나무 — 응답 모델이 보여 주는 관계에서 `without` 을 뺀 것."""

    response: Optional[type] = None
    without: FrozenSet[Tuple[type, str]] = frozenset()
    passed: Tuple[type, ...] = ()  # 지나온 응답 모델

    @cached_property
    def children(self) -> Dict[str, Node]:
        shown = None if self.response is None else _response_relations(self.model, self.response)
        left_out = {name for model, name in self.without if model is self.model}
        if shown is not None and left_out & shown.keys():
            raise ValueError(f"without: 응답 모델 {self.response.__name__} 이 보여 주는 관계입니다 — {sorted(left_out & shown.keys())}")
        found = {}
        for link in sa_inspect(self.model).relationships:
            name, target = link.key, link.mapper.class_
            nested = shown.get(name) if shown else None
            back = target in self.above  # 되돌아가는 관계는 응답이 보여 줄 때만 읽는다
            if back and nested and nested in (*self.passed, self.response):
                raise ValueError(
                    f"{self.response.__name__}.{name}: {nested.__name__} 이 자기 안에 다시 들어 있습니다. "
                    "되돌아가는 관계는 한 층만 읽으므로 안쪽에는 그 칸이 없는 모델을 적습니다"
                )
            if (back and nested is None) or name in left_out or (shown is not None and name not in shown):
                continue
            path = f"{self.path}.{name}".lstrip(".")
            passed = (*self.passed, self.response) if self.response else self.passed
            found[name] = ReadNode(target, link, (*self.above, self.model), path, nested, self.without, passed)
        return found

    @property
    def loaded(self) -> List[Node]:
        return super().loaded if self.response is None else list(self.children.values())

    def walk(self, depth: int) -> Iterator[Node]:
        """이 마디부터 관계를 `depth` 번 지난 곳까지."""
        yield self
        for child in self.children.values() if depth else ():
            yield from child.walk(depth - 1)


def deleted_filtered_loads(
    model: Type[SQLModel],
    relationship_deleted_columns: Optional[Mapping[str, Optional[str]]] = None,
    *,
    include_deleted: bool = False,
    only: Optional[Set[str]] = None,
) -> List[ORMOption]:
    """모델의 1:N 관계에 selectinload 를 걸고, 선언된 관계는 deleted 자식을 제외한다.

    Args:
        relationship_deleted_columns: {관계 경로: 자식 deleted 컬럼명}. 점 경로(`details.parts`)는
            그 깊이까지 이어서 읽는다. 선언되지 않은 1:N 관계는 첫 단계만 필터 없이 eager load 된다
            (N+1 방지). 값이
            None 이면 "거르지 않음" 선언이다 (eager load 는 원래도 거르지 않고, 필터·정렬
            경로의 자동 soft delete 도 끈다 — `QueryBuilder._live_criteria`).
        include_deleted: True 면 필터를 걸지 않는다 (load_deleted / load_deleted_children).
        only: 미리 읽을 관계 이름. None 이면 전부.
    """
    mapping = dict(relationship_deleted_columns or {})
    loads: List[ORMOption] = []
    for prop in getattr(sa_inspect(model), "relationships", ()):
        prefix = f"{prop.key}."
        nested = {path.removeprefix(prefix): column for path, column in mapping.items() if path.startswith(prefix)}
        if only is not None and prop.key not in only:
            continue
        if prop.direction is not ONETOMANY and prop.key not in mapping and not nested:
            continue
        attr = getattr(model, prop.key)
        child = prop.mapper.class_
        deleted_column = None if include_deleted else mapping.get(prop.key)
        if deleted_column:
            attr = attr.and_(getattr(child, deleted_column) == False)  # noqa: E712  SQL 표현식 — is False 아님
        load = selectinload(attr)
        if nested:
            declared = {path.partition(".")[0] for path in nested}
            load = load.options(*deleted_filtered_loads(child, nested, include_deleted=include_deleted, only=declared))
        loads.append(load)
    return loads
