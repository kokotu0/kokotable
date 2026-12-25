"""표마다 한 번 하는 선언 — "이 모델을 이 모양으로 표로 읽는다".

요청(필터·정렬·페이지·그룹·집계)은 프론트가 보내고, 여기서는 변하지 않는 것만 정한다:
어느 모델을 어느 응답 모양으로 내보내는지, 전역 검색이 어디를 찾는지, 한 번에 몇 행까지인지.

클라이언트가 이름 댈 수 있는 열(request)을 응답 모양(*Row)과 같게 둔다. OrderRow 에 customer 와
items[].product 가 실려 있으니 `customer.grade` 로 거르고 `items.product.category` 로
"이 분류의 상품이 든 주문"을 찾을 수 있지만, 응답에 없는 `customer_idx` 는 못 쓴다.

OrderLineRow 의 계산 열 `line_total`(@computed_field, 단가 × 수량)도 응답에 실리므로 열려 있다.
TableQuery 가 그 getter 를 SQL 식으로 바꿔 필터 · 정렬 · 묶기 · 집계를 DB 에서 한다 — 여기에 따로 적을 것이 없다.
"""

from sqlmodel import select

from kokotable_server import TableLimits, TableQuery
from kokotable_server.request import PAGE_SIZE_ALL

from .aggregations import p90
from .models import Customer, CustomerRow, Order, OrderItem, OrderLineRow, OrderRow, Product, ProductRow

# 놀이터의 '조건 전체 내보내기'(fetchAllRows)와 '전체' 쪽 크기는 PAGE_SIZE_ALL 로 묻는다(5만 건이 넘는 내보내기는 5만 건씩) —
# 상한을 그 값에 맞춰 둔다. 그보다 큰 쪽 크기는 여전히 400
LIMITS = TableLimits(max_page_size=PAGE_SIZE_ALL)

orders = TableQuery(
    select(Order),
    request=OrderRow,
    response=OrderRow,
    aggregations=[p90],
    # 놀이터의 클라이언트 모드 예제가 찾는 글자 칸(주문번호 · 고객 이름 · 메모 · 상태 · 채널)을 모두 덮어
    # 같은 검색어에 두 모드가 같은 건수를 낸다
    search=["order_no", "memo", "customer.name", "items.product.name", "status", "channel"],
    limits=LIMITS,
)

customers = TableQuery(
    select(Customer),
    request=CustomerRow,
    response=CustomerRow,
    search=["name", "region"],
    limits=LIMITS,
)

products = TableQuery(
    select(Product),
    request=ProductRow,
    response=ProductRow,
    search=["name", "category"],
    limits=LIMITS,
)

order_items = TableQuery(
    select(OrderItem),
    request=OrderLineRow,
    response=OrderLineRow,
    search=["product.name", "product.category"],
    limits=LIMITS,
)
