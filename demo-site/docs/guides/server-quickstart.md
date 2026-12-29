# 서버에 연결하기

[시작하기](../getting-started.md)에서 만든 주문 표를 서버에 연결합니다. 끝까지 따라 하면 표가 서버에서 주문을 한 페이지씩 받아 옵니다. 아직 서버 모드로 정하지 않았다면 [클라이언트 · 서버 고르기](data-modes.md)를, 서버 쪽 이름이 처음이라면 [서버가 하는 일](server-concepts.md)을 먼저 읽으세요.

순서는 이렇습니다.

1. 프런트엔드에 주문을 조회하는 함수를 만듭니다.
2. 요청에 답할 서버를 준비합니다.
3. 둘을 연결하고 표를 띄웁니다.

<a id="2-프론트--queryfn-으로-조회하기"></a>
<a id="프론트--data-에-조회-함수"></a>
<a id="프론트--getrows-에-조회-함수"></a>
<a id="주문-조회-함수-만들기"></a>

## 프런트엔드 — 조회 함수 만들기

`rows`에 배열을 넘기던 자리에 `getRows`로 조회 함수를 넘깁니다. 열(`columns`)은 시작하기에서 만든 것을 그대로 씁니다.

```tsx
// src/OrdersServerPage.tsx
import { KokoTable, useKokoTable, type GetRows } from "kokotable/table";
import { columns, type Order } from "./OrdersPage";

// 표의 조회 조건(request)을 서버에 보내고, 서버의 응답을 그대로 돌려줍니다
const fetchOrders: GetRows<Order> = async (request, { signal }) => {
  const res = await fetch("/api/orders/query", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(request), signal,
  });
  if (!res.ok) throw Object.assign(new Error(await res.text()), { status: res.status });
  return res.json();
};

export function OrdersServerPage() {
  const table = useKokoTable({ getRows: fetchOrders, columns });
  return <KokoTable table={table} title="주문" />;
}
```

- `fetchOrders`는 표가 호출합니다. 화면에 처음 나올 때 한 번, 그 뒤로는 조건이 바뀔 때마다 호출합니다.
- `signal`은 취소 신호입니다. `fetch`에 넘기면 조건이 또 바뀌었을 때 필요 없어진 요청을 중단합니다.
- 실패하면 오류를 던지세요. 표가 오류 화면과 **다시 시도** 버튼을 보여 줍니다.

<a id="앱에서-주문-화면-열기"></a>

`src/main.tsx`에서는 새 화면을 띄웁니다.

```tsx
// src/main.tsx
import { createRoot } from "react-dom/client";
import { CssBaseline } from "@mui/material";
import { KokoProvider } from "kokotable/table";
import { muiRenderer } from "kokotable/renderers/mui";
import "kokotable/styles.css";
import { OrdersServerPage } from "./OrdersServerPage";

createRoot(document.getElementById("root")!).render(
  <KokoProvider renderer={muiRenderer}>
    <CssBaseline />
    <OrdersServerPage />
  </KokoProvider>,
);
```

`CssBaseline`은 앱의 글꼴과 바깥 여백을 MUI 테마에 맞춥니다. 앱에 이미 있으면 빼세요.

## 요청과 응답 모양

표는 지금 걸린 조건을 JSON 하나로 보냅니다. 완료된 주문을 금액이 큰 순서로 보면 이런 요청이 나갑니다.

```jsonc
{
  "columnFilters": [{ "id": "status", "value": ["완료"] }],
  "columnFilterFns": { "status": "inArray" },
  "sorting": [{ "id": "amount", "desc": true }],
  "pagination": { "pageIndex": 0, "pageSize": 30 }
}
```

| 필드 | 뜻 |
|---|---|
| `columnFilters` | 어느 열을 어떤 값으로 거르는지 |
| `columnFilterFns` | 그 값을 어떻게 비교하는지. `inArray`는 “목록 중 하나와 같다”입니다. |
| `sorting` | 정렬 기준. `desc: true`는 큰 값부터입니다. |
| `pagination` | 몇 번째 페이지를 몇 행씩 볼지. `pageIndex`는 0부터 셉니다. |

검색어와 그룹 조건까지 포함한 모든 필드는 [서버 모드](server-mode.md)에 있습니다.

서버는 그 페이지의 행과 전체 건수를 돌려줍니다.

```jsonc
{
  "data": [{ "idx": 30, "order_no": "ORD-0030", "status": "완료", "amount": 300000, /* … */ }],
  "meta": { "total_count": 8 }   // 조건에 맞는 전체 건수. 페이지 수를 계산하는 데 씁니다
}
```

아래 예제에서 표가 어떤 요청을 보내는지 서버를 만들기 전에 볼 수 있습니다.

<!-- example: server-mode/request -->

<a id="정렬-요청-확인하기"></a>

**해 볼 것**: **금액** 헤더를 누르고 **요청** 탭을 보세요. `sorting`에 `amount`가 생깁니다. 서버 모드에서는 **응답** 탭의 첫 주문도 금액이 가장 작은 주문으로 바뀝니다.

<!-- backend-setup -->

## 백엔드 — 파이썬

이 요청을 받아 데이터베이스를 조회하는 서버를 만듭니다. `kokotable-server` 패키지가 요청을 SQL로 바꿔 주므로, 테이블과 조회 주소만 정하면 됩니다. Python 3.12 이상이 필요합니다.

<a id="서버-패키지-설치하기"></a>

### 1. 설치하기

```bash
pip install "kokotable-server[fastapi] @ git+https://github.com/kokotu0/kokotable.git@v1.11.0#subdirectory=servers/python" uvicorn
```

<a id="예제-파일-작성하기"></a>
<a id="고객과-주문-모델-선언하기"></a>
<a id="예제-데이터-입력하기"></a>
<a id="조회-경로-등록하기"></a>
<a id="서버-파일-한-번에-복사하기"></a>

### 2. `app.py` 작성하기

아래 코드를 `app.py`에 그대로 저장하세요. 네 부분으로 되어 있습니다.

```python
# app.py — uvicorn app:app --reload --port 8000
from datetime import datetime, timedelta
from typing import Literal, Optional

from fastapi import FastAPI
from pydantic import NaiveDatetime
from sqlalchemy.pool import StaticPool
from sqlmodel import Field, Relationship, Session, SQLModel, create_engine, select

from kokotable_server import ALL_ROWS, TableQuery
from kokotable_server.fastapi import table_query_router
from kokotable_server.sqlite_compat import register_sqlite_functions


# 1. 저장하는 모양 — 고객과 주문 테이블

class Customer(SQLModel, table=True):
    idx: Optional[int] = Field(default=None, primary_key=True)
    name: str
    grade: str


class Order(SQLModel, table=True):
    idx: Optional[int] = Field(default=None, primary_key=True)
    order_no: str
    customer_idx: int = Field(foreign_key="customer.idx")
    status: str
    amount: Optional[int] = None
    ordered_at: NaiveDatetime                       # 시간대가 없는 시각. SQLModel 0.0.45보다 낮으면 datetime으로 적습니다
    customer: Customer = Relationship()


# 2. 보내는 모양 — 프런트엔드의 Order 타입과 같습니다

class CustomerRef(SQLModel):
    idx: int
    name: str
    grade: Literal["VIP", "GOLD", "NORMAL"]


class OrderRow(SQLModel):
    idx: int
    order_no: str
    status: Literal["대기", "진행", "완료", "취소"]
    amount: Optional[int]
    ordered_at: datetime
    customer: CustomerRef


# 3. 예제 데이터 — 메모리에 고객 2명과 주문 30건을 넣습니다

engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
register_sqlite_functions(engine)                   # SQLite에 없는 함수를 채웁니다. PostgreSQL에서는 필요 없습니다
SQLModel.metadata.create_all(engine)
with Session(engine) as session:
    kim, lee = Customer(name="김하늘", grade="VIP"), Customer(name="이바다", grade="GOLD")
    session.add_all([kim, lee])
    session.flush()
    for i in range(1, 31):
        session.add(Order(order_no=f"ORD-{i:04d}", customer_idx=(kim if i % 3 else lee).idx,
                          status=["대기", "진행", "완료", "취소"][i % 4], amount=i * 10000,
                          ordered_at=datetime(2026, 11, 1) + timedelta(hours=i * 5)))
    session.commit()


# 4. 조회 주소 — POST /api/orders/query

def get_session():
    with Session(engine) as session:
        yield session


# request에 있는 열만 거르고 정렬할 수 있습니다. 여기서는 보내는 모양과 같게 둡니다
orders = TableQuery(select(Order), request=OrderRow, response=OrderRow)

app = FastAPI()
# scope는 이 사람이 볼 수 있는 행의 조건을 돌려주는 의존성입니다. ALL_ROWS는 모두에게 모든 행을 보여 줍니다
app.include_router(table_query_router(orders, get_session, scope=ALL_ROWS, prefix="/api/orders"))
```

이미 FastAPI와 SQLModel로 만든 앱이 있다면 `# 2. 보내는 모양`의 응답 모델과 `# 4. 조회 주소`의 `orders`, `table_query_router`만 추가하면 됩니다.

<a id="서버-실행과-응답-확인하기"></a>

### 3. 실행하고 응답 확인하기

서버를 켭니다.

```bash
uvicorn app:app --reload --port 8000
```

다른 터미널에서 요청을 하나 보냅니다.

```bash
curl -s localhost:8000/api/orders/query -H 'content-type: application/json' -d '{"pagination": {"pageIndex": 0, "pageSize": 2}}'
```

`data`에 주문 2건이, `meta.total_count`에 30이 오면 서버가 준비된 것입니다.

<a id="프론트와-백엔드-잇기"></a>

## 프런트엔드와 백엔드 연결하기

개발 중에는 화면(5173 포트)과 서버(8000 포트)의 주소가 다릅니다. 브라우저는 주소가 다른 서버의 응답을 기본적으로 막습니다. Vite 개발 서버가 `/api` 요청을 대신 전달하게 하면 됩니다.

```ts
// vite.config.ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const devServer = { proxy: { "/api": "http://127.0.0.1:8000" } };

export default defineConfig({ plugins: [react()], server: devServer });
```

`npm run dev`로 화면을 다시 띄우면 서버의 주문 30건이 나옵니다. 개발자 도구의 Network 탭에서는 필터, 정렬, 페이지 크기를 바꿀 때마다 `POST /api/orders/query`가 하나씩 늘어납니다.

프록시를 쓰지 않으려면 `fetchOrders`의 주소를 `http://localhost:8000/api/orders/query`로 적고, 서버에서 화면의 주소를 허용하세요.

```python
from fastapi.middleware.cors import CORSMiddleware

app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173"], allow_methods=["*"], allow_headers=["*"])
```

<a id="조회할-수-있는-열과-행-제한하기"></a>

## 조회할 수 있는 범위 정하기

실제 데이터를 연결하기 전에 세 가지를 정하세요.

<a id="공개할-필드-정하기"></a>
<a id="고객사별-조회-권한-제한하기"></a>

- **조회할 열**: `TableQuery`의 `request`에 적은 모델의 열로만 거르고 정렬할 수 있습니다. `customer.grade`는 `OrderRow`에 있어서 필터를 걸 수 있고, 없는 `customer_idx`로 정렬하면 400 오류가 납니다. **`request`를 생략하면 응답에서 뺀 열로도 거르고 정렬할 수 있습니다.**

- **내보낼 필드**: 행에는 `response`에 적은 모델의 필드만 담깁니다. **`response`를 생략하면 테이블의 열이 모두 나갑니다.** 두 모델을 다르게 적어도 됩니다. 행에는 넣지 않고 조회만 허용하려면 그 필드를 더한 모델을 `request`에만 적습니다. 이런 열도 그룹으로 묶으면 값이 나오므로, 알려지면 안 되는 열은 `request`에도 적지 마세요.

- **행(테넌트 · 권한)**: 로그인한 사용자의 회사 주문만 보여 주려면 `scope`에 조건을 만드는 함수를 넘깁니다. 이 조건은 목록, 건수, 그룹, 집계에 모두 적용됩니다. 아래 예는 앱에 사용자 모델 `User`와 로그인 사용자를 찾는 `current_user`가 있고, 주문에 회사 번호 `tenant_idx`가 있다고 가정합니다. `app.py`의 마지막 줄을 이 코드로 바꾸세요.

  ```python
  from fastapi import Depends

  def tenant_scope(user: User = Depends(current_user)):
      return Order.tenant_idx == user.tenant_idx

  app.include_router(table_query_router(orders, get_session, scope=tenant_scope, prefix="/api/orders"))
  ```

  `scope`는 주문만 거릅니다. 주문에 연결된 행(예: 고객)은 검사하지 않으므로, 다른 회사의 데이터로 이어지는 관계는 `request`와 `response` 어느 모델에도 넣지 마세요. 고객의 열로 범위를 정할 때는 [`has`로 적습니다](row-scope.md#연결된-테이블의-열로-정하기).

<a id="요청의-오타-검사하기"></a>

열과 행을 정하는 방법은 [TableQuery](table-query.md)와 [행 범위](row-scope.md)에서 더 자세히 설명합니다. 검색할 열, 삭제 표시가 있는 행, 요청 크기 상한은 [Python 백엔드](../server/README.md)에서 정합니다. 철자가 틀린 요청 필드는 [400으로 알려 줍니다](../backend-contract.md#개발-중-엄격-검증--모르는-키를-400-으로). 주문을 등록하고 고치는 주소는 [한 건 읽기와 저장](records.md)에, GraphQL 연결은 [GraphQL로 붙이기](../graphql.md)에 있습니다.

<!-- /backend-setup -->

## 로그인 정보 보내기

요청은 앱이 만든 `fetchOrders`가 보냅니다. 토큰이나 쿠키가 필요하면 그 안에서 넣으세요.

```tsx no-check
const res = await fetch("/api/orders/query", {
  method: "POST", credentials: "include",
  headers: { "content-type": "application/json", Authorization: `Bearer ${token}` },
  body: JSON.stringify(request), signal,
});
```

<a id="요청이-실패할-때"></a>

## 다음에 읽을 글

| 하려는 일 | 글 |
|---|---|
| 요청이 실패할 때 원인 찾기 | [문제 해결](../troubleshooting.md#조회) |
| 표에서 고친 값을 저장하기 | [편집](editing.md#서버에-저장하기) |
| 품목의 수량 합계를 열로 보여 주기 | [계산 열](computed-columns.md#목록의-값을-하나로-줄이기--reduce) |
| 요청과 응답의 모든 필드, 저장 뒤 새로고침 알아보기 | [서버 모드](server-mode.md) |
| 내 API의 요청 형식에 맞추기 | [요청을 직접 처리할 때](../backend-contract.md#요청을-직접-처리할-때) |
