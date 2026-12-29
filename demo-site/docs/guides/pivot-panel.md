# 피벗 설정 패널

사용자가 행, 열, 값을 직접 골라 피벗을 만들게 하는 화면입니다. 왼쪽에는 설정 패널(`PivotConfigPanel`), 오른쪽에는 표와 차트를 오가는 결과 화면(`PivotView`)을 놓습니다.

<!-- example: pivot/config-panel -->

**해 볼 것**

1. **값** 옆의 + 버튼을 눌러 주문번호를 더하세요. 결과 위의 **금액 합계**를 눌러 볼 값을 고를 수 있습니다. **값 나란히**를 고르면 함께 보입니다.
2. **데이터 필터**에서 고객 등급을 **VIP**로 고르세요. VIP 주문만 다시 계산합니다.
3. 결과 오른쪽 위의 **차트**를 누르세요. 같은 결과가 차트로 바뀝니다.

## 집계 기준을 바꾸지 않고 이름과 단위 바꾸기

**채널 → 표시 형식**에서 코드와 채널명을 함께 표시하거나 **주문일 → 표시 형식**에서 `2026-03`을 고르세요. **금액 → 숫자 서식 → 만원**은 원래 금액을 10,000으로 나눠서 보여 줍니다. 정렬과 조건은 원래 금액으로 계산합니다. 추가 계산의 **전체 대비 %**는 비중 자체를 구하므로 단위만 바꾸는 것과 다릅니다.

`PivotField[]` 하나를 `usePivot(table, spec, { fields, onSpecChange: setSpec })`, `PivotConfigPanel`, `PivotView`에 함께 줍니다. `usePagedPivot`에도 같은 `fields`를 줄 수 있습니다. 축의 `display`는 선택한 형식의 `id`만 저장합니다. `customizable: true`인 필드는 직접 입력한 `{ id: "custom", template: "{name} / {code}" }`도 저장합니다. 등록되지 않은 속성이 있으면 원래 이름으로 돌아갑니다.

```tsx
const fields: PivotField[] = [
  { id: "item", label: "품목", type: "text", value: false,
    display: { default: "full", customizable: true, options: [
      { id: "full", label: "코드와 이름", template: "[{code}] {name}" },
      { id: "code", label: "코드만", template: "{code}" },
    ], attributes: id => catalog.get(String(id)) } },
  { id: "category", label: "품목 분류", type: "text",
    display: { options: [{ id: "path", label: "전체 경로", template: "{path}" }] } },
  { id: "date", label: "매출일", type: "date", display: { options: [
    { id: "ym", label: "연월", template: "{YYYY}-{MM}", transforms: ["year_month"] },
  ] } },
  { id: "amount", label: "매출액", type: "number", axis: false,
    numberFormats: [{ label: "만원", format: { unit: "만원", scale: 10000, decimals: 1 } }] },
];
```

`catalog`는 품목 ID로 `{ code, name }`을 찾는 앱의 맵입니다. 서버 모드에서는 `dimensions[].values[]`의 `raw`와 `label` 옆에 허용된 `attributes`를 보낼 수 있습니다. 예를 들어 분류에 `{ "path": "생활 > 필터" }`를 줍니다. **식별자가 같을 때만** 같은 항목으로 묶이므로 이름이 같은 두 품목도 따로 남습니다. `{value}`는 원본 키, `{label}`은 원래 이름입니다. 이름 조건도 표시 서식이 아닌 원래 이름을 봅니다.

**데이터 필터**는 집계에 넣을 원본을 고릅니다. **조건 추가**는 집계한 뒤 이름, 순위, 금액으로 보이는 항목을 좁힙니다. 예제에서 채널별 금액 상위 2개를 남겨도 전체 합계에는 나머지 채널이 포함됩니다. 자동 모드는 패널의 `conditions="result"`와 결과 화면의 `resultConditions`를 함께 씁니다. 수동 모드는 `conditions="panel"`로 조건도 실행할 때 한 번에 반영합니다. 둘 다 생략하면 기존 위치를 유지합니다.

## 패널과 결과 연결하기

피벗 설정을 React 상태 하나로 두고 패널과 결과에 함께 넘깁니다. 패널에서 설정을 바꾸면 `onSpecChange`가 상태를 갱신하고, 바뀐 설정으로 결과를 다시 계산합니다.

```tsx check
// src/OrdersAnalysis.tsx
import { useState } from "react";
import type { PivotSpec } from "kokotable";
import { PivotConfigPanel, PivotView, useKokoTable, usePivot } from "kokotable/table";
import { columns, type Order } from "./OrdersPage";

const first: PivotSpec = {
  axes: [[{ source: "status" }], [{ source: "ordered_at", transform: "year_month" }]],
  values: [{ source: "amount", agg: "sum" }],
};

export function OrdersAnalysis({ rows }: { rows: Order[] }) {
  const [spec, setSpec] = useState(first);
  const table = useKokoTable({ rows, columns });   // 고를 수 있는 열과 필터를 제공합니다
  const pivot = usePivot(table, spec, { onSpecChange: setSpec });
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 16 }}>
      <PivotConfigPanel table={table} spec={spec} onSpecChange={setSpec} pivot={pivot} />
      <PivotView pivot={pivot} spec={spec} table={table} showAsPicker layoutPicker exportable />
    </div>
  );
}
```

서버 모드에서는 `usePivot`에 `getPivot`만 더하면 됩니다([서버 피벗](pivot-server.md)).

## 설정 패널 — `PivotConfigPanel`

필드마다 한 줄입니다. 줄에는 이름과 지금 설정이 보입니다.

| 하려는 일 | 방법 |
|---|---|
| 더하기 | **행**, **열**, **값** 옆의 + 버튼에서 필드를 고릅니다. 값의 **계산 값**은 두 값을 나눈 [비율](pivot-analysis.md#두-값을-나누기--ratio)입니다. |
| 묶는 단위, 집계, 이름 조건, 서식 바꾸기 | 줄을 누르면 그 자리에서 펼쳐집니다. |
| 순서 바꾸기, 다른 구역으로 옮기기 | 줄을 끕니다. 키보드로는 Alt+↑↓를 누릅니다. 펼친 줄의 **순서** 버튼도 같습니다. |
| 행과 열 맞바꾸기 | **열** 옆의 ⇅를 누릅니다. |
| 정렬, 집계 조건 | 옆의 + 버튼을 누릅니다. 결과의 헤더에서 바꾼 정렬과 조건도 여기에 나옵니다. |
| 처음으로 되돌리기 | 제목 옆의 ↺를 누릅니다. |

<a id="선택할-열-지정하기"></a>

### 고를 수 있는 열

패널은 표의 열 정의에서 고를 수 있는 열을 읽습니다. 목록을 줄이거나 이름을 바꾸려면 `fields`를 넘기세요.

```tsx no-check
<PivotConfigPanel fields={[
  { id: "channel", label: "채널", type: "text" },
  { id: "amount", label: "금액", type: "number", transforms: ["none", "range_100k", "range_1m"] },
]} />
```

숫자는 적은 단위로만 묶을 수 있습니다. `fields`를 쓰지 않는다면 열 정의에 `group: { transforms: ["range_100k", "range_1m"] }`를 적으세요. 적지 않은 숫자 열은 원래 값으로만 놓입니다.

열 정의에서 만든 기본 목록이 필요하면 `kokotable/renderers/core`의 `pivotFieldsFromColumns`를 쓰세요.

<a id="실행-시점-정하기"></a>

### 언제 다시 계산할까

기본은 자동입니다. 마지막으로 바꾼 뒤 0.35초가 지나면 다시 계산합니다. 계산이 오래 걸리는 서버라면 `mode="manual"`로 **실행** 버튼을 누를 때만 계산하게 하세요.

### 속성

| 속성 | 뜻 | 기본값 |
|---|---|---|
| `mode` | `"auto"`는 자동, `"manual"`은 **실행** 버튼 | `"auto"` |
| `delay` | 자동일 때 기다리는 시간(밀리초) | `350` |
| `filters` | **데이터 필터**를 표시할지 정합니다. | `true` |
| `defaultFiltersOpen` | 데이터 필터를 펼친 채 시작합니다. | 접힘 |
| `having` | **집계 조건**을 표시할지 정합니다. | `true` |
| `criteria` | 특정 열의 조건, 여러 정렬 기준, 전월·전년 비교까지 편집합니다([피벗 분석](pivot-analysis.md)). | 꺼짐 |
| `initialSpec` | **초기화**를 눌렀을 때 돌아갈 설정 | 처음 받은 `spec` |
| `title` | 패널 제목 | “피벗 설정” |
| `collapsible` | 접기 버튼을 표시할지 정합니다. | `true` |
| `defaultCollapsed` | 접은 채 시작합니다. 앱에서 직접 관리하려면 `collapsed`와 `onCollapsedChange`를 씁니다. | 펼침 |
| `collapsedDirection` | 접었을 때의 방향. `"vertical"` · `"horizontal"` | 화면 너비에 맞춤 |

<a id="축과-값의-제한"></a>

### 패널이 막는 설정

잘못된 결과가 나오는 설정은 고를 수 없게 되어 있습니다.

- 값은 하나 이상 남아야 합니다. 행이나 열은 비울 수 있고, 비우면 **전체로 셉니다**라고 표시됩니다.
- 같은 열을 같은 단위로 두 번 놓을 수 없습니다. 주문일(연도)과 주문일(연-월)처럼 단위가 다르면 됩니다.
- 같은 열의 같은 집계를 값에 두 번 넣을 수 없습니다.
- 행이나 열의 기준을 바꾸면 펼쳐 둔 단계와 현재 위치는 처음으로 돌아갑니다.

값을 지우면 그 값에 걸린 집계 조건도 함께 사라집니다.

## 결과 화면 — `PivotView`

`PivotView`는 [`PivotTable`](pivot.md#피벗-표-꾸미기--pivottable)과 [`PivotChart`](pivot-visuals.md)를 한 화면에서 바꿔 보여 줍니다.

| 속성 | 뜻 |
|---|---|
| `pivot` | `usePivot`이 돌려준 값 |
| `spec` · `table` | “금액 합계”처럼 읽기 쉬운 이름을 만드는 데 씁니다. `pivot`을 넘기면 거기서 읽으므로 빼도 됩니다. |
| `showAsPicker` | 비율이나 순위로 바꿔 보는 메뉴를 표시합니다. |
| `layoutPicker` | 합계, 소계 위치, 행을 놓는 방법을 바꾸는 **표 모양** 버튼을 표시합니다. |
| `exportable` | **CSV 내보내기**와 셀을 골라 복사하는 버튼을 표시합니다. |
| `output` | 전체 결과를 CSV, 엑셀, 인쇄로 내보내는 메뉴를 표시합니다([전체 결과를 파일로 저장하기](pivot-pages.md#전체-결과를-파일로-저장하기)). |
| `fullscreen` | 전체 화면 버튼을 표시합니다. |
| `detailTable` | 셀을 누르면 그 셀의 주문을 보여 줍니다([원본 주문 보기](pivot-visuals.md#원본-주문-보기)). |
| `title` · `actions` | 제목과, 표/차트 버튼 앞에 놓을 앱의 버튼 |
| `renderLabel` · `formatValue` | 이름과 값을 직접 그리는 함수 |
| `tableProps` · `chartProps` · `paginationProps` | 안쪽 `PivotTable`, `PivotChart`, 페이지 막대에 넘길 속성 |

<a id="차트-종류와-축-바꾸기"></a>
<a id="표와-차트-사이-전환하기"></a>

### 차트로 시작하기

사용자는 결과 위에서 차트 종류와 가로축을 바꿀 수 있습니다. ⇄를 누르면 가로축과 색의 기준이 서로 바뀝니다. 차트 종류를 **자동**으로 두면 데이터에 맞는 모양을 고릅니다([추천 기준](pivot-visuals.md#차트-모양-추천-기준)).

처음부터 월별 선 차트를 보여 주려면 이렇게 적습니다.

```tsx no-check
<PivotView pivot={pivot} spec={spec} defaultView="chart" defaultChartX="columns" defaultChartMark="line" />
```

| 처음 값만 정할 때 | 앱에서 직접 관리할 때 | 고를 수 있는 값 |
|---|---|---|
| `defaultView` | `view` · `onViewChange` | `"table"` · `"chart"` |
| `defaultChartMark` | `chartMark` · `onChartMarkChange` | `"auto"`와 [차트 종류](pivot-visuals.md#차트-결과-읽기) |
| `defaultChartX` | `chartX` · `onChartXChange` | `"rows"` · `"columns"` |

### CSV와 복사

`exportable`을 켜면 두 버튼이 나타납니다.

- **CSV 내보내기**는 화면의 표를 소계, 합계와 함께 저장합니다. 숫자는 단위와 반올림을 적용하기 전 값입니다.
- **셀 선택**을 누르고 셀을 고른 뒤 **선택 복사**를 누르면 고른 셀만 복사합니다.

코드에서 CSV 문자열이 필요하면 `kokotable/engine`의 `pivotToCsv(result, options)`를 호출하세요.

<a id="보기를-프리셋으로--pivot--setpivot"></a>

## 자주 쓰는 피벗 저장하기

만든 피벗을 [프리셋](presets-url.md)으로 저장하고 한 번에 다시 불러올 수 있습니다. `usePresets`에 피벗 설정과 갱신 함수를 넘기세요.

```tsx no-check
const presets = usePresets({ table, store, pivot: spec, setPivot: setSpec });
return <PresetBar presets={presets} />;
```

프리셋에는 표의 검색 조건도 함께 저장됩니다. 검색 조건은 그대로 두고 피벗만 바꾸려면 `pivotOnly: true`를 더하세요. 돋보기로 자세히 보던 그룹은 저장하지 않습니다.

## 패널을 직접 만들기

디자인이 다른 패널이 필요하면 `kokotable/renderers/core`의 `usePivotConfig`를 쓰세요. 고를 수 있는 열과 집계, 그리고 항목을 바꾸는 함수(`add`, `remove`, `swap` 등)를 돌려줍니다. 위의 [제한](#축과-값의-제한)도 똑같이 적용됩니다.
