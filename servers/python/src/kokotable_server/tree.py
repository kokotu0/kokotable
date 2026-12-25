"""모델의 관계 나무. 읽기(TableQuery)와 쓰기(Records)가 같이 본다.

관계의 끝은 정해져 있지 않으므로 마디는 볼 때 만든다. 모든 관계를 한꺼번에 훑지 않는다.
"""

from contextlib import contextmanager
from dataclasses import dataclass
from functools import cached_property, lru_cache
from typing import Any, Callable, Iterable, Iterator, List, Optional, Union

from sqlalchemy import Boolean, Column, Integer, Join, Select, and_, inspect, literal
from sqlalchemy.orm import ONETOMANY, RelationshipProperty, Session, selectinload
from sqlalchemy.orm.attributes import set_committed_value
from sqlalchemy.orm.collections import collection_adapter
from sqlalchemy.sql import ClauseElement, operators, visitors
from sqlalchemy.sql.elements import BinaryExpression, BooleanClauseList, ColumnClause, Grouping
from sqlalchemy.sql.selectable import AliasedReturnsRows, FromGrouping, Lateral, TableValuedAlias

from kokotable_server.marks import Deleted, Mark, Version, marked


def ALL_ROWS() -> Any:
    """누구에게나 모든 행을 보여 준다고 적는 자리 — `scope=ALL_ROWS`, 또는 scope 함수가 관리자에게 돌려주는 값."""
    return ALL_ROWS


def as_conditions(where: Any) -> List[Any]:
    """`where=` 인자 정규화 — 조건 하나든 목록이든 리스트로. 모든 행은 `ALL_ROWS` 로만 열린다.

    SQLAlchemy 표현식은 반복 가능하지 않고 진릿값도 없어서, `if where:` 나 `list(where)` 에
    그대로 넣으면 TypeError 가 된다.
    """
    if where is ALL_ROWS:
        return []

    def is_condition(item: Any) -> bool:
        return isinstance(item, ClauseElement) or hasattr(item, "__clause_element__")

    conditions = [where] if is_condition(where) or not isinstance(where, Iterable) else list(where)
    # 목록에 섞인 None 은 return 을 빠뜨린 함수의 답이다. 빼고 나머지만 걸면 제한 하나가 말없이 사라진다
    if not conditions or not all(map(is_condition, conditions)):
        raise TypeError(
            "볼 수 있는 행의 조건이 비어 있거나 조건이 아닙니다. scope 함수가 조건을 return 하는지 확인합니다. "
            "모든 행을 보여 줄 때는 ALL_ROWS 하나만 적습니다"
        )
    return conditions


def _name(table: Any) -> str:
    while isinstance(table, AliasedReturnsRows):  # `aliased(Customer)` 의 이름은 SQL 을 만들 때 정해진다
        table = table.element
    return str(getattr(table, "name", None) or "서브쿼리")


def only_tied(statement: Select) -> Select:
    """조건이 표와 이어지지 않은 테이블을 보면 ValueError.

    `select(Order).where(Customer.name == "김하늘")` 은 `FROM order, customer` 가 된다. 그런 고객이 하나라도 있으면 조건이 늘 맞아
    행 범위가 말없이 풀린다. 조인했거나, 조건에서 `Order.customer_idx == Customer.idx` 처럼 이었으면 그대로 쓴다.
    """
    pulled = {table for condition in statement._where_criteria for table in condition._from_objects}
    if not pulled:
        return statement
    bare = statement._generate()
    bare._where_criteria = ()
    tied = {table for source in bare.get_final_froms() for table in source._from_objects}
    if pulled <= tied:
        return statement

    links: list[set] = []

    def link(condition: Any) -> None:
        if isinstance(condition, BooleanClauseList) and condition.operator is operators.and_:
            for part in condition.clauses:
                link(part.element if isinstance(part, Grouping) else part)
        # OR 안의 비교는 안 맞아도 행이 나오므로 이은 것으로 치지 않는다
        elif isinstance(condition, BinaryExpression) and operators.is_comparison(condition.operator):
            links.extend(
                {one, other} for one in condition.left._from_objects for other in condition.right._from_objects
            )

    for condition in statement._where_criteria:
        link(condition)
    for table in pulled:
        if isinstance(table, (Lateral, TableValuedAlias)):  # `json_each(Order.tags)` 처럼 표의 열을 읽어 만든 행
            read = [item.table for item in visitors.iterate(table.element) if isinstance(item, ColumnClause)]
            links.extend({table, source} for source in read if source is not None)
    while reached := [pair for pair in links if pair & tied and not pair <= tied]:
        tied = tied.union(*reached)
    if loose := pulled - tied:
        names = ", ".join(sorted(map(_name, loose)))
        raise ValueError(
            f"조건이 표와 이어지지 않은 테이블을 봅니다 — {names}. 그대로 실행하면 조건과 상관없이 모든 행이 나갑니다. "
            "관계로 적거나(Order.customer.has(Customer.name == ...)) select 에서 join 합니다"
        )
    return statement


def shows_deleted(with_deleted: Union[bool, Iterable[type]]) -> Callable[[type], bool]:
    """`with_deleted=` 인자 → 그 모델의 지운 행도 보이는가. True 는 전부, 목록은 적은 모델만이다."""
    if isinstance(with_deleted, bool):
        return lambda model: with_deleted
    return frozenset(with_deleted).__contains__


def is_live(column: Any, nullable: bool) -> Any:
    """지우지 않은 행의 조건. 비울 수 있는 열은 빈 값도 지우지 않은 것이고, 비울 수 없는 열은 인덱스를 타는 비교로 둔다."""
    return column.is_not(True) if nullable else column == False


@dataclass(frozen=True)
class Node:
    model: type
    link: Optional[RelationshipProperty] = None  # 부모에서 여기로 오는 관계. 맨 위는 None
    above: tuple[type, ...] = ()  # 지나온 모델
    path: str = ""

    @cached_property
    def columns(self) -> dict[str, Column]:
        """{필드 이름: 테이블 열}. DB 의 열 이름이 달라도 필드 이름으로 찾는다."""
        attrs = inspect(self.model).column_attrs
        return {attr.key: attr.columns[0] for attr in attrs if isinstance(attr.columns[0], Column)}

    @cached_property
    def key(self) -> tuple[str, ...]:
        mapper = inspect(self.model)
        return tuple(mapper.get_property_by_column(column).key for column in mapper.primary_key)

    @cached_property
    def parent(self) -> dict[str, str]:
        """{여기 열: 부모 열} — 부모를 가리키는 외래 키"""
        if self.link is None:
            return {}
        up, here = self.link.parent, self.link.mapper
        return {
            here.get_property_by_column(remote).key: up.get_property_by_column(local).key
            for local, remote in self.link.local_remote_pairs
        }

    @cached_property
    def deleted(self) -> Optional[str]:
        """삭제 표시가 달린 필드. 표시를 잘못 달았으면 ValueError 다."""
        marked_name = self._marked(Deleted)
        name = marked_name or "deleted"
        column = self.columns.get(name)
        if column is None and not marked_name:
            return None
        if column is None or not isinstance(column.type, Boolean):
            raise ValueError(
                f"{self.model.__name__}.{name}: 삭제 표시는 참거짓 열에만 답니다. "
                f"지금은 {'테이블에 없는 열' if column is None else column.type} 이므로 먼저 참거짓 열로 바꿉니다"
            )
        if not marked_name:
            raise ValueError(f"{self.model.__name__}.deleted: Deleted 표시가 없습니다. Field(default=False, deleted=True) 로 답니다")
        return name

    @cached_property
    def version(self) -> Optional[str]:
        """판의 표시가 달린 필드. 표시를 잘못 달았으면 ValueError 다."""
        name = self._marked(Version)
        column = self.columns.get(name) if name else None
        if name and (column is None or not isinstance(column.type, Integer)):
            raise ValueError(f"{self.model.__name__}.{name}: 판은 테이블의 정수 열에만 답니다")
        if name and (column.nullable or (column.default is None and column.server_default is None)):
            raise ValueError(f"{self.model.__name__}.{name}: 판은 비울 수 없고 기본값이 있어야 합니다. Field(default=1, version=True) 로 답니다")
        return name

    def _marked(self, mark: Mark) -> Optional[str]:
        names = marked(self.model, mark)
        if len(names) > 1:
            raise ValueError(f"{self.model.__name__}: {mark.value} 표시가 둘 이상입니다 — {', '.join(names)}")
        return names[0] if names else None

    @cached_property
    def children(self) -> dict[str, "Node"]:
        """아래로 가는 관계. 지나온 모델로 되돌아가는 관계는 빼고, 자기 자신을 가리키는 관계는 한 층만 간다."""
        return {
            link.key: Node(link.mapper.class_, link, (*self.above, self.model), f"{self.path}.{link.key}".lstrip("."))
            for link in inspect(self.model).relationships
            if link.mapper.class_ not in self.above
        }

    @property
    def many(self) -> bool:
        return self.link is not None and bool(self.link.uselist)

    @property
    def loaded(self) -> list["Node"]:
        """행과 함께 미리 읽는 관계. 하나만 연결된 모델(주문의 거래처)의 목록은 뺀다. 그 거래처의 모든 문서일 수 있다."""
        return [child for child in self.children.values() if self.link is None or self.many or not child.many]

    @cached_property
    def lists(self) -> dict[str, "Node"]:
        """쓸 수 있는 하위 목록 — 1:N 만. N:M · 보기 전용 · 1:1 은 뺀다."""
        return {
            name: child
            for name, child in self.children.items()
            if child.many and child.link.direction is ONETOMANY and not child.link.viewonly
        }

    def live(self, entity: Any) -> list:
        """지우지 않은 행만 남기는 조건. `entity` 는 모델이나 그 별칭이다."""
        return [is_live(getattr(entity, self.deleted), self.columns[self.deleted].nullable)] if self.deleted else []


@lru_cache(maxsize=None)
def tree(model: type) -> Node:
    return Node(model)


def loads(node: Node, shown: Callable[[type], bool] = lambda model: False) -> list:
    """목록과 하나만 연결된 행을 몇 층이든 미리 읽는다. `shown(모델)` 이 참이면 그 모델의 지운 줄도 싣는다."""
    return [
        selectinload(
            getattr(node.model, child.link.key).and_(
                *(child.live(child.model) if child.many and not shown(child.model) else [])
            )
        ).options(*loads(child, shown))
        for child in node.loaded
    ]


@contextmanager
def fresh_lists(session: Session) -> Iterator[None]:
    """이 안에서 읽는 행은 목록을 새로 읽는다. 세션이 읽어 둔 목록에는 그 뒤에 지운 줄이 남아 있다.

    읽어 둔 목록을 치웠다가, 이번에 읽지 않은 행에는 돌려준다. `populate_existing` 은 저장하지 않은 값을 덮어쓰고,
    한 행이 두 길로 읽히면(자기 자신을 가리키는 관계) 먼저 채운 목록을 비운다.
    앱이 전에 읽은 행은 이번 문장의 `raiseload` 를 물려받지 않는다.
    """
    if session.autoflush:
        session.flush()
    before, aside = [], []
    for row in session.identity_map.values():
        state = inspect(row)
        before.append((row, state, set(state.callables)))
        for link in state.mapper.relationships:
            if link.uselist and link.key in state.dict and not state.attrs[link.key].history.has_changes():
                aside.append((row, link.key, list(collection_adapter(state.dict[link.key]))))
    for row, name, _ in aside:
        session.expire(row, [name])
    try:
        yield
    finally:
        for row, name, items in aside:
            if name in inspect(row).unloaded:
                set_committed_value(row, name, items)
        for _, state, own in before:
            for name in state.callables.keys() - own:
                del state.callables[name]


@lru_cache(maxsize=None)
def listed(node: Node, depth: int = 3) -> list[Node]:
    """목록으로만 닿는 모델의 마디. 하나만 연결된 모델(주문의 거래처)은 지워졌어도 보여야 하므로 뺀다."""
    lists: dict[type, Node] = {}
    single = {node.model}

    def walk(here: Node, left: int) -> None:
        for child in here.children.values():
            if child.many:
                lists.setdefault(child.model, child)
            else:
                single.add(child.model)
            if left > 1:
                walk(child, left - 1)

    walk(node, depth)
    return [child for model, child in lists.items() if model not in single]


def hide_deleted(clause: Any, node: Node, shown: Callable[[type], bool] = lambda model: False) -> Any:
    """앱이 직접 쓴 `Order.details.any(...)` 같은 안쪽 select 도 지우지 않은 줄만 보게 고친 사본.

    `with_loader_criteria` 는 맨 바깥 문장에만 듣는다. 행 · 건수 · 그룹 · 피벗이 같은 조건을 쓰도록 조건 자체를 고친다.
    """
    marks = {
        inspect(child.model).local_table: child.columns[child.deleted]
        for child in listed(node)
        if child.deleted and not shown(child.model)
    }

    def narrowed(source: Any) -> tuple[Any, list]:
        """(조건을 건 FROM, WHERE 에 걸 조건). LEFT 조인의 오른쪽은 ON 에 건다. WHERE 로 거르면 왼쪽 행까지 사라진다."""
        if isinstance(source, Join):
            left, above = narrowed(source.left)
            right, beside = narrowed(source.right)
            on = and_(source.onclause, *beside) if source.isouter and beside else source.onclause
            if left is not source.left or right is not source.right or on is not source.onclause:
                source = Join(left, right, on, isouter=source.isouter, full=source.full)
            return source, above if source.isouter else above + beside
        if isinstance(source, FromGrouping):  # `A LEFT JOIN (B JOIN C)` 의 괄호
            inner, conditions = narrowed(source.element)
            return source if inner is source.element else inner.self_group(), conditions
        table = source
        while isinstance(table, AliasedReturnsRows):
            table = table.element
        if table not in marks:
            return source, []
        return source, [is_live(source.corresponding_column(marks[table]), marks[table].nullable)]

    def visit(inner: Any) -> None:
        # 모델을 빼고 물어야 SQLAlchemy 가 미리 읽으려고 더하는 조인(`joinedload`)이 앱의 조인에 섞이지 않는다
        before = inner.with_only_columns(literal(1), maintain_column_froms=True).get_final_froms()
        after = [narrowed(source) for source in before]
        if any(source is not old for (source, _), old in zip(after, before)):
            # 고친 FROM 이 적힌 조인을 모두 담는다. `with_only_columns` 가 기억해 둔 조인까지 비워야 두 번 잇지 않는다
            inner._from_obj = tuple(source for source, _ in after)
            inner._setup_joins = inner._memoized_select_entities = ()
        for _, conditions in after:
            inner._where_criteria += tuple(conditions)

    # 별칭 · FROM 의 서브쿼리는 그대로 둔다. 사본을 만들면 앱의 다른 조건 · 정렬이 가리키는 것과 달라진다
    kept = [element for element in visitors.iterate(clause) if isinstance(element, AliasedReturnsRows)]
    return visitors.cloned_traverse(clause, {"stop_on": kept}, {"select": visit})
