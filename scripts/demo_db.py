"""네 서버가 읽는 쇼핑몰·실습 SQLite 파일을 준비하고 절대 경로를 출력한다.

    python3 scripts/demo_db.py [demo.db 경로]

주문은 시각 순으로 번호를 매기므로 idx 가 클수록 최근 주문이다.
"""

from __future__ import annotations

import os
import random
import runpy
import shutil
import sqlite3
import sys
from contextlib import closing
from datetime import datetime, timedelta
from pathlib import Path
from tempfile import NamedTemporaryFile

ROOT = Path(__file__).resolve().parents[1]
# 기존 DB 이름의 지문이다. 데이터나 스키마를 바꾸면 새 판을 부여한다.
DATA_VERSION = "real-data-5"
DB_NAME = f"demo-{DATA_VERSION}.db"
LEGACY_DB = ROOT / "servers/python/examples/demo_shop/data/demo-83ef4f6da176.db"

SEED = 20261210
CUSTOMERS = 2_000
PRODUCTS = 300
ORDERS = 30_000

START = datetime(2024, 12, 1)
END = datetime(2026, 12, 1)

SURNAMES = "김이박최정강조윤장임한오서신권황안송류홍전고문양손배백허남심노하곽성차주우구민유나진지엄채원천방공현함변염여추도소석선설마길연위표명기반왕금옥육인맹제모"
GIVEN = [
    "민준",
    "서준",
    "도윤",
    "예준",
    "시우",
    "하준",
    "주원",
    "지호",
    "지후",
    "준우",
    "서연",
    "서윤",
    "지우",
    "서현",
    "민서",
    "하은",
    "하윤",
    "윤서",
    "지유",
    "채원",
    "현우",
    "건우",
    "우진",
    "선우",
    "연우",
    "유준",
    "정우",
    "승우",
    "승현",
    "시윤",
    "수아",
    "지아",
    "다은",
    "은서",
    "예은",
    "수빈",
    "소율",
    "예린",
    "지원",
    "가은",
    "영수",
    "영희",
    "철수",
    "미경",
    "정훈",
    "성민",
    "혜진",
    "동현",
    "은정",
    "재원",
]
# (지역, 가중치) — 인구 비율을 대충 따른다
REGIONS = [
    ("서울", 19),
    ("경기", 26),
    ("인천", 6),
    ("부산", 7),
    ("대구", 5),
    ("광주", 3),
    ("대전", 3),
    ("울산", 2),
    ("세종", 1),
    ("강원", 3),
    ("충북", 3),
    ("충남", 4),
    ("전북", 3),
    ("전남", 3),
    ("경북", 5),
    ("경남", 6),
    ("제주", 1),
]
# 지역별 시·군 — 시·도 → 시·군 종속 필터 예시용. 고르는 확률은 같다
# 시·군 이름은 시·도를 넘어 겹치지 않게 고른다 — 필터 값 · 그룹 값이 이름 하나라서, "중구"가 둘이면 두 지역이 한 묶음이 된다
CITIES = {
    "서울": ["강남구", "강서구", "관악구", "마포구", "송파구", "영등포구", "종로구", "노원구"],
    "경기": ["수원시", "성남시", "고양시", "용인시", "부천시", "안산시", "화성시", "포천시", "남양주시", "파주시"],
    "인천": ["남동구", "부평구", "연수구", "계양구", "미추홀구"],
    "부산": ["해운대구", "부산진구", "동래구", "사하구", "금정구"],
    "대구": ["수성구", "달서구", "달성군"],
    "광주": ["광산구"],
    "대전": ["유성구", "대덕구"],
    "울산": ["울주군"],
    "세종": ["세종시"],
    "강원": ["춘천시", "원주시", "강릉시", "속초시"],
    "충북": ["청주시", "충주시", "제천시"],
    "충남": ["천안시", "아산시", "서산시", "공주시"],
    "전북": ["전주시", "익산시", "군산시"],
    "전남": ["여수시", "순천시", "목포시", "나주시"],
    "경북": ["포항시", "구미시", "경주시", "안동시"],
    "경남": ["창원시", "김해시", "진주시", "양산시", "거제시"],
    "제주": ["제주시", "서귀포시"],
}
GRADES = [("VIP", 5), ("GOLD", 20), ("NORMAL", 75)]
# 등급이 높을수록 주문이 잦다 — 고객을 고를 때의 가중치
GRADE_ORDER_WEIGHT = {"VIP": 8, "GOLD": 3, "NORMAL": 1}

# 분류: (가격대(원), 이름 앞말, 이름 뒷말)
CATALOG = {
    "전자": (
        (19_000, 1_290_000),
        ["무선", "스마트", "휴대용", "초경량", "고속", "노이즈캔슬링"],
        ["이어폰", "충전기", "보조배터리", "키보드", "마우스", "모니터", "스피커", "태블릿 거치대", "웹캠", "공유기"],
    ),
    "가구": (
        (39_000, 890_000),
        ["원목", "접이식", "모던", "높이조절", "북유럽풍", "철제"],
        ["책상", "의자", "선반", "수납장", "협탁", "식탁", "옷걸이", "책장", "소파 테이블", "신발장"],
    ),
    "식품": (
        (3_000, 89_000),
        ["유기농", "제주", "국산", "프리미엄", "저당", "수제"],
        ["녹차", "견과 세트", "꿀", "현미", "올리브유", "그래놀라", "김", "커피 원두", "귤", "잼"],
    ),
    "의류": (
        (9_900, 259_000),
        ["오버핏", "기본", "린넨", "기모", "슬림", "경량"],
        ["티셔츠", "셔츠", "후드", "바지", "자켓", "니트", "패딩", "양말 세트", "모자", "원피스"],
    ),
    "도서": (
        (8_000, 45_000),
        ["처음 배우는", "실전", "한 권으로 끝내는", "그림으로 보는", "다시 읽는", "쉽게 쓴"],
        ["파이썬", "데이터베이스", "타입스크립트", "리액트", "통계", "경제학", "글쓰기", "한국사", "요리", "사진"],
    ),
    "생활": (
        (2_000, 149_000),
        ["대용량", "친환경", "향균", "미니", "다용도", "무향"],
        ["세제", "수건 세트", "텀블러", "밀폐용기", "칫솔", "물티슈", "디퓨저", "휴지통", "우산", "도마"],
    ),
}
CHANNELS = [("온라인", 60), ("매장", 25), ("전화", 15)]
# 상태마다 입금했을 확률 — 끝난 주문은 거의 다, 대기 중인 주문은 셋에 하나
PAID_RATE = {"완료": 0.98, "진행": 0.85, "대기": 0.35, "취소": 0.2}
MEMOS = [
    "문 앞에 놓아 주세요",
    "부재 시 경비실에 맡겨 주세요",
    "선물 포장 부탁드립니다",
    "빠른 배송 부탁드려요",
    "영수증 동봉해 주세요",
    "배송 전 연락 주세요",
    "파손 주의",
    "주말 배송 원함",
    "경비실 호출 후 배송",
    "회사로 보내 주세요",
]


def _pick(rng: random.Random, weighted: list[tuple[str, int]]) -> str:
    return rng.choices([v for v, _ in weighted], weights=[w for _, w in weighted])[0]


def _customers(rng: random.Random) -> list[dict]:
    rows = []
    span = (END - START).days
    for idx in range(1, CUSTOMERS + 1):
        rows.append(
            {
                "idx": idx,
                "name": rng.choice(SURNAMES) + rng.choice(GIVEN),
                "grade": _pick(rng, GRADES),
                "region": _pick(rng, REGIONS),
                # 가입은 첫 주문 이전부터 — 기간 앞쪽으로 1년 더 펼친다
                "created_at": START
                - timedelta(days=365)
                + timedelta(days=rng.randint(0, span), minutes=rng.randint(0, 1439)),
            }
        )
    # 시·군은 따로 뽑는다 — 기존 씨앗의 난수 순서를 건드리지 않아 고객·주문 값은 이전 판과 같다
    city_rng = random.Random(SEED + 2)
    for row in rows:
        row["city"] = city_rng.choice(CITIES[row["region"]])
    return rows


def _products(rng: random.Random) -> list[dict]:
    rows = []
    names: set[str] = set()
    categories = list(CATALOG)
    while len(rows) < PRODUCTS:
        category = categories[len(rows) % len(categories)]
        (low, high), heads, tails = CATALOG[category]
        name = f"{rng.choice(heads)} {rng.choice(tails)}"
        if name in names:
            continue
        names.add(name)
        # 낮은 값 쪽에 몰리게(제곱) — 비싼 상품은 드물다
        price = low + (high - low) * rng.random() ** 2
        rows.append({"idx": len(rows) + 1, "name": name, "category": category, "price": int(price // 100 * 100)})
    return rows


def _status(rng: random.Random, ordered_at: datetime) -> str:
    """최근 주문일수록 아직 끝나지 않았다."""
    age = (END - ordered_at).days
    if age < 3:
        return _pick(rng, [("대기", 50), ("진행", 40), ("취소", 10)])
    if age < 14:
        return _pick(rng, [("대기", 10), ("진행", 45), ("완료", 37), ("취소", 8)])
    return _pick(rng, [("완료", 92), ("취소", 8)])


def _orders(rng: random.Random, customers: list[dict], products: list[dict]) -> tuple[list[dict], list[dict]]:
    span = int((END - START).total_seconds())
    times = sorted(START + timedelta(seconds=rng.randrange(span)) for _ in range(ORDERS))
    weights = [GRADE_ORDER_WEIGHT[c["grade"]] for c in customers]
    buyers = rng.choices(customers, weights=weights, k=ORDERS)

    orders: list[dict] = []
    items: list[dict] = []
    for idx, (ordered_at, customer) in enumerate(zip(times, buyers), start=1):
        lines = rng.choices([1, 2, 3, 4], weights=[40, 30, 20, 10])[0]
        amount = quantity = 0
        for product in rng.sample(products, lines):
            count = rng.choices([1, 2, 3, 5, 10], weights=[60, 20, 10, 7, 3])[0]
            items.append(
                {
                    "idx": len(items) + 1,
                    "order_idx": idx,
                    "product_idx": product["idx"],
                    "quantity": count,
                    "unit_price": product["price"],
                }
            )
            amount += count * product["price"]
            quantity += count
        orders.append(
            {
                "idx": idx,
                "order_no": f"ORD-{ordered_at:%Y%m%d}-{idx:05d}",
                "customer_idx": customer["idx"],
                "status": _status(rng, ordered_at),
                "channel": _pick(rng, CHANNELS),
                "ordered_at": ordered_at.replace(microsecond=0),
                "amount": amount,
                "quantity": quantity,
                "memo": rng.choice(MEMOS) if rng.random() < 0.3 else None,
            }
        )
    # 입금 여부는 따로 씨앗을 둔다 — 위의 난수 차례가 그대로라 다른 칸의 값이 바뀌지 않는다
    paid_rng = random.Random(SEED + 1)
    for order in orders:
        order["paid"] = paid_rng.random() < PAID_RATE[order["status"]]
    return orders, items


SCHEMA = """
CREATE TABLE customers (
    idx INTEGER NOT NULL PRIMARY KEY, name VARCHAR NOT NULL, grade VARCHAR NOT NULL,
    region VARCHAR NOT NULL, created_at DATETIME NOT NULL, city VARCHAR NOT NULL
);
CREATE INDEX ix_customers_grade ON customers (grade);
CREATE INDEX ix_customers_region ON customers (region);
CREATE INDEX ix_customers_city ON customers (city);
CREATE TABLE products (
    idx INTEGER NOT NULL PRIMARY KEY, name VARCHAR NOT NULL, category VARCHAR NOT NULL, price INTEGER NOT NULL
);
CREATE INDEX ix_products_category ON products (category);
CREATE TABLE orders (
    idx INTEGER NOT NULL PRIMARY KEY, order_no VARCHAR NOT NULL UNIQUE,
    customer_idx INTEGER NOT NULL REFERENCES customers(idx), status VARCHAR NOT NULL,
    channel VARCHAR NOT NULL, ordered_at DATETIME NOT NULL, amount INTEGER NOT NULL,
    quantity INTEGER NOT NULL, memo VARCHAR, paid BOOLEAN NOT NULL
);
CREATE INDEX ix_orders_customer_idx ON orders (customer_idx);
CREATE INDEX ix_orders_status ON orders (status);
CREATE INDEX ix_orders_channel ON orders (channel);
CREATE INDEX ix_orders_ordered_at ON orders (ordered_at);
CREATE INDEX ix_orders_paid ON orders (paid);
CREATE TABLE order_items (
    idx INTEGER NOT NULL PRIMARY KEY, order_idx INTEGER NOT NULL REFERENCES orders(idx),
    product_idx INTEGER NOT NULL REFERENCES products(idx), quantity INTEGER NOT NULL, unit_price INTEGER NOT NULL
);
CREATE INDEX ix_order_items_order_idx ON order_items (order_idx);
CREATE INDEX ix_order_items_product_idx ON order_items (product_idx);
"""


def _generate(path: Path) -> None:
    rng = random.Random(SEED)
    customers = _customers(rng)
    products = _products(rng)
    orders, items = _orders(rng, customers, products)
    # SQLAlchemy가 SQLite에 저장하던 마이크로초 여섯 자리까지 맞춘다.
    for rows, field in ((customers, "created_at"), (orders, "ordered_at")):
        for row in rows:
            row[field] = row[field].isoformat(" ", timespec="microseconds")

    with closing(sqlite3.connect(path)) as db, db:
        runpy.run_path(str(ROOT / "scripts/real-data/prepare.py"))["load"](db)
        db.executescript(SCHEMA)
        for name, rows in (("customers", customers), ("products", products), ("orders", orders), ("order_items", items)):
            columns = ", ".join(rows[0])
            values = ", ".join(f":{key}" for key in rows[0])
            db.executemany(f"INSERT INTO {name} ({columns}) VALUES ({values})", rows)


def build_database(path: Path | None = None) -> Path:
    """기존 파일을 덮어쓰지 않고 완성된 DB만 공개한다."""
    default = ROOT / ".demo-data" / DB_NAME
    if path is None:
        path = Path(os.environ.get("DEMO_DATA_DIR") or default.parent) / DB_NAME
    path = Path(path).absolute()
    if path.is_symlink():
        raise ValueError(f"데모 DB는 일반 파일이어야 합니다: {path}")
    if path.is_file():
        return path
    path.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=path.parent, suffix=".building", delete=False) as tmp:
        staging = Path(tmp.name)
    try:
        if path == default and path.name == LEGACY_DB.name and LEGACY_DB.is_file() and not LEGACY_DB.is_symlink():
            shutil.copyfile(LEGACY_DB, staging)
        else:
            _generate(staging)
        # 같은 디렉터리에 완성한 파일을 먼저 연결한 프로세스 하나만 성공한다.
        try:
            os.link(staging, path)
        except FileExistsError:
            if path.is_symlink() or not path.is_file():
                raise
    finally:
        staging.unlink(missing_ok=True)
    return path


if __name__ == "__main__":
    print(build_database(Path(sys.argv[1]) if len(sys.argv) > 1 else None))
