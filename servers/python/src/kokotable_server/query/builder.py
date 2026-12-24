import logging
from typing import Any, Dict, FrozenSet, Generic, Iterable, List, Mapping, Optional, Sequence, Tuple, TypeVar, Union, cast

from kokotable_server.errors import HTTPException
from kokotable_server.tree import Node, as_conditions, hide_deleted, loads, tree
from pydantic import BaseModel
from sqlalchemy import ColumnElement, Label, Select, SelectBase, UnaryExpression, and_, func, tuple_
from sqlalchemy import inspect as sa_inspect
from sqlalchemy.sql import FromClause, visitors
from sqlalchemy.sql.expression import ColumnClause
from sqlalchemy.sql.selectable import Subquery
from sqlmodel import Session, SQLModel, select

from ..limits import DEFAULT_LIMITS, TableLimits, check_filter_json_size, enforce_request_limits
from ..request import (
    ColumnFilter,
    GroupState,
    QueryResult,
    RequestInterpreter,
    SourceRequest,
    TableRequest,
)
from .filters.column import ANY_OF_SEPARATOR, ColumnFilterMixin
from .filters.global_search import GlobalFilterMixin
from .grouping import GroupMixin
from .grouping.aggregate import ADDED, AGGREGATION_SKIPPED_KEYS, ROW_KEY, GroupAggregation, inside
from .grouping.group import is_relationship
from .pagination import PaginationMixin
from .scope import (
    AllowedPaths,
    ColumnInspector,
    Join,
    PathPolicy,
    PathResolver,
    _name_of,
    attribute_kind,
    check_relationship_deleted_columns,
    deleted_filtered_loads,
    has_private_segment,
    is_selectable,
    primary_key,
    response_field_names,
)
from .sorting import SortingMixin

T = TypeVar("T", bound=SQLModel)
logger = logging.getLogger(__name__)

# 기본 soft delete 컬럼명. 이 코드베이스에서 45/115 테이블 모델이 이 이름을 쓴다.
DEFAULT_DELETED_COLUMN = "deleted"


class _Auto:
    """`deleted_column` 미지정 — 모델을 보고 정한다.

    `None`(명시적 "soft delete 없음")과 구별해야 하므로 별도 sentinel 이다.
    """

    def __repr__(self) -> str:  # pragma: no cover - 디버깅 표시용
        return "AUTO"


AUTO = _Auto()


def _has_column(model, name: str) -> bool:
    """물리 컬럼 보유 여부. `hasattr` 은 property·관계·던더까지 참이라 쓰지 않는다."""
    table = getattr(model, "__table__", None)
    return table is not None and name in table.columns


def resolve_deleted_column(model, declared: Union[str, None, _Auto]) -> Optional[str]:
    """부모 soft delete 컬럼을 정한다. 이름 댄 컬럼이 없으면 선언 자체가 오류다 (조용히 무시하면 삭제분이 샌다)."""
    if isinstance(declared, _Auto):
        return DEFAULT_DELETED_COLUMN if _has_column(model, DEFAULT_DELETED_COLUMN) else None
    if declared is not None and not _has_column(model, declared):
        raise ValueError(f"{_name_of(model)} 에 soft delete 컬럼 '{declared}' 가 없습니다")
    return declared


def read_select(statement: SelectBase) -> Tuple[Select, Any, Dict[str, ColumnElement]]:
    """앱이 쓴 `select` → (바탕 문장, 표의 모델, 라벨 붙은 열).

    모델 하나를 통째로 고른 `select` 는 조건을 그 문장에 바로 붙인다. 그 밖(집계 · 열만 고른 것 · union)은
    서브쿼리로 감싸고 그 결과 열을 표의 열로 본다.
    """
    chosen = statement.column_descriptions if isinstance(statement, Select) else []
    models = [item["expr"] for item in chosen if item["expr"] is item.get("entity")]
    if len(models) != 1 or not isinstance(models[0], type):  # 별칭(`aliased(Order)`)은 타입이 아니다
        source = statement.subquery()
        return Select(*source.c), source, {}  # sqlmodel 의 select 는 열이 하나면 행이 아니라 값을 준다
    model = models[0]
    cut = (statement._limit_clause, statement._offset_clause, statement._fetch_clause)
    if any(clause is not None for clause in cut) or statement._distinct or statement._group_by_clauses:
        raise ValueError(
            f"{model.__name__} 을 통째로 고른 select 에는 limit · offset · distinct · group_by 를 쓸 수 없다 — "
            "쪽은 요청이 정하고, 집계는 열만 골라 적는다"
        )
    labels: Dict[str, ColumnElement] = {}
    for item in chosen:
        name, expr = item["name"], item["expr"]
        if expr is model:
            continue
        if not name or name.startswith("_") or name in labels or attribute_kind(model, name) is not None:
            raise ValueError(f"select 에 더한 열의 이름이 없거나 {model.__name__} 의 열과 겹친다 — label() 로 다른 이름을 준다: {name}")
        labels[name] = expr.element if isinstance(expr, Label) else expr
    return statement.with_only_columns(model), model, labels


def _shown(path: str) -> str:
    """오류 메시지에 되돌려 줄 경로 — 클라이언트가 보낸 값이지만 길이는 자른다."""
    return path if len(path) <= 80 else path[:77] + "..."


class QueryBuilder(
    ColumnFilterMixin,
    GlobalFilterMixin,
    SortingMixin,
    PaginationMixin,
    GroupMixin,
    Generic[T],
):
    """QueryBuilder - Mixin 기반 오케스트레이터"""

    request: TableRequest

    def __init__(
        self,
        model: type[T],
        request_json: Optional[str] = None,
        request: Optional[SourceRequest] = None,
        session: Optional[Session] = None,
        deleted_column: Union[str, None, _Auto] = AUTO,
        relationship_deleted_columns: Optional[Mapping[str, Optional[str]]] = None,
        load_deleted: bool = False,
        *,
        with_deleted: Union[bool, Iterable[type]] = False,
        allowed_paths: AllowedPaths = None,
        extra_paths: Optional[Iterable[str]] = None,
        limits: Optional[TableLimits] = None,
        where: Any = None,
        pivot_paths: Sequence[str] = (),
    ):
        """
        Args:
            model: 표의 바탕. `select(...)` 를 주면 모델의 표시(`Deleted`)가 삭제를 정하고 `deleted_column` 과
                `relationship_deleted_columns` 는 보지 않는다. 모델이나 서브쿼리를 주면 이 둘이 정한다.
            deleted_column: 부모 soft delete 컬럼명. **미지정이면 모델을 보고 정한다** —
                `deleted` 컬럼이 있으면 살아있는 행만 읽는다. 컬럼의 존재가 곧 선언이라
                따로 말할 것이 없고, 말하지 않았다고 삭제분이 새면 안 된다. soft delete
                가 아니라고 **선언**하려면 `deleted_column=None` 을 명시한다.
            relationship_deleted_columns: {관계 경로: 자식 deleted 컬럼명}. build() 의 eager
                load WHERE 로 내려간다 — 부모의 soft delete 여부와 무관하다(두 개념은 직교).
                손자는 점 경로(`details.parts`)로 적는다. 틀린 이름은 ValueError 다.
            load_deleted: True 면 부모·자식 모두 삭제분까지 포함한다.
            with_deleted: True 는 `load_deleted` 와 같고, 모델의 목록을 주면 그 모델의 지운 행만 함께 읽는다.
            allowed_paths: 클라이언트가 이름 댈 수 있는 컬럼 경로 (`path_policy` 참고).
                None 이면 `apply_table_request(response_model=...)` 의 응답 모델에서 뽑고,
                응답 모델이 없으면 루트 모델의 컬럼만이다. `ALLOW_ALL_PATHS` 는 제한을 끈다.
                `PathPolicy` 를 그대로 줄 수도 있다(TableQuery 가 그렇게 넘긴다).
            extra_paths: 기본 허용 경로에 더할 경로 (`"items.*"` 형태 가능).
            limits: 요청 크기 상한 (`TableLimits`). None 이면 기본값.
            where: **모든** 생성 쿼리(목록·count·그룹 노드·집계·피벗 소스)에 걸리는 서버 조건 —
                테넌트·권한 스코프. 클라이언트 요청과 무관하게 항상 AND 로 걸린다.

        **요청은 복사해서 쓴다.** 빌더가 soft delete 조건을 얹고 집계 키를 펼치는 등 요청을
        고치는데, 호출자의 객체를 그대로 고치면 같은 요청을 두 번 쓰는 호출자가 앞 호출의
        흔적을 클라이언트 입력으로 다시 보낸다.
        """
        shown = load_deleted or with_deleted
        self.with_deleted: Union[bool, FrozenSet[type]] = shown if isinstance(shown, bool) else frozenset(shown)
        conditions = as_conditions(where)
        labels: Dict[str, ColumnElement] = {}
        self._root: Optional[Node] = None  # 앱이 `select(모델)` 로 준 표 — 삭제 · 미리 읽기 · 기본 정렬을 모델의 표시가 정한다
        if isinstance(model, SelectBase):
            self.base, model, labels = read_select(model)
            if not is_selectable(model):
                self._root = root = tree(model)

                def live(clause: Any) -> Any:
                    return hide_deleted(clause, root, self._shows_deleted)

                self.base_order = [live(item) for item in self.base._order_by_clauses]  # 요청의 정렬 뒤에 붙는다
                self.base = live(self.base.order_by(None))
                labels = {name: live(expr) for name, expr in labels.items()}
                conditions = [live(condition) for condition in conditions]
                if not self._shows_deleted(model):
                    conditions.extend(root.live(model))
        elif is_selectable(model):
            # 컬럼을 펼쳐서 고른다 — `select(sub)` 는 단일 엔티티 취급이라 exec 가 첫 컬럼만
            # 스칼라로 돌려준다(행이 사라진다).
            self.base = select(*model.c)
        else:
            self.base = select(model)
        self.model = model
        self.session = session
        self.group_aggregations: Mapping[str, GroupAggregation] = {}

        # 요청을 읽어 모으는 것 — 행 · 건수 · 그룹 · 피벗의 문장은 모두 여기서 마지막에 만든다 (`_statement`)
        self.conditions: List[ColumnElement] = conditions
        self.joins: Dict[str, Join] = {}  # {관계 경로: 조인}
        self.order: List[UnaryExpression] = []
        self.page: Optional[Tuple[int, int]] = None  # (offset, limit)
        self.labels = labels  # 앱이 모델 옆에 더 고른 열
        self.extras: Dict[str, ColumnElement] = dict(labels)  # 그룹과 피벗의 원본에 싣는 식 — computed_field · 투영 · 가상 열도

        self.limits = limits or DEFAULT_LIMITS
        # 경로 정책 — 응답 모델을 알아야 기본값이 정해지므로 apply_table_request 에서 확정한다.
        self._allowed_paths = allowed_paths
        self._extra_paths = list(extra_paths) if extra_paths else None
        self._policy_response_model: Optional[type] = None
        self.path_policy: Optional[PathPolicy] = (
            allowed_paths if isinstance(allowed_paths, PathPolicy) and not extra_paths else None
        )
        # 피벗의 축이 펼치는 목록만 구분한다. 권한 검사 전이므로 서버가 신뢰하는 경로와 섞지 않는다.
        self._expanded_paths = tuple(pivot_paths)
        self._line_conditions: Dict[str, List[ColumnElement]] = {}  # {값을 더할 목록: 그 목록에 건 필터} — 맞는 줄의 값만 더한다
        # 서버 코드가 이름 댄 경로·조건 — 클라이언트 경로 검사 대상이 아니다.
        self._declared_paths: set = set(labels)
        self._server_filters: List[ColumnFilter] = []
        self._server_filters_done = 0  # 조건으로 옮긴 수
        self._trusted_sorts: list = []
        # 경로 검사를 마친 집계 키 — computed_field 전개가 만든 키(`x__0`)까지 (register_columns)
        self._aggregation_keys_checked: set = set()
        # 자식 soft delete 는 build() 의 eager load 에서 WHERE 로 걸린다 (사후 필터 아님)
        self.relationship_deleted_columns = dict(relationship_deleted_columns or {})
        check_relationship_deleted_columns(model, self.relationship_deleted_columns)
        # 컴포넌트 초기화
        self.column_inspector = ColumnInspector(model)
        self.column_inspector.add_sql_columns(labels)
        self.path_resolver = PathResolver(model, self.column_inspector)
        self.request_interpreter = RequestInterpreter()

        # 상태 추적
        self.invalid_paths = []
        # 총 개수를 세는 문장을 앱이 바꿀 자리 — None 이면 이 빌더의 조건으로 센다 (`count`)
        self.row_count_query: Optional[Select] = None
        # 1:N 관계 중 응답이 읽는 것 — None 이면 전부 미리 읽는다 (TableQuery 가 채운다)
        self.response_relations: Optional[set] = None
        # 요청에 `globalFilterFields` 가 있을 때 전역 검색이 실제로 본 열 — 응답 `meta.globalFilterFields`
        self.global_filter_searched: Optional[List[str]] = None
        self._virtual_agg_map: dict = {}  # tuple computed_field collapse 맵
        # 그룹 모드 상태 — 정렬 · 쪽 · 그룹 문장이 읽는다 (Mixin 끼리 암묵 통신하지 않는다)
        self._group_state: Optional["GroupState"] = None
        # 요청 데이터 파싱 — 내부는 **항상 전체 모양**이다. 좁은 계약(SourceRequest)이
        # 들어오면 표 전용 필드를 기본값으로 채워 넓힌다. 그래야 조립 파이프라인이
        # 요청 종류를 되묻지 않고, 호출부 59곳도 그대로 돈다.
        if request_json:
            check_filter_json_size(request_json, self.limits)
            self.request = self.request_interpreter.interpret(request_json)
        elif isinstance(request, TableRequest):
            self.request = request.model_copy(deep=True)
        elif request is not None:
            self.request = TableRequest(**request.model_dump())
        else:
            self.request = TableRequest()
        # 클라이언트 요청의 크기 상한 — 서버 조건(soft delete)이 얹히기 **전에** 잰다.
        enforce_request_limits(self.request, self.limits)

        # 부모 soft delete — request 파싱 뒤에 걸어야 columnFilters 에 얹힌다.
        self.deleted_column = None if self._root else resolve_deleted_column(model, deleted_column)
        if self.deleted_column and not self._shows_deleted(model):
            self.add_column_filter(self.deleted_column, "equals", False)

    @classmethod
    def from_selectable(
        cls,
        selectable: FromClause,
        request: Optional[SourceRequest] = None,
        session: Optional[Session] = None,
        **kwargs: Any,
    ) -> "QueryBuilder":
        """집계 subquery/CTE 를 소스로 하는 빌더.

        타입만 다른 별도 경로가 아니다 — 내부는 동일하고, `model` 파라미터가
        모델 클래스를 전제로 선언돼 있어 **그 캐스팅을 여기 한 곳에 가둔다**
        (하위 헬퍼인 관계·선형 필터는 관계가 있는 모델 전용이라 union 을 흘리지 않는다).

        관계가 없으므로 점 경로는 400 이고, soft delete 도 없으므로 자동 판정을 끈다.
        계약: tests/test_selectable_source.py
        """
        return cls(
            model=cast(Any, selectable),
            request=request,
            session=session,
            deleted_column=None,
            **kwargs,
        )

    # ===== 오케스트레이션 =====
    def apply_global_filter(self, columns: Optional[List[str]] = None) -> "QueryBuilder":
        """TableRequest의 전역 필터를 Query에 적용

        Args:
            columns: 검색 대상 컬럼 경로 목록. None이면 자동탐색.
                     예: ["name", "code", "supplier.name"]
        """
        if not self.request:
            self.request = TableRequest()
        self._collect_server_filters()
        condition = self._search_condition(self.request.globalFilter, columns)
        if condition is not None:
            self.conditions.append(condition)
        return self

    # apply_sorting()은 SortingMixin에서 정의 (_group_state 참조)
    # apply_pagination()은 PaginationMixin에서 정의 (_group_state 참조)

    def project(self, paths: Iterable[str]) -> "QueryBuilder":
        """요청이 참조할 **관계 경유 컬럼**을 서브쿼리에 싣는다. 라벨은 경로 그대로다.

            QueryBuilder(BuyDetail, request=req).project(["item.code", "buy.status"])
            → SELECT ..., item.code AS "item.code", buy.status AS "buy.status"

        라벨을 따로 짓지 않는 이유: 이름이 곧 경로면 **매핑 선언이 사라진다.** 예전에는
        피벗마다 `{"item_code": "item.code"}` 같은 표를 손으로 들고 있었고, 그 표가
        `_raw_columns` 의 컬럼 목록과 따로 놀아 동기화 대상이 됐다. 점이 든 SQL 라벨은
        SQLAlchemy 가 인용해 주고(`AS "item.code"`) 서브쿼리 조회도 그대로 된다.

        물리 컬럼(점 없는 이름)은 조용히 건너뛴다 — `select(Model)` 이 이미 그 이름으로
        싣고 있어서 다시 얹으면 라벨 충돌(InvalidRequestError)이 난다. 다만 점 없는
        이름이 Tier1 hybrid_property(관계 집계 등, `column_inspector` 가 감지)면
        물리 컬럼이 아니므로 그 `.expression` 을 얹는다 — 안 그러면 서브쿼리(피벗의
        값 소스)에 실리지 않아 "없는 컬럼" 취급된다.

        **조인은 LEFT 다**(1:N 도). 부모가 없으면 값이 NULL 이어야지 행이 사라지면
        안 된다 (예: Buy.supplier_idx 는 nullable).

        `apply_table_request()` **전에** 호출한다 — 그룹 서브쿼리가 조립될 때 이
        컬럼들이 이미 있어야 축·집계 대상이 된다.
        """
        for path in paths:
            # 서버가 투영을 선언한 경로다 — 그룹·집계 축으로 이름 대도 된다.
            self._declared_paths.add(path)
            if "." not in path:
                if path in self.column_inspector._hybrid_properties:
                    self.extras[path] = getattr(self.model, path)
                elif path in self.column_inspector._prebuilt_sql:
                    # SQL 로 번역된 computed_field — 피벗 축 · 값으로 쓰면 서브쿼리에 실려야 한다
                    # (클라이언트 모드는 계산 열 값으로 피벗한다)
                    self.extras[path] = self.column_inspector._prebuilt_sql[path]
                continue
            column = self.resolve_column(path)
            if column is None:
                # 해석 실패를 None 으로 담으면 서브쿼리 조립의 `.label` 에서
                # AttributeError(500)가 된다 — invalid_paths 로 보내 400 계약을 따른다
                # (apply_table_request 이후의 project 호출은 소비자의 missing 가드 몫).
                self.invalid_paths.append(path)
                continue
            self.extras[path] = column
        return self

    def resolve_column(self, path: str):
        """경로 -> 컬럼. 필요한 조인을 **LEFT 로** 걸고 돌려준다 (중복 조인 없음).

        가상 컬럼 수식이 `item.code` 같은 단일 값 경로를 참조할 때도 이 함수를 쓴다.
        해석 실패는 None 이다: 호출자가 "물리 컬럼인가 / 응답 전용 필드인가"를
        마저 판단해야 해서 여기서 예외로 끊지 않는다.
        """
        try:
            column = self._column(path, isouter=True)
        except ValueError:
            return None
        return None if is_relationship(column) else column

    def _resolve_virtual_column(self, path: str):
        # 가상 열은 부모마다 값 하나다. 자식마다 펼치는 그룹·피벗의 투영과 다르다.
        if self.column_inspector.analyze_path(path).crosses_to_many:
            return None
        return self.resolve_column(path)

    # ===== 경로 허용 — 클라이언트 경로가 SQL 로 내려가는 유일한 관문 =====

    def _policy(self) -> PathPolicy:
        """이 빌더의 경로 정책. 응답 모델이 정해진 뒤(`apply_table_request`) 확정된다."""
        if self.path_policy is None:
            self.path_policy = PathPolicy.build(
                self.model,
                self._policy_response_model,
                allowed_paths=self._allowed_paths,
                extra_paths=self._extra_paths,
                max_depth=self.limits.max_path_depth,
            )
        return self.path_policy

    def _is_client_alias(self, path: str) -> bool:
        """요청이 등록한 가상 컬럼 alias 인가 — 모델 속성과 겹치면 alias 로 치지 않는다.

        겹치는 alias 를 허용 이름으로 치면 `{"password_hash": {"expr": "{name}"}}` 로
        등록한 뒤 집계 키 `password_hash` 가 서브쿼리의 **물리 컬럼**을 집는다(서브쿼리는
        물리 컬럼을 먼저 싣는다). 겹치면 그 이름은 정책이 판정한다.
        """
        if "." in path or path.startswith("_"):
            return False
        if path not in self.column_inspector._virtual_columns:
            return False
        return attribute_kind(self.model, path) is None

    def authorize_path(self, path: str, origin: str = "path") -> None:
        """클라이언트가 보낸 컬럼 경로 하나를 허용 정책에 대어 본다 — 아니면 HTTPException(400).

        **해석보다 먼저 부른다.** 없는 경로와 금지된 경로가 같은 응답(같은 문구)을 받아야
        "그 컬럼이 있는가" 가 새지 않는다. 문구에 물리 컬럼 목록을 싣지 않는다.

        허용되는 것: 정책(`PathPolicy.allows`) · 요청이 등록한 가상 컬럼 alias ·
        서버가 `project()` 로 선언한 경로.
        """
        if not isinstance(path, str) or not path:
            raise HTTPException(status_code=400, detail=f"{origin}: 컬럼 경로가 비어 있다")
        if path in self._declared_paths or self._is_client_alias(path):
            return
        policy = self._policy()
        if policy.allows(path):
            return
        if not has_private_segment(path) and policy.too_deep(path):
            raise HTTPException(
                status_code=400,
                detail=f"{origin}: 컬럼 경로가 너무 깊다 — '{_shown(path)}' (최대 {policy.max_depth} 단계)",
            )
        raise HTTPException(status_code=400, detail=f"{origin}: 허용되지 않은 컬럼 경로 — '{_shown(path)}'")

    # 짧은 이름 — Mixin 들이 쓴다
    _authorize = authorize_path

    def _authorize_vc_identifier(self, name: str) -> None:
        """가상 컬럼 수식 안의 식별자. 경로 정책에 더해 **응답 모델 전용 필드**(모델 속성이
        아닌 DTO 필드)도 허용한다 — 그 값은 이미 응답에 실리고, 파이썬 폴백으로만 계산된다."""
        if (
            "." not in name
            and not name.startswith("_")
            and name in response_field_names(self._policy_response_model)
            and attribute_kind(self.model, name) is None
        ):
            return
        self.authorize_path(name, "virtualColumns")

    def _shows_deleted(self, model: type) -> bool:
        return self.with_deleted if isinstance(self.with_deleted, bool) else model in self.with_deleted

    def _live_criteria(self, prop, target_entity, join_path: str):
        """1:N hop 의 대상이 soft delete 면 "살아있는 행만" 조건 — 아니면 None.

        필터·정렬·그룹 경로의 JOIN, 관계 필터의 EXISTS 가 쓴다. 1:N 만 건다:

        - 1:N 은 응답의 자식 목록도 eager load 에서 삭제분을 거른다(`relationship_deleted_columns`).
          경로가 삭제된 자식을 지나가면 응답에 없는 행으로 필터가 걸리고 값이 샌다.
        - N:1(`item.code`)은 걸지 않는다. 살아 있는 행이 삭제된 대상을 가리키는 것은 정상
          데이터이고 응답(관계 로드)도 그 대상을 그대로 보여 준다 — 거르면 "보이는 값으로
          검색이 안 되는" 행이 생기고, INNER 조인 경로에서는 부모 행이 사라진다.

        `select` 로 만든 표는 모델의 표시가 정한다. 그 밖에는 `relationship_deleted_columns[조인 경로]` 가
        우선이고(값이 None 이면 끈다), 없으면 루트와 같은 자동 판정(`deleted` 컬럼)이다.
        """
        if prop is None or not getattr(prop, "uselist", False) or self._shows_deleted(prop.mapper.class_):
            return None
        if self._root:
            column_name = tree(prop.mapper.class_).deleted
        elif join_path in self.relationship_deleted_columns:
            column_name = self.relationship_deleted_columns[join_path]
        else:
            column_name = DEFAULT_DELETED_COLUMN if _has_column(prop.mapper.class_, DEFAULT_DELETED_COLUMN) else None
        if not column_name:
            return None
        return getattr(target_entity, column_name) == False  # noqa: E712  SQL 표현식

    def _column(self, path: str, *, isouter: bool = False):
        """경로 -> 컬럼. 지나는 관계의 조인을 적어 둔다 — **모든 경로 조인의 유일한 입구.** 못 풀면 ValueError 다.

        N:1 은 늘 LEFT 다. INNER 면 고객이 없는 주문이 고객 열로 정렬 · 그룹 · 필터하는 순간 사라진다
        (클라이언트 모드와 나머지 세 백엔드는 남긴다). 1:N 은 자식마다 한 줄로 펼치는 그룹이라 INNER 고,
        투영(`resolve_column`)만 `isouter` 로 부모를 남긴다. 1:N 대상이 soft delete 면 ON 절에 "살아있는 행만" 을 붙인다 (`_live_criteria`).
        """
        column, needed = self.path_resolver.resolve_nested_path(path)
        for relationship_attr, alias, join_path in needed:
            prop = relationship_attr.property
            onclause = relationship_attr.of_type(alias)
            live = self._live_criteria(prop, alias, join_path)
            self.joins[join_path] = Join(
                alias,
                (onclause if live is None else onclause.and_(live),),
                isouter=isouter or not prop.uselist,
                to_one=prop._use_get,
            )
        return column

    def register_columns(self, response_model: type[SQLModel] | None = None) -> "QueryBuilder":
        """Tier 2/3 컬럼 등록 - 필터링 전에 호출"""
        if response_model:
            self.column_inspector.auto_discover_computed_fields(response_model)
        if self.request.virtualColumns:
            taken = next((alias for alias in self.request.virtualColumns if alias in self.labels), None)
            if taken is not None:
                raise HTTPException(status_code=400, detail=f"virtualColumns: '{taken}': 표의 열 이름과 겹친다")
            try:
                self.column_inspector.register_virtual_columns(
                    self.request.virtualColumns,
                    response_model=response_model or self.model,
                    resolve=self._resolve_virtual_column,
                    authorize=self._authorize_vc_identifier,
                )
            except ValueError as e:
                # 수식 오류는 요청 오류다 — 500 이 아니라 400 (문구에 물리 컬럼 목록을 싣지 않는다)
                raise HTTPException(status_code=400, detail=f"virtualColumns: {e}") from e
            # SQL 로 내려갈 수 있는 vc 는 서브쿼리 컬럼으로 올린다 — 그래야 GROUP BY /
            # 집계 대상이 된다 (라벨 축 `[{item_code}]{item_name}` 이 이 경로로 성립).
            self.extras.update(self.column_inspector.sql_virtual_columns())
        # 집계 키도 클라이언트 경로다 — computed_field 전개(아래)가 키를 바꾸기 전에 본다.
        # idx·deleted 는 집계가 원래 건너뛰는 키라(AggMixin) 값이 나가지 않는다 — 묻지 않는다.
        for key in list((self.request.aggregation or {}).keys()):
            if key not in AGGREGATION_SKIPPED_KEYS:
                self.authorize_path(key, "aggregation")
                self._check_aggregation(key)
        if response_model and getattr(self.request, "aggregation", None):
            from kokotable_server.query.grouping.aggregate import enrich_computed_fields

            # 대입이 아니라 병합이다 — 위에서 올린 vc 컬럼을 덮으면 그 축이 사라진다.
            computed_cols, self._virtual_agg_map = enrich_computed_fields(response_model, self.model, self.request)
            self.extras.update(computed_cols)
        # 전개 뒤의 키 — 검사를 마친 키에서 나온 것들이다 (AggMixin 이 다시 묻지 않는다)
        self._aggregation_keys_checked = set((self.request.aggregation or {}).keys())
        return self

    def _check_aggregation(self, key: str) -> None:
        """관계를 지나는 집계는 목록의 열만 한다 — 하나만 연결된 행의 값(`customer.balance`)은 주문마다 되풀이되고, 관계 자체는 값이 없다."""
        if key in self.extras or key in self.column_inspector.columns:
            return
        if "." not in key and attribute_kind(self.model, key) != "relationship":
            return
        try:
            info = self.column_inspector.analyze_path(key)
            if info.crosses_to_many and info.column_type != "relation":
                return
        except ValueError:
            pass
        raise HTTPException(status_code=400, detail=f"집계할 수 없는 열 — '{_shown(key)}'")

    def apply_table_request(
        self,
        apply_pagination: bool = True,
        global_filter_columns: Optional[List[str]] = None,
        response_model: type[SQLModel] | type[BaseModel] | None = None,
    ) -> "QueryBuilder":
        """TableRequest 기반으로 모든 필터링 적용 (순차 파이프라인)"""
        if not self.request:
            self.request = TableRequest()
        # 경로 정책의 기본값은 **호출자가 준** 응답 모델로 정한다 (없으면 루트 컬럼만).
        if self._policy_response_model is not response_model:
            self._policy_response_model = response_model
            if not isinstance(self._allowed_paths, PathPolicy) or self._extra_paths:
                self.path_policy = None
        self._check_global_filter_columns(global_filter_columns)
        # 응답 모델을 안 주면 모델 자신을 쓴다 — 다만 selectable(subquery/CTE) 소스는
        # 클래스가 아니라 SQL 요소라 그대로 두면 `if response_model:` 이 SQLAlchemy 의
        # __bool__ 로 들어가 TypeError 가 된다. 그런 소스는 computed_field 도 없으므로
        # None 이 정답이다 (행은 컬럼 그대로 나간다).
        if not response_model and getattr(self.model, "c", None) is None:
            response_model = self.model
        response_model = cast(type[SQLModel], response_model) if response_model is not None else None
        self.register_columns(response_model)
        for path in self._expanded_paths:
            self.resolve_column(path)  # 필터가 먼저 INNER 로 잇지 않게 — 피벗은 줄이 없는 주문도 남긴다
        self.apply_global_filter(columns=global_filter_columns)
        self.apply_column_filter()
        self.apply_grouping()
        self.apply_sorting()
        if apply_pagination:
            self.apply_pagination()

        self._reject_invalid_paths()
        return self

    def _check_global_filter_columns(self, columns: Optional[List[str]]) -> None:
        """서버가 선언한 전역검색 컬럼도 경로 정책 안이어야 한다 — 아니면 **설정 오류**(ValueError).

        클라이언트 탓이 아니므로 400 이 아니다. 허용 밖 컬럼을 전역검색이 훑으면 검색어가
        그 컬럼의 값을 캐는 오라클이 된다. 필요하면 `extra_paths` 에 더한다.
        """
        if not columns:
            return
        policy = self._policy()
        denied = [c for c in columns if c not in self._declared_paths and not policy.allows(c)]
        if denied:
            raise ValueError(
                f"global_filter_columns 가 허용 경로 밖이다: {denied} — "
                "extra_paths(또는 allowed_paths)에 더하거나 목록에서 뺀다"
            )

    def _reject_invalid_paths(self) -> None:
        """해석 못 한 경로가 하나라도 있으면 400 — 조용히 버리지 않는다.

        예전엔 `invalid_paths` 에 담아 두고 아무도 읽지 않았다. 그래서 컬럼명을 오타 내면
        WHERE 절이 통째로 빠진 채 200 이 나갔다 — 사용자는 걸렀다고 믿고 전량을 본다.
        정렬은 더 나쁘다: ORDER BY 가 사라져 기본 정렬조차 없는 상태로 LIMIT/OFFSET 이
        걸린다(페이지 간 순서 보장 상실).

        "필터가 안 먹었다"보다 "요청이 틀렸다"가 낫다. 걸리는 것은 전부 호출자의 오타이거나
        개명을 못 따라온 코드다.
        """
        if not self.invalid_paths:
            return
        # selectable(subquery/CTE) 소스에는 __name__ 이 없다 — 이름은 메시지용일 뿐이라
        # 여기서 AttributeError 로 바뀌면 400 이 500 이 된다.
        source = (
            getattr(self.model, "__tablename__", None)
            or getattr(self.model, "__name__", None)
            or getattr(self.model, "name", "source")
        )
        raise HTTPException(
            status_code=400,
            detail=f"{source}: 해석할 수 없는 컬럼 경로 — " + "; ".join(self.invalid_paths),
        )

    # ===== 쿼리 빌드 =====
    def _settle(self) -> None:
        """문장을 내주기 전에 먼저 부른다.

        조립 뒤에 `add_column_filter` 로 더한 서버 조건을 마저 싣고, 해석 못 한 경로가 남아 있으면 400 이다 —
        둘 다 조용히 넘기면 걸렀다고 믿은 채 전량이 나간다.
        """
        self._collect_server_filters()
        self._reject_invalid_paths()

    def _ordered(self) -> Select:
        query = self._statement().order_by(*self.order)
        return query if self.page is None else query.offset(self.page[0]).limit(self.page[1])

    def _lists(self) -> List[str]:
        """조인해 펼친 목록의 경로 — 그 줄 수만큼 표의 행이 겹친다."""
        return [
            path for path, join in self.joins.items() if getattr(getattr(join.on[0], "property", None), "uselist", False)
        ]

    def _row_keys(self) -> List[Tuple[ColumnElement, str]]:
        """펼친 목록이 있을 때 원본에 함께 싣는 기본 키 — 집계가 같은 주문과 같은 줄을 알아본다 (`Once`)."""
        entities = {path: self.joins[path].alias for path in self._lists()}
        if not entities:
            return []
        keys = [(key, path) for path, entity in {"": self.model, **entities}.items() for key in primary_key(entity)]
        return [
            *((key, f"{ROW_KEY}{i}.{path}") for i, (key, path) in enumerate(keys)),
            *((and_(*conditions), f"{ADDED}.{path}") for path, conditions in self._line_conditions.items()),
        ]

    def _expand_values(self, paths: Sequence[str]) -> None:
        """집계할 값의 목록을 붙인다 — 줄이 없는 주문도 남게 LEFT 로.

        그 목록에 건 필터는 맞는 줄의 값만 더하게도 한다. 어느 주문을 셀지는 이미 건 조건이 정하므로 값을 더해도 건수가
        바뀌지 않고, 줄은 목록마다 따로 고르므로 다른 값의 합도 바뀌지 않는다.
        """
        if self.invalid_paths:
            return  # 400 이 될 요청 — 필터를 다시 읽으면 같은 오류가 두 번 적힌다
        before = self._lists()
        for path in paths:
            self.resolve_column(path)
        added = [path for path in self._lists() if path not in before]
        owners = {max((path for path in added if name.startswith(f"{path}.")), key=len, default="") for name in paths}
        chosen, expanded = self.conditions, self._expanded_paths
        for path in added:
            if path not in owners:
                continue  # 지나기만 하는 목록 — 더할 값이 없다
            chain = tuple(f"{outer}." for outer in added if inside(path, outer))
            self.conditions, self._expanded_paths = [], (*expanded, f"{path}.")
            for batch in (self.request, *self.request.filterStages):
                on_lists = [
                    column_filter
                    for column_filter in batch.columnFilters
                    if any(part.strip().startswith(chain) for part in column_filter.id.split(ANY_OF_SEPARATOR))
                ]
                self._collect_filters(batch, on_lists)
            if self.conditions:
                self._line_conditions[path] = self.conditions
        self.conditions, self._expanded_paths = chosen, expanded

    def _statement(self, joins: Optional[Dict[str, Join]] = None) -> Select:
        """바탕 + 조인 + 조건. 행 · 건수 · 그룹 · 피벗이 모두 여기서 갈라진다."""
        joins = self.joins if joins is None else joins

        def joined(kept: Dict[str, Join]) -> Select:
            query = self.base
            for join in kept.values():
                query = query.join(*join.on, isouter=join.isouter)
            return query

        query = joined(joins).where(*self.conditions) if self.conditions else joined(joins)
        lists = [path for path in self._lists() if path in joins]
        if not lists or self._group_state is None or self._group_state.mode != "rows":
            return query
        # 펼친 그룹의 행 — 맞는 줄이 여럿이어도 주문은 한 번 나온다
        keys = primary_key(self.model)
        matched = query.add_columns(*(key.label(f"{ROW_KEY}{i}") for i, key in enumerate(keys))).subquery()
        found = select(*(matched.c[f"{ROW_KEY}{i}"] for i in range(len(keys))))
        rows = joined({p: j for p, j in joins.items() if not any(p == path or p.startswith(f"{path}.") for path in lists)})
        return rows.where((keys[0] if len(keys) == 1 else tuple_(*keys)).in_(found))

    @property
    def query(self) -> Select:
        """지금까지 모은 것으로 만든 행 문장 — 연결된 행을 읽는 설정은 `build()` 가 얹는다."""
        return self._ordered().add_columns(*(expr.label(name) for name, expr in self.labels.items()))

    @query.setter
    def query(self, query: Select) -> None:
        # 받은 문장에는 모은 것이 이미 다 들어 있다. 별칭은 `path_resolver` 가 기억하므로 뒤의 경로도 그 조인을 쓴다
        self.base, self.conditions, self.joins, self.order, self.page = query, [], {}, [], None

    def _count_joins(self) -> Dict[str, Join]:
        """건수에 드는 조인 — 기본 키로 잇는 관계는 행 수를 바꾸지 않으므로, 조건이 읽지 않으면 뺀다."""
        read = {
            element.table
            for condition in self.conditions
            for element in visitors.iterate(condition)
            if isinstance(element, ColumnClause)
        }
        needed = [path for path, join in self.joins.items() if not join.to_one or sa_inspect(join.alias).selectable in read]
        return {
            path: join
            for path, join in self.joins.items()
            if any(end == path or end.startswith(f"{path}.") for end in needed)
        }

    def get_row_count_query(self) -> Select:
        """페이지로 자르기 전의 전체 행 수를 세는 쿼리."""
        self._settle()
        # 앱이 `query` 를 통째로 바꿨으면 그 문장에 차례와 쪽이 들어 있다
        rows = self._statement(self._count_joins()).order_by(None).limit(None).offset(None)
        return select(func.count()).select_from(rows.subquery())

    def build(self) -> Select:
        """실행 가능한 최종 쿼리. **필터 조립의 끝이자 실행의 유일한 입구다.**

        1:N 관계에 selectinload 를 얹고(N+1 방지), 선언된 관계는 deleted 자식을
        로드 시점에 제외한다 — 조회 후 파이썬으로 걷어내지 않는다.
        """
        self._settle()
        if self._root:
            return self.query.options(*loads(self._root, self._shows_deleted))
        return self.query.options(
            *deleted_filtered_loads(
                self.model,
                self.relationship_deleted_columns,
                include_deleted=self.with_deleted is True,
                only=self.response_relations,
            )
        )

    def subquery(self):
        """조립된 쿼리 + 파생 컬럼(투영·가상)을 담은 서브쿼리.

        `build()` 가 ORM 엔티티 쿼리(eager load 포함)를 주는 반면 이쪽은 컬럼 집합이다.
        """
        self._settle()
        return self._build_filtered_subquery(self._ordered(), [])

    def source(self, paths: Iterable[str]) -> Subquery:
        """피벗의 원본 — 조건에 맞는 모든 행에 `paths` 의 값을 얹는다. 집계의 원본이라 차례도 쪽도 없다.
        축(`pivot_paths`)이 펼치지 않은 목록의 값은 그룹의 집계처럼 더한다.

        해석하지 못한 경로는 싣지 않는다. 없는 이름은 부르는 쪽이 모아서 알린다.
        """
        self._settle()
        paths = list(paths)
        self._expand_values(paths)
        self.project(paths)
        self.invalid_paths.clear()
        return self._build_filtered_subquery(self._statement(), self._row_keys())

    def virtual_row_values(self, session: Session, rows: Sequence[Any]) -> Optional[List[Dict[str, Any]]]:
        """SQL 로 번역된 가상 컬럼의 행 값 — 행마다 `{alias: 값}`, 행 순서 그대로.

        거르고 정렬한 **바로 그 SQL 식**을 읽는다. 파이썬으로 다시 계산하면 날짜(epoch 의 시간대 ·
        날짜가 없는 행)와 참거짓 · NULL 이 거르는 값과 어긋났다. `execute()` 는 행과 함께 읽어 `values` 에 두므로
        부를 일이 없다. 앱이 `build()` 를 직접 실행해 받은 행의 값을 기본 키로 한 번 더 읽는 자리다.
        기본 키가 없으면 None — 파이썬 폴백.
        """
        exprs = self.column_inspector.sql_row_virtuals()
        if not exprs or not rows:
            return None
        mapper = sa_inspect(self.model, raiseerr=False)
        keys = getattr(mapper, "primary_key", ())
        if getattr(self.model, "c", None) is not None or not keys:
            return None
        attributes = [mapper.get_property_by_column(key).key for key in keys]
        ids = [tuple(getattr(row, attribute, None) for attribute in attributes) for row in rows]
        labels = {alias: f"__vc_{i}" for i, alias in enumerate(exprs)}
        # 이 빌더의 쿼리(조인 · 조건 포함)에서 쪽 나눔 · 정렬만 뗀다 — 식이 기대는 조인 별칭이 그대로 있다
        base = self._statement().order_by(None).limit(None).offset(None)
        base = base.add_columns(*(expr.label(labels[alias]) for alias, expr in exprs.items()))
        values: Dict[tuple, Dict[str, Any]] = {}
        wanted = list(dict.fromkeys(i for i in ids if None not in i))
        for start in range(0, len(wanted), 500):
            chunk = wanted[start : start + 500]
            found = keys[0].in_([i[0] for i in chunk]) if len(keys) == 1 else tuple_(*keys).in_(chunk)
            rows_query = base.where(found).subquery()
            columns = [rows_query.c[name] for name in (*(key.name for key in keys), *labels.values())]
            for row in session.execute(select(*columns)):
                values[tuple(row[: len(keys)])] = dict(zip(labels, row[len(keys) :]))
        return [values.get(i, {}) for i in ids]

    def fill_virtual_columns(self, rows: Sequence[Any], sql_values: Optional[List[Dict[str, Any]]] = None) -> None:
        """실행 결과(응답 객체)에 가상 컬럼 값을 채운다 — `sql_values`(`QueryResult.values`)가 있으면 그 값을.

        조립·실행이 끝난 뒤 호출한다 — 티어 판정은 column_inspector 소유다.
        """
        self.column_inspector.fill_virtual_columns(rows, sql_values)

    def execute(self, session: Session) -> "QueryResult":
        """조립된 요청을 실행한다 — **모드 분기는 여기서 끝난다.**

        그룹이든 아니든 `QueryResult{total_count, rows, groups, values}` 하나로 돌려주므로
        호출자가 `execute_group()` 결과가 None 인지 보고 일반 경로를 손수 잇는
        보일러플레이트가 필요 없다 (그 복붙이 3곳에 있었다).

        DTO 변환과 응답 봉투는 여전히 밖의 몫이다 — 빌더는 행까지만 책임진다.
        """
        result = self.execute_group(session)
        if result is not None:
            return result
        return self._execute_rows(session)

    def _execute_rows(self, session: Session) -> "QueryResult":
        """건수와 이 쪽의 행. 식 열의 값은 행 문장이 함께 읽는다 — 거르고 정렬한 바로 그 식의 값이다."""
        total_count = self.count(session)
        formulas = self.column_inspector.sql_row_virtuals()
        # shortcut: 서브쿼리 표의 식은 파이썬이 채운다 — SQL 번역기가 `subquery.c` 의 열을 읽게 되면 이 조건을 뺀다
        if is_selectable(self.model) or not (self.labels or formulas):
            return QueryResult(total_count=total_count, rows=list(self.execute_query(session)))
        names = [*self.labels, *formulas]
        # shortcut: PostgreSQL 은 차례를 정하기 전에 쪽 밖의 행에서도 식을 계산한다. 결과가 64비트를 넘는 행이 하나라도 있으면
        # 정렬한 쪽이 500 이다 — 그런 표가 나오면 쪽의 행을 먼저 고르고 그 행에서만 식을 읽는다
        query = self.build().add_columns(*(expr.label(name) for name, expr in formulas.items()))
        found = session.execute(query).all()
        return QueryResult(
            total_count=total_count,
            rows=[row[0] for row in found],
            values=[dict(zip(names, row[1:])) for row in found],
        )

    def count(self, session: Session) -> int:
        """조립된 필터 기준 전체 행 수 — 페이지로 자르기 **전** 기준이다. 그룹 노드를 읽는 요청이면 그룹 수."""
        query = self.row_count_query
        if query is None:
            grouped = self._group_state is not None and self._group_state.mode == "groups"
            query = self._group_count_query() if grouped else self.get_row_count_query()
        return session.exec(query).one()

    def execute_query(
        self,
        session: Session,
    ) -> Sequence[T]:
        """조립된 쿼리를 실행해 ORM 행을 돌려준다 (봉투·DTO 변환 없음).

        반드시 build() 를 거친다 — 예전에는 `self.query` 를 직접 실행해서 eager load
        가 통째로 빠졌다.
        """
        query = self.build()
        if logger.isEnabledFor(logging.DEBUG):
            logger.debug(f"쿼리: {query.compile(compile_kwargs={'literal_binds': True})}")

        if self._root:
            return session.execute(query).scalars().all()  # sqlalchemy 의 select 에 exec 는 `(행,)` 을 준다
        return session.exec(query).all()

    # ===== Properties =====
    @property
    def pagination(self) -> Dict:
        """페이지네이션 정보 반환"""
        return {
            "pageIndex": self.request.pagination.pageIndex,
            "pageSize": self.request.pagination.pageSize,
            "offset": self.request.pagination.pageIndex * self.request.pagination.pageSize,
        }

    @property
    def sorting(self) -> List[Dict]:
        """정렬 정보 반환"""
        return [{"id": sort.id, "desc": sort.desc} for sort in self.request.sorting]

    @property
    def column_filters(self) -> List[Dict]:
        """컬럼 필터 정보 반환"""
        return [
            {
                "id": f.id,
                "value": f.value,
                "filterFn": self.request.columnFilterFns.get(f.id, "fuzzy"),
            }
            for f in self.request.columnFilters
        ]

    @property
    def global_filter(self) -> Dict:
        """글로벌 필터 정보 반환"""
        return {
            "filter": self.request.globalFilter,
            "filterFn": self.request.globalfilterFns,
        }

    @property
    def get_compiled_query(self) -> str:
        return str(self.query.compile(compile_kwargs={"literal_binds": True}))
