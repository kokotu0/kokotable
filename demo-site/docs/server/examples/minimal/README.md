# 가장 작은 백엔드 — FastAPI + SQLModel 한 파일

[`app.py`](../../../../../servers/python/examples/app.py)는 kokotable 표를 바로 연결해 볼 수 있는 FastAPI 서버입니다. 모델, 예제 데이터, 조회 주소가 이 파일 하나에 들어 있습니다. 서버 모드를 처음 시험하거나 내 서버의 출발점이 필요할 때 씁니다.

```mermaid
flowchart LR
  F["React 표<br/>POST /api/orders/query"] --> R["table_query_router<br/>요청을 SQL로 변환"]
  R --> DB[("SQLite 메모리<br/>고객 4명 · 주문 200건")]
  R --> O["응답<br/>주문 목록 + 전체 건수"]
```

<a id="띄우기"></a>

## 실행

Python 3.12 이상이 필요합니다. 저장소 루트에서 실행하세요.

```bash
python -m venv .venv && . .venv/bin/activate
pip install "./servers/python[fastapi]" uvicorn
cd servers/python/examples
uvicorn app:app --reload --port 8000
```

다른 터미널에서 금액이 큰 주문 두 건을 요청합니다.

```bash
curl -s localhost:8000/api/orders/query -H 'content-type: application/json' \
  -d '{"pagination": {"pageIndex": 0, "pageSize": 2}, "sorting": [{"id": "amount", "desc": true}]}'
```

`data`에 주문 두 건이, `meta.total_count`에 전체 건수 200이 들어옵니다. 예제 데이터는 서버를 다시 시작해도 같습니다.

```jsonc
{
  "success": true,
  "message": "Success",
  "data": [
    { "idx": 11, "order_no": "ORD-0011", "status": "대기", "amount": 500000,
      "ordered_at": "2026-11-02T18:00:00", "customer": { "idx": 4, "name": "최들판", "grade": "NORMAL" } },
    { "idx": 190, "order_no": "ORD-0190", "status": "완료", "amount": 498000,
      "ordered_at": "2026-11-25T03:00:00", "customer": { "idx": 3, "name": "박구름", "grade": "NORMAL" } }
  ],
  "meta": { "total_count": 200, "failed_count": 0, "success_count": 0 },
  "groups": null
}
```

이제 [서버에 연결하기](../../../guides/server-quickstart.md)의 React 화면이 이 주소에서 주문을 받을 수 있습니다.

<a id="파일-안에서-무엇이-무엇인가"></a>

## 내 앱에 옮기기

모델과 응답 모델만 내 것으로 바꾸면 됩니다. 예제는 SQLModel 0.0.45 이상이 필요합니다. 그보다 낮으면 `NaiveDatetime`을 `datetime`으로 바꾸세요.

| 코드 | 하는 일 | 바꿀 것 |
|---|---|---|
| `Customer` · `Order` | 데이터베이스 테이블입니다. 주문마다 고객 한 명이 연결됩니다. | 내 모델 |
| `CustomerRef` · `OrderRow` | 화면에 보낼 필드입니다. | 화면에 필요한 필드 |
| `orders` | 표를 선언합니다. `request`에 적은 모델의 필드만 필터, 정렬, 그룹에 쓸 수 있습니다. 예제는 응답과 같은 `OrderRow`를 적었습니다. | 조회할 열이 응답과 다르면 `request`에 다른 모델 |
| `engine` · `get_session` | 데이터베이스에 연결합니다. | PostgreSQL이면 `pip install "psycopg[binary]"`를 실행하고 `create_engine("postgresql+psycopg://…")`로 바꾸고 `register_sqlite_functions` 줄을 지웁니다. |
| `CORSMiddleware` | 다른 포트에서 실행하는 화면의 요청을 허용합니다. | 화면의 주소. Vite 프록시를 쓰면 지워도 됩니다. |
| `table_query_router(...)` | `POST /api/orders/query`를 만듭니다. `scope=ALL_ROWS`는 누구에게나 모든 행을 보여 준다는 뜻입니다. | 주소와 [`scope`](../../README.md#scope-tenant-permissions) |

예를 들어 `customer.grade`로는 필터를 적용할 수 있습니다. `OrderRow`에 없는 `customer_idx`로 정렬하면 서버가 400을 돌려줍니다.

<a id="다음"></a>

## 더 필요한 것

- **사용자마다 볼 수 있는 주문이 다르다면** 라우터의 `scope`를 [조건을 만드는 함수](../../README.md#scope-tenant-permissions)로 바꾸세요.
- **공개 API로 쓴다면** 한 번에 받을 수 있는 행 수를 [`TableLimits`](../../README.md#limits)로 제한하세요.
- **주문을 등록하고 고치려면** [한 건 읽기와 저장](../../../guides/backend-python-api.md#한-건-읽기와-저장)을 보세요. 예제는 [`edit_app.py`](../../../../../servers/python/examples/edit_app.py)입니다.
- **고객, 상품, 품목까지 연결한 예**는 문서 사이트의 예제가 쓰는 [`demo_shop`](../../../../../servers/python/examples/demo_shop/)에 있습니다.
