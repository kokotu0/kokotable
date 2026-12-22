"""문서 놀이터가 부르는 데모 백엔드 — 주문 30,000건이 든 쇼핑몰 DB 를 TableQuery 로 연다.

    uvicorn examples.demo_shop.app:app --port 8765          # servers/python/ 에서

- POST /{orders,customers,products,order_items}/query  TableRequest → TableResponse.
  `meta.debug.sql` 에 그 요청이 실행한 SQL(값을 채운 글)을 싣는다.
- POST /orders/pivot                     필터를 통과한 전체 주문을 축과 값에 따라 집계한다.
- POST /{실습 자료}/query · /{실습 자료}/pivot    실거래와 한국 차트 표의 조회와 피벗
- GET  /{orders,customers,products,order_items}/all    전체 행(JSON 배열) — 클라이언트 모드 비교용, gzip
  (order_items 는 품목 한 줄이 한 행이고 계산 열 line_total = 단가 × 수량이 실린다)
- GET  /schema                             모델 · TableQuery 소스, ER 도식, 행 수, 표마다 앞 5행
- GET  /lookups/{regions,categories}       선택지(글자 배열, 가나다순)
- GET  /lookups/products?category=         상품(idx · 이름 · 분류) — 종속 필터의 하위 선택지
- GET  /lookups/customers?region=&q=&limit= 고객(idx · 이름 · 등급 · 지역 · 시군)
- GET  /health

DB 는 `DEMO_DATA_DIR`(기본: 저장소의 .demo-data/) 의 demo-<지문>.db 다. 없으면 시드로 만든다 — Docker 이미지는
빌드 때 미리 구워 둔다(`python -m examples.demo_shop.build`). 읽기 전용으로 연다.
"""

from __future__ import annotations

import gzip
import hashlib
import os
import re
import threading
import time
from functools import lru_cache
from pathlib import Path
from typing import Any, Dict, Iterator, List, Optional

from fastapi import Depends, FastAPI, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, TypeAdapter
from sqlalchemy import create_engine, func, inspect as sa_inspect, select
from sqlalchemy.orm import selectinload
from sqlmodel import Session

from koko_table_server import CONTRACT_VERSION, PivotSpec, TableQuery, response_to_json
from koko_table_server.fastapi import QueryBody, SourceBody
from koko_table_server.sqlite_compat import register_sqlite_functions

from . import models, real_data, sql_capture, tablequery
from .models import Customer, CustomerRow, Order, OrderItem, OrderLineRow, OrderRow, Product, ProductRow
from .seed import build_database

DB_PATH = build_database()
DATA_DIR = DB_PATH.parent
# 같은 DB라도 응답 모델이나 /all 정렬이 바뀌면 구워 둔 응답을 새로 만든다.
FINGERPRINT = hashlib.sha256(
    DB_PATH.name.encode() + Path(models.__file__).read_bytes() + b"idx-desc"
).hexdigest()[:12]

# GitHub Pages 와 로컬 개발 서버. 다른 곳에서 띄운 문서는 DEMO_CORS_ORIGINS(쉼표)로 더한다
CORS_ORIGINS = ["https://kokotu0.github.io"] + [
    o.strip() for o in os.environ.get("DEMO_CORS_ORIGINS", "").split(",") if o.strip()
]
CORS_LOCAL = r"http://(localhost|127\.0\.0\.1)(:\d+)?"

engine = create_engine(
    f"sqlite:///file:{DB_PATH}?mode=ro&uri=true",
    connect_args={"check_same_thread": False},
)
register_sqlite_functions(engine)
sql_capture.install(engine)


def get_session() -> Iterator[Session]:
    with Session(engine) as session:
        yield session


# 자원 이름 → (TableQuery, 테이블 모델, 응답 모델)
RESOURCES: Dict[str, tuple[TableQuery, Any, Any]] = {
    "orders": (tablequery.orders, Order, OrderRow),
    "customers": (tablequery.customers, Customer, CustomerRow),
    "products": (tablequery.products, Product, ProductRow),
    "order_items": (tablequery.order_items, OrderItem, OrderLineRow),
}

app = FastAPI(title="koko-table demo shop", version=CONTRACT_VERSION)
app.add_middleware(GZipMiddleware, minimum_size=1024)
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_origin_regex=CORS_LOCAL,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


class PivotBody(BaseModel):
    request: Optional[SourceBody] = None
    spec: PivotSpec


def _pivot_route(name: str, table: TableQuery):
    def pivot(body: PivotBody, session: Session = Depends(get_session)) -> JSONResponse:
        result = table.pivot(session, body.spec, body.request)
        return JSONResponse(result.model_dump(mode="json"))

    pivot.__name__ = f"pivot_{name}"
    return pivot


app.post("/orders/pivot", tags=["orders"])(_pivot_route("orders", tablequery.orders))


def _query_route(name: str, table: TableQuery):
    def query(request: QueryBody, session: Session = Depends(get_session)) -> JSONResponse:
        started = time.perf_counter()
        with sql_capture.capture() as statements:
            response = table.run(session, request)
        payload = response_to_json(response)
        payload["meta"]["debug"] = {
            "sql": ";\n\n".join(statements) + ";",
            "statements": len(statements),
            "ms": round((time.perf_counter() - started) * 1000, 1),
        }
        return JSONResponse(payload)

    query.__name__ = f"query_{name}"
    return query


def _all_route(name: str):
    def all_rows(request: Request) -> Response:
        raw, packed = all_rows_payload(name)
        # 데이터는 이미지와 함께만 바뀐다 — 브라우저가 한 시간은 다시 받지 않게 한다
        headers = {"Cache-Control": "public, max-age=3600", "Vary": "Accept-Encoding"}
        if "gzip" in request.headers.get("accept-encoding", ""):
            return Response(packed, media_type="application/json", headers={**headers, "Content-Encoding": "gzip"})
        return Response(raw, media_type="application/json", headers=headers)

    all_rows.__name__ = f"all_{name}"
    return all_rows


for _name, (_table, _model, _row) in RESOURCES.items():
    app.post(f"/{_name}/query", tags=[_name])(_query_route(_name, _table))
    app.get(f"/{_name}/all", tags=[_name])(_all_route(_name))


for _name, _table in real_data.tables.items():
    app.post(f"/{_name}/query", tags=[_name])(_query_route(_name, _table))
    app.post(f"/{_name}/pivot", tags=[_name])(_pivot_route(_name, _table))


# ── 전체 행 (클라이언트 모드) ──────────────────────────────


def _load_all(name: str) -> bytes:
    _, model, row = RESOURCES[name]
    # 서버 목록의 기본 차례(idx 내림차순)와 같이 준다 — 클라이언트 모드의 정렬은 안정 정렬이라 동점 · 정렬 없음이 서버와 같은 차례가 된다
    statement = select(model).order_by(model.idx.desc())
    if model is Order:
        statement = statement.options(selectinload(Order.items))
    with Session(engine) as session:
        rows = [row.model_validate(r) for r in session.exec(statement).scalars()]
    return TypeAdapter(List[row]).dump_json(rows)


_all_rows: Dict[str, tuple[bytes, bytes]] = {}
# 막 깬 인스턴스에 첫 /all 요청이 몰리면 요청마다 3만 행을 따로 만들었다 — 한 번만 만들고 나머지는 기다린다
_all_rows_lock = threading.Lock()


def all_rows_payload(name: str) -> tuple[bytes, bytes]:
    """(JSON, gzip 한 JSON). 처음 부를 때 한 번 만들어 기억한다."""
    cached = _all_rows.get(name)
    if cached is None:
        with _all_rows_lock:
            cached = _all_rows.get(name)
            if cached is None:
                cached = _all_rows[name] = _build_all_rows(name)
    return cached


def _build_all_rows(name: str) -> tuple[bytes, bytes]:
    """이미지가 구워 둔 파일이 있으면 그것을, 없으면 DB 에서 만든다."""
    baked = DATA_DIR / f"{name}-{FINGERPRINT}.json.gz"
    if baked.exists():
        packed = baked.read_bytes()
        return gzip.decompress(packed), packed
    raw = _load_all(name)
    return raw, gzip.compress(raw, compresslevel=6, mtime=0)


def bake_all_rows() -> List[Path]:
    """`/all` 응답을 gzip 파일로 미리 쓴다(이미지 빌드 때)."""
    written = []
    for name in RESOURCES:
        path = DATA_DIR / f"{name}-{FINGERPRINT}.json.gz"
        path.write_bytes(gzip.compress(_load_all(name), compresslevel=9, mtime=0))
        written.append(path)
    return written


# ── 스키마 (놀이터의 모델 · TableQuery 패널) ──────────────────────

_MERMAID_TYPES = {"INTEGER": "int", "VARCHAR": "string", "DATETIME": "datetime", "FLOAT": "float", "BOOLEAN": "bool"}


def er_diagram() -> str:
    """테이블 메타데이터 → mermaid erDiagram."""
    tables = [m.__table__ for m in (Customer, Order, OrderItem, Product)]
    lines = ["erDiagram"]
    for table in tables:
        for fk in table.foreign_keys:
            parent = fk.column.table.name
            # 외래 키가 NOT NULL 이면 자식은 부모 없이 못 있다 — 부모 쪽은 정확히 하나
            lines.append(f'    {parent} ||--o{{ {table.name} : "{fk.parent.name}"')
    for table in tables:
        lines.append(f"    {table.name} {{")
        for column in table.columns:
            kind = _MERMAID_TYPES.get(re.sub(r"\(.*", "", str(column.type)).upper(), "string")
            keys = ["PK"] if column.primary_key else (["FK"] if column.foreign_keys else [])
            if column.unique:
                keys.append("UK")
            note = ' "nullable"' if column.nullable and not column.primary_key else ""
            lines.append(f"        {kind} {column.name}{(' ' + ','.join(keys)) if keys else ''}{note}")
        lines.append("    }")
    return "\n".join(lines)


@lru_cache(maxsize=1)
def schema_payload() -> Dict[str, Any]:
    counts: Dict[str, int] = {}
    samples: Dict[str, List[Dict[str, Any]]] = {}
    with Session(engine) as session:
        for model in (Order, OrderItem, Customer, Product):
            table = model.__table__
            counts[table.name] = session.exec(select(func.count()).select_from(table)).scalar_one()
            result = session.exec(select(table).order_by(table.c.idx).limit(5))
            samples[table.name] = [
                {k: (v.isoformat() if hasattr(v, "isoformat") else v) for k, v in row._mapping.items()}
                for row in result
            ]
    return {
        "modelsSource": Path(models.__file__).read_text(encoding="utf-8"),
        "tableQuerySource": Path(tablequery.__file__).read_text(encoding="utf-8"),
        "erDiagram": er_diagram(),
        "counts": counts,
        "samples": samples,
    }


@app.get("/schema")
def schema() -> JSONResponse:
    return JSONResponse(schema_payload())


# ── 선택지 (필터의 고르기 · 종속 필터) ──────────────────────────────


def _cache_for_an_hour(response: Response) -> None:
    # /all 과 같은 까닭 — 데이터는 이미지와 함께만 바뀐다
    response.headers["Cache-Control"] = "public, max-age=3600"


LOOKUP = {"tags": ["lookups"], "dependencies": [Depends(_cache_for_an_hour)]}


def _distinct(column) -> List[str]:
    with Session(engine) as session:
        return list(session.exec(select(column).distinct().order_by(column)).scalars())


@app.get("/lookups/regions", **LOOKUP)
def lookup_regions() -> List[str]:
    return _distinct(Customer.region)


@app.get("/lookups/categories", **LOOKUP)
def lookup_categories() -> List[str]:
    return _distinct(Product.category)


@app.get("/lookups/products", **LOOKUP)
def lookup_products(category: Optional[str] = None) -> List[Dict[str, Any]]:
    statement = select(Product.idx, Product.name, Product.category).order_by(Product.name, Product.idx)
    if category:
        statement = statement.where(Product.category == category)
    with Session(engine) as session:
        return [dict(row._mapping) for row in session.exec(statement)]


@app.get("/lookups/customers", **LOOKUP)
def lookup_customers(
    region: Optional[str] = None,
    q: Optional[str] = None,
    limit: int = Query(default=2000, ge=1, le=2000),
) -> List[Dict[str, Any]]:
    statement = select(Customer.idx, Customer.name, Customer.grade, Customer.region, Customer.city).order_by(
        Customer.name, Customer.idx
    )
    if region:
        statement = statement.where(Customer.region == region)
    if q:
        statement = statement.where(Customer.name.contains(q, autoescape=True))
    with Session(engine) as session:
        return [dict(row._mapping) for row in session.exec(statement.limit(limit))]


@app.get("/health")
def health() -> Dict[str, Any]:
    return {"ok": True, "contractVersion": CONTRACT_VERSION}


# 테이블 이름 확인용 — 모델과 DB 가 어긋나면 기동 때 드러난다
_missing = {m.__tablename__ for m in (Customer, Order, OrderItem, Product)} - set(sa_inspect(engine).get_table_names())
if _missing:
    raise RuntimeError(f"데모 DB 에 테이블이 없다: {sorted(_missing)} — {DB_PATH} 를 지우고 다시 띄운다")
