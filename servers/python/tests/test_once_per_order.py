"""줄로 묶거나 줄의 값을 함께 집계해도 주문의 값은 주문마다 한 번만 더한다. 건수는 줄이 아니라 주문의 수다.

씨앗의 금액: 완료 1(의자 1 · 책상 9) · 2(의자 5 · 의자 6), 대기 3(선반 3) · 4(줄 없음).
"""

from typing import Any, List, Optional

import pytest
from sqlalchemy import ForeignKeyConstraint
from sqlalchemy.orm import registry
from sqlmodel import Relationship, Session, SQLModel, create_engine, select

from kokotable_server import Field, GroupAggregation, HTTPException, PivotSpec, TableQuery, response_to_json

from .fields import fields
from .lists import Buyer, Note, Shipment, filters, request, shipments_db, shipments_statements  # noqa: F401  fixture `db` · `statements`

PATHS = ["lines.*", "lines.parts.code", "lines.parts.qty", "lines.shipment.amount", "notes.*", "buyer.name", "buyer.balance"]
LISTED = GroupAggregation(id="listed", types={"number"}, compute=lambda values: sorted(values, key=str))
SHIPMENTS = TableQuery(select(Shipment), request=fields(Shipment, "*", *PATHS), aggregations=[LISTED])


def nodes(session: Session, grouping: List[str], aggregation: dict, path: tuple = (), **more) -> dict:
    """{그룹 값: (건수, 집계)}"""
    opened = {"path": [{"key": key, "value": value} for key, value in path], "offset": 0, "limit": 100}
    page = SHIPMENTS.run(session, request(grouping=grouping, aggregation=aggregation, groupExpansion=opened, **more))
    return {node.group_value: (node.count, node.aggregates) for node in page.groups.nodes}


def facts(session: Session, rows: List[str], values: List[str], columns: List[str] = (), agg: str = "SUM", **more) -> dict:
    """{축 값(소계는 접은 축을 뺀 것): 집계 값}. 값이 하나면 그 값만."""
    source = more.pop("request", None)
    result = pivot(session, rows, values, columns, agg, request=source, **more)
    return {
        tuple(fact.dim_values.values()): [fact.values[f"{value}@@{agg}"] for value in values] for fact in result.facts
    }


def pivot(session: Session, rows, values, columns=(), agg="SUM", request=None, **more) -> Any:
    spec = PivotSpec.model_validate(
        {
            "axes": [[{"source": path} for path in rows], [{"source": path} for path in columns]],
            "values": [{"source": value, "agg": agg, "aggs": [agg]} for value in values],
            **more,
        }
    )
    return SHIPMENTS.pivot(session, spec, request)


def test_conditional_subtotals_follow_axis_cardinality(db: Session) -> None:
    hint = {"subtotals": True, "subtotals_if_many": True}
    args = (db, ["status"], ["amount"], ["lines.product"])
    plain = facts(*args)
    assert facts(*args, subtotals=False, subtotals_if_many=True) == plain
    assert sum(v[0] for v in plain.values()) == 11  # 의자와 책상을 함께 산 주문이 겹친다
    assert facts(*args, **hint) == facts(*args, subtotals=True)
    assert facts(*args, **hint)[()] == [10]
    assert facts(db, ["lines.parts.code"], ["amount"], **hint)[()] == [10]
    assert () not in facts(db, ["buyer.name", "lines.qty:sum"], ["lines.qty"], **hint)
    assert () in facts(db, ["buyer.name"], ["amount"], agg="COUNT_DISTINCT", **hint)
    avg = facts(db, ["buyer.name"], ["amount"], agg="AVG", **hint)
    assert avg[()] == facts(db, ["buyer.name"], ["amount"], agg="AVG", subtotals=True)[()]


def test_conditional_subtotals_keep_the_limit_only_for_actual_rollups(db: Session) -> None:
    def axis(source, key, size):
        return [{"source": source, "alias": f"{key}{i}"} for i in range(size)]

    def deep(source, conditional):
        return pivot(db, [], ["amount"], axes=[axis(source, "r", 6), axis("status", "c", 5)],
                     subtotals=True, subtotals_if_many=conditional)

    assert sum(f.values["amount@@SUM"] for f in deep("buyer.name", True).facts) == 10
    for source, conditional in [("buyer.name", False), ("lines.product", True)]:
        with pytest.raises(HTTPException) as exc:
            deep(source, conditional)
        assert exc.value.status_code == 400 and "41개, 최대 35" in exc.value.detail


def test_one_source_counts_what_every_declaration_needs(db: Session) -> None:
    def run(values, source="amount", **more):
        values = [{"source": source, "agg": agg, **({"aggs": aggs} if aggs else {}), "alias": agg} for agg, *aggs in values]
        spec = PivotSpec.model_validate({"axes": [[{"source": "status"}], []], "values": values, **more})
        return SHIPMENTS.pivot(db, spec)

    def aggs(*args, **more):
        (meta,) = run(*args, **more).values_meta
        assert meta.label == args[0][0][0]
        return [agg.value for agg in meta.available_aggs]

    assert aggs([("SUM", "SUM", "AVG"), ("AVG", "AVG")]) == ["SUM", "AVG", "COUNT"]
    assert aggs([("SUM", "SUM"), ("MAX",)]) == aggs([("SUM",)])
    having = [{"source": source, "agg": "MIN", "operator": "gt", "value": 0} for source in ("amount", "buyer.balance")]
    assert aggs([("SUM", "SUM")], having=having) == ["SUM", "MIN"]
    # 최솟값은 완료 1 · 대기 3 이다. 정렬이 쓰는 집계가 칸에 없으면 모두 0 으로 같아져 축 값 순서(대기 먼저)가 됐다
    ordered = run([("SUM", "SUM")], sort={"value": "amount", "agg": "MIN", "direction": "asc"})
    assert [fact.dim_values["status"] for fact in ordered.facts] == ["완료", "대기"]
    # 대기 주문에는 구매자가 없다 — 평균은 0 이지만 건수로 실제 0 과 구별한다
    empty = {fact.dim_values["status"]: fact.values for fact in run([("AVG", "AVG")], "buyer.balance").facts}
    assert empty["대기"] == {"buyer.balance@@AVG": 0, "buyer.balance@@COUNT": 0}
    assert empty["완료"]["buyer.balance@@COUNT"] == 2


def test_conditional_subtotals_use_the_weights_of_the_whole_source(db: Session) -> None:
    def run(*values, **more):
        values = [{"source": "amount", "agg": agg, **({"aggs": aggs} if aggs else {})} for agg, *aggs in values]
        axes = [[{"source": "buyer.name", "alias": f"{key}{i}"} for i in range(n)] for key, n in (("r", 6), ("c", 5))]
        hint = {"subtotals": True, "subtotals_if_many": True}
        return SHIPMENTS.pivot(db, PivotSpec.model_validate({"axes": axes, "values": values, **hint, **more})).facts

    having = [{"source": "amount", "agg": "AVG", "operator": "gt", "value": 0}]
    for found in (run(("SUM",), ("AVG", "AVG")), run(("AVG", "AVG"), ("SUM", "SUM")), run(("SUM", "SUM"), having=having)):
        assert found and not any(fact.rolled_up for fact in found)
    for values, more in [
        ([("AVG", "AVG"), ("MAX", "MAX")], {}), ([("MAX", "MAX")], {"having": having}), ([("SUM",), ("SUM", "COUNT_DISTINCT")], {}),
    ]:
        with pytest.raises(HTTPException) as exc:
            run(*values, **more)
        assert "41개, 최대 35" in exc.value.detail


# ── 묶기 ──────────────────────────────


def test_a_group_by_a_line_column_adds_each_order_once(db: Session) -> None:
    """2번 주문에는 의자 줄이 둘이다 — 금액 2 를 두 번 더해 5 였고, 건수는 줄 3 이었다."""
    found = nodes(db, ["lines.product"], {"amount": ["sum", "avg", "min", "max", "count", "count_distinct"], "lines.qty": ["sum"]})
    assert found == {
        "의자": (2, {"amount": {"sum": 3, "avg": 1.5, "min": 1, "max": 2, "count": 2, "count_distinct": 2}, "lines.qty": {"sum": 12}}),
        "책상": (1, {"amount": {"sum": 1, "avg": 1, "min": 1, "max": 1, "count": 1, "count_distinct": 1}, "lines.qty": {"sum": 9}}),
        "선반": (1, {"amount": {"sum": 3, "avg": 3, "min": 3, "max": 3, "count": 1, "count_distinct": 1}, "lines.qty": {"sum": 3}}),
    }


def test_only_the_values_of_the_order_pay_for_choosing_a_line(db: Session, statements: List[str]) -> None:
    """건수와 줄의 값만 물으면 주문의 첫 줄을 고르지 않는다 — 그 일이 묶기를 서너 배 느리게 했다."""
    assert nodes(db, ["lines.product"], {}) == {"의자": (2, {}), "책상": (1, {}), "선반": (1, {})}
    assert nodes(db, ["lines.product"], {"lines.qty": ["sum"]})["의자"] == (2, {"lines.qty": {"sum": 12}})
    assert facts(db, ["lines.product"], ["lines.qty"]) == {("의자",): [12], ("책상",): [9], ("선반",): [3], (None,): [0]}
    assert not [sql for sql in statements if "row_number" in sql.lower()]
    nodes(db, ["lines.product"], {"amount": ["sum"]})
    assert "row_number" in statements[-1].lower()


def test_an_order_with_a_key_of_two_columns_is_counted_once() -> None:
    class Tables(SQLModel, registry=registry()):
        pass

    class Slip(Tables, table=True):
        day: int = Field(primary_key=True)
        no: int = Field(primary_key=True)
        lines: List["SlipLine"] = Relationship()

    class SlipLine(Tables, table=True):
        __table_args__ = (ForeignKeyConstraint(["day", "no"], ["slip.day", "slip.no"]),)
        idx: Optional[int] = Field(default=None, primary_key=True)
        day: int
        no: int
        product: str

    engine = create_engine("sqlite://")
    Tables.metadata.create_all(engine)
    with Session(engine) as session:
        session.add_all([Slip(day=1, no=1), Slip(day=2, no=1)])
        session.add_all([SlipLine(day=day, no=1, product="의자") for day in (1, 1, 2)])
        session.commit()
        page = TableQuery(select(Slip), request=fields(Slip, "*", "lines.*")).run(session, request(grouping=["lines.product"]))
        assert [(node.group_value, node.count) for node in page.groups.nodes] == [("의자", 2)]


def test_line_values_under_a_group_of_orders(db: Session) -> None:
    """줄이 없는 주문도 남고, 부품까지 펼쳐도 줄의 수량은 줄마다 한 번이다."""
    wanted = {"amount": ["sum"], "lines.qty": ["sum", "avg", "count"], "lines.parts.qty": ["sum"]}
    assert nodes(db, ["status"], wanted) == {
        "완료": (2, {"amount": {"sum": 3}, "lines.qty": {"sum": 21, "avg": 5.25, "count": 4}, "lines.parts.qty": {"sum": 24}}),
        "대기": (2, {"amount": {"sum": 7}, "lines.qty": {"sum": 3, "avg": 3, "count": 1}, "lines.parts.qty": {"sum": None}}),
    }


def test_two_lists_do_not_multiply_each_other(db: Session) -> None:
    db.add_all([Note(shipment_idx=1, kind="전화"), Note(shipment_idx=1, kind="방문"), Note(shipment_idx=1, kind="방문")])
    db.commit()
    wanted = {"amount": ["sum"], "lines.qty": ["sum"], "notes.idx": ["count"], "notes.kind": ["count_distinct"]}
    both = nodes(db, ["status"], wanted)["완료"]
    assert both == (2, {"amount": {"sum": 3}, "lines.qty": {"sum": 21}, "notes.idx": {"count": 3}, "notes.kind": {"count_distinct": 2}})
    assert nodes(db, ["notes.kind"], {"amount": ["sum"], "lines.qty": ["sum"]}) == {
        "방문": (1, {"amount": {"sum": 1}, "lines.qty": {"sum": 10}}),
        "전화": (1, {"amount": {"sum": 1}, "lines.qty": {"sum": 10}}),
    }


def test_an_app_aggregation_gets_each_value_once(db: Session) -> None:
    wanted = {"amount": ["listed"], "lines.qty": ["listed"], "lines.parts.qty": ["listed"]}
    assert nodes(db, ["status"], wanted) == {
        "완료": (2, {"amount": {"listed": [1, 2]}, "lines.qty": {"listed": [1, 5, 6, 9]}, "lines.parts.qty": {"listed": [1, 1, 4, 9, 9]}}),
        "대기": (2, {"amount": {"listed": [3, 4]}, "lines.qty": {"listed": [3]}, "lines.parts.qty": {"listed": []}}),
    }


def test_a_column_of_the_order_read_from_the_line(db: Session) -> None:
    """목록 뒤의 하나만 연결된 행은 줄마다 한 번 더한다."""
    assert nodes(db, ["status"], {"lines.shipment.amount": ["sum"]})["완료"] == (2, {"lines.shipment.amount": {"sum": 6}})


def test_inner_levels_keep_the_rule(db: Session) -> None:
    wanted = {"amount": ["sum"], "lines.qty": ["sum"]}
    steps = ["status", "lines.product"]
    assert nodes(db, steps, wanted)["완료"] == (2, {"amount": {"sum": 3}, "lines.qty": {"sum": 21}})
    assert nodes(db, steps, wanted, path=(("status", "완료"),)) == {
        "의자": (2, {"amount": {"sum": 3}, "lines.qty": {"sum": 12}}),
        "책상": (1, {"amount": {"sum": 1}, "lines.qty": {"sum": 9}}),
    }


def test_a_filter_on_the_list_chooses_the_lines_that_are_added(db: Session) -> None:
    """묶기와 피벗의 합이 같다. 집계를 더해도 건수는 묶지 않은 표에 나오는 주문의 수다."""
    chairs = filters(("lines.product", "equals", "의자"))
    assert nodes(db, ["status"], {"amount": ["sum"], "lines.qty": ["sum"]}, **chairs) == {
        "완료": (2, {"amount": {"sum": 3}, "lines.qty": {"sum": 12}})
    }
    assert facts(db, ["status"], ["amount", "lines.qty"], request=request(**chairs)) == {("완료",): [3, 12]}

    # 1번은 의자와 9개짜리 책상이 따로 있다 — 표에는 나오지만 둘 다 맞는 줄은 없다
    both = filters(("lines.product", "equals", "의자"), ("lines.qty", "greaterThan", 8))
    assert [row.idx for row in SHIPMENTS.run(db, request(**both)).data] == [1]
    assert nodes(db, ["status"], {"amount": ["sum"]}, **both) == {"완료": (1, {"amount": {"sum": 1}})}
    assert nodes(db, ["status"], {"amount": ["sum"], "lines.qty": ["sum", "listed"]}, **both) == {
        "완료": (1, {"amount": {"sum": 1}, "lines.qty": {"sum": None, "listed": []}})
    }


def test_a_filter_on_the_inner_list_chooses_lines_too(db: Session) -> None:
    """다리가 든 줄은 의자 1 · 5 · 6 이다."""
    legs = filters(("lines.parts.code", "equals", "다리"))
    wanted = {"lines.qty": ["sum"], "lines.parts.qty": ["sum"]}
    assert nodes(db, ["status"], wanted, **legs) == {"완료": (2, {"lines.qty": {"sum": 12}, "lines.parts.qty": {"sum": 14}})}
    assert nodes(db, ["lines.product"], wanted, **legs) == {"의자": (2, {"lines.qty": {"sum": 12}, "lines.parts.qty": {"sum": 14}})}


def test_one_aggregation_does_not_change_another(db: Session) -> None:
    """목록마다 제 줄만 고른다 — 다른 목록이나 안쪽 목록의 값을 함께 물어도 합이 그대로다."""
    db.add_all([Note(shipment_idx=1, kind="전화"), Note(shipment_idx=1, kind="방문")])
    db.commit()
    apart = filters(("lines.product", "equals", "의자"), ("lines.qty", "greaterThan", 8))  # 1번의 서로 다른 줄
    for beside in ({}, {"lines.qty": ["sum"]}, {"lines.parts.qty": ["sum"]}):
        assert nodes(db, ["status"], {"notes.idx": ["count"], **beside}, **apart)["완료"][1]["notes.idx"] == {"count": 2}

    inner = filters(("lines.parts.code", "equals", "다리"), ("lines.parts.qty", "lessThan", 2))  # 1번은 같은 줄의 서로 다른 부품
    for beside in ({}, {"lines.parts.qty": ["sum"]}):
        assert nodes(db, ["status"], {"lines.qty": ["sum"], **beside}, **inner)["완료"][1]["lines.qty"] == {"sum": 6}


@pytest.mark.parametrize("key", ["buyer.balance", "buyer", "lines", "lines.parts"])
def test_what_cannot_be_added_is_400(db: Session, key: str) -> None:
    """하나만 연결된 행의 값과 관계 자체는 집계하지 않는다 — 전에는 말없이 빠졌다."""
    for grouping in (["status"], []):
        with pytest.raises(HTTPException) as error:
            SHIPMENTS.run(db, request(grouping=grouping, aggregation={key: ["sum"]}))
        assert (error.value.status_code, error.value.detail) == (400, f"집계할 수 없는 열 — '{key}'")


def test_a_closed_line_column_cannot_be_added(db: Session) -> None:
    table = TableQuery(select(Shipment), request=fields(Shipment, "*", "lines.product"))
    with pytest.raises(HTTPException) as error:
        table.run(db, request(grouping=["status"], aggregation={"lines.qty": ["sum"]}))
    assert (error.value.status_code, "허용되지 않은" in error.value.detail) == (400, True)


def test_an_opened_group_shows_each_order_once(db: Session, statements: List[str]) -> None:
    def opened(value: str, offset: int = 0, limit: int = 10, **more):
        path = {"path": [{"key": "lines.product", "value": value}], "offset": offset, "limit": limit}
        page = SHIPMENTS.run(db, request(grouping=["lines.product"], groupExpansion=path, **more))
        return [row.idx for row in page.data], page.meta.total_count

    assert opened("의자") == ([2, 1], 2)
    assert opened("의자", offset=1, limit=1) == ([1], 2)
    assert opened("의자", sorting=[{"id": "buyer.name", "desc": False}, {"id": "amount", "desc": False}]) == ([1, 2], 2)
    assert opened("의자", **filters(("lines.qty", "greaterThan", 5))) == ([2], 1)  # 같은 줄이 의자이고 5개를 넘는다
    assert opened("의자", aggregation={"lines.qty": ["sum"]}) == ([2, 1], 2)
    assert opened("없음") == ([], 0)

    named = {"virtualColumns": {"who": {"expr": "{buyer.name}/{amount}", "type": "string"}}}
    path = {"path": [{"key": "lines.product", "value": "의자"}], "offset": 0, "limit": 10}
    page = SHIPMENTS.run(db, request(grouping=["lines.product"], groupExpansion=path, **named))
    assert [row["who"] for row in response_to_json(page)["data"]] == ["가람/2", "가람/1"]


def test_no_list_no_change_and_no_more_statements(db: Session, statements: List[str]) -> None:
    statements.clear()
    nodes(db, ["buyer.name"], {"amount": ["sum"]})
    facts(db, ["status"], ["amount"], subtotals=True)
    assert not any("row_number" in statement for statement in statements)
    statements.clear()
    nodes(db, ["lines.product"], {"amount": ["sum"], "lines.qty": ["sum"], "lines.parts.qty": ["sum"]})
    assert len(statements) == 1


# ── 피벗 ──────────────────────────────


@pytest.mark.parametrize(
    "agg, chairs, shelf", [("SUM", 3, 3), ("AVG", 1.5, 3), ("COUNT", 2, 1), ("COUNT_DISTINCT", 2, 1), ("MIN", 1, 3), ("MAX", 2, 3)]
)
def test_a_pivot_by_a_line_column_adds_each_order_once(db: Session, agg: str, chairs: float, shelf: float) -> None:
    found = facts(db, ["lines.product"], ["amount"], agg=agg)
    assert (found[("의자",)], found[("선반",)]) == ([chairs], [shelf])


def test_a_line_value_beside_an_order_value(db: Session) -> None:
    """상태별 금액이 3 인데 하위 수량을 값에 더하면 6 이 됐다."""
    assert facts(db, ["status"], ["amount"]) == {("완료",): [3], ("대기",): [7]}
    found = facts(db, ["status"], ["amount", "lines.qty", "lines.parts.qty"])
    assert found == {("완료",): [3, 21, 24], ("대기",): [7, 3, 0]}
    assert pivot(db, ["status"], ["amount", "lines.qty"]).total_source_rows == 4


def test_a_line_value_does_not_choose_the_orders_of_a_pivot(db: Session) -> None:
    """두 필터를 서로 다른 줄이 맞춘 주문은 표에도 묶기에도 나온다 — 피벗의 값에 줄의 수량을 더해도 빠지지 않는다."""
    apart = request(**filters(("lines.product", "equals", "의자"), ("lines.qty", "greaterThan", 8)))
    assert facts(db, ["status"], ["amount"], request=apart) == {("완료",): [1]}
    assert facts(db, ["status"], ["amount", "lines.qty"], request=apart) == {("완료",): [1, 0]}
    assert facts(db, ["lines.product"], ["amount"], request=apart) == {}  # 축이면 그 줄이 둘 다 맞아야 한다


def test_a_pivot_keeps_a_matching_order_without_lines(db: Session) -> None:
    """4번은 줄이 없고 상태로 맞는다. 줄이 없는 것은 상품이 빈 줄이 아니다."""
    either = request(**filters(("status|lines.product", "equals", "대기")))
    assert facts(db, ["lines.product"], ["amount"], request=either) == {("선반",): [3], (None,): [4]}
    assert facts(db, ["status"], ["amount", "lines.qty"], request=either) == {("대기",): [7, 3]}
    assert facts(db, ["lines.product"], ["amount"], request=request(**filters(("lines.product", "isEmpty", True)))) == {}


@pytest.mark.parametrize("rows, values", [(["lines.parts"], ["amount"]), (["status"], ["lines.shipment"])])
def test_a_relation_is_not_a_column_of_a_pivot(db: Session, rows: List[str], values: List[str]) -> None:
    """목록 안의 관계 이름을 축에 쓰면 이은 조건의 참 · 거짓으로 묶고, 두 표를 조건 없이 곱했다."""
    spec = PivotSpec.model_validate({"axes": [[{"source": path} for path in rows], []], "values": [{"source": path, "agg": "COUNT"} for path in values]})
    with pytest.raises(HTTPException) as error:
        SHIPMENTS.pivot(db, spec)
    assert (error.value.status_code, "피벗 스펙이 없는 컬럼" in error.value.detail) == (400, True)


def test_every_subtotal_counts_the_order_again_from_the_source(db: Session) -> None:
    """칸을 더하면 1번 주문이 의자와 책상에 한 번씩 들어간다 — 소계는 축을 접은 뒤에 한 번만 센다."""
    result = pivot(db, ["status"], ["amount", "lines.qty"], columns=["lines.product"], subtotals=True)
    found = {
        tuple(fact.dim_values.items()): tuple(fact.values.values()) for fact in result.facts
    }
    status, product = "status", "lines.product"
    assert found == {
        ((status, "대기"), (product, "선반")): (3, 3),
        ((status, "대기"), (product, None)): (4, 0),
        ((status, "완료"), (product, "의자")): (3, 12),
        ((status, "완료"), (product, "책상")): (1, 9),
        ((status, "대기"),): (7, 3),
        ((status, "완료"),): (3, 21),
        ((product, "선반"),): (3, 3),
        ((product, "의자"),): (3, 12),
        ((product, "책상"),): (1, 9),
        ((product, None),): (4, 0),
        (): (10, 24),
    }


def test_a_page_of_rows_and_its_totals(db: Session) -> None:
    """쪽의 소계는 그 쪽의 행만 센다 — 1번 주문은 의자 줄이 먼저여도 책상 쪽에 들어간다."""
    paged = {"group_pagination": {"enabled": True, "page": 3, "page_size": 1}, "subtotals": True}
    result = pivot(db, ["lines.product"], ["amount"], columns=["status"], **paged)
    assert result.total_row_groups == 4  # 선반 · 의자 · 책상 · 줄 없음
    assert [(tuple(fact.dim_values.values()), fact.values["amount@@SUM"]) for fact in result.facts] == [
        (("책상", "완료"), 1), (("책상",), 1), (("완료",), 1), ((), 1),
    ]


def test_a_page_is_chosen_by_the_order_value_once(db: Session) -> None:
    """금액 합의 내림차순 — 줄마다 더하면 의자가 5 로 맨 앞에 온다."""
    first = {"group_pagination": {"enabled": True, "page": 1, "page_size": 1}, "sort": {"value": "amount", "agg": "SUM", "direction": "desc"}}
    assert facts(db, ["lines.product"], ["amount"], **first) == {(None,): [4]}


def test_rows_are_sorted_by_the_order_value_once_without_pages(db: Session) -> None:
    """1번 주문(금액 1)은 의자 칸과 책상 칸에 모두 있다 — 칸을 더하면 2 여서 2번 주문과 같아졌다."""
    sort = {"value": "amount", "agg": "SUM", "direction": "desc"}
    found = facts(db, ["amount"], ["amount"], columns=["lines.product"], sort=sort)
    assert list(dict.fromkeys(amount for amount, _ in found)) == [4, 3, 2, 1]


@pytest.mark.parametrize("direction", ["asc", "desc"])
@pytest.mark.parametrize("columns", [[], ["lines.product"]])
def test_an_average_of_only_nulls_is_last_unlike_a_real_zero(db: Session, columns: List[str], direction: str) -> None:
    """대기 주문에는 구매자가 없어 평균도 없다. 완료의 평균은 실제 0 이다. 칸에 싣는 값은 둘 다 0 이다."""
    for buyer in db.exec(select(Buyer)):
        buyer.balance = 0
    db.commit()
    sort = {"value": "buyer.balance", "agg": "AVG", "direction": direction}
    args = (db, ["status"], ["buyer.balance"], columns, "AVG")
    whole = facts(*args, sort=sort)
    assert set(map(tuple, whole.values())) == {(0,)}
    pages = [facts(*args, sort=sort, group_pagination={"enabled": True, "page": page, "page_size": 1}) for page in (1, 2)]
    for found in (whole, pages[0] | pages[1]):
        assert list(dict.fromkeys(status for status, *_ in found)) == ["완료", "대기"]


def test_a_page_sorted_by_one_line_column(db: Session) -> None:
    """책상 열로 정렬하면 완료가 앞이다 — 1번 주문의 첫 줄은 의자다."""
    paged = {
        "group_pagination": {"enabled": True, "page": 1, "page_size": 1},
        "sort": {"value": "amount", "agg": "SUM", "column": {"lines.product": "책상"}, "direction": "desc"},
    }
    assert set(facts(db, ["status"], ["amount"], columns=["lines.product"], **paged)) == {("완료", "의자"), ("완료", "책상")}
