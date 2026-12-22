"""
PivotBuilder 타입 정의

Pivot 쿼리 빌더에서 사용하는 모든 타입, Enum, Schema 정의
"""

from abc import ABC, abstractmethod
from enum import Enum
from typing import Any, Dict, Generic, List, Literal, Optional, Tuple, TypedDict, TypeVar

from koko_table_server.request import NonNegativeInteger
from pydantic import BaseModel, Field, StrictBool, model_serializer, model_validator
from sqlalchemy.sql.expression import CTE
from sqlmodel import Session


class ColumnMetaInfo(TypedDict, total=False):
    """PivotBuilder 가 도메인 무지 상태로 컬럼을 해석하기 위한 메타 dict.

    호출자(서비스 레이어)가 모델별 메타를 만들어 PivotBuilder 에 주입한다.
    common_code_path / depends_on 은 PivotBuilder 자체는 사용하지 않지만
    API 응답을 만들 때 함께 흘려보내기 위해 옵션 필드로 둔다 (도메인 무지 위배 아님).
    """

    label: str
    type: str  # "number" | "text" | "date" | "datetime" | "boolean" | "enum" | "common_code" | "other"
    options: Optional[List[str]]  # type == "enum" 일 때 옵션 라벨 목록
    common_code_path: str  # 코드 조회 경로
    depends_on: str  # cascade: 옵션이 다른 컬럼 값에 종속될 때 부모 컬럼명


# ============================================================
# Enums
# ============================================================


class AggFunc(str, Enum):
    """집계 함수"""

    SUM = "SUM"
    COUNT = "COUNT"
    AVG = "AVG"
    MIN = "MIN"
    MAX = "MAX"
    COUNT_DISTINCT = "COUNT_DISTINCT"


class ColumnTransform(str, Enum):
    """컬럼 변환 함수 (제한된 옵션)"""

    NONE = "none"  # 변환 없이 그대로
    # 날짜 관련
    MONTH = "month"  # 1월~12월
    QUARTER = "quarter"  # Q1~Q4
    YEAR = "year"  # 2023, 2024...
    WEEK = "week"  # 1주차~53주차
    DAY_OF_WEEK = "day_of_week"  # 일~토
    DATE = "date"  # 날짜만 (시간 제외)
    YEAR_MONTH = "year_month"  # 202611 → 2026년 11월 (해를 담은 달)
    YEAR_QUARTER = "year_quarter"  # 20264 → 2026년 4분기 (해를 담은 분기)
    # 숫자 범위 (금액 등)
    RANGE_10K = "range_10k"  # 1만 단위
    RANGE_100K = "range_100k"  # 10만 단위
    RANGE_1M = "range_1m"  # 100만 단위
    RANGE_10M = "range_10m"  # 1000만 단위
    RANGE_100M = "range_100m"  # 1억 단위


class HavingOperator(str, Enum):
    """HAVING 절 연산자"""

    EQ = "eq"  # =
    NE = "ne"  # !=
    GT = "gt"  # >
    GTE = "gte"  # >=
    LT = "lt"  # <
    LTE = "lte"  # <=


# ============================================================
# Transform / AggFunc 매핑
# ============================================================

# Transform별 레이블 (프론트엔드 표시용)
TRANSFORM_LABELS: Dict[ColumnTransform, str] = {
    ColumnTransform.NONE: "변환 없음",
    # 날짜
    ColumnTransform.MONTH: "월",
    ColumnTransform.QUARTER: "분기",
    ColumnTransform.YEAR: "연도",
    ColumnTransform.WEEK: "주차",
    ColumnTransform.DAY_OF_WEEK: "요일",
    ColumnTransform.DATE: "날짜",
    ColumnTransform.YEAR_MONTH: "연-월",
    ColumnTransform.YEAR_QUARTER: "연-분기",
    # 숫자 범위
    ColumnTransform.RANGE_10K: "1만 단위",
    ColumnTransform.RANGE_100K: "10만 단위",
    ColumnTransform.RANGE_1M: "100만 단위",
    ColumnTransform.RANGE_10M: "1000만 단위",
    ColumnTransform.RANGE_100M: "1억 단위",
}

# 컬럼 타입별 사용 가능한 Transform
COLUMN_TYPE_TRANSFORMS: Dict[str, List[ColumnTransform]] = {
    "date": [
        ColumnTransform.MONTH,
        ColumnTransform.QUARTER,
        ColumnTransform.YEAR,
        ColumnTransform.WEEK,
        ColumnTransform.DAY_OF_WEEK,
        ColumnTransform.DATE,
        ColumnTransform.YEAR_MONTH,
        ColumnTransform.YEAR_QUARTER,
    ],
    "datetime": [
        ColumnTransform.MONTH,
        ColumnTransform.QUARTER,
        ColumnTransform.YEAR,
        ColumnTransform.WEEK,
        ColumnTransform.DAY_OF_WEEK,
        ColumnTransform.DATE,
        ColumnTransform.YEAR_MONTH,
        ColumnTransform.YEAR_QUARTER,
    ],
    # 숫자 타입은 범위 transform 가능
    "number": [
        ColumnTransform.RANGE_10K,
        ColumnTransform.RANGE_100K,
        ColumnTransform.RANGE_1M,
        ColumnTransform.RANGE_10M,
        ColumnTransform.RANGE_100M,
    ],
    "text": [],
    "boolean": [],
    "enum": [],  # enum은 transform 없음 (이미 정해진 옵션 값 사용)
    "common_code": [],  # common_code도 transform 없음 (idx → name 변환은 프론트엔드에서 처리)
    "other": [],
}

# 컬럼 타입별 사용 가능한 집계 함수
COLUMN_TYPE_AGG_FUNCS: Dict[str, List[AggFunc]] = {
    "number": [
        AggFunc.SUM,
        AggFunc.COUNT,
        AggFunc.AVG,
        AggFunc.MIN,
        AggFunc.MAX,
        AggFunc.COUNT_DISTINCT,
    ],
    "date": [
        AggFunc.COUNT,
        AggFunc.MIN,
        AggFunc.MAX,
        AggFunc.COUNT_DISTINCT,
    ],
    "datetime": [
        AggFunc.COUNT,
        AggFunc.MIN,
        AggFunc.MAX,
        AggFunc.COUNT_DISTINCT,
    ],
    "text": [
        AggFunc.COUNT,
        AggFunc.COUNT_DISTINCT,
    ],
    "boolean": [
        AggFunc.COUNT,
        AggFunc.COUNT_DISTINCT,
    ],
    "enum": [
        AggFunc.COUNT,
        AggFunc.COUNT_DISTINCT,
    ],
    "common_code": [
        AggFunc.COUNT,
        AggFunc.COUNT_DISTINCT,
    ],
    "other": [
        AggFunc.COUNT,
        AggFunc.COUNT_DISTINCT,
    ],
}


# ============================================================
# Spec Models
# ============================================================

T = TypeVar("T", bound=ColumnTransform)


class ColumnSpec(BaseModel, Generic[T]):
    """컬럼 스펙 (rows, column 공용)"""

    source: str = Field(description="원본 컬럼명")
    transform: ColumnTransform = Field(default=ColumnTransform.NONE, description="변환 함수")
    alias: Optional[str] = Field(default=None, description="결과 컬럼 별칭 (None이면 source 사용)")

    @property
    def result_name(self) -> str:
        """결과 컬럼명"""
        if self.alias:
            return self.alias
        if self.transform == ColumnTransform.NONE:
            return self.source
        return f"{self.source}_{self.transform.value}"


class ValueSpec(BaseModel):
    """집계 값 스펙"""

    agg: AggFunc = Field(description="집계 함수 (default agg, 프론트 초기 표시용)")
    source: str = Field(description="집계할 컬럼명")
    alias: Optional[str] = Field(default=None, description="결과 컬럼 별칭")
    aggs: Optional[List[AggFunc]] = Field(
        default=None,
        description="백엔드에서 추가로 계산할 agg 목록. None 이면 해당 컬럼 타입의 available_aggs 전체를 자동 사용.",
    )

    @property
    def result_prefix(self) -> str:
        """결과 컬럼 prefix - 항상 source 컬럼명 기반 (alias는 표시용)"""
        return self.source


class HavingCondition(BaseModel):
    """HAVING 절 조건"""

    agg: AggFunc = Field(description="집계 함수")
    source: str = Field(description="집계할 컬럼")
    operator: HavingOperator = Field(description="비교 연산자")
    value: float = Field(description="비교 값")


class RowGroupingSpec(BaseModel):
    """Row Grouping 스펙 (프론트엔드 MRT용)"""

    enabled: StrictBool = Field(default=False, description="Row Grouping 활성화")
    group_columns: List[str] = Field(default=[], description="그룹화할 컬럼들 (rows 중에서 선택, 순서대로 계층)")
    expanded: StrictBool = Field(default=True, description="초기 확장 상태")
    aggregations: Dict[str, AggFunc] = Field(default={}, description="컬럼별 집계 함수 (그룹 행에 표시)")


class GroupPaginationSpec(BaseModel):
    """그룹 단위 페이지네이션 스펙"""

    enabled: bool = Field(default=False, description="그룹 단위 페이지네이션 활성화")
    page: int = Field(default=1, ge=1, description="페이지 번호 (1부터 시작)")
    page_size: int = Field(default=10, ge=1, le=100, description="페이지당 그룹 수")
    group_column: Optional[str] = Field(default=None, description="그룹 기준 컬럼 (None이면 첫 번째 row 컬럼 사용)")


class PivotSortSpec(BaseModel):
    """행 정렬 — 말단 열(또는 행 합계)의 집계값 기준.

    화면에서 열 헤더를 누르면 그 열의 값으로 행(첫 행 축 그룹)을 세운다. 행 축이 서버에서 페이지로 잘리므로
    정렬도 서버가 해야 "전체 중 상위" 가 맞다. `column` 은 열 축 result_name → 원시값(말단 열 하나를 고른다),
    None 이면 행 합계(모든 열)다.
    """

    value: str = Field(description="values 의 source")
    agg: AggFunc = Field(default=AggFunc.SUM, description="집계 함수")
    column: Optional[Dict[str, Any]] = Field(default=None, description="열 축 result_name → 원시값. None = 행 합계")
    direction: Literal["asc", "desc"] = Field(default="desc")


class PivotSpec(BaseModel):
    """
    Pivot 스펙 (axes 통합)

    `axes` 는 정확히 2 개의 동등한 축이다. axes[0] 이 row 자리, axes[1] 이 col 자리.
    transpose 는 `axes[1], axes[0]` swap 으로 처리되며 별도 endpoint 가 없다.

    **단일 pivot 컬럼 예시:**
        {
            "axes": [
                [{"source": "channel"}],
                [{"source": "order_date", "transform": "month"}]
            ],
            "values": [{"agg": "SUM", "source": "payment_amount"}]
        }

    **다중 pivot 컬럼 예시 (연도-월별):**
        {
            "axes": [
                [{"source": "channel"}],
                [
                    {"source": "order_date", "transform": "year"},
                    {"source": "order_date", "transform": "month"}
                ]
            ],
            "values": [{"agg": "SUM", "source": "payment_amount"}]
        }
    """

    axes: Tuple[List[ColumnSpec], List[ColumnSpec]] = Field(
        description="2 개의 동등한 축. axes[0]=row 자리, axes[1]=col 자리. transpose 는 swap."
    )
    values: List[ValueSpec] = Field(description="집계 설정")
    having: List[HavingCondition] = Field(default=[], description="HAVING 절 조건 (집계 결과 필터링)")
    max_pivot_values: NonNegativeInteger = Field(
        default=50,
        description="화면에 그릴 열 수의 상한. 서버는 facts 를 자르지 않는다 — 화면이 자르고 몇 열이 빠졌는지 알린다.",
    )
    # NOTE: pivot_separator 필드는 제거됨. 백엔드 builder.py 의 PIVOT_SEPARATOR 상수 사용.
    # Row Grouping (MRT enableGrouping 용)
    row_grouping: Optional[RowGroupingSpec] = Field(default=None, description="Row Grouping 설정 (axes[0] 기준)")
    # 그룹 단위 페이지네이션
    group_pagination: Optional[GroupPaginationSpec] = Field(
        default=None, description="그룹 단위 페이지네이션 설정 (axes[0] 기준)"
    )
    # 행 정렬 — 말단 열(또는 합계)의 집계값 기준. 페이지네이션과 함께 서버가 건다
    sort: Optional[PivotSortSpec] = Field(default=None, description="행 정렬 (말단 열 또는 행 합계의 집계값)")
    # 소계 · 총계 — 행 축 앞 r 단계 × 열 축 앞 c 단계 꼭짓점마다 원본에서 다시 센 fact 를 더 싣는다
    subtotals: StrictBool = Field(
        default=False,
        description="true 면 축 앞부분 조합(꼭짓점)마다 원본에서 다시 센 fact 를 rolled_up 과 함께 더 싣는다 (고유 개수 소계 · 총계용). HAVING 은 걸지 않는다",
    )

    # ---- 편의 접근자 (legacy 코드 호환을 위해 property 로 노출) ----
    @property
    def rows(self) -> List[ColumnSpec]:
        return self.axes[0]

    @property
    def columns(self) -> List[ColumnSpec]:
        return self.axes[1]

    @model_validator(mode="after")
    def validate_spec(self):
        if not self.values:
            raise ValueError("values 는 최소 1 개 이상 필요합니다")

        # Row Grouping 검증
        if self.row_grouping and self.row_grouping.enabled:
            row_sources = [r.source for r in self.axes[0]]
            for gc in self.row_grouping.group_columns:
                if gc not in row_sources:
                    raise ValueError(f"group_column '{gc}' 이 axes[0] 에 없습니다")

        # 정렬 검증 — 값은 values 에, 열 조건 키는 axes[1] 의 result_name 에 있어야 한다
        if self.sort is not None:
            if self.sort.value not in {v.source for v in self.values}:
                raise ValueError(f"sort.value '{self.sort.value}' 이 values 에 없습니다")
            if self.sort.column:
                col_names = {c.result_name for c in self.axes[1]}
                unknown = set(self.sort.column) - col_names
                if unknown:
                    raise ValueError(f"sort.column 의 {sorted(unknown)} 이 axes[1] 에 없습니다")

        # 그룹 페이지네이션 검증
        if self.group_pagination and self.group_pagination.enabled:
            if self.group_pagination.group_column:
                row_sources = [r.source for r in self.axes[0]]
                if self.group_pagination.group_column not in row_sources:
                    raise ValueError(f"group_column '{self.group_pagination.group_column}' 이 axes[0] 에 없습니다")

        return self


# ============================================================
# Result Models
# ============================================================


# ============================================================
# Model Column Metadata (프론트엔드 제공용)
# ============================================================


class ModelColumnInfo(BaseModel):
    """
    모델 컬럼 메타데이터 (프론트엔드 Pivot 설정 UI용)

    - 모든 컬럼은 ROW/COLUMN 축에 사용 가능
    - 숫자 타입 컬럼만 VALUE(집계)에 사용 가능
    """

    name: str = Field(description="컬럼명")
    type: str = Field(description="컬럼 타입 (number, text, date, datetime, boolean, enum)")
    label: str = Field(description="표시 레이블")
    nullable: bool = Field(default=True, description="NULL 허용 여부")
    available_transforms: List[ColumnTransform] = Field(default_factory=list, description="사용 가능한 변환 함수")
    available_agg_funcs: List[AggFunc] = Field(
        default_factory=list, description="사용 가능한 집계 함수 (빈 배열이면 VALUE로 사용 불가)"
    )
    common_code_path: Optional[str] = Field(
        default=None,
        description="화면에서 코드 값을 표시 이름으로 변환할 때 쓰는 경로",
    )
    # Enum 옵션 (type이 enum인 경우)
    enum_options: Optional[List[str]] = Field(
        default=None, description="Enum 옵션 목록 (type이 enum인 경우). 값 자체가 레이블로 사용됨"
    )
    # Cascade 의존성 (common_code 컬럼의 옵션이 다른 컬럼 값에 종속될 때 부모 컬럼명)
    depends_on: Optional[str] = Field(
        default=None,
        description="cascade: 옵션이 다른 컬럼에 종속될 때 부모 컬럼명 (예: channel.depends_on = 'channel_type')",
    )

    @classmethod
    def from_column(
        cls,
        name: str,
        col_type: str,
        label: Optional[str] = None,
        nullable: bool = True,
        common_code_path: Optional[str] = None,
        enum_options: Optional[List[str]] = None,
        depends_on: Optional[str] = None,
    ) -> "ModelColumnInfo":
        """
        컬럼 정보로부터 ModelColumnInfo 생성

        Args:
            name: 컬럼명
            col_type: SQLAlchemy 컬럼 타입 문자열 또는 pivot model에서 정의한 타입
            label: 표시 레이블 (None이면 name 사용)
            nullable: NULL 허용 여부
            common_code_path: 코드 조회 경로
            enum_options: Enum 옵션 목록 (type이 enum인 경우)
        """
        # 타입 정규화 (enum, common_code는 그대로 사용)
        if col_type in ("enum", "common_code"):
            normalized_type = col_type
        else:
            normalized_type = cls._normalize_type(col_type)

        return cls(
            name=name,
            type=normalized_type,
            label=label or name,
            nullable=nullable,
            available_transforms=COLUMN_TYPE_TRANSFORMS.get(normalized_type, []),
            available_agg_funcs=COLUMN_TYPE_AGG_FUNCS.get(normalized_type, []),
            common_code_path=common_code_path,
            enum_options=enum_options,
            depends_on=depends_on,
        )

    @staticmethod
    def _normalize_type(col_type: str) -> str:
        """SQLAlchemy 타입을 정규화된 타입으로 변환"""
        col_type_lower = col_type.lower()

        # 숫자 타입
        if any(t in col_type_lower for t in ["int", "float", "decimal", "numeric", "double", "real"]):
            return "number"

        # 날짜/시간 타입
        if "datetime" in col_type_lower or "timestamp" in col_type_lower:
            return "datetime"
        if "date" in col_type_lower:
            return "date"

        # 불리언 타입
        if "bool" in col_type_lower:
            return "boolean"

        # 문자열 타입
        if any(t in col_type_lower for t in ["varchar", "text", "char", "string"]):
            return "text"

        return "other"


class ModelInfo(BaseModel):
    """모델 정보 (프론트엔드 Pivot 설정 UI용)"""

    name: str = Field(description="모델명 (API에서 사용)")
    display_name: str = Field(description="표시명")
    description: Optional[str] = Field(default=None, description="설명")
    columns: List[ModelColumnInfo] = Field(default_factory=list, description="컬럼 메타데이터 목록")


# ============================================================
# Long Format Result Models
# ============================================================


class DimensionValue(BaseModel):
    """Dimension 의 단일 distinct 값 (raw + 표시 레이블)"""

    raw: Any = Field(description="원시값 (int / str / ...)")
    label: str = Field(description="표시 레이블")


class DimensionMeta(BaseModel):
    """각 axis 차원 메타데이터"""

    source: str = Field(description="원본 컬럼명")
    transform: ColumnTransform = Field(default=ColumnTransform.NONE, description="적용된 transform")
    label: str = Field(description="표시 레이블")
    type: str = Field(description="컬럼 타입 (common_code / enum / number / text / date / ...)")
    values: List[DimensionValue] = Field(default_factory=list, description="데이터에 존재하는 distinct (raw, label) 쌍")


class ValueMeta(BaseModel):
    """집계 값 메타데이터"""

    source: str = Field(description="원본 컬럼명")
    label: str = Field(description="표시 레이블")
    available_aggs: List[AggFunc] = Field(default_factory=list, description="사용 가능한 집계 함수 목록")


class Fact(BaseModel):
    """Long format 단일 행"""

    dim_values: Dict[str, Any] = Field(description="dimension source → transform 적용 후 raw 값")
    values: Dict[str, float] = Field(description='"{source}@@{agg}" → 집계값')
    rolled_up: Optional[List[str]] = Field(
        default=None, description="subtotals 로 더 실은 fact 에서 접은 축 이름들. 맨 아래 칸에는 없다"
    )

    @model_serializer(mode="wrap")
    def _omit_leaf_rolled_up(self, handler):
        # 맨 아래 칸은 필드 자체를 싣지 않는다 — 네 백엔드가 같은 JSON 을 낸다
        data = handler(self)
        if not self.rolled_up:
            data.pop("rolled_up", None)
        return data


class PivotLongResult(BaseModel):
    """Long format pivot 결과 — axes 순서 무관하게 동일한 응답"""

    dimensions: List[DimensionMeta] = Field(description="모든 axes 의 dimension 메타데이터 (axes[0] + axes[1] 순서)")
    values_meta: List[ValueMeta] = Field(description="집계 값 메타데이터")
    facts: List[Fact] = Field(description="Long format row 목록")
    total_source_rows: Optional[int] = Field(default=None, description="원본 데이터 총 row 수")
    total_row_groups: Optional[int] = Field(
        default=None, description="group_pagination 이 켜졌을 때 행 축 그룹 전체 수 (페이지 계산용)"
    )


class Transform(ABC):
    """컬럼 변환 전략 추상 클래스"""

    @abstractmethod
    def apply(self, column) -> Any:
        """
        CTE 컬럼에 Transform 적용

        Args:
            column: SQLAlchemy 컬럼 표현식

        Returns:
            변환된 SQL 표현식
        """

    @abstractmethod
    def get_fixed_values(self) -> Optional[List[Tuple[Any, str]]]:
        """
        고정값 반환 (DB 조회 불필요한 경우)

        Returns:
            List of (raw_value, display_label) 또는 None (동적 조회 필요)
        """

    @abstractmethod
    def resolve_dynamic(self, cte: CTE, source: str, session: Session, max_values: int) -> List[Tuple[Any, str]]:
        """
        동적 값 조회 (CTE에서 고유값 조회)

        Args:
            cte: CTE 표현식
            source: 원본 컬럼명
            session: DB 세션
            max_values: 최대 조회 개수

        Returns:
            List of (raw_value, display_label)
        """

    @abstractmethod
    def make_condition(self, col_expr, raw_value) -> Any:
        """
        CASE WHEN 조건 생성

        Args:
            col_expr: 변환이 적용된 컬럼 표현식
            raw_value: 비교할 원시값

        Returns:
            SQLAlchemy 조건 표현식
        """
