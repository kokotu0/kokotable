# 집계와 합계 줄

집계는 그룹마다 합계나 평균을 보여 주는 기능입니다. 합계 줄은 표 맨 아래에 붙는 한 줄입니다. 둘 다 열 정의에 옵션 하나를 더해서 켭니다.

| 보고 싶은 것 | 열에 적을 것 |
|---|---|
| 그룹마다 합계나 평균 | `agg: "sum"` |
| 표 맨 아래 합계 한 줄 | `total: "sum"` |

<!-- example: aggregation/sum-avg -->

**해 볼 것**: 온라인 줄에서 금액의 **합계**를 누르고 **평균**을 고르세요. 모든 채널의 금액이 평균으로 바뀝니다.

<a id="열에-선언--agg"></a>

## 그룹마다 집계하기 — `agg`

함수가 하나면 이름을, 여러 개면 배열을 적습니다. 값은 주문을 [그룹으로 묶었을 때](grouping.md) 그룹 줄에 나옵니다. 함수가 여러 개면 처음에는 첫 번째 값이 보이고, 그 값을 누르면 다른 함수로 바꿀 수 있습니다.

```tsx no-check
{ type: "number", key: "amount", header: "금액", agg: ["sum", "avg"], cell: { format: { currency: "KRW" } } },
{ type: "text", key: "status", header: "상태", agg: "count_distinct" },
{ type: "date", key: "ordered_at", header: "주문일", agg: "max" },   // 그룹의 마지막 주문일
```

사용자는 열 헤더 메뉴나 그룹 설정(톱니 버튼)에서 함수를 더하거나 뺄 수 있습니다. 날짜 열과 선택지가 없는 글자 열은 `agg`를 적어야 이 메뉴에 나옵니다. 집계 메뉴에 나오지 않게 하려면 열에 `agg: false`를 적습니다. 사용자가 고른 함수를 다음 방문 때도 유지하려면 `remember: { include: ["aggregation"] }`을 지정합니다([프리셋 · URL · 기억](presets-url.md)).

<a id="내장-함수"></a>

### 고를 수 있는 함수

| 이름 | 뜻 | 쓸 수 있는 열 | 서버 모드 |
|---|---|---|---|
| `sum` · `avg` | 합계 · 평균 | 숫자 | 가능 |
| `min` · `max` | 최솟값 · 최댓값. 날짜는 가장 이른 날과 가장 늦은 날입니다. | 숫자와 날짜 | 가능 |
| `count` | 값이 있는 행의 수 | 모든 열 | 가능 |
| `count_distinct` | 중복을 뺀 값의 수 | 모든 열 | 가능 |
| `count_true` | 참인 행의 수 | 참거짓 | 가능 |
| `median` · `stddev` | 중간값 · 표준편차 | 숫자 | 불가 |
| `mode` | 가장 많이 나온 값 | 숫자와 참거짓을 뺀 열 | 불가 |
| `ratio` | 전체 행 중 값이 있는 행의 비율 | 모든 열 | 불가 |

- 결과는 그 열의 셀과 같은 모양으로 나옵니다. 셀이 `₩12,000`이면 합계도 `₩46,000`이고, 날짜 열의 최댓값은 `2026-11-30`입니다. 개수와 비율에는 단위를 붙이지 않습니다.
- 셀을 `cell.render`로 직접 그리는 열은 `cell.format`도 함께 적으세요. 그룹 줄과 합계 줄은 `format`을 보고 단위를 붙입니다.
- 합계, 최솟값, 최댓값은 오차 없이 계산합니다. 큰 숫자를 글자(`"9007199254740993"`)나 `bigint`로 받아도 끝자리까지 맞습니다. 자바스크립트의 숫자로 나타낼 수 없는 결과는 글자로 나오므로, 결과를 직접 다룰 때는 `number | string`으로 받으세요. 평균과 [피벗](pivot.md)은 자바스크립트 숫자로 계산합니다.
- 빈 값은 빼고 계산합니다. 그래서 `count`는 그룹 이름 옆의 `(12)`보다 작을 수 있습니다. 괄호 안의 숫자는 빈 값도 포함한 행의 수입니다.
- 평균은 단계가 여럿이어도 항상 원래 행에서 계산합니다. 아래 단계의 평균을 다시 평균 내지 않습니다.

<a id="서버에서-지원하는-함수-확인하기"></a>

서버 모드에서 쓸 수 없는 함수는 요청에서 빠지고 메뉴에도 나오지 않습니다. 아래 예제에서 데이터 모드를 바꿔 비교해 보세요.

<!-- example: aggregation/client-only -->

### 칩 대신 숫자만 보이기

집계값은 `합계: ₩46,000` 모양의 칩으로 나옵니다. 모양을 바꾸려면 `AggregateChip` 컴포넌트를 바꿉니다. `useAggregateChip`에 받은 속성을 그대로 넘기면 단위가 붙은 글자를 돌려줍니다.

```tsx check
import { useAggregateChip } from "kokotable/renderers/core";
import { KokoTable, type AggregateChipProps, type KokoTableInstance } from "kokotable/table";

function Total(props: AggregateChipProps) {
  const chip = useAggregateChip(props);
  return <b aria-label={chip.ariaLabel}>{chip.valueText}</b>;   // ₩46,000
}

export function Orders<T>({ table }: { table: KokoTableInstance<T> }) {
  return <KokoTable table={table} components={{ AggregateChip: Total }} />;
}
```

이렇게 바꾸면 값을 눌러 함수를 바꾸는 메뉴도 사라집니다. 함수는 열 헤더 메뉴나 그룹 설정에서 바꿀 수 있습니다. 메뉴를 직접 그리려면 `chip.options`의 `label`과 `select()`를 쓰세요.

<a id="표-맨-아래-합계-줄-footer"></a>
<a id="합계-문구-넣기"></a>

## 표 맨 아래 합계 줄 — `total`

열에 `total`을 적으면 표 맨 아래에 합계 줄이 생깁니다. 그룹으로 묶지 않아도 됩니다.

```tsx no-check
{ type: "text", key: "order_no", header: "주문번호", props: { footer: "합계" } },  // 합계 줄에 넣을 글자
{ type: "number", key: "amount", header: "금액", total: "sum" },
```

`sum`, `count`, `min`, `max`, `avg` 중 하나를 쓸 수 있습니다. `count`는 모든 열에, 나머지는 숫자 열에 씁니다. 값에는 그 열의 통화나 단위가 붙습니다.

<!-- example: aggregation/footer -->

**해 볼 것**: 다음 페이지로 넘기세요. 합계가 달라집니다.

> **합계 줄은 현재 페이지만 계산합니다.** 조건에 맞는 모든 주문의 합계가 필요하면 [피벗](pivot.md)의 총계를 쓰세요.

<a id="쪽별-합계-계산하기"></a>
<a id="그룹-평균-구하기"></a>

그룹으로 묶었을 때는 현재 페이지에 있는 첫 단계 그룹의 값을 합칩니다. 접혀 있는 그룹도 포함됩니다.

묶은 표에서 `total: "avg"`를 쓰고 그 열에 빈 값이 있다면 `agg: ["sum", "count"]`도 적으세요. 합계 줄의 평균은 그룹마다의 합계와 개수로 계산하기 때문입니다. 개수가 없으면 빈 값이 있는 행까지 세어 평균이 조금 달라집니다.

<a id="사용자-집계--defineaggregation"></a>

## 직접 만든 함수로 집계하기 — `defineAggregation`

목록에 없는 계산이 필요하면 함수를 만들어 등록합니다. 아래는 금액의 90분위수(작은 순서로 세웠을 때 90% 위치의 값)를 구하는 예입니다.

<!-- example: aggregation/custom -->

<a id="브라우저에서-주문-금액의-90분위-계산하기"></a>

**1. 함수를 만듭니다.**

```tsx no-check
import { defineAggregation } from "kokotable";

const p90 = defineAggregation({
  id: "p90", label: "90분위", shortLabel: "P90",
  applies: (type) => type === "number",
  inheritFormat: true,
  compute(values) {
    const sorted = values.filter((v): v is number => typeof v === "number").sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length * 0.9)] ?? null;
  },
});
```

| 항목 | 뜻 |
|---|---|
| `applies(type)` | 어떤 종류의 열에서 고를 수 있는지 정합니다. |
| `compute(values, ctx)` | 그룹의 값을 받아 결과를 돌려줍니다. 빈 값도 들어오므로 직접 걸러야 합니다. |
| `inheritFormat` | `true`면 결과에 열의 통화, 단위, 날짜 형식을 씁니다. 금액에서 금액이 나오는 계산에 켭니다. |
| `format(value)` | 화면에 표시할 글자를 직접 만듭니다. 둘 다 생략하면 숫자 형식을 씁니다. |
| `server` | 서버에도 같은 함수가 있으면 `true`로 둡니다. |

<a id="표에-함수-등록하기"></a>

**2. 앱에 등록하고 열에 이름을 적습니다.**

```tsx no-check
<KokoProvider renderer={muiRenderer} aggregations={[p90]}>…</KokoProvider>

{ type: "number", key: "amount", header: "금액", agg: ["p90", "sum"] }
```

<a id="서버에-같은-이름으로-등록하기"></a>

### 서버 모드에서 쓰기

서버 모드에서는 계산을 서버가 합니다. 위 함수에 `server: true`를 더하고, 서버에도 같은 이름으로 함수를 등록하세요. 브라우저는 함수의 이름만 보냅니다.

```py
from kokotable_server import GroupAggregation, TableQuery
from sqlmodel import select

def percentile90(values):
    numbers = sorted(v for v in values if v is not None)
    return numbers[len(numbers) * 9 // 10] if numbers else None

p90 = GroupAggregation(id="p90", types={"number"}, compute=percentile90)
orders = TableQuery(select(Order), request=OrderRow, response=OrderRow, aggregations=[p90])
```

- Node는 표 정의에 `aggregations: [p90]`, Rust는 `Table::new("orders").aggregation("p90", ColumnType::is_numeric, p90)`으로 등록합니다.
- 이름은 영문자로 시작해야 하고 위 표의 이름과 겹치면 안 됩니다.
- 그룹의 값을 모두 읽어서 계산하므로 그룹이 크면 메모리를 많이 씁니다.
- 직접 만든 함수는 그룹 줄에서만 쓸 수 있습니다. [피벗](pivot.md#행--열--값-정하기--pivotspec)과 `total`에는 쓸 수 없습니다.

## 함수의 이름 바꾸기

“합계”, “평균” 같은 이름은 `KokoProvider`의 `labels.aggregations`로 바꿉니다([덮어쓰기와 확장](../customization.md#문구)).

다음: [피벗](pivot.md)
