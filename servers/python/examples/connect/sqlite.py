import os

from sqlalchemy import create_engine
from sqlmodel import Session

from kokotable_server.sqlite_compat import register_sqlite_functions

# 예: sqlite:///shop.db
engine = create_engine(os.environ["DATABASE_URL"])
# 검색이 쓰는 함수가 SQLite 에는 없어 연결마다 등록한다
register_sqlite_functions(engine)


def get_session():
    with Session(engine) as session:
        yield session
