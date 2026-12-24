"""
ExpressionParser - 안전한 수식/템플릿 파서

프론트엔드에서 전달된 수식 문자열을 SQL expression 또는 Python 값으로 변환합니다.

1. 산술 수식 (type="number"):
   - Shunting-yard 알고리즘 기반 연산자 우선순위 처리
   - 피연산자: 모델의 물리 컬럼명만 (hybrid/relation 불가)
   - 연산자: +, -, *, / (사칙연산만)
   - 괄호: () 지원
   - 리터럴 숫자: 정수/실수 (1.5, 100)

2. SQL 함수 (화이트리스트):
   - DATE_TRUNC('precision', column) -> func.date_trunc(precision, column)
   - EXTRACT('field', column) -> sqlalchemy.extract(field, column)

3. 문자열 템플릿 (type="string"):
   - {field_name} 구문으로 컬럼 값 참조
   - 예: "{product_name} / {option_name}" -> "사과 / 1kg"
   - SQL: CONCAT(COALESCE(col::text, ''), literal, ...)
   - Python: str.format() 기반 치환
"""

import ast
import inspect as py_inspect
import logging
import math
import re
import textwrap
from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal
from typing import TYPE_CHECKING, Any, Callable, Dict, List

from pydantic_core import to_jsonable_python
from sqlalchemy import BigInteger, ColumnElement, DateTime, Float, Integer, cast, func, literal
from sqlalchemy.exc import NoInspectionAvailable
from sqlalchemy.ext.compiler import compiles
from sqlalchemy.inspection import inspect
from sqlalchemy.sql.visitors import InternalTraversal

from ..pivot.date import _CalendarPart

if TYPE_CHECKING:
    from sqlmodel import SQLModel

logger = logging.getLogger(__name__)


@dataclass
class Token:
    """수식 토큰"""

    type: str  # 'identifier', 'number', 'operator', 'lparen', 'rparen',
    # 'function', 'string_literal', 'comma'
    value: str


# 연산자 우선순위 및 결합 방향
OPERATOR_PRECEDENCE = {
    "+": 1,
    "-": 1,
    "*": 2,
    "/": 2,
}

# 허용된 SQL 함수 화이트리스트
ALLOWED_FUNCTIONS = {
    "DATE_TRUNC": {"args": 2},  # (precision_str, column)
    "EXTRACT": {"args": 2},  # (field_str, column)
}

VALID_DATE_PRECISIONS = {
    "year",
    "quarter",
    "month",
    "week",
    "day",
    "hour",
    "minute",
    "second",
}
VALID_EXTRACT_FIELDS = {
    "year",
    "quarter",
    "month",
    "week",
    "day",
    "hour",
    "minute",
    "second",
    "dow",
    "doy",
    "epoch",
}

# 허용된 토큰 패턴 (순서 중요: 문자열 리터럴 > 숫자 > 식별자 > 연산자 > 쉼표 > 괄호 > 공백)
TOKEN_PATTERN = re.compile(
    r"('(?:[^']*)')"  # 문자열 리터럴 ('month' 등)
    r"|(\d+\.?\d*)"  # 숫자 (정수/실수)
    r"|([a-zA-Z_]\w*(?:\.\w+)*)"  # 식별자(관계 경로 `item.code` 포함) 또는 함수명
    r"|([+\-*/])"  # 연산자
    r"|(,)"  # 쉼표
    r"|(\()"  # 여는 괄호
    r"|(\))"  # 닫는 괄호
    r"|(\s+)"  # 공백 (무시)
)


# 문자열 템플릿 필드 참조 패턴: {field_name} / {relation.field}
# 점을 받지 않으면 `{item.code}` 가 매치되지 않아 **리터럴로 그대로 출력된다** —
# 에러 없이 모든 행이 같은 문자열이 되는 조용한 실패였다 (2026-07-29 수정).
TEMPLATE_FIELD_PATTERN = re.compile(r"\{([\w.]+)\}")


class ExpressionParser:
    """안전한 산술 수식 + 문자열 템플릿 파서.

    식별자는 물리 컬럼명이거나 **관계 경로**(`item.code`)다. 경로는 이 파서 혼자
    풀 수 없다 — 조인을 걸어야 하고 그건 QueryBuilder 소유다. 그래서 호출자가
    `resolve` 콜백(경로 -> 컬럼, 조인은 그쪽이 건다)을 주입한다. 주입이 없으면
    물리 컬럼만 해석된다(구 동작).
    """

    ALLOWED_OPS = {"+", "-", "*", "/"}

    @staticmethod
    def _column_for(model_cls, name, resolve=None):
        """식별자 -> SQLAlchemy 컬럼. 못 풀면 None (호출자가 에러 문구를 만든다).

        **밑줄로 시작하는 세그먼트는 무조건 거부한다.** 식별자에 점을 허용하면서
        `__class__`·`x.__globals__.y` 같은 내부 속성 경로가 열렸다 — 특히 non-dotted
        판정을 `hasattr` 로 하면 `hasattr(Model, "__class__")` 가 **항상 참**이라
        검증을 그대로 통과했다(회귀 실측). 점 없는 이름은 실제 컬럼 집합으로만
        판정하고, 경로는 해석기에 맡긴다.
        """
        if any(part.startswith("_") or not part for part in name.split(".")):
            return None
        if "." in name:
            return resolve(name) if resolve is not None else None
        if name in ExpressionParser._get_column_names(model_cls):
            return getattr(model_cls, name, None)
        return None

    @staticmethod
    def _deep_getattr(obj, path):
        """`item.code` 를 인스턴스에서 따라간다 (파이썬 폴백 경로). 끊기면 None.

        밑줄로 시작하는 마디는 따라가지 않는다 — 검증을 통과한 식별자만 오지만, 인스턴스
        내부(`__class__`·`_sa_instance_state`)로 들어가는 길은 여기서도 닫는다.
        """
        cur = obj
        for part in path.split("."):
            if not part or part.startswith("_"):
                return None
            cur = getattr(cur, part, None)
            if cur is None:
                return None
        return cur

    @staticmethod
    def referenced_identifiers(expr_str: str, vc_type: str = "number") -> List[str]:
        """수식이 참조하는 식별자(컬럼·관계 경로) — 검증·번역과 **같은 토크나이저**로 뽑는다.

        경로 허용 검사(`QueryBuilder.authorize_path`)가 이 목록을 본다. 따로 정규식을 두면
        검사와 해석이 다른 것을 보게 되어 우회 통로가 된다.
        """
        if vc_type == "string":
            return list(dict.fromkeys(TEMPLATE_FIELD_PATTERN.findall(expr_str)))
        tokens = ExpressionParser._tokenize(ExpressionParser._normalize_expr(expr_str))
        return list(dict.fromkeys(token.value for token in tokens if token.type == "identifier"))

    @staticmethod
    def _normalize_expr(expr_str: str) -> str:
        """산술 수식에서 {field} -> field 변환 (프론트에서 통일된 {field} 구문 사용)"""
        return TEMPLATE_FIELD_PATTERN.sub(r"\1", expr_str)

    @staticmethod
    def _relationship_names(model_cls: "type[SQLModel]") -> set[str]:
        """모델의 관계 이름 — 수식 · 템플릿의 값이 될 수 없다(응답 모델 필드에 있어도)."""
        try:
            return set(inspect(model_cls).relationships.keys())
        except (NoInspectionAvailable, AttributeError):
            return set()

    @staticmethod
    def _get_column_names(model_cls: "type[SQLModel]") -> set[str]:
        """모델의 컬럼명 집합 반환 (non-table 클래스도 안전하게 처리)"""
        try:
            return set(inspect(model_cls).columns.keys())
        except NoInspectionAvailable:
            # non-table SQLModel (Template 등) -> model_fields 폴백
            return set(getattr(model_cls, "model_fields", {}).keys())

    @staticmethod
    def to_sql(model_cls: "type[SQLModel]", expr_str: str, resolve=None) -> ColumnElement:
        """수식 문자열 -> SQLAlchemy expression. `resolve` 는 관계 경로 해석기."""
        expr_str = ExpressionParser._normalize_expr(expr_str)
        tokens = ExpressionParser._tokenize(expr_str)
        ExpressionParser._validate(model_cls, tokens, resolve=resolve)
        return ExpressionParser._build_sql(model_cls, tokens, resolve=resolve)

    @staticmethod
    def evaluate(instance: Any, expr_str: str) -> Any:
        """수식 문자열 -> Python 값 (인스턴스 속성 기반)

        물리 컬럼 + model_fields + property 등 인스턴스에서 접근 가능한 모든 숫자 속성을 namespace에 포함.
        model_validate 후 호출하면 hybrid_property, computed_field, model_validator 값도 참조 가능.
        """
        expr_str = ExpressionParser._normalize_expr(expr_str)
        tokens = ExpressionParser._tokenize(expr_str)
        # 물리 컬럼 + response schema의 model_fields 합집합
        names = ExpressionParser._get_column_names(instance.__class__)
        names |= set(getattr(instance, "model_fields", {}).keys())
        # computed_field (hybrid_property 등)도 포함
        computed = getattr(instance, "model_computed_fields", {})
        names |= set(computed.keys())
        namespace = {}
        for name in names:
            try:
                val = getattr(instance, name, None)
            except Exception:
                val = None  # computed_field에서 TypeError 등 발생 시 안전 처리
            # NaN/NULL -> 0 처리 (숫자인 경우만)
            if val is None or (isinstance(val, float) and math.isnan(val)):
                namespace[name] = 0
            else:
                namespace[name] = val
        # 관계 경로 식별자는 위 name 집합에 없다 — 인스턴스를 따라가 채운다.
        for token in tokens:
            if token.type == "identifier" and token.value not in namespace:
                val = ExpressionParser._deep_getattr(instance, token.value)
                namespace[token.value] = 0 if val is None or (isinstance(val, float) and math.isnan(val)) else val
        return ExpressionParser._safe_eval(tokens, namespace)

    @staticmethod
    def validate(model_cls: "type[SQLModel]", expr_str: str, extra_names: set[str] | None = None, resolve=None) -> None:
        """수식 문자열 검증만 수행 (등록 시 사용)"""
        expr_str = ExpressionParser._normalize_expr(expr_str)
        tokens = ExpressionParser._tokenize(expr_str)
        ExpressionParser._validate(model_cls, tokens, extra_names=extra_names, resolve=resolve)

    @staticmethod
    def _tokenize(expr_str: str) -> List[Token]:
        """수식을 토큰으로 분리 (함수 호출, 문자열 리터럴 지원)"""
        tokens = []
        pos = 0
        while pos < len(expr_str):
            match = TOKEN_PATTERN.match(expr_str, pos)
            if not match:
                raise ValueError(f"수식에서 인식할 수 없는 문자: '{expr_str[pos]}' (위치 {pos})")

            if match.group(1):  # 문자열 리터럴 ('month' 등)
                # 따옴표 제거한 값 저장
                raw = match.group(1)
                tokens.append(Token("string_literal", raw[1:-1]))
            elif match.group(2):  # 숫자
                tokens.append(Token("number", match.group(2)))
            elif match.group(3):  # 식별자 또는 함수명
                name = match.group(3)
                # ALLOWED_FUNCTIONS에 있고 바로 뒤에 '('가 오면 함수 토큰
                upper_name = name.upper()
                if upper_name in ALLOWED_FUNCTIONS:
                    # 다음 비공백 문자가 '('인지 확인
                    lookahead = expr_str[match.end() :]
                    stripped = lookahead.lstrip()
                    if stripped and stripped[0] == "(":
                        tokens.append(Token("function", upper_name))
                    else:
                        # 함수명이지만 괄호 없음 -> 일반 식별자
                        tokens.append(Token("identifier", name))
                else:
                    tokens.append(Token("identifier", name))
            elif match.group(4):  # 연산자
                tokens.append(Token("operator", match.group(4)))
            elif match.group(5):  # 쉼표
                tokens.append(Token("comma", ","))
            elif match.group(6):  # 여는 괄호
                tokens.append(Token("lparen", "("))
            elif match.group(7):  # 닫는 괄호
                tokens.append(Token("rparen", ")"))
            # group(8)은 공백 -> 무시

            pos = match.end()

        if not tokens:
            raise ValueError("빈 수식입니다.")

        return tokens

    @staticmethod
    def _validate(
        model_cls: "type[SQLModel]", tokens: List[Token], extra_names: set[str] | None = None, resolve=None
    ) -> None:
        """토큰 검증: 모델 컬럼·관계 경로·extra_names 만 허용, 함수 인자 검증"""
        columns = ExpressionParser._get_column_names(model_cls)
        if extra_names:
            columns = columns | extra_names
        paren_depth = 0
        # 함수 컨텍스트 스택: 함수 호출 내부에서 string_literal 허용 여부 추적
        func_stack: List[str] = []
        # 식별자 -> 해석된 컬럼 (결과가 날짜인지 볼 때 다시 해석하지 않으려고 — 관계 경로는 해석이 조인을 건다)
        resolved: Dict[str, Any] = {}

        relationships = ExpressionParser._relationship_names(model_cls)
        for i, token in enumerate(tokens):
            if token.type == "identifier":
                if token.value in relationships:
                    raise ValueError(f"허용되지 않는 식별자: '{token.value}'")
                if token.value in columns:
                    resolved.setdefault(token.value, getattr(model_cls, token.value, None))
                else:
                    column = ExpressionParser._column_for(model_cls, token.value, resolve)
                    if column is None:
                        # 컬럼 목록을 문구에 싣지 않는다 — 응답에 없는 물리 컬럼 이름까지 새던 통로다
                        raise ValueError(f"허용되지 않는 식별자: '{token.value}'")
                    resolved[token.value] = column
            elif token.type == "function":
                if token.value not in ALLOWED_FUNCTIONS:
                    raise ValueError(f"허용되지 않는 함수: '{token.value}'")
            elif token.type == "string_literal":
                # string_literal은 함수 인자로만 허용
                if not func_stack:
                    raise ValueError(f"문자열 리터럴 '{token.value}'은(는) 함수 인자로만 사용할 수 있습니다.")
                # 함수별 유효값 검증
                current_func = func_stack[-1]
                val = token.value.lower()
                if current_func == "DATE_TRUNC":
                    if val not in VALID_DATE_PRECISIONS:
                        raise ValueError(
                            f"DATE_TRUNC의 유효하지 않은 precision: '{token.value}'. "
                            f"허용값: {sorted(VALID_DATE_PRECISIONS)}"
                        )
                elif current_func == "EXTRACT":
                    if val not in VALID_EXTRACT_FIELDS:
                        raise ValueError(
                            f"EXTRACT의 유효하지 않은 field: '{token.value}'. 허용값: {sorted(VALID_EXTRACT_FIELDS)}"
                        )
            elif token.type == "operator":
                if token.value not in ExpressionParser.ALLOWED_OPS:
                    raise ValueError(f"허용되지 않는 연산자: '{token.value}'")
            elif token.type == "lparen":
                paren_depth += 1
                # 바로 앞 토큰이 function이면 함수 컨텍스트 push
                if i > 0 and tokens[i - 1].type == "function":
                    func_stack.append(tokens[i - 1].value)
            elif token.type == "rparen":
                paren_depth -= 1
                if paren_depth < 0:
                    raise ValueError("괄호 짝이 맞지 않습니다: 닫는 괄호 초과")
                # 함수 컨텍스트 pop (함수의 닫는 괄호)
                if func_stack:
                    func_stack.pop()

        if paren_depth != 0:
            raise ValueError("괄호 짝이 맞지 않습니다: 여는 괄호 초과")

        ExpressionParser._check_postfix(ExpressionParser._to_postfix(tokens), resolved)

    @staticmethod
    def _check_postfix(postfix: List[Token], resolved: Dict[str, Any]) -> None:
        """후위식이 값 하나로 닫히는지, 칸마다 타입이 맞는지 — 평가 없이 스택만 센다.

        개수 규칙은 클라이언트 `checkPostfix`(core `virtualColumnExpression.ts`)와 같다.
        이 검사가 없으면 `{amount} *` 같은 식이 등록을 통과하고, SQL 번역은 조용히
        파이썬 폴백으로 넘어가 행마다 계산이 실패해 400 이 아니라 빈 칸의 200 이 됐다.

        타입 규칙은 다른 백엔드(Java `Expression`)와 같다: 사칙연산의 양쪽은 숫자, EXTRACT ·
        DATE_TRUNC 의 대상은 날짜 · 시각(날짜 칸에서 시 · 분 · 초는 없다). 어기면 "수식이 올바르지 않습니다."
        응답 모델에만 있는 필드(타입 모름)는 파이썬 폴백이 계산하므로 막지 않는다.

        결과가 날짜인 식은 받지 않는다: 가상 컬럼 종류는 숫자·글자·참/거짓뿐이라
        날짜 값을 담을 칸이 없다.
        """
        invalid = "수식이 올바르지 않습니다."
        # 칸마다 (종류, 글자) — 종류는 number · date · datetime · other · unknown · literal, 글자는 literal 의 값
        stack: List[tuple] = []
        for token in postfix:
            if token.type == "operator":
                if len(stack) < 2:
                    raise ValueError(f"연산자 '{token.value}'에 대한 피연산자가 부족합니다.")
                if any(kind not in ("number", "unknown") for kind, _ in stack[-2:]):
                    raise ValueError(invalid)
                del stack[-2:]
                stack.append(("number", None))
            elif token.type == "function":
                if len(stack) < 2:
                    raise ValueError(f"{token.value} 는 인자 2개가 필요합니다.")
                (part_kind, part), (target, _) = stack[-2:]
                del stack[-2:]
                if part_kind != "literal" or target not in ("date", "datetime", "unknown"):
                    raise ValueError(invalid)
                # 빈 괄호 `()` 가 끼면 앞의 검사는 바깥 함수의 이름으로 본다 — 짝이 정해진 여기서 다시 본다
                if part.lower() not in (VALID_DATE_PRECISIONS if token.value == "DATE_TRUNC" else VALID_EXTRACT_FIELDS):
                    raise ValueError(invalid)
                # 날짜 칸에는 시 · 분 · 초가 없다
                if target == "date" and part.lower() in ("hour", "minute", "second"):
                    raise ValueError(invalid)
                stack.append((target if token.value == "DATE_TRUNC" else "number", None))
            elif token.type == "identifier":
                stack.append((_value_kind(resolved.get(token.value)), None))
            elif token.type == "string_literal":
                stack.append(("literal", token.value))
            else:
                if not math.isfinite(float(token.value)):
                    raise ValueError("수식의 숫자가 너무 크다")
                stack.append(("number", None))
        if len(stack) != 1:
            raise ValueError("수식이 올바르지 않습니다: 최종 결과가 하나가 아닙니다.")
        kind = stack[0][0]
        if kind in ("date", "datetime"):
            raise ValueError("날짜 결과는 아직 지원하지 않습니다 — 가상 컬럼 결과는 숫자·글자·참/거짓만 됩니다.")
        if kind not in ("number", "unknown"):
            raise ValueError(invalid)

    @staticmethod
    def _to_postfix(tokens: List[Token]) -> List[Token]:
        """Shunting-yard 알고리즘으로 중위 표기법 -> 후위 표기법 변환 (함수 호출 지원)"""
        output = []
        op_stack = []

        for token in tokens:
            if token.type in ("number", "identifier", "string_literal"):
                output.append(token)
            elif token.type == "function":
                # 함수 마커를 스택에 push (다음에 lparen이 올 것)
                op_stack.append(token)
            elif token.type == "comma":
                # 현재 lparen까지 output으로 flush (인자 구분)
                while op_stack and op_stack[-1].type != "lparen":
                    output.append(op_stack.pop())
                if not op_stack:
                    raise ValueError("쉼표 위치가 올바르지 않습니다.")
            elif token.type == "operator":
                while (
                    op_stack
                    and op_stack[-1].type == "operator"
                    and OPERATOR_PRECEDENCE.get(op_stack[-1].value, 0) >= OPERATOR_PRECEDENCE.get(token.value, 0)
                ):
                    output.append(op_stack.pop())
                op_stack.append(token)
            elif token.type == "lparen":
                op_stack.append(token)
            elif token.type == "rparen":
                while op_stack and op_stack[-1].type != "lparen":
                    output.append(op_stack.pop())
                if not op_stack:
                    raise ValueError("괄호 짝이 맞지 않습니다.")
                op_stack.pop()  # lparen 제거
                # lparen 제거 후 스택 top이 function이면 output에 push
                if op_stack and op_stack[-1].type == "function":
                    output.append(op_stack.pop())

        while op_stack:
            top = op_stack.pop()
            if top.type == "lparen":
                raise ValueError("괄호 짝이 맞지 않습니다.")
            output.append(top)

        return output

    @staticmethod
    def _build_sql(model_cls: "type[SQLModel]", tokens: List[Token], resolve=None) -> ColumnElement:
        """토큰 -> SQLAlchemy expression (후위 표기법 기반)

        컬럼 참조에 COALESCE(NULLIF(col, NaN), 0)을 적용하여
        NaN과 NULL을 모두 0으로 치환.
        Python evaluate()의 NaN/NULL->0 동작과 일치시킴.
        함수 호출은 화이트리스트 함수별 SQLAlchemy expression 생성.
        """
        from sqlalchemy import extract as sa_extract
        from sqlalchemy import func, literal
        from sqlalchemy.sql.functions import coalesce

        postfix = ExpressionParser._to_postfix(tokens)
        stack: list = []

        for token in postfix:
            if token.type == "identifier":
                col = ExpressionParser._column_for(model_cls, token.value, resolve)
                if col is None:
                    raise ValueError("해석할 수 없는 식별자: " + repr(token.value))
                if _value_kind(col) in ("date", "datetime"):
                    # 날짜 · 시각은 함수 인자로만 온다 — 0 으로 바꾸면 날짜가 없는 행이 1월 · 1일이 된다
                    stack.append(col)
                    continue
                # NULLIF(col, NaN) -> NaN을 NULL로 변환 후 COALESCE로 0 치환
                value = coalesce(func.nullif(col, nan_float()), 0)
                # 정수 열은 BIGINT 로 — int4 곱이 32비트를 넘으면 PostgreSQL 이 500 이다
                stack.append(cast(value, BigInteger) if isinstance(getattr(col, "type", None), Integer) else value)
            elif token.type == "number":
                stack.append(literal(_number(token.value)))
            elif token.type == "string_literal":
                # 문자열 값을 Python str로 스택에 push (함수 인자용)
                stack.append(token.value)
            elif token.type == "function":
                func_name = token.value
                expected_args = ALLOWED_FUNCTIONS[func_name]["args"]
                if len(stack) < expected_args:
                    raise ValueError(
                        f"함수 '{func_name}'에 대한 인자가 부족합니다. 필요: {expected_args}, 현재: {len(stack)}"
                    )
                # 인자를 역순으로 pop (스택이므로 마지막 인자가 top)
                args = []
                for _ in range(expected_args):
                    args.insert(0, stack.pop())

                if func_name == "DATE_TRUNC":
                    # args[0] = precision (str), args[1] = column (SQLAlchemy element)
                    precision = args[0]
                    column_expr = args[1]
                    stack.append(DateTrunc(precision.lower(), column_expr))
                elif func_name == "EXTRACT":
                    # args[0] = field (str), args[1] = column (SQLAlchemy element)
                    field = args[0]
                    column_expr = args[1]
                    field = field.lower()
                    # 분기 · 주는 SQLite 에 없어 직접 구한다 — 주는 ISO 주(PostgreSQL EXTRACT 와 같다)
                    part = _CalendarPart if field in ("quarter", "week") else sa_extract
                    # PostgreSQL 의 EXTRACT 는 numeric 이라 그룹 값이 글자로 나간다 — 숫자 타입으로 못 박는다
                    stack.append(cast(part(field, column_expr), Float if field in ("epoch", "second") else Integer))

            elif token.type == "operator":
                if len(stack) < 2:
                    raise ValueError(f"연산자 '{token.value}'에 대한 피연산자가 부족합니다.")
                right = stack.pop()
                left = stack.pop()
                if token.value == "+":
                    stack.append(left + right)
                elif token.value == "-":
                    stack.append(left - right)
                elif token.value == "*":
                    stack.append(left * right)
                elif token.value == "/":
                    # 0 으로 나누면 NULL — PostgreSQL 은 그냥 나누면 오류를 내고, SQLite 는 NULL 을 준다.
                    # NULLIF 로 두 DB 와 파이썬 폴백(`_safe_eval`)이 같은 답을 내게 한다.
                    # 왼쪽을 실수로 바꿔 늘 실수 나눗셈 — 정수 열끼리면 두 DB 가 정수 나눗셈을 해, 응답 값(파이썬 `/`)·
                    # 클라이언트 모드와 다른 값으로 거르고 정렬했다.
                    stack.append(cast(left, Float) / func.nullif(right, 0))

        if len(stack) != 1:
            raise ValueError("수식이 올바르지 않습니다: 최종 결과가 하나가 아닙니다.")

        return stack[0]

    @staticmethod
    def _safe_eval(tokens: List[Token], namespace: Dict[str, Any]) -> Any:
        """토큰 + namespace -> Python 값 (eval 사용 금지, 직접 계산)
        함수 호출: DATE_TRUNC -> datetime truncate, EXTRACT -> 필드 추출
        """
        postfix = ExpressionParser._to_postfix(tokens)
        stack: list = []

        for token in postfix:
            if token.type == "identifier":
                val = namespace.get(token.value, 0)
                # datetime은 그대로 유지 (함수 인자로 사용될 수 있음)
                if isinstance(val, datetime):
                    stack.append(val)
                else:
                    val = float(val) if val is not None else 0.0
                    if isinstance(val, float) and math.isnan(val):
                        val = 0.0
                    stack.append(val)
            elif token.type == "number":
                stack.append(_number(token.value))
            elif token.type == "string_literal":
                stack.append(token.value)
            elif token.type == "function":
                func_name = token.value
                expected_args = ALLOWED_FUNCTIONS[func_name]["args"]
                args = []
                for _ in range(expected_args):
                    args.insert(0, stack.pop())

                if func_name == "DATE_TRUNC":
                    precision = args[0].lower()
                    dt_val = args[1]
                    if isinstance(dt_val, datetime):
                        stack.append(_truncate_datetime(dt_val, precision))
                    else:
                        stack.append(dt_val)
                elif func_name == "EXTRACT":
                    field = args[0].lower()
                    dt_val = args[1]
                    if isinstance(dt_val, datetime):
                        stack.append(_extract_datetime_field(dt_val, field))
                    else:
                        stack.append(0)

            elif token.type == "operator":
                if len(stack) < 2:
                    raise ValueError(f"연산자 '{token.value}'에 대한 피연산자가 부족합니다.")
                right = stack.pop()
                left = stack.pop()
                if left is None or right is None:
                    # 앞에서 0 으로 나눠 값이 없어졌다 — SQL 의 NULL 전파와 같게 끝까지 없음
                    stack.append(None)
                elif token.value == "+":
                    stack.append(left + right)
                elif token.value == "-":
                    stack.append(left - right)
                elif token.value == "*":
                    stack.append(left * right)
                elif token.value == "/":
                    # 0 으로 나누면 값이 없다 — SQL 번역의 NULLIF(divisor, 0) 와 같은 답
                    stack.append(None if right == 0 else left / right)

        if len(stack) != 1:
            raise ValueError("수식이 올바르지 않습니다.")

        return stack[0]

    # ============================================================
    # 문자열 템플릿 처리 (type="string")
    # ============================================================

    @staticmethod
    def template_to_sql(model_cls: "type[SQLModel]", template_str: str, resolve=None) -> ColumnElement:
        """문자열 템플릿 -> SQLAlchemy CONCAT expression

        "{product_name} / {option_name}" -> CONCAT(COALESCE(product_name::text,''), ' / ', COALESCE(option_name::text,''))
        """
        from sqlalchemy import Text, func, literal
        from sqlalchemy.sql.functions import coalesce

        fields = TEMPLATE_FIELD_PATTERN.findall(template_str)
        if not fields:
            # 필드 참조 없이 리터럴만 있는 경우
            return literal(template_str)

        # 검증
        columns = ExpressionParser._get_column_names(model_cls)
        for field in fields:
            if field not in columns and ExpressionParser._column_for(model_cls, field, resolve) is None:
                raise ValueError(f"허용되지 않는 필드: '{field}'")

        # 템플릿 분할: [리터럴, 필드, 리터럴, 필드, ...]
        parts = TEMPLATE_FIELD_PATTERN.split(template_str)
        concat_args = []
        for i, part in enumerate(parts):
            if i % 2 == 0:
                # 리터럴 텍스트
                if part:
                    concat_args.append(literal(part))
            else:
                # 필드 참조 -> COALESCE(col::text, '')
                col = ExpressionParser._column_for(model_cls, part, resolve)
                if col is None:
                    raise ValueError("해석할 수 없는 필드: " + repr(part))
                concat_args.append(coalesce(col.cast(Text), literal("")))

        if not concat_args:
            return literal("")
        if len(concat_args) == 1:
            return concat_args[0]
        return func.concat(*concat_args)

    @staticmethod
    def evaluate_template(instance: Any, template_str: str) -> str:
        """문자열 템플릿 -> Python 문자열 (인스턴스 속성 기반)

        "{product_name} / {option_name}" -> "사과 / 1kg"
        """

        def _replacer(match):
            field_name = match.group(1)
            val = ExpressionParser._deep_getattr(instance, field_name)
            if hasattr(val, "__pydantic_serializer__") or isinstance(val, (list, tuple, set, dict)):
                # 중첩 모델의 repr 에는 응답에서 뺀 필드(exclude=True)까지 나온다 — 응답에 실리는 모양으로 적는다
                val = to_jsonable_python(val, serialize_unknown=True)
            return str(val) if val is not None else ""

        return TEMPLATE_FIELD_PATTERN.sub(_replacer, template_str)

    @staticmethod
    def validate_template(
        model_cls: "type[SQLModel]", template_str: str, extra_names: set[str] | None = None, resolve=None
    ) -> None:
        """문자열 템플릿 검증: {field} 참조가 모델에 존재하는지 확인"""
        columns = ExpressionParser._get_column_names(model_cls)
        if extra_names:
            columns = columns | extra_names

        fields = TEMPLATE_FIELD_PATTERN.findall(template_str)
        if not fields:
            raise ValueError("템플릿에 {field} 참조가 없습니다.")
        relationships = ExpressionParser._relationship_names(model_cls)
        for field in fields:
            if field in relationships:
                raise ValueError(f"허용되지 않는 필드: '{field}'")
            if field not in columns and ExpressionParser._column_for(model_cls, field, resolve) is None:
                raise ValueError(f"허용되지 않는 필드: '{field}'")


def _number(text: str) -> int | float:
    """수식의 숫자 — 64비트를 넘는 정수는 실수로 센다(드라이버가 묶지 못해 500 이었다)."""
    return float(text) if "." in text or int(text) >= 2**63 else int(text)


def _value_kind(column: Any) -> str:
    """수식 칸의 종류 — 숫자 · 날짜(DATE) · 시각 · 그 밖(글자 · 참거짓 · enum), 타입을 모르면 unknown."""
    col_type = getattr(column, "type", None)
    if col_type is None:
        return "unknown"
    if getattr(col_type, "enum_class", None) is not None or getattr(col_type, "enums", None):
        return "other"
    from .filters.coerce import python_type

    try:
        kind = python_type(column) or col_type.python_type
    except (NotImplementedError, AttributeError):
        return "unknown"
    if kind is datetime:
        return "datetime"
    if kind is date:
        return "date"
    if kind is bool:
        return "other"
    if kind in (int, float, Decimal):
        return "number"
    return "other"


# ============================================================
# Python evaluate 헬퍼: datetime 함수 지원
# ============================================================


def _truncate_datetime(dt: datetime, precision: str) -> datetime:
    """datetime을 지정 precision으로 truncate (replace)"""
    if precision == "year":
        return dt.replace(month=1, day=1, hour=0, minute=0, second=0, microsecond=0)
    elif precision == "quarter":
        quarter_month = ((dt.month - 1) // 3) * 3 + 1
        return dt.replace(month=quarter_month, day=1, hour=0, minute=0, second=0, microsecond=0)
    elif precision == "month":
        return dt.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    elif precision == "week":
        # ISO 주간: 월요일 기준
        days_since_monday = dt.weekday()
        monday = dt.replace(hour=0, minute=0, second=0, microsecond=0)
        from datetime import timedelta

        monday = monday - timedelta(days=days_since_monday)
        return monday
    elif precision == "day":
        return dt.replace(hour=0, minute=0, second=0, microsecond=0)
    elif precision == "hour":
        return dt.replace(minute=0, second=0, microsecond=0)
    elif precision == "minute":
        return dt.replace(second=0, microsecond=0)
    elif precision == "second":
        return dt.replace(microsecond=0)
    return dt


def _extract_datetime_field(dt: datetime, field: str) -> Any:
    """datetime에서 필드 값 추출"""
    if field == "year":
        return dt.year
    elif field == "quarter":
        return (dt.month - 1) // 3 + 1
    elif field == "month":
        return dt.month
    elif field == "week":
        return dt.isocalendar()[1]
    elif field == "day":
        return dt.day
    elif field == "hour":
        return dt.hour
    elif field == "minute":
        return dt.minute
    elif field == "second":
        return dt.second
    elif field == "dow":
        # PostgreSQL dow: 일=0, 월=1, ..., 토=6
        return (dt.weekday() + 1) % 7
    elif field == "doy":
        return dt.timetuple().tm_yday
    elif field == "epoch":
        return dt.timestamp()
    return 0


class DateTrunc(ColumnElement):
    """DATE_TRUNC — PostgreSQL 은 date_trunc, SQLite 는 strftime 으로 같은 시각 글자를 만든다 (Java 백엔드와 같은 식)."""

    inherit_cache = True
    _traverse_internals = [("precision", InternalTraversal.dp_string), ("expr", InternalTraversal.dp_clauseelement)]
    type = DateTime()

    def __init__(self, precision: str, expr: Any):
        self.precision = precision
        self.expr = expr


@compiles(DateTrunc)
def _date_trunc_default(element, compiler, **kw) -> str:
    # 날짜(DATE)를 그대로 주면 timestamptz 판이 골라져 세션 시간대를 탄다 — 시각으로 바꿔 준다
    return f"date_trunc('{element.precision}', CAST({compiler.process(element.expr, **kw)} AS TIMESTAMP))"


_SQLITE_TRUNC = {
    "year": "%Y-01-01 00:00:00",
    "month": "%Y-%m-01 00:00:00",
    "day": "%Y-%m-%d 00:00:00",
    "hour": "%Y-%m-%d %H:00:00",
    "minute": "%Y-%m-%d %H:%M:00",
    "second": "%Y-%m-%d %H:%M:%S",
}


@compiles(DateTrunc, "sqlite")
def _date_trunc_sqlite(element, compiler, **kw) -> str:
    col = compiler.process(element.expr, **kw)
    if element.precision == "quarter":
        quarter = f"((CAST(strftime('%m', {col}) AS INTEGER) - 1) / 3)"
        return f"printf('%s-%02d-01 00:00:00', strftime('%Y', {col}), {quarter} * 3 + 1)"
    if element.precision == "week":
        # 그 주 월요일 — 엿새 전에서 다음 월요일로 간다
        return f"strftime('%Y-%m-%d 00:00:00', {col}, '-6 days', 'weekday 1')"
    return f"strftime('{_SQLITE_TRUNC[element.precision]}', {col})"


class NanFloat(ColumnElement):
    inherit_cache = True
    # 상태 없는 상수라 비교할 칸이 없다 — 이것을 적지 않으면 ColumnElement 에 캐시 키 규칙이 없어 이 식을 품은 쿼리 전체가
    # 캐시 키를 잃고(None), soft delete 자식을 거르는 selectinload(관계.and_(...))가 그 키로 값을 옮기다 AttributeError(500)를 냈다
    # (숫자 가상 열로 거른 요청 — 공통 시험 묶음 virtual 케이스).
    _traverse_internals: list = []
    type = Float()


@compiles(NanFloat)
def _nan_default(element, compiler, **kw) -> str:
    return "'NaN'::float"


@compiles(NanFloat, "sqlite")
def _nan_sqlite(element, compiler, **kw) -> str:
    return "NULL"


def nan_float() -> NanFloat:
    return NanFloat()


class Written(ColumnElement):
    """소수의 합계를 유효숫자 15자리로 — 0.1 + 0.2 는 0.30000000000000004 라 "0.3 과 같다" 에 걸리지 않는다. 화면도 이렇게 맞춘다."""

    # shortcut: 정수여도 15자리를 넘으면 아랫자리가 바뀐다 — 소수 열의 합계가 1,000조를 넘는 표가 나오면 정수는 그대로 둔다
    inherit_cache = True
    _traverse_internals = [("expr", InternalTraversal.dp_clauseelement)]
    type = Float()

    def __init__(self, expr: Any):
        self.expr = expr


@compiles(Written)
def _written_default(element, compiler, **kw) -> str:
    # PostgreSQL 은 float8 을 numeric 으로 바꿀 때 15자리로 맞춘다. numeric 은 이미 정확해 그대로다
    return f"CAST({compiler.process(element.expr, **kw)} AS NUMERIC)"


@compiles(Written, "sqlite")
def _written_sqlite(element, compiler, **kw) -> str:
    return f"CAST(printf('%.15g', {compiler.process(element.expr, **kw)}) AS REAL)"


def _floor_div(l: Any, r: Any) -> Any:
    # floor() 는 타입을 모르는 함수라 그대로 두면 문자열 열로 분류돼 합계 · 평균이 막힌다.
    # 파이썬처럼 정수 // 정수는 정수, 그 밖에는 실수로 둔다.
    both_int = all(isinstance(getattr(x, "type", None), Integer) for x in (l, r))
    return func.floor(l / r, type_=Integer() if both_int else Float())


_BINOP_MAP = {
    ast.Add: lambda l, r: l + r,
    ast.Sub: lambda l, r: l - r,
    ast.Mult: lambda l, r: l * r,
    ast.Div: lambda l, r: l / r,
    # SQL 의 정수 나눗셈은 0 쪽으로 자르지만 파이썬 // 는 내림이라, 참나눗셈 뒤 FLOOR 로 맞춘다
    ast.FloorDiv: _floor_div,
    # SQL 의 % 는 나머지 부호가 a 를 따라 파이썬과 어긋나므로 내림 나눗셈으로 정의한다
    ast.Mod: lambda l, r: l - r * _floor_div(l, r),
}


def _translate_node(node: ast.expr, model_cols: dict[str, Any]) -> Any:
    # self.col_name
    if isinstance(node, ast.Attribute):
        if isinstance(node.value, ast.Name) and node.value.id == "self":
            col = model_cols.get(node.attr)
            if col is None:
                raise ValueError(f"컬럼 '{node.attr}'이 모델에 없음")
            return col

    # 상수
    if isinstance(node, ast.Constant):
        return literal(node.value)

    # BinOp: +  -  *  /  //  %   (** 는 SQLite 에 거듭제곱 함수가 없을 수 있어 번역하지 않음)
    if isinstance(node, ast.BinOp):
        op_fn = _BINOP_MAP.get(type(node.op))
        if op_fn is None:
            raise ValueError(f"지원하지 않는 연산자: {type(node.op).__name__}")
        return op_fn(
            _translate_node(node.left, model_cols),
            _translate_node(node.right, model_cols),
        )

    # BoolOp: self.col or 0  →  COALESCE(col, 0)
    if isinstance(node, ast.BoolOp) and isinstance(node.op, ast.Or):
        exprs = [_translate_node(v, model_cols) for v in node.values]
        return func.coalesce(*exprs)

    # UnaryOp: -expr
    if isinstance(node, ast.UnaryOp) and isinstance(node.op, ast.USub):
        return -_translate_node(node.operand, model_cols)
    if isinstance(node, ast.UnaryOp) and isinstance(node.op, ast.UAdd):
        return _translate_node(node.operand, model_cols)

    raise ValueError(f"지원하지 않는 AST 노드: {type(node).__name__}")


def _parse_getter(fget) -> ast.AST | None:
    try:
        source = py_inspect.getsource(fget)
        return ast.parse(textwrap.dedent(source))
    except (OSError, TypeError, SyntaxError) as e:
        logger.warning(f"computed_field 소스 파싱 실패: {e}")
        return None


def uses_python_floor_ops(fget) -> bool:
    """getter 가 `//` 나 `%` 를 쓰는가.

    SQLAlchemy 의 기본 `//` · `%` 는 SQL 의 정수 나눗셈 · 나머지(0 쪽으로 자름)가 되어
    음수에서 파이썬 응답 값과 어긋난다. 이런 getter 는 이 번역기로 SQL 을 만들어야 한다.
    """
    tree = _parse_getter(fget)
    if tree is None:
        return False
    return any(isinstance(n, ast.BinOp) and isinstance(n.op, (ast.FloorDiv, ast.Mod)) for n in ast.walk(tree))


def translate_computed_field(fget, model, wrap_column: Callable[[Any], Any] | None = None) -> list[Any] | Any | None:
    """
    @computed_field getter → SQLAlchemy expression(s)

    wrap_column: 각 컬럼을 식에 넣기 전에 감쌀 함수(필터 경로는 NULL · NaN 을 0 으로 본다).

    Returns:
        list[expr]  tuple return (원소 수 == tuple 길이)
        expr        scalar return
        None        번역 실패 (warning 로그)
    """
    tree = _parse_getter(fget)
    if tree is None:
        return None

    wrap = wrap_column or (lambda c: c)
    model_cols = {name: wrap(column) for name, column in inspect(model).columns.items()}

    returns = [node for node in ast.walk(tree) if isinstance(node, ast.Return) and node.value is not None]
    # return 이 여럿이면(조건 분기) 첫 return 만 옮기면 다른 갈래의 행이 틀린 값이 된다
    if len(returns) > 1:
        logger.warning("return 문이 여럿(조건 분기)이라 번역하지 않음")
        return None
    if not returns:
        logger.warning("return 문을 찾을 수 없음")
        return None
    return_value = returns[0].value

    # tuple return → list[expr]
    if isinstance(return_value, ast.Tuple):
        results = []
        for elt in return_value.elts:
            try:
                results.append(_translate_node(elt, model_cols))
            except ValueError as e:
                logger.warning(f"tuple 원소 번역 실패: {e}")
                return None
        return results

    # dict return → dict[str, expr]
    if isinstance(return_value, ast.Dict):
        result_dict: dict[str, Any] = {}
        for k, v in zip(return_value.keys, return_value.values):
            if not isinstance(k, ast.Constant) or not isinstance(k.value, str):
                logger.warning("dict 키가 문자열 상수가 아님. 번역 불가.")
                return None
            try:
                result_dict[k.value] = _translate_node(v, model_cols)
            except ValueError as e:
                logger.warning(f"dict 값 번역 실패 (키: {k.value}): {e}")
                return None
        return result_dict

    # scalar return → expr
    try:
        return _translate_node(return_value, model_cols)
    except ValueError as e:
        logger.warning(f"scalar expression 번역 실패: {e}")
        return None
