# Python 백엔드

<a id="koko-table-server"></a>

`koko-table-server`는 kokotable 표가 보낸 조회 조건을 SQLAlchemy 쿼리로 바꾸는 Python 패키지입니다. SQLModel이나 SQLAlchemy 모델이 있는 서버에 붙여 씁니다. 필터, 정렬, 페이지, 그룹, 집계, 피벗을 데이터베이스에서 처리합니다.

먼저 동작하는 서버를 보고 싶다면 [가장 작은 백엔드](examples/minimal/README.md)를 실행하세요. React 표와 연결하는 과정은 [서버에 연결하기](../guides/server-quickstart.md)에 있습니다.

요청이 어떤 SQL이 되는지는 [백엔드 모듈이 하는 일](../guides/backend-modules.md)에, 클래스와 함수의 전체 목록은 [Python 백엔드 API](../guides/backend-python-api.md)에 있습니다.

<a id="install"></a>

## 1. 설치

Python 3.12 이상이 필요합니다. 아직 PyPI에 올리지 않아 저장소에서 설치합니다.

```bash
git clone https://github.com/kokotu0/kokotable.git
cd kokotable
pip install "./servers/python[fastapi]" uvicorn
```

저장소를 내려받지 않고 GitHub에서 바로 설치할 수도 있습니다. `requirements.txt`에는 따옴표 안의 한 줄을 그대로 적습니다.

```bash
pip install "koko-table-server[fastapi] @ git+https://github.com/kokotu0/kokotable.git@server-v0.102.0#subdirectory=servers/python"
```

`@server-v0.102.0`은 설치할 버전입니다. 이 부분을 빼면 그날의 최신 코드가 설치되므로 앱에서는 버전을 적어 두세요.

uv를 쓴다면 `pyproject.toml`에 경로를 지정합니다.

```toml
[project]
dependencies = ["koko-table-server[fastapi]"]

[tool.uv.sources]
koko-table-server = { git = "https://github.com/kokotu0/kokotable.git", tag = "server-v0.102.0", subdirectory = "servers/python" }
```

`[fastapi]`는 아래에서 쓰는 FastAPI 라우터를 함께 설치합니다. 다른 프레임워크를 쓰면 빼도 됩니다. Pydantic 2.10, SQLModel 0.0.22, SQLAlchemy 2.0.36 이상을 사용합니다.

## 2. 표 선언

데이터베이스 모델과 응답 모델을 `TableQuery`에 넘깁니다. 아래 `Order`는 테이블이고, `OrderRow`는 화면에 보낼 필드를 적은 모델입니다. 두 모델은 저장소의 [예제 앱](../../../servers/python/examples/app.py)에 있어 저장소의 `servers/python` 폴더에서 실행하면 그대로 동작합니다. 내 앱에서는 첫 줄 대신 내 모델과 세션 함수를 import하세요.

```python
from examples.app import Order, OrderRow, engine, get_session
from koko_table_server import TableQuery, TableRequest

orders = TableQuery(Order, OrderRow)
```

**응답 모델에 있는 필드만 조회할 수 있습니다.** `OrderRow`에 고객 정보가 들어 있으므로 `customer.grade`로 필터를 적용할 수 있습니다. 응답에 없는 `customer_idx`로 정렬하면 400을 돌려줍니다. `Field(exclude=True)`로 응답에서 뺀 필드도 마찬가지입니다.

자주 쓰는 선언 옵션은 다음과 같습니다.

| 옵션 | 뜻 | 기본값 |
|---|---|---|
| `extra_paths` | 응답에 없지만 조회를 허용할 열 | 없음 |
| `allowed_paths` | 허용할 열 전체를 직접 지정 | 응답 모델의 필드 |
| `global_filter_columns` | 전역 검색에서 찾을 열 | 허용한 텍스트 열 |
| `deleted_column` | 삭제 표시 열. `None`이면 삭제된 행도 조회 | `deleted` 열이 있으면 자동 |
| `limits` | [요청 상한](#limits) | `TableLimits()` |
| `aggregations` | [직접 만든 집계](#직접-만든-집계) | 없음 |
| `row_transform` | 행을 응답 객체로 바꾸는 함수 | 응답 모델로 변환 |

집계한 결과를 표로 보여 주려면 `TableQuery.from_selectable(subquery)`에 서브쿼리나 CTE를 넘깁니다.

<a id="fastapi-in-ten-lines"></a>

## 3. HTTP 연결

FastAPI에서는 `table_query_router`가 조회 주소를 만듭니다. 표와 데이터베이스 세션을 제공하는 함수를 넘기세요.

```python
from fastapi import FastAPI
from koko_table_server.fastapi import table_query_router

app = FastAPI()
app.include_router(table_query_router(Order, get_session, table=orders, prefix="/api/orders"))
```

이제 `POST /api/orders/query`가 열립니다. 같은 주소에서 GET 요청의 `filter_json` 값으로도 조회할 수 있습니다. POST만 열려면 `allow_get=False`를 지정하세요.

라우터는 목록과 그룹만 처리합니다. 피벗 주소는 직접 추가합니다([서버 피벗](../guides/pivot-server.md)).

### 직접 만든 주소에 연결하기

기존 라우터를 쓰려면 함수 안에서 `orders.run`을 호출합니다. `response_to_json`은 식 열과 날짜까지 JSON으로 바꿉니다. 위 라우터와 주소가 같으므로 둘 중 하나만 등록하세요.

> **사용자마다 볼 수 있는 행이 다르면 `run`에 [`where=`](#사용자별-행-범위)를 꼭 넘기세요.** 빠뜨리면 모든 사용자의 행이 조회됩니다. 아래 코드는 모두에게 같은 행을 보여 주는 예입니다.

```python
from fastapi import Depends
from koko_table_server import response_to_json
from koko_table_server.fastapi import QueryBody
from sqlmodel import Session

@app.post("/api/orders/query")
def query_orders(request: QueryBody, session: Session = Depends(get_session)):
    return response_to_json(orders.run(session, request))
```

<a id="databases"></a>

### SQLite와 PostgreSQL

PostgreSQL은 앱의 SQLAlchemy 엔진을 그대로 쓰면 됩니다. 드라이버가 없다면 `pip install "psycopg[binary]"`로 설치하고 주소를 `postgresql+psycopg://…`로 적으세요. SQLite는 엔진을 만든 뒤 `register_sqlite_functions(engine)`을 한 번 호출하세요. SQLite에 없는 `regexp_replace`와 `trunc`를 등록하는 함수이며 `koko_table_server.sqlite_compat`에 있습니다.

SQLModel 0.0.45부터 `datetime`으로 적은 열은 UTC로 저장됩니다. 이 열을 날짜로 거르거나 묶을 때 하루가 바뀌는 시각은 SQLite에서는 UTC 자정, PostgreSQL에서는 접속한 세션의 시간대 자정입니다. 한국 날짜로 나누려면 PostgreSQL 세션의 시간대를 `Asia/Seoul`로 정하거나, 열을 시간대가 없는 `NaiveDatetime`(pydantic)으로 적으세요.

“오늘”, “최근 7일” 같은 기간은 다릅니다. 서버의 시간대가 한국이면 이 열도 한국 자정부터 셉니다. 서버가 UTC로 돌면 [`set_now`](../guides/backend-python-api.md#상한과-설정)로 한국 시각을 넘기세요.

<a id="3-연결하고-조회하기"></a>
<a id="4-fastapi-연결"></a>
<a id="5-요청과-응답"></a>

## 4. 요청과 응답

저장소의 예제 앱을 `servers/python`에서 실행합니다. 고객 네 명과 주문 200건이 메모리에 들어 있습니다.

```bash
python -m uvicorn examples.app:app --port 8000
```

다른 터미널에서 금액이 큰 주문 두 건을 요청하세요.

```bash
curl -s http://127.0.0.1:8000/api/orders/query \
  -H 'Content-Type: application/json' \
  -d '{"sorting":[{"id":"amount","desc":true}],"pagination":{"pageIndex":0,"pageSize":2}}'
```

`data`에 주문 두 건이, `meta.total_count`에 전체 건수 200이 들어옵니다. 프런트엔드의 `getRows`는 이 응답을 그대로 돌려주면 됩니다.

<!-- example: backends/same-request -->

**해 볼 것**: **데모 설정**에서 서버 모드와 **Python**을 고르고 **고객별 묶기**를 켜세요. **요청** 탭에 `grouping`이 생기고, **응답** 탭의 `groups.nodes`에 고객별 건수와 금액 집계가 들어옵니다.

### Python 코드에서 조회하기

HTTP를 거치지 않고 배치 작업이나 다른 함수에서 조회할 수도 있습니다.

```python
from sqlmodel import Session

request = TableRequest.model_validate({
    "sorting": [{"id": "amount", "desc": True}],
    "pagination": {"pageIndex": 0, "pageSize": 2},
})
with Session(engine) as session:
    result = orders.run(session, request)
    print(len(result.data), result.meta.total_count)  # 2 200
```

| 메서드 | 돌려주는 값 |
|---|---|
| `run()` | 행, 건수, 그룹을 담은 응답 |
| `rows()` | 응답 모델로 바꾼 행 목록 |
| `pivot()` | 피벗 설정(`PivotSpec`)으로 집계한 결과 |
| `get_by_idx()` | `idx` 열의 값이 같은 행 하나. 없거나 삭제된 행이면 404 |
| `builder()` | 조건만 적용하고 실행하지 않은 [`QueryBuilder`](../guides/backend-python-api.md#쿼리만-받기--builder) |

인자와 기본값은 [Python 백엔드 API](../guides/backend-python-api.md#조회-메서드)에 있습니다.

### 페이지와 그룹

| 요청 | 결과 |
|---|---|
| `pagination` 생략 | 첫 페이지 10건 |
| `pageSize: 0` | 행 없이 `meta.total_count`만 계산 |
| `pageSize: 999999` (`PAGE_SIZE_ALL`) 이상 | 전체 행. `max_page_size`를 정했으면 400 |
| `groupExpansion.path`가 `grouping`보다 짧음 | 다음 단계의 그룹(`groups.nodes`) |
| `groupExpansion.path`와 `grouping`의 길이가 같음 | 그 그룹에 속한 행(`data`) |

<a id="단계별-필터"></a>
<a id="쪽과-그룹"></a>

### 필터 값

- 값이 `null`인 필터는 건너뜁니다. `empty`, `notEmpty`, `isEmpty`, `hasChild`, `hasNotChild`는 값이 필요 없으므로 그대로 적용합니다.
- 목록 필터에서 빈 값을 고르려면 `"EMPTY"`를 보냅니다.
- 열거형은 저장된 값(`"완료"`)과 멤버 이름(`"DONE"`)을 모두 받습니다. 그룹 경로도 같습니다.
- `%`, `_`, `\`는 와일드카드가 아니라 글자 그대로 찾습니다.
- 단계별 필터(`filterStages`)는 접근 조건과 최상위 필터를 적용한 다음 순서대로 적용합니다. 형식은 [계약](../backend-contract.md#단계별-필터)에 있습니다.

<a id="6-오류와-조회-범위"></a>

## 5. 조회 범위와 상한

<a id="scope-tenant-permissions"></a>

### 사용자별 행 범위

로그인한 사용자의 회사 주문만 보여 주려면 라우터의 `scope`에 조건을 만드는 함수를 넘깁니다. 이 조건은 목록, 건수, 그룹, 집계에 모두 적용됩니다. 아래 예는 주문에 `tenant_idx` 열이 있고 앱에 `current_user`가 있다고 가정합니다.

```python
from fastapi import Depends

def tenant_scope(user=Depends(current_user)):
    return [Order.tenant_idx == user.tenant_idx]

app.include_router(table_query_router(
    Order, get_session, table=orders, prefix="/api/orders", scope=tenant_scope,
))
```

- **[HTTP 연결](#fastapi-in-ten-lines)에서 등록한 주소가 있으면 이 코드로 바꾸세요.** 같은 주소를 두 번 등록하면 먼저 등록한 쪽이 요청을 받아 조건이 빠질 수 있습니다.
- 메서드를 직접 호출할 때는 `where=`로 넘깁니다. `run`, `rows`, `pivot`, `get_by_idx`, `builder`에 각각 지정해야 합니다.

  ```python
  orders.run(session, request, where=Order.tenant_idx == user.tenant_idx)
  ```

- **조건은 주문에만 적용됩니다.** 주문에 연결된 고객이나 품목은 다시 검사하지 않습니다. 다른 회사의 데이터로 이어지는 관계는 응답 모델에서 빼세요.

<a id="what-a-client-can-query-the-part-of-the-model-you-hand-it"></a>

### 조회할 수 있는 열

허용하지 않은 열은 필터, 정렬, 그룹, 집계, 식 열, 피벗 어디에 써도 400입니다. 실제로 있는 열인지는 오류에 드러나지 않습니다.

| 선언 | 허용하는 열 |
|---|---|
| `TableQuery(Order, OrderRow)` | 응답 모델의 필드. 중첩한 관계 모델의 필드도 포함하고, `exclude=True`인 필드는 제외 |
| `TableQuery(Order)` | `Order`의 열만. 관계와 `exclude=True`인 필드는 제외 |
| `TableQuery.from_selectable(subquery)` | 서브쿼리의 결과 열 |
| `extra_paths=["created_at", "items.*"]` | 기본 범위에 더할 열. `items.*`는 그 관계의 모든 열 |
| `allowed_paths=[...]` | 기본 범위 대신 쓸 목록. `"*"`는 루트의 모든 열 |
| `allowed_paths=ALLOW_ALL_PATHS` | 관계로 이어지는 열까지 모두 |

`_`로 시작하는 경로는 항상 거절합니다. `extra_paths`에 없는 열을 적거나 `global_filter_columns`에 허용하지 않은 열을 적으면 서버를 시작할 때 `ValueError`가 납니다.

<a id="soft-delete-on-traversed-relations"></a>

### 삭제 표시가 있는 행

모델에 `deleted` 열이 있으면 삭제된 행을 자동으로 뺍니다. 주문의 품목처럼 1:N 관계의 자식 행은 필터와 집계에서만 자동으로 빠지고, 응답의 품목 목록에는 그대로 나옵니다. 목록에서도 빼려면 아래처럼 `relationship_deleted_columns`에 관계를 적으세요. 주문의 고객처럼 N:1 관계의 대상은 삭제 표시가 있어도 보여 줍니다.

| 하고 싶은 일 | 설정 |
|---|---|
| 삭제된 주문도 조회 | 선언에 `deleted_column=None`, 또는 호출할 때 `load_deleted=True` |
| 삭제된 자식을 응답의 목록에서도 빼기 | `relationship_deleted_columns={"items": "deleted"}`. 열 이름이 다르면 그 이름을 적습니다. |
| 필터와 집계에도 삭제된 자식을 포함 | `relationship_deleted_columns={"items": None}` |

<a id="limits"></a>

### 요청 상한

`TableQuery(..., limits=TableLimits(max_page_size=1000))`처럼 지정합니다. 상한을 넘으면 400입니다.

| 설정 | 기본값 | 대상 |
|---|---|---|
| `max_page_size` | 없음 | `pageSize`. 정하면 전체 행 조회(`pageSize: 999999`)도 400이 되므로, 전체 내보내기가 필요하면 파일을 만들어 주는 주소를 따로 만드세요. |
| `max_group_expansion_limit` | `max_page_size`와 같음 | 그룹을 펼칠 때 한 번에 받는 수 |
| `max_column_filters` | 100 | 필터 수. 단계별 필터는 단계마다 |
| `max_filter_id_columns` | 20 | `name\|memo`처럼 필터 하나가 함께 보는 열 수 |
| `max_sorting` · `max_grouping` | 20 · 10 | 정렬 · 그룹 열 수. 펼칠 그룹의 경로도 `max_grouping`까지 |
| `max_relation_groups` · `max_relation_conditions` | 20 · 50 | 관계 필터의 조건 그룹 수 · 그룹마다 조건 수 |
| `max_linear_terms` | 100 | 선형 필터 하나의 항목 수 |
| `max_relation_lookups` | 30 | 연결된 행을 찾는 조건 수. 요청 전체에서 [세는 법](../backend-contract.md#모든-백엔드에-공통인-규칙)은 계약 글에 있습니다. |
| `max_virtual_columns` | 100 | 식 열 수 |
| `max_pivot_axis_columns` · `max_pivot_value_columns` | 20 · 20 | 피벗의 행이나 열 하나에 놓는 단계 수 · 값으로 쓰는 열 수 |
| `max_pivot_subtotals` | 35 | 피벗의 소계 조합 수. (행 단계 + 1) × (열 단계 + 1) − 1이고, 조합마다 SQL을 하나씩 더 실행합니다. |
| `max_pivot_cells` | 5,000,000 | 피벗 응답의 칸 수. 소계까지 더한 줄 수 × (행과 열의 단계 수 + 값마다의 집계 수)이고, 넘으면 다 읽지 않고 멈춥니다. |
| `max_in_list` | 10,000 | 필터 값에 든 목록 하나의 길이. 요청 하나의 목록을 모두 더해 30,000개(이 값이 더 크면 이 값)를 넘어도 400입니다. 여러 열을 함께 보는 필터의 목록은 열마다 셉니다. |
| `max_text_length` | 1,000자 | 필터 문자열, 검색어, 식 열의 수식 |
| `max_path_depth` | 3 | `a.b.c.열`처럼 거치는 관계 수 |
| `max_filter_json_bytes` | 64KB | GET 요청의 `filter_json` |

POST 본문의 전체 크기와 SQL의 실행 시간은 이 설정으로 막지 못합니다. 본문은 ASGI 서버나 프록시에서, 시간은 [데이터베이스에서](../backend-contract.md#모든-백엔드에-공통인-규칙) 제한하세요.

### 오류 응답

| 상태 | 원인 |
|---|---|
| 400 | 허용하지 않은 열, 지원하지 않는 연산자, 잘못된 날짜나 열거형 값, 상한 초과, `sorting` 형식 오류, 지원하지 않는 묶는 단위, JSON이 아닌 `filter_json` |
| 422 | 그 밖의 요청 형식 오류. 음수 페이지 번호나 빈 단계 목록. GET의 `filter_json`은 지원하지 않는 연산자와 묶는 단위, `sorting` 형식 오류도 422입니다. |
| 404 | `get_by_idx()`로 찾는 행이 없음 |

<a id="contract"></a>

### 엄격 검증

기본 설정에서는 `columnFilter`처럼 철자가 틀린 최상위 키를 조용히 무시합니다. 개발 중에 이런 실수를 400으로 받으려면 직접 만든 주소에서 `validate_strict`를 먼저 호출하세요. 응답의 `detail`에 틀린 키가 나옵니다. 열 ID의 철자가 틀린 요청은 이 설정과 상관없이 언제나 400입니다. 사용자별 범위가 있다면 아래의 `run`에도 `where=`를 넘기세요.

```python
from fastapi import Body, Depends, HTTPException
from pydantic import ValidationError
from koko_table_server import TableRequest, response_to_json
from koko_table_server.contract import validate_strict

DEBUG = True   # 운영 환경에서는 False

@app.post("/api/orders/query")
def query_orders(body: dict = Body(...), session: Session = Depends(get_session)):
    try:
        if DEBUG:
            validate_strict(body)
        request = TableRequest.model_validate(body)
    except ValidationError as e:
        raise HTTPException(400, e.errors(include_url=False, include_context=False))
    return response_to_json(orders.run(session, request))
```

## 6. 더 할 수 있는 일

### 직접 만든 집계

합계나 평균으로 부족하면 Python 함수로 집계를 만들어 `aggregations`에 넘깁니다. 아래는 90번째 백분위수입니다. 프런트엔드에도 같은 이름의 함수를 등록해야 합니다([집계](../guides/aggregation.md#서버-모드에서-쓰기)).

```python
from koko_table_server import GroupAggregation

def percentile90(values):
    numbers = sorted(value for value in values if value is not None)
    return numbers[len(numbers) * 9 // 10] if numbers else None

p90 = GroupAggregation(id="p90", types={"number"}, compute=percentile90)
orders = TableQuery(Order, OrderRow, aggregations=[p90])
```

`types`는 함수를 쓸 수 있는 열의 타입입니다. 내장 집계와 같은 이름을 쓰면 `ValueError`가 납니다.

<a id="other-transports-graphql-websockets-queues"></a>
<a id="7-graphql과-프리셋"></a>

### GraphQL, 웹소켓, 메시지 큐

`response_to_json(response)`은 REST와 같은 형식의 딕셔너리를 돌려줍니다. 다른 전송 방식에서도 이 값을 그대로 보내면 됩니다. GraphQL 연결 예는 [GraphQL로 붙이기](../graphql.md)에 있습니다.

표의 필터와 열 배치를 저장하는 기능은 이 패키지에 없습니다. 앱에서 만드는 방법은 [서버에 프리셋 저장하기](docs/preset-api.md)에 있습니다.

### 한 번에 수천 행을 보내는 앱

응답 하나에 수천 행이 넘게 실리면 파이썬의 쓰레기 수집기가 만드는 중인 행을 거듭 훑습니다. 앱의 모듈에서 수집을 덜 자주 하게 정하면 CPU 시간이 줄어듭니다.

```python
import gc

gc.set_threshold(50_000, 10, 10)  # 첫 값의 기본은 파이썬 3.13에서 2,000
```

주문 30만 건이 든 SQLite에서 고객과 품목을 함께 실어 잰 값입니다. 파이썬 3.13에서 세 번 재어 가운데 값을 적었습니다.

| 응답 하나의 행 수 | 기본값 | 50,000 |
|---|---|---|
| 50 | 6ms | 6ms |
| 5,000 | 329ms | 276ms |
| 300,000 | 37.2초 | 27.7초 |

이 설정은 프로세스 전체에 걸리므로 패키지가 대신 바꾸지 않습니다. 응답을 만들 때의 최대 메모리는 같았지만, 50행짜리 요청을 1,500번 받는 동안의 최대 메모리는 58MB에서 66MB로 늘었습니다. 한 페이지씩만 보내는 앱에는 필요하지 않습니다. `gc.freeze()`는 차이가 없었습니다.

## 7. 다른 백엔드와 다른 점

조회 결과는 네 백엔드가 같습니다. 선언과 범위에서 다음이 다릅니다.

- 응답 모델이 곧 허용할 열입니다. Node, Rust, Java는 표에 열을 하나씩 선언합니다.
- 모르는 최상위 키를 무시합니다. Node와 Java는 400을 돌려줍니다.
- 1:N 관계의 열로도 그룹을 묶을 수 있습니다. 이때 자식 행마다 한 줄로 계산합니다.

<a id="development"></a>
<a id="8-검증"></a>
<a id="demo-backends"></a>
<a id="데모-서버"></a>
<a id="요청-계약"></a>
<a id="release"></a>
<a id="배포"></a>
<a id="pypi---wired-but-not-turned-on-yet"></a>
<a id="pypi-배포-설정"></a>

## 저장소에서 개발하기

패키지를 고치거나 예제 서버를 실행할 때만 필요합니다. 저장소 루트에서 개발 환경을 만듭니다.

```bash
cd servers/python
uv venv --python 3.13 .venv
uv pip install -e ".[dev,fastapi]" --python .venv/bin/python
```

이후 저장소 루트에서 다음 명령을 씁니다.

| 명령 | 하는 일 |
|---|---|
| `npm run server:test` · `npm run server:lint` | Python 시험 · 코드 검사 |
| `npm run contract:verify` | 프런트엔드가 만든 요청을 스키마, Pydantic, SQLite로 차례로 확인 |
| `npm run demo:server` | 문서 사이트의 예제가 쓰는 쇼핑몰 서버. 8765번 포트, 주문 30,000건 |

요청 형식을 바꾸는 방법과 네 백엔드의 결과를 비교하는 방법은 [공통 시험 묶음](../guides/conformance.md)에 있습니다.

<a id="license"></a>

## 라이선스

MIT - Copyright (c) 2026 kokotu0
