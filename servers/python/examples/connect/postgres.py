import os

from sqlalchemy import create_engine
from sqlmodel import Session

# 예: postgresql+psycopg://app:비밀번호@localhost/shop
engine = create_engine(os.environ["DATABASE_URL"])


def get_session():
    with Session(engine) as session:
        yield session
