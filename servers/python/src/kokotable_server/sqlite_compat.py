"""SQLite shims for the PostgreSQL functions the engine emits.

The engine was written against PostgreSQL. Most of what it generates is
portable SQLAlchemy, but a few expressions rely on PostgreSQL built-ins:

- ``regexp_replace(text, pattern, replacement, flags)`` - used by ``fuzzy`` text
  filters and the global filter to strip whitespace from the column value.
- ``trunc(numeric)`` - PostgreSQL ``TRUNC`` for SQL that still uses it.

The ``'NaN'::float`` literal that numeric virtual-column expressions and Tier 3
computed-field translation compare against needs no shim: it compiles to ``NULL``
on SQLite (``query/expression.py``).

``register_sqlite_functions(engine)`` installs Python implementations of the
functions above on every SQLite connection so tests (and small deployments) can run
the same SQL. Call it once right after ``create_engine("sqlite://...")``.
"""

from __future__ import annotations

import math
import re
from typing import Any, Optional

from sqlalchemy import event
from sqlalchemy.engine import Engine


def _regexp_replace(value: Optional[str], pattern: str, replacement: str, flags: str = "") -> Optional[str]:
    if value is None:
        return None
    count = 0 if "g" in (flags or "") else 1
    re_flags = re.IGNORECASE if "i" in (flags or "") else 0
    return re.sub(pattern, replacement, str(value), count=count, flags=re_flags)


def _trunc(value: Any) -> Any:
    if value is None:
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return value
    if math.isnan(number) or math.isinf(number):
        return None
    return float(math.trunc(number))


def register_sqlite_functions(engine: Engine) -> Engine:
    """Install ``regexp_replace`` and ``trunc`` on every connection of a SQLite engine.

    Returns the engine so it can be used inline::

        engine = register_sqlite_functions(create_engine("sqlite://"))
    """
    if engine.dialect.name != "sqlite":
        return engine

    @event.listens_for(engine, "connect")
    def _on_connect(dbapi_connection, _record):  # pragma: no cover - trivial glue
        dbapi_connection.create_function("regexp_replace", 4, _regexp_replace)
        dbapi_connection.create_function("regexp_replace", 3, _regexp_replace)
        dbapi_connection.create_function("trunc", 1, _trunc)
        # 수학 함수 없이 빌드한 SQLite 에서도 음수 구간의 하한을 올바르게 계산한다.
        dbapi_connection.create_function("floor", 1, lambda n: None if n is None else math.floor(n))

    return engine


__all__ = ["register_sqlite_functions"]
