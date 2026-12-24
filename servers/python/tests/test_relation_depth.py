"""관계 필터는 목록 안의 목록에도 걸린다 — 한 그룹의 조건은 그 목록의 같은 행 하나가 모두 만족해야 한다."""

from typing import List

import pytest
from sqlmodel import Session, select

from kokotable_server import HTTPException, QueryBuilder, TableLimits, TableQuery

from .lists import Line, Part, Shipment, filters, request, shipments_db  # noqa: F401  shipments_db 는 fixture `db` 다

PATHS = ["lines.*", "lines.parts.code", "lines.parts.qty", "buyer.name"]
SHIPMENTS = TableQuery(Shipment, extra_paths=PATHS)


def groups(*wanted) -> dict:
    """그룹마다 `(열, 연산자, 값)` 의 목록."""
    return {"groups": [{"conditions": [dict(zip(("column", "operator", "value"), c)) for c in group]} for group in wanted]}


def found(session: Session, *wanted, table: TableQuery = SHIPMENTS, **more) -> List[int]:
    page = table.run(session, request(**filters(*wanted)), **more)
    ids = sorted(row.idx for row in page.data)
    assert page.meta.total_count == len(ids)
    return ids


LEG = ("code", "equals", "다리")
MANY = ("qty", "greaterThan", 8)


def test_one_part_meets_every_condition(db: Session) -> None:
    """1번에도 다리와 8개를 넘는 부품이 있지만 서로 다른 부품이다."""
    assert found(db, ("lines.parts", "hasAny", groups([LEG, MANY]))) == [2]
    assert found(db, ("lines.parts.code", "equals", "다리"), ("lines.parts.qty", "greaterThan", 8)) == [1, 2]


def test_groups_may_be_met_by_different_parts(db: Session) -> None:
    either = groups([LEG, MANY], [("code", "equals", "상판")])
    assert found(db, ("lines.parts", "hasAny", either)) == [1, 2]
    assert found(db, ("lines.parts", "hasAll", either)) == []
    # 다리와 상판은 다른 줄에 있다
    assert found(db, ("lines.parts", "hasAll", groups([LEG], [("code", "equals", "상판")]))) == [1]


def test_the_filter_on_the_outer_list_keeps_its_meaning(db: Session) -> None:
    """줄에 건 필터는 같은 줄을 묻고, 부품으로 건너가는 조건은 저마다 다른 부품이 맞아도 된다."""
    chair = ("product", "equals", "의자")
    nail_and_leg = [("parts.code", "equals", "다리"), ("parts.code", "equals", "못")]
    assert found(db, ("lines", "hasAny", groups([chair, *nail_and_leg]))) == [1]
    assert found(db, ("lines", "hasAny", groups([("product", "equals", "책상"), nail_and_leg[0]]))) == []


def test_no_part_in_any_line(db: Session) -> None:
    """3번의 부품은 지워졌거나 지운 줄에 있다. 4번은 줄이 없다."""
    assert found(db, ("lines.parts", "hasNotChild", None)) == [3, 4]
    assert found(db, ("lines.parts", "hasChild", None)) == [1, 2]
    assert found(db, ("lines.parts", "hasAny", {"groups": []})) == [1, 2]
    assert found(db, ("lines", "hasNotChild", None)) == [4]


def test_a_deleted_line_hides_its_parts(db: Session) -> None:
    board = ("lines.parts", "hasAny", groups([("code", "equals", "판")]))
    assert found(db, board) == []
    assert found(db, board, load_deleted=True) == [3]


@pytest.mark.parametrize("with_deleted, expected", [(False, []), ([Line], [3]), ([Part], []), (True, [3])])
def test_marks_open_one_list_at_a_time(db: Session, with_deleted, expected) -> None:
    body = request(**filters(("lines.parts", "hasAny", groups([("code", "equals", "판")]))))
    builder = QueryBuilder(select(Shipment), request=body, with_deleted=with_deleted, allowed_paths=["*", *PATHS])
    assert [row.idx for row in builder.apply_table_request().execute(db).rows] == expected


def test_the_filter_chooses_orders_in_a_grouped_table_too(db: Session) -> None:
    """줄로 묶어도 관계 필터는 주문을 고른다 — 묶지 않은 표에 나온 주문의 줄이 모두 보인다."""
    top = ("lines.parts", "hasAny", groups([("code", "equals", "상판")]))
    nodes = SHIPMENTS.run(db, request(grouping=["lines.product"], **filters(top))).groups.nodes
    assert [node.group_value for node in nodes] == ["의자", "책상"]
    assert found(db, top) == [1]


def test_the_list_may_stand_behind_the_same_table(db: Session) -> None:
    """줄 → 주문 → 줄 → 부품. 안쪽의 줄은 바깥의 줄과 다른 행이다."""
    table = TableQuery(Line, extra_paths=["shipment.lines.parts.code"])
    ids = {row.product for row in table.run(db, request(**filters(("shipment.lines.parts", "hasAny", groups([("code", "equals", "상판")]))))).data}
    assert ids == {"의자", "책상"}


@pytest.mark.parametrize("operator", ["hasAny", "hasAll"])
def test_every_column_needs_its_full_path(db: Session, operator: str) -> None:
    """부품의 `qty` 를 열지 않은 표는, 줄의 `qty` 가 열려 있어도 400 이다."""
    closed = TableQuery(Shipment, extra_paths=["lines.*", "lines.parts.code"])
    assert found(db, ("lines.parts", operator, groups([LEG])), table=closed) == [1, 2]
    with pytest.raises(HTTPException) as error:
        found(db, ("lines.parts", operator, groups([LEG, MANY])), table=closed)
    assert (error.value.status_code, "lines.parts.qty" in error.value.detail) == (400, True)
    with pytest.raises(HTTPException) as error:
        found(db, ("lines.parts", operator, groups([LEG])), table=TableQuery(Shipment, extra_paths=["lines.*"]))
    assert (error.value.status_code, "lines.parts" in error.value.detail) == (400, True)


def test_each_level_counts_as_a_lookup(db: Session) -> None:
    table = TableQuery(Shipment, extra_paths=PATHS, limits=TableLimits(max_relation_lookups=5))
    both = groups([LEG], [MANY])
    assert found(db, ("lines.parts", "hasAny", both), ("buyer.name", "equals", "가람"), table=table) == [1, 2]
    with pytest.raises(HTTPException) as error:
        found(db, ("lines.parts", "hasAll", both), table=table)
    assert "6개, 최대 5" in error.value.detail


def test_a_quantity_needs_a_quantity_column(db: Session) -> None:
    """줄의 수량 열은 `quantity` 가 아니라 `qty` 다 — 수량 조건을 말없이 빼지 않는다. 있는지만 물으면 필요 없다."""
    value = {"relation": "lines", "terms": [{"target_idx": 1, "quantity": 99}]}
    table = TableQuery(Shipment, extra_paths=["lines.*"])
    with pytest.raises(HTTPException) as error:
        table.run(db, request(**filters(("lines", "linearContains", value))))
    assert (error.value.status_code, "lines.quantity" in error.value.detail) == (400, True)
    assert [row.idx for row in table.run(db, request(**filters(("lines", "linearExists", value)))).data] == [1]
    named = {**value, "quantity_field": "qty"}
    assert table.run(db, request(**filters(("lines", "linearContains", named)))).data == []
