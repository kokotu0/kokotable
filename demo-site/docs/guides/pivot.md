# 피벗

피벗은 행과 열에 놓을 기준을 골라 합계를 비교하는 표입니다. 채널별 매출을 분기마다 나란히 보는 것처럼 두 기준을 한 번에 비교할 때 씁니다.

<!-- example: pivot/channel-quarter -->

**해 볼 것**

1. 위 표에서 고객 등급을 **VIP**로 고르세요. 아래 피벗도 VIP 주문만 다시 계산합니다.
2. **열 단위**를 **월**로 바꾸세요. 열은 월별로 나뉘지만 채널별 합계는 그대로입니다.

<a id="최소-예--usepivot"></a>

## 첫 피벗 만들기

행, 열, 셀에 무엇을 놓을지 정하고 `usePivot`에 넘깁니다. 아래 코드는 [시작하기](../getting-started.md)에서 만든 열을 그대로 씁니다.

```tsx check
// src/OrdersPivot.tsx
import type { PivotSpec } from "kokotable";
import { PivotTable, useKokoTable, usePivot } from "kokotable/table";
import { columns, type Order } from "./OrdersPage";

const spec: PivotSpec = {
  axes: [
    [{ source: "status" }],                              // 행: 주문 상태
    [{ source: "ordered_at", transform: "year_month" }], // 열: 주문한 달
  ],
  values: [{ source: "amount", agg: "sum" }],            // 셀: 금액 합계
};

export function OrdersPivot({ rows }: { rows: Order[] }) {
  const table = useKokoTable({ rows, columns });
  const pivot = usePivot(table, spec);
  return <PivotTable pivot={pivot} />;
}
```

- 피벗은 표에 적용한 필터와 검색어를 함께 따릅니다. 페이지와 정렬은 영향을 주지 않습니다. 목록이 2페이지에 있어도 피벗은 조건에 맞는 주문 전체를 계산합니다.
- 데이터가 바뀌면 피벗도 다시 계산합니다. `rows`에 새 배열을 넘기거나, 서버 모드에서 [`table.refetch()`나 `invalidateTables`](server-mode.md#저장-뒤-다시-받기)를 호출하면 됩니다.
- `rows`나 열을 렌더링할 때마다 새로 만들면 그때마다 다시 계산합니다. 행이 많으면 `useMemo`로 감싸세요.
- 표를 화면에 그리지 않아도 됩니다. 위 코드처럼 피벗만 보여 줄 수 있습니다.
- 계산 중 표시와 오류 화면, **다시 시도** 버튼은 `PivotTable`이 보여 줍니다.
- 서버 모드 표(`getRows`)에서는 서버가 계산합니다. 이때는 `getPivot` 함수가 필요합니다([서버 피벗](pivot-server.md)).

<a id="명세--pivotspec"></a>

## 행 · 열 · 값 정하기 — `PivotSpec`

| 이름 | 뜻 |
|---|---|
| `axes` | 배열 두 개입니다. 첫 번째가 행, 두 번째가 열입니다. 기준을 여러 개 적으면 위에서 아래로 단계가 생깁니다. |
| `values` | 셀에 넣을 값입니다. 어떤 필드(`source`)를 어떻게 집계할지(`agg`) 적습니다. |
| `maxPivotValues` | 표시할 열 수의 상한입니다. 기본값은 50입니다. 넘친 열은 빠지고 표에 안내가 나옵니다. |
| `depth` | 처음에 몇 단계까지 보여 줄지 정합니다. 예: `{ rows: 1 }` |
| `path` | 처음에 어느 그룹 안을 보여 줄지 정합니다. 예: `{ rows: ["온라인"] }` |

`agg`에는 여섯 가지를 쓸 수 있습니다. 열의 종류에 따라 고를 수 있는 것이 다릅니다. [직접 만든 집계 함수](aggregation.md#직접-만든-함수로-집계하기--defineaggregation)는 피벗에 쓸 수 없습니다.

| 열 | `agg`에 쓸 수 있는 것 |
|---|---|
| 숫자 | `sum`(합계) · `avg`(평균) · `min`(최솟값) · `max`(최댓값) · `count`(개수) · `count_distinct`(중복을 뺀 개수) |
| 날짜 | `min` · `max` · `count` · `count_distinct` |
| 그 밖의 열 | `count` · `count_distinct` |

값마다 이름이 하나씩 붙습니다. 정렬이나 조건에서 값을 가리킬 때 이 이름을 씁니다. 기본 이름은 `amount_SUM`처럼 필드와 집계를 이은 것이고, `alias`로 바꿀 수 있습니다.

행과 열을 맞바꾼 설정은 `kokotable/table`의 `transposePivot(spec)`으로 만듭니다. 비율, 정렬, 상위 몇 개만 보기 같은 설정은 [피벗 분석](pivot-analysis.md)에 있습니다.

<a id="날짜나-숫자를-구간으로-묶기"></a>

### 날짜와 금액을 구간으로 묶기

주문일처럼 값이 제각각인 필드는 `transform`으로 단위를 정해 묶습니다.

| `transform` | 결과 예 | 대상 |
|---|---|---|
| `year_month` · `year_quarter` | 2026년 11월 · 2026년 4분기 | 날짜 |
| `year` · `date` | 2026년 · 2026-03-14 | 날짜 |
| `month` · `quarter` · `week` · `day_of_week` | 1월 · Q1 · 12주차 · 월 | 날짜 |
| `range_10k` ~ `range_100m` | 10만~20만 | 숫자 |
| `none`(기본값) | 원래 값 | 모든 열 |

**월별로 볼 때는 `month`가 아니라 `year_month`를 쓰세요.** `month`에는 연도가 없어서 2025년 1월과 2026년 1월이 한 열로 합쳐집니다. `quarter`, `week`, `day_of_week`도 마찬가지입니다.

`year_month`, `year_quarter`, `date`는 위 단계를 자동으로 붙입니다. `year_month`를 적으면 **2026년** 아래에 **11월**, **12월**이 놓입니다. **2026년 11월**처럼 한 단계로 보려면 그 항목에 `hierarchy: false`를 더하세요.

### 행이나 열 비우기

한쪽 배열을 비우면 그 방향은 **전체** 하나로 묶입니다. `axes: [[{ source: "channel" }], []]`는 채널마다 합계 하나만 보여 줍니다. 값은 하나 이상 있어야 합니다.

## 합계를 세는 법

합계는 화면의 셀을 더한 값이 아니라 **원본 주문에서 다시 계산한 값**입니다. 그래서 평균과 중복을 뺀 개수는 셀을 더한 값과 다를 수 있습니다. 한 고객이 온라인과 매장에서 모두 주문했다면 채널마다 1명이지만, 전체는 2명이 아니라 1명입니다.

- 주문이 없는 셀은 0이 아니라 빈칸입니다.
- [조건에 맞지 않아 가린 행](pivot-analysis.md#필요한-그룹만-남기기)이나 상한을 넘어 빠진 열도 합계에는 들어갑니다.

<a id="그리기--pivottable"></a>

## 일반 표처럼 다루기

계산이 끝난 피벗은 일반 표와 같은 화면으로 그립니다. 그래서 조작하는 방법과 설정하는 곳이 [열 배치](column-layout.md)에서 본 것과 같습니다. 따로 켜지 않아도 됩니다.

| 하려는 일 | 표에서 하는 동작 | 끄는 속성 |
|---|---|---|
| 정렬 | 헤더 누르기. 헤더의 ⋯에서 **오름차순 정렬 추가**나 **내림차순 정렬 추가**를 고르거나 Shift를 누른 채 누르면 기준을 더합니다. | `sortable={false}` |
| 열 순서 | 헤더를 끌거나, 헤더의 ⋯에서 **왼쪽으로 이동**, **오른쪽으로 이동** | `columnDrag={false}`(끌기만 막습니다) |
| 열 너비 | 헤더 오른쪽 끝 끌기 | `resizable={false}` |
| 열 고정 | 헤더의 ⋯에서 **왼쪽 고정**, **오른쪽 고정** | `enableColumnMenu={false}`(메뉴를 없앱니다) |
| 집계 조건 | 헤더의 ⋯에서 **집계 조건** | `criteria={false}` |
| 페이지와 페이지 크기 | 표 아래의 페이지 막대([피벗 페이지 나누기](pivot-pages.md)) | |

정렬, 열 순서, 집계 조건은 [피벗 설정](#행--열--값-정하기--pivotspec)에 기록됩니다. 설정을 저장하거나 링크로 공유하면 함께 남습니다.

일반 표와 다른 점은 세 가지입니다.

- 합계 열은 맨 끝에 있고 끌어서 옮길 수 없습니다. **왼쪽 고정**을 고르면 왼쪽으로 갑니다.
- 열은 같은 상위 열 안에서만 옮깁니다. 2025년의 11월을 2026년 아래로 옮길 수 없습니다.
- 열을 숨기는 메뉴는 없습니다. 필요한 열만 보려면 [열 이름으로 거르거나](pivot-analysis.md#필요한-그룹만-남기기) 상위 열 이름을 눌러 안으로 들어가세요.

<a id="피벗-기본값"></a>

### 모든 피벗의 기본값 정하기

`KokoProvider`의 `defaults`를 일반 표와 함께 씁니다. 밀도, 최대 높이, 켜고 끌 기능(`features`)은 두 표에 똑같이 적용됩니다. 피벗에만 있는 설정은 `pivot` 안에 적습니다.

```tsx no-check
<KokoProvider defaults={{
  density: "compact",                         // 일반 표와 피벗 모두
  features: { columnDrag: false },            // 일반 표와 피벗 모두
  pivot: { stickyTotals: true, subtotalPosition: "bottom" }, // 피벗만
}}>
```

| `defaults.pivot`의 이름 | 뜻 | 기본값 |
|---|---|---|
| `layout` | 행의 단계를 한 열에 모을지(`"compact"`), 단계마다 열을 나눌지(`"tabular"`) | `"compact"` |
| `subtotalPosition` | 소계의 위치. `"top"` · `"bottom"` · `"off"` | `"top"` |
| `showRowTotal` · `showColumnTotal` | 오른쪽 합계 열과 아래 합계 줄 | `true` |
| `stickyTotals` | 스크롤해도 합계가 보이게 고정할지. 화면이 좁으면 오른쪽 합계는 고정하지 않습니다. | `false` |
| `defaultCollapsed` | 접은 채 시작할 단계. `"all"` 또는 단계 수 | `"none"` |
| `cellAlign` | 값 셀의 맞춤 | `"right"` |
| `heatmap` · `totalBars` | [색칠과 합계 막대](pivot-visuals.md#큰-값을-색으로-표시하기) | `false` |
| `criteria` | 헤더 메뉴의 **집계 조건** | `true` |
| `rowBatchSize` | 처음 그릴 행 수. 더 있으면 표 아래에 **더 보기** 버튼이 나옵니다. 계산, 합계, 내보내기는 항상 전체 행을 씁니다. | `200` |

`PivotTable`에 같은 이름의 속성을 적으면 그 표에서만 기본값 대신 쓰입니다.

## 피벗 표 꾸미기 — `PivotTable`

<!-- example: pivot/axes-values -->

**해 볼 것**: **축 뒤집기**를 누르세요. 행과 열이 바뀝니다.

자주 쓰는 속성입니다. 전체 목록은 [`PivotTable`](../api-table-components.md#pivottable)에 있습니다.

| 속성 | 뜻 |
|---|---|
| `pivot` | `usePivot`이 돌려준 값 |
| [기본값에 있는 이름](#피벗-기본값) | 이 표에서만 다르게 정합니다. 예: `layout="tabular"` |
| `showTotal` | 합계 열과 합계 줄을 함께 켜거나 끕니다. |
| `showAllValues` | 값이 여러 개일 때 나란히 보여 줍니다. |
| `valueKey` | 값이 여러 개일 때 하나만 골라 보여 줍니다. 기본은 첫 번째 값입니다. |
| `density` · `maxHeight` · `stickyHeader` · `cellOverflow` | 일반 표와 같은 [모양 설정](../customization.md#내장-기본값-확인하기). 첫 열은 스크롤해도 그대로 보입니다. |
| `formatValue` | 셀에 표시할 글자를 직접 만드는 함수 |
| `corner` · `totalLabel` | 왼쪽 위 셀의 내용 · 합계의 이름(기본값 “합계”) |
| `valueLabels` · `rowLabels` | 값과 행 기준의 이름을 바꿉니다. 예: `valueLabels={{ amount_SUM: "매출" }}`, `rowLabels={["상태"]}` |
| `renderHeader` · `renderHeaderActions` | 헤더를 직접 그리는 함수와, 헤더에 앱의 버튼을 더하는 함수. 뒤의 함수가 받는 값은 [`PivotHeaderContext`](../api-table-props.md#pivotheadercontext)에 있습니다. |
| `columnMenuItems` · `rowMenuItems` | 헤더 메뉴와 행 우클릭 메뉴의 항목. [일반 표와 쓰는 법이 같습니다](menus.md). |
| `getRowProps` · `headerCellProps` | 행과 헤더 셀에 붙일 속성을 돌려주는 함수 |
| `components` | 행, 셀, 버튼 같은 [컴포넌트 바꾸기](../customization.md#컴포넌트-바꾸기--components) |
| `pivotStyles` | 피벗에만 적용할 영역별 스타일([테마](../theming.md#자리-이름)). 일반 표의 스타일 위에 더해집니다. |

앱의 버튼이나 셀 컴포넌트를 `KokoProvider`의 `components`로 바꿨다면 피벗에도 그대로 적용됩니다.

행이 수백 개를 넘으면 `kokotable/table/virtual`의 `VirtualPivotTable`을 쓰세요. **더 보기** 없이 모든 행을 스크롤할 수 있고, 화면에 보이는 행만 그려 빠릅니다. 속성은 같고 `maxHeight`를 꼭 지정해야 합니다. 서버의 응답 자체가 커서 느리다면 [피벗 페이지 나누기](pivot-pages.md)를 보세요.

`usePivot` 없이 배열을 바로 집계하려면 `kokotable/engine`의 `runClientPivot(rows, spec)`을 호출하고 결과를 `<PivotTable result={…} />`에 넘깁니다.

<a id="깊이--들어가기--링크"></a>
<a id="표시할-깊이-조절하기"></a>

## 단계 펼치기와 좁혀 보기

행이나 열에 기준이 둘 이상이면 사용자가 표시할 단계를 고를 수 있습니다. 행의 단계는 표 왼쪽 위에서, 열의 단계는 표 위에서 고릅니다.

<a id="그룹-안으로-이동하기"></a>

점선 밑줄이 있는 이름을 누르면 그 그룹만 남고 다음 단계가 펼쳐집니다. 행의 현재 위치는 표 왼쪽 위에 **전체 › 온라인 › 고객 등급**처럼, 열의 현재 위치는 표 위에 나옵니다. 지금 보고 있는 이름(**온라인**)을 누르면 한 단계 위로, **전체**를 누르면 처음으로 돌아갑니다. [위 예제](#example-pivot-axes-values)에서 채널 이름을 눌러 보세요.

열이 여러 단계이면 헤더의 ⋯에서 **눌러서 안으로**를 골라도 됩니다. 코드에서 바꿀 때는 `pivot.setDepth({ rows: 1 })`과 `pivot.setPath("rows", [{ value: "온라인", label: "온라인" }])`을 호출합니다.

<a id="현재-보기의-링크-공유하기"></a>

## 보고 있는 피벗을 링크로 공유하기

표 옵션에서 `urlSync`를 켜면 펼친 단계와 현재 위치가 주소에 담깁니다. 사용자가 바꾼 행, 열, 값까지 담으려면 설정을 React 상태로 두고 갱신 함수를 넘기세요.

```tsx no-check
const [spec, setSpec] = useState<PivotSpec>(initialSpec);
const pivot = usePivot(table, spec, { onSpecChange: setSpec });
```

링크를 노션이나 슬랙에 넣는 방법은 [프리셋 · URL · 기억](presets-url.md#링크-공유와-임베드--노션--슬랙)에 있습니다.

## `usePivot`이 돌려주는 값

직접 만든 화면에서 피벗 결과를 쓸 때 참고하세요.

| 이름 | 뜻 |
|---|---|
| `result` | 계산한 피벗 표. 다시 계산하는 동안에는 이전 결과를 유지합니다. |
| `status` · `error` | `"loading"` · `"refreshing"` · `"ready"` · `"error"`와 오류 내용 |
| `refetch()` | 다시 계산합니다. |
| `depth` · `levels` · `setDepth` | 축마다 표시 중인 단계 수, 단계 이름, 단계를 바꾸는 함수 |
| `path` · `setPath` | 축마다 현재 위치와 위치를 바꾸는 함수 |
| `spec` · `setSpec` | 헤더에서 바꾼 정렬, 열 순서, 조건까지 담긴 설정과 바꾸는 함수 |
| `chart()` · `cellFilter()` | 차트 데이터와 셀의 원본 주문 조건([색칠 · 차트](pivot-visuals.md)) |

행과 열의 이름을 바꿔 표시하려면 `usePivot`의 옵션에 `labelOf(source, value)` 함수를 넘기세요.

## 다음에 읽을 글

| 하려는 일 | 글 |
|---|---|
| 비율, 정렬, 상위 몇 개, 전월 비교 | [피벗 분석](pivot-analysis.md) |
| 사용자가 행과 열을 직접 고르게 하기 | [피벗 설정 패널](pivot-panel.md) |
| 색칠, 차트, 셀을 눌러 주문 보기 | [색칠 · 칸 누르기 · 차트](pivot-visuals.md) |
| 서버에서 계산하기 | [서버 피벗](pivot-server.md) |
| 그룹이 많아 페이지로 나누기 | [피벗 페이지 나누기](pivot-pages.md) |
