import json
import logging
from dataclasses import dataclass
from functools import lru_cache
from typing import Annotated, Any, ClassVar, Dict, List, Literal, Optional, Union

from kokotable_server.errors import HTTPException
from pydantic import (
    BaseModel,
    BeforeValidator,
    ConfigDict,
    Field,
    TypeAdapter,
    ValidationError,
    WrapValidator,
    create_model,
    field_validator,
    model_serializer,
)

# Material React Table 필터 연산자들
TextOperator = Literal[
    "equals",
    "notEquals",
    "lessThan",
    "lessThanOrEqualTo",
    "greaterThan",
    "greaterThanOrEqualTo",
    "contains",
    "notContains",
    "startsWith",
    "endsWith",
    "fuzzy",
    "empty",
    "notEmpty",
]

NumberOperator = Literal[
    "equals",
    "notEquals",
    "lessThan",
    "lessThanOrEqualTo",
    "greaterThan",
    "greaterThanOrEqualTo",
    "between",
    "betweenInclusive",
    "outsideRange",
    "isEmpty",
]
BooleanOperator = Literal["equals"]
DateOperator = Literal[
    "equals",
    "notEquals",
    "lessThan",
    "lessThanOrEqualTo",
    "greaterThan",
    "greaterThanOrEqualTo",
    "between",
    "betweenInclusive",
    "dateBetween",
    "inPeriod",
]

ListOperator = Literal[
    "in",
    "notIn",
    "between",
    "inArray",
    "inArrayFilter",
    "notInArray",
]

# 1:M 관계 필터링을 위한 연산자들
RelationOperator = Literal["hasAny", "hasAll", "hasChild", "hasNotChild"]

# Linear Filter 연산자 (가상 컬럼 _linear용)
LinearOperator = Literal["linearExact", "linearContains", "linearExists"]

PassOperator = Literal["auto", "custom"]

FilterFns = Union[
    TextOperator,
    NumberOperator,
    DateOperator,
    ListOperator,
    RelationOperator,
    LinearOperator,
    BooleanOperator,
    PassOperator,
]

# 컬럼별 필터 함수 매핑 타입# Literal 타입들의 값들을 리스트로 정의 (런타임 체크용)
TEXT_OPERATORS = [
    "equals",
    "notEquals",
    "lessThan",
    "lessThanOrEqualTo",
    "greaterThan",
    "greaterThanOrEqualTo",
    "contains",
    "notContains",
    "startsWith",
    "endsWith",
    "fuzzy",
    "empty",
    "notEmpty",
]

NUMBER_OPERATORS = [
    "equals",
    "notEquals",
    "lessThan",
    "lessThanOrEqualTo",
    "greaterThan",
    "greaterThanOrEqualTo",
    "between",
    "betweenInclusive",
    "outsideRange",
    "isEmpty",
]

DATE_OPERATORS = [
    "equals",
    "notEquals",
    "lessThan",
    "lessThanOrEqualTo",
    "greaterThan",
    "greaterThanOrEqualTo",
    "between",
    "betweenInclusive",
    "dateBetween",
    "inPeriod",
]

LIST_OPERATORS = [
    "in",
    "notIn",
    "between",
    "inArray",
    "inArrayFilter",
    "notInArray",
]

RELATION_OPERATORS = ["hasAny", "hasAll", "hasChild", "hasNotChild"]

LINEAR_OPERATORS = ["linearExact", "linearContains", "linearExists"]

BOOLEAN_OPERATORS = [
    "equals",
]

ColumnFilterFns = Dict[str, FilterFns]
FILTER_OPERATOR = TypeAdapter(FilterFns)


@dataclass
class ColumnFilter:
    id: str
    value: Any


#: "전체" 페이지 크기 — 프론트(`kokotable` `PAGE_SIZE_ALL`)와 같은 값. 이 값 이상이면
#: LIMIT 을 걸지 않는다(프론트 `fetchAllRows` 가 명시해 보낸다). `pagination` 미지정은
#: 기본값(pageSize 10)이고, `pageSize: 0` 은 LIMIT 0 — 0건이다.
PAGE_SIZE_ALL = 999999


# JSON Schema의 integer는 1.0도 받지만 문자열 "1"이나 true를 정수로 바꾸지 않는다.
NonNegativeInteger = Annotated[
    int,
    Field(ge=0, strict=True),
    BeforeValidator(lambda v: int(v) if isinstance(v, float) and v.is_integer() else v),
]


@dataclass
class Pagination:
    # 음수는 스키마에서 거른다 — OFFSET 음수는 PostgreSQL 에서 500, SQLite 에서는 LIMIT -1 이
    # "제한 없음" 이라 전량이 나갔다. 상한은 런타임 설정(`TableLimits.max_page_size`)이 맡는다.
    pageIndex: NonNegativeInteger = 0
    pageSize: NonNegativeInteger = 10


@dataclass
class Sorting:
    id: str
    desc: Annotated[bool, Field(strict=True)] = False
    key: Optional[str] = None  # 가상 컬럼의 실제 정렬 대상 컬럼명


class VirtualColumnDef(BaseModel):
    """가상 컬럼 정의: 수식 + 타입 정보"""

    model_config = ConfigDict(extra="forbid")

    expr: str
    type: Literal["number", "string", "boolean"] = "number"


class GroupPathItem(BaseModel):
    """그룹 경로의 단일 항목: 특정 그룹 값을 식별"""

    model_config = ConfigDict(extra="forbid")

    key: str  # 그룹 컬럼명 (프론트엔드 키, dot-notation 가능)
    value: Any  # 그룹 값


class GroupExpansion(BaseModel):
    """
    그룹 확장 요청: 특정 경로의 하위 그룹 또는 말단 행을 요청

    - path가 grouping 깊이보다 얕으면 → 하위 그룹 노드(GroupNode[]) 반환
    - path가 grouping 깊이와 같으면 → 말단 데이터(rows[]) 반환
    - offset/limit으로 페이지네이션
    """

    model_config = ConfigDict(extra="forbid")

    path: List[GroupPathItem] = Field(default=[])
    # 음수 거부는 스키마, 상한은 런타임(`TableLimits.max_group_expansion_limit`)
    offset: NonNegativeInteger = 0
    limit: NonNegativeInteger = 250


class FilterStage(BaseModel):
    model_config = ConfigDict(extra="forbid")
    columnFilters: List[ColumnFilter] = Field(min_length=1)
    columnFilterFns: ColumnFilterFns = Field(default_factory=dict)

    @field_validator("columnFilters")
    @classmethod
    def unique_ids(cls, filters: List[ColumnFilter]) -> List[ColumnFilter]:
        ids = {item.id for item in filters}
        if len(ids) != len(filters) or any(not key.strip() for key in ids):
            raise ValueError("단계 안에서 열 ID는 비어 있거나 중복될 수 없습니다")
        return filters


class SourceRequest(BaseModel):
    """**어떤 행을 볼 것인가** — 결과를 어떤 모양으로 낼지와 무관한 부분.

    표로 그리든 피벗으로 접든 이 부분은 같다. 그래서 여기서 끊는다: 피벗 요청이
    `grouping`/`pagination` 을 들고 다니면 타입이 거짓말을 한다(피벗은 안 쓴다).

    `virtualColumns` 가 여기 있는 이유는 vc 가 **소스의 컬럼**이기 때문이다 — 표에서는
    칸으로, 피벗에서는 축·값으로 쓰인다. `[{item.code}]{item.name}` 같은 라벨이
    그 예다. 여기 없는 칸을 보내면 오류다 — 말없이 버리면 걸렀다고 믿고 다른 행을 본다.
    """

    model_config = ConfigDict(extra="forbid")

    columnFilterFns: ColumnFilterFns = Field(default={})  # 컬럼명을 키로 사용
    columnFilters: List[ColumnFilter] = Field(default=[])
    filterStages: List[FilterStage] = Field(default_factory=list, min_length=1, max_length=8)
    globalFilter: str = Field(default="")
    globalfilterFns: FilterFns = Field(default="contains")
    # 전역 검색 대상 열 — 프론트가 검색어가 있을 때만 싣는다. 서버는 자기가 허용한 열과 겹치는 것만 본다
    globalFilterFields: Optional[List[str]] = Field(default=None)
    virtualColumns: Dict[str, VirtualColumnDef] = Field(default={})  # Tier 2: {"alias": VirtualColumnDef}

    @model_serializer(mode="wrap")
    def serialize_request(self, handler):
        # 단계가 없는 기존 요청은 빈 배열을 싣지 않아야 다시 검증할 수 있다.
        data = handler(self)
        if not self.filterStages:
            data.pop("filterStages", None)
        if self.globalFilterFields is None:
            data.pop("globalFilterFields", None)
        return data


# 그룹 묶는 단위 — 날짜는 날짜 · 연월 · 연분기 · 연도, 시각은 시 · 분 · 초, 숫자는 단위 구간 · 직접 정한 구간
# (query/grouping/transforms.py)
GroupingTransform = Union[
    Literal[
        "date", "year_month", "year_quarter", "year", "hour", "minute", "second",
        "range_10k", "range_100k", "range_1m", "range_10m", "range_100m",
    ],
    Annotated[str, Field(pattern=r"^range:[1-9][0-9]{0,12}$")],
]


class TableRequest(SourceRequest):
    """소스 + **표로 어떻게 그릴 것인가**.

    피벗은 이 부분을 쓰지 않는다: 페이지네이션은 명시적으로 끄고(전체 모집단을
    집계한다), 정렬은 차원 순서가 대신하며, 그룹은 PivotSpec 이 대신한다.

    QueryBuilder 는 항상 이 전체 모양으로 돈다 — 좁은 것은 계약(wire)이지 내부가
    아니다. SourceRequest 가 들어오면 기본값으로 넓혀서 받는다.
    """

    pagination: Pagination = Field(default=Pagination(pageIndex=0, pageSize=10))
    sorting: List[Sorting] = Field(default=[])
    grouping: List[str] = Field(default=[])
    groupExpansion: Optional[GroupExpansion] = Field(default=None)  # 그룹 확장 요청 (서버사이드 그룹 페이지네이션)
    aggregation: Optional[Dict[str, List[str]]] = Field(
        default=None
    )  # 집계 지정: {"quantity": ["sum"], "status": ["count_distinct", "sum"]}
    # 묶는 단위: {"ordered_at": "year_month", "amount": "range_100k"} — 키는 grouping 에 있는 열
    groupingTransforms: Optional[Dict[str, GroupingTransform]] = Field(default=None)

    #: 이 요청이 이름 댈 수 있는 열을 적은 모델(`narrow`). None 이면 표의 것을 쓴다
    fields: ClassVar[Optional[type]] = None


def _validate_body(value: Any, handler: Any) -> TableRequest:
    try:
        return handler(value)
    except ValidationError as exc:
        unknown = ("extra_forbidden", "unexpected_keyword_argument")
        errors = exc.errors()
        error = next((error for error in errors if error["type"] in unknown), errors[0])
        loc = error["loc"]
        contract = "request: 계약(table-request.schema.json)에 맞지 않는다 — "
        if error["type"] in unknown:
            where = "/" + "/".join(map(str, loc[:-1]))
            detail = f"{contract}{where} must NOT have additional properties ('{loc[-1]}')"
            raise HTTPException(status_code=400, detail=detail) from exc
        path = loc[2:] if loc[:1] == ("filterStages",) else loc
        if path[:1] in (("columnFilterFns",), ("globalfilterFns",)):
            raise HTTPException(status_code=400, detail="지원하지 않는 필터 연산자입니다") from exc
        # 모르는 단위만 400 이다 — 목록이나 숫자처럼 모양이 틀린 것은 다른 칸과 같이 422 로 둔다
        if loc[:1] == ("groupingTransforms",) and len(loc) > 1 and isinstance(error["input"], str):
            raise HTTPException(status_code=400, detail="groupingTransforms: 지원하지 않는 묶는 단위입니다") from exc
        if loc[:1] != ("sorting",):
            raise
        expected = {1: "array", 2: "object"}.get(len(loc))
        if not expected:
            expected = {"id": "string", "desc": "boolean", "key": "string or null"}[loc[-1]]
        path = "/".join(map(str, loc))
        raise HTTPException(status_code=400, detail=f"{contract}/{path} must be {expected}") from exc


#: 라우트의 본문 타입. 모양이 틀린 요청에 라우터와 같은 상태(400 · 422)와 글로 답한다
QueryBody = Annotated[TableRequest, WrapValidator(_validate_body)]


@lru_cache(maxsize=None)
def narrow(fields: type[BaseModel]) -> Any:
    """`fields` 에 적은 열만 이름 댈 수 있는 요청 모델 — 라우트 하나에서만 표의 `request=` 를 줄이거나 늘릴 때.

    안에 든 모델은 연결된 표의 열이다(`customer: CustomerFields` → `customer.name`). 적지 않은 열을 보내면
    `TableQuery` 가 400 으로 답한다.
    """
    request = create_model(f"{fields.__name__}Request", __base__=TableRequest)
    request.fields = fields
    return Annotated[request, WrapValidator(_validate_body)]


# ============================================================
# Linear Filter Types (1:N 관계 + 수량 기반 필터링)
# ============================================================

# Linear Filter 수량 비교 연산자
LinearQuantityOp = Literal["eq", "gte", "lte", "gt", "lt"]

# Linear Filter 매칭 모드
LinearFilterMode = Literal["exact", "contains", "exists"]

LINEAR_QUANTITY_OPERATORS = ["eq", "gte", "lte", "gt", "lt"]
LINEAR_FILTER_MODES = ["exact", "contains", "exists"]


class LinearFilterTerm(BaseModel):
    """
    Linear Filter 단일 항목
    예: SKU A를 2개 이상 포함
    """

    target_idx: int = Field(description="대상 엔티티 idx (SKU, Item 등)")
    target_name: Optional[str] = Field(default=None, description="표시용 이름")
    target_code: Optional[str] = Field(default=None, description="표시용 코드")
    quantity: Optional[int] = Field(default=None, description="수량 조건 (None이면 수량 무관)")
    quantity_op: LinearQuantityOp = Field(default="gte", description="수량 비교 연산자")


class LinearFilterValue(BaseModel):
    """
    Linear Filter 전체 값
    예: SKU A×1 + SKU B×3을 모두 포함하는 옵션

    사용 예시:
    - exact: 정확히 이 조합만 가진 항목 (다른 항목 없음)
    - contains: 이 조합을 포함하는 항목 (다른 항목이 더 있어도 OK)
    - exists: 이 항목들이 존재하기만 하면 됨 (수량 무관)
    """

    relation: str = Field(description="관계 이름 (백엔드에서 매핑, e.g., 'option_skus')")
    mode: LinearFilterMode = Field(default="contains", description="매칭 모드")
    terms: List[LinearFilterTerm] = Field(description="선형결합 조건들")
    match_all: bool = Field(default=True, description="true: AND, false: OR")
    target_fk: Optional[str] = Field(default=None, description="대상 FK 컬럼명 (e.g., 'sku_idx', 'item_idx')")
    quantity_field: Optional[str] = Field(default=None, description="수량 필드명 (기본값: 'quantity')")


# ============================================================
# Text Logic Filter Types (텍스트 필터 논리 연산자 — flat 문자열)
# ============================================================

TextLogicOp = Literal["or", "and"]

# 전송 정본 글리프 — V·^·- 와 혼동하기 쉬우니 코드포인트로 대조할 것 (U+2228 / U+2227 / U+00AC).
TEXT_LOGIC_OR = "∨"  # ∨
TEXT_LOGIC_AND = "∧"  # ∧
TEXT_LOGIC_NOT = "¬"  # ¬
TEXT_LOGIC_GLYPHS = (TEXT_LOGIC_OR, TEXT_LOGIC_AND, TEXT_LOGIC_NOT)

# 항 상한 — filter_json 은 쿼리스트링이라 프론트를 안 거친 대량 항 주입이 가능하고,
# 항마다 ILIKE/regexp_replace 가 걸린다.
MAX_TEXT_LOGIC_TERMS = 20

# 항 트림 집합 — 기본 strip() 에 맡기지 않는다. JS trim() 은 U+FEFF 를 지우고 U+0085 를
# 남기는데 파이썬은 정반대라, BOM 이 붙은 항이 프론트에서는 사라지고 백엔드에만 남아
# ¬ 항이 조용히 항상-참이 된다. 프론트와 같은 정의를 쓴다.
TEXT_LOGIC_TRIM = "".join(
    map(
        chr,
        (
            0x09,
            0x0A,
            0x0B,
            0x0C,
            0x0D,
            0x20,
            0x1C,
            0x1D,
            0x1E,
            0x1F,
            0x85,
            0xA0,
            0x1680,
            0x2000,
            0x2001,
            0x2002,
            0x2003,
            0x2004,
            0x2005,
            0x2006,
            0x2007,
            0x2008,
            0x2009,
            0x200A,
            0x2028,
            0x2029,
            0x202F,
            0x205F,
            0x3000,
            0xFEFF,
        ),
    )
)


class TextLogicError(ValueError):
    """텍스트 논리식 문법 위반 — 메시지는 사유만 담는다. 프론트 `TextLogicError` 와 같은 문구다.

    `ValueError` 라 예전처럼 잡혀도 400 이지만, QueryBuilder 는 이것을 따로 잡아
    "해석할 수 없는 컬럼 경로" 가 아니라 "텍스트 논리식이 올바르지 않습니다" 로 알린다.
    """


@dataclass
class TextLogicTerm:
    """논리식의 단일 항. `not` 이 파이썬 예약어라 필드명은 `not_`."""

    text: str
    not_: bool = False


@dataclass
class TextLogicValue:
    """
    텍스트 필터 논리식: `"배추 ∨ ¬김치"` 를 항 목록으로 해석한 것.

    값은 항상 평문 str 이고, 글리프가 있을 때만 이 형태로 해석된다.
    """

    op: TextLogicOp
    terms: List[TextLogicTerm]

    @classmethod
    def parse(cls, value: str) -> Optional["TextLogicValue"]:
        """글리프가 없으면 None(평문 신호). 있으면 파싱하고 문법 위반은 TextLogicError(ValueError)."""
        if not any(glyph in value for glyph in TEXT_LOGIC_GLYPHS):
            return None

        has_or = TEXT_LOGIC_OR in value
        has_and = TEXT_LOGIC_AND in value
        if has_or and has_and:
            raise TextLogicError(
                f"논리식에 '{TEXT_LOGIC_OR}' 와 '{TEXT_LOGIC_AND}' 를 섞을 수 없다 — 한 필터에서 하나만 쓴다"
            )

        op: TextLogicOp = "and" if has_and else "or"
        chain = TEXT_LOGIC_AND if has_and else TEXT_LOGIC_OR
        raw_terms = value.split(chain)
        if len(raw_terms) > MAX_TEXT_LOGIC_TERMS:
            raise TextLogicError(
                f"논리식의 항은 최대 {MAX_TEXT_LOGIC_TERMS} 개까지 허용한다 (받은 항 수: {len(raw_terms)})"
            )

        parsed: List[TextLogicTerm] = []
        for raw in raw_terms:
            term = raw.strip(TEXT_LOGIC_TRIM)
            if not term:
                raise TextLogicError(f"논리식에 빈 항이 있다 — '{chain}' 를 선두·말단·연속으로 쓸 수 없다")

            negated = term.startswith(TEXT_LOGIC_NOT)
            if negated:
                term = term[len(TEXT_LOGIC_NOT) :].strip(TEXT_LOGIC_TRIM)
                if not term:
                    raise TextLogicError(f"'{TEXT_LOGIC_NOT}' 뒤에 검색어가 없다")
            if any(glyph in term for glyph in TEXT_LOGIC_GLYPHS):
                raise TextLogicError(
                    f"항 중간에는 논리 글리프를 쓸 수 없다 — '{TEXT_LOGIC_NOT}' 는 항 선두에만 온다 (항: {term!r})"
                )
            parsed.append(TextLogicTerm(text=term, not_=negated))

        return cls(op=op, terms=parsed)


# ====================================================================
# GroupMixin 실행 결과 컨테이너
# ====================================================================


@dataclass
class GroupState:
    """GroupMixin이 설정 -> 정렬 · 쪽 · 그룹 문장이 참조하는 그룹 상태"""

    expansion: GroupExpansion  # 펼친 경로와 이 단계의 쪽
    labels: List[str]  # 그룹 컬럼 레이블
    original_name_map: dict  # {label -> 원본명}
    sort_desc: dict  # {label -> bool} 그룹 컬럼 정렬 방향
    extra_columns: list  # 서브쿼리 추가 컬럼

    @property
    def mode(self) -> str:
        """`groups` 는 다음 단계의 그룹 노드, `rows` 는 끝까지 펼친 그룹 안의 행."""
        return "groups" if len(self.expansion.path) < len(self.labels) else "rows"


@dataclass
class QueryResult:
    """QueryBuilder.execute() 의 결과 — **일반 조회와 그룹 조회가 같은 모양이다.**

    호출자는 이걸 TableResponse 로 감싸기만 하면 된다. 모드를 되묻지 않는다:
    일반 조회와 그룹 말단(rows) 조회는 `rows` 가 차고 `groups` 가 None,
    그룹 헤더(groups) 조회는 그 반대다. 그래서 `data = rows or []`,
    `groups = groups` 두 줄로 끝난다.

    구 이름은 GroupExecutionResult 였고, 그룹 모드일 때만 만들어져 호출자마다
    `if group_result is not None: ... else: 직접 실행` 분기를 복붙하게 만들었다
    (3곳). execute() 가 일반 모드까지 이 모양으로 돌려주면서 그 분기가 사라졌다.
    """

    total_count: int = 0
    rows: Optional[List] = None  # 말단/일반: DTO 변환 전 raw 행
    groups: Optional[Any] = None  # GroupsResult (그룹 헤더 모드에서만)
    values: Optional[List[Dict[str, Any]]] = None  # 행 문장이 함께 읽은 식 열의 값 — rows 와 같은 차례


logger = logging.getLogger(__name__)


class RequestInterpreter:
    """MRT 요청 데이터 인터프리터

    쿼리 문자열(`filter_json`)로 들어오는 요청은 FastAPI 의 바디 검증을 거치지 않는다.
    그래서 형식 오류는 **여기서** 요청 오류로 바꾼다 — JSON 이 아니면 400, 스키마에 맞지
    않으면 422(POST 바디와 같은 모양). 예전에는 전부 500 이었다.
    """

    def interpret(self, request_json: str) -> TableRequest:
        request_json = request_json or "{}"
        try:
            data = json.loads(request_json)
        except (ValueError, TypeError, RecursionError) as e:
            raise HTTPException(status_code=400, detail="filter_json 이 올바른 JSON 이 아니다") from e
        return self._normalize_mrt_data(data)

    def interpretDict(self, data: dict) -> TableRequest:
        return self._normalize_mrt_data(data)

    def _normalize_mrt_data(self, data: dict) -> TableRequest:
        """MRT 데이터를 TableRequest 형태로 정규화"""
        if not isinstance(data, dict):
            raise HTTPException(status_code=400, detail="요청은 JSON 객체여야 한다")
        normalized = data.copy()

        # globalFilter 처리 (누락시 빈 문자열)
        if "globalFilter" not in normalized:
            normalized["globalFilter"] = ""

        # globalfilterFns vs globalFilterFn 필드명 통일
        if "globalFilterFn" in normalized:
            normalized["globalfilterFns"] = "fuzzy"
        elif "globalfilterFns" not in normalized:
            normalized["globalfilterFns"] = "contains"

        # null 값 필터 처리 — 모양이 틀린 항목은 건드리지 않고 아래 스키마 검증(422)에 맡긴다
        column_filter_fns = normalized.get("columnFilterFns", {})
        if not isinstance(column_filter_fns, dict):
            column_filter_fns = {}
        if isinstance(normalized.get("columnFilters"), list):
            valid_filters = []
            for filter_item in normalized["columnFilters"]:
                if not isinstance(filter_item, dict) or not isinstance(filter_item.get("id"), str):
                    valid_filters.append(filter_item)
                    continue
                filter_fn = column_filter_fns.get(filter_item.get("id"), "fuzzy")
                if self._is_valid_filter_value(filter_item.get("value"), filter_fn):
                    valid_filters.append(filter_item)
                else:
                    logger.debug(f"필터 제외됨: {filter_item['id']} - 값이 null이거나 비어있음")
            normalized["columnFilters"] = valid_filters

        # 기본값 설정
        # equals2를 equals로 변경
        if isinstance(normalized.get("columnFilterFns"), dict):
            normalized["columnFilterFns"] = {
                key: ("equals" if value == "equals2" else value) for key, value in normalized["columnFilterFns"].items()
            }
        if logger.isEnabledFor(logging.DEBUG):
            from pprint import pformat

            logger.debug(pformat(normalized))
        normalized.setdefault("columnFilterFns", {})
        normalized.setdefault("sorting", [])
        normalized.setdefault("pagination", {})
        normalized.setdefault("grouping", [])

        try:
            return TableRequest(**normalized)
        except ValidationError as e:
            # POST 바디의 FastAPI 검증 오류와 같은 모양(422 + 오류 목록)
            raise HTTPException(status_code=422, detail=e.errors(include_url=False, include_context=False)) from e

    def _is_valid_filter_value(self, value, filter_fn: str = "fuzzy") -> bool:
        """필터 값이 유효한지 확인

        Args:
            value: 필터 값
            filter_fn: 필터 연산자 (equals일 때는 빈 문자열도 유효)
        """
        if value is None:
            return False

        # equals 연산자는 빈 문자열/공백도 유효한 검색 값으로 허용
        # (빈 값을 가진 레코드를 검색하고 싶은 경우)
        allow_empty = filter_fn in ("equals", "notEquals", "empty", "notEmpty")
        logger.debug(f"value: {value}, filter_fn: {filter_fn}, allow_empty: {allow_empty}")
        if isinstance(value, list):
            # 배열의 모든 값이 null이거나 빈 문자열이면 무효
            if allow_empty:
                valid_items = [item for item in value if item is not None]
            else:
                valid_items = [item for item in value if item is not None and str(item).strip() != ""]
            return len(valid_items) > 0

        if isinstance(value, str):
            if allow_empty:
                return True  # 빈 문자열도 허용
            return value.strip() != ""

        return True
