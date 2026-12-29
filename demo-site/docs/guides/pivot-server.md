# 서버 피벗

서버 모드의 피벗은 서버가 계산합니다. 브라우저가 주문을 한 페이지만 가지고 있어도 조건에 맞는 주문 전체의 합계를 볼 수 있습니다. 표에는 `getRows`가 있듯이, 피벗에는 `getPivot`이 필요합니다.

<a id="서버에-보낸-조건과-결과-확인하기"></a>

<!-- example: pivot/config-panel -->

### 표시용 속성

서버가 품목 ID를 기준으로 묶었다면 `dimensions[].values[]`의 항목을 `{ "raw": 17, "label": "필터", "attributes": { "code": "F-17", "name": "필터" } }`처럼 줄 수 있습니다. 원본 ID나 집계 키를 바꾸지 않고 `[F-17] 필터` 또는 `F-17`로 표시합니다. [표시 형식 선언](pivot-panel.md)을 참고하세요.

Python은 `TableQuery.pivot`의 `dimension_attributes_loader`, Node는 `runPivot` 옵션의 `dimensionAttributesLoader`, Rust는 `run_pivot_with_attributes`, Java는 `DimensionAttributesLoader`를 이용합니다. 앱 콜백은 **이미 접근이 허용된 항목에 한해** 표시할 속성만 반환해야 합니다. 테넌트와 열 권한은 조회 시점에도 검사하세요. 보내지 않은 속성은 원래 라벨로 대체됩니다. 콜백을 등록하지 않으면 기존 응답을 그대로 보냅니다.

**해 볼 것**: 데모 설정에서 **서버** 모드를 고르고, 패널에서 고객 등급을 **VIP**로 고르세요. 결과 아래의 **피벗 설정 · 결과 · 마지막 서버 요청과 응답 JSON**을 펼치면 서버와 주고받은 내용이 보입니다.

<a id="양쪽-잇기--표의-지금-조건으로-서버-피벗"></a>

## 연결하기

[서버에 연결하기](server-quickstart.md)에서 만든 앱에 피벗 주소 하나를 더합니다.

<!-- python-route -->

<a id="파이썬-서버에-조회-경로-추가하기"></a>

### 1. 서버에 주소 추가하기

`app.py` 끝에 붙여 넣으세요. `Order`, `OrderRow`, `get_session`, `app`은 이미 있는 것을 씁니다.

```python
# app.py
from typing import Optional
from fastapi import Depends
from pydantic import BaseModel
from sqlmodel import Session
from kokotable_server import PivotLongResult, PivotSpec
from kokotable_server.fastapi import SourceBody

class PivotBody(BaseModel):
    request: Optional[SourceBody] = None   # 표에 적용한 필터와 검색어. 없으면 전체
    spec: PivotSpec                        # 행 · 열 · 값

@app.post("/api/orders/pivot", response_model=PivotLongResult)
def pivot_orders(body: PivotBody, session: Session = Depends(get_session)):
    return orders.pivot(session, body.spec, body.request)
```

<!-- /python-route -->

> **이 주소는 누구에게나 모든 주문을 집계해 줍니다.** 사람마다 볼 수 있는 주문이 다르면 `orders.pivot(…)`에 `where=`를 넘기세요. 목록의 `scope`는 피벗 주소에 적용되지 않습니다. 완성된 코드는 [행 범위](row-scope.md#넘겨야-하는-곳)에 있습니다.

<a id="react에서-조회-함수-연결하기"></a>

### 2. React에서 연결하기

`getPivot`은 `{ request, spec }`을 받아 서버에 보내고 응답을 그대로 돌려주는 함수입니다. `request`에는 표에 적용한 필터와 검색어가, `spec`에는 행, 열, 값이 들어 있습니다.

```tsx check
// src/OrdersPivot.tsx
import type { KokoTableInstance, PivotSpec } from "kokotable";
import { PivotTable, usePivot, type PivotServerFn } from "kokotable/table";

const spec: PivotSpec = {
  axes: [[{ source: "status" }], [{ source: "ordered_at", transform: "year_month" }]],
  values: [{ agg: "sum", source: "amount" }],
};

const getPivot: PivotServerFn = async (body, { signal }) => {
  const res = await fetch("/api/orders/pivot", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal,
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
};

export function OrdersPivot({ table }: { table: KokoTableInstance<{ status: string; ordered_at: string; amount: number }> }) {
  const pivot = usePivot(table, spec, { getPivot });
  return <PivotTable pivot={pivot} />;
}
```

<a id="정렬과-비율이-계산되는-곳-확인하기"></a>
<a id="서버에-보내는-설정-구분하기"></a>

## 서버와 브라우저가 나눠 하는 일

서버는 셀마다 집계한 값을 보내고, 브라우저는 그 값으로 표를 만듭니다. 그래서 비율로 바꿔 보거나 상위 몇 개만 남길 때도 화면의 설정만 바꾸면 됩니다.

| 하는 일 | 어디서 |
|---|---|
| 필터와 검색에 맞는 주문 고르기 | 서버 |
| 행과 열로 나눠 집계하기 | 서버 |
| 값으로 정렬하기(`rowSort`) | 서버. 받은 뒤 브라우저가 한 번 더 정렬합니다. |
| 비율과 순위(`showAs`), 두 값 나누기(`ratio`) | 브라우저 |
| 상위 몇 개(`topN`), 집계한 값으로 거르기(`valueFilters`, `having`), 이름으로 거르기, 여러 정렬 기준(`prioritySort`) | 브라우저 |
| 단위와 소수 자릿수, 소계 위치, 표 모양 | 브라우저 |

## 자체 서버에서 구현할 때

koko 백엔드를 쓰지 않는다면 아래 형식으로 요청을 받고 응답하세요.

<a id="받는-요청"></a>

### 받는 요청

```json
{
  "request": {
    "columnFilters": [{ "id": "paid", "value": true }],
    "columnFilterFns": { "paid": "equals" }
  },
  "spec": {
    "axes": [[{ "source": "channel" }], [{ "source": "status" }]],
    "values": [{ "source": "amount", "agg": "SUM" }]
  }
}
```

`request`는 표에 적용한 조건이고, [서버 모드 요청](server-mode.md)의 필터와 검색어 부분과 같습니다. `spec`은 화면의 피벗 설정과 거의 같지만 다음이 다릅니다.

- **집계 이름**은 `SUM`처럼 대문자로 옵니다.
- **같은 원본 열**을 합계와 평균에 함께 쓰면 첫 선언만 읽지 말고 `values`·`having`·정렬에 필요한 집계를 합칩니다. `aggs`를 생략한 값이 있으면 그 열에 허용된 집계를 모두 계산합니다.
- **평균**(`AVG`)에는 값이 있는 행의 `COUNT`도 실어 보냅니다. 건수가 0이면 값이 모두 비어 있으므로 실제 평균 0과 구별할 수 있습니다. 여러 칸을 합칠 때는 각 칸의 `SUM`과 `COUNT`를 각각 더해 나눕니다. `SUM`을 보내지 않는다면 원본에서 계산한 평균 소계와 총계가 필요합니다.
- <a id="날짜-단계-전달하기"></a>**날짜 단위**가 `year_month`면 `year`와 `year_month` 두 단계로 나뉘어 옵니다. 받은 단계대로 집계하면 됩니다.
- <a id="빈-축-처리하기"></a>**빈 배열**(`[]`)로 온 행이나 열은 나누지 않습니다. 둘 다 비면 전체를 하나로 집계합니다.
- <a id="열-수-상한-설정하기"></a>**열 수 상한**은 `max_pivot_values`라는 이름으로 옵니다. 결과를 자르지 말고 모두 돌려주세요. 화면이 자르고 몇 열이 빠졌는지 알립니다.
- **값 정렬**은 `rowSort`가 아니라 `sort`라는 이름으로 `value`, `agg`, `direction`, `column`이 옵니다.
- **소계 요청**(`subtotals: true`)은 고유 개수와 [앱 서버의 그룹 페이지](pivot-pages.md)에서 반드시 원본으로 다시 집계합니다. 일반 관계 축에는 `subtotals_if_many: true`도 함께 옵니다. 이때 `customer.region`처럼 주문마다 값이 하나뿐인 축만 있으면 소계를 생략해도 됩니다. `lines.product`처럼 한 주문이 여러 품목에 속할 수 있거나 관계를 모르면 품목별 금액을 더하지 말고 원본 주문에서 소계와 총계를 다시 계산하세요. 이 힌트를 모르는 기존 koko 서버는 모든 소계를 계산하므로 35개 조합을 넘는 경우 서버도 업데이트하세요.
- `usePivot`에는 `group_pagination` 없이 집계한 전체 응답을 줍니다. `total_row_groups`가 설정된 페이지 응답은 비율과 순위가 달라질 수 있어 거부합니다.
- **`having`에만 쓴 값**도 `values`에 더해져 옵니다.
- **브라우저가 계산하는 설정은 오지 않습니다.** `showAs`, `ratio`, `format`, `topN`, `valueFilters`, `prioritySort`, `compare`, `columnOrder`, 펼친 단계 등입니다.

<a id="응답-형식"></a>
<a id="응답에서-소계와-총계-찾기"></a>

### 돌려줄 응답

```json
{
  "dimensions": [
    { "source": "channel", "label": "채널", "values": [{ "raw": "온라인", "label": "온라인" }] },
    { "source": "status", "label": "상태", "values": [{ "raw": "완료", "label": "완료" }, { "raw": "대기", "label": "대기" }] }
  ],
  "values_meta": [{ "source": "amount", "label": "금액" }],
  "facts": [
    { "dim_values": { "channel": "온라인", "status": "완료" }, "values": { "amount@@SUM": 587000 } },
    { "dim_values": { "channel": "온라인", "status": "대기" }, "values": { "amount@@SUM": 42000 } }
  ]
}
```

| 필드 | 뜻 |
|---|---|
| `dimensions` | 행과 열의 기준마다 하나씩. `values`에는 나온 값(`raw`)과 화면에 보일 이름(`label`)을 적습니다. |
| `values_meta` | 집계한 필드의 이름 |
| `facts` | 셀마다 하나씩. `dim_values`는 어느 행과 열인지, `values`는 집계한 값입니다. |

- 날짜 단위가 있는 기준은 `ordered_at_year_month`처럼 필드 이름 뒤에 단위를 붙여 부릅니다. `dimensions`의 `source`와 `dim_values`에 모두 이 이름을 씁니다.
- 집계한 값의 이름은 `필드@@집계`입니다. 예: `amount@@SUM`
- 평균을 요청받으면 `amount@@AVG`와 함께 `amount@@SUM`, `amount@@COUNT`도 보내세요. 소계와 총계의 평균을 계산하는 데 씁니다.

<a id="고유-개수-소계--총계--subtotals"></a>
<a id="중복을-빼고-소계-요청하기"></a>
<a id="집계-조건으로-행-거르기"></a>

### 중복을 뺀 개수의 소계

보통 소계와 총계는 브라우저가 `facts`를 더해서 만듭니다. 그런데 중복을 뺀 개수(`COUNT_DISTINCT`)는 더할 수 없습니다. 같은 고객이 온라인과 매장에서 모두 주문했다면 채널마다 1명이지만 전체는 2명이 아니라 1명입니다.

그래서 값이나 집계 조건에 이 집계가 있으면 `spec`에 `"subtotals": true`가 함께 옵니다. 이때는 원본 주문에서 다시 계산한 소계와 총계를 `facts`에 더해 주세요.

```json
{ "dim_values": { "channel": "온라인" }, "values": { "customer_id@@COUNT_DISTINCT": 4 }, "rolled_up": ["status"] },
{ "dim_values": { "status": "완료" }, "values": { "customer_id@@COUNT_DISTINCT": 5 }, "rolled_up": ["channel"] },
{ "dim_values": {}, "values": { "customer_id@@COUNT_DISTINCT": 7 }, "rolled_up": ["channel", "status"] }
```

`rolled_up`에는 합치느라 구분하지 않은 기준을 적습니다. 첫 줄은 상태를 구분하지 않은 온라인 전체 고객 4명입니다. 마지막 줄은 모두 합친 전체 고객 7명입니다. 행이나 열이 여러 단계면 마지막 단계부터 하나씩 합친 모든 조합을 보냅니다. koko 백엔드는 이 조합을 35개까지 받습니다. 넘으면 400이므로 행이나 열의 단계를 줄이세요.

<a id="응답을-직접-변환하기"></a>

## `usePivot` 없이 요청하기

요청과 응답을 직접 다룰 때는 `kokotable/engine`의 두 함수로 형식을 바꿉니다.

```ts no-check
import { toServerSpec, serverPivotResultFromLong } from "kokotable/engine";

const response = await getPivot({ request, spec: toServerSpec(spec) }, { signal });  // 보낼 형식으로
const result = serverPivotResultFromLong(response, spec, { columns });               // 피벗 표로
```

두 번째 함수에는 `toServerSpec`으로 바꾸기 **전의** 설정을 넘기세요. 결과는 `<PivotTable result={result} />`로 그립니다.

그룹이 많아 서버에서 페이지로 나눠야 하면 [피벗 페이지 나누기](pivot-pages.md)를 보세요.
