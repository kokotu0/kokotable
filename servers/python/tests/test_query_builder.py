"""빌더는 조건 · 조인 · 차례를 모았다가 행 · 건수 · 그룹 · 피벗의 문장을 마지막에 한 번 만든다."""

from datetime import date
from typing import Annotated, Iterator, List, Optional

import pytest
import sqlalchemy
from sqlalchemy import Column, Label, event, func
from sqlalchemy import Boolean as SaBoolean
from sqlalchemy.orm import aliased
from sqlalchemy.pool import StaticPool
from sqlmodel import Relationship, Session, SQLModel, create_engine, select, union_all

from kokotable_server import Deleted, Field, HTTPException, TableQuery, TableRequest, response_to_json
from kokotable_server.pivot import PivotBuilder, PivotSpec
from kokotable_server.query import QueryBuilder
from kokotable_server.query.scope import PathPolicy
from kokotable_server.sqlite_compat import register_sqlite_functions

from .fields import fields

EVERY_PATH = PathPolicy(frozenset(), allow_all=True)


class Vendor(SQLModel, table=True):
    __tablename__ = "kts_qb_vendor"

    idx: Optional[int] = Field(default=None, primary_key=True)
    name: str
    grade: str = "일반"
    deleted: bool = Field(default=False, deleted=True)


class Bill(SQLModel, table=True):
    """기본 키가 `idx` 가 아니다."""

    __tablename__ = "kts_qb_bill"

    number: Optional[int] = Field(default=None, primary_key=True)
    amount: int
    region: str = "서울"
    at: date = date(2026, 2, 1)
    vendor_idx: Optional[int] = Field(default=None, foreign_key="kts_qb_vendor.idx")
    deleted: bool = Field(default=False, deleted=True)

    vendor: Optional[Vendor] = Relationship()
    lines: List["BillLine"] = Relationship(back_populates="bill")


class BillLine(SQLModel, table=True):
    """표시한 필드의 이름과 DB 의 열 이름이 다르다."""

    __tablename__ = "kts_qb_line"

    idx: Optional[int] = Field(default=None, primary_key=True)
    bill_number: int = Field(foreign_key="kts_qb_bill.number")
    name: str
    count: int = 1
    gone: Annotated[bool, Deleted] = Field(default=False, sa_column=Column("is_removed", SaBoolean, nullable=False))

    bill: Optional[Bill] = Relationship(back_populates="lines")
    parts: List["BillPart"] = Relationship()
    price: Optional["Price"] = Relationship(
        sa_relationship_kwargs={"primaryjoin": "foreign(BillLine.name) == Price.name", "viewonly": True, "uselist": False}
    )


class Place(SQLModel, table=True):
    """자기 자신을 가리킨다. 거래처는 외래 키만 있고 관계가 없다."""

    __tablename__ = "kts_qb_place"

    idx: Optional[int] = Field(default=None, primary_key=True)
    name: str
    parent_idx: Optional[int] = Field(default=None, foreign_key="kts_qb_place.idx")
    vendor_idx: Optional[int] = Field(default=None, foreign_key="kts_qb_vendor.idx")
    deleted: bool = Field(default=False, deleted=True)

    parent: Optional["Place"] = Relationship(
        back_populates="children", sa_relationship_kwargs={"remote_side": "Place.idx"}
    )
    children: List["Place"] = Relationship(back_populates="parent")


class Price(SQLModel, table=True):
    """이름이 유일하지 않다 — 줄은 이름으로 단가를 찾는다."""

    __tablename__ = "kts_qb_price"

    idx: Optional[int] = Field(default=None, primary_key=True)
    name: str
    won: int


class BillPart(SQLModel, table=True):
    __tablename__ = "kts_qb_part"

    idx: Optional[int] = Field(default=None, primary_key=True)
    line_idx: int = Field(foreign_key="kts_qb_line.idx")
    code: str
    deleted: bool = Field(default=False, deleted=True)


@pytest.fixture
def db() -> Iterator[Session]:
    """1 서울 책상(다리, 지운 상판) · 2 서울 지운 의자 · 3 부산 책상과 의자, 거래처가 지워짐 · 4 지운 문서."""
    engine = register_sqlite_functions(
        create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    )
    tables = [model.__table__ for model in (Vendor, Bill, BillLine, BillPart, Place, Price)]
    SQLModel.metadata.create_all(engine, tables=tables)
    with Session(engine) as session:
        session.add_all([Vendor(idx=1, name="가람", grade="VIP"), Vendor(idx=2, name="나래", deleted=True)])
        session.add_all(
            [
                Bill(number=1, amount=30, vendor_idx=1),
                Bill(number=2, amount=10),
                Bill(number=3, amount=20, region="부산", vendor_idx=2),
                Bill(number=4, amount=99, vendor_idx=1, deleted=True),
                BillLine(idx=1, bill_number=1, name="책상", count=2),
                BillLine(idx=2, bill_number=2, name="의자", count=5, gone=True),
                BillLine(idx=3, bill_number=3, name="책상", count=1),
                BillLine(idx=4, bill_number=3, name="의자", count=4),
                BillPart(line_idx=1, code="다리"),
                BillPart(line_idx=1, code="상판", deleted=True),
            ]
        )
        session.commit()
        session.expunge_all()
        yield session


@pytest.fixture
def statements(db: Session) -> Iterator[List[str]]:
    seen: List[str] = []

    def record(_conn, _cursor, statement, *_rest) -> None:
        seen.append(statement)

    event.listen(db.get_bind(), "before_cursor_execute", record)
    yield seen
    event.remove(db.get_bind(), "before_cursor_execute", record)


def request(**payload) -> TableRequest:
    return TableRequest.model_validate({"pagination": {"pageIndex": 0, "pageSize": 1000}, **payload})


def sent(response) -> List[dict]:
    """클라이언트가 받는 행."""
    return response_to_json(response)["data"]


def filtered(**filters) -> dict:
    """`filtered(amount=("equals", 10))` → 요청의 필터 두 칸."""
    return {
        "columnFilters": [{"id": path.replace("__", "."), "value": value} for path, (_, value) in filters.items()],
        "columnFilterFns": {path.replace("__", "."): operator for path, (operator, _) in filters.items()},
    }


class BillRow(SQLModel):
    number: int
    amount: int


FLAT = TableQuery(select(Bill), request=fields(Bill, "*", "vendor.name", "vendor.grade"), response=BillRow)
DOUBLE = {"twice": {"expr": "{amount} * 2", "type": "number"}}


# ──────────────────────────────────────────────────────────────────────────────
# SQL 의 수와 모양
# ──────────────────────────────────────────────────────────────────────────────


def test_a_formula_column_adds_no_statement(db: Session, statements: List[str]) -> None:
    """식 열의 값은 행과 함께 읽는다 — 전에는 500행마다 한 번씩 더 읽었다."""
    db.add_all(Bill(number=number, amount=number) for number in range(10, 1010))
    db.commit()
    statements.clear()
    page = request(pagination={"pageIndex": 0, "pageSize": 2000})
    assert len(FLAT.run(db, page).data) == 1003
    assert len(statements) == 2

    statements.clear()
    page.virtualColumns = request(virtualColumns=DOUBLE).virtualColumns
    page_of_rows = FLAT.run(db, page)
    assert len(statements) == 2
    assert all(row["twice"] == row["amount"] * 2 for row in sent(page_of_rows))


def test_formula_value_is_the_filtered_value_and_reads_a_linked_row(db: Session) -> None:
    formulas = {"day": {"expr": "EXTRACT('day', {at})", "type": "number"}, "who": {"expr": "[{vendor.name}]", "type": "string"}}
    rows = sent(FLAT.run(db, request(virtualColumns=formulas, **filtered(day=("equals", 1), who=("contains", "가람")))))
    assert [(row["number"], row["day"], row["who"]) for row in rows] == [(1, 1, "[가람]")]


def test_formula_values_of_an_opened_group(db: Session, statements: List[str]) -> None:
    opened = {"path": [{"key": "amount", "value": 10}], "offset": 0, "limit": 5}
    statements.clear()
    page = FLAT.run(db, request(virtualColumns=DOUBLE, grouping=["amount"], groupExpansion=opened))
    assert len(statements) == 2
    assert [(row["number"], row["twice"]) for row in sent(page)] == [(2, 20)]


def test_count_joins_only_what_the_conditions_read(db: Session, statements: List[str]) -> None:
    by_vendor = [{"id": "vendor.name", "desc": False}]

    def count_sql(expected: int, **fields) -> str:
        statements.clear()
        assert FLAT.run(db, request(sorting=by_vendor, **fields)).meta.total_count == expected
        assert "JOIN kts_qb_vendor" in statements[1]
        return statements[0]

    assert "JOIN" not in count_sql(3) and "ORDER BY" not in statements[0]
    assert "JOIN kts_qb_vendor" in count_sql(1, **filtered(vendor__grade=("equals", "VIP")))
    assert "JOIN kts_qb_vendor" in count_sql(1, globalFilter="가람")
    vendor = {"who": {"expr": "{vendor.name}", "type": "string"}}
    assert "JOIN kts_qb_vendor" in count_sql(1, virtualColumns=vendor, **filtered(who=("contains", "가람")))


def test_count_keeps_the_join_that_leads_to_the_one_it_reads(db: Session) -> None:
    table = TableQuery(select(BillLine), request=fields(BillLine, "bill.vendor.grade"))
    page = table.run(db, request(**filtered(bill__vendor__grade=("equals", "VIP"))))
    assert (page.meta.total_count, [line.idx for line in page.data]) == (1, [1])


def test_search_keeps_rows_without_the_linked_row(db: Session) -> None:
    db.add_all([Place(idx=1, name="창고"), Place(idx=2, name="매장", vendor_idx=1)])
    db.commit()
    for word, expected in (("창고", 1), ("가람", 2)):
        found = QueryBuilder(select(Place), request=request(globalFilter=word), allowed_paths=EVERY_PATH).apply_global_filter()
        result = found.execute(db)
        assert (result.total_count, [place.idx for place in result.rows]) == (1, [expected])


def test_groups_without_the_other_steps_skip_deleted_rows(db: Session) -> None:
    """앱이 `apply_table_request` 를 거치지 않고 묶기만 해도 지운 문서는 세지 않는다."""
    nodes = QueryBuilder(Bill, request=request(grouping=["region"])).apply_grouping().execute(db).groups.nodes
    assert {node.group_value: node.count for node in nodes} == {"부산": 1, "서울": 2}


def test_count_keeps_the_join_that_repeats_rows(db: Session) -> None:
    """줄로 묶어 펼친 그룹은 줄마다 한 행이다 — 그 조인을 빼면 건수가 행보다 적어진다."""
    db.add(BillLine(bill_number=3, name="의자"))
    db.commit()
    table = TableQuery(select(Bill), request=fields(Bill, "number", "lines.name"), response=BillRow)
    opened = {"path": [{"key": "lines.name", "value": "의자"}], "offset": 0, "limit": 10}
    page = table.run(db, request(grouping=["lines.name"], groupExpansion=opened, sorting=[{"id": "number", "desc": False}]))
    assert page.meta.total_count == len(page.data)


def test_count_keeps_a_link_that_finds_two_rows(db: Session) -> None:
    """하나만 연결된 관계도 기본 키로 잇지 않으면 행이 겹친다 — 빼고 세면 마지막 쪽을 볼 수 없다."""
    db.add_all([Price(name="책상", won=100), Price(name="책상", won=120)])
    db.commit()
    table = TableQuery(select(BillLine), request=fields(BillLine, "price.won"))
    page = table.run(db, request(sorting=[{"id": "price.won", "desc": False}]))
    assert page.meta.total_count == len(page.data) == 5


# ──────────────────────────────────────────────────────────────────────────────
# 앱이 빌더를 직접 만지는 자리
# ──────────────────────────────────────────────────────────────────────────────


def test_an_app_may_replace_the_statement(db: Session) -> None:
    by_vendor = [{"id": "vendor.name", "desc": False}, {"id": "amount", "desc": True}]
    sorted_page = request(sorting=by_vendor, pagination={"pageIndex": 0, "pageSize": 1})
    before = QueryBuilder(Bill, request=sorted_page, session=db, allowed_paths=EVERY_PATH)
    before.query = before.query.where(Bill.region == "서울")
    before.apply_table_request()
    after = QueryBuilder(Bill, request=sorted_page, session=db, allowed_paths=EVERY_PATH).apply_table_request()
    after.query = after.query.where(Bill.region == "서울")
    written = str(after.query)
    after.query = after.query
    assert str(after.query) == written  # 받은 문장에 든 조인 · 조건 · 차례 · 쪽을 다시 얹지 않는다
    for builder in (before, after):
        result = builder.execute(db)
        assert (result.total_count, [row.number for row in result.rows]) == (2, [1])


def test_an_app_may_replace_the_count(db: Session) -> None:
    builder = FLAT._builder(None)
    builder.get_row_count_query = lambda: select(func.count()).select_from(builder.query.order_by(None).subquery())
    assert builder.execute(db).total_count == 3
    builder.row_count_query = select(func.count()).select_from(Bill)
    assert builder.execute(db).total_count == 4


def test_formula_values_of_rows_read_by_the_app(db: Session) -> None:
    page = {"sorting": [{"id": "number", "desc": True}], "pagination": {"pageIndex": 0, "pageSize": 1}}
    builder = FLAT._builder(request(virtualColumns=DOUBLE, **page))
    rows = db.exec(builder.build()).all()
    assert [row.number for row in rows] == [3]
    assert builder.virtual_row_values(db, rows) == [{"twice": 40}]


def test_a_formula_on_a_subquery_table_keeps_whole_rows(db: Session) -> None:
    """번역기가 열 `name` 대신 서브쿼리 자신의 이름을 읽어 상수가 된다 — 그 값을 행에 실으면 행이 첫 열만 남았다."""
    table = TableQuery(select(Vendor.idx, Vendor.name))
    formula = {"odd": {"expr": "{name} - 5", "type": "number"}}
    rows = table.run(db, request(virtualColumns=formula, sorting=[{"id": "idx", "desc": False}]), with_deleted=True).data
    assert [(row.idx, row.name) for row in rows] == [(1, "가람"), (2, "나래")]


# ──────────────────────────────────────────────────────────────────────────────
# 앱이 쓴 `select` 를 바탕으로
# ──────────────────────────────────────────────────────────────────────────────


def built(statement, *, where=None, with_deleted=False, **fields) -> QueryBuilder:
    builder = QueryBuilder(
        statement, request=request(**fields), where=where, with_deleted=with_deleted, allowed_paths=EVERY_PATH
    )
    return builder.apply_table_request()


def numbers(db: Session, builder: QueryBuilder) -> List[int]:
    result = builder.execute(db)
    assert result.total_count == len(result.rows)
    return [row.number for row in result.rows]


def test_select_keeps_its_condition_and_order(db: Session) -> None:
    bills = select(Bill).where(Bill.region == "서울")
    assert numbers(db, built(bills)) == [2, 1]  # 정렬이 없으면 기본 키의 내림차순
    assert numbers(db, built(bills.order_by(Bill.amount.desc()))) == [1, 2]
    by_vendor = select(Bill).order_by(Bill.amount)
    assert numbers(db, built(by_vendor, sorting=[{"id": "region", "desc": False}])) == [3, 2, 1]


def test_the_select_of_sqlalchemy_gives_the_same_rows(db: Session) -> None:
    """앱은 `select` 를 sqlmodel 에서도 sqlalchemy 에서도 가져온다."""
    opened = {"path": [{"key": "region", "value": "서울"}], "offset": 0, "limit": 5}
    assert numbers(db, built(sqlalchemy.select(Bill))) == [3, 2, 1]
    assert numbers(db, built(sqlalchemy.select(Bill), grouping=["region"], groupExpansion=opened)) == [2, 1]


def test_the_order_of_the_select_does_not_count_deleted_lines(db: Session) -> None:
    db.add(BillLine(bill_number=2, name="지운 책상", gone=True))
    db.commit()
    assert numbers(db, built(select(Bill).order_by(LINES.desc()))) == [3, 1, 2]
    assert numbers(db, built(select(Bill).order_by(LINES.desc()), with_deleted=[BillLine])) == [3, 2, 1]


def test_marks_decide_what_is_deleted(db: Session) -> None:
    bill = built(select(Bill), **filtered(number=("equals", 1))).execute(db).rows[0]
    assert [(line.name, [part.code for part in line.parts]) for line in bill.lines] == [("책상", ["다리"])]
    assert numbers(db, built(select(Bill), **filtered(lines=("hasChild", True)))) == [3, 1]
    assert numbers(db, built(select(Bill), **filtered(lines__name=("equals", "의자")))) == [3]
    # 하나만 연결된 거래처는 지워졌어도 보인다
    assert numbers(db, built(select(Bill), **filtered(vendor__name=("equals", "나래")))) == [3]


def test_with_deleted_opens_every_model_or_the_named_ones(db: Session) -> None:
    lines = filtered(lines=("hasChild", True))
    assert numbers(db, built(select(Bill), with_deleted=True)) == [4, 3, 2, 1]
    assert numbers(db, built(select(Bill), with_deleted=[Bill])) == [4, 3, 2, 1]
    assert numbers(db, built(select(Bill), with_deleted=[BillLine])) == [3, 2, 1]
    assert numbers(db, built(select(Bill), with_deleted=[BillLine], **lines)) == [3, 2, 1]
    db.expunge_all()
    opened = built(select(Bill), with_deleted=[BillPart], **filtered(number=("equals", 1))).execute(db).rows[0]
    assert [part.code for part in opened.lines[0].parts] == ["다리", "상판"]


@pytest.mark.parametrize(
    "condition, with_deleted, expected",
    [
        (Bill.lines.any(BillLine.name == "의자"), False, [3]),
        (Bill.lines.any(BillLine.name == "의자"), [BillLine], [3, 2]),
        (~Bill.lines.any(), False, [2]),
        (Bill.lines.any(BillLine.parts.any(BillPart.code == "상판")), False, []),
        (Bill.number.in_(select(BillLine.bill_number).where(BillLine.count > 3)), False, [3]),
        (Bill.number.in_(select(BillLine.bill_number).join(BillPart).where(BillPart.code == "상판")), False, []),
        (Bill.vendor.has(Vendor.name == "나래"), False, [3]),
    ],
)
def test_the_app_condition_skips_deleted_lines_everywhere(db: Session, condition, with_deleted, expected) -> None:
    """앱이 쓴 조건도 행 · 건수 · 그룹 · 피벗에서 같은 줄을 본다 — `where=` 로 주든 `select` 안에 적든."""
    for statement, where in ((select(Bill), condition), (select(Bill).where(condition), None)):
        options = {"where": where, "with_deleted": with_deleted}
        assert numbers(db, built(statement, **options)) == expected
        grouped = built(statement, **options, grouping=["region"], pagination={"pageIndex": 0, "pageSize": 10})
        assert sum(node.count for node in grouped.execute(db).groups.nodes) == len(expected)
        source = select(built(statement, **options).source(["region"]))
        spec = PivotSpec.model_validate({"axes": [[], []], "values": [{"source": "amount", "agg": "COUNT"}]})
        assert PivotBuilder(db).from_query(source).pivot(spec).execute_long().total_source_rows == len(expected)


def test_a_line_under_another_name_is_a_live_line_too(db: Session) -> None:
    line = aliased(BillLine)
    assert numbers(db, built(select(Bill).where(Bill.lines.of_type(line).any(line.name == "의자")))) == [3]


def test_a_model_that_points_to_itself(db: Session) -> None:
    """하위는 한 층만 미리 읽고 지운 것을 빼지만, 하나뿐인 상위는 지워졌어도 보인다."""
    db.add_all([Place(idx=1, name="창고", deleted=True), Place(idx=2, name="1층", parent_idx=1)])
    db.flush()
    db.add_all([Place(idx=3, name="선반", parent_idx=2), Place(idx=4, name="지운 선반", parent_idx=2, deleted=True)])
    db.commit()
    db.expunge_all()

    def places(statement, **fields) -> list:
        return built(statement, **fields).execute(db).rows

    assert [(row.idx, [child.idx for child in row.children]) for row in places(select(Place))] == [(3, []), (2, [3])]
    assert [row.idx for row in places(select(Place), **filtered(children=("hasChild", True)))] == [2]
    assert [row.idx for row in places(select(Place), **filtered(parent__name=("equals", "창고")))] == [2]
    assert [row.idx for row in places(select(Place).where(Place.parent.has(Place.name == "창고")))] == [2]


def test_a_joined_line_is_a_live_line(db: Session) -> None:
    joined = select(Bill).join(BillLine).where(BillLine.name == "의자")
    assert numbers(db, built(joined)) == [3]
    left = select(Bill).join(BillLine, isouter=True).where(Bill.number == 2)
    assert numbers(db, built(left)) == [2]


LINES = select(func.count(BillLine.idx)).where(BillLine.bill_number == Bill.number).correlate(Bill).scalar_subquery()


def test_a_labelled_column_is_a_column_of_the_table(db: Session) -> None:
    counted = select(Bill, LINES.label("lines_count")).order_by("lines_count")
    result = built(counted).execute(db)
    assert [(row.number, value) for row, value in zip(result.rows, result.values)] == [
        (2, {"lines_count": 0}),
        (1, {"lines_count": 1}),
        (3, {"lines_count": 2}),
    ]
    assert numbers(db, built(counted, **filtered(lines_count=("greaterThanOrEqualTo", 1)))) == [1, 3]
    assert numbers(db, built(counted, sorting=[{"id": "lines_count", "desc": True}])) == [3, 1, 2]
    nodes = built(counted, grouping=["region"], aggregation={"lines_count": ["sum"]}).execute(db).groups.nodes
    assert {node.group_value: node.aggregates["lines_count"]["sum"] for node in nodes} == {"부산": 2, "서울": 1}
    assert "lines_count" in built(counted).source([]).c
    with_formula = built(counted, virtualColumns={"twice": {"expr": "{amount} * 2", "type": "number"}}).execute(db)
    assert with_formula.values[0] == {"lines_count": 0, "twice": 20}
    closed = QueryBuilder(counted, request=request(**filtered(lines_count=("equals", 2)))).apply_table_request()
    assert numbers(db, closed) == [3]  # 앱이 고른 열이라 경로를 따로 열지 않아도 된다
    with pytest.raises(HTTPException, match="lines_count"):
        built(counted, virtualColumns={"lines_count": {"expr": "{amount}", "type": "number"}})


def test_a_labelled_column_of_a_joined_alias(db: Session) -> None:
    """바탕과 라벨과 `where` 가 같은 별칭을 가리킨다 — 하나라도 다른 별칭이 되면 행이 곱해진다."""
    vendor = aliased(Vendor)
    named = select(Bill, vendor.name.label("vendor_name")).join(Bill.vendor.of_type(vendor)).order_by(vendor.name)
    assert numbers(db, built(named)) == [1, 3]
    assert numbers(db, built(named, where=vendor.grade == "VIP", **filtered(vendor__name=("isEmpty", False)))) == [1]


def test_a_joined_subquery_stays_the_one_the_app_wrote(db: Session) -> None:
    """라벨 · 차례 · `where` 가 FROM 의 서브쿼리를 가리킨다 — 사본으로 바꾸면 SQLAlchemy 가 조인할 곳을 못 정한다."""
    sums = select(BillLine.bill_number, func.sum(BillLine.count).label("total")).group_by(BillLine.bill_number).subquery()
    summed = select(Bill, sums.c.total.label("total")).join(sums, sums.c.bill_number == Bill.number)
    result = built(summed.order_by(sums.c.total), where=sums.c.total < 5).execute(db)
    assert [(row.number, value) for row, value in zip(result.rows, result.values)] == [(1, {"total": 2})]
    big = aliased(BillLine, select(BillLine).where(BillLine.count > 3, BillLine.gone == False).subquery())  # noqa: E712
    named = select(Bill, big.name.label("big")).join(big, big.bill_number == Bill.number)
    assert numbers(db, built(named, where=big.count < 9)) == [3]


@pytest.mark.parametrize(
    "statement",
    [
        select(Bill.region, func.sum(Bill.amount).label("total")).where(Bill.number < 4).group_by(Bill.region),
        union_all(
            select(Bill.region, Bill.amount.label("total")).where(Bill.region == "부산"),
            select(Bill.region, func.sum(Bill.amount)).where(Bill.region == "서울", Bill.number < 4).group_by(Bill.region),
        ),
    ],
)
def test_any_other_select_is_a_table_of_its_columns(db: Session, statement) -> None:
    builder = built(statement, sorting=[{"id": "total", "desc": True}], **filtered(total=("greaterThan", 5)))
    result = builder.execute(db)
    assert [(row.region, row.total) for row in result.rows] == [("서울", 40), ("부산", 20)]
    assert result.total_count == 2
    with pytest.raises(HTTPException):
        built(statement, **filtered(amount=("equals", 1)))


def test_a_select_of_one_column_gives_rows(db: Session) -> None:
    rows = built(select(Bill.region).distinct(), sorting=[{"id": "region", "desc": False}]).execute(db).rows
    assert [row.region for row in rows] == ["부산", "서울"]


@pytest.mark.parametrize(
    "statement, message",
    [
        (select(Bill).limit(3), "limit"),
        (select(Bill).offset(3), "offset"),
        (select(Bill).distinct(), "distinct"),
        (select(Bill).group_by(Bill.region), "group_by"),
        (select(Bill, Vendor.name.label("region")).join(Vendor), "region"),
        (select(Bill, Label(None, func.now())), "label"),
    ],
)
def test_a_select_that_cannot_be_paged_or_named_is_an_error(statement, message: str) -> None:
    with pytest.raises(ValueError, match=message):
        QueryBuilder(statement)
