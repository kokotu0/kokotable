"""Virtual columns: what an expression may be, and what dividing by zero gives.

- An expression must close to one value: operators need two operands, functions their
  argument count (the client's ``checkPostfix`` rule). ``{amount} *`` used to pass
  registration, fail SQL translation silently and come back as 200 with empty cells.
- A date result has nowhere to go - virtual column kinds are number / string / boolean.
- ``x / 0`` is NULL everywhere: the Python fallback and the SQL (``NULLIF(divisor, 0)``), so
  PostgreSQL does not raise and SQLite agrees.

Basic happy paths (``{amount} * 2``, string templates) live in ``test_sqlite_roundtrip.py``,
``test_response_json.py`` and ``test_fastapi_router.py``.
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

import pytest
from pydantic import BaseModel
from sqlalchemy.dialects import postgresql
from sqlmodel import Session

from koko_table_server import HTTPException, TableQuery, TableRequest
from koko_table_server.query.expression import ExpressionParser

from .models import Order


class OrderRow(BaseModel):
    model_config = {"from_attributes": True, "extra": "allow"}

    idx: int
    amount: float
    # 날짜 결과 식이 경로 경계에 막히지 않고 식 검사까지 가도록 응답 모델에 둔다.
    created_at: Optional[datetime] = None


ORDERS = TableQuery(Order, OrderRow)


def run(session: Session, expr: str, **payload: Any):
    request = TableRequest.model_validate({"virtualColumns": {"vc": {"expr": expr, "type": "number"}}, **payload})
    return ORDERS.run(session, request)


def rejected(session: Session, expr: str) -> str:
    with pytest.raises(HTTPException) as exc:
        run(session, expr)
    assert exc.value.status_code == 400
    return str(exc.value.detail)


def vc_values(rows: List[OrderRow]) -> Dict[int, Optional[float]]:
    return {row.idx: (row.model_extra or {}).get("vc") for row in rows}


# --------------------------------------------------------------------------- shape


@pytest.mark.parametrize(
    "expr",
    [
        "{amount} *",
        "* {amount}",
        "{amount} + * 2",
        "{amount} {idx}",
        "EXTRACT('year')",
        "EXTRACT('year', {created_at}, {created_at})",
        "()",
    ],
)
def test_malformed_expression_is_400(session: Session, expr: str) -> None:
    rejected(session, expr)


def test_dangling_operator_names_the_operator(session: Session) -> None:
    assert "'*'" in rejected(session, "{amount} *")


@pytest.mark.parametrize("expr", ["{amount} * 2", "({amount} + 1) / 2", "EXTRACT('year', {created_at})", "3"])
def test_well_formed_expressions_still_pass(expr: str) -> None:
    ExpressionParser.validate(Order, expr)


def test_malformed_expression_is_400_over_http(engine) -> None:
    pytest.importorskip("fastapi")
    pytest.importorskip("httpx")
    from fastapi import FastAPI
    from fastapi.testclient import TestClient

    from koko_table_server.fastapi import table_query_router

    def get_session():
        with Session(engine) as session:
            yield session

    app = FastAPI()
    app.include_router(table_query_router(Order, get_session, prefix="/orders"))
    response = TestClient(app).post(
        "/orders/query", json={"virtualColumns": {"vc": {"expr": "{amount} *", "type": "number"}}}
    )
    assert response.status_code == 400, response.text


# --------------------------------------------------------------------------- date results


@pytest.mark.parametrize(
    "expr", ["DATE_TRUNC('month', {created_at})", "{created_at}", "(DATE_TRUNC('day', {created_at}))"]
)
def test_date_result_is_400(session: Session, expr: str) -> None:
    assert "날짜 결과" in rejected(session, expr)


def test_date_inside_a_number_result_is_fine() -> None:
    ExpressionParser.validate(Order, "EXTRACT('month', DATE_TRUNC('quarter', {created_at}))")


# --------------------------------------------------------------------------- divide by zero


def test_python_division_by_zero_is_none() -> None:
    tokens = ExpressionParser._tokenize("amount / idx")
    assert ExpressionParser._safe_eval(tokens, {"amount": 10.0, "idx": 0}) is None
    assert ExpressionParser._safe_eval(tokens, {"amount": 10.0, "idx": 4}) == 2.5


def test_python_none_propagates_through_later_operators() -> None:
    tokens = ExpressionParser._tokenize("amount / idx + 1")
    assert ExpressionParser._safe_eval(tokens, {"amount": 10.0, "idx": 0}) is None


def test_rows_get_none_for_division_by_zero(session: Session) -> None:
    rows = run(session, "{amount} / 0").data
    assert vc_values(rows) == {1: None, 2: None, 3: None, 4: None, 5: None}


def test_rows_still_divide_normally(session: Session) -> None:
    rows = run(session, "{amount} / 2").data
    assert vc_values(rows)[1] == 750


def test_sql_division_guards_the_divisor() -> None:
    sql = str(
        ExpressionParser.to_sql(Order, "{amount} / {idx}").compile(
            dialect=postgresql.dialect(), compile_kwargs={"literal_binds": True}
        )
    )
    assert "/" in sql
    divisor = sql.split("/", 1)[1]
    assert "nullif(" in divisor.lower() and ", 0)" in divisor


# The SQLite round trips below use literal operands: the division itself is what is under test.


def test_sql_division_by_zero_sorts_without_error(session: Session) -> None:
    response = run(session, "1 / 0", sorting=[{"id": "vc", "desc": True}])
    assert sorted(row.idx for row in response.data) == [1, 2, 3, 4, 5]


@pytest.mark.parametrize("empty,expected", [(True, 5), (False, 0)])
def test_sql_division_by_zero_filters_as_null(session: Session, empty: bool, expected: int) -> None:
    response = run(
        session,
        "1 / 0",
        columnFilterFns={"vc": "isEmpty"},
        columnFilters=[{"id": "vc", "value": empty}],
    )
    assert response.meta.total_count == expected


# --------------------------------------------------------------------------- boolean
# A boolean virtual column is an arithmetic expression read as "not zero" - the row value
# (`bool(val)`) and the client (`Boolean(value)`) both say so. The SQL used to compare the
# raw number with 1, so `equals true` missed every row whose value was 2, -1, ...
# Live orders are idx 1..5: `{idx} - 3` gives -2, -1, 0, 1, 2.


def run_bool(session: Session, expr: str, **payload: Any):
    request = TableRequest.model_validate(
        {
            "virtualColumns": {"vc": {"expr": expr, "type": "boolean"}},
            "pagination": {"pageIndex": 0, "pageSize": 100},
            **payload,
        }
    )
    return ORDERS.run(session, request)


def bool_filter(session: Session, expr: str, value: Any, operator: str = "equals") -> List[int]:
    response = run_bool(
        session,
        expr,
        columnFilterFns={"vc": operator},
        columnFilters=[{"id": "vc", "value": value}],
        sorting=[{"id": "idx", "desc": False}],
    )
    return [row.idx for row in response.data]


@pytest.mark.parametrize(
    "value,expected",
    [
        (True, [1, 2, 4, 5]),
        ("true", [1, 2, 4, 5]),
        (False, [3]),
        ("false", [3]),
        (["true", "false"], [1, 2, 3, 4, 5]),
    ],
)
def test_boolean_filter_means_nonzero(session: Session, value: Any, expected: List[int]) -> None:
    assert bool_filter(session, "{idx} - 3", value) == expected


def test_boolean_filter_agrees_with_row_values(session: Session) -> None:
    rows = vc_values(run_bool(session, "{idx} - 3").data)
    assert rows == {1: True, 2: True, 3: False, 4: True, 5: True}
    assert bool_filter(session, "{idx} - 3", True) == sorted(i for i, v in rows.items() if v is True)
    assert bool_filter(session, "{idx} - 3", False) == sorted(i for i, v in rows.items() if v is False)


def test_boolean_null_is_neither_true_nor_false(session: Session) -> None:
    # idx 3 divides by zero - no value, like the row (None) and the client (null)
    expr = "{idx} / ({idx} - 3)"
    assert vc_values(run_bool(session, expr).data)[3] is None
    assert bool_filter(session, expr, True) == [1, 2, 4, 5]
    assert bool_filter(session, expr, False) == []
    assert bool_filter(session, expr, "EMPTY") == [3]
    assert bool_filter(session, expr, ["EMPTY", "false"]) == [3]


def test_boolean_sorts_as_boolean(session: Session) -> None:
    # As numbers `{idx} - 3` would sort 5, 4, 3, 2, 1; as booleans true comes first
    response = run_bool(session, "{idx} - 3", sorting=[{"id": "vc", "desc": True}, {"id": "idx", "desc": False}])
    assert [row.idx for row in response.data] == [1, 2, 4, 5, 3]


def test_boolean_count_true_counts_rows(session: Session) -> None:
    request = TableRequest.model_validate(
        {
            "virtualColumns": {"vc": {"expr": "{idx} - 3", "type": "boolean"}},
            "grouping": ["status"],
            "groupExpansion": {"path": [], "offset": 0, "limit": 10},
            "aggregation": {"vc": ["count_true"]},
        }
    )
    response = TableQuery(Order, OrderRow, extra_paths=["status"]).run(session, request)
    by_status = {node.group_value: node.aggregates["vc"]["count_true"] for node in response.groups.nodes}
    # DONE: idx 1, 2, 4 (all nonzero) - as numbers the sum would be -2 + -1 + 1 = -2
    assert by_status == {"완료": 3, "대기": 0, "취소": 1}


def test_boolean_sql_is_not_equal_zero() -> None:
    from koko_table_server.query.scope import ColumnInspector
    from koko_table_server.request import VirtualColumnDef

    inspector = ColumnInspector(Order)
    inspector.register_virtual_columns({"vc": VirtualColumnDef(expr="{idx} - 1", type="boolean")})
    sql = str(
        inspector._sql_virtual["vc"].compile(dialect=postgresql.dialect(), compile_kwargs={"literal_binds": True})
    )
    assert sql.endswith("- 1 != 0")


# --------------------------------------------------------------------------- row values = SQL values


def test_row_value_is_the_sql_value_for_a_missing_date(session: Session) -> None:
    """날짜가 없는 행의 EXTRACT 는 0 이 아니라 null — 거르는 값(`isEmpty`)과 같다."""
    table = TableQuery(Order, OrderRow, extra_paths=["planned_process_date"])

    def day(**payload: Any):
        vc = {"vc": {"expr": "EXTRACT('day', {planned_process_date})", "type": "number"}}
        return table.run(session, TableRequest.model_validate({"virtualColumns": vc, **payload})).data

    rows = vc_values(day())
    empty = day(columnFilters=[{"id": "vc", "value": True}], columnFilterFns={"vc": "isEmpty"})
    assert rows[1] == 11
    assert {row.idx for row in empty} == {idx for idx, value in rows.items() if value is None}
    assert empty


def test_row_value_epoch_matches_filter(session: Session) -> None:
    """epoch 는 SQL 이 계산한 값 그대로(시간대 없는 시각을 UTC 로 센다) — 프로세스 시간대를 타지 않는다."""
    rows = vc_values(run(session, "EXTRACT('epoch', {created_at})").data)
    epoch = rows[1]
    matched = run(
        session,
        "EXTRACT('epoch', {created_at})",
        columnFilters=[{"id": "vc", "value": epoch}],
        columnFilterFns={"vc": "equals"},
    ).data
    assert epoch == datetime(2026, 1, 10, 9, 0, tzinfo=timezone.utc).timestamp()
    assert [row.idx for row in matched] == [1]


def test_relationship_in_template_is_400(session: Session) -> None:
    request = TableRequest.model_validate({"virtualColumns": {"vc": {"expr": "{items}", "type": "string"}}})
    with pytest.raises(HTTPException) as exc:
        ORDERS.run(session, request)
    assert exc.value.status_code == 400
