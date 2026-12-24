<a id="색칠--칸-누르기--차트"></a>

# 피벗 색칠 · 차트

[피벗](pivot.md)의 숫자를 색, 막대, 차트로 보여 주는 방법입니다. 셀을 누르면 그 숫자를 만든 주문도 볼 수 있습니다.

<a id="칸-색칠--합계-막대--칸-눌러-그-주문-보기"></a>
<a id="칸-색과-합계-막대-설정하기"></a>

## 큰 값을 색으로 표시하기

`PivotTable`에 `heatmap`을 켜면 값이 큰 셀일수록 색이 진해집니다. `totalBars`는 합계 열에 막대를 그립니다.

```tsx no-check
<PivotTable pivot={pivot} heatmap totalBars />
```

<!-- example: pivot/heat-cell -->

**해 볼 것**: 색이 진한 셀의 숫자를 누르세요. 아래에 그 셀에 들어간 주문만 나옵니다.

색과 막대는 같은 단계의 행끼리만 비교합니다. 연도 합계와 하루 합계를 같은 기준으로 칠하지 않습니다. 색은 CSS 변수 `--koko-pivot-heat`로 바꿉니다. 정하지 않으면 테마의 주요 색을 씁니다.

<a id="원본-주문-보기"></a>

## 셀을 눌러 주문 보기

`PivotView`에 원본 표(`table`)와 주문 목록에 쓸 표 옵션(`detailTable`)을 넘깁니다. 셀을 누르면 결과 아래에 주문 목록이 열립니다. 표에 적용한 필터도 그대로 이어집니다.

```tsx no-check
<PivotView
  pivot={pivot} spec={spec} table={table}
  detailTable={{ rows: orders, columns, initial: { pageSize: 5 } }}
/>
```

`detailTable`의 데이터는 원본 표와 같아야 합니다. 서버 모드라면 `rows` 대신 같은 `getRows`를 넘기세요.

<a id="칸-클릭-연결하기"></a>

### 셀을 눌렀을 때 할 일을 직접 정하기

`onCellClick`에 함수를 넘깁니다. 상세 화면을 열거나 다른 표에 조건을 넘길 때 씁니다.

```tsx no-check
<PivotTable pivot={pivot} onCellClick={(cell) => openOrders(cell.filter)} />
```

| 값 | 뜻 |
|---|---|
| `cell.value` | 누른 셀의 값 |
| `cell.row` · `cell.leafKey` | 누른 행과, 그 셀의 열 이름. 열이 한 단계면 `"완료"`, 여러 단계면 `"2026|202611"`처럼 위 단계부터 `|`로 잇습니다. 합계를 누르면 `null`입니다. |
| `cell.filter` | 그 셀의 주문만 고르는 조건([단계별 필터](filters.md#단계별-필터)) |

<a id="조건을-만들-수-없는-축-확인하기"></a>

`month`, `quarter`, `week`, `day_of_week`처럼 연도가 없는 단위나 빈 값이 있는 셀은 조건을 만들 수 없습니다. `pivot`을 넘긴 표에서는 이런 셀이 눌리지 않습니다. 표의 조건이 바뀌었는데 새 결과를 아직 받지 못했을 때도 눌리지 않습니다. 셀을 눌러 주문을 보려면 `year_month`처럼 연도가 있는 단위를 쓰세요.

<a id="조건-직접-만들기"></a>

누르지 않고 조건만 필요하면 `pivot.cellFilter(rowKey, leafKey)`를 호출합니다. `rowKey`는 결과 행의 `key`, `leafKey`는 결과의 `leafKeys` 중 하나입니다. 피벗 결과 없이 만들 때는 `kokotable/engine`의 [`pivotCellStages`](../api-engine.md#pivotcellstages)를 씁니다.

<a id="차트로--모양-추천과-긴-꼴-자료"></a>

## 차트로 보기

방법은 세 가지입니다.

| 필요한 것 | 쓰는 것 |
|---|---|
| 표와 차트를 버튼으로 오가기 | [`PivotView`](pivot-panel.md#결과-화면--pivotview) |
| 차트만 보여 주기 | `<PivotChart pivot={pivot} />` |
| 앱에서 쓰는 차트 라이브러리로 그리기 | `pivot.chart()`가 돌려주는 데이터 |

아래는 마지막 방법으로, Recharts를 써서 그린 예입니다.

<!-- example: pivot/chart -->

**해 볼 것**: **값**을 **금액 평균**으로 바꾸세요. 쌓은 막대가 선으로 바뀌고 이유가 나옵니다. 평균은 쌓아도 합계가 되지 않기 때문입니다.

<a id="pivotchart-옵션-고르기"></a>

### `PivotChart` 속성

| 속성 | 뜻 | 기본값 |
|---|---|---|
| `mark` | 차트 종류([목록](#차트-결과-읽기)) | 자동 추천 |
| `x` | 가로축에 놓을 기준. `"rows"` · `"columns"` | `"rows"` |
| `orientation` | 막대의 방향. `"vertical"` · `"horizontal"` | `"vertical"` |
| `valueKey` | 값이 여러 개일 때 그릴 값 | 첫 번째 값 |
| `height` | 세로 막대, 선, 면적 차트의 높이 | `280` |
| `maxHeight` | 가로 막대가 많을 때 스크롤을 시작할 높이 | 없음 |
| `formatValue` | 값을 글자로 바꾸는 함수 | 천 단위 구분 |
| `seriesColor(series, index)` | 항목의 색을 정하는 함수 | 아래 CSS 변수 |
| `onSwap` | 가로축과 색을 바꾸는 **⇄** 버튼을 눌렀을 때 호출할 함수. 생략하면 버튼이 없습니다. | 없음 |
| `onResolvedMark` | 실제로 그린 차트 종류를 받는 함수 | 없음 |
| `heatmapProps` | 히트맵으로 그릴 때 `PivotTable`에 넘길 속성 | 없음 |

<a id="계열-색과-눈금-바꾸기"></a>

색은 CSS 변수 `--koko-chart-1`부터 `--koko-chart-8`까지로 바꿉니다. ‘기타’의 색은 `--koko-chart-other`입니다.

<a id="차트-모양-추천-기준"></a>

### 차트 종류를 자동으로 고르는 기준

- **합계나 개수를 채널처럼 순서 없는 기준으로 나누면** 쌓은 막대를 그립니다.
- **평균, 최솟값, 최댓값, 중복을 뺀 개수는** 쌓지 않습니다. 더해도 의미가 없기 때문입니다.
- **가로축이 기간이고 눈금이 30개를 넘으면** 선이나 면적으로 그립니다.
- **색으로 나눈 항목이 10개를 넘으면** 상위 9개만 그립니다. 나머지는 더할 수 있는 값이면 ‘기타’로 묶고, 아니면 뺍니다.
- **기간이나 금액 구간이 아닌 가로축의 눈금이 50개를 넘으면** 상위 30개만 같은 방식으로 그립니다.
- 두 제한을 모두 넘으면 차트 대신 색칠한 표(히트맵)를 보여 줍니다.

`mark`로 종류를 직접 고르면 추천 대신 그 모양으로 그립니다. 다만 비율이나 순위로 바꾼 값(`showAs`, `ratio`)은 쌓을 수 없어 누적 막대는 묶은 막대로, 누적 면적은 선으로 그립니다.

<a id="기간-눈금-읽기"></a>

연도, 연-월, 연-분기 축에서는 주문이 없는 기간도 눈금에 나옵니다. 합계와 개수는 0으로 표시합니다.

<a id="차트-결과-읽기"></a>
<a id="차트-가로축-지정하기"></a>

### 차트 라이브러리로 직접 그리기 — `pivot.chart()`

```tsx no-check
const plan = pivot.chart();                                          // 자동 추천
const byMonth = pivot.chart("amount_SUM", { x: "columns", mark: "line" }); // 직접 지정
```

| 결과 | 뜻 |
|---|---|
| `mark` | 그릴 모양. `bar` · `stackedBar` · `groupedBar` · `line` · `area` · `stackedArea` · `heatmap` |
| `rows` | 그릴 데이터. 점 하나가 `{ x, color?, value }` 한 줄입니다. |
| `ticks` · `series` | 가로축 눈금과 색으로 나눈 항목의 순서와 이름. `ticks`의 `band`는 “2026년” 같은 위 단계의 이름입니다. |
| `x` · `color` | 가로축과 색이 행과 열 중 어디서 왔는지 |
| `note` · `noteKind` | 쌓지 않은 이유. 화면에 안내로 보여 줄 수 있습니다. |
| `folded` | ‘기타’로 묶거나 뺀 눈금과 항목의 수 |
| `explicit` | 모양을 직접 골랐으면 `true` |

- <a id="추천-이유와-생략한-항목-확인하기"></a>`noteKind`는 더할 수 없는 값이면 `"notAdditive"`, 색이 기간이나 구간이면 `"ordered"`입니다. 그런데도 쌓은 차트를 직접 고르면 `"stackedNotAdditive"`, `"stackedOrdered"`가 됩니다. 비율이나 순위로 바꾼 값은 쌓지 않으므로 직접 골라도 `"notAdditive"`입니다.
- <a id="갱신-중인-차트에서-주문-확인하기"></a>다시 계산하는 동안에는 화면에 보이는 이전 결과로 차트를 만듭니다.
- 피벗 결과를 따로 가지고 있다면 `planChart(result, spec)`을 호출하세요.
- 눈금 높이와 색까지 계산된 값이 필요하면 `kokotable/renderers/core`의 `usePivotChartModel({ plan })`을, 색만 필요하면 `pivotChartColor(index)`를 씁니다.

<a id="값-서식과-라벨-그리기"></a>

## 이름을 직접 그리기 — `renderLabel`

표와 차트에 나오는 이름에 아이콘을 붙이거나 모양을 바꿀 때 씁니다.

```tsx no-check
<PivotView
  pivot={pivot} spec={spec} table={table}
  renderLabel={({ kind, label }) => label === "온라인" ? <span>🌐 {label}</span> : label}
/>
```

`kind`는 이름이 놓이는 곳입니다. 표의 `row`와 `column`, 차트의 `tick`(눈금), `legend`(범례), `tooltip`(말풍선)이 있습니다. 같은 이름이 여럿이면 `key`로 구별하세요.

숫자의 단위와 소수 자릿수는 피벗 설정의 [`format`](pivot-analysis.md#값의-서식)에서 정합니다. 표와 차트에 함께 적용됩니다.

다음: [서버 피벗](pivot-server.md)
