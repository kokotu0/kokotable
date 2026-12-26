# TableQuery

`TableQuery`(테이블쿼리)는 화면의 표 하나에 데이터를 어디까지 열어 줄지 적은 선언입니다. 어디에서 읽을지, 어떤 열로 거르고 정렬해도 되는지, 어떤 필드를 내보낼지를 정합니다. 서버에 표를 하나 만들 때마다 `TableQuery`를 하나 씁니다.

`TableQuery`가 요청을 처리하는 과정의 어디쯤인지는 [서버가 하는 일](server-concepts.md)에 있습니다. 이 글의 예는 [서버에 연결하기](server-quickstart.md)의 `app.py`에 이어집니다.

## 세 가지를 적습니다

```python
orders = TableQuery(select(Order), request=OrderRow, response=OrderRow)
```

| 부분 | 질문 | 이 예에서는 |
|---|---|---|
| `select(Order)` | 어디에서 읽나? | 주문 테이블 |
| `request=OrderRow` | 어떤 열로 거르고, 정렬하고, 묶어도 되나? | `OrderRow`에 있는 열 |
| `response=OrderRow` | 어떤 필드를 내보내나? | `OrderRow`에 있는 필드 |

`Order`와 `OrderRow`는 역할이 다릅니다. `Order`는 **데이터베이스 테이블**입니다. `OrderRow`는 **열과 필드의 목록**으로 쓰는 모델입니다. 화면에 필요한 것만 적습니다.

```python
class OrderRow(SQLModel):
    idx: int
    order_no: str
    status: Literal["대기", "진행", "완료", "취소"]
    amount: Optional[int]
    ordered_at: datetime
    customer: CustomerRef      # 연결된 고객. CustomerRef에는 idx, name, grade가 있습니다
```

연결된 고객의 열은 점으로 이어 부릅니다. `customer: CustomerRef`가 있으므로 화면은 `customer.grade`로 거를 수 있습니다. 테이블에는 있지만 `OrderRow`에 없는 `customer_idx`는 쓸 수 없습니다.

> **`request`에 적는 것은 요청의 모양이 아닙니다.** 요청(JSON)의 모양은 모든 표가 같고, 앱이 정하지 않습니다. `request`에는 그 요청에 이름이 나와도 되는 **열의 목록**을 적습니다.

## 거를 수 있는 열과 보이는 열을 다르게 하기

두 모델을 다르게 적으면 열마다 네 가지 중 하나가 됩니다.

| `request`에 | `response`에 | 화면에서는 | 예 |
|---|---|---|---|
| 있음 | 있음 | 보이고, 거르고 정렬할 수 있습니다. | 상태 |
| 있음 | 없음 | 처음에는 행에 없지만 거르고, 정렬하고, 묶고, 식 열에 쓸 수 있습니다. | 주문일로 거르기만 하는 표 |
| 없음 | 있음 | 보이지만 거르거나 정렬할 수 없습니다. | 금액은 보여만 주는 표 |
| 없음 | 없음 | 값이 나가지 않습니다. 요청에 적으면 400입니다. | 고객 번호, 원가 |

> **`request`에만 적은 열은 비밀이 아닙니다.** 그 열로 그룹을 묶거나 피벗을 만들면 값이 그대로 나옵니다. 요청이 보내는 [식 열](formula-columns.md)로 행마다 읽을 수도 있습니다. 알려지면 안 되는 열은 `request`와 `response` 모두에서 빼세요.

아래는 주문일로는 거르기만 하고, 금액은 보여 주기만 하는 표입니다. `app.py` 끝에 붙이면 주소가 하나 더 생깁니다.

```python
class OrderSearch(SQLModel):        # 거르고 정렬해도 되는 열
    idx: int
    order_no: str
    status: str
    ordered_at: datetime


class OrderSummary(SQLModel):       # 내보내는 필드
    idx: int
    order_no: str
    status: str
    amount: Optional[int]


summaries = TableQuery(select(Order), request=OrderSearch, response=OrderSummary)
app.include_router(table_query_router(summaries, get_session, scope=ALL_ROWS, prefix="/api/summaries"))   # 누구에게나 모든 행
```

주문일이 11월 7일 이후인 주문을 요청합니다.

```bash
curl -s localhost:8000/api/summaries/query -H 'content-type: application/json' -d '{"columnFilters": [{"id": "ordered_at", "value": "2026-11-07"}], "columnFilterFns": {"ordered_at": "greaterThanOrEqualTo"}, "sorting": [{"id": "ordered_at", "desc": true}]}'
```

두 건이 맞습니다. 주문일로 골랐지만 응답에는 주문일이 없습니다. 아래는 응답에서 필요한 부분만 옮긴 것입니다.

```json
{
  "data": [
    { "idx": 30, "order_no": "ORD-0030", "status": "완료", "amount": 300000 },
    { "idx": 29, "order_no": "ORD-0029", "status": "진행", "amount": 290000 }
  ],
  "meta": { "total_count": 2 }
}
```

이번에는 금액으로 정렬해 봅니다. 응답에 보이는 열이지만 거절합니다.

```bash
curl -s localhost:8000/api/summaries/query -H 'content-type: application/json' -d '{"sorting": [{"id": "amount", "desc": true}]}'
```

```json
{ "detail": "sorting: 허용되지 않은 컬럼 경로 — 'amount'" }
```

상태 코드는 400입니다. 테이블에 없는 이름을 적어도 같은 문구가 나옵니다.

다만 숨긴 열이 **있다는 사실**까지 감추지는 못합니다.

- 식 열의 이름이 테이블의 열과 겹치면 다른 문구로 거절합니다. 이름을 하나씩 넣어 보면 어떤 열이 있는지 알 수 있습니다.
- 테이블 모델에서 [`search=True`](../server/README.md#모델에-표시하기)로 표시한 열은 두 모델에 없어도 전역 검색이 찾습니다. 검색어를 바꿔 가며 값을 짐작할 수 있으니, 알려지면 안 되는 열에는 표시하지 마세요.

### 둘 다 적으세요

`request`와 `response`는 생략할 수 있습니다. 생략하면 막히는 것이 아니라 **열립니다.**

- `response`를 생략하면 테이블의 열이 모두 나갑니다.
- `request`를 생략하면 응답에서 뺀 열로도 거르고 묶을 수 있습니다. 원가를 응답에서 빼도, 원가로 그룹을 묶으면 값이 그대로 나옵니다.

어떤 표에서도 이름이 나오면 안 되는 열은 테이블 모델에 [`secret=True`](../server/README.md#모델에-표시하기)를 적어 두세요. `request`에 실수로 넣어도 닫혀 있습니다. `response`에 넣으면 값이 나가므로 거기에는 적지 마세요.

### 돌려주기 전에 `commit`하지 마세요

`response`에 적은 목록에서 지운 행이 빠지는 것은 `run`이 읽을 때입니다. 그 뒤에 같은 세션에서 `commit`하고 행을 돌려주면 SQLAlchemy가 다시 읽으면서 **지운 행까지 나갑니다.** 먼저 `commit`하고 조회하세요. 순서를 바꿀 수 없을 때의 방법은 [조회와 저장을 한 주소에서 함께 하기](../server/README.md#조회한-행을-돌려주기-전에-commit하지-않기)에 있습니다.

## 같은 테이블로 표를 여러 개 만들기

선언은 테이블이 아니라 **화면의 표**마다 하나입니다. 같은 주문 테이블이라도 고객 화면과 관리자 화면에서 열어 줄 것이 다르면 두 개를 만듭니다.

늘 걸려 있어야 하는 조건은 `select`에 적습니다. 아래 표에는 취소한 주문이 나오지 않습니다. 화면에서 상태를 취소로 골라도 결과는 0건입니다.

```python
active_orders = TableQuery(
    select(Order).where(Order.status != "취소"),
    request=OrderRow, response=OrderRow,
)
```

`select`에 적는 조건은 **누가 요청해도 같은 것**입니다. 로그인한 사람에 따라 달라지는 조건은 [행 범위](row-scope.md)로 넘깁니다.

## 선언으로 할 수 있는 일

한 번 선언한 표에는 메서드가 세 개 있습니다. 셋 다 요청에서는 `request`에 적은 열만 받습니다.

| 메서드 | 돌려주는 것 | 쓰는 때 |
|---|---|---|
| `orders.run(session, request)` | 한 페이지의 행과 전체 건수. 그룹으로 묶었으면 그룹 | 표의 조회 주소 |
| `orders.pivot(session, spec, request)` | 두 기준으로 나눈 집계 | [피벗 주소](pivot-server.md) |
| `orders.select(request)` | 조건이 들어간, 아직 실행하지 않은 `SELECT`. 한 페이지(기본 10건)만 고릅니다. | [합계나 파일을 직접 만들 때](backend-python-api.md#조건만-적용한-select-받기) |

`table_query_router`는 `orders.run`을 부르는 주소를 만들어 주는 함수입니다. 라우터를 쓰면 `run`을 직접 부를 일은 없습니다. 직접 부를 때는 두 가지를 조심하세요.

- **`run`의 결과는 통째로 돌려주세요.** `response`는 결과 전체를 JSON으로 바꿀 때 적용됩니다. `run(…).data`에는 `Order`가 그대로 들어 있어, `data`만 꺼내 돌려주면 숨긴 열까지 나갑니다. 파이썬 코드에서 거른 모양이 필요하면 `response_to_json(result)`을 쓰세요.
- **합계나 파일에는 `orders.select(request, paginate=False)`로 적으세요.** `paginate=False`가 없으면 10건만 더합니다. `select`에는 `response`도 적용되지 않으므로 내보낼 열은 직접 고릅니다.

## 헷갈리기 쉬운 것

- **요청마다 만들지 않습니다.** 앱을 시작할 때 한 번 만들어 계속 씁니다. 테이블에 없는 열을 적는 실수도 그때 오류로 드러납니다. 다만 `response`에서 기본값이 있는 필드는 검사하지 않습니다.
- **데이터베이스 테이블을 만들지 않습니다.** 테이블과 인덱스는 앱이 관리합니다.
- **저장하지 않습니다.** 등록과 수정은 [`Records`](records.md)가 합니다.
- **누가 요청했는지 모릅니다.** 사람마다 다른 행은 [행 범위](row-scope.md)로 정합니다.
- **화면의 열 정의와 따로입니다.** 화면에 열을 더해도 서버의 `response`에 없으면 값이 오지 않습니다. 반대로 `response`에 있는 필드는 화면에 열이 없어도 브라우저까지 옵니다.

전역 검색에서 찾을 열, 요청 크기의 상한, 직접 만든 집계 같은 나머지 옵션은 [Python 백엔드](../server/README.md#2-표-선언)에 있습니다.

다음: [행 범위](row-scope.md)
