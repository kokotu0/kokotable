"""표마다 등록한 그룹 집계의 범위와 요청 경계를 검사한다."""

import pytest
from sqlmodel import Session, select

from examples.conformance.app import Order, OrderRow, PercentileRow, load_seed, sqlite_engine
from examples.demo_shop.aggregations import p90, percentile90
from kokotable_server import GroupAggregation, HTTPException, TableQuery, TableRequest


def test_registration():
    with pytest.raises(ValueError, match="겹칩니다"):
        TableQuery(select(PercentileRow), aggregations=[p90, p90])
    with pytest.raises(ValueError, match="내장"):
        GroupAggregation("sum", {"number"}, percentile90)
    with pytest.raises(ValueError, match="열 타입"):
        GroupAggregation("p90", {"금액"}, percentile90)
    with pytest.raises(ValueError, match="이름"):
        GroupAggregation("p__90", {"number"}, percentile90)


def test_scoped_custom_aggregation():
    custom = TableQuery(select(PercentileRow), aggregations=[p90])
    plain = TableQuery(select(PercentileRow))
    request = TableRequest.model_validate(
        {
            "grouping": ["name"],
            "aggregation": {"amount": ["p90", "p90", "sum"]},
            "pagination": {"pageIndex": 0, "pageSize": 1},
        }
    )
    engine = load_seed(sqlite_engine())
    try:
        with Session(engine) as session:
            assert custom.run(session, request).groups.nodes[0].aggregates == {"amount": {"p90": 99, "sum": 126}}
            assert plain.run(session, request).groups.nodes[0].aggregates == {"amount": {"sum": 126}}
            assert custom.run(session, request, where=PercentileRow.amount <= 4).groups.nodes[0].aggregates == {
                "amount": {"p90": 4, "sum": 9}
            }
            orders = TableQuery(select(Order), request=OrderRow, response=OrderRow, aggregations=[p90])
            with pytest.raises(HTTPException) as error:
                orders.run(session, TableRequest(grouping=["status"], aggregation={"customer_idx": ["p90"]}))
            assert error.value.status_code == 400
    finally:
        engine.dispose()
