"""숫자 필터와 단계별 필터의 총 건수 · 가상 열 · 그룹 · 검증."""

from __future__ import annotations

from typing import Any, List, Optional

import pytest
from pydantic import BaseModel
from sqlalchemy import create_engine
from sqlalchemy.pool import StaticPool
from sqlmodel import Field, Session, SQLModel

from koko_table_server import QueryBuilder, TableQuery, TableRequest
from koko_table_server.sqlite_compat import register_sqlite_functions

from examples.conformance.app import seed_rows

ROWS_SEED = seed_rows()["stage_rows"]


class StageRow(SQLModel, table=True):
    __tablename__ = "stage_row"

    idx: int = Field(primary_key=True)
    name: str
    region: Optional[str] = None
    score: Optional[int] = None
    amount: Optional[float] = None


class StageOut(BaseModel):
    model_config = {"from_attributes": True, "extra": "allow"}

    idx: int
    name: str
    region: Optional[str] = None
    score: Optional[int] = None
    amount: Optional[float] = None


ROWS = TableQuery(StageRow, StageOut)


@pytest.fixture(scope="module")
def stage_session():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    register_sqlite_functions(engine)
    StageRow.__table__.create(engine)  # type: ignore[attr-defined]
    with Session(engine) as session:
        for row in ROWS_SEED:
            session.add(StageRow(**row))
        session.commit()
        yield session


def run(session: Session, payload: dict) -> List[int]:
    request = TableRequest.model_validate({**payload, "pagination": {"pageIndex": 0, "pageSize": 100}})
    response = ROWS.run(session, request)
    return sorted(row.idx for row in response.data)


def test_total_count_counts_the_filtered_rows(stage_session: Session) -> None:
    request = TableRequest.model_validate(
        {
            "columnFilters": [{"id": "score", "value": 50}],
            "columnFilterFns": {"score": "greaterThanOrEqualTo"},
            "pagination": {"pageIndex": 0, "pageSize": 2},
        }
    )
    response = ROWS.run(stage_session, request)
    assert response.meta.total_count == 6
    assert len(response.data) == 2


def test_filter_on_a_virtual_column(stage_session: Session) -> None:
    payload: dict[str, Any] = {
        "virtualColumns": {"vc": {"expr": "{score} * 2", "type": "number"}},
        "columnFilters": [{"id": "vc", "value": 100}],
        "columnFilterFns": {"vc": "greaterThanOrEqualTo"},
    }
    assert run(stage_session, payload) == [6, 7, 8, 9, 11, 12]


def test_grouping_sees_filtered_rows(stage_session: Session) -> None:
    request = TableRequest.model_validate(
        {
            "columnFilters": [{"id": "score", "value": 50}],
            "columnFilterFns": {"score": "greaterThanOrEqualTo"},
            "grouping": ["region"],
            "pagination": {"pageIndex": 0, "pageSize": 100},
        }
    )
    response = ROWS.run(stage_session, request)
    assert response.groups is not None and response.groups.nodes is not None
    counts = {node.group_value: node.count for node in response.groups.nodes}
    # 6 · 7 · 8 · 9 · 11 · 12 → 서울 7 · 9 · 11, 부산 8 · 12, 지역 없음 6
    assert counts == {"서울": 3, "부산": 2, None: 1}


@pytest.mark.parametrize("operator", ["topPercent", "bottomPercent", "unknownOperator"])
@pytest.mark.parametrize("path", ["score", "score|amount", "name"])
def test_unsupported_operator(path: str, operator: str) -> None:
    batch = {"columnFilters": [{"id": path, "value": 10}], "columnFilterFns": {path: operator}}
    for payload in (batch, {"filterStages": [batch]}, {"columnFilterFns": {path: operator}}):
        with pytest.raises(ValueError):
            TableRequest.model_validate(payload)


@pytest.mark.parametrize("operator", ["topPercent", "bottomPercent", "unknownOperator"])
def test_builder_rejects_operator_before_mutation(operator: Any) -> None:
    builder = QueryBuilder(StageRow).add_column_filter("amount", "equals", 10)
    before = builder.request.model_copy(deep=True)
    with pytest.raises(ValueError):
        builder.add_column_filter("amount", operator, 10)
    with pytest.raises(ValueError):
        builder.set_global_filter("10", operator)
    assert builder.request == before
    builder.request.columnFilterFns["amount"] = operator
    with pytest.raises(ValueError):
        builder.apply_column_filter()


def test_stage_scope_and_count(stage_session: Session) -> None:
    request = TableRequest.model_validate(
        {
            "filterStages": [
                {"columnFilters": [{"id": "amount", "value": 500}], "columnFilterFns": {"amount": "greaterThanOrEqualTo"}},
                {"columnFilters": [{"id": "score", "value": 50}], "columnFilterFns": {"score": "lessThanOrEqualTo"}},
            ],
            "pagination": {"pageIndex": 0, "pageSize": 1},
        }
    )
    response = ROWS.run(stage_session, request, where=StageRow.idx <= 8)
    assert response.meta.total_count == 4
    assert len(response.data) == 1
    assert response.data[0].idx in (5, 6, 7, 8)


def test_eight_stages(stage_session: Session) -> None:
    stage = {"columnFilters": [{"id": "amount", "value": 1200}], "columnFilterFns": {"amount": "greaterThanOrEqualTo"}}
    assert run(stage_session, {"filterStages": [stage] * 8}) == [12]


def test_stages_wire_round_trip() -> None:
    stage = {"columnFilters": [{"id": "score", "value": 10}]}
    assert "filterStages" not in TableRequest().model_dump()
    request = TableRequest.model_validate({"filterStages": [stage] * 8})
    assert TableRequest.model_validate(request.model_dump()) == request
    for invalid in (
        None,
        [],
        [stage] * 9,
        [{}],
        [{**stage, "other": 1}],
        [{"columnFilters": stage["columnFilters"] * 2}],
        [{"columnFilters": [{"id": "score", "value": 10, "other": 1}]}],
    ):
        with pytest.raises(ValueError):
            TableRequest.model_validate({"filterStages": invalid})
