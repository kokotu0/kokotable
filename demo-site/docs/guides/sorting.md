# 정렬

열 헤더를 누르면 그 열을 기준으로 정렬합니다. 따로 켜지 않아도 됩니다. 처음 순서와 열마다의 동작은 코드로 정합니다.

<!-- example: sorting/multi -->

**해 볼 것**: **고객** 헤더의 ⋯에서 **오름차순 정렬 추가**를 고르세요. 상태와 금액 다음에 고객이 세 번째 기준으로 더해집니다.

<a id="머리글-누르기"></a>

## 헤더로 정렬하기

| 사용자가 한 일 | 결과 |
|---|---|
| 헤더 누르기 | 그 열 하나로 정렬합니다. 누를 때마다 오름차순, 내림차순, 해제 순서로 바뀝니다. |
| 헤더의 ⋯에서 **오름차순 정렬 추가**, **내림차순 정렬 추가** 고르기 | 지금 정렬에 기준을 하나 더합니다. |
| Shift를 누른 채 헤더 누르기 | 위와 같습니다. |

- 키보드로는 헤더에 초점을 두고 Enter나 Space를 누릅니다.
- 기준이 둘 이상이면 화살표 옆에 순서가 숫자로 나옵니다.
- 정렬은 **검색** 버튼을 누르지 않아도 바로 적용됩니다. 보던 페이지에 그대로 있습니다.
- 헤더의 ⋯에는 **오름차순 정렬**, **내림차순 정렬**, **정렬 해제**도 있습니다. 이미 기준인 열은 순서를 지킨 채 방향만 바뀝니다.
- **정렬 추가**는 다른 열로 정렬하고 있을 때만 나옵니다.

## 처음 정렬 — `initial.sort`

열 ID를 적으면 오름차순, 앞에 `-`를 붙이면 내림차순입니다. 여러 개를 적으면 앞의 것부터 적용합니다.

```tsx
useKokoTable({ rows: ORDERS, columns, initial: { sort: "-amount" } });                // 금액이 큰 순서
useKokoTable({ rows: ORDERS, columns, initial: { sort: ["status", "-amount"] } });    // 상태별로, 그 안에서 금액이 큰 순서
```

<a id="코드로-정렬-바꾸기"></a>

### 코드로 바꾸기

| 코드 | 하는 일 |
|---|---|
| `table.sort.by` | 지금 정렬을 읽습니다. 예: `["status", "-amount"]` |
| `table.sort.set("-amount")` | 정렬을 바꿉니다. 배열도 넘길 수 있습니다. |
| `table.reset()` | 정렬, 필터, 페이지, 그룹을 모두 처음 상태로 되돌립니다. |

사용자가 바꾼 정렬을 저장하거나 주소에 담으려면 [프리셋 · URL · 기억](presets-url.md)을 보세요.

<a id="열마다--sort"></a>

## 열마다 다르게 — `sort`

```tsx
{ type: "number", key: "amount", header: "금액", sort: { descFirst: true } },
{ type: "text", key: "memo", header: "메모", sort: false },
```

| 값 | 뜻 |
|---|---|
| `false` | 이 열로 정렬할 수 없습니다. 주소에 저장된 이 열의 정렬도 무시합니다. |
| `{ descFirst: true }` | 헤더를 처음 누르면 내림차순입니다. 금액이나 날짜처럼 큰 값부터 볼 때 씁니다. |
| `{ expandsTo: ["province", "city"] }` | 이 열 대신 적은 필드들로 정렬합니다. |

모든 열의 정렬을 끄려면 표 옵션에 `features: { sort: false }`를 적습니다. 한 번에 한 열로만 정렬하게 하려면 `features: { multiSort: false }`를 적습니다.

<a id="지역을-시도와-시군-순으로-정렬하기"></a>

`expandsTo`는 화면에 보이는 값과 정렬 기준이 다를 때 씁니다. 위 예에서 지역 헤더를 누르면 시·도로 먼저 정렬하고, 같은 시·도 안에서 시·군으로 정렬합니다. [종속 필터](filters-cascade.md)를 쓰는 열에는 단계 필드가 자동으로 들어갑니다.

### 정한 순서로 정렬하기

상태를 ‘대기, 진행, 완료’처럼 업무 순서로 정렬할 때도 `expandsTo`를 씁니다. 순서를 숫자로 계산하는 열을 만들어 숨기고, 상태 열이 그 열로 정렬하게 합니다.

```tsx
const STATUS_ORDER: Record<string, number> = { 대기: 0, 진행: 1, 완료: 2 };

const columns = defineColumns<Order>([
  { type: "text", key: "status", header: "상태", sort: { expandsTo: ["status_order"] } },
  { type: "number", id: "status_order", header: "상태 순서", hidden: "always", filter: false,
    value: (row) => STATUS_ORDER[row.status] ?? null },
]);
```

상태 헤더를 누르면 대기, 진행, 완료 순서로 놓입니다. 목록에 없는 상태는 맨 뒤로 갑니다. [그룹으로 묶었을 때](grouping.md#순서와-건수) 그룹이 놓이는 순서는 바뀌지 않습니다.

서버 모드에서는 서버에도 `status_order`가 있어야 합니다. Python이라면 데이터베이스 모델에 아래처럼 더하고, `TableQuery`의 `request`와 `response` 모델에 `status_order: Optional[int]`를 둡니다. 서버에서 값을 계산하는 다른 방법은 [계산 열](computed-columns.md#서버-모드에서는)에 있습니다.

```python
from sqlalchemy import case
from sqlalchemy.ext.hybrid import hybrid_property

STATUS_ORDER = {"대기": 0, "진행": 1, "완료": 2}

class Order(SQLModel, table=True):
    model_config = {"ignored_types": (hybrid_property,)}
    idx: Optional[int] = Field(default=None, primary_key=True)
    status: str

    @hybrid_property
    def status_order(self) -> Optional[int]:
        return STATUS_ORDER.get(self.status)

    @status_order.inplace.expression
    @classmethod
    def _status_order(cls):
        return case(STATUS_ORDER, value=cls.status)
```

연결된 행을 보여 주는 열(`relation`, `linear`)과 여러 값을 모은 열(`composite`), 표시만 하는 열(`display`)은 처음부터 정렬이 꺼져 있습니다([열 정의](../column-definition.md)).

<a id="4-머리-없이-정렬하기--sortcontrol"></a>

<a id="머리-없이--sortcontrol"></a>
<a id="머리글-없이--sortcontrol"></a>

## 헤더 없는 화면 — `SortControl`

카드 보기처럼 열 헤더가 없는 화면에서는 `SortControl`을 놓으세요. 지금 정렬 기준이 하나씩 나오고, 누르면 방향이 바뀝니다. **정렬 추가**로 기준을 더합니다.

```tsx
<TableRoot table={table}>
  <SortControl />
  <CardContent />
</TableRoot>
```

움직이는 예는 [스타일 갤러리의 카드 보기](../examples/styling.md#카드-보기)에 있습니다.

## 값의 순서

- 숫자 열은 크기순, 날짜 열은 시간순입니다. 클라이언트 모드의 날짜는 `2026-11-28` 같은 ISO 형식이나 `Date` 객체여야 합니다.
- **빈 값**(`null`, `undefined`)은 오름차순이든 내림차순이든 맨 뒤에 옵니다. 빈 글자(`""`)는 글자로 보므로 오름차순에서 맨 앞에 옵니다.
- **비교 방법은 바꿀 수 없습니다.** 정렬은 서버와 같은 규칙으로 표가 직접 하므로, TanStack Table의 `sortingFn`을 적어도 쓰이지 않습니다. 순서를 바꾸려면 [순서를 계산하는 열](#정한-순서로-정렬하기)을 만드세요.
- 텍스트의 순서와 값이 같은 행의 순서는 두 모드가 다를 수 있습니다([클라이언트 / 서버 의미 일치](../client-server-parity.md#다른-점)).

<a id="서버가-정렬을-거절하는-경우"></a>
<a id="7-자주-걸리는-것"></a>

### 서버가 400을 돌려줄 때

서버 모드에서 다음 두 종류의 열로 정렬하면 400 오류가 납니다. 열에 `sort: false`를 적어 막으세요.

- **서버가 허용하지 않은 필드**: 서버의 표 선언에 필드를 추가하면 정렬할 수 있습니다. Python은 `TableQuery`의 `request` 모델입니다.
- **`items.product.name`처럼 한 주문에 값이 여러 개인 필드**: 어느 값으로 줄을 세울지 정할 수 없습니다. 합계나 최댓값으로 정렬하려면 열에 [`reduce`](computed-columns.md#목록의-값을-하나로-줄이기--reduce)를 적으세요.
