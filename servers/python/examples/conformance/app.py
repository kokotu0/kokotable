"""공통 시험 묶음(tests/conformance/)의 Python 기준 백엔드 — 씨앗 DB 위에 표 열을 TableQuery 로 연다.

    python -m examples.conformance.app --port 8790                 # servers/python/ 에서, SQLite 임시 파일
    python -m examples.conformance.app --port 8790 --url postgresql+psycopg://...

- POST /{table}/query  TableRequest → TableResponse (kokotable_server.fastapi 의 라우터 그대로)
- POST /{table}/pivot  {"request": SourceRequest, "spec": PivotSpec} → PivotLongResult
- 잘못된 요청은 400 {"detail": "..."}

표 선언(무엇을 열고 무엇을 숨기는지, 관계 · soft delete · 계산 필드)은 tests/conformance/seed/tables.json 을
이 파일의 모델과 응답 모양으로 옮긴 것이다. pytest 실행기(tests/test_conformance.py)도 같은 선언을 쓴다 —
HTTP 로 보든 함수로 보든 같은 백엔드를 시험한다.
"""

# from __future__ import annotations 를 쓰지 않는다 — SQLModel 이 List["OrderItem"] 관계를 글자로 받으면 풀지 못한다
import argparse
import json
import os
import tempfile
from datetime import date, datetime
from pathlib import Path
from typing import Any, Dict, Iterator, List, Optional

from pydantic import BaseModel, computed_field
from sqlalchemy import Boolean, Column, Date, DateTime, Engine, create_engine, text
from sqlalchemy.dialects import sqlite
from sqlalchemy.orm import registry
from sqlmodel import Relationship, Session, SQLModel, select

from kokotable_server import ALL_ROWS, Field, PivotSpec, TableQuery
from examples.demo_shop.aggregations import p90
from kokotable_server.sqlite_compat import register_sqlite_functions

REPO_ROOT = Path(os.environ.get("KOKO_FRONTEND_ROOT") or Path(__file__).resolve().parents[4])
CONFORMANCE = REPO_ROOT / "tests/conformance"
SEED_ROWS = CONFORMANCE / "seed/rows.json"

# 씨앗은 SQLite 에 시각을 'YYYY-MM-DD HH:MM:SS' 글자로 넣는다(README '씨앗'). SQLAlchemy 기본 꼴은 마이크로초까지 붙여
# 같은 순간도 글자 비교에서 어긋나므로('…00:00' < '…00:00.000000') 넣는 꼴과 같은 꼴로 묶는다.
_SQLITE_DATETIME = sqlite.DATETIME(
    storage_format="%(year)04d-%(month)02d-%(day)02d %(hour)02d:%(minute)02d:%(second)02d"
)


def _datetime(nullable: bool) -> Any:
    return Field(sa_column=Column(DateTime().with_variant(_SQLITE_DATETIME, "sqlite"), nullable=nullable))


class ConformanceTable(SQLModel, registry=registry()):
    """이 묶음의 테이블만 담는 등록부 — 같은 프로세스의 다른 시험 모델(orders 등)과 이름이 섞이지 않는다."""


# ── 테이블 (schema.*.sql 과 같은 열) ──────────────────────────────


class Customer(ConformanceTable, table=True):
    __tablename__ = "customers"

    idx: int = Field(primary_key=True)
    name: str
    grade: str
    region: Optional[str] = None


class Order(ConformanceTable, table=True):
    __tablename__ = "orders"

    idx: int = Field(primary_key=True)
    order_no: str
    name: Optional[str] = None
    status: str
    amount: Optional[int] = None
    rate: Optional[float] = None
    region: Optional[str] = None
    memo: Optional[str] = None
    paid: Optional[bool] = Field(default=None, sa_column=Column(Boolean, nullable=True))
    created_at: datetime = _datetime(nullable=False)
    due_date: Optional[date] = Field(default=None, sa_column=Column(Date, nullable=True))
    planned_process_date: Optional[datetime] = _datetime(nullable=True)
    customer_idx: int = Field(foreign_key="customers.idx")
    secret: str
    deleted: Optional[bool] = Field(default=False, deleted=True)

    customer: Customer = Relationship(sa_relationship_kwargs={"lazy": "selectin"})
    items: List["OrderItem"] = Relationship(back_populates="order")


class OrderItem(ConformanceTable, table=True):
    __tablename__ = "order_items"

    idx: int = Field(primary_key=True)
    order_idx: int = Field(foreign_key="orders.idx")
    sku: str
    unit_price: int
    qty: int
    deleted: Optional[bool] = Field(default=False, deleted=True)

    order: Optional[Order] = Relationship(back_populates="items")


class ParityRow(ConformanceTable, table=True):
    __tablename__ = "parity_rows"

    idx: int = Field(primary_key=True)
    name: Optional[str] = None
    amount: Optional[int] = None


class PercentileRow(ConformanceTable, table=True):
    __tablename__ = "percentile_rows"

    idx: int = Field(primary_key=True)
    name: str
    amount: Optional[int] = None


class StageRow(ConformanceTable, table=True):
    __tablename__ = "stage_rows"

    idx: int = Field(primary_key=True)
    name: str
    region: Optional[str] = None
    score: Optional[int] = None
    amount: Optional[float] = None


class PeriodRow(ConformanceTable, table=True):
    __tablename__ = "period_rows"

    idx: int = Field(primary_key=True)
    name: str
    created_at: datetime = _datetime(nullable=False)


class Shipment(ConformanceTable, table=True):
    __tablename__ = "shipments"

    idx: int = Field(primary_key=True)
    no: str
    status: str
    amount: int
    customer_idx: Optional[int] = Field(default=None, foreign_key="customers.idx")

    customer: Optional[Customer] = Relationship()
    lines: List["ShipmentLine"] = Relationship()


class ShipmentLine(ConformanceTable, table=True):
    __tablename__ = "shipment_lines"

    idx: int = Field(primary_key=True)
    shipment_idx: int = Field(foreign_key="shipments.idx")
    product: str
    qty: int
    deleted: Optional[bool] = Field(default=False, deleted=True)

    parts: List["ShipmentPart"] = Relationship()


class ShipmentPart(ConformanceTable, table=True):
    __tablename__ = "shipment_parts"

    idx: int = Field(primary_key=True)
    line_idx: int = Field(foreign_key="shipment_lines.idx")
    part: str
    qty: int
    deleted: Optional[bool] = Field(default=False, deleted=True)


# ── 응답 모양 = 클라이언트가 이름 댈 수 있는 경계 (tables.json 의 exposed · relations.columns) ──


class CustomerRow(SQLModel):
    idx: int
    name: str
    grade: str
    region: Optional[str] = None


class OrderItemRef(SQLModel):
    idx: int
    sku: str
    unit_price: int
    qty: int


class OrderRow(SQLModel):
    # secret · customer_idx · deleted 는 싣지 않는다 — 그래서 그 열로 거르면 400 이다
    idx: int
    order_no: str
    name: Optional[str] = None
    status: str
    amount: Optional[int] = None
    rate: Optional[float] = None
    region: Optional[str] = None
    memo: Optional[str] = None
    paid: Optional[bool] = None
    created_at: datetime
    due_date: Optional[date] = None
    planned_process_date: Optional[datetime] = None
    customer: CustomerRow
    items: List[OrderItemRef]


class OrderItemRow(SQLModel):
    idx: int
    order_idx: int
    sku: str
    unit_price: int
    qty: int

    # 계산 필드 — DB 에 없는 열. TableQuery 가 이 getter 를 SQL 식(unit_price * qty)으로 옮겨 필터 · 정렬 · 묶기 · 집계를 DB 에서 한다
    @computed_field
    @property
    def line_total(self) -> int:
        return self.unit_price * self.qty


class ParityRowOut(BaseModel):
    model_config = {"from_attributes": True, "extra": "allow"}

    idx: int
    name: Optional[str] = None
    amount: Optional[int] = None


class StageRowOut(BaseModel):
    model_config = {"from_attributes": True, "extra": "allow"}

    idx: int
    name: str
    region: Optional[str] = None
    score: Optional[int] = None
    amount: Optional[float] = None


class PeriodRowOut(SQLModel):
    idx: int
    name: str
    created_at: datetime


class ShipmentPartRef(SQLModel):
    idx: int
    part: str
    qty: int


class ShipmentLineRef(SQLModel):
    idx: int
    product: str
    qty: int
    parts: List[ShipmentPartRef]


class ShipmentRow(SQLModel):
    idx: int
    no: str
    status: str
    amount: int
    customer: Optional[CustomerRow] = None
    lines: List[ShipmentLineRef]


class ShipmentLineRow(ShipmentLineRef):
    shipment_idx: int


class ShipmentPartRow(ShipmentPartRef):
    line_idx: int


# ── 서버 표 선언 (tables.json 과 같은 뜻) ──────────────────────────────

TABLES: Dict[str, TableQuery] = {
    "customers": TableQuery(
        select(Customer), request=CustomerRow, response=CustomerRow, search=["name", "grade", "region"]
    ),
    "orders": TableQuery(
        select(Order),
        request=OrderRow,
        response=OrderRow,
        # 클라이언트 실행기와 같은 칸을 찾게 적는다 — 자동 탐색에 맡기면 N:1 대상의 글자 칸까지 훑어 답이 갈린다
        search=["order_no", "name", "status", "region", "memo", "customer.name"],
        aggregations=[p90],
    ),
    "order_items": TableQuery(
        select(OrderItem), request=OrderItemRow, response=OrderItemRow, search=["sku"]
    ),
    "parity_rows": TableQuery(
        select(ParityRow), request=ParityRowOut, response=ParityRowOut, search=["name"]
    ),
    "percentile_rows": TableQuery(
        select(PercentileRow), request=ParityRowOut, response=ParityRowOut, search=["name"], aggregations=[p90]
    ),
    "stage_rows": TableQuery(
        select(StageRow), request=StageRowOut, response=StageRowOut, search=["name", "region"]
    ),
    "period_rows": TableQuery(
        select(PeriodRow), request=PeriodRowOut, response=PeriodRowOut, search=["name"]
    ),
    "shipments": TableQuery(
        select(Shipment), request=ShipmentRow, response=ShipmentRow, search=["no", "status"]
    ),
    "shipment_lines": TableQuery(
        select(ShipmentLine), request=ShipmentLineRow, response=ShipmentLineRow, search=["product"]
    ),
    "shipment_parts": TableQuery(
        select(ShipmentPart), request=ShipmentPartRow, response=ShipmentPartRow, search=["part"]
    ),
}


# ── 씨앗 ──────────────────────────────


def _statements(sql: str) -> List[str]:
    body = "\n".join(line for line in sql.splitlines() if not line.lstrip().startswith("--"))
    return [part.strip() for part in body.split(";") if part.strip()]


_DATETIME_COLUMNS = {"created_at", "planned_process_date"}
_DATE_COLUMNS = {"due_date"}
_BOOLEAN_COLUMNS = {"paid", "deleted"}


def _stored(dialect: str, column: str, value: Any) -> Any:
    """rows.json 의 값 → README '씨앗' 이 정한 저장 꼴."""
    if value is None:
        return None
    if column in _DATETIME_COLUMNS:
        moment = datetime.fromisoformat(value)
        return moment.strftime("%Y-%m-%d %H:%M:%S") if dialect == "sqlite" else moment
    if column in _DATE_COLUMNS:
        return value if dialect == "sqlite" else date.fromisoformat(value)
    if column in _BOOLEAN_COLUMNS and dialect == "sqlite":
        return 1 if value else 0
    return value


def seed_rows() -> Dict[str, List[Dict[str, Any]]]:
    data = json.loads(SEED_ROWS.read_text(encoding="utf-8"))
    return {name: rows for name, rows in data.items() if not name.startswith("$")}


def load_seed(engine: Engine, *, with_rows: bool = True) -> Engine:
    """DDL(schema.<방언>.sql)을 돌리고 rows.json 을 넣는다. ORM 이 아니라 날 SQL 로 넣어 다른 언어의 백엔드와 같은 바이트가 된다."""
    dialect = engine.dialect.name
    register_sqlite_functions(engine)
    ddl = (CONFORMANCE / f"seed/schema.{'postgres' if dialect == 'postgresql' else dialect}.sql").read_text(
        encoding="utf-8"
    )
    with engine.begin() as conn:
        for statement in _statements(ddl):
            conn.exec_driver_sql(statement)
        if with_rows:
            for table, rows in seed_rows().items():
                if not rows:
                    continue
                columns = list(rows[0].keys())
                insert = text(
                    f"INSERT INTO {table} ({', '.join(columns)}) VALUES ({', '.join(':' + c for c in columns)})"
                )
                conn.execute(insert, [{c: _stored(dialect, c, row.get(c)) for c in columns} for row in rows])
    return engine


def sqlite_engine(path: Optional[str] = None) -> Engine:
    """씨앗을 넣은 SQLite — path 가 없으면 메모리(연결 하나를 나눠 씀)."""
    from sqlalchemy.pool import StaticPool

    if path is None:
        engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    else:
        engine = create_engine(f"sqlite:///{path}", connect_args={"check_same_thread": False})
    return engine


def database_engine(url: str, **kwargs: Any) -> Engine:
    """다른 언어의 실행기와 같은 주소(postgresql://…)를 받는다 — SQLAlchemy 에는 드라이버(psycopg)를 붙여 넘긴다."""
    if url.startswith("postgresql://") or url.startswith("postgres://"):
        url = "postgresql+psycopg://" + url.split("://", 1)[1]
    return create_engine(url, **kwargs)


def reset_postgres(engine: Engine) -> None:
    """시험 DB 의 public 스키마를 비운다 — 같은 DB 로 여러 번 돌려도 씨앗이 겹치지 않는다."""
    with engine.begin() as conn:
        conn.exec_driver_sql("DROP SCHEMA public CASCADE")
        conn.exec_driver_sql("CREATE SCHEMA public")


# ── HTTP ──────────────────────────────


def create_app(engine: Engine):
    from fastapi import Depends, FastAPI
    from fastapi.responses import JSONResponse
    from fastapi.exceptions import RequestValidationError
    from fastapi.exception_handlers import request_validation_exception_handler

    from kokotable_server.fastapi import SourceBody, table_query_router

    class PivotBody(BaseModel):
        request: Optional[SourceBody] = None
        spec: PivotSpec

    def get_session() -> Iterator[Session]:
        with Session(engine) as session:
            yield session

    def pivot_route(name: str, table: TableQuery):
        # SQLModel의 문자열 필드만으로는 열거형 선언을 알 수 없다.
        meta = {key: {"type": "enum"} for key, col in tables[name]["columns"].items() if col["type"] == "enum"}

        def pivot(body: PivotBody, session: Session = Depends(get_session)) -> JSONResponse:
            result = table.pivot(session, body.spec, body.request, meta=meta)
            return JSONResponse(result.model_dump(mode="json"))

        return pivot

    app = FastAPI(title="kokotable conformance (Python)")
    @app.exception_handler(RequestValidationError)
    async def invalid_request(request, exc):
        # whole.mjs 가 네 서버의 상태를 글자까지 견주려고 422 를 400 으로 바꾼다 — 라우터의 답이 아니다
        if not request.url.path.endswith("/pivot"):
            if request.method == "POST":
                for error in exc.errors():
                    loc = error["loc"]
                    if loc[1:2] == ("filterStages",) and error["type"] == "value_error" and loc[-1] == "columnFilters":
                        detail = "filterStages: 같은 단계에 빈 열 ID나 중복된 열 ID가 있다"
                    elif loc[1:] in (("pagination",), ("groupExpansion",)):
                        detail = f"request: 계약(table-request.schema.json)에 맞지 않는다 — /{loc[1]} must be object"
                    elif loc[1:] in (
                        ("pagination", "pageIndex"), ("pagination", "pageSize"),
                        ("groupExpansion", "offset"), ("groupExpansion", "limit"),
                    ):
                        rule = "must be >= 0" if error["type"] == "greater_than_equal" else "must be integer"
                        detail = f"request: 계약(table-request.schema.json)에 맞지 않는다 — /{loc[1]}/{loc[2]} {rule}"
                    else:
                        continue
                    return JSONResponse({"detail": detail}, status_code=400)
            return await request_validation_exception_handler(request, exc)
        detail = "spec: 피벗 스펙이 올바르지 않습니다"
        for error in exc.errors():
            reason = str(error.get("ctx", {}).get("error", ""))
            if reason.startswith(("sort.value ", "sort.column ", "group_column ")):
                detail = f"spec: {reason}"
        return JSONResponse({"detail": detail}, status_code=400)

    tables = json.loads((CONFORMANCE / "seed/tables.json").read_text(encoding="utf-8"))["tables"]
    for name, table in TABLES.items():
        app.include_router(table_query_router(table, get_session, scope=ALL_ROWS, prefix=f"/{name}", allow_get=False))
        app.post(f"/{name}/pivot")(pivot_route(name, table))
    return app


def main() -> None:
    import uvicorn
    from kokotable_server.query.filters.date import set_now

    set_now(lambda: datetime(2026, 2, 15, 12))

    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--port", type=int, required=True)
    parser.add_argument("--url", help="SQLAlchemy URL(Postgres 등). 없으면 SQLite 임시 파일")
    args = parser.parse_args()

    if args.url:
        engine = database_engine(args.url)
        if engine.dialect.name == "postgresql":
            reset_postgres(engine)
    else:
        handle, path = tempfile.mkstemp(prefix="koko-conformance-", suffix=".db")
        os.close(handle)
        os.unlink(path)
        engine = sqlite_engine(path)
    load_seed(engine)
    # 밖에서 닿지 않게 늘 루프백에만 연다
    uvicorn.run(create_app(engine), host="127.0.0.1", port=args.port, log_level="warning")


if __name__ == "__main__":
    main()


__all__ = ["TABLES", "create_app", "database_engine", "load_seed", "reset_postgres", "seed_rows", "sqlite_engine"]
