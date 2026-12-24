# GraphQL로 붙이기

서버가 REST 대신 GraphQL을 쓰면 표마다 조회 필드를 하나 만들어 서버 모드에 연결합니다. 필드는 조회 조건(`TableRequest`)을 받아 결과(`TableResponse`)를 돌려줍니다. 두 값의 내용은 REST와 같습니다.

```graphql
scalar JSON

type Query {
  ordersTable(request: JSON!): JSON!
}
```

`JSON`은 어떤 JSON 값이든 받는 타입입니다. 필터 값은 숫자, 배열, 객체로 모양이 제각각이라 GraphQL 타입으로 나누지 않고 그대로 주고받습니다.

## 서버 — Strawberry + FastAPI

<a id="앱에-strawberry-설치하기"></a>

[Python 백엔드](server/README.md)와 Strawberry를 설치합니다. 저장소 루트에서 실행하세요.

```bash
pip install "./servers/python[fastapi]" "strawberry-graphql[fastapi]" uvicorn
```

<a id="앱의-주문-모델-연결하기"></a>
<a id="요청-검사와-오류-처리하기"></a>
<a id="주문-조회-필드-정의하기"></a>

`Order`, `OrderRow`, `get_session`, `current_user`는 앱에 있는 것으로 바꾸세요. 차례대로 데이터베이스 모델, 조회하고 보낼 필드를 적은 모델, 세션을 주는 함수, 로그인한 사용자를 찾는 함수입니다.

```python
# app.py
import strawberry
from fastapi import Depends, FastAPI
from graphql import GraphQLError
from pydantic import ValidationError
from strawberry.fastapi import GraphQLRouter
from strawberry.scalars import JSON

from kokotable_server import HTTPException, TableQuery, TableRequest, response_to_json
from sqlmodel import select

orders = TableQuery(select(Order), request=OrderRow, response=OrderRow)   # OrderRow에 있는 필드만 조회할 수 있습니다


def run_table(table: TableQuery, info: strawberry.Info, request) -> JSON:
    try:
        parsed = TableRequest.model_validate(request)
        response = table.run(info.context["session"], parsed, where=info.context["where"])
    except ValidationError as error:      # 요청 형식이 틀림
        raise GraphQLError("TableRequest 형식이 맞지 않습니다", extensions={"code": "BAD_USER_INPUT", "status": 422}) from error
    except HTTPException as error:        # 허용하지 않은 열, 상한 초과 등
        raise GraphQLError(str(error.detail), extensions={"code": "BAD_USER_INPUT", "status": error.status_code}) from error
    return response_to_json(response)     # 날짜와 식 열까지 JSON으로 바꿉니다


@strawberry.type
class Query:
    @strawberry.field
    def orders_table(self, info: strawberry.Info, request: JSON) -> JSON:   # GraphQL 이름은 ordersTable
        return run_table(orders, info, request)


async def get_context(session=Depends(get_session), user=Depends(current_user)):
    # 로그인한 사용자의 회사 주문만 — 목록, 건수, 그룹, 집계에 모두 적용됩니다
    return {"session": session, "where": [Order.tenant_idx == user.tenant_idx]}


app = FastAPI()
app.include_router(GraphQLRouter(strawberry.Schema(query=Query), context_getter=get_context), prefix="/graphql")
```

<a id="오류-상태-반환하기"></a>

- **오류의 상태 코드는 `extensions.status`에 넣습니다.** GraphQL은 오류가 나도 HTTP 200으로 응답합니다. 아래 프런트엔드 코드가 이 값을 읽어 표에 알맞은 오류 화면을 띄웁니다.
- 표가 여러 개면 `itemsTable`처럼 필드를 하나씩 추가하세요. 볼 수 있는 행이 다르면 필드마다 `where`를 따로 정합니다.
- 피벗은 `orders.pivot`을 호출하는 필드를 하나 더 만듭니다. 받는 값은 [서버 피벗](guides/pivot-server.md)과 같습니다.

<a id="프론트--data-함수"></a>
<a id="프론트--getrows-함수"></a>

## 프런트엔드 — `getRows` 함수

### fetch로 직접 요청하기

필드 이름을 받아 `getRows`에 넘길 함수를 만듭니다. GraphQL 라이브러리는 필요 없습니다.

```ts
// src/graphqlTableQuery.ts
import type { GetRows, TableResponse } from "kokotable";

export function graphqlTableQuery<T>(field: string, url = "/graphql"): GetRows<T> {
  const query = `query KokoTable($request: JSON!) { ${field}(request: $request) }`;
  return async (request, { signal }) => {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ query, variables: { request } }),
      signal,
    });
    const body = await res.json();
    const error = body.errors?.[0];
    if (error) throw Object.assign(new Error(error.message), { status: error.extensions?.status ?? res.status });
    if (!res.ok) throw Object.assign(new Error(`GraphQL ${res.status}`), { status: res.status });
    return body.data[field] as TableResponse<T>;
  };
}
```

<a id="http-200-응답에서-graphql-오류-처리하기"></a>

HTTP 상태가 200이어도 `errors`가 있으면 오류를 던지는 것이 중요합니다. `status`가 400이면 표에 "필터를 해석할 수 없습니다"와 **필터 초기화** 버튼이 나옵니다.

<a id="주문-표-연결하기"></a>

만든 함수를 표에 연결합니다. 열은 [시작하기](getting-started.md)의 것을 그대로 씁니다.

```tsx
// src/OrdersGraphqlPage.tsx
import { KokoTable, useKokoTable } from "kokotable/table";
import { columns, type Order } from "./OrdersPage";
import { graphqlTableQuery } from "./graphqlTableQuery";

const getRows = graphqlTableQuery<Order>("ordersTable");

export function OrdersGraphqlPage() {
  const table = useKokoTable({ key: "orders", getRows, columns });
  return <KokoTable table={table} title="주문" />;
}
```

`/graphql`이 다른 서버에 있으면 개발 서버에서 프록시하거나 두 번째 인자에 주소를 넘기세요. 그룹과 집계도 같은 필드로 오가므로 더 연결할 것이 없습니다.

### Apollo Client 사용하기

Apollo Client를 쓰는 앱은 `getRows`에서 `apollo.query`를 호출해도 됩니다. **Apollo의 캐시는 끄세요.** 켜 두면 `table.refetch()`를 호출해도 이전 주문이 나올 수 있습니다.

```ts
// useKokoTable 옵션 안
getRows: async (request) => {
  const { data } = await apollo.query({ query: ORDERS_TABLE, variables: { request }, fetchPolicy: "no-cache" });
  return data.ordersTable;
}
```

## 주문 필터로 요청과 응답 확인하기

아래 표는 REST로 조회하지만 오가는 값은 GraphQL과 같습니다. **요청** 탭의 JSON이 `variables.request`이고, **응답** 탭의 JSON이 `data.ordersTable`입니다.

<!-- example: getting-started/basic -->

**해 볼 것**: **데모 설정**에서 서버 모드를 고르세요.

1. **상태**에서 **완료**를 골라 검색하세요. `variables.request`에 해당하는 요청의 `columnFilters`에 조건이 생깁니다.
2. 다음 페이지로 넘어가세요. 요청의 `pageIndex`가 1이 되고, 응답의 `total_count`는 그대로입니다.

<a id="예제-실행하기"></a>
<a id="graphql-변수와-결과-대조하기"></a>

### 예제 서버에서 쿼리 보내기

저장소에는 바로 실행할 수 있는 [GraphQL 예제](../../servers/python/examples/graphql_app.py)가 있습니다. [Python 개발 환경](server/README.md#development)을 만든 뒤 실행하세요.

```bash
cd servers/python
.venv/bin/python -m uvicorn examples.graphql_app:app --port 8766
```

브라우저에서 `http://127.0.0.1:8766/graphql`을 열고 다음 쿼리를 붙여 넣습니다.

```graphql
query Orders($request: JSON!) {
  ordersTable(request: $request)
}
```

**Variables**에는 아래 값을 넣습니다. 완료된 주문 두 건과 전체 건수가 돌아옵니다.

```json
{
  "request": {
    "columnFilters": [{ "id": "status", "value": "완료" }],
    "columnFilterFns": { "status": "equals" },
    "pagination": { "pageIndex": 0, "pageSize": 2 }
  }
}
```

<a id="이렇게-하지-않는-것"></a>
<a id="검색-조건을-변환할-때"></a>
<a id="결과-타입을-선택할-때"></a>

## JSON 타입을 쓰지 않을 때

- **결과에 GraphQL 타입을 지정하면** 필요한 필드만 받을 수 있습니다. 대신 표의 열마다 해당하는 필드를 쿼리에 넣어야 합니다. 사용자가 추가하는 식 열은 미리 알 수 없어 받을 수 없습니다.
- **GraphQL 엔진의 `where`와 `order_by`로 바꿔 보내면** ‘최근 7일’ 같은 상대 기간이나 [선형 필터](guides/filters-structured.md)는 표현하기 어렵습니다. 엔진이 지원하는 연산자만 열의 `filter.operators`에 적으세요.
