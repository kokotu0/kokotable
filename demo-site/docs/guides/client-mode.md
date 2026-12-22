# 클라이언트 모드

클라이언트 모드는 전체 행을 배열로 넘기고, 필터, 검색, 정렬, 페이지 나누기를 브라우저가 처리하는 방식입니다. 데이터가 수만 건 이하이고 전체를 브라우저로 보내도 될 때 씁니다. 그 밖의 경우는 [클라이언트 · 서버 고르기](data-modes.md)를 보세요.

## 배열 넘기기

행 배열을 `rows`에 넘깁니다. 열은 [시작하기](../getting-started.md)에서 만든 `columns`를 그대로 씁니다.

```tsx
const table = useKokoTable({ rows: ORDERS, columns });
```

표는 `rows`가 다른 배열로 바뀌면 처음부터 다시 계산합니다. 렌더할 때마다 새 배열을 만들지 말고, 내용이 같으면 같은 배열을 넘기세요.

<!-- example: client-mode/pipeline -->

**해 볼 것**: 전역 검색에 `경비실`을 입력하고 Enter를 누르세요. 서버에 묻지 않고 이미 받은 30,000행에서 바로 찾습니다.

<a id="5-배열을-비동기로-받을-때--status"></a>
<a id="한-번-받아-오기--mode-client"></a>

## 받는 중 — `rows: undefined`

데이터를 아직 받지 못했으면 `rows`에 `undefined`를 넘기세요. 그동안 표에 로딩 화면이 나오고 `table.status`는 `"loading"`입니다. 빈 배열을 넘기면 데이터가 없다는 화면이 나오므로 구분해야 합니다.

```tsx
const [orders, setOrders] = useState<Order[]>();   // 처음에는 undefined
useEffect(() => {
  const ctrl = new AbortController();
  loadOrders(ctrl.signal).then(setOrders).catch(showError);
  return () => ctrl.abort();
}, []);
const table = useKokoTable({ rows: orders, columns });
```

- React Query나 SWR을 쓴다면 `useKokoTable({ rows: query.data, columns })`처럼 결과를 그대로 넘기면 됩니다.
- 데이터를 앱이 받으므로 실패했을 때의 안내와 새로고침도 앱이 맡습니다.

<a id="고객을-바꿀-때-이전-행-지우기"></a>

고객마다 다른 배열을 보여 준다면 [다른 고객의 데이터로 바꿀 때](data-modes.md#고객을-전환할-때-이전-행-지우기)도 읽으세요.

<a id="2-파이프라인--무엇이-어떤-순서로"></a>

<a id="8-자주-걸리는-것"></a>

## 계산 순서

브라우저는 아래 순서로 행을 추립니다. 서버 모드도 순서는 같습니다.

| 순서 | 하는 일 |
|---|---|
| 1. [열 필터](filters.md) | 열마다 고른 조건에 맞는 행만 남깁니다. 값이 빈 필터는 건너뜁니다. |
| 2. [전역 검색](search.md) | 검색어가 들어 있는 행만 남깁니다. 띄어쓰기와 대소문자는 구분하지 않습니다. |
| 3. [단계별 필터](filters.md#단계별-필터) | `initial.filterStages`를 썼다면 남은 행을 한 번 더 거릅니다. |
| 4. [정렬](sorting.md) | 빈 값은 방향과 상관없이 맨 뒤에 놓습니다. |
| 5. [페이지](pagination-virtualization.md) | 지금 페이지의 행만 잘라 보여 줍니다. |

[식 열](formula-columns.md)의 값은 1번보다 먼저 계산합니다. 그래서 식 열로도 필터와 정렬을 할 수 있습니다.

<a id="전체-건수와-행-가져오기"></a>
<a id="묶었을-때의-쪽"></a>

## 결과 읽기

| 코드 | 얻는 것 |
|---|---|
| `table.rows` | 지금 페이지의 행 |
| `table.total` | 조건에 맞는 전체 건수 |
| `await table.fetchAll()` | 조건에 맞는 전체 행. 직접 만든 내보내기나 통계에 씁니다. |

그룹으로 묶으면 행이 아니라 그룹 수로 페이지를 나눕니다([그룹으로 묶었을 때](pagination-virtualization.md#그룹핑-중의-쪽)).

<a id="화면-없이-실행하기"></a>

## 화면 없이 계산하기

웹 워커나 Node처럼 화면이 없는 곳에서도 같은 규칙으로 계산할 수 있습니다. `kokotable/engine`의 `runClientQuery`에 배열, 열, [조회 조건](server-mode.md#요청--tablerequest)을 넘기세요.

```ts no-check
import { runClientQuery } from "kokotable/engine";

const { rows, total, filtered } = runClientQuery(ORDERS, columns, {
  columnFilters: [{ id: "status", value: ["완료"] }],
  columnFilterFns: { status: "inArray" },
  pagination: { pageIndex: 0, pageSize: 30 },
});
```

`rows`는 그 페이지의 행, `total`은 전체 건수, `filtered`는 페이지로 나누기 전의 전체 행입니다.
