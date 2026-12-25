# 요청이 SQL이 되는 과정

`kokotable-server`는 표가 보낸 조회 조건(JSON)을 SQL로 바꿔 실행하고, 결과를 JSON으로 돌려줍니다. 어떤 SQL이 실행되는지, 내 서버가 직접 할 일은 무엇인지 알고 싶을 때 이 글을 읽으세요. `TableQuery`나 행 범위가 처음이라면 [서버가 하는 일](server-concepts.md)부터 읽으세요.

앱이 하는 일은 함수 하나를 호출하는 것입니다.

```python
# 데이터베이스 세션과 표가 보낸 요청을 넘기면 응답이 나옵니다
response = orders.run(session, request)
```

설치와 표 선언은 [Python 백엔드](../server/README.md)에 있습니다.

<!-- example: backends/same-request -->

**해 볼 것**: [데모 설정](../features.md#예제-쓰는-법)에서 서버 모드를 고르고 **SQL** 탭을 여세요. **고객별 묶기**를 켜면 SQL에 `GROUP BY`가 생깁니다.

## 모듈이 할 일과 앱이 할 일

표의 요청을 처리하면서 실행하는 SQL은 모두 `SELECT`입니다.

| 일 | 모듈 | 앱 |
|---|---|---|
| 필터, 검색, 정렬, 페이지, 그룹, 집계, 피벗 | SQL로 처리합니다. | 할 일이 없습니다. |
| 조회를 허용할 열 | 허용하지 않은 열을 쓰면 400을 돌려줍니다. | 표를 선언할 때 정합니다. |
| 요청 크기 상한 | 넘으면 400을 돌려줍니다. | `pageSize`의 상한을 정합니다. 기본값은 제한 없음입니다. |
| 삭제 표시가 있는 행 | 조회에서 뺍니다. | 모델의 삭제 표시 열에 [표시](../server/README.md#삭제된-행)합니다. |
| 로그인 확인 | 하지 않습니다. | 모듈을 호출하기 전에 합니다. |
| 사용자마다 볼 수 있는 행 | 받은 조건을 적용합니다. | 로그인 정보로 조건을 만들어 넘깁니다. 라우터에는 `scope`를 꼭 적어야 하지만, **`run`을 직접 부를 때는 `where`를 빠뜨려도 알려 주지 않습니다.** |
| 데이터베이스 연결, 트랜잭션 | 받은 연결로 SQL을 실행합니다. | 열고 닫습니다. |
| 테이블, 인덱스 | 만들지 않습니다. | 만들고 관리합니다. |
| 저장, 수정, 삭제 | 표의 요청으로는 하지 않습니다. 한 건을 저장하는 [`Records`](records.md)가 따로 있습니다. | 저장하는 주소를 만듭니다. |
| HTTP 주소 | FastAPI용 조회 라우터를 제공합니다. | 피벗 주소와, 다른 웹 프레임워크의 주소를 만듭니다. |

> **사용자마다 볼 수 있는 행이 다르면 조건을 꼭 넘기세요.** 모듈은 누가 요청했는지 모릅니다. 조건을 빠뜨리면 모든 사용자의 행이 조회됩니다.

조건을 넘기는 방법은 [사용자별 행 범위](../server/README.md#사용자별-행-범위)에 있습니다. 조건은 주문 같은 기본 테이블에만 적용됩니다. 연결된 고객이나 품목은 다시 검사하지 않습니다.

## 요청을 처리하는 순서

| 순서 | 하는 일 | 요청의 필드 | SQL |
|---|---|---|---|
| 1 | 형식과 크기를 검사합니다. | 전체 | 없음 |
| 2 | 서버 조건을 넣습니다. 사용자별 행 범위와 삭제 표시입니다. | 없음. 앱이 정합니다. | `WHERE` |
| 3 | [식 열](formula-columns.md)(사용자가 화면에서 만든 수식)을 SQL 식으로 바꿉니다. | `virtualColumns` | 그 열을 쓰는 곳 |
| 4 | 전역 검색을 적용합니다. | `globalFilter` · `globalFilterFields` | `WHERE (… OR …)` |
| 5 | 열 필터와 단계별 필터를 적용합니다. | `columnFilters` · `columnFilterFns` · `filterStages` | `WHERE … AND …` |
| 6 | 그룹을 돌려줄지 행을 돌려줄지 정합니다. | `grouping` · `groupExpansion` · `aggregation` | `GROUP BY` |
| 7 | 정렬합니다. | `sorting` | `ORDER BY` |
| 8 | 페이지만큼 자릅니다. | `pagination` | `LIMIT` · `OFFSET` |
| 9 | SQL을 실행하고, 연결된 행을 붙여 응답을 만듭니다. | 없음 | 연결된 행을 읽는 `SELECT` |

- 2~5번의 조건은 모두 같은 `WHERE`에 `AND`로 들어갑니다. 그래서 건수, 행, 그룹, 집계의 대상이 항상 같습니다.
- 허용하지 않은 열이나 해석할 수 없는 값이 있으면 SQL을 실행하지 않고 400을 돌려줍니다.
- 필터 값과 검색어는 SQL 문장에 이어 붙이지 않습니다. 매개변수로 따로 넘깁니다.

## 목록 요청의 SQL

아래 SQL은 SQLite에서 실행해 얻은 것입니다. 줄을 나누고, 주문의 열 목록은 `…`로 줄였습니다. 자동으로 붙는 이름 `anon_1`과 `count_1`은 뺐습니다. 주문마다 고객이 한 명, 품목이 여러 개 연결되어 있습니다. 앱은 회사 번호가 7인 주문만 보도록 조건을 넘겼고, 모델의 `deleted` 열에 삭제 표시를 달았습니다.

완료되거나 진행 중인 주문에서 금액이 10만 원 이상인 것을 큰 순서로 정렬합니다. 그중 다섯 건씩 나눈 두 번째 페이지를 요청합니다.

```json
{
  "columnFilters": [{ "id": "status", "value": ["완료", "진행"] }, { "id": "amount", "value": 100000 }],
  "columnFilterFns": { "status": "inArray", "amount": "greaterThanOrEqualTo" },
  "sorting": [{ "id": "amount", "desc": true }],
  "pagination": { "pageIndex": 1, "pageSize": 5 }
}
```

**1. 전체 건수를 구합니다.** 결과는 67이고 응답의 `meta.total_count`가 됩니다.

```sql
SELECT count(*)
FROM (SELECT … FROM orders
      WHERE orders.tenant_idx = ? AND orders.deleted = 0 AND orders.status IN (?, ?) AND orders.amount >= ?)
-- 값: 7, 완료, 진행, 100000
```

**2. 이 페이지의 행을 읽습니다.** `WHERE`는 1번과 같습니다.

```sql
SELECT … FROM orders
WHERE orders.tenant_idx = ? AND orders.deleted = 0 AND orders.status IN (?, ?) AND orders.amount >= ?
ORDER BY orders.amount DESC NULLS LAST, orders.idx DESC
LIMIT ? OFFSET ?
-- 값: 7, 완료, 진행, 100000, 5, 5
```

**3. 읽은 행에 연결된 품목과 고객을 읽습니다.** 주문이 몇 건이든 품목 쿼리 하나, 고객 쿼리 하나입니다. 500건이 넘으면 500건씩 나눕니다.

```sql
SELECT order_items.order_idx, order_items.idx, order_items.sku, order_items.qty, order_items.deleted
FROM order_items
WHERE order_items.order_idx IN (?, ?, ?, ?, ?) AND order_items.deleted = 0
-- 값: 155, 113, 98, 58, 63

SELECT customers.idx, customers.name
FROM customers
WHERE customers.idx IN (?, ?, ?)
-- 값: 2, 3, 1
```

- 빈 값(`NULL`)은 오름차순과 내림차순 모두 맨 뒤에 놓습니다.
- 정렬 뒤에는 항상 기본 키 내림차순이 붙습니다. 금액이 같은 주문이 페이지마다 다른 순서로 나오지 않게 합니다.
- SQL은 주문의 열을 모두 읽습니다. 응답에는 `response` 모델에 적은 필드만 나갑니다.
- 건수와 행은 따로 실행한 쿼리입니다. 그 사이에 데이터가 바뀌면 건수와 행이 어긋날 수 있습니다.

### 여러 개 연결된 행으로 필터하기

품목 번호가 `A-100`인 품목이 들어 있는 주문을 찾으면 `WHERE`에 `EXISTS`가 들어갑니다. 맞는 품목이 여러 개여도 주문은 한 번만 나옵니다.

```sql
EXISTS (SELECT 1 FROM order_items
        WHERE orders.idx = order_items.order_idx AND CAST(order_items.sku AS VARCHAR) = ? AND order_items.deleted = 0)
-- 값: A-100
```

품목 열로는 정렬할 수 없습니다. 주문 하나에 값이 여러 개이기 때문입니다. 요청하면 400입니다. 대신 합계나 최댓값으로 [줄인 열](computed-columns.md#목록의-값을-하나로-줄이기--reduce)로 정렬할 수 있습니다.

고객 이름처럼 연결된 열로 정렬하거나 묶어도 고객이 없는 주문은 빠지지 않습니다. 정렬하면 맨 뒤에 오고, 묶으면 빈 값 그룹에 들어갑니다.

## 그룹 요청의 SQL

위와 같은 조건에서 상태별로 묶고 금액의 합계와 평균을 요청합니다.

```json
{
  "columnFilters": [{ "id": "status", "value": ["완료", "진행"] }, { "id": "amount", "value": 100000 }],
  "columnFilterFns": { "status": "inArray", "amount": "greaterThanOrEqualTo" },
  "grouping": ["status"],
  "groupExpansion": { "path": [], "offset": 0, "limit": 250 },
  "aggregation": { "amount": ["sum", "avg"] }
}
```

쿼리 하나로 그룹마다 값, 건수, 집계를 구합니다. `_total`은 전체 그룹 수입니다.

```sql
SELECT status, count(*) AS _count, count(*) OVER () AS _total, sum(amount) AS amount__sum, avg(amount) AS amount__avg
FROM (SELECT … FROM orders
      WHERE orders.tenant_idx = ? AND orders.deleted = 0 AND orders.status IN (?, ?) AND orders.amount >= ?)
GROUP BY status
ORDER BY status ASC NULLS LAST
LIMIT ? OFFSET ?
-- 값: 7, 완료, 진행, 100000, 250, 0
```

응답의 `groups.nodes`는 다음과 같습니다. 이때 `meta.total_count`는 주문 수가 아니라 그룹 수인 2입니다.

```json
[
  { "group_key": "status", "group_value": "완료", "count": 38, "aggregates": { "amount": { "sum": 10646000, "avg": 280157.8947368421 } } },
  { "group_key": "status", "group_value": "진행", "count": 29, "aggregates": { "amount": { "sum": 7331000, "avg": 252793.10344827586 } } }
]
```

- **그룹을 펼치면** 그 그룹의 값이 조건에 추가됩니다. `path`가 `[{ "key": "status", "value": "완료" }]`이면 `WHERE`에 `orders.status = ?`가 붙습니다. 더 묶을 열이 없으므로 완료 주문의 행을 읽습니다.
- **두 단계로 묶어도** 한 번에 한 단계만 계산합니다. 다음 단계는 사용자가 그룹을 펼칠 때 요청합니다.
- **열의 타입에 맞지 않는 집계**는 오류 없이 결과에서 빠집니다. 텍스트 열의 `sum`이 그렇습니다. 타입별로 쓸 수 있는 집계는 아래 표와 같습니다.

| 열 | 쓸 수 있는 집계 |
|---|---|
| 숫자 | `sum` · `avg` · `min` · `max` · `count` · `count_distinct` |
| 날짜, 텍스트 | `min` · `max` · `count` · `count_distinct` |
| 참거짓 | `count_true` · `count` · `count_distinct` |

## 피벗 요청의 SQL

같은 조건에서 고객을 행으로, 상태를 열로 놓고 금액 합계를 구합니다. 행과 열의 기준을 한 번에 묶고, 조건에 맞는 전체 건수를 한 번 더 구합니다.

```sql
WITH source AS (
  SELECT …, "customer.name"
  FROM (SELECT …, alias_0.name AS "customer.name"
        FROM orders LEFT OUTER JOIN customers AS alias_0 ON alias_0.idx = orders.customer_idx
        WHERE orders.tenant_idx = ? AND orders.deleted = 0 AND orders.status IN (?, ?) AND orders.amount >= ?)
)
SELECT source."customer.name" AS d0, source.status AS d1, coalesce(sum(source.amount), ?) AS "amount@@SUM"
FROM source
GROUP BY source."customer.name", source.status
ORDER BY d0 ASC NULLS LAST, d1 ASC NULLS LAST
LIMIT ? OFFSET ?
-- 값: 7, 완료, 진행, 100000, 0, 1666667, 0
```

`LIMIT`은 페이지가 아니라 [응답 크기의 상한](../server/README.md#limits)입니다.

- 피벗은 표의 페이지와 상관없이 조건에 맞는 주문 전체를 집계합니다. `pageSize`의 상한도 적용되지 않습니다.
- 위 예는 `aggs: ["SUM"]`으로 합계만 요청했습니다. `aggs`를 생략하면 그 열에 쓸 수 있는 집계를 모두 계산합니다.
- 합계와 평균, 최솟값, 최댓값은 숫자 열에만 쓸 수 있습니다. 다른 열에 쓰면 400입니다.
- `having` 조건은 서버가 적용하지 않습니다. 화면이 집계를 받은 뒤 적용합니다. `getPivot` 없이 응답을 직접 쓴다면 앱에서 거르세요.
- 소계를 요청하면(`subtotals`) 행과 열의 단계 조합마다 쿼리를 하나씩 더 실행합니다. 조합이 [35개](../backend-contract.md#모든-백엔드에-공통인-규칙)를 넘으면 400입니다.

요청과 응답의 형식은 [서버 피벗](pivot-server.md)에 있습니다.

## 필요한 기능만 쓰기

| 하고 싶은 일 | 쓸 것 |
|---|---|
| 행과 건수, 그룹 | `orders.run` |
| 행만 | 응답의 `data` |
| 건수만 | `pageSize: 0` |
| 전체 행 | `pageSize: 999999` |
| 피벗 | `orders.pivot` |
| 실행하지 않은 쿼리 | `orders.select` |
| 실행한 SQL 보기 | SQLAlchemy 엔진의 `echo=True` |
| 계산 열 추가 | 모델의 `computed_field`나 `select`의 `label` |
| 집계 함수 추가 | `TableQuery`의 `aggregations` |
| 필터 연산자 추가 | 없음 |

여기서 `orders`는 [`TableQuery`](../server/README.md#2-표-선언)로 선언한 표입니다. 이름마다 뜻과 기본값은 [Python 백엔드 API](backend-python-api.md)에 있습니다.

### 필터만 가져다 내 쿼리에 쓰기

표의 `select` 메서드는 요청의 조건을 적용한 쿼리를 실행하지 않고 돌려줍니다. 아래는 표에서 고른 조건에 맞는 주문의 금액 합계를 구하는 주소입니다. `app`, `orders`, `get_session`은 [Python 백엔드](../server/README.md)에서 만든 것입니다.

```python
from fastapi import Depends
from sqlmodel import Session, func, select

@app.post("/api/orders/total")
def total_amount(request: orders.request, session: Session = Depends(get_session)):
    matched = orders.select(request, paginate=False).subquery()   # 페이지로 자르지 않습니다
    return {"total": session.exec(select(func.sum(matched.c.amount))).one()}
```

사용자마다 볼 수 있는 행이 다르면 `select`에도 `where=`를 넘기세요.

### 필터 연산자가 부족할 때

모듈에 새 연산자를 등록하는 방법은 없습니다. 계산 열로 비교할 값을 열로 만들고, 있는 연산자로 비교하세요. 화면과 관계없이 늘 적용할 조건이면 사용자별 행 범위와 같은 방법으로 넘깁니다.

연산자가 `custom`인 필터는 **오류 없이 건너뜁니다.** 요청에 `custom`을 쓰면 그 조건이 없는 것과 같은 결과가 나옵니다.

## 느려지는 요청과 인덱스

인덱스는 데이터베이스가 값을 빨리 찾으려고 따로 관리하는 목록입니다. 모듈은 인덱스를 만들지 않습니다. 앱에서 자주 쓰는 조건을 보고 추가하세요.

| 요청 | SQL의 조건 | 도움이 되는 인덱스 |
|---|---|---|
| 사용자별 행 범위 | `tenant_idx = ?` | `orders(tenant_idx)` |
| 숫자 비교, 목록에서 고르기 | `amount >= ?` · `status IN (…)` | 그 열 |
| 날짜 범위 | `ordered_at >= ? AND ordered_at < ?` | 그 열 |
| 텍스트 `equals` | `CAST(status AS VARCHAR) = ?` | PostgreSQL은 그 열. SQLite에서는 인덱스를 쓰지 못합니다. |
| 품목으로 필터하기, 품목 읽기 | `order_items.order_idx = …` | `order_items(order_idx)`. 품목 안의 목록도 부모를 가리키는 열에 만듭니다. |
| 금액 내림차순 정렬 | `ORDER BY amount DESC NULLS LAST, idx DESC` | PostgreSQL은 `orders(amount DESC NULLS LAST, idx DESC)`, SQLite는 `orders(amount)` |

PostgreSQL의 보통 인덱스 `orders(amount)`는 내림차순 정렬에 쓰이지 않습니다. 빈 값을 맨 뒤에 놓는 순서가 인덱스의 순서와 다르기 때문입니다. 오름차순에는 보통 인덱스로 충분합니다.

위 인덱스를 추가해도 느린 요청이 있습니다.

| 요청 | 느린 이유 | 줄이는 방법 |
|---|---|---|
| 전역 검색, `contains`, `startsWith`, `endsWith`, `fuzzy` | 열의 값을 소문자로 바꿔 `LIKE`로 비교합니다. 보통 인덱스를 쓰지 못합니다. | 전역 검색에서 찾을 열을 줄이세요. |
| 모든 목록 | 페이지를 넘길 때마다 전체 건수를 다시 구합니다. | 기본 조건으로 대상 행을 줄이세요. |
| 뒤쪽 페이지 | `OFFSET`만큼의 행을 읽고 버립니다. | 필터로 범위를 좁히게 하세요. |
| 전체 행 | 조건에 맞는 행을 모두 메모리에 올립니다. | `pageSize`의 상한을 정하세요. |
| 직접 만든 집계 | 그룹에 속한 값을 모두 서버로 가져와 계산합니다. | 큰 그룹에는 내장 집계를 쓰세요. |
| 피벗 | 조건에 맞는 행 전체를 집계합니다. | 필터를 적용하고 `aggs`에 필요한 집계만 적으세요. |

인덱스가 실제로 쓰이는지 확인하려면 SQL 앞에 `EXPLAIN`(SQLite는 `EXPLAIN QUERY PLAN`)을 붙여 실행하세요. 같은 SQL이라도 데이터의 양에 따라 결과가 달라집니다.

## 소스에서 찾기

동작을 소스에서 확인할 때 봅니다. 경로는 저장소의 `servers/python/src/kokotable_server/`에서 시작합니다.

| 하는 일 | 폴더나 파일 |
|---|---|
| 요청 형식, 크기 검사 | `request`, `limits` |
| 허용한 열과 서버 조건 | `query/scope` |
| 식 열 | `query/expression` |
| 전역 검색, 열 필터, 단계별 필터 | `query/filters/` |
| 그룹, 집계 | `query/grouping/` |
| 정렬, 페이지 | `query/sorting`, `query/pagination` |
| 연결된 행, 응답 만들기 | `serialize` |
| 피벗 | `pivot/` |
