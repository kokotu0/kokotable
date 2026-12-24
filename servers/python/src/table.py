"""TableQuery — 모델 하나를 "표로 읽는 방법"의 1급 선언.

생성자에 표의 설정을 한 번 전달하고, 조회마다 세션과 요청을 넘긴다.

    _table = TableQuery(Shipment, ShipmentResponse)          # 선언 1회

    _table.run(session, request)      # StandardResponse — 라우터 응답
    _table.rows(session, request)     # DTO 목록만 (봉투 없음)
    _table.builder(session, request)  # QueryBuilder — 직접 주무를 때

세 경로 모두 부모와 자식의 삭제 필터와 가상 컬럼 설정을 공유한다.
"""

from __future__ import annotations

from typing import (
    TYPE_CHECKING,
    Any,
    Callable,
    Dict,
    Generic,
    List,
    Optional,
    Sequence,
    Type,
    TypeVar,
    cast,
)

from koko_table_server.errors import HTTPException
from koko_table_server.limits import DEFAULT_LIMITS, TableLimits, enforce_pivot_limits
from koko_table_server.query import QueryBuilder
from koko_table_server.query.builder import AUTO, DEFAULT_DELETED_COLUMN, _has_column, as_conditions
from koko_table_server.query.grouping.aggregate import GroupAggregation, group_registry
from koko_table_server.query.scope import (
    AllowedPaths,
    PathPolicy,
    check_relationship_deleted_columns,
    deleted_filtered_loads,
    response_relations,
)
from koko_table_server.request import RequestInterpreter, SourceRequest, TableRequest
from koko_table_server.serialize import StandardResponse, StandardResponseMeta
from pydantic import BaseModel
from sqlalchemy.sql import FromClause
from sqlmodel import Session, SQLModel, col, select

if TYPE_CHECKING:
    from koko_table_server.pivot.types import PivotLongResult, PivotSpec


def _spec_sources(spec: "PivotSpec") -> set:
    """피벗 스펙이 참조하는 모든 컬럼 이름 (축 + 값)."""
    return {c.source for axis in spec.axes for c in axis} | {v.source for v in spec.values}


def _spec_client_paths(spec: "PivotSpec") -> List[str]:
    """스펙이 이름 대는 컬럼 전부 — 축·값에 HAVING·정렬 기준까지. 경로 정책 검사 대상이다."""
    paths = _spec_sources(spec) | {h.source for h in (spec.having or [])}
    if spec.sort is not None:
        paths.add(spec.sort.value)
    return sorted(paths)


def _spec_paths(spec: "PivotSpec") -> List[str]:
    """투영 대상 후보 — 관계 경로(`.` 포함) + 점 없는 이름 전부.

    점 없는 이름 중 물리 컬럼은 `project()` 가 조용히 건너뛰고, Tier1
    hybrid_property(관계 집계 등)만 실제로 얹힌다 — 판정은 project() 소유.
    """
    return sorted(_spec_sources(spec))


M = TypeVar("M", bound=SQLModel)
R = TypeVar("R", bound=BaseModel)


def interpret(request_json: Optional[str]) -> Optional[TableRequest]:
    """쿼리 문자열 → TableRequest. 전송 계층(routes)이 쓰는 해석기."""
    return RequestInterpreter().interpret(request_json) if request_json else None


class TableQuery(Generic[M, R]):
    """(model, response_model) 한 쌍을 표로 읽는 설정 묶음. 상태가 없어 재사용 가능하다."""

    def __init__(
        self,
        model: Type[M],
        response_model: Optional[Type[R]] = None,
        *,
        deleted_column: Any = AUTO,
        relationship_deleted_columns: Optional[Dict[str, Optional[str]]] = None,
        global_filter_columns: Optional[List[str]] = None,
        row_transform: Optional[Callable[[Any], R]] = None,
        allowed_paths: AllowedPaths = None,
        extra_paths: Optional[List[str]] = None,
        limits: Optional[TableLimits] = None,
        aggregations: Sequence[GroupAggregation] = (),
    ) -> None:
        """
        Args:
            deleted_column: 부모 soft delete 컬럼명. **미지정이면 모델을 보고 정한다**
                (`deleted` 컬럼이 있으면 살아있는 행만). soft delete 가 아니라고
                선언하려면 `None` 을 명시한다. 판정은 QueryBuilder 소유다.
            relationship_deleted_columns: {관계 경로: 자식 deleted 컬럼명}. 손자는 점 경로
                (`details.parts`)로 적는다. eager load 의
                WHERE 로 내려간다 — 부모 soft delete 여부와 직교다. 필터·정렬·그룹 경로가
                1:N 관계를 지날 때도 같은 컬럼으로 삭제분을 뺀다(선언이 없으면 `deleted` 자동
                판정). 값을 None 으로 주면 그 관계는 거르지 않는다.
            global_filter_columns: 전역 검색 대상 경로. None 이면 자동 탐색(경계 안의 컬럼만).
            row_transform: row → 응답 객체. None 이면 ``response_model.model_validate``,
                response_model 도 없으면 **행 그대로** (집계 selectable 처럼 DTO 가 없는 소스).
            allowed_paths: 클라이언트가 필터·정렬·그룹·집계·가상 컬럼에 이름 댈 수 있는 경로.
                **None(기본)이면 response_model 이 곧 경계다** — 그 필드(중첩 모델이면 관계
                경로까지)와 computed_field. response_model 이 없으면 루트 모델(또는 selectable)의
                컬럼만. 목록을 주면 그것으로 바꾼다(`"items.*"` = 관계 대상의 컬럼 전부,
                `"*"` = 루트 컬럼 전부). `ALLOW_ALL_PATHS` 는 제한을 끈다(구 동작).
            extra_paths: 기본 경계에 더할 경로 — 응답에 없는 정렬용 컬럼 등.
            aggregations: 이 표에서만 계산할 그룹 집계. 내장 또는 다른 등록 이름과 겹치면 ValueError.
            limits: 요청 크기 상한 (`TableLimits`) — 넘으면 400. 기본값은 프론트가 보내는
                요청을 모두 받는다(`max_page_size` 는 꺼져 있다).

        선언이 모델에서 해석되지 않거나 `global_filter_columns` 가 경계 밖이면 **여기서**
        ValueError 다 — 요청 시점의 500 이 아니라 기동 시점에 드러난다.
        """
        self.model = model
        self.aggregations = group_registry(aggregations)
        self.response_model = response_model
        # AUTO 는 여기서 1회 확정한다 — builder()/get_by_idx() 양쪽이 같은 판정을 쓴다.
        if deleted_column is AUTO:
            deleted_column = DEFAULT_DELETED_COLUMN if _has_column(model, DEFAULT_DELETED_COLUMN) else None
        self.deleted_column = deleted_column
        self.relationship_deleted_columns = dict(relationship_deleted_columns or {})
        check_relationship_deleted_columns(model, self.relationship_deleted_columns)
        self.global_filter_columns = global_filter_columns
        self.row_transform = row_transform
        self.limits = limits or DEFAULT_LIMITS
        # 경로 정책은 선언당 1회 — 매 요청 응답 모델을 다시 훑지 않는다.
        self.path_policy = PathPolicy.build(
            model,
            response_model,
            allowed_paths=allowed_paths,
            extra_paths=extra_paths,
            max_depth=self.limits.max_path_depth,
        )
        denied = [path for path in (global_filter_columns or []) if not self.path_policy.allows(path)]
        if denied:
            raise ValueError(
                f"global_filter_columns 가 허용 경로 밖이다: {denied} — "
                "extra_paths(또는 allowed_paths)에 더하거나 목록에서 뺀다"
            )

    # ============ 출구 ============
    @classmethod
    def from_selectable(
        cls,
        selectable: FromClause,
        response_model: Optional[Type[R]] = None,
        *,
        global_filter_columns: Optional[List[str]] = None,
        row_transform: Optional[Callable[[Any], R]] = None,
        allowed_paths: AllowedPaths = None,
        extra_paths: Optional[List[str]] = None,
        limits: Optional[TableLimits] = None,
    ) -> "TableQuery":
        """집계 subquery/CTE 를 소스로 하는 표.

        `run()`/`rows()` 는 모델 소스와 동일하다 — 봉투·total·페이지·필터·정렬을 그대로
        얻는다. 별도 경로가 아니라, `model` 이 클래스를 전제로 선언돼 있어 **그 캐스팅을
        여기 한 곳에 가둔다**. soft delete 는 집계에 없으므로 끈다.

        경로 경계는 **그 selectable 의 컬럼 전부**다(response_model 을 주면 그 필드) —
        모델의 일부만 잘라 내어 넘기는 것이 곧 "클라이언트가 볼 수 있는 범위" 선언이다.
        """
        return cls(
            cast(Any, selectable),
            response_model,
            deleted_column=None,
            global_filter_columns=global_filter_columns,
            row_transform=row_transform,
            allowed_paths=allowed_paths,
            extra_paths=extra_paths,
            limits=limits,
        )

    def builder(
        self,
        session: Session,
        request: Optional[TableRequest | SourceRequest] = None,
        *,
        load_deleted: bool = False,
        paginate: bool = True,
        where: Any = None,
        pivot_paths: Sequence[str] = (),
    ) -> QueryBuilder:
        """조립까지 끝난 QueryBuilder — 실행은 호출자가 한다.

        `execute()` / `execute_query()` / `count()` / `build()` 무엇을 부르든 soft delete
        와 자식 필터는 이미 걸려 있다. CTE 재료·PivotBuilder 입력처럼 SQL 조각만 필요할
        때 쓴다.

        `where` 는 서버 스코프 조건(테넌트·권한)이다 — 목록·count·그룹 노드·집계·피벗
        소스 **전부**에 걸린다. 조건 하나 또는 목록.
        """
        builder = QueryBuilder(
            model=self.model,
            request=request,
            session=session,
            deleted_column=self.deleted_column,
            relationship_deleted_columns=self.relationship_deleted_columns,
            load_deleted=load_deleted,
            allowed_paths=self.path_policy,
            limits=self.limits,
            where=where,
            pivot_paths=pivot_paths,
        )
        builder.group_aggregations = self.aggregations
        return builder.apply_table_request(
            apply_pagination=paginate,
            response_model=self.response_model,  # type: ignore[arg-type]
            global_filter_columns=self.global_filter_columns,
        )

    def pivot(
        self,
        session: Session,
        spec: "PivotSpec",
        request: Optional[SourceRequest] = None,
        *,
        meta: Optional[dict] = None,
        load_deleted: bool = False,
        code_name_loader: Optional[Callable[[Session, List[Any]], Dict[Any, str]]] = None,
        where: Any = None,
    ) -> "PivotLongResult":
        """이 모델을 피벗한다 — **어디에도 등록하지 않고.**

            _table.pivot(session, spec, request)

        스펙의 축·값이 참조하는 관계 경로(`item.code`)는 자동으로 투영된다. 요청이
        무엇을 참조하는지가 곧 무엇을 실어야 하는지라, 따로 선언할 것이 없다.

        페이지네이션은 걸지 않는다 — 피벗은 전체 모집단을 집계한다. soft delete 와
        자식 필터는 run()/rows() 와 같은 설정을 공유한다.

        `meta`는 라벨과 열거형 등 표시 정보를 담는다. 생략하면 원래 값이 나간다.
        `code_name_loader`는 `type == "common_code"` 컬럼의 값을 이름으로 바꾸는 콜백이다.
        """
        from koko_table_server.pivot import PivotBuilder

        enforce_pivot_limits(spec, self.limits)
        paths = _spec_paths(spec)
        builder = self.builder(
            session, request, load_deleted=load_deleted, paginate=False, where=where, pivot_paths=paths
        )
        # 스펙도 클라이언트가 보낼 수 있다 — 축·값·HAVING·정렬 기준은 표와 같은 경로 정책을 지난다
        for path in _spec_client_paths(spec):
            builder.authorize_path(path, "pivot")
        builder.project(paths)
        builder.invalid_paths.clear()  # 해석 못 한 축 · 값은 아래 missing 이 이름을 모아 알린다
        builder.query = builder.query.order_by(None)  # 쪽을 자르지 않는 집계의 원본이라 차례가 답에 쓰이지 않는다
        source = builder.subquery()

        # 스펙이 없는 컬럼을 가리키면 여기서 끊는다. 안 그러면 PivotBuilder 깊은 곳에서
        # `AttributeError: product_idx` 만 올라와 어느 요청의 무엇이 틀렸는지 안 보인다.
        missing = sorted(_spec_sources(spec) - set(source.c.keys()))
        if missing:
            raise HTTPException(
                status_code=400,
                detail=f"피벗 스펙이 없는 컬럼을 참조합니다: {missing}",
            )

        return (
            PivotBuilder(session, meta=meta, code_name_loader=code_name_loader, max_cells=self.limits.max_pivot_cells)
            .from_query(select(source), model=self.model)  # type: ignore[arg-type]
            .pivot(spec)
            .execute_long()
        )

    def rows(
        self,
        session: Session,
        request: Optional[TableRequest] = None,
        *,
        load_deleted: bool = False,
        where: Any = None,
    ) -> List[R]:
        """DTO 목록만 — 봉투도 총건수도 없다. 그룹 헤더 모드면 빈 목록이다.

        내부 로직·배치처럼 응답 봉투가 의미 없는 곳에서 쓴다. 변환과 가상 컬럼은
        run() 과 동일하게 적용되므로 "봉투를 포기하면 기능도 잃는" 거래가 없다.
        """
        return self._collect(self.builder(session, request, load_deleted=load_deleted, where=where), session)[0]

    def run(
        self,
        session: Session,
        request: Optional[TableRequest] = None,
        *,
        load_deleted: bool = False,
        where: Any = None,
    ) -> StandardResponse[Sequence[R]]:
        """표준 목록 응답 — 라우터가 그대로 반환하면 되는 모양.

        `where` 는 서버 스코프(테넌트·권한) 조건이다 — total_count 와 그룹 노드·집계에도
        같이 걸린다: `orders.run(session, request, where=Order.tenant_idx == user.tenant_idx)`.
        """
        builder = self.builder(session, request, load_deleted=load_deleted, where=where)
        data, result = self._collect(builder, session)
        return StandardResponse(
            success=True,
            message="Success",
            data=data,
            meta=StandardResponseMeta(total_count=result.total_count, globalFilterFields=builder.global_filter_searched),
            groups=result.groups,
        )

    def get_by_idx(
        self,
        session: Session,
        idx: int,
        *,
        load_deleted: bool = False,
        load_deleted_children: bool = False,
        where: Any = None,
    ) -> R:
        """단건 조회 — run()/rows() 와 soft delete 설정(부모+자식)을 공유한다.

        정렬/페이지네이션/투영은 목록 전용이라 QueryBuilder 파이프라인을 타지 않는다
        — 필터·eager load 설정만 재사용한다. `deleted_filtered_loads` 는 이 파일과
        QueryBuilder 만 아는 내부 유틸이다(도메인 코드가 직접 import 하지 않는다).
        """
        pk = getattr(self.model, "idx")
        statement = (
            select(self.model)
            .where(col(pk) == idx)
            .options(
                *deleted_filtered_loads(
                    self.model,
                    self.relationship_deleted_columns,
                    include_deleted=load_deleted_children,
                )
            )
            .execution_options(populate_existing=True)
        )
        conditions = as_conditions(where)
        if conditions:
            # 단건도 목록과 같은 스코프 — 없으면 남의 테넌트 행을 idx 로 집어 온다
            statement = statement.where(*conditions)
        row = session.exec(statement).first()
        if row is None:
            raise HTTPException(status_code=404, detail="Item not found")
        if self.deleted_column and not load_deleted and getattr(row, self.deleted_column):
            raise HTTPException(status_code=404, detail="Item is deleted")
        transform = self.row_transform or (self.response_model.model_validate if self.response_model else (lambda r: r))
        return transform(row)

    # ============ 내부 ============

    def _collect(self, builder: QueryBuilder, session: Session):
        """실행 → DTO 변환 → 가상 컬럼. 세 출구가 공유하는 유일한 본체.

        일반/그룹 분기는 builder.execute() 안에서 끝난다 (QueryResult 단일 모양).
        """
        # 응답 모델이 없으면 **행을 그대로** 돌려준다 — DTO 가 없는 소스에서
        # 굳이 모델을 지어내지 않는다 (row_transform 이 여전히 우선).
        transform = self.row_transform or (
            self.response_model.model_validate if self.response_model else (lambda row: row)
        )
        if self.row_transform is None:
            builder.response_relations = response_relations(self.model, self.response_model)
        result = builder.execute(session)
        rows = result.rows or []
        sql_values = builder.virtual_row_values(session, rows)
        data: List[R] = [transform(row) for row in rows]
        # 가상 컬럼은 응답 객체 위에서 채운다 — SQL 로 내린 것은 그 식의 값을, 못 내린 것은 파이썬으로.
        # 어느 티어가 남았는지는 빌더(column_inspector)가 안다. 여기서 되물어 조율하지 않는다.
        builder.fill_virtual_columns(data, sql_values)
        return data, result
