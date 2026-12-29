"""
PivotBuilder - Query를 Long format Pivot Query로 변환하는 Builder

    PivotBuilder(session).from_query(query).pivot(spec).execute_long()
"""

import logging
import math
from collections import Counter
from operator import eq
from typing import Any, Callable, Dict, List, Mapping, Optional, Tuple, Type

from sqlalchemy import Boolean, Date, DateTime, Enum, Float, Integer, Numeric, String, and_, case, false, or_, type_coerce
from sqlalchemy.sql import Select
from sqlalchemy.sql.expression import CTE
from sqlalchemy.types import TypeDecorator
from sqlmodel import Session, SQLModel, func, select

from ..errors import HTTPException
from ..limits import MAX_OFFSET
from ..query.filters.coerce import coerce_value, compare, python_type
from ..query.grouping.aggregate import Once, row_keys
from .transforms import TransformRegistry, _dim_key, transform_labels
from .types import (
    COLUMN_TYPE_AGG_FUNCS,
    COLUMN_TYPE_TRANSFORMS,
    AggFunc,
    ColumnMetaInfo,
    ColumnSpec,
    ColumnTransform,
    DimensionAttributes,
    DimensionMeta,
    DimensionValue,
    Fact,
    PivotLongResult,
    PivotSpec,
    ValueMeta,
    ValueSpec,
)

logger = logging.getLogger(__name__)


#: ``(session, [idx, ...]) -> {idx: display name}`` - resolves common-code values to labels.
CodeNameLoader = Callable[[Session, List[Any]], Dict[Any, str]]
DimensionAttributesLoader = Callable[[Session, str, ColumnTransform, List[Any]], Mapping[Any, DimensionAttributes]]


class PivotBuilder:
    """Query → Pivot Query Builder"""

    def __init__(
        self,
        session: Session,
        meta: Optional[Dict[str, ColumnMetaInfo]] = None,
        code_name_loader: Optional["CodeNameLoader"] = None,
        max_cells: Optional[int] = None,
        dimension_attributes_loader: Optional[DimensionAttributesLoader] = None,
    ):
        """
        Args:
            session: SQLModel 세션
            meta: 컬럼 메타 dict ({col_name: {"label", "type", "options"}}).
                  None 이면 enum/common_code 변환 없이 raw 문자열로 처리.
                  호출자가 도메인별 메타를 만들어 주입한다 (PivotBuilder 는 도메인 무지).
            code_name_loader: ``type == "common_code"`` 컬럼의 값(idx)을 표시 이름으로 바꾸는
                  콜백 ``(session, [idx, ...]) -> {idx: name}``. 없으면 원래 값을 쓴다.
            max_cells: 응답의 칸 수(줄 × 축 단계와 집계 수) 상한. 넘으면 400. None 이면 없다.
            dimension_attributes_loader: 차원별로 이번 쪽의 값에 붙일 표시 속성을 한 번에 읽는 앱 콜백.
        """
        self.session = session
        self._max_cells = max_cells
        self._code_name_loader = code_name_loader
        self._dimension_attributes_loader = dimension_attributes_loader
        self._cte: Optional[CTE] = None
        self._spec: Optional[PivotSpec] = None
        self._model: Optional[Type[SQLModel]] = None
        self._meta: Dict[str, ColumnMetaInfo] = meta or {}

    # ========================================
    # Builder API
    # ========================================

    def from_query(self, query: Select, model: Optional[Type[SQLModel]] = None) -> "PivotBuilder":
        self._cte = query.cte("source")
        if model is not None:
            self._model = model
        return self

    def with_meta(self, meta: Dict[str, ColumnMetaInfo]) -> "PivotBuilder":
        """컬럼 메타 주입 (fluent). __init__ 의 meta 인자 대체용."""
        self._meta = meta
        return self

    def pivot(self, spec: PivotSpec) -> "PivotBuilder":
        self._spec = spec
        return self

    def execute_long(self) -> PivotLongResult:
        """
        Long format pivot 실행.

        axes[0] + axes[1] 의 모든 ColumnSpec 을 GROUP BY 기준으로 평탄화하고,
        각 ValueSpec 의 모든 available agg 를 SELECT 한다.
        결과는 axes 순서 무관하게 동일 — 클라이언트가 wide 변환 시 axes swap 만 하면 됨.
        """
        self._validate()
        assert self._spec is not None and self._cte is not None

        spec = self._spec
        # 모든 차원 (axes[0] + axes[1]) — 평탄화
        all_col_specs = list(spec.rows) + list(spec.columns)

        # ── GROUP BY 컬럼 표현식 ──────────────────────────────────────
        group_exprs = []
        for i, cs in enumerate(all_col_specs):
            kind = self._column_type(cs.source)
            if cs.transform != ColumnTransform.NONE and kind and cs.transform not in COLUMN_TYPE_TRANSFORMS.get(kind, []):
                raise HTTPException(400, f"pivot: '{cs.source}' 에는 {cs.transform.value} 변환을 쓸 수 없다")
            group_exprs.append(self._axis(cs, self._cte.c))

        # ── SELECT: dim 컬럼 + value agg 컬럼 ───────────────────────
        value_aggs = self._value_aggs()
        if spec.sort:
            self._validate_agg(spec.sort.value, spec.sort.agg)
        sort_column = self._sort_column(self._cte.c)
        aggs = [(source, agg_fn) for source, agg_fns in value_aggs.items() for agg_fn in agg_fns]
        for source, agg_fn in aggs:
            self._validate_agg(source, agg_fn)

        def level(kept: List[int], page_cond: Any = None) -> Select:
            """`kept` 번째 축으로만 묶은 문장 — 목록을 펼쳤으면 묶는 값마다 주문을 한 번씩 고르는 일도 다시 한다."""
            once = Once(self._cte, [group_exprs[i] for i in kept], [source for source, _ in aggs], page_cond)
            # 별칭을 SQL 이름으로 쓰면 `amount@@SUM` 같은 별칭이 집계 칸과 겹친다
            axes = [self._axis(all_col_specs[i], once.columns).label(f"d{i}") for i in kept]
            values = [self._agg(once.value(source), agg_fn).label(f"{source}@@{agg_fn.value}") for source, agg_fn in aggs]
            query = select(*axes, *values).select_from(once.rows)
            if page_cond is not None and once.rows is self._cte:
                query = query.where(page_cond)
            # 차원 레이블과 동점 정렬이 첫 등장 순서를 쓰므로 두 DB에서 같은 순서를 보장한다.
            return query.group_by(*axes).order_by(*(axis.asc().nulls_last() for axis in axes)) if axes else query

        # 행 축 페이지 — 첫 행 컬럼(또는 지정 컬럼)의 distinct 값을 페이지로 잘라 그 값들만 집계한다.
        # 수천 행 축 값을 한 번에 내려주면 화면이 멈춘다.
        total_row_groups: Optional[int] = None
        page_keys: Optional[List[Any]] = None
        page_cond = None
        page_spec = spec.group_pagination
        if spec.rows and page_spec is not None and page_spec.enabled:
            paged = next((i for i, cs in enumerate(spec.rows) if cs.source == page_spec.group_column), 0)
            # 고른 열의 값만 더하므로 그 열도 묶는 값이다 — 주문의 첫 줄이 다른 열의 줄이면 그 주문이 빠진다
            by = [paged, *(i for i, cs in enumerate(all_col_specs) if i >= len(spec.rows) and cs.result_name in sort_column)]
            once = Once(self._cte, [group_exprs[i] for i in by], [spec.sort.value] if spec.sort else [])
            axis = self._axis(spec.rows[paged], once.columns).label("d0")
            keys_query = select(axis).select_from(once.rows).group_by(axis)
            if spec.sort is not None:
                conds = [condition for condition, _ in self._sort_column(once.columns).values()]
                metric = self._sort_metric(once.value(spec.sort.value), conds)
                order = metric.desc() if spec.sort.direction == "desc" else metric.asc()
                keys_query = keys_query.order_by(order.nulls_last(), axis.asc().nulls_last())
            else:
                keys_query = keys_query.order_by(axis.asc().nulls_last())
            total_row_groups = self.session.execute(
                select(func.count()).select_from(keys_query.order_by(None).subquery())
            ).scalar()
            page_keys = [
                r[0]
                for r in self.session.execute(
                    keys_query.offset((page_spec.page - 1) * page_spec.page_size).limit(page_spec.page_size)
                ).fetchall()
            ]
            non_null = [k for k in page_keys if k is not None]
            conds = []
            if non_null:
                conds.append(group_exprs[paged].in_(non_null))
            if len(non_null) < len(page_keys):
                conds.append(group_exprs[paged].is_(None))
            page_cond = or_(*conds) if conds else false()
        rows_left = max_rows = None if self._max_cells is None else self._max_cells // (len(group_exprs) + len(aggs))

        def fetch(statement) -> list:
            """다 받기 전에 끊는다 — 값이 수만 가지인 축에 소계를 겹치면 줄이 원본의 수십 배가 된다."""
            nonlocal rows_left
            if rows_left is None:
                return self.session.execute(statement).fetchall()
            fetched = self.session.execute(statement.limit(rows_left + 1)).fetchall()
            if len(fetched) > rows_left:
                raise HTTPException(400, f"pivot: 결과가 너무 크다 (최대 {max_rows}줄). 필터로 줄이거나 행이나 열의 단계를 줄이세요")
            rows_left -= len(fetched)
            return fetched

        rows = fetch(level(list(range(len(group_exprs))), page_cond))

        # ── Fact 목록 생성 ────────────────────────────────────────────
        facts = [self._fact(row, all_col_specs, aggs) for row in rows]

        if spec.rows and spec.sort is not None and facts:
            exact = None
            # 합과 건수는 칸을 더하면 행의 값이다. 나머지는 더할 수 없다 — 평균 50 인 칸 둘을 더하면 평균 80 인 행을 앞선다.
            # 목록을 펼쳤으면 한 주문이 여러 칸에 들어가 합과 건수도 더할 수 없다
            if spec.sort.agg not in (AggFunc.SUM, AggFunc.COUNT) or row_keys(self._cte.c):
                depth = len(spec.rows)
                # 쪽을 나누면 첫 단계의 순서는 쪽을 고른 SQL 이 정했다
                groups = {} if page_keys is not None else self._row_metrics(1, group_exprs, sort_column, page_cond)
                exact = (groups if depth == 1 else self._row_metrics(depth, group_exprs, sort_column, page_cond), groups)
            facts = self._sort_facts(facts, page_keys, {name: key for name, (_, key) in sort_column.items()}, exact)

        # 소계 · 총계 꼭짓점 — 같은 소스 · 같은 페이지 조건으로 축 앞부분만 다시 묶는다 (HAVING 은 화면이 말단 행에만 건다)
        rolled: List[Fact] = []
        if spec.subtotals and facts:
            n_rows = len(spec.rows)
            for r, c in self._vertices(len(spec.rows), len(spec.columns)):
                kept = list(range(r)) + list(range(n_rows, n_rows + c))
                kept_specs = [all_col_specs[i] for i in kept]
                folded = [cs.result_name for i, cs in enumerate(all_col_specs) if i not in kept]
                for row in fetch(level(kept, page_cond)):
                    fact = self._fact(row, kept_specs, aggs)
                    fact.rolled_up = folded
                    rolled.append(fact)

        # ── DimensionMeta 생성 ────────────────────────────────────────
        enum_options_map = self._get_enum_options_map()
        common_code_columns = self._get_common_code_columns()
        col_display_names = self._get_column_display_names()

        dimensions: List[DimensionMeta] = []
        name_counts = Counter(cs.result_name for cs in all_col_specs)
        for cs in all_col_specs:
            # distinct values for this dimension from facts (삽입 순서 보존)
            seen_raw: Dict[Any, str] = {}
            for fact in facts:
                raw = fact.dim_values.get(cs.result_name)
                if raw not in seen_raw:
                    seen_raw[raw] = str(raw) if raw is not None else "NULL"

            transform_label_map = transform_labels(
                cs.transform, seen_raw, self._cte, cs.source, self.session, spec.max_pivot_values
            )

            # 우선순위: common_code > enum > transform > raw 문자열
            if cs.source in common_code_columns:
                labeled_pairs = self._map_common_code_values([(r, "") for r in seen_raw])
            elif cs.source in enum_options_map:
                labeled_pairs = self._map_enum_values([(r, "") for r in seen_raw], enum_options_map[cs.source])
            elif transform_label_map:
                labeled_pairs = [(r, transform_label_map.get(r, str(r) if r is not None else "NULL")) for r in seen_raw]
            else:
                labeled_pairs = [(r, str(r) if r is not None else "NULL") for r in seen_raw]

            raw_to_label = {r: lbl for r, lbl in labeled_pairs}

            # 별칭이 겹치면 fact 의 값이 어느 축 것인지 알 수 없으므로 속성을 조회하지 않는다.
            attributes: Mapping[Any, DimensionAttributes] = {}
            if self._dimension_attributes_loader is not None and seen_raw and name_counts[cs.result_name] == 1:
                attributes = self._dimension_attributes_loader(self.session, cs.source, cs.transform, list(seen_raw))

            col_type = self._column_type(cs.source) or "text"
            col_label = cs.alias or col_display_names.get(cs.source, cs.source)

            dimensions.append(
                DimensionMeta(
                    source=cs.result_name,
                    transform=cs.transform,
                    label=col_label,
                    type=col_type,
                    values=[
                        DimensionValue(raw=r, label=raw_to_label.get(r, seen_raw[r]), attributes=attributes.get(r))
                        for r in seen_raw
                    ],
                )
            )

        # ── ValueMeta 생성 ────────────────────────────────────────────
        values_meta: List[ValueMeta] = []
        for v in self._unique_values():
            v_label = v.alias or col_display_names.get(v.source, v.source)
            values_meta.append(ValueMeta(source=v.source, label=v_label, available_aggs=value_aggs[v.source]))

        total_source_rows = self._count_total_rows()

        return PivotLongResult(
            dimensions=dimensions,
            values_meta=values_meta,
            facts=facts + rolled,
            total_source_rows=total_source_rows,
            total_row_groups=total_row_groups,
        )

    @staticmethod
    def _vertices(n_rows: int, n_cols: int) -> List[Tuple[int, int]]:
        """소계 꼭짓점 (행 앞 r 단계, 열 앞 c 단계) — 큰 것부터, 맨 아래 칸 (R, C) 는 뺀다. 네 백엔드가 같은 차례다."""
        return [(r, c) for r in range(n_rows, -1, -1) for c in range(n_cols, -1, -1) if (r, c) != (n_rows, n_cols)]

    @staticmethod
    def _axis_value(val: Any) -> Any:
        # int / str / bool 은 그대로. Decimal / numpy 등만 float 으로.
        if val is not None and hasattr(val, "__float__") and not isinstance(val, (str, bool, int, float)):
            val = float(val)
        # SQL EXTRACT('year'/'month'/'quarter'/...) 는 double 반환 →
        # 정수 float (1.0, 2023.0) 은 int 로 정규화하여 transform_label_map (key=int) 와 매칭.
        if isinstance(val, float) and val.is_integer():
            val = int(val)
        # 소스 데이터의 NaN/Inf 는 JSON 직렬화 불가 → NULL 취급
        if isinstance(val, float) and not math.isfinite(val):
            val = None
        return val

    def _fact(self, row, col_specs, aggs: List[Tuple[str, AggFunc]]) -> Fact:
        """SQL 결과 한 줄 → Fact. 축 값은 JSON 에 맞게 고르고, 값은 수(없으면 0)로 싣는다."""
        row_dict = row._mapping if hasattr(row, "_mapping") else dict(zip(row.keys(), row))
        dim_values: Dict[str, Any] = {}
        for cs, val in zip(col_specs, row):  # 축 칸이 앞이고 집계 칸이 뒤다
            dim_values[cs.result_name] = self._axis_value(val)

        values: Dict[str, float] = {}
        for source, agg_fn in aggs:
            key = f"{source}@@{agg_fn.value}"
            raw_val = row_dict.get(key, 0)
            num = float(raw_val) if raw_val is not None else 0.0
            # 소스에 NaN 이 있으면 집계 결과도 NaN 으로 전파됨 — JSON 직렬화 불가라 0 처리
            values[key] = num if math.isfinite(num) else 0.0

        return Fact(dim_values=dim_values, values=values)

    def _column_type(self, source: str) -> Optional[str]:
        if kind := self._meta.get(source, {}).get("type"):
            return kind
        sql_type = self._source_column(source).type
        # SQLModel의 AutoString은 실제 문자열 타입을 감싼다.
        while isinstance(sql_type, TypeDecorator):
            sql_type = sql_type.impl
        for cls, kind in (
            (Enum, "enum"), (DateTime, "datetime"), (Date, "date"), (Boolean, "boolean"),
            (Integer, "number"), (Float, "number"), (Numeric, "number"), (String, "text"),
        ):
            if isinstance(sql_type, cls):
                return kind
        return None

    def _validate_agg(self, source: str, agg: AggFunc) -> None:
        if agg not in self._get_value_aggs(source):
            raise HTTPException(400, f"pivot: '{source}' 에는 {agg.value} 집계를 쓸 수 없다")

    # ========================================
    # Internal
    # ========================================

    def _get_value_aggs(self, value_source: str) -> List[AggFunc]:
        """value 컬럼의 타입에 따라 지원 가능한 모든 agg 함수 목록 반환"""
        col_type = self._column_type(value_source) or "number"
        # facts.values에는 숫자만 담으므로 날짜 자체를 돌려주는 MIN/MAX는 제외한다.
        if col_type in ("date", "datetime"):
            return [AggFunc.COUNT, AggFunc.COUNT_DISTINCT]
        return COLUMN_TYPE_AGG_FUNCS.get(col_type, COLUMN_TYPE_AGG_FUNCS["number"])

    def _sort_column(self, source_columns: Mapping[str, Any]) -> Dict[str, Tuple[Any, str]]:
        """정렬 열의 값을 그 열의 타입으로 읽는다 — {이름: (SQL 조건, facts 와 견줄 키)}. 쪽을 나누지 않아도 읽지 못하면 400."""
        assert self._spec is not None
        wanted = (self._spec.sort.column if self._spec.sort else None) or {}
        out: Dict[str, Tuple[Any, str]] = {}
        for cs in self._spec.columns:
            if cs.result_name not in wanted:
                continue
            expr = self._axis(cs, source_columns)
            raw = wanted[cs.result_name]
            if isinstance(raw, (list, dict)):
                raise HTTPException(400, "spec: sort.column 의 값은 목록이나 객체일 수 없다")
            # `date()` · `floor()` 의 식은 타입을 모른다 — 값을 읽을 타입을 알려 준다
            if cs.transform == ColumnTransform.DATE:
                expr = type_coerce(expr, Date())
            elif cs.transform != ColumnTransform.NONE:
                expr = type_coerce(expr, Float())
            try:
                value = coerce_value(expr, raw)
            except ValueError as e:
                raise HTTPException(400, f"spec: sort.column 의 값이 '{cs.result_name}' 에 맞지 않다 — {e}") from e
            # 타입을 모르는 열(enum)은 값을 바꾸지 않았다
            key = raw if python_type(expr) is None else self._axis_value(getattr(value, "value", value))
            out[cs.result_name] = (compare(expr, eq, value), _dim_key(key))
        return out

    def _sort_metric(self, src: Any, conds: List[Any]):
        """정렬 기준 집계식 — 고른 말단 열에만 값을 흘려(CASE) 집계한다. 열 조건이 없으면 행 합계다.

        고른 열에 칸이 없는 행과 값이 모두 NULL 인 평균은 0 이 아니라 NULL 이다 — 쪽을 나누든 아니든 맨 뒤에 선다.
        """
        assert self._spec is not None and self._spec.sort is not None
        agg, present = self._spec.sort.agg, None
        if conds:
            src = case((and_(*conds), src), else_=None)
            present = case((and_(*conds), 1))
        if agg == AggFunc.AVG:
            present = src
        metric = self._agg(src, agg)
        return metric if present is None else case((func.count(present) > 0, metric))

    def _row_metrics(self, depth: int, group_exprs: List[Any], sort_column: Dict[str, Any], page_cond: Any) -> Dict[tuple, float]:
        """행 축 앞 `depth` 단계만 묶어 원본에서 다시 센 정렬 지표 — {행 축 값들: 지표}. 값이 없는 행은 싣지 않는다.

        줄 수는 이미 상한을 지난 말단 칸보다 많을 수 없다.
        """
        assert self._spec is not None and self._spec.sort is not None and self._cte is not None
        spec, sort = self._spec, self._spec.sort
        # 고른 열의 값만 더하므로 그 열도 묶는 값이다 — 쪽을 고르는 문장과 같다
        chosen = [len(spec.rows) + i for i, cs in enumerate(spec.columns) if cs.result_name in sort_column]
        once = Once(self._cte, [group_exprs[i] for i in [*range(depth), *chosen]], [sort.value], page_cond)
        axes = [self._axis(cs, once.columns).label(f"d{i}") for i, cs in enumerate(spec.rows[:depth])]
        conds = [condition for condition, _ in self._sort_column(once.columns).values()]
        metric = self._sort_metric(once.value(sort.value), conds)
        query = select(*axes, metric.label("m")).select_from(once.rows)
        if page_cond is not None and once.rows is self._cte:
            query = query.where(page_cond)
        rows = self.session.execute(query.group_by(*axes)).fetchall()
        found = {tuple(self._axis_value(value) for value in key): m for *key, m in rows}
        return {key: float(m) for key, m in found.items() if m is not None and math.isfinite(m)}

    def _sort_facts(
        self,
        facts: List["Fact"],
        page_keys,
        wanted: Dict[str, str],
        exact: Optional[Tuple[Dict[tuple, float], Dict[tuple, float]]] = None,
    ):
        """facts 를 정렬 기준으로 세운다 — 첫 행 축 그룹은 SQL 이 정한 페이지 순서(있으면)를, 그 아래 행은 지표를 따른다.

        `exact` 는 원본에서 다시 센 (행, 첫 행 축)의 지표다. 없으면 칸을 더한다.
        프론트는 facts 의 등장 순서로 행을 세우므로 여기 순서가 곧 화면 순서다.
        """
        assert self._spec is not None
        sort = self._spec.sort
        assert sort is not None
        row_names = [cs.result_name for cs in self._spec.rows]
        value_key = f"{sort.value}@@{sort.agg.value}"

        def matches(fact: Fact) -> bool:
            return all(_dim_key(fact.dim_values.get(k)) == v for k, v in wanted.items())

        # 행 조합(전 행 축) 별 지표 — 고른 열(또는 전 열)의 값 합
        metric: Dict[tuple, float] = {} if exact is None else exact[0]
        for fact in facts if exact is None else ():
            if not matches(fact):
                continue
            key = tuple(fact.dim_values.get(n) for n in row_names)
            metric[key] = metric.get(key, 0.0) + fact.values.get(value_key, 0.0)

        sign = -1.0 if sort.direction == "desc" else 1.0
        group_order: Dict[Any, float]
        if page_keys is not None:
            # SQL 조건에는 원본을 쓰되 순위 키는 fact의 축 값과 같은 형식으로 맞춘다.
            group_order = {self._axis_value(k): i for i, k in enumerate(page_keys)}
            fallback = len(group_order)
        else:
            # 행별 지표를 순서대로 모아야 sum의 실수 보정과 동점 순서가 유지된다.
            grouped: Dict[Any, List[float]] = {}
            for key, value in (metric if exact is None else exact[1]).items():
                grouped.setdefault(key[0], []).append(value)
            group_order = {first: sign * sum(values) for first, values in grouped.items()}
            fallback = float("inf")

        page = self._spec.group_pagination
        group_index = 0
        if page_keys is not None and page and page.group_column:
            group_index = next(i for i, axis in enumerate(self._spec.rows) if axis.source == page.group_column)

        # 지표가 같은 갈래는 쪽을 고르는 SQL 처럼 축 값 차례다(facts 는 그 차례로 온다). 말단 행의 값으로 섞지 않는다
        ties: Dict[Any, int] = {}
        if page_keys is None:
            for fact in facts:
                ties.setdefault(fact.dim_values.get(row_names[0]), len(ties))

        def sort_key(fact: Fact):
            key = tuple(fact.dim_values.get(n) for n in row_names)
            m = metric.get(key)
            # 지표가 없는 행(고른 열에 값이 없음)은 뒤로
            return (group_order.get(key[group_index], fallback), ties.get(key[0], 0), m is None, sign * (m or 0.0))

        return sorted(facts, key=sort_key)

    def _unique_values(self) -> List[ValueSpec]:
        """source 기준 dedup — 이름과 자리는 첫 ValueSpec 을 따른다. 셀 집계는 `_value_aggs` 가 모든 선언에서 합친다."""
        assert self._spec is not None
        seen: set = set()
        out: List[ValueSpec] = []
        for v in self._spec.values:
            if v.source in seen:
                continue
            seen.add(v.source)
            out.append(v)
        return out

    def _value_aggs(self) -> Dict[str, List[AggFunc]]:
        """원본 열마다 SELECT 할 집계 — 제한 없는 선언이 있으면 컬럼 타입이 받는 집계 전부에 꼭 셀 집계를 더한다."""
        assert self._spec is not None
        return {
            source: list(dict.fromkeys([*(self._get_value_aggs(source) if every else []), *needed]))
            for source, (every, needed) in self._spec.value_needs().items()
        }

    def _axis(self, cs: ColumnSpec, columns: Mapping[str, Any]):
        """축의 식 — 원본이나 `Once` 가 다시 고른 열로 만든다."""
        self._source_column(cs.source)
        return TransformRegistry.get(cs.transform).apply(columns[cs.source])

    def _source_column(self, name: str):
        """CTE 의 컬럼 — 없으면 요청 오류(ValueError)다.

        호출자(스펙 검증)가 놓친 이름이 AttributeError 로 새면 라우트에서 500 이
        된다. 틀린 요청은 서버 오류가 아니다 — ValueError 는 400 으로 매핑된다.
        """
        assert self._cte is not None
        col = self._cte.c.get(name)  # getattr 는 `keys` 같은 이름에 열 대신 메서드를 준다
        if col is None:
            raise ValueError(f"피벗 소스에 없는 컬럼: {name}")
        return col

    def _validate(self) -> None:
        if self._cte is None:
            raise ValueError("소스 설정 필요: from_query()")
        if self._spec is None:
            raise ValueError("Pivot 스펙 설정 필요: pivot(spec)")
        page = self._spec.group_pagination
        if self._spec.rows and page is not None and page.enabled and (page.page - 1) * page.page_size > MAX_OFFSET:
            raise HTTPException(400, "spec.group_pagination: 페이지 위치(page × page_size)가 너무 크다")

    def _count_total_rows(self) -> Optional[int]:
        """원본의 행 수 — 목록을 펼쳤어도 주문의 수다."""
        assert self._cte is not None
        orders = row_keys(self._cte.c).get("")
        source = self._cte if orders is None else select(*orders).distinct().subquery()
        return self.session.execute(select(func.count()).select_from(source)).scalar()

    def _get_enum_options_map(self) -> Dict[str, List[str]]:
        """주입된 메타에서 enum 컬럼 옵션 매핑 추출"""
        return {
            name: (info.get("options") or [])
            for name, info in self._meta.items()
            if info.get("type") == "enum" and info.get("options")
        }

    def _get_common_code_columns(self) -> List[str]:
        """주입된 메타에서 common_code 타입 컬럼 목록 추출"""
        return [name for name, info in self._meta.items() if info.get("type") == "common_code"]

    def _map_common_code_values(self, values: List[Tuple[Any, str]]) -> List[Tuple[Any, str]]:
        """호출자가 제공한 조회기로 코드 값을 표시 이름으로 바꾼다."""
        if not values:
            return values

        # idx 목록 추출 (None 제외)
        idx_list = [v[0] for v in values if v[0] is not None]
        if not idx_list:
            return values

        try:
            # 코드 이름은 호출자가 준 로더로 읽는다 (없으면 raw 값 유지)
            idx_to_name = self._load_common_code_names(idx_list)

            # 값 매핑
            result = []
            for raw_val, _ in values:
                if raw_val is None:
                    label = "없음"
                elif raw_val in idx_to_name:
                    label = idx_to_name[raw_val]
                else:
                    label = str(raw_val)  # 매핑 실패 시 원본 사용
                result.append((raw_val, label))

            return result
        except Exception as e:
            logger.warning(f"코드 매핑 실패: {e}")
            return values

    def _map_enum_values(self, values: List[Tuple[Any, str]], options: List[str]) -> List[Tuple[Any, str]]:
        """
        enum 값을 레이블로 매핑

        str, Enum (예: OrderStatus.DONE) → value (예: "완료")
        - Python enum이 (str, Enum) 형태인 경우, .value가 레이블
        - 그 외의 경우 options 리스트로 fallback 매핑
        """
        result = []
        for raw_val, _ in values:
            label = str(raw_val)  # 기본값: 원본 문자열

            if raw_val is not None:
                # hasattr 체크로 enum 객체인지 확인
                if hasattr(raw_val, "value"):
                    # str, Enum인 경우 .value가 한국어 레이블
                    label = raw_val.value
                else:
                    # 문자열인 경우 options에서 매칭 시도
                    raw_str = str(raw_val)
                    if raw_str in options:
                        label = raw_str

            result.append((raw_val, label))
        return result

    def _agg(self, col, agg: AggFunc):
        return {
            AggFunc.SUM: lambda c: func.coalesce(func.sum(c), 0),
            AggFunc.COUNT: func.count,
            # 평균은 자르지 않는다 — 클라이언트 모드 · 묶음 줄 집계(`avg`)와 같은 값. 보이는 자릿수는 화면의 형식이 정한다
            AggFunc.AVG: lambda c: func.coalesce(func.avg(c), 0),
            AggFunc.MIN: func.min,
            AggFunc.MAX: func.max,
            AggFunc.COUNT_DISTINCT: lambda c: func.count(func.distinct(c)),
        }.get(agg, func.sum)(col)

    def _load_common_code_names(self, idx_list: List[int]) -> Dict[int, str]:
        """common_code 컬럼 값 -> 표시 이름. 로더가 없으면 빈 dict (raw 값 유지)."""
        if self._code_name_loader is None or not idx_list:
            return {}
        try:
            return dict(self._code_name_loader(self.session, list(idx_list)))
        except Exception as e:
            logger.warning(f"코드 이름 조회 실패: {e}")
            return {}

    def _get_column_display_names(self) -> Dict[str, str]:
        """주입된 메타에서 컬럼 → 표시 라벨 매핑 추출"""
        return {name: info.get("label", name) for name, info in self._meta.items()}
