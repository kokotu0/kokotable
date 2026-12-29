"""TableQuery — `select` 하나를 표로 읽는 선언.

    orders = TableQuery(select(Order), request=OrderFields, response=OrderRow)

    @app.post("/orders/query")
    def list_orders(request: orders.request, session: Session = Depends(get_session)) -> TableResponse[OrderRow]:
        return orders.run(session, request, where=Order.tenant_idx == 7)

`select` 에 필터 · 정렬 · 쪽 · 묶기를 얹기만 한다. 무엇을 이름 댈 수 있는지는 `request=`, 무엇이 나가는지는 `response=` 가 정하고,
라우트 하나에서만 다르게 할 때는 `narrow(Fields)` 와 `TableResponse[ShortRow]` 를 쓴다.
모델의 표시도 여기서 본다: `Deleted` 가 참인 행과 줄은 없는 것으로 치고, `Search` 는 전체 검색이 보는 열이고,
`Secret` 은 요청이 이름을 댈 수 없는 열이다.
"""

from __future__ import annotations

from contextlib import suppress
from typing import TYPE_CHECKING, Any, Callable, Dict, FrozenSet, Iterable, List, Optional, Sequence, Tuple, Union

from kokotable_server.errors import HTTPException
from kokotable_server.limits import DEFAULT_LIMITS, TableLimits, enforce_pivot_limits
from kokotable_server.marks import Deleted, Search, Secret, marked
from kokotable_server.query.builder import QueryBuilder, read_select
from kokotable_server.query.grouping.aggregate import GroupAggregation, group_registry
from kokotable_server.query.scope import (
    PathPolicy,
    ReadNode,
    check_response,
    is_secret,
    is_selectable,
    names_beside,
    path_kind,
    secret_columns,
)
from kokotable_server.request import QueryBody, QueryResult, SourceRequest, TableRequest, narrow
from kokotable_server.serialize import LabelledRow, TableResponse, TableResponseMeta
from kokotable_server.tree import ALL_ROWS, as_conditions, fresh_lists, hide_deleted, read_from, shows_deleted, tree
from pydantic import BaseModel
from sqlalchemy import Select, SelectBase
from sqlalchemy import inspect as sa_inspect
from sqlalchemy.exc import CompileError, InvalidRequestError
from sqlalchemy.orm import RelationshipProperty, raiseload
from sqlmodel import Session, select

if TYPE_CHECKING:
    from kokotable_server.pivot.builder import DimensionAttributesLoader
    from kokotable_server.pivot.types import PivotLongResult, PivotSpec

Deletable = Union[bool, Iterable[type]]


def _spec_sources(spec: "PivotSpec") -> set:
    """피벗 스펙이 참조하는 모든 컬럼 이름 (축 + 값)."""
    return {c.source for axis in spec.axes for c in axis} | {v.source for v in spec.values}


def _spec_client_paths(spec: "PivotSpec") -> List[str]:
    """스펙이 이름 대는 컬럼 전부 — 축·값에 HAVING·정렬 기준까지. 경로 정책 검사 대상이다."""
    paths = _spec_sources(spec) | {h.source for h in (spec.having or [])}
    if spec.sort is not None:
        paths.add(spec.sort.value)
    return sorted(paths)


def _refuse_unfiltered_lists(statement: SelectBase, root: ReadNode) -> None:
    """앱이 `options()` 로 읽는 목록 중, 표가 읽지 않아 지운 줄을 뺄 수 없는 것은 ValueError.

    shortcut: 앱이 `Order.items.and_(...)` 로 적었으면 스스로 거른 것으로 본다. 조건의 뜻은 살피지 않는다.
    immediateload 는 SQLAlchemy 가 그 조건을 버리므로 적어도 오류다.
    """
    for option in statement._with_options:
        for step in getattr(option, "context", ()):
            how = dict(step.strategy or ()).get("lazy")
            if how in (None, "raise", "raise_on_sql", "noload") or (step._extra_criteria and how != "immediate"):
                continue
            *_, last = path = step.path.path
            links = [part for part in path if isinstance(part, RelationshipProperty)]
            above, asked = (links, path[-2].relationships) if isinstance(last, str) else (links[:-1], links[-1:])
            node: Any = root
            for link in above:
                node = node and next((child for child in node.loaded if child.link.key == link.key), None)
            read = {child.link.key for child in node.loaded} if node else set()
            for link in asked:
                if link.uselist and link.key not in read and marked(link.mapper.class_, Deleted):
                    name = f"{link.parent.class_.__name__}.{link.key}"
                    raise ValueError(
                        f"select 의 options() 로 읽는 {name} 에는 지운 행이 섞입니다. "
                        f"{link.key} 를 response 에 적은 TableQuery 를 하나 더 선언하면 표가 읽으면서 뺍니다"
                    )


class TableQuery:
    """`select` 하나를 표로 읽는 설정. 상태가 없어 여러 요청이 함께 쓴다."""

    def __init__(
        self,
        statement: SelectBase,
        *,
        request: Optional[type[BaseModel]] = None,
        response: Optional[type[BaseModel]] = None,
        search: Optional[Sequence[str]] = None,
        without: Iterable[Any] = (),
        limits: Optional[TableLimits] = None,
        aggregations: Sequence[GroupAggregation] = (),
    ) -> None:
        """
        Args:
            statement: `select(Order)` 처럼 모델 하나를 통째로 고르면 조건이 그 문장에 붙는다. 라벨을 붙여 더 고른 열도 표의
                열이다. 열만 고른 `select` (집계 등)와 union 은 그 결과가 곧 표다.
            request: 거르고 정렬하고 묶어도 되는 열을 적은 모델. 안에 든 모델은 연결된 표의 열이다. 없으면 표 자신의 열은 모두,
                연결된 표의 열은 `response` 에 있는 것만 열린다. `Secret` 열은 어느 쪽에 적어도 닫혀 있다.
            response: 한 행의 모양. 없으면 고른 열이 모두 나간다. 기본값 없는 필드가 행에 없으면 ValueError 다. 모델을 통째로 골랐으면 `Secret` 열은 빠진다.
            search: 전체 검색이 보는 열. 없으면 모델의 `Search` 표시, 표시도 없으면 이름 댈 수 있는 글자 열이다.
            without: 미리 읽지 않을 큰 목록 — `[Order.logs]`. 응답에 있는 목록은 뺄 수 없다.
            limits: 요청 크기 상한. 넘으면 400.
            aggregations: 이 표에서만 계산할 그룹 집계.

        응답에 있는 관계는 몇 층이든 층마다 SQL 하나로 미리 읽는다. `response` 가 없으면 목록과 하나만 연결된 행을 모두 읽는다.
        읽지 않은 관계를 행에서 꺼내면 몇 층 아래든 InvalidRequestError 다. 라우트 하나에서만 더 보여 줄 관계는 그것을
        response 에 적은 TableQuery 를 하나 더 선언한다. 지운 줄이 있는 목록을 select 의 options 로만 읽으면 ValueError 다.

        선언이 틀렸으면(없는 열, 표시 없는 `deleted` 열, 서로 부딪히는 `options` 등) 첫 요청이 아니라 여기서 ValueError 다.
        """
        if not isinstance(statement, SelectBase):
            raise TypeError(f"TableQuery 는 select 를 받습니다 — TableQuery(select({getattr(statement, '__name__', '모델')}))")
        for name, shape in (("request", request), ("response", response)):
            if shape is not None and not (isinstance(shape, type) and issubclass(shape, BaseModel)):
                raise TypeError(f"{name}= 는 한 행의 모양을 적은 pydantic 모델 하나를 받습니다 — {shape!r} 는 모델이 아닙니다")
        self.statement = statement
        self.limits = limits or DEFAULT_LIMITS
        self.aggregations = group_registry(aggregations)
        self._fields, self._shape = request, response
        base, model, labels = read_select(statement)
        self._reads: Optional[ReadNode] = None  # 모델을 통째로 고른 표의 관계 나무. 열만 고른 표는 None
        if is_selectable(model):
            entities = [item.get("entity") for item in getattr(statement, "column_descriptions", ())]
            if any(item["expr"] is item.get("entity") for item in getattr(statement, "column_descriptions", ())):
                raise ValueError("select 에는 모델 하나만 통째로 고릅니다. 다른 모델의 열은 label() 을 붙여 하나씩 고릅니다")
            self._entity = next((entity for entity in entities if entity is not None), None) or read_from(statement)
        else:
            left_out = frozenset(self._relation(item) for item in without)
            self._reads = ReadNode(model, response=response, without=left_out)
            _refuse_unfiltered_lists(statement, self._reads)
            # 미리 읽지 않은 관계는 몇 층 아래든 꺼낼 때 관계 이름을 적은 오류를 낸다. 그대로 읽으면 행마다 SQL 하나이고 지운 줄까지 나온다
            self.statement = statement.options(raiseload("*", sql_only=True))
        self._model, self._labels = model, labels
        self._secrets = secret_columns(statement, dict(model.c) if self._reads is None else labels)
        self._policies: Dict[Tuple[Optional[type], FrozenSet], PathPolicy] = {}
        self._policy(request, frozenset())
        if response is not None:
            check_response(model, response, labels)
        self._search = self._search_paths(search)

        #: 라우트의 요청 타입 — `request: orders.request`. 이름 댈 수 있는 열이 다른 표와 섞이지 않고, 모르는 칸은 400 이다
        self.request: Any = narrow(request) if request else QueryBody
        whole = None if self._reads is None or labels else model
        #: 라우트의 응답 타입
        self.response: type[TableResponse] = TableResponse[response or whole] if response or whole else TableResponse

        with suppress(CompileError):  # 한 DB 에서만 되는 식은 여기서 글로 옮길 수 없다
            try:
                str(self.select())
            except InvalidRequestError as error:
                raise ValueError(
                    "select 의 options() 가 표의 미리 읽기와 부딪힙니다. 목록은 저절로 미리 읽으므로 그 줄을 지우거나, "
                    f"큰 목록이면 without= 으로 뺍니다 — {error}"
                ) from error

    # ============ 출구 ============

    def run(
        self,
        session: Session,
        request: Optional[TableRequest] = None,
        *,
        where: Any = ALL_ROWS,
        with_deleted: Deletable = False,
        unlock: Iterable[Any] = (),
    ) -> TableResponse:
        """요청 하나의 답. 라우터가 그대로 돌려주면 된다.

        `where` 는 서버의 조건(테넌트 · 권한)이다. 행 · 건수 · 그룹 · 집계에 모두 걸린다. None 이나 빈 목록은 TypeError 다.
        `with_deleted` 는 True(전부)나 지운 행도 볼 모델의 목록, `unlock` 은 이번에만 열 `Secret` 열이다.
        둘 다 서버 코드만 정하고 요청 본문으로는 풀지 못한다.
        """
        builder = self._builder(request, session=session, where=where, with_deleted=with_deleted, unlock=unlock)
        with fresh_lists(session):
            result = builder.execute(session)
        rows = list(result.rows or [])
        if self._labels and result.values:
            rows = [
                LabelledRow(row, {name: values[name] for name in self._labels}) for row, values in zip(rows, result.values)
            ]
        response: TableResponse = TableResponse(
            success=True,
            message="Success",
            data=rows,
            meta=TableResponseMeta(total_count=result.total_count, globalFilterFields=builder.global_filter_searched),
            groups=result.groups,
        )
        response._shape = self._shape
        response._formulas = self._formulas(builder, rows, result)
        return response

    def pivot(
        self,
        session: Session,
        spec: "PivotSpec",
        request: Optional[SourceRequest] = None,
        *,
        where: Any = ALL_ROWS,
        with_deleted: Deletable = False,
        unlock: Iterable[Any] = (),
        meta: Optional[dict] = None,
        code_name_loader: Optional[Callable[[Session, List[Any]], Dict[Any, str]]] = None,
        dimension_attributes_loader: Optional[DimensionAttributesLoader] = None,
    ) -> "PivotLongResult":
        """이 표를 피벗한다. 조건과 경계는 `run` 과 같고, 표의 쪽 설정은 무시한다.
        `spec.group_pagination`을 켜면 이번 쪽에 속한 그룹만 집계한다. 소계와 총계도 이번 쪽 기준이다.

        `meta`는 라벨과 열거형 등 표시 정보를 담는다. 생략하면 원래 값이 나간다.
        `code_name_loader`는 `type == "common_code"` 컬럼의 값을 이름으로 바꾸는 콜백이다.
        `dimension_attributes_loader(session, source, transform, raw_values)`는 별칭이 아닌 원본 열 이름과
        변환 종류, 이번 쪽의 변환된 축 값 목록을 받아 `{축 값: {속성명: 표시 값}}`을 돌려준다.
        앱이 열과 조회 권한을 확인하고 공개할 속성만 반환해야 한다. 별도 조회에는 `where`가 자동 적용되지 않는다.
        콜백이 없거나 반환하지 않은 축 값에는 `attributes`가 붙지 않는다.
        """
        from kokotable_server.pivot import PivotBuilder

        # 조건부 소계는 경로를 허가한 뒤 판단한다. 그 전에도 축 · 값 수 상한은 그대로 검사한다.
        conditional = spec.subtotals and spec.subtotals_if_many
        leaves = spec.model_copy(update={"subtotals": False}) if conditional else spec
        enforce_pivot_limits(leaves, self.limits)
        if isinstance(request, TableRequest):  # 화면은 표의 요청을 통째로 보낸다. 쪽 · 정렬 · 묶기는 피벗이 보지 않는다
            blank, drawing = TableRequest(), TableRequest.model_fields.keys() - SourceRequest.model_fields.keys()
            request = request.model_copy(update={name: getattr(blank, name) for name in drawing})
        paths = sorted(_spec_sources(spec))
        builder = self._builder(
            request,
            session=session,
            where=where,
            with_deleted=with_deleted,
            unlock=unlock,
            paginate=False,
            pivot_paths=[column.source for axis in spec.axes for column in axis],
        )
        # 스펙도 클라이언트가 보낼 수 있다 — 축·값·HAVING·정렬 기준은 표와 같은 경로 정책을 지난다
        for path in _spec_client_paths(spec):
            builder.authorize_path(path, "pivot")
        source = builder.source(paths)

        # 스펙이 없는 컬럼을 가리키면 여기서 끊는다. 안 그러면 PivotBuilder 깊은 곳에서
        # `AttributeError: product_idx` 만 올라와 어느 요청의 무엇이 틀렸는지 안 보인다.
        missing = sorted(_spec_sources(spec) - set(source.c.keys()))
        if missing:
            raise HTTPException(
                status_code=400,
                detail=f"피벗 스펙이 없는 컬럼을 참조합니다: {missing}",
            )

        if conditional:
            # 값으로만 펼친 목록이나 주문마다 하나로 줄인 열은 축 그룹을 겹치게 하지 않는다.
            many = any(builder.column_inspector.analyze_path(col.source).crosses_to_many for axis in spec.axes for col in axis)
            distinct = (
                any(v.agg == "COUNT_DISTINCT" or "COUNT_DISTINCT" in (v.aggs or []) for v in spec.values)
                or any(h.agg == "COUNT_DISTINCT" for h in spec.having)
                or (spec.sort and spec.sort.agg == "COUNT_DISTINCT")
            )
            weightless = {source for source, (every, aggs) in spec.value_needs().items() if not every and "SUM" not in aggs}
            unweighted = any(v.agg == "AVG" and v.source in weightless for v in [*spec.values, *spec.having])
            if many or distinct or unweighted:
                enforce_pivot_limits(spec, self.limits)
            else:
                spec = leaves

        return (
            PivotBuilder(
                session,
                meta=meta,
                code_name_loader=code_name_loader,
                max_cells=self.limits.max_pivot_cells,
                # 요청이 정의한 가상 열의 값은 앱의 원본 식별자가 아니다.
                dimension_attributes_loader=(
                    (lambda db, name, transform, keys: {} if name in builder.request.virtualColumns
                     else dimension_attributes_loader(db, name, transform, keys))
                    if dimension_attributes_loader is not None else None
                ),
            )
            .from_query(select(source), model=builder.model)
            .pivot(spec)
            .execute_long()
        )

    def select(
        self,
        request: Optional[TableRequest] = None,
        *,
        where: Any = ALL_ROWS,
        with_deleted: Deletable = False,
        unlock: Iterable[Any] = (),
        paginate: bool = True,
    ) -> Select:
        """조건이 다 걸린 `select`. 실행하지 않는다 — 내보내기나 앱이 따로 내는 합계의 재료다.

        `paginate=False` 면 쪽을 자르지 않는다: `orders.select(request, paginate=False).subquery()`.
        """
        return self._builder(
            request, where=where, with_deleted=with_deleted, unlock=unlock, paginate=paginate
        ).build()

    # ============ 내부 ============

    def _builder(
        self,
        request: Optional[SourceRequest],
        *,
        session: Optional[Session] = None,
        where: Any = ALL_ROWS,
        with_deleted: Deletable = False,
        unlock: Iterable[Any] = (),
        paginate: bool = True,
        pivot_paths: Sequence[str] = (),
    ) -> QueryBuilder:
        with_deleted = with_deleted if isinstance(with_deleted, bool) else frozenset(with_deleted)  # 두 번 읽는다
        # 라우트가 narrow() 로 받은 요청은 그 경계를, 그 밖에는 표의 경계를 쓴다. 넓은 TableRequest 로 받아도 열리지 않는다
        fields = getattr(type(request), "fields", None) or self._fields
        statement = self.statement
        if self._reads is None:
            statement, where = self._narrowed(where, with_deleted), ALL_ROWS
        builder = QueryBuilder(
            statement,
            request=request,
            session=session,
            with_deleted=with_deleted,
            policy=self._policy(fields, frozenset((item.class_, item.key) for item in unlock)),
            limits=self.limits,
            where=where,
            pivot_paths=pivot_paths,
        )
        builder.group_aggregations = self.aggregations
        builder._policy_response_model = fields or self._shape  # 응답에만 있는 칸을 식이 읽어도 되는지
        if self._reads is not None:
            builder._root = self._reads
        builder.register_columns(self._shape or (None if self._reads is None else self._model))
        for path in pivot_paths:
            builder.resolve_column(path)  # 필터가 먼저 INNER 로 잇지 않게 — 피벗은 줄이 없는 주문도 남긴다
        builder.apply_global_filter(self._search)
        builder.apply_column_filter()
        builder.apply_grouping()
        builder.apply_sorting()
        if paginate:
            builder.apply_pagination()
        builder._reject_invalid_paths()
        return builder

    def _narrowed(self, where: Any, with_deleted: Union[bool, FrozenSet[type]]) -> SelectBase:
        """열만 고른 `select` 에 서버의 조건과 삭제 표시를 건다 — 묶기 전의 행에 걸려야 합계가 맞다."""
        conditions = as_conditions(where)
        if not isinstance(self.statement, Select):
            if conditions:
                raise ValueError("union 으로 만든 표에는 where 를 걸 수 없습니다. select(union.subquery()) 로 감싸 줍니다")
            return self.statement
        statement = self.statement.where(*conditions)
        if self._entity is None:
            return statement
        root = tree(sa_inspect(self._entity).mapper.class_)
        shown = shows_deleted(with_deleted)
        live = [] if shown(root.model) else root.live(self._entity)
        return hide_deleted(statement, root, shown).where(*live)

    def _policy(self, fields: Optional[type], unlock: FrozenSet[Tuple[type, str]]) -> PathPolicy:
        """경로 정책. 요청 모델과 푼 열의 조합마다 한 번만 만든다."""
        if (fields, unlock) not in self._policies:
            opened = {name for name, source in self._secrets.items() if source in unlock}
            found = {self._secrets[name] for name in opened}
            for node in ReadNode(self._model).walk(self.limits.max_path_depth) if unlock and self._reads else ():
                for model, name in unlock:
                    if model is node.model and name in marked(model, Secret):
                        opened.add(f"{node.path}.{name}".lstrip("."))
                        found.add((model, name))
            if unlock - found:
                wrong = ", ".join(sorted(f"{model.__name__}.{name}" for model, name in unlock - found))
                raise ValueError(f"unlock: 이 표의 Secret 열이 아닙니다 — {wrong}")
            self._policies[fields, unlock] = PathPolicy.declare(
                self._model,
                fields,
                self._shape,
                labels=self._labels,
                secret=self._secrets,
                unlock=opened,
                max_depth=self.limits.max_path_depth,
            )
        return self._policies[fields, unlock]

    def _relation(self, item: Any) -> Tuple[type, str]:
        if not isinstance(getattr(item, "property", None), RelationshipProperty):
            raise ValueError(f"without: 관계를 적습니다 — without=[Order.logs]. 받은 것: {item}")
        return item.class_, item.key

    def _search_paths(self, search: Optional[Sequence[str]]) -> Optional[List[str]]:
        """전체 검색이 보는 열. None 이면 이름 댈 수 있는 글자 열을 빌더가 찾는다."""
        if search is None:
            nodes = self._reads.walk(self.limits.max_path_depth) if self._reads else ()
            return [
                f"{node.path}.{name}".lstrip(".")
                for node in nodes
                for name in marked(node.model, Search)
                if name not in marked(node.model, Secret)
            ] or None
        if isinstance(search, str):
            raise TypeError("search 는 열 이름의 목록입니다 — ['name', 'customer.name']")
        # 요청이 이름 댈 수 없는 열도 검색은 할 수 있다. Secret 만 아니면 된다
        every = PathPolicy.declare(self._model, None, self._shape, labels=self._labels, secret=self._secrets)
        for path in search:
            column = path_kind(self._model, path) in ("column", "hybrid") and not is_secret(self._model, path)
            if not (every.allows(path) or column):
                raise ValueError(f"search: 찾을 수 있는 열이 아닙니다 — '{path}'. {names_beside(self._model, path, self._labels)}")
        return list(search)

    def _formulas(self, builder: QueryBuilder, rows: List[Any], result: QueryResult) -> List[Dict[str, Any]]:
        """행마다 요청의 식 열 값. SQL 로 읽은 값이 있으면 그 값이고, 응답에만 있는 칸을 읽는 식은 응답 모델 위에서 계산한다."""
        names = list(builder.request.virtualColumns)
        if not names or not rows:
            return []
        if result.values and all(name in result.values[0] for name in names):
            holders: List[Any] = [LabelledRow(None, {}) for _ in rows]
        elif self._shape is not None:
            holders = [self._shape.model_validate(row, from_attributes=True) for row in rows]
        else:
            holders = [LabelledRow(row, {}) for row in rows]
        builder.fill_virtual_columns(holders, result.values)
        return [
            {
                name: extra[name] if name in extra else getattr(holder, name)
                for name in names
                if name in extra or name in getattr(type(holder), "model_fields", {})
            }
            for holder in holders
            for extra in [holder.__pydantic_extra__ or {}]
        ]
