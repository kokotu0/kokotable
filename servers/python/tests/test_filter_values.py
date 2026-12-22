"""빈 값과 논리식의 의미를 SQL과 메모리 SQLite에서 확인한다."""

import pytest
from sqlmodel import Session, col, select

from koko_table_server.query.filters.list import ListFilter
from koko_table_server.query.filters.text import TextFilter

from .models import Article, Order


def sql(expr):
    return str(expr.compile(compile_kwargs={"literal_binds": True}))


@pytest.mark.parametrize("operator, null_test", [("inArray", "IS NULL"), ("notInArray", "IS NOT NULL")])
def test_empty_list_value(operator, null_test):
    enum_sql = sql(ListFilter().apply(col(Order.status), operator, ["EMPTY"]))
    text_sql = sql(ListFilter().apply(col(Article.body), operator, ["EMPTY"]))
    assert null_test in enum_sql and "''" not in enum_sql
    assert null_test in text_sql and "''" in text_sql


def test_empty_list_with_enum_label(session):
    condition = ListFilter().apply(col(Order.status), "inArray", ["EMPTY", "완료"])
    assert "IS NULL" in sql(condition) and "''" not in sql(condition)
    assert session.exec(select(Order.idx).where(condition, Order.deleted == False).order_by(Order.idx)).all() == [1, 2, 4]


def test_empty_list_includes_blank_text(session):
    session.add_all([Article(title="test", body=body) for body in (None, "", "값")])
    condition = ListFilter().apply(col(Article.body), "inArray", ["EMPTY"])
    assert set(session.exec(select(Article.body).where(condition, Article.title == "test"))) == {None, ""}


@pytest.mark.parametrize("operator, value, equivalent", [
    ("contains", None, ""), ("contains", 123, "123"), ("contains", {"a": 1}, "{'a': 1}"),
    ("empty", "가 ∨ 나", None), ("notEmpty", "가 ∧ ¬나", None),
    ("fuzzy", "가∨나", "가 ∨ 나"), ("contains", "¬ 나", "¬나"), ("contains", "¬\ufeff나", "¬나"),
])
def test_equivalent_text_values(operator, value, equivalent):
    def compiled(term):
        return sql(TextFilter().apply(col(Article.title), operator, term))

    assert compiled(value) == compiled(equivalent)


@pytest.mark.parametrize("operator, value, expected", [
    ("fuzzy", "가 나 ∨ 다", {"가나", "다"}),
    ("contains", "가 ∧ 나", {"가나", "나가"}),
    ("contains", "¬나", {"가", "다"}),
    ("contains", "가 ∨ ¬나", {"가", "가나", "나가", "다"}),
    ("contains", "가 ∧ ¬나", {"가"}),
    ("contains", "가 ∨ 나 ∨ ¬다", {"가", "나", "가나", "나가"}),
    ("startsWith", "가 ∨ 다", {"가", "가나", "다"}),
    ("equals", "가 ∨ 나", {"가", "나"}),
])
def test_text_logic(session: Session, operator, value, expected):
    session.add_all([Article(title=title, body="text") for title in ("가", "나", "가나", "나가", "다")])
    condition = TextFilter().apply(col(Article.title), operator, value)
    assert set(session.exec(select(Article.title).where(condition, Article.body == "text"))) == expected
