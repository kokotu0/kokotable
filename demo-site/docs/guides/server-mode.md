# 서버 모드

서버 모드는 필터, 검색, 정렬, 페이지를 서버가 처리하고 표는 지금 페이지의 행만 받는 방식입니다. 데이터가 많거나 사용자마다 볼 수 있는 행이 다를 때 씁니다. 이 글은 요청과 응답의 모양, 조회 상태, 새로고침 방법을 정리한 참고 글입니다. 처음 연결한다면 [서버에 연결하기](server-quickstart.md)를 먼저 따라 하세요.

## 최소 예

`getRows`에 조회 함수를 넘깁니다. 표는 조건이 바뀔 때마다 이 함수를 호출합니다.

```tsx
const table = useKokoTable({ getRows: fetchOrders, columns });
```

함수는 두 가지를 받습니다.

- `request`: 지금 걸린 조회 조건입니다. [요청](#요청--tablerequest)에서 필드를 설명합니다.
- `signal`: 취소 신호입니다. `fetch`에 넘기면 조건이 또 바뀌었을 때 이전 요청을 중단합니다.

함수가 렌더마다 새로 만들어져도 다시 조회하지 않습니다. 조건이나 표의 `key`가 바뀔 때만 조회합니다.

<!-- example: server-mode/request -->

**해 볼 것**

1. **금액** 헤더를 누르세요. **요청** 탭의 `sorting`과 **SQL** 탭의 `ORDER BY`가 함께 바뀝니다.
2. **한 페이지 행 수**를 **50**으로 바꾸세요. 요청의 `pageSize`와 SQL의 `LIMIT`이 50이 됩니다.

<a id="getrows-결과"></a>

## `getRows` 결과

아래 세 모양 중 하나를 돌려주면 됩니다. 내 API의 응답 모양이 다르면 함수 안에서 바꾸세요.

| 모양 | 언제 | 뜻 |
|---|---|---|
| `{ rows, total }` | 행을 돌려줄 때 | `rows`는 지금 페이지의 행, `total`은 조건에 맞는 전체 건수입니다. |
| `{ groups, total }` | 그룹을 돌려줄 때 | `groups`는 `{ key, value, count, aggregates? }`의 배열, `total`은 그룹 수입니다. |
| `{ data, meta, groups }` | [koko 백엔드](../backend-contract.md)(이 라이브러리가 제공하는 서버 패키지)를 쓸 때 | 서버의 [응답](#koko-응답--tableresponse)을 그대로 돌려줍니다. |

`total`을 빼면 받은 개수를 전체로 봅니다. 그러면 페이지가 하나만 나옵니다.

배열만 돌려주거나 `{ items, total }`처럼 이름이 다르면 표가 읽지 못하므로 오류 화면을 보여 줍니다. 서버가 200으로 보낸 오류 본문도 마찬가지입니다.

## 요청 — `TableRequest`

| 필드 | 내용 | 언제 보내나 | koko 백엔드의 기본값 |
|---|---|---|---|
| `pagination` | `{ pageIndex, pageSize }`. 첫 페이지가 0입니다. | 항상 | 첫 페이지 10행 |
| `columnFilters` | 열 필터. `[{ id, value }]` | 항상. 필터가 없으면 빈 배열 | 없음 |
| `columnFilterFns` | 열마다 쓸 연산자. `{ status: "inArray" }` | 항상. 필터가 있는 열만 | `fuzzy`([검색식](filters-text.md#검색어-조합하기)) |
| `sorting` | 정렬 기준. `[{ id, desc }]` | 정렬했을 때 | `idx` 내림차순 |
| `globalFilter` | 전역 검색어 | 검색했을 때 | 없음 |
| `globalFilterFields` | 검색할 열([전역 검색](search.md)) | 검색했을 때 | 서버가 허용한 텍스트 열 |
| `filterStages` | [단계별 필터](filters.md#단계별-필터) | 단계별 필터를 썼을 때 | 없음 |
| `grouping` | 묶을 열. 앞의 열이 바깥 그룹입니다. | 묶었을 때 | 없음 |
| `groupingTransforms` | 묶는 단위. `{ ordered_at: "year_month", amount: "range:5000" }` | 날짜나 숫자를 구간으로 묶었을 때 | 원래 값으로 묶음 |
| `groupExpansion` | 어느 그룹 안을 요청하는지([그룹 요청](#묶음을-펼쳐-주문-확인하기)) | 묶었을 때 | 맨 바깥 그룹 |
| `aggregation` | 열마다 쓸 집계 함수. `{ amount: ["sum"] }` | 묶었을 때 | 없음 |
| `virtualColumns` | [식 열](formula-columns.md)의 식과 결과 타입 | 식 열이 있을 때 | 없음 |

- 필터, 검색어, 페이지 크기, 그룹을 바꾸면 첫 페이지부터 다시 받습니다. 정렬을 바꾸면 보던 페이지에 그대로 있습니다.
- 페이지 크기에서 **전체**를 고르면 `pageSize`가 999999(`PAGE_SIZE_ALL`)입니다.
- `inArray`처럼 목록을 받는 연산자의 값은 하나여도 배열입니다. `empty`처럼 값이 필요 없는 연산자의 값은 `true`입니다.
- 지금 요청은 `table.request`로 읽을 수 있습니다.

요청 스키마와 버전, 서버가 지켜야 할 규칙은 [백엔드 고르기와 계약](../backend-contract.md)에 있습니다.

<a id="응답-필드-확인하기"></a>

## koko 응답 — `TableResponse`

koko 백엔드의 응답입니다. 행을 돌려줄 때는 `data`가 찹니다.

```jsonc
{ "data": [{ "idx": 300, "order_no": "ORD-0300", "amount": 52000 }], "meta": { "total_count": 128 }, "groups": null }
```

그룹을 돌려줄 때는 `data`가 비고 `groups.nodes`가 찹니다. 이때 `total_count`는 그룹 수입니다.

```jsonc
{ "data": [], "meta": { "total_count": 3 }, "groups": { "nodes": [
  { "group_key": "status", "group_value": "완료", "count": 120, "aggregates": { "amount": { "sum": 5230000 } } }
] } }
```

| 필드 | 표에서 쓰는 곳 | 빠지면 |
|---|---|---|
| `data` | `table.rows` | 행이 없습니다. |
| `meta.total_count` | `table.total`과 페이지 수 | 받은 행 수를 전체로 봅니다. |
| `groups.nodes` | 그룹 줄 | 그룹이 나오지 않습니다. |

<a id="묶음을-펼쳐-주문-확인하기"></a>

### 그룹을 펼칠 때의 요청

묶은 표는 한 번에 한 단계씩 받습니다. `groupExpansion.path`가 지금 펼친 그룹의 위치입니다. 상태와 채널로 묶었다면 이렇게 바뀝니다.

| 사용자가 한 일 | `path` | 서버가 돌려주는 것 |
|---|---|---|
| 표를 처음 열었습니다. | `[]` | 상태별 그룹 |
| **완료**를 펼쳤습니다. | `[{ key: "status", value: "완료" }]` | 완료 안의 채널별 그룹 |
| 그 안의 **온라인**을 펼쳤습니다. | `[…, { key: "channel", value: "온라인" }]` | 완료 · 온라인 주문 |

정리하면 `path`의 길이가 `grouping`보다 짧으면 그룹을, 같으면 행을 돌려줍니다. 한 번에 받는 개수는 `groupExpansion`의 `offset`과 `limit`에 있습니다.

<!-- example: server-mode/groups -->

**해 볼 것**: **완료**를 펼치고 그 안의 **온라인**을 펼치세요. **응답** 탭의 내용이 그룹(`groups.nodes`)에서 주문(`data`)으로 바뀝니다.

<a id="6-로딩--에러--재조회"></a>

## 상태 — `status` · `fetching` · `refetch`

`table.status`는 조회가 어디까지 왔는지 알려 줍니다. 화면은 표가 알아서 바꿉니다.

| `table.status` | 뜻 | 화면 |
|---|---|---|
| `"loading"` | 보여 줄 행이 아직 없습니다. | 행 모양의 회색 줄 |
| `"refreshing"` | 이전 행을 둔 채 새로 받고 있습니다. | 이전 행과 진행 막대 |
| `"ready"` | 다 받았습니다. | 표 |
| `"error"` | 실패했습니다. 받아 둔 행은 `table.rows`에 남아 있습니다. | 오류 화면 |

- `table.fetching`은 요청이 나가 있는 동안 `true`입니다.
- `table.refetch()`는 지금 조건으로 다시 받습니다.
- 펼친 그룹 하나만 실패하면 그 그룹 아래에만 **다시 시도** 줄이 나옵니다.

<a id="바깥-값--오류"></a>
<a id="조회-오류-처리하기"></a>

## 오류

조회에 실패하면 `getRows`에서 오류를 던지세요. `fetch`는 400이나 500에도 오류를 던지지 않으므로 `res.ok`를 직접 확인해야 합니다.

```ts no-check
if (!res.ok) throw Object.assign(new Error(await res.text()), { status: res.status });
```

표는 오류의 `status`(axios라면 `response.status`)를 보고 제목을 정합니다. 오류의 `message`는 그 아래에 나옵니다.

| 상태 코드 | 제목 | 버튼 |
|---|---|---|
| 400 | 필터를 해석할 수 없습니다 | **다시 시도**, **필터 초기화**(강조) |
| 그 밖 | 조회에 실패했습니다 | **다시 시도**, **필터 초기화** |

표는 실패한 요청을 자동으로 다시 보내지 않습니다. 필요하면 조회 함수 안에서 재시도하세요. 400은 조건이 잘못된 것이라 다시 보내도 결과가 같습니다.

## 저장 뒤 다시 받기

<a id="현재-표-새로고침하기"></a>

같은 화면에서 저장했다면 `table.refetch()`를 호출하세요. 저장해 둔 조회 결과를 버리고, 지금 페이지와 펼친 그룹의 행을 다시 받습니다. 이 표로 만든 [피벗](pivot-server.md)도 함께 다시 받습니다. 새 응답이 올 때까지 화면의 행은 그대로입니다.

<a id="다른-화면에서-목록-갱신하기"></a>

편집 창처럼 `table`에 접근할 수 없는 곳에서는 `invalidateTables`를 씁니다. 표에 `key`로 이름을 붙이고 그 이름을 넘기세요.

```tsx no-check
import { invalidateTables } from "kokotable";

// 목록 화면
const table = useKokoTable({ key: "orders", getRows: fetchOrders, columns });

// 편집 창
async function save(order: Order) {
  await api.saveOrder(order);
  invalidateTables("orders");
}
```

| 호출 | 다시 받는 표 |
|---|---|
| `invalidateTables("orders")` | `key`가 `orders`이거나 `orders:`, `orders/`로 시작하는 표 |
| `invalidateTables((key) => key.endsWith("list"))` | 함수가 `true`를 돌려준 표 |
| `invalidateTables()` | 화면에 있는 모든 서버 표 |

- 다시 받게 한 표의 수를 돌려줍니다.
- 지금 화면에 없는 표는 대상이 아닙니다. 다음에 그 화면을 열면 새로 받습니다.
- `rows`를 쓰는 클라이언트 모드 표도 대상이 아닙니다. 앱이 배열을 새로 받아 넘기세요.

<a id="이전-조회-결과-재사용하기"></a>
<a id="주기적으로-조회하기"></a>

## 다시 받는 때

표는 조건이 바뀔 때만 조회합니다. 창에 다시 초점이 오거나 시간이 지났다고 스스로 조회하지는 않습니다.

- **이미 본 조건**: 표마다 최근 결과 50개를 5분 동안 기억합니다. 그 안에 같은 조건으로 돌아가면 요청 없이 바로 보여 줍니다.
- **같은 요청**: 이미 받는 중인 요청은 다시 보내지 않고 함께 씁니다.
- **주기적인 새로고침**: 앱에서 타이머로 `table.refetch()`를 호출하세요.

<a id="react-query-를-쓰는-앱"></a>

## 보내는 도구

요청은 앱이 이미 쓰는 도구로 보내면 됩니다. 인증 헤더와 기본 주소도 그 도구의 설정을 따릅니다.

```tsx no-check
// axios — 응답 본문은 res.data에 있습니다
const fetchOrders: GetRows<Order> = (request, { signal }) =>
  api.post("/orders/query", request, { signal }).then((res) => res.data);

// OpenAPI로 만든 SDK(hey-api 등)
const fetchOrders: GetRows<Order> = (request, { signal }) =>
  queryOrders({ body: request, signal, throwOnError: true }).then((res) => res.data);
```

React Query는 필요 없습니다. 앱의 캐시와 재시도 설정을 표에도 쓰고 싶을 때만 `getRows` 안에서 `fetchQuery`를 호출하세요. 쿼리 키에 `request`를 넣어야 조건별로 결과가 나뉩니다.

```tsx no-check
const queryClient = useQueryClient();
const table = useKokoTable({
  key: "orders",
  columns,
  getRows: (request, { signal }) => queryClient.fetchQuery({
    queryKey: ["orders", request],
    queryFn: () => api.post("/orders/query", request, { signal }).then((res) => res.data),
    staleTime: 30_000,
  }),
});
```

저장한 뒤에는 `queryClient.invalidateQueries({ queryKey: ["orders"] })`와 `invalidateTables("orders")`를 **둘 다** 호출하세요. 앞의 것은 React Query의 캐시만 비우고, 표를 다시 조회하지는 않습니다.

<a id="묶음-경로에-맞춰-응답하기"></a>

## 직접 만든 서버에서 그룹 돌려주기

koko 백엔드([Python](../server/README.md) · [Node](backend-node.md) · [Rust](backend-rust.md) · [Java](backend-java.md))는 요청을 보고 그룹을 줄지 행을 줄지 스스로 정합니다. 직접 만든 API라면 조회 함수에서 `path`의 길이로 나누세요. 아래는 상태 하나로만 묶는 예입니다.

```ts check
import type { GetRows, TableRequest } from "kokotable";

type Order = { idx: number; status: string; amount: number };
declare function listOrders(request: TableRequest, signal: AbortSignal): Promise<{ items: Order[]; count: number }>;
declare function countByStatus(request: TableRequest, signal: AbortSignal): Promise<{ status: string; n: number; sum: number }[]>;

export const fetchOrders: GetRows<Order> = async (request, { signal }) => {
  const depth = request.groupExpansion?.path.length ?? 0;
  if ((request.grouping?.length ?? 0) > depth) {
    // 아직 펼칠 단계가 남았으면 그룹을 돌려줍니다
    const groups = await countByStatus(request, signal);
    return { groups: groups.map((g) => ({ key: "status", value: g.status, count: g.n, aggregates: { amount: { sum: g.sum } } })), total: groups.length };
  }
  // 마지막 단계면 path와 groupExpansion의 offset · limit에 맞는 행을 돌려줍니다
  const { items, count } = await listOrders(request, signal);
  return { rows: items, total: count };
};
```

<a id="거래처가-바뀔-때-표-새로-열기"></a>

## 거래처마다 주소가 다를 때

조회 함수가 컴포넌트의 값을 쓰면, 그 값이 바뀔 때 표도 새로 만들어야 합니다. 컴포넌트를 쓰는 곳에서 `<TenantOrders key={tenantId} tenantId={tenantId} />`처럼 `key`를 주세요. `key`가 없으면 거래처를 바꿔도 이전 거래처의 행이 남습니다.

```tsx check
import { defineColumns, type TableResponse } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";

type Order = { idx: number; order_no: string; amount: number };
const columns = defineColumns<Order>([
  { type: "text", key: "order_no", header: "주문번호" },
  { type: "number", key: "amount", header: "금액" },
]);

export function TenantOrders({ tenantId }: { tenantId: string }) {
  const table = useKokoTable({
    columns,
    getRows: async (request, { signal }) => {
      const res = await fetch(`/api/tenants/${tenantId}/orders/query`, {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(request), signal,
      });
      if (!res.ok) throw Object.assign(new Error(await res.text()), { status: res.status });
      return (await res.json()) as TableResponse<Order>;
    },
  });
  return <KokoTable table={table} />;
}
```

필터는 그대로 두고 행만 새로 받는 방법은 [다른 고객의 데이터로 바꿀 때](data-modes.md#고객을-전환할-때-이전-행-지우기)에 있습니다.

<a id="10-자주-걸리는-것"></a>
<a id="8-자주-걸리는-것"></a>

## 다음에 읽을 글

| 하려는 일 | 글 |
|---|---|
| 페이지 크기와 큰 목록 다루기 | [페이지 · 가상화](pagination-virtualization.md) |
| 두 모드의 결과가 다른 경우 알아보기 | [클라이언트 / 서버 의미 일치](../client-server-parity.md) |
| 요청이 실패하거나 행이 안 나올 때 | [문제 해결](../troubleshooting.md#조회) |
