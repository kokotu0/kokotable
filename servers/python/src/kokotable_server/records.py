"""한 건 읽기 · 등록 · 수정 · 삭제 · 복원. 하위 목록은 몇 층이든 같은 규칙이다.

    records = Records(Order)
    key = records.patch(session, 7, data, where=Order.tenant_idx == 1, version=3)
    session.commit()

commit 은 앱이 한다. 거절한 쓰기는 DB 에도 세션에도 남지 않는다. 쓰기는 번호만 돌려주고, 다시 읽을 때는 `get` 을 쓴다.
입력 모델에 적은 칸은 모두 클라이언트가 쓸 수 있다. 서버가 정하는 칸은 `create(session, data, tenant_idx=1)` 처럼 따로 넘긴다.
`where` 는 고칠 행을 찾을 때도, 저장한 뒤에도 맞아야 한다. 저장해서 범위를 벗어나는 값은 403 이다.
"""

from contextlib import contextmanager
from copy import copy
from types import UnionType
from typing import Any, Callable, Collection, Generic, Iterator, NoReturn, Optional, Sequence, TypeVar, Union, get_args, get_origin

from pydantic import BaseModel, create_model
from sqlalchemy import Column, Connection, inspect, null
from sqlalchemy.exc import DataError, IntegrityError
from sqlalchemy.orm import ONETOMANY, raiseload, selectinload, with_parent
from sqlalchemy.orm.collections import collection_adapter
from sqlalchemy.orm.util import identity_key
from sqlalchemy.orm.attributes import set_committed_value
from sqlmodel import Session, SQLModel, select

from kokotable_server.errors import HTTPException
from kokotable_server.tree import ALL_ROWS, Node, as_conditions, fresh_lists, loads, only_tied, shows_deleted, tree

M = TypeVar("M", bound=SQLModel)
T = TypeVar("T")


class Records(Generic[M]):
    def __init__(self, model: type[M]) -> None:
        self.model, self.root = model, tree(model)
        self.root.deleted, self.root.version  # 표시를 잘못 달았으면 선언할 때 알린다

    def get(self, session: Session, key: Any, *, where: Any = ALL_ROWS, with_deleted: bool | Sequence[type] = False) -> M:
        """하위 목록까지 읽는다. 읽지 않는 목록(거래처의 다른 문서)을 꺼내면 InvalidRequestError 다.

        `with_deleted`: True(전부) 또는 지운 행도 볼 모델의 목록."""
        shown = shows_deleted(with_deleted)
        state = [] if shown(self.model) else self.root.live(self.model)

        def read() -> M:
            with fresh_lists(session):
                # 표와 같이, 읽지 않은 관계를 꺼내면 오류다. 그대로 읽으면 지운 줄까지 나온다
                options = [raiseload("*", sql_only=True), *loads(self.root, shown)]
                return self._one(session, key, [*state, *self._scope(where)], options)

        return _ask(read)

    def create(self, session: Session, data: BaseModel, *, where: Any = ALL_ROWS, **values: Any) -> Any:
        """`values`: 서버가 정하는 칸. 입력 모델에 같은 칸이 있어도 이 값을 넣는다."""
        conditions, row = self._scope(where), self.model()
        columns = {name: column for name, column in self.root.columns.items() if name not in (self.root.deleted, self.root.version)}
        for name, value in values.items():
            if name not in columns:
                raise TypeError(f"{self.model.__name__}.{name}: 넣을 수 있는 열이 아닙니다. 있는 것: {', '.join(columns)}")
            # None 이면 SQLAlchemy 가 안 보낸 칸으로 보고 기본값을 넣는다
            setattr(row, name, null() if value is None and _by_default(columns[name]) else value)
        with _all_or_nothing(session, self.model):
            self._fill(session, self.root, row, data, whole=True, new=True, fixed=values)
            session.add(row)
            _ask(session.flush)
            return self._kept(session, row, conditions)

    def update(
        self, session: Session, key: Any, data: BaseModel, *, where: Any = ALL_ROWS, version: Optional[int] = None
    ) -> Any:
        """통째로 바꾸기(PUT). 보낸 목록에 없는 줄은 지운다."""
        if self.root.version and version is None:
            _bad(f"{self.root.version}: 통째로 바꿀 때는 읽은 판을 함께 보내야 합니다")
        return self._save(session, key, data, where, version, whole=True)

    def patch(
        self, session: Session, key: Any, data: BaseModel, *, where: Any = ALL_ROWS, version: Optional[int] = None
    ) -> Any:
        """보낸 것만 고치기(PATCH). 안 보낸 칸과 줄은 그대로 둔다."""
        # 입력 모델에 없는 이름은 pydantic 이 버린다. 그대로 두면 아무것도 고치지 않고 200 이 나간다
        if not data.model_fields_set & type(data).model_fields.keys():
            _bad("고칠 칸이 없습니다")
        return self._save(session, key, data, where, version, whole=False)

    def delete(self, session: Session, key: Any, *, where: Any = ALL_ROWS, version: Optional[int] = None) -> None:
        """표시가 있으면 이 행에만 표시하고 줄은 그대로 둔다. 표시가 없으면 정말로 지운다."""
        with _all_or_nothing(session, self.model, key):
            row = self._open(session, key, self._scope(where), version)
            _remove(session, self.root, row)
            _ask(session.flush)

    def restore(self, session: Session, key: Any, *, where: Any = ALL_ROWS, version: Optional[int] = None) -> Any:
        if not self.root.deleted:
            raise ValueError(f"{self.model.__name__}: Deleted 표시가 없어 되돌릴 수 없습니다")
        with _all_or_nothing(session, self.model, key):
            row = self._open(session, key, self._scope(where), version, gone=True)
            setattr(row, self.root.deleted, False)
            _ask(session.flush)
            return self._key(row)

    def _scope(self, where: Any) -> list:
        conditions = as_conditions(where)
        only_tied(select(self.model).where(*conditions))
        return conditions

    def _key(self, row: M) -> Any:
        key = tuple(getattr(row, name) for name in self.root.key)
        return key if len(key) > 1 else key[0]

    def _same(self, key: Any) -> list:
        key = key if isinstance(key, tuple) else (key,)
        if len(key) != len(self.root.key):
            raise ValueError(f"{self.model.__name__}: 기본 키는 {', '.join(self.root.key)} 입니다")
        return [getattr(self.model, name) == value for name, value in zip(self.root.key, key)]

    def _kept(self, session: Session, row: M, conditions: list) -> Any:
        """저장한 행의 번호. `where` 를 벗어났으면 거절한다. 막지 않으면 고친 값으로 남의 문서가 된다."""
        key = self._key(row)
        if conditions:
            statement = select(getattr(self.model, self.root.key[0])).where(*self._same(key), *conditions)
            if session.exec(statement).first() is None:
                _bad("볼 수 있는 범위를 벗어나는 값으로는 저장할 수 없습니다", 403)
        return key

    def _one(self, session: Session, key: Any, conditions: list, options: Sequence, *, lock: bool = False) -> M:
        statement = select(self.model).where(*self._same(key), *conditions).options(*options)
        if lock:  # shortcut: SQLite 는 행을 잠그지 않는다. 여럿이 함께 쓰면 PostgreSQL 을 쓴다
            statement = statement.with_for_update(of=self.model)
            # 이 세션이 읽어 둔 값은 낡았거나 목록에 지운 줄이 빠져 있을 수 있어 새로 읽는다
            statement = statement.execution_options(populate_existing=True)
        row = _ask(lambda: session.exec(statement).unique().one_or_none())
        return row if row is not None else _bad("찾을 수 없습니다", 404)

    def _open(
        self,
        session: Session,
        key: Any,
        conditions: list,
        version: Optional[int],
        *,
        options: Sequence = (),
        gone: bool = False,
    ) -> M:
        """고칠 행을 잠그고 읽는다. 판을 견주고 올린다."""
        state = [getattr(self.model, self.root.deleted) == True] if gone else self.root.live(self.model)
        row = self._one(session, key, [*state, *conditions], options, lock=True)
        if self.root.version and version is not None and getattr(row, self.root.version) != version:
            _bad("다른 사람이 먼저 고쳤습니다. 다시 불러온 뒤 고치세요", 409)
        _step(self.root, row)
        return row

    def _save(
        self, session: Session, key: Any, data: BaseModel, where: Any, version: Optional[int], *, whole: bool
    ) -> Any:
        conditions = self._scope(where)
        with _all_or_nothing(session, self.model, key):
            row = self._open(session, key, conditions, version, options=_named(self.root, [data]))
            with session.no_autoflush:  # 덜 채운 행이 먼저 나가면 DB 의 거절이 409 로 바뀌지 않는다
                self._fill(session, self.root, row, data, whole=whole, new=False)
            _ask(session.flush)
            return self._kept(session, row, conditions)

    def _fill(
        self,
        session: Session,
        node: Node,
        row: Any,
        data: BaseModel,
        *,
        whole: bool,
        new: bool,
        parent: Any = None,
        at: str = "",
        fixed: Collection[str] = (),
    ) -> None:
        """입력을 행에 옮긴다. `whole` 이면 안 보낸 칸도 입력 모델의 기본값으로 채운다. `fixed` 는 서버가 정한 칸이다."""
        sent = data.model_fields_set
        names = [name for name in type(data).model_fields if (whole or name in sent) and name not in fixed]
        names.sort(key=lambda name: name in node.lists)  # 줄이 부모의 번호를 보므로 목록은 나중에
        values = data.model_dump(include={name for name in names if name in node.columns}, by_alias=False)
        if new and node.deleted:
            setattr(row, node.deleted, False)
        for name in names:
            here = f"{at}{name}"
            if name in node.lists:
                # 목록을 아예 안 보냈으면 줄을 그대로 둔다. 비우려면 [] 를 보낸다
                if name in sent or (new and getattr(data, name)):
                    self._list(session, node.lists[name], row, getattr(data, name), whole=whole, at=here)
            elif name == (node.deleted or "deleted"):
                if getattr(data, name):
                    _bad(f"{here}: 새 줄을 지울 수는 없습니다" if at else f"{here}: 지울 때는 delete 를 부릅니다")
            elif name in node.parent:
                if values[name] is not None and values[name] != getattr(parent, node.parent[name]):
                    _bad(f"{here}: 다른 문서로 옮길 수 없습니다")
            elif name in node.key:
                if values[name] is None or values[name] == getattr(row, name):
                    continue
                if not new or _generated(node):
                    _bad(f"{here}: 번호는 바꿀 수 없습니다")
                setattr(row, name, values[name])
            elif name == node.version:
                raise ValueError(f"{type(data).__name__}.{name}: 판은 입력 모델이 아니라 version= 으로 넘깁니다")
            elif name in values:
                if values[name] is None:
                    if new and name not in sent:
                        continue  # 테이블의 기본값
                    if not node.columns[name].nullable:
                        _bad(f"{here}: 비울 수 없습니다")
                    if new and _by_default(node.columns[name]):
                        values[name] = null()  # None 이면 SQLAlchemy 가 안 보낸 칸으로 보고 기본값을 넣는다
                setattr(row, name, values[name])
            elif name in tree(node.model).lists:
                if getattr(data, name):
                    _bad(f"{here}: 자기 자신을 가리키는 목록은 한 층까지만 고칩니다")
            else:
                raise ValueError(
                    f"{type(data).__name__}.{name}: {node.model.__name__} 에 쓸 수 있는 열이나 하위 목록이 아닙니다. "
                    f"있는 것: {', '.join(sorted({*node.columns, *node.lists}))}"
                )
        if new:
            for name, column in node.columns.items():
                filled = column.nullable or _by_default(column) or name in node.parent
                if not filled and getattr(row, name) is None:
                    _bad(f"{at}{name}: 값이 필요합니다")

    def _list(self, session: Session, node: Node, parent: Any, items: Any, *, whole: bool, at: str) -> None:
        """줄은 기본 키로 찾는다. `whole` 이면 목록에 없는 줄을 지운다."""
        if items is None:
            _bad(f"{at}: 목록이어야 합니다")
        rows = getattr(parent, node.link.key)
        own = [name for name in node.key if name not in node.parent]
        found = {tuple(getattr(row, name) for name in own): row for row in rows}  # 지운 줄까지
        sent, added, removed = set(), [], []
        for i, item in enumerate(items):
            here, row = f"{at}[{i}]", None
            key = tuple(getattr(item, name, None) for name in own)
            if None not in key:
                if key in sent:
                    _bad(f"{here}: 같은 줄을 두 번 보냈습니다")
                sent.add(key)
                row = found.get(key)
                if _generated(node):  # 번호를 사람이 정하는 줄은 새로 넣거나, 지운 줄을 되살린다
                    if row is None:  # 남의 문서의 줄도 없는 줄이라고만 답한다
                        _bad(f"{here}: 이 문서에 없는 줄입니다")
                    if _gone(node, row):
                        _bad(f"{here}: 이미 지운 줄입니다")
            if row is None or _gone(node, row):
                if row is None:
                    row = node.model()
                    added.append(row)
                else:
                    _blank(node, row)
                    _step(node, row)
                self._fill(session, node, row, item, whole=True, new=True, parent=parent, at=f"{here}.")
            elif getattr(item, node.deleted or "deleted", False):
                removed.append(row)
            else:
                _step(node, row)
                self._fill(session, node, row, item, whole=whole, new=False, parent=parent, at=f"{here}.")
        if whole:
            removed += [row for key, row in found.items() if key not in sent and not _gone(node, row)]
        for row in removed:
            _step(node, row)
            _remove(session, node, row)
        if added and removed and not node.deleted:
            _ask(session.flush)  # 한 번에 내보내면 INSERT 가 DELETE 보다 먼저 나가 같은 값끼리 부딪힌다
        rows.extend(added)


def _bad(message: str, status: int = 400) -> NoReturn:
    raise HTTPException(status_code=status, detail=message)


@contextmanager
def _all_or_nothing(session: Session, model: type, key: Any = None) -> Iterator[None]:
    """거절하면 이 안에서 바꾼 것을 DB 와 세션에서 함께 되돌린다. 앱이 오류를 잡고 commit 해도 남지 않는다."""
    _ask(session.flush)  # 앱이 먼저 바꾼 것은 되돌리지 않는다
    connection = session.connection({"mapper": model})
    begun = connection.dialect.name == "sqlite" and _begin_sqlite(connection)
    lists = [] if key is None else _loaded_lists(session.identity_map.get(identity_key(model, key)))
    try:
        with _ask(session.begin_nested):
            yield
    except BaseException:
        if begun and connection.connection.driver_connection.in_transaction:
            connection.exec_driver_sql("ROLLBACK")  # 되돌릴 것이 없는데 쓰기 잠금을 쥐고 있지 않는다
        for row, name, items in lists:
            set_committed_value(row, name, items)  # 고치려고 새로 읽은 목록에는 지운 줄까지 들어 있다
        raise


def _begin_sqlite(connection: Connection) -> bool:
    """쓰기 잠금을 쥐고 트랜잭션을 연다. 이미 열려 있으면 False.

    파이썬의 SQLite 드라이버는 SAVEPOINT 앞에 BEGIN 을 보내지 않는다. 그대로면 맨 바깥 세이브포인트를 닫을 때 저장이 확정된다.
    """
    driver = connection.connection.driver_connection
    mode = getattr(getattr(driver, "_conn", driver), "autocommit", None)  # aiosqlite 는 sqlite3 의 연결을 `_conn` 에 싸 둔다
    if mode is True:
        raise ValueError(
            'SQLite 연결의 autocommit=True 는 session.commit() 을 무시합니다. connect_args 에서 "autocommit": True 를 뺍니다'
        )
    if mode is not False and connection.in_nested_transaction():
        raise ValueError(
            "이 SQLite 연결에서는 앱의 begin_nested() 안에서 저장하면 rollback 해도 남을 수 있습니다. begin_nested() 를 빼거나, "
            'create_engine(..., connect_args={"autocommit": False}) 로 연결합니다'
        )
    if driver.in_transaction:
        return False
    connection.exec_driver_sql("BEGIN IMMEDIATE")
    return True


def _loaded_lists(top: Any) -> list[tuple[Any, str, list]]:
    """세션이 이미 읽어 둔 문서의 목록. 몇 층이든."""
    found, rows, seen = [], [top] if top is not None else [], set()
    for row in rows:
        state = inspect(row)
        if state in seen:
            continue
        seen.add(state)
        for link in state.mapper.relationships:
            if link.uselist and link.key in state.dict:
                items = list(collection_adapter(state.dict[link.key]))
                found.append((row, link.key, items))
                rows.extend(items)
    return found


def _ask(work: Callable[[], T]) -> T:
    """DB 의 거절을 요청의 오류로 바꾼다. SQL 은 답에 싣지 않는다."""
    try:
        return work()
    except IntegrityError as exc:
        raise HTTPException(409, "저장할 수 없습니다. 이미 있는 값이거나 다른 자료와 이어져 있습니다") from exc
    except (DataError, OverflowError, UnicodeEncodeError) as exc:  # 뒤의 둘은 드라이버가 보내기 전에 낸다
        raise HTTPException(400, "열에 들어갈 수 없는 값이 있습니다") from exc


def _gone(node: Node, row: Any) -> bool:
    return bool(node.deleted and getattr(row, node.deleted))


def _step(node: Node, row: Any) -> None:
    """판을 하나 올린다."""
    if node.version:
        setattr(row, node.version, (getattr(row, node.version) or 0) + 1)


def _blank(node: Node, row: Any) -> None:
    """되살릴 줄을 새 줄과 같은 처음 값으로 돌린다. 안 보낸 칸에 지우기 전 값이 남지 않는다."""
    fresh = node.model()
    for name, column in node.columns.items():
        value = getattr(fresh, name)
        if name not in (*node.key, *node.parent, node.version) and not (value is None and _by_default(column)):
            setattr(row, name, value)


def _remove(session: Session, node: Node, row: Any) -> None:
    if node.deleted:
        setattr(row, node.deleted, True)  # 아래 줄에는 표시하지 않는다
    else:
        _refuse_if_used(session, row)
        session.delete(row)  # 함께 지울 것은 모델의 관계에 적은 cascade 가 정한다


def _refuse_if_used(session: Session, row: Any) -> None:
    """cascade 를 적지 않은 목록에 행이 남아 있으면 거절한다. SQLAlchemy 는 그 행들의 외래 키를 말없이 비운다."""
    table, sqlite = inspect(type(row)).local_table, session.get_bind(type(row)).dialect.name == "sqlite"
    # SQLite 는 지운 마지막 번호를 다음 새 행에 다시 준다. 앞 행을 고치려던 늦은 요청이 새 행을 고친다
    if (
        table.autoincrement_column is not None
        and not table.dialect_options["sqlite"]["autoincrement"]
        and sqlite
    ):
        raise ValueError(
            f"{type(row).__name__}: SQLite 는 지운 번호를 새 행에 다시 줍니다. 모델에 "
            '__table_args__ = {"sqlite_autoincrement": True} 를 적고 테이블을 다시 만들거나, Deleted 표시를 답니다'
        )
    for link in inspect(type(row)).relationships:
        if link.direction is not ONETOMANY or link.viewonly:
            continue
        below = select(link.mapper.class_).where(with_parent(row, link.class_attribute))
        # 아래 행의 N:M 목록도 get 이 지운 것을 빼고 읽었을 수 있다. 연결이 남지 않게 비워 둔다
        below = below.execution_options(populate_existing=True)
        if link.passive_deletes:
            # DB 가 알아서 지운다. SQLite 는 그 줄의 번호도 다시 주므로 같은 확인을 한다
            keys = [key for column in link.remote_side for key in column.foreign_keys]
            if sqlite and any((key.ondelete or "").upper() == "CASCADE" for key in keys):
                for child in session.exec(below).unique():
                    _refuse_if_used(session, child)
        elif link.cascade.delete:
            children = session.exec(below).unique().all()
            # cascade 가 볼 목록을 채워 둔다. get 이 지운 줄을 빼고 읽은 행이면 다시 읽을 때도 그 줄이 빠진다
            set_committed_value(row, link.key, children if link.uselist else next(iter(children), None))
            for child in children:
                _refuse_if_used(session, child)
        elif session.exec(below.limit(1)).first():
            _bad(f"{link.key}: 이어진 자료가 있어 지울 수 없습니다", 409)


def _by_default(column: Column) -> bool:
    """안 적으면 DB 나 SQLAlchemy 가 채우는 열"""
    auto = column is column.table.autoincrement_column
    return auto or column.default is not None or column.server_default is not None


def _generated(node: Node) -> bool:
    """줄의 번호를 서버나 DB 가 정하는가. 아니면 사람이 정하는 번호다."""
    key = [node.columns[name] for name in node.key]
    return any(_by_default(column) and not getattr(column.default, "is_scalar", False) for column in key)


def _named(node: Node, items: Sequence[BaseModel]) -> list:
    """요청이 이름 댄 목록만 읽는다. 칸 하나를 고치려고 문서 전체를 읽지 않는다."""
    out = []
    for name, child in node.lists.items():
        sent = [rows for item in items if name in item.model_fields_set and (rows := getattr(item, name)) is not None]
        if sent:
            below = _named(child, [row for rows in sent for row in rows])
            out.append(selectinload(getattr(node.model, name)).options(*below))
    return out


def partial(model: type[BaseModel]) -> type[BaseModel]:
    """모든 칸을 안 보내도 되는 입력 모델. 하위 목록의 모델도 같다. null 을 받을지는 원래 타입이 정한다."""
    title = f"{model.__name__}Patch"

    def loose(kind: Any) -> Any:
        args = get_args(kind)
        if get_origin(kind) in (Union, UnionType):
            return Union[tuple(loose(arg) for arg in args)]
        # shortcut: JSON 열에 담는 모델의 목록도 느슨해진다. 그런 칸이 있으면 고치는 모델을 직접 적는다
        if get_origin(kind) is list and isinstance(args[0], type) and issubclass(args[0], BaseModel):
            return list[title if args[0] is model else partial(args[0])]
        return kind

    fields: dict[str, Any] = {}
    for name, info in model.model_fields.items():
        info = copy(info)
        info.annotation = loose(info.annotation)
        if info.is_required():
            info.default = None
        fields[name] = (info.annotation, info)
    return create_model(title, __base__=model, **fields)
