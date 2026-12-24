"""Path authorization, soft delete on traversed relations, scope, limits, LIKE escaping.

Security regressions: before the path policy, a client could name *any* mapped column of the
model or of any model reachable through relationships - a response model without
``password_hash`` did not stop ``grouping: ["author.password_hash"]`` from returning the hashes
as ``group_value``, or ``aggregation: {"secret_note": ["max"]}`` from returning the notes.

The boundary is **the part of the model you hand the engine**: a response model (or a narrower
projection), a selectable, or an explicit ``allowed_paths``/``extra_paths`` list.

Own models (``kts_sec_*``) and own SQLite engine - the shared seed in ``conftest`` stays untouched.
"""

# No `from __future__ import annotations` here: SQLModel has to see the relationship annotations
# as real types, not strings.
import enum
import json
from datetime import datetime
from typing import Any, Iterator, List, Optional

import pytest
from pydantic import BaseModel, NaiveDatetime
from pydantic import Field as ResponseField
from sqlalchemy import create_engine, func
from sqlalchemy.pool import StaticPool
from sqlmodel import Relationship, Session, SQLModel, select

from kokotable_server import (
    ALLOW_ALL_PATHS,
    Field,
    HTTPException,
    QueryBuilder,
    TableLimits,
    TableQuery,
    TableRequest,
)
from kokotable_server.pivot.types import AggFunc, ColumnSpec, PivotSpec, ValueSpec
from kokotable_server.request import PAGE_SIZE_ALL, SourceRequest
from kokotable_server.sqlite_compat import register_sqlite_functions


class SecRank(enum.Enum):
    """Stored by name ("SENIOR"), sent to the client by value ("senior")."""

    SENIOR = "senior"
    JUNIOR = "junior"


class SecTenant(SQLModel, table=True):
    __tablename__ = "kts_sec_tenant"

    idx: Optional[int] = Field(default=None, primary_key=True)
    name: str
    users: List["SecUser"] = Relationship(back_populates="tenant")


class SecUser(SQLModel, table=True):
    __tablename__ = "kts_sec_user"

    idx: Optional[int] = Field(default=None, primary_key=True)
    tenant_idx: int = Field(foreign_key="kts_sec_tenant.idx")
    email: str
    password_hash: str
    deleted: bool = Field(default=False, deleted=True)
    rank: Optional[SecRank] = None
    manager_idx: Optional[int] = Field(default=None, foreign_key="kts_sec_user.idx")
    tenant: Optional[SecTenant] = Relationship(back_populates="users")
    posts: List["SecPost"] = Relationship(back_populates="author")
    reports: List["SecUser"] = Relationship()


class SecPost(SQLModel, table=True):
    __tablename__ = "kts_sec_post"

    idx: Optional[int] = Field(default=None, primary_key=True)
    tenant_idx: int = Field(foreign_key="kts_sec_tenant.idx")
    author_idx: int = Field(foreign_key="kts_sec_user.idx")
    title: str
    secret_note: str = ""
    published_at: Optional[NaiveDatetime] = None
    deleted: bool = Field(default=False, deleted=True)
    author: Optional[SecUser] = Relationship(back_populates="posts")
    comments: List["SecComment"] = Relationship(back_populates="post")
    summary: Optional["SecSummary"] = Relationship(sa_relationship_kwargs={"uselist": False})

    @property
    def note_length(self) -> int:
        return len(self.secret_note)


class SecSummary(SQLModel, table=True):
    __tablename__ = "kts_sec_summary"

    post_idx: int = Field(primary_key=True, foreign_key="kts_sec_post.idx")
    text: str


class SecComment(SQLModel, table=True):
    __tablename__ = "kts_sec_comment"

    idx: Optional[int] = Field(default=None, primary_key=True)
    post_idx: int = Field(foreign_key="kts_sec_post.idx")
    body: str
    internal_note: str = Field(default="", exclude=True)
    deleted: bool = Field(default=False, deleted=True)
    post: Optional[SecPost] = Relationship(back_populates="comments")


class SecShift(SQLModel, table=True):
    """Two hidden columns carry the very names the server once gave to grouped expressions."""

    __tablename__ = "kts_sec_shift"

    idx: Optional[int] = Field(default=None, primary_key=True)
    post_idx: int = Field(foreign_key="kts_sec_post.idx")
    at: NaiveDatetime
    at__by: int = 900
    post__title: str = "hidden"
    post: Optional[SecPost] = Relationship()


class AuthorOut(BaseModel):
    model_config = {"from_attributes": True}

    idx: int
    email: str


class CommentOut(BaseModel):
    model_config = {"from_attributes": True}

    idx: int
    body: str


class PostOut(BaseModel):
    model_config = {"from_attributes": True, "extra": "allow"}

    idx: int
    title: str
    author_idx: int
    author: Optional[AuthorOut] = None
    comments: List[CommentOut] = []


class PostTitleOnly(BaseModel):
    """A narrower projection of the same table - only these fields may be named."""

    model_config = {"from_attributes": True, "extra": "allow"}

    idx: int
    title: str


class AuthorHiding(BaseModel):
    model_config = {"from_attributes": True}

    idx: int
    password_hash: str = ResponseField(exclude=True)


class PostHiding(BaseModel):
    """The server reads these fields, the client never gets them (`exclude=True`)."""

    model_config = {"from_attributes": True}

    idx: int
    title: str
    secret_note: str = ResponseField(exclude=True)
    note_length: int = ResponseField(exclude=True)
    author: Optional[AuthorHiding] = None


class AliasedAuthor(BaseModel):
    """The same author under a response-only name - `password_hash` stays excluded inside it."""

    model_config = {"from_attributes": True, "extra": "allow"}

    idx: int
    writer: Optional[AuthorHiding] = ResponseField(default=None, validation_alias="author")
    remarks: List[SecComment] = ResponseField(default=[], validation_alias="comments")


class ShiftOut(BaseModel):
    model_config = {"from_attributes": True}

    idx: int
    at: NaiveDatetime
    post: Optional[PostTitleOnly] = None


POSTS = TableQuery(SecPost, PostOut, relationship_deleted_columns={"comments": "deleted"})


@pytest.fixture()
def db() -> Iterator[Session]:
    """Tenant A: alice (live), gone (soft-deleted). Tenant B: bob.

    Posts 1-3 are live, post 4 is soft-deleted. Post 1 has a live and a deleted comment,
    post 3 only a deleted one. Titles carry LIKE metacharacters on purpose.
    """
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    register_sqlite_functions(engine)
    SQLModel.metadata.create_all(engine)
    with Session(engine) as session:
        session.add_all([SecTenant(idx=1, name="A"), SecTenant(idx=2, name="B")])
        session.add_all(
            [
                SecUser(idx=1, tenant_idx=1, email="alice@a", password_hash="$2b$alicehash"),
                SecUser(idx=2, tenant_idx=2, email="bob@b", password_hash="$2b$bobhash"),
                SecUser(idx=3, tenant_idx=1, email="gone@a", password_hash="$2b$gonehash", deleted=True),
            ]
        )
        session.add_all(
            [
                SecPost(
                    idx=1,
                    tenant_idx=1,
                    author_idx=1,
                    title="100% 진짜",
                    secret_note="internal-1",
                    published_at=datetime(2026, 1, 10),
                ),
                SecPost(
                    idx=2,
                    tenant_idx=2,
                    author_idx=2,
                    title="a_b 제목",
                    secret_note="internal-2",
                    published_at=datetime(2026, 2, 1),
                ),
                SecPost(idx=3, tenant_idx=1, author_idx=3, title="orphan", secret_note="internal-3"),
                SecPost(idx=4, tenant_idx=1, author_idx=1, title="deleted post", deleted=True),
            ]
        )
        session.add_all(
            [
                SecComment(idx=1, post_idx=1, body="hello", internal_note="x1"),
                SecComment(idx=2, post_idx=1, body="removed", internal_note="x2", deleted=True),
                SecComment(idx=3, post_idx=2, body="hey", internal_note="x3"),
                SecComment(idx=4, post_idx=3, body="gone-only", internal_note="x4", deleted=True),
            ]
        )
        session.commit()
        yield session


def req(**payload: Any) -> TableRequest:
    return TableRequest.model_validate(payload)


def flt(path: str, value: Any, fn: str = "equals", **extra: Any) -> TableRequest:
    return req(columnFilters=[{"id": path, "value": value}], columnFilterFns={path: fn}, **extra)


def idxs(response) -> List[int]:
    return sorted(row.idx for row in response.data)


def rejected(table: TableQuery, session: Session, request: TableRequest) -> str:
    with pytest.raises(HTTPException) as exc:
        table.run(session, request)
    assert exc.value.status_code == 400, exc.value.detail
    return str(exc.value.detail)


# ──────────────────────────────────────────────────────────────────────────────
# 기본 경계 = 응답 모델 — 응답에 없는 컬럼·관계로는 어떤 방법으로도 닿지 않는다
# ──────────────────────────────────────────────────────────────────────────────

FORBIDDEN_REQUESTS = {
    "filter on a root column outside the response": flt("secret_note", "internal", "startsWith"),
    "filter through a relationship": flt("author.password_hash", "$2b$a", "startsWith"),
    "filter on a deeper relationship": flt("author.tenant.name", "A"),
    "any-of filter with one forbidden path": flt("title|secret_note", "internal", "contains"),
    "sort": req(sorting=[{"id": "secret_note", "desc": False}]),
    "sort key": req(sorting=[{"id": "title", "desc": False, "key": "secret_note"}]),
    "group": req(grouping=["author.password_hash"]),
    "group expansion path": req(
        grouping=["title"], groupExpansion={"path": [{"key": "secret_note", "value": "internal-1"}]}
    ),
    "aggregate": req(grouping=["title"], aggregation={"secret_note": ["max"]}),
    "virtual column template": req(virtualColumns={"x": {"expr": "{author.password_hash}", "type": "string"}}),
    "virtual column on a root column": req(virtualColumns={"x": {"expr": "{secret_note}", "type": "string"}}),
    "virtual column arithmetic": req(virtualColumns={"x": {"expr": "{tenant_idx} * 1", "type": "number"}}),
    "relation filter condition": flt(
        "comments",
        {"groups": [{"conditions": [{"column": "internal_note", "operator": "equals", "value": "x1"}]}]},
        "hasAny",
    ),
    "linear filter target": flt(
        "x",
        {"relation": "comments", "mode": "exists", "terms": [{"target_idx": 1}], "target_fk": "internal_note"},
        "linearExists",
    ),
    "dunder path": flt("__class__", "x"),
    "dunder inside a template": req(virtualColumns={"x": {"expr": "{author.__class__}", "type": "string"}}),
    "non-column class attribute": req(sorting=[{"id": "metadata", "desc": False}]),
}


@pytest.mark.parametrize("case", sorted(FORBIDDEN_REQUESTS))
def test_paths_outside_the_response_model_are_400(db: Session, case: str) -> None:
    detail = rejected(POSTS, db, FORBIDDEN_REQUESTS[case])
    assert "허용되지 않은 컬럼 경로" in detail


EXCLUDED_FIELD_REQUESTS = {
    "filter": flt("secret_note", "internal-1"),
    "filter through a relationship": flt("author.password_hash", "$2b$a", "startsWith"),
    "sort": req(sorting=[{"id": "secret_note", "desc": False}]),
    "group": req(grouping=["secret_note"]),
    "aggregate": req(grouping=["title"], aggregation={"secret_note": ["max"]}),
    "formula": req(virtualColumns={"x": {"expr": "{secret_note}", "type": "string"}}),
    "formula on a response-only field": req(virtualColumns={"x": {"expr": "{note_length} * 1", "type": "number"}}),
    "formula behind an alias of the same name": req(
        virtualColumns={
            "note_length": {"expr": "{title}", "type": "string"},
            "a": {"expr": "{note_length} * 1", "type": "number"},
        }
    ),
}


@pytest.mark.parametrize("case", sorted(EXCLUDED_FIELD_REQUESTS))
def test_fields_excluded_from_the_response_are_400(db: Session, case: str) -> None:
    """`Field(exclude=True)` keeps a field out of `data` - naming it must not bring the value back."""
    assert "허용되지 않" in rejected(TableQuery(SecPost, PostHiding), db, EXCLUDED_FIELD_REQUESTS[case])


def test_excluded_fields_are_not_searched_and_open_with_extra_paths(db: Session) -> None:
    assert TableQuery(SecPost, PostHiding).run(db, req(globalFilter="internal")).data == []
    opened = TableQuery(SecPost, PostHiding, extra_paths=["secret_note"])
    assert idxs(opened.run(db, EXCLUDED_FIELD_REQUESTS["filter"])) == [1]
    # without a response model the rows are the table's own - `internal_note` is excluded there
    rejected(TableQuery(SecComment), db, flt("internal_note", "x1"))
    assert idxs(TableQuery(SecComment).run(db, flt("body", "hello"))) == [1]


@pytest.mark.parametrize("field, shown, hidden", [("writer", "'idx': 1", "alicehash"), ("remarks", "hello", "x1")])
def test_a_formula_over_a_nested_response_leaves_its_excluded_fields_out(db: Session, field, shown, hidden) -> None:
    request = flt("idx", 1, virtualColumns={"x": {"expr": f"[{{{field}}}]", "type": "string"}})
    text = TableQuery(SecPost, AliasedAuthor).run(db, request).data[0].x
    assert shown in text and hidden not in text


def test_a_group_never_reads_a_hidden_column_named_like_its_label(db: Session) -> None:
    db.add(SecShift(post_idx=1, at=datetime(2026, 3, 1, 9)))
    db.commit()
    shifts = TableQuery(SecShift, ShiftOut)
    grouping = {"grouping": ["at", "post.title"], "groupingTransforms": {"at": "date"}}

    def groups(*path: Any) -> list:
        items = [{"key": key, "value": value} for key, value in zip(grouping["grouping"], path)]
        expansion = {"path": items, "offset": 0, "limit": 10}
        return shifts.run(db, req(**grouping, groupExpansion=expansion, aggregation={"at": ["count"]})).groups.nodes

    assert [(node.group_key, node.group_value, node.aggregates) for node in groups()] == [("at", "2026-03-01", {})]
    assert [(node.group_key, node.group_value) for node in groups("2026-03-01")] == [("post.title", "100% 진짜")]


def test_vc_alias_cannot_shadow_a_forbidden_physical_column(db: Session) -> None:
    """The group subquery carries physical columns first - an alias named like one would
    otherwise make ``aggregation`` pick the physical column up."""
    request = req(
        virtualColumns={"secret_note": {"expr": "{title}", "type": "string"}},
        grouping=["title"],
        aggregation={"secret_note": ["max"]},
    )
    assert "secret_note" in rejected(POSTS, db, request)


def test_vc_alias_with_a_dot_is_not_a_bypass(db: Session) -> None:
    request = req(
        virtualColumns={"author.password_hash": {"expr": "{title}", "type": "string"}},
        grouping=["author.password_hash"],
    )
    rejected(POSTS, db, request)


def test_global_filter_does_not_search_columns_outside_the_boundary(db: Session) -> None:
    """Auto-discovery used to search every text column, FK targets included - an oracle."""
    assert POSTS.run(db, req(globalFilter="alicehash")).data == []
    assert POSTS.run(db, req(globalFilter="internal")).data == []
    assert idxs(POSTS.run(db, req(globalFilter="orphan"))) == [3]  # title is in the response
    assert idxs(POSTS.run(db, req(globalFilter="alice@a"))) == [1]  # author.email is in the response


def test_global_filter_fields_narrow_auto_discovery_within_the_boundary(db: Session) -> None:
    """`globalFilterFields` 는 자동 탐색 경계(N:1 대상 포함)와 겹치는 칸만 — 허용 밖 이름은 오류 없이 버린다."""
    only_title = POSTS.run(db, req(globalFilter="alice@a", globalFilterFields=["title"]))
    assert only_title.data == []
    assert only_title.meta.globalFilterFields == ["title"]

    author = POSTS.run(db, req(globalFilter="alice@a", globalFilterFields=["author.email", "title"]))
    assert idxs(author) == [1]
    assert author.meta.globalFilterFields == ["author.email", "title"]

    # 숨은 열(password_hash · secret_note)을 이름 대도 검색어로 떠볼 수 없다
    hidden = POSTS.run(db, req(globalFilter="alicehash", globalFilterFields=["author.password_hash", "secret_note"]))
    assert hidden.meta.globalFilterFields == []
    assert (hidden.data, hidden.meta.total_count) == ([], 0)  # 본 칸이 없으면 맞는 행도 없다

    # 목록이 없으면 옛 응답 그대로 — meta 에 키가 없다
    assert "globalFilterFields" not in POSTS.run(db, req(globalFilter="orphan")).meta.model_dump()
    # 검색어가 없으면 아무것도 보지 않았으므로 돌려주지 않는다
    assert POSTS.run(db, req(globalFilterFields=["title"])).meta.globalFilterFields is None


def test_unknown_and_forbidden_paths_get_the_same_answer(db: Session) -> None:
    """No existence oracle, and no physical column list in the message."""
    unknown = rejected(POSTS, db, flt("nope", "x"))
    forbidden = rejected(POSTS, db, flt("secret_note", "x"))
    assert unknown.replace("nope", "?") == forbidden.replace("secret_note", "?")
    for detail in (
        unknown,
        forbidden,
        rejected(POSTS, db, req(virtualColumns={"x": {"expr": "{nope}", "type": "string"}})),
    ):
        assert "password_hash" not in detail and "tenant_idx" not in detail and "internal_note" not in detail


@pytest.mark.parametrize(
    "operation",
    [req(grouping=["author"]), req(grouping=["title"], groupExpansion={"path": [{"key": "author", "value": 1}]})],
)
def test_a_relation_is_not_a_group_column(db: Session, operation: TableRequest) -> None:
    """펼침 경로의 관계 이름은 말없이 버려져, 펼치지 않은 그룹의 모든 행이 나왔다."""
    assert "author: 관계 자체로는 그룹할 수 없다 — 관계 대상의 컬럼을 고른다" in rejected(POSTS, db, operation)


def test_pivot_spec_sources_are_checked_too(db: Session) -> None:
    spec = PivotSpec(
        axes=([ColumnSpec(source="author.password_hash")], [ColumnSpec(source="title")]),
        values=[ValueSpec(agg=AggFunc.COUNT, source="idx")],
    )
    with pytest.raises(HTTPException) as exc:
        POSTS.pivot(db, spec)
    assert exc.value.status_code == 400


def test_paths_inside_the_response_model_work(db: Session) -> None:
    assert idxs(POSTS.run(db, flt("author.email", "alice@a"))) == [1]
    groups = POSTS.run(db, req(grouping=["author.email"])).groups.nodes
    assert {n.group_value for n in groups} == {"alice@a", "bob@b", "gone@a"}
    value = {"groups": [{"conditions": [{"column": "body", "operator": "contains", "value": "he"}]}]}
    assert idxs(POSTS.run(db, flt("comments", value, "hasAny"))) == [1, 2]
    label = {"label": {"expr": "[{idx}]{author.email}", "type": "string"}}
    rows = POSTS.run(db, req(virtualColumns=label)).data
    assert {row.model_dump()["label"] for row in rows} == {"[1]alice@a", "[2]bob@b", "[3]gone@a"}
    # the alias is a column of its own: group axis and aggregate target, without any aggregation request
    nodes = POSTS.run(db, req(virtualColumns=label, grouping=["label"])).groups.nodes
    assert {n.group_value for n in nodes} == {"[1]alice@a", "[2]bob@b", "[3]gone@a"}
    nodes = POSTS.run(
        db, req(virtualColumns=label, grouping=["author_idx"], aggregation={"label": ["max"]})
    ).groups.nodes
    assert {n.aggregates["label"]["max"] for n in nodes} == {"[1]alice@a", "[2]bob@b", "[3]gone@a"}
    # ... and a pivot axis (the pivot source request carries no aggregation)
    spec = PivotSpec(
        axes=([ColumnSpec(source="label")], [ColumnSpec(source="author_idx")]),
        values=[ValueSpec(agg=AggFunc.COUNT, source="idx")],
    )
    result = POSTS.pivot(db, spec, SourceRequest(virtualColumns=label))
    assert {fact.dim_values["label"] for fact in result.facts} == {"[1]alice@a", "[2]bob@b", "[3]gone@a"}


# ──────────────────────────────────────────────────────────────────────────────
# 경계를 넓히는 방법 — extra_paths · allowed_paths(`rel.*`) · ALLOW_ALL_PATHS
# ──────────────────────────────────────────────────────────────────────────────


def test_extra_paths_open_exactly_what_they_name(db: Session) -> None:
    table = TableQuery(SecPost, PostOut, extra_paths=["secret_note", "author.password_hash"])
    assert idxs(table.run(db, flt("secret_note", "internal-1"))) == [1]
    nodes = table.run(db, req(grouping=["author.password_hash"])).groups.nodes
    assert {n.group_value for n in nodes} == {"$2b$alicehash", "$2b$bobhash", "$2b$gonehash"}
    rejected(table, db, flt("author.tenant.name", "A"))  # still closed


def test_allow_all_paths_restores_the_old_behaviour(db: Session) -> None:
    table = TableQuery(SecPost, PostOut, allowed_paths=ALLOW_ALL_PATHS)
    nodes = table.run(db, req(grouping=["author.tenant.name"])).groups.nodes
    assert {n.group_value for n in nodes} == {"A", "B"}
    # depth and private segments stay closed even then
    assert "너무 깊다" in rejected(table, db, flt("author.posts.author.posts.title", "x"))
    rejected(table, db, flt("__class__", "x"))


def test_bad_declarations_fail_at_declaration_time() -> None:
    with pytest.raises(ValueError, match="해석되지 않는다"):
        TableQuery(SecPost, PostOut, extra_paths=["nope"])
    with pytest.raises(ValueError, match="관계 경로가 아니다"):
        TableQuery(SecPost, PostOut, allowed_paths=["title.*"])
    with pytest.raises(ValueError, match="global_filter_columns"):
        TableQuery(SecPost, PostOut, global_filter_columns=["secret_note"])
    with pytest.raises(TypeError):
        TableQuery(SecPost, PostOut, allowed_paths="title")


# ──────────────────────────────────────────────────────────────────────────────
# "넘겨준 부분이 곧 클라이언트가 파싱할 수 있는 범위" — selectable · 좁은 projection · rel.*
# ──────────────────────────────────────────────────────────────────────────────


def test_selectable_source_defaults_to_its_own_columns(db: Session) -> None:
    """Zero config: every column of the selectable, and nothing beyond it."""
    sub = (
        select(SecPost.author_idx.label("author_idx"), func.count(SecPost.idx).label("posts"))
        .where(SecPost.deleted == False)  # noqa: E712
        .group_by(SecPost.author_idx)
        .subquery("posts_by_author")
    )
    table = TableQuery.from_selectable(sub)
    response = table.run(
        db,
        req(
            columnFilters=[{"id": "posts", "value": 1}],
            columnFilterFns={"posts": "greaterThanOrEqualTo"},
            sorting=[{"id": "author_idx", "desc": False}],
        ),
    )
    assert [(row.author_idx, row.posts) for row in response.data] == [(1, 1), (2, 1), (3, 1)]
    nodes = table.run(db, req(grouping=["posts"], aggregation={"author_idx": ["count"]})).groups.nodes
    assert [(n.group_value, n.aggregates["author_idx"]["count"]) for n in nodes] == [(1, 3)]
    rejected(table, db, flt("secret_note", "x"))  # a column of the table, not of the selectable
    rejected(table, db, flt("author.email", "x"))

    # the bare builder, same default
    grouped = QueryBuilder.from_selectable(
        sub,
        request=req(grouping=["posts"], aggregation={"author_idx": ["max"]}, sorting=[{"id": "posts", "desc": True}]),
    ).apply_table_request()
    nodes = grouped.execute(db).groups.nodes
    assert [(n.group_value, n.aggregates["author_idx"]["max"]) for n in nodes] == [(1, 3)]
    with pytest.raises(HTTPException):
        QueryBuilder.from_selectable(sub, request=flt("title", "x")).apply_table_request()


def test_a_narrower_projection_is_the_boundary(db: Session) -> None:
    table = TableQuery(SecPost, PostTitleOnly)
    assert idxs(table.run(db, flt("title", "orphan"))) == [3]
    rejected(table, db, flt("author_idx", 1))  # in PostOut, not in this projection
    rejected(table, db, flt("author.email", "alice@a"))
    rejected(table, db, req(grouping=["author_idx"]))


def test_rel_star_opens_one_relation_subtree(db: Session) -> None:
    table = TableQuery(SecPost, PostTitleOnly, allowed_paths=["idx", "title", "comments.*"])
    value = {"groups": [{"conditions": [{"column": "internal_note", "operator": "equals", "value": "x3"}]}]}
    assert idxs(table.run(db, flt("comments", value, "hasAny"))) == [2]
    assert idxs(table.run(db, flt("comments.body", "hello"))) == [1]
    rejected(table, db, flt("author.email", "alice@a"))
    rejected(table, db, flt("comments.post.secret_note", "x"))  # `.*` is one level, not a subtree of subtrees


def test_no_response_model_means_root_columns_only(db: Session) -> None:
    table = TableQuery(SecPost)  # rows go out as-is, so every root column is already exposed
    assert idxs(table.run(db, flt("secret_note", "internal-1"))) == [1]
    rejected(table, db, flt("author.email", "alice@a"))
    rejected(table, db, flt("comments", True, "hasChild"))


def test_query_builder_without_table_query_uses_the_same_default(db: Session) -> None:
    builder = QueryBuilder(SecPost, request=flt("author.email", "alice@a")).apply_table_request(response_model=PostOut)
    assert [row.idx for row in builder.execute_query(db)] == [1]
    with pytest.raises(HTTPException):
        QueryBuilder(SecPost, request=flt("author.email", "alice@a")).apply_table_request()
    with pytest.raises(HTTPException):
        QueryBuilder(SecPost, request=flt("secret_note", "x")).apply_table_request(response_model=PostOut)


def test_aggregation_keys_are_checked_even_without_apply_table_request(db: Session) -> None:
    """`apply_grouping()` called directly still refuses an aggregate over a column outside the
    boundary - the group subquery carries every physical column."""
    builder = QueryBuilder(SecPost, request=req(grouping=["title"], aggregation={"secret_note": ["max"]}))
    builder.path_policy = TableQuery(SecPost, PostOut).path_policy
    with pytest.raises(HTTPException):
        builder.apply_grouping()


def test_keys_aggregation_always_skips_are_not_refused(db: Session) -> None:
    """`idx` / `deleted` are never aggregated - naming them is not an error (and leaks nothing)."""
    response = POSTS.run(db, req(grouping=["title"], aggregation={"deleted": ["count"], "idx": ["count"]}))
    assert all(node.aggregates == {} for node in response.groups.nodes)


def test_server_side_conditions_are_not_client_paths(db: Session) -> None:
    """add_column_filter / add_sorting are server code - soft delete itself goes through them."""
    builder = QueryBuilder(SecPost, request=req())
    builder.add_column_filter("secret_note", "equals", "internal-1").add_sorting("tenant_idx")
    builder.apply_table_request(response_model=PostOut)
    assert [row.idx for row in builder.execute_query(db)] == [1]


def test_reusing_a_request_object_does_not_leak_server_filters(db: Session) -> None:
    """The builder copies the request - the soft delete filter it adds must not come back as
    client input (and then be refused) on the second call with the same object."""
    request = req(sorting=[{"id": "idx", "desc": False}])
    assert idxs(POSTS.run(db, request)) == idxs(POSTS.run(db, request)) == [1, 2, 3]
    assert request.columnFilters == []


# ──────────────────────────────────────────────────────────────────────────────
# 지나가는 1:N 관계의 soft delete — 응답의 자식 목록과 같은 기준
# ──────────────────────────────────────────────────────────────────────────────


def test_filters_through_a_to_many_relation_skip_deleted_children(db: Session) -> None:
    assert POSTS.run(db, flt("comments.body", "removed")).data == []
    assert idxs(POSTS.run(db, flt("comments.body", "hello"))) == [1]
    assert POSTS.run(db, flt("comments.body", "gone-only")).data == []


def test_has_child_does_not_count_deleted_children(db: Session) -> None:
    assert idxs(POSTS.run(db, flt("comments", True, "hasChild"))) == [1, 2]
    assert idxs(POSTS.run(db, flt("comments", True, "hasNotChild"))) == [3]
    value = {"groups": [{"conditions": [{"column": "body", "operator": "equals", "value": "removed"}]}]}
    assert POSTS.run(db, flt("comments", value, "hasAny")).data == []


@pytest.mark.parametrize(
    ("model", "relation", "column", "value", "expected"),
    [
        (SecPost, "comments", "post.author.email", "alice@a", [1]),
        (SecTenant, "users", "posts.title", "a_b 제목", [2]),
        (SecTenant, "users", "posts.title", "deleted post", []),
    ],
)
def test_relation_condition_follows_every_hop(db: Session, model, relation, column, value, expected) -> None:
    """A condition that crosses more relations sees only connected, live rows - like the dotted path filter."""
    path = f"{relation}.{column}"
    table = TableQuery(model, extra_paths=[relation, path])
    groups = {"groups": [{"conditions": [{"column": column, "operator": "equals", "value": value}]}]}
    assert idxs(table.run(db, flt(path, value))) == expected
    assert idxs(table.run(db, flt(relation, groups, "hasAny"))) == expected


@pytest.mark.parametrize("operator", ["hasAny", "hasAll"])
def test_relation_filter_on_a_nested_relation(db: Session, operator: str) -> None:
    """The filter's own id may cross N:1 relations and lists. More on lists: test_relation_depth.py."""
    column = "comments.post.author.email"
    posts = TableQuery(SecPost, extra_paths=["author.posts", f"author.posts.{column}"], limits=TableLimits(max_path_depth=9))

    def matching(email: str) -> List[int]:
        groups = {"groups": [{"conditions": [{"column": column, "operator": "equals", "value": email}]}]}
        return idxs(posts.run(db, flt("author.posts", groups, operator)))

    assert (matching("alice@a"), matching("bob@b"), matching("gone@a")) == ([1], [2], [])
    tenants = TableQuery(SecTenant, extra_paths=["users.posts", "users.posts.title"])
    title = {"groups": [{"conditions": [{"column": "title", "operator": "contains", "value": "a_b"}]}]}
    assert idxs(tenants.run(db, flt("users.posts", title, operator))) == [2]


def test_relation_condition_reads_an_enum_like_the_dotted_filter(db: Session) -> None:
    db.get(SecUser, 1).rank = SecRank.SENIOR
    db.commit()
    table = TableQuery(SecPost, extra_paths=["comments", "comments.post.author.rank", "author.rank"])

    def condition(operator: str, value: str) -> TableRequest:
        groups = {"groups": [{"conditions": [{"column": "post.author.rank", "operator": operator, "value": value}]}]}
        return flt("comments", groups, "hasAny")

    assert idxs(table.run(db, flt("author.rank", "senior"))) == [1]
    assert idxs(table.run(db, condition("equals", "senior"))) == [1]
    assert idxs(table.run(db, condition("equals", "SENIOR"))) == [1]
    assert table.run(db, condition("notEquals", "senior")).data == []
    assert "SecRank" in rejected(table, db, condition("equals", "boss"))


def test_relation_condition_may_come_back_to_the_same_table(db: Session) -> None:
    """bob reports to alice: the author of a report's posts is bob, so alice's own email must not match."""
    db.get(SecUser, 2).manager_idx = 1
    db.commit()
    table = TableQuery(SecUser, extra_paths=["reports", "reports.posts.author.email"])

    def managers(email: str) -> List[int]:
        groups = {"groups": [{"conditions": [{"column": "posts.author.email", "operator": "equals", "value": email}]}]}
        return idxs(table.run(db, flt("reports", groups, "hasAny")))

    assert managers("bob@b") == [1]
    assert managers("alice@a") == []


def test_relation_conditions_across_one_to_one_share_a_lookup(db: Session) -> None:
    """Fifty conditions on the same author are one EXISTS - apart, PostgreSQL planned them for over a minute."""
    conditions = [{"column": "post.author.email", "operator": "contains", "value": "a"}] * 50
    comments = TableQuery(SecPost, extra_paths=["comments", "comments.post.author.email"])
    request = flt("comments", {"groups": [{"conditions": conditions}]}, "hasAny")
    builder = QueryBuilder(SecPost, request=request)
    builder.path_policy = comments.path_policy
    sql = str(builder.apply_table_request().query)
    assert sql.count("EXISTS") == 3  # comments, post, author
    assert idxs(comments.run(db, request)) == [1]

    # lists stay apart: a different post may satisfy each condition
    db.add(SecPost(idx=5, tenant_idx=1, author_idx=1, title="second"))
    db.commit()
    titles = [{"column": "posts.title", "operator": "equals", "value": title} for title in ("100% 진짜", "second")]
    tenants = TableQuery(SecTenant, extra_paths=["users", "users.posts.title"])
    assert idxs(tenants.run(db, flt("users", {"groups": [{"conditions": titles}]}, "hasAny"))) == [1]
    titles.append({"column": "posts.title", "operator": "equals", "value": "a_b 제목"})  # bob's post, not alice's
    assert tenants.run(db, flt("users", {"groups": [{"conditions": titles}]}, "hasAny")).data == []


def test_relation_condition_reads_a_missing_row_as_empty(db: Session) -> None:
    """No summary row means the text is empty, as in the client."""
    db.add(SecSummary(post_idx=1, text="short"))
    db.commit()
    table = TableQuery(SecUser, extra_paths=["posts", "posts.summary.text"])

    def authors(empty: bool) -> List[int]:
        groups = {"groups": [{"conditions": [{"column": "summary.text", "operator": "isNull", "value": empty}]}]}
        return idxs(table.run(db, flt("posts", groups, "hasAny")))

    assert authors(True) == [2]
    assert authors(False) == [1]


def test_grouping_through_a_to_many_relation_skips_deleted_children(db: Session) -> None:
    nodes = POSTS.run(db, req(grouping=["comments.body"])).groups.nodes
    assert {n.group_value for n in nodes} == {"hello", "hey"}


def test_grouping_shows_only_matching_children(db: Session) -> None:
    db.add(SecComment(idx=5, post_idx=1, body="another"))
    db.commit()
    nodes = POSTS.run(db, flt("comments.body", "hello", grouping=["comments.body"])).groups.nodes
    assert [(n.group_value, n.count) for n in nodes] == [("hello", 1)]


def test_pivot_counts_only_matching_children(db: Session) -> None:
    db.add(SecComment(idx=5, post_idx=1, body="another"))
    db.commit()
    spec = PivotSpec(
        axes=([ColumnSpec(source="comments.body")], [ColumnSpec(source="author_idx")]),
        values=[ValueSpec(agg=AggFunc.COUNT, source="idx")],
    )
    result = POSTS.pivot(db, spec, flt("comments.body", "hello"))
    assert [(fact.dim_values["comments.body"], fact.values["idx@@COUNT"]) for fact in result.facts] == [("hello", 1)]


def test_nested_child_filter_matches_the_grouped_parent(db: Session) -> None:
    tenants = TableQuery(SecTenant, extra_paths=["users.email", "users.posts.title"])
    query = flt("users.posts.title", "orphan", grouping=["users.email"])
    nodes = tenants.run(db, query, load_deleted=True).groups.nodes
    assert [(n.group_value, n.count) for n in nodes] == [("gone@a", 1)]


def test_filter_through_inverse_one_to_one_keeps_matching_post(db: Session) -> None:
    db.add(SecSummary(post_idx=1, text="match"))
    db.commit()
    posts = TableQuery(SecPost, PostOut, extra_paths=["summary.text"])
    assert idxs(posts.run(db, flt("summary.text", "match"))) == [1]


def test_traversal_soft_delete_opt_outs(db: Session) -> None:
    keep = TableQuery(SecPost, PostOut, relationship_deleted_columns={"comments": None})
    assert idxs(keep.run(db, flt("comments.body", "removed"))) == [1]
    assert idxs(POSTS.run(db, flt("comments.body", "removed"), load_deleted=True)) == [1]


def test_many_to_one_targets_are_not_soft_delete_filtered(db: Session) -> None:
    """A live post pointing at a soft-deleted author is normal data, and the response shows that
    author - filtering by what is on screen must still find the post."""
    assert idxs(POSTS.run(db, flt("author.email", "gone@a"))) == [3]


def test_global_filter_over_a_to_many_path_skips_deleted_children(db: Session) -> None:
    table = TableQuery(SecPost, PostOut, global_filter_columns=["comments.body"])
    assert table.run(db, req(globalFilter="removed")).data == []
    assert idxs(table.run(db, req(globalFilter="hello"))) == [1]


def test_to_many_hops_inside_longer_paths_skip_deleted_rows(db: Session) -> None:
    """`author.tenant.users` passes a to-many hop - the deleted user is not reachable there."""
    table = TableQuery(SecPost, PostOut, extra_paths=["author.tenant.users.email"])
    nodes = table.run(db, req(grouping=["author.tenant.users.email"])).groups.nodes
    assert "gone@a" not in {n.group_value for n in nodes}


# ──────────────────────────────────────────────────────────────────────────────
# 서버 스코프 (where=) — 목록·count·그룹 노드·집계·단건 전부
# ──────────────────────────────────────────────────────────────────────────────


def test_scope_applies_to_rows_counts_groups_and_aggregates(db: Session) -> None:
    tenant_a = SecPost.tenant_idx == 1
    response = POSTS.run(db, req(), where=tenant_a)
    assert idxs(response) == [1, 3]
    assert response.meta.total_count == 2
    groups = POSTS.run(db, req(grouping=["title"], aggregation={"author_idx": ["count"]}), where=[tenant_a])
    assert {n.group_value for n in groups.groups.nodes} == {"100% 진짜", "orphan"}
    assert groups.meta.total_count == 2
    leaf = POSTS.run(
        db, req(grouping=["title"], groupExpansion={"path": [{"key": "title", "value": "a_b 제목"}]}), where=tenant_a
    )
    assert leaf.data == [] and leaf.meta.total_count == 0
    assert [r.idx for r in POSTS.rows(db, req(), where=tenant_a)] == [3, 1]


def test_scope_applies_to_single_rows_and_pivots(db: Session) -> None:
    tenant_a = SecPost.tenant_idx == 1
    assert POSTS.get_by_idx(db, 1, where=tenant_a).idx == 1
    with pytest.raises(HTTPException) as exc:
        POSTS.get_by_idx(db, 2, where=tenant_a)
    assert exc.value.status_code == 404
    spec = PivotSpec(
        axes=([ColumnSpec(source="title")], [ColumnSpec(source="author_idx")]),
        values=[ValueSpec(agg=AggFunc.COUNT, source="idx")],
    )
    assert POSTS.pivot(db, spec, where=tenant_a).total_source_rows == 2


# ──────────────────────────────────────────────────────────────────────────────
# 요청 크기 상한 — 넘으면 400 (드라이버의 500 이 아니라)
# ──────────────────────────────────────────────────────────────────────────────


def test_default_limits(db: Session) -> None:
    assert "값 목록이 너무 길다" in rejected(POSTS, db, flt("idx", list(range(10_001)), "inArray"))
    assert "문자열이 너무 길다" in rejected(POSTS, db, flt("title", "a" * 1_001, "contains"))
    assert "globalFilter" in rejected(POSTS, db, req(globalFilter="a" * 1_001))
    assert "수식이 너무 길다" in rejected(
        POSTS, db, req(virtualColumns={"x": {"expr": "{title}" * 200, "type": "string"}})
    )
    # the frontend's "fetch all rows" still works by default
    assert idxs(POSTS.run(db, req(pagination={"pageIndex": 0, "pageSize": PAGE_SIZE_ALL}))) == [1, 2, 3]
    # ... and so does a grouped table on "all rows": the frontend sends groupExpansion.limit = pageSize
    POSTS.run(db, req(grouping=["title"], groupExpansion={"path": [], "offset": 0, "limit": PAGE_SIZE_ALL}))
    # with no cap, an absurd limit is still a 400 rather than a driver overflow (500)
    assert "groupExpansion" in rejected(
        POSTS, db, req(grouping=["title"], groupExpansion={"path": [], "offset": 0, "limit": 2**63})
    )


def test_configured_limits(db: Session) -> None:
    table = TableQuery(SecPost, PostOut, limits=TableLimits(max_page_size=100, max_in_list=3, max_path_depth=0))
    assert "pageSize" in rejected(table, db, req(pagination={"pageIndex": 0, "pageSize": 101}))
    assert "pageSize" in rejected(table, db, req(pagination={"pageIndex": 0, "pageSize": PAGE_SIZE_ALL}))
    # groupExpansion.limit follows max_page_size unless set on its own
    assert "groupExpansion.limit" in rejected(
        table, db, req(grouping=["title"], groupExpansion={"path": [], "offset": 0, "limit": 101})
    )
    own = TableQuery(SecPost, PostOut, limits=TableLimits(max_group_expansion_limit=10))
    assert "groupExpansion.limit" in rejected(
        own, db, req(grouping=["title"], groupExpansion={"path": [], "offset": 0, "limit": 11})
    )
    rejected(table, db, flt("idx", [1, 2, 3, 4], "inArray"))
    assert "너무 깊다" in rejected(table, db, flt("author.email", "alice@a"))
    assert table.run(db, req(pagination={"pageIndex": 0, "pageSize": 100})).meta.total_count == 3
    # lookups add up over the whole request: two dotted filters and hasChild
    lookups = TableQuery(SecPost, PostOut, limits=TableLimits(max_relation_lookups=2))
    dotted = [{"id": "author.email", "value": "a"}, {"id": "comments.body", "value": "h"}]
    assert idxs(lookups.run(db, req(columnFilters=dotted))) == [1]
    stage = {"columnFilters": [{"id": "comments", "value": True}], "columnFilterFns": {"comments": "hasChild"}}
    assert "3개, 최대 2" in rejected(lookups, db, req(columnFilters=dotted, filterStages=[stage]))
    # pivots read the declared caps, not the defaults
    pivots = TableQuery(SecPost, PostOut, limits=TableLimits(max_pivot_subtotals=2))
    spec = PivotSpec(
        axes=([ColumnSpec(source="title")], [ColumnSpec(source="author_idx")]),
        values=[ValueSpec(agg=AggFunc.COUNT, source="idx")],
        subtotals=True,
    )
    with pytest.raises(HTTPException) as exc:
        pivots.pivot(db, spec)
    assert exc.value.status_code == 400 and "3개, 최대 2" in exc.value.detail


@pytest.mark.parametrize("cells, status", [(80, 200), (79, 400), (23, 400)])
def test_pivot_answer_size_is_limited(db: Session, cells: int, status: int) -> None:
    """3 cells, 3 row totals, 3 column totals and the grand total: 10 lines x (2 levels + 6 aggregates)."""
    table = TableQuery(SecPost, PostOut, limits=TableLimits(max_pivot_cells=cells))
    spec = PivotSpec(
        axes=([ColumnSpec(source="title")], [ColumnSpec(source="author_idx")]),
        values=[ValueSpec(agg=AggFunc.COUNT, source="idx")],
        subtotals=True,
    )
    if status == 200:
        assert len(table.pivot(db, spec).facts) == 10
        return
    with pytest.raises(HTTPException) as exc:
        table.pivot(db, spec)
    assert exc.value.status_code == 400 and f"최대 {cells // 8}줄" in exc.value.detail


def test_negative_paging_is_rejected_by_the_schema() -> None:
    from pydantic import ValidationError

    for payload in (
        {"pagination": {"pageIndex": -1, "pageSize": 10}},
        {"pagination": {"pageIndex": 0, "pageSize": -1}},
        {"groupExpansion": {"path": [], "offset": -1}},
        {"groupExpansion": {"path": [], "limit": -1}},
    ):
        with pytest.raises(ValidationError):
            TableRequest.model_validate(payload)


# ──────────────────────────────────────────────────────────────────────────────
# 형식이 틀린 값은 4xx — 드라이버까지 내려가 500 이 되지 않는다 (요청 표면 퍼징에서 나온 것들)
# ──────────────────────────────────────────────────────────────────────────────

MALFORMED_REQUESTS = {
    "dict value for a scalar operator": flt("title", {"x": 1}, "equals"),
    "nested list value": flt("idx", [[1]], "inArray"),
    "dict group path value": req(grouping=["title"], groupExpansion={"path": [{"key": "title", "value": {"x": 1}}]}),
    "relation filter groups not a list": flt("comments", {"groups": 1}, "hasAny"),
    "relation filter condition with unknown keys": flt(
        "comments", {"groups": [{"conditions": [{"column": "body", "bogus": 1}]}]}, "hasAny"
    ),
    "scalar operator on a relation": flt("comments", "x", "contains"),
}


@pytest.mark.parametrize("case", sorted(MALFORMED_REQUESTS))
def test_malformed_values_are_400(db: Session, case: str) -> None:
    rejected(POSTS, db, MALFORMED_REQUESTS[case])


def test_lenient_values_that_used_to_500(db: Session) -> None:
    assert idxs(POSTS.run(db, flt("idx", 1, "inArray"))) == [1]  # a scalar is a one-item list
    assert idxs(POSTS.run(db, flt("title", "orphan", "inArray"))) == [3]  # not split into characters
    assert idxs(POSTS.run(db, flt("idx", "", "greaterThan"))) == [1, 2, 3]  # empty input = no condition
    assert idxs(POSTS.run(db, flt("idx", True, "greaterThanOrEqualTo"))) == [1, 2, 3]  # bool compares as 0/1
    assert idxs(POSTS.run(db, flt("author", True, "hasChild"))) == [1, 2, 3]  # to-one relation: has()


# ──────────────────────────────────────────────────────────────────────────────
# LIKE 메타문자는 글자 그대로 — 클라이언트 모드의 부분 문자열 일치와 같은 뜻
# ──────────────────────────────────────────────────────────────────────────────


@pytest.mark.parametrize(
    ("fn", "needle", "expected"),
    [
        ("contains", "%", [1]),
        ("contains", "_", [2]),
        ("startsWith", "_", []),
        ("startsWith", "a_", [2]),
        ("startsWith", "%", []),
        ("endsWith", "%", []),
        ("fuzzy", "0%진", [1]),
        ("fuzzy", "_", [2]),
        ("notContains", "%", [2, 3]),
    ],
)
def test_like_metacharacters_are_literal(db: Session, fn: str, needle: str, expected: List[int]) -> None:
    assert idxs(POSTS.run(db, flt("title", needle, fn))) == expected


def test_global_filter_and_relation_filters_escape_too(db: Session) -> None:
    assert idxs(POSTS.run(db, req(globalFilter="_"))) == [2]
    value = {"groups": [{"conditions": [{"column": "body", "operator": "contains", "value": "_"}]}]}
    assert POSTS.run(db, flt("comments", value, "hasAny")).data == []


# ──────────────────────────────────────────────────────────────────────────────
# FastAPI — 스코프 의존성, GET filter_json 의 크기·형식 오류는 4xx
# ──────────────────────────────────────────────────────────────────────────────


@pytest.fixture()
def client(db: Session):
    pytest.importorskip("fastapi")
    pytest.importorskip("httpx")
    from fastapi import FastAPI, Header
    from fastapi.testclient import TestClient

    from kokotable_server.fastapi import table_query_router

    def get_session():
        yield db

    def tenant_scope(x_tenant: int = Header(...)):
        return [SecPost.tenant_idx == x_tenant]

    app = FastAPI()
    app.include_router(
        table_query_router(
            SecPost,
            get_session,
            response_model=PostOut,
            prefix="/posts",
            scope=tenant_scope,
            limits=TableLimits(max_filter_json_bytes=4096),  # 기본 64KB 는 테스트 클라이언트 URL 한도를 넘는다
        )
    )
    return TestClient(app)


def test_router_scope_dependency(client) -> None:
    body = {"pagination": {"pageIndex": 0, "pageSize": 10}}
    a = client.post("/posts/query", json=body, headers={"x-tenant": "1"}).json()
    b = client.post("/posts/query", json=body, headers={"x-tenant": "2"}).json()
    assert sorted(row["idx"] for row in a["data"]) == [1, 3] and a["meta"]["total_count"] == 2
    assert [row["idx"] for row in b["data"]] == [2] and b["meta"]["total_count"] == 1
    grouped = client.get(
        "/posts/query", params={"filter_json": json.dumps({"grouping": ["title"]})}, headers={"x-tenant": "2"}
    ).json()
    assert [n["group_value"] for n in grouped["groups"]["nodes"]] == ["a_b 제목"]


def test_router_rejects_forbidden_paths_and_bad_input(client) -> None:
    headers = {"x-tenant": "1"}
    forbidden = client.post("/posts/query", json={"grouping": ["author.password_hash"]}, headers=headers)
    assert forbidden.status_code == 400
    assert "hash" not in json.dumps(forbidden.json()).replace("password_hash", "")
    assert (
        client.post("/posts/query", json={"pagination": {"pageIndex": -1, "pageSize": 10}}, headers=headers).status_code
        == 422
    )
    assert client.get("/posts/query", params={"filter_json": "not json"}, headers=headers).status_code == 400
    assert client.get("/posts/query", params={"filter_json": "[1]"}, headers=headers).status_code == 400
    bad_type = client.get(
        "/posts/query", params={"filter_json": json.dumps({"pagination": {"pageSize": "x"}})}, headers=headers
    )
    assert bad_type.status_code == 422
    too_big = client.get(
        "/posts/query", params={"filter_json": json.dumps({"globalFilter": "a" * 5_000})}, headers=headers
    )
    assert too_big.status_code == 400
    assert "filter_json" in too_big.json()["detail"]


def test_filter_json_size_cap_defaults_to_64kb() -> None:
    from kokotable_server.limits import check_filter_json_size

    check_filter_json_size("x" * 65_536, TableLimits())
    with pytest.raises(HTTPException) as exc:
        check_filter_json_size("x" * 65_537, TableLimits())
    assert exc.value.status_code == 400
    with pytest.raises(HTTPException) as exc:
        QueryBuilder(SecPost, request_json=json.dumps({"globalFilter": "a" * 70_000}))
    assert exc.value.status_code == 400
