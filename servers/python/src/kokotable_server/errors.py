"""HTTP-shaped errors without a hard FastAPI dependency.

The query engine reports *request* errors (unknown column path, bad date range,
missing pivot column) as ``HTTPException(status_code=400)`` so that a FastAPI
router can return them unchanged. FastAPI itself is an optional extra: when it
is installed the real ``fastapi.HTTPException`` is re-exported, otherwise a minimal
stand-in with the same ``status_code`` / ``detail`` attributes is used.
"""

from __future__ import annotations

from typing import Any, Optional

try:  # pragma: no cover - exercised by whichever environment runs the tests
    from fastapi import HTTPException as HTTPException  # type: ignore[assignment]
except ImportError:  # pragma: no cover

    class HTTPException(Exception):  # type: ignore[no-redef]
        """Fallback used when the ``fastapi`` extra is not installed."""

        def __init__(self, status_code: int, detail: Optional[Any] = None, headers: Optional[dict] = None) -> None:
            super().__init__(detail)
            self.status_code = status_code
            self.detail = detail
            self.headers = headers

        def __repr__(self) -> str:
            return f"{self.__class__.__name__}(status_code={self.status_code!r}, detail={self.detail!r})"


__all__ = ["HTTPException"]
