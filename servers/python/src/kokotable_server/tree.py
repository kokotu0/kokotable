"""모델의 관계 나무. 읽기(TableQuery)와 쓰기(Records)가 같이 본다.

관계의 끝은 정해져 있지 않으므로 마디는 볼 때 만든다. 모든 관계를 한꺼번에 훑지 않는다.
"""

from contextlib import contextmanager
from dataclasses import dataclass
from functools import cached_property, lru_cache
from typing import Any, Callable, Iterable, Iterator, List, Optional, Union

from sqlalchemy import Boolean, Column, Integer, Join, Select, SelectBase, TableClause, and_, inspect, literal
from sqlalchemy.orm import ONETOMANY, RelationshipProperty, Session, selectinload
from sqlalchemy.orm.attributes import set_committed_value
from sqlalchemy.orm.collections import collection_adapter
from sqlalchemy.sql import ClauseElement, operators, visitors
from sqlalchemy.sql.elements import BooleanClauseList, ColumnClause, Grouping, _anonymous_label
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
    """오류에 적을 이름. 이름 없는 별칭은 SQL 을 만들 때 정해지므로 원래 테이블로 적는다."""
    name = getattr(table, "name", None)
    if name and not isinstance(name, _anonymous_label):
        return str(name)
    inner = getattr(table, "element", None)
    return f"{_name(inner)} 의 별칭" if isinstance(inner, (TableClause, AliasedReturnsRows)) else "서브쿼리"


def _tie(condition: Any, tied: set) -> set:
    """조건이 맞는 행이면 `tied` 와 함께 묶이는 테이블까지. 두 테이블을 함께 읽는 조건이 둘을 잇는다."""
    while isinstance(condition, Grouping):
        condition = condition.element
    if isinstance(condition, BooleanClauseList):
        if condition.operator is operators.or_ and condition.clauses:  # 어느 쪽이 맞을지 모르므로 모든 갈래가 이어야 한다
            return set.intersection(*(_tie(part, tied) for part in condition.clauses))
        return _tie_all(condition.clauses, tied)
    if getattr(condition, "operator", None) in (operators.ne, operators.inv):
        return tied  # "내 것이 아닌 것" 은 잇는 조건이 아니다
    tables = set(condition._from_objects)
    return tied | tables if tables & tied else tied


def _tie_all(conditions: Iterable[Any], tied: set) -> set:
    size = 0
    while size != len(tied):
        size = len(tied)
        for condition in conditions:
            tied = _tie(condition, tied)
    return tied


def _selects(clause: Any) -> Iterator[SelectBase]:
    """바로 안쪽의 select. 더 안쪽은 그 select 를 볼 때 본다."""
    for child in clause.get_children():
        if isinstance(child, SelectBase):
            yield child
        else:
            yield from _selects(child)


def _without_where(statement: Select) -> Select:
    bare = statement._generate()
    bare._where_criteria = ()
    return bare


def only_tied(statement: SelectBase, outer: frozenset = frozenset()) -> None:
    """조건이 이어지지 않은 테이블을 보면 ValueError. 안쪽 select 도 본다.

    `select(Order).where(Customer.name == "김하늘")` 은 `FROM order, customer` 가 된다. 그런 고객이 하나라도 있으면 조건이 늘 맞아
    행 범위가 말없이 풀린다. 조인했거나, 조건에서 `Order.customer_idx == Customer.idx` 처럼 이었으면 그대로 쓴다.

    shortcut: 실수를 잡는 그물이지 증명이 아니다. `text()`, 바깥과 잇지 않은 `exists()`(앱 전체의 스위치일 수 있다),
    함수나 `case` 안에 넣은 OR, 두 겹 안에서 바깥 표를 다시 읽는 select(`correlate` 가 없으면 모든 행과 견준다)는 그냥 지나간다. 이런 꼴로 범위가 풀린 일이 또 나오면 넓힌다.
    """
    if not isinstance(statement, Select):
        for inner in _selects(statement):
            only_tied(inner, outer)
        return
    where = statement._where_criteria
    pulled = {table for condition in where for table in condition._from_objects}
    chosen = {table for source in _without_where(statement).get_final_froms() for table in source._from_objects}
    if not pulled <= chosen | outer:
        # `json_each(Order.tags)` 처럼 다른 테이블의 열을 읽어 만든 행은 그 테이블과 이어져 있다
        made = [table for table in pulled if isinstance(table, (Lateral, TableValuedAlias))]
        links = [*where, *(_Made(table) for table in made)]
        tied = _tie_all(links, chosen | outer)
        if not chosen and not (pulled - outer) & tied:  # FROM 을 조건이 정하는 select — 그 테이블들끼리만 이으면 된다
            tied = _tie_all(links, tied | {min(pulled - outer, key=_name)})
        if loose := pulled - tied:
            raise ValueError(
                f"조건이 이어지지 않은 테이블을 봅니다 — {', '.join(sorted(map(_name, loose)))}. "
                "행마다 맞춰 보지 않으므로 볼 수 없어야 할 행이 나가거나 같은 행이 여러 번 나갈 수 있습니다. "
                "관계로 적거나(Order.customer.has(Customer.name == ...)) 두 테이블을 잇는 조건"
                "(Order.customer_idx == Customer.idx)을 함께 적습니다"
            )
    for condition in where:
        for inner in _selects(condition):
            only_tied(inner, outer | chosen | pulled)
    for table in chosen | pulled:
        if isinstance(table, AliasedReturnsRows):
            for inner in _selects(table):
                only_tied(inner, outer | chosen | pulled if isinstance(table, Lateral) else frozenset())


class _Made:
    """함수나 LATERAL 이 만든 행과, 그것이 읽는 테이블"""

    def __init__(self, table: Any) -> None:
        read = (item.table for item in visitors.iterate(table.element) if isinstance(item, ColumnClause))
        self._from_objects = [table, *(source for source in read if source is not None)]


def read_from(statement: SelectBase) -> Any:
    """`select(func.count()).select_from(Order)` 처럼 고른 열에 모델이 없는 select 가 읽는 첫 모델(또는 별칭).

    FROM 도 없이 `select(func.count()).where(Order.amount > 0)` 로 적었으면 조건의 첫 모델이다. `Order.__table__` 은 모델이 아니다.
    """
    if not isinstance(statement, Select):
        return None
    read = [table for source in _without_where(statement).get_final_froms() for table in source._from_objects]
    if not read:
        tables = {table for condition in statement._where_criteria for table in condition._from_objects}
        inside = (item for condition in statement._where_criteria for item in visitors.iterate(condition))
        read = [item for item in inside if isinstance(item, ColumnClause) and item.table in tables]
    found = (item._annotations.get("parententity") for item in read)
    return next((entity.entity for entity in found if entity is not None), None)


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
