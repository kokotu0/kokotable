"""
Transforms - 컬럼 변환 전략들
"""

import enum as py_enum
from datetime import datetime
from typing import Any, Dict, Iterable, List, Optional, Tuple

from sqlalchemy.sql.expression import CTE
from sqlmodel import Session, select

from .date import (
    DateTransform,
    DayOfWeekTransform,
    MonthTransform,
    QuarterTransform,
    WeekTransform,
    YearMonthTransform,
    YearQuarterTransform,
    YearTransform,
)
from .number import (
    Range1MTransform,
    Range10KTransform,
    Range10MTransform,
    Range100KTransform,
    Range100MTransform,
    RangeTransformBase,
)
from .types import ColumnTransform, Transform

__all__ = [
    "ColumnTransform",
    "Transform",
    "TransformRegistry",
    "NoneTransform",
    "YearTransform",
    "MonthTransform",
    "QuarterTransform",
    "WeekTransform",
    "DayOfWeekTransform",
    "DateTransform",
    "YearMonthTransform",
    "YearQuarterTransform",
]


class NoneTransform(Transform):
    """변환 없이 원본 값 그대로 사용"""

    def apply(self, column) -> Any:
        """변환 없이 컬럼 그대로 반환"""
        return column

    def get_fixed_values(self) -> Optional[List[Tuple[Any, str]]]:
        """고정값 없음 - 동적 조회 필요"""
        return None

    def resolve_dynamic(self, cte: CTE, source: str, session: Session, max_values: int) -> List[Tuple[Any, str]]:
        """CTE에서 컬럼 고유값 조회"""
        import logging

        logger = logging.getLogger(__name__)

        col = cte.c[source]

        q = select(col).distinct().limit(max_values)
        rows = session.execute(q).fetchall()

        result = []
        for r in rows:
            raw_val = r[0]
            # 디버그 로그
            logger.info(
                f"[NoneTransform] source={source}, raw_val={raw_val!r}, type={type(raw_val)}, hasattr_value={hasattr(raw_val, 'value')}"
            )

            if raw_val is None:
                label = "NULL"
            elif hasattr(raw_val, "value"):
                # Python enum (str, Enum)의 경우 .value가 한국어 레이블
                label = str(raw_val.value)
                logger.info(f"[NoneTransform] Using .value: {label}")
            else:
                label = str(raw_val)
            result.append((raw_val, label))

        logger.info(f"[NoneTransform] Final result: {result}")
        return result

    def make_condition(self, col_expr, raw_value) -> Any:
        """비교 조건 생성

        Python enum의 경우 DB에 저장된 값은 .value이므로
        enum 객체를 직접 비교하면 SQLAlchemy가 자동 변환
        """
        if raw_value is None or raw_value == "NULL":
            return col_expr.is_(None)

        # Python enum의 경우 SQLAlchemy가 자동으로 .value로 변환
        # 직접 비교하면 DB 값과 일치
        return col_expr == raw_value


class TransformRegistry:
    """Transform 전략 레지스트리 (싱글톤 패턴)"""

    _transforms: Dict[ColumnTransform, Transform] = {}
    _initialized: bool = False

    @classmethod
    def register(cls, transform_type: ColumnTransform, transform: Transform) -> None:
        """
        Transform 등록

        Args:
            transform_type: ColumnTransform enum 값
            transform: Transform 인스턴스
        """
        cls._transforms[transform_type] = transform

    @classmethod
    def get(cls, transform_type: ColumnTransform) -> Transform:
        """
        Transform 조회

        Args:
            transform_type: ColumnTransform enum 값

        Returns:
            등록된 Transform 인스턴스

        Raises:
            KeyError: 등록되지 않은 Transform
        """
        cls._ensure_initialized()

        if transform_type not in cls._transforms:
            raise KeyError(f"등록되지 않은 Transform: {transform_type}")

        return cls._transforms[transform_type]

    @classmethod
    def _ensure_initialized(cls) -> None:
        """초기화 보장 (lazy initialization)"""
        if cls._initialized:
            return

        # None (기본)
        cls.register(ColumnTransform.NONE, NoneTransform())

        # 날짜 변환
        cls.register(ColumnTransform.YEAR, YearTransform())
        cls.register(ColumnTransform.MONTH, MonthTransform())
        cls.register(ColumnTransform.QUARTER, QuarterTransform())
        cls.register(ColumnTransform.WEEK, WeekTransform())
        cls.register(ColumnTransform.DAY_OF_WEEK, DayOfWeekTransform())
        cls.register(ColumnTransform.DATE, DateTransform())
        cls.register(ColumnTransform.YEAR_MONTH, YearMonthTransform())
        cls.register(ColumnTransform.YEAR_QUARTER, YearQuarterTransform())

        # 숫자 범위 변환
        cls.register(ColumnTransform.RANGE_10K, Range10KTransform())
        cls.register(ColumnTransform.RANGE_100K, Range100KTransform())
        cls.register(ColumnTransform.RANGE_1M, Range1MTransform())
        cls.register(ColumnTransform.RANGE_10M, Range10MTransform())
        cls.register(ColumnTransform.RANGE_100M, Range100MTransform())

        cls._initialized = True

    @classmethod
    def list_all(cls) -> Dict[ColumnTransform, Transform]:
        """등록된 모든 Transform 조회"""
        cls._ensure_initialized()
        return cls._transforms.copy()


def _dim_key(value: Any) -> str:
    """차원 값의 비교 키 — Enum 은 **값**으로 접는다.

    응답은 Enum 컬럼을 값으로 직렬화하므로(OrderStatus.PENDING → "대기") 화면이 되보내는
    `sort.column` 도 값이다. 반면 facts 의 `dim_values` 는 SQLAlchemy 가 돌려준 Enum 멤버라
    `str()` 로 맞비교하면 "OrderStatus.PENDING" vs "대기" 로 어긋난다 — QueryBuilder 의
    `_coerce_enum_filter_value` 가 필터에서 막는 것과 같은 비대칭이다.
    """
    if isinstance(value, py_enum.Enum):
        return str(value.value)
    if isinstance(value, datetime):
        return str(value.replace(tzinfo=None))  # UTC 열은 시간대가 붙은 시각을 준다
    return str(value)


def transform_labels(
    kind: ColumnTransform, values: Iterable[Any], cte: CTE, source: str, session: Session, max_values: int
) -> Dict[Any, str]:
    # long 응답은 열 상한 밖의 칸도 합계에 쓰므로 응답에 실린 값마다 라벨을 만든다.
    transform = TransformRegistry.get(kind)
    if isinstance(transform, (RangeTransformBase, YearTransform)):
        return {v: transform.format_label(v) for v in values if v is not None}
    if isinstance(transform, NoneTransform):
        return {v: v.isoformat() if isinstance(v, datetime) else _dim_key(v) for v in values if v is not None}
    fixed = transform.get_fixed_values()
    if fixed is None:
        fixed = transform.resolve_dynamic(cte, source, session, max_values)
    return dict(fixed or [])
