"""요청 하나가 실행한 SQL 을 모은다 — 문서 놀이터가 "서버가 실제로 돌린 SQL" 을 보여 주려고.

엔진에 리스너를 한 번 걸고, `capture()` 블록 안에서 실행된 문장만 모은다(ContextVar 라
동시에 도는 다른 요청의 SQL 은 섞이지 않는다). 커서로 나가기 직전의 문장을 잡으므로
selectinload 의 IN (...) 처럼 실행 때 펼쳐지는 파라미터까지 실제 값으로 보인다.
`literal_binds` 컴파일은 그 펼침 파라미터를 못 그려서 쓰지 않는다.
"""

from __future__ import annotations

from contextlib import contextmanager
from contextvars import ContextVar
from datetime import date, datetime
from decimal import Decimal
from typing import Any, Iterator, List, Optional, Sequence

from sqlalchemy import event
from sqlalchemy.engine import Engine

_statements: ContextVar[Optional[List[str]]] = ContextVar("demo_sql_statements", default=None)


def _literal(value: Any) -> str:
    if value is None:
        return "NULL"
    if isinstance(value, bool):
        return "1" if value else "0"
    if isinstance(value, (int, float, Decimal)):
        return str(value)
    if isinstance(value, (bytes, bytearray, memoryview)):
        return "X'" + bytes(value).hex() + "'"
    if isinstance(value, (datetime, date)):
        value = value.isoformat(sep=" ") if isinstance(value, datetime) else value.isoformat()
    return "'" + str(value).replace("'", "''") + "'"


def render(statement: str, parameters: Any) -> str:
    """qmark(`?`) 문장에 값을 채운다. 따옴표 안의 `?` 는 건드리지 않는다."""
    if isinstance(parameters, dict) or not parameters:
        # named 스타일이나 파라미터 없는 문장은 그대로 둔다(sqlite 는 qmark 를 쓴다)
        return statement
    values: Sequence[Any] = parameters
    out: List[str] = []
    quote: Optional[str] = None
    i = 0
    for ch in statement:
        if quote:
            out.append(ch)
            if ch == quote:
                quote = None
        elif ch in ("'", '"'):
            quote = ch
            out.append(ch)
        elif ch == "?" and i < len(values):
            out.append(_literal(values[i]))
            i += 1
        else:
            out.append(ch)
    return "".join(out)


def install(engine: Engine) -> None:
    """엔진에 리스너를 건다 — `capture()` 밖에서는 아무것도 하지 않는다."""

    @event.listens_for(engine, "before_cursor_execute")
    def _collect(conn, cursor, statement, parameters, context, executemany):  # noqa: ANN001
        bucket = _statements.get()
        if bucket is not None and not executemany:
            bucket.append(render(statement, parameters))


@contextmanager
def capture() -> Iterator[List[str]]:
    bucket: List[str] = []
    token = _statements.set(bucket)
    try:
        yield bucket
    finally:
        _statements.reset(token)
