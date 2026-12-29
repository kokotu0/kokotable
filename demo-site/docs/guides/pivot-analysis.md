# 피벗 분석

피벗의 합계를 비율로 바꾸거나, 정렬하고, 조건에 맞는 그룹만 남기는 방법입니다. 모두 [피벗 설정](pivot.md#행--열--값-정하기--pivotspec)(`PivotSpec`)에 항목을 더해 만듭니다.

<!-- example: pivot/group-pages -->

**해 볼 것**

1. 완료 열 헤더의 ⋯에서 **집계 조건**을 누르고 기준값에 1000000을 적은 뒤 **적용**을 누르세요. 조건에 맞는 채널만 남습니다.
2. **전월 비교 예시**를 누르세요. 셀의 값이 지난달과의 차이로 바뀝니다.

## 비율과 순위로 보기 — `showAs`

값에 `showAs`를 더하면 같은 합계를 다른 방식으로 보여 줍니다. 예를 들어 `row`는 한 채널의 매출 중 각 분기가 차지하는 비율입니다.

```ts
values: [{ source: "amount", agg: "sum", showAs: "row" }]
```

| `showAs` | 화면에 보이는 이름 | 뜻 |
|---|---|---|
| `value` | 값 그대로 | 집계한 값(기본값) |
| `grand` | 전체 대비 % | 전체 합계에서 차지하는 비율 |
| `row` | 행 대비 % | 같은 행의 합계에서 차지하는 비율 |
| `column` | 열 대비 % | 같은 열의 합계에서 차지하는 비율 |
| `parent` | 상위 그룹 대비 % | 같은 열에서 바로 위 단계의 값에 대한 비율. 첫 단계에서는 열 합계를 씁니다. |
| `running` | 누계 | 위에서부터 더한 값 |
| `difference` | 이전 대비 차이 | 바로 윗행과의 차이 |
| `rank` | 순위 | 큰 값부터 매긴 순위. 값이 같으면 1, 1, 3이 됩니다. |

누계, 차이, 순위는 같은 상위 그룹 안에서 현재 행 순서대로 계산합니다.

## 두 값을 나누기 — `ratio`

주문 한 건당 매출처럼 값 하나를 다른 값으로 나눌 때 씁니다. 나눌 두 값을 먼저 적고, 그 이름을 `ratio`에서 가리킵니다.

```ts
values: [
  { source: "amount", agg: "sum", alias: "매출" },
  { source: "order_no", agg: "count", alias: "주문 수" },
  {
    source: "amount", agg: "sum", alias: "건당 매출",
    ratio: { numerator: "매출", denominator: "주문 수", scope: "cell" },
    format: { unit: "원", decimals: 0 },
  },
]
```

- `scope`는 분모를 어디서 가져올지 정합니다. `cell`은 같은 셀, `row`는 행 합계, `column`은 열 합계, `grand`는 총계입니다.
- `source`와 `agg`는 생략할 수 없으므로 분자와 같게 적습니다. 계산에는 `ratio`의 두 이름만 씁니다.
- `alias`는 다른 값과 겹치지 않게 정합니다.
- 분모가 없거나 0이면 빈칸입니다.
- 나눌 값에 `showAs`가 있어도 화면에 보이는 비율이 아니라 원래 값으로 나눕니다.

### 값의 서식

`format`으로 단위와 소수 자릿수를 정합니다. `{ unit: "원", decimals: 0 }`은 12,000원, `{ percent: true, decimals: 1 }`은 0.125를 12.5%로 보여 줍니다. 생략하면 열에 지정한 숫자 서식을 따릅니다. 비율, 건수, 순위는 열의 서식을 따르지 않습니다.

## 정렬 — `rowSort` · `prioritySort`

기준이 하나면 `rowSort`를 씁니다. `valueKey`에는 [값의 이름](pivot.md#행--열--값-정하기--pivotspec)을 적습니다. 생략하면 행 이름순입니다.

```ts
rowSort: { valueKey: "amount_SUM", direction: "desc" }   // 매출 합계가 큰 행부터
```

기준이 여럿이면 `prioritySort`에 순서대로 적습니다. 앞 기준에서 값이 같을 때 다음 기준을 봅니다. 두 옵션을 함께 적으면 `prioritySort`만 적용합니다.

```ts
prioritySort: [
  { valueKey: "amount_SUM", column: { status: "완료" }, direction: "desc" },  // 완료 열의 매출이 큰 순
  { axis: "channel", direction: "asc" },                                      // 같으면 채널 이름순
]
```

`column`은 어느 열을 비교할지 정합니다. 생략하면 행 합계를 비교합니다. 값이 없는 행은 정렬 방향과 관계없이 맨 뒤에 놓입니다.

<a id="결과-열-이동과-여러-집계-조건"></a>

## 필요한 그룹만 남기기

무엇을 기준으로 남길지에 따라 옵션이 다릅니다. 모두 `axes`, `values`와 나란히 적습니다.

```ts
const spec: PivotSpec = {
  axes: [[{ source: "channel" }], [{ source: "status" }]],
  values: [{ source: "amount", agg: "sum" }],
  topN: { valueKey: "amount_SUM", count: 5 },   // 매출 상위 5개 채널만
};
```

| 남길 그룹 | 옵션 | 예 |
|---|---|---|
| 매출 상위 5개 채널 | `topN` | `{ valueKey: "amount_SUM", count: 5 }` |
| 매출이 100만 원 이상인 채널 | `valueFilters` | `[{ valueKey: "amount_SUM", operator: "gte", value: 1000000 }]` |
| 매출 상위 25% 채널 | `valueFilters` | `[{ valueKey: "amount_SUM", operator: "top_pct", value: 25 }]` |
| 이름이 ‘온’으로 시작하는 채널 | 축의 `filter` | `{ source: "channel", filter: { operator: "startsWith", text: "온" } }` |
| 행의 마지막 단계에서 행 합계가 1만 원을 넘는 행 | `having` | `[{ source: "amount", agg: "sum", operator: "gt", value: 10000 }]` |

- 하위 5개를 남기려면 `topN`에 `bottom: true`를 더합니다. 단계마다 상위 몇 개를 남기려면 축의 `filter`에 `topN`을 적습니다.
- 특정 열로 `topN`이나 `rowSort`를 설정할 때는 `leafKey`와 함께 `column: pivotColumnRef(result, spec, leafKey)`를 저장하세요. `pivotColumnRef`는 `kokotable`에서 가져옵니다. 경로가 없으면 해당 열을 다시 선택하세요. `leafKey`만 있으면 이전 버전의 키로 해석하므로 빈 값과 글자 `"null"`이 섞인 표에서는 지금 보이는 키와 다를 수 있습니다. 예전에 나뉘어 있던 빈 열이 합쳐져 대상을 구별할 수 없으면 해당 기준을 적용하지 않습니다.
- 비교 연산자는 `eq`(같음), `ne`(다름), `gt`(초과), `gte`(이상), `lt`(미만), `lte`(이하)입니다. 비율 조건 `top_pct`와 `bottom_pct`는 `valueFilters`에서만 씁니다.
- `valueFilters`와 `having`은 둘 다 집계한 값으로 거릅니다. `valueFilters`와 `topN`은 행의 첫 단계 그룹에, `having`은 마지막 단계의 행에 적용됩니다.

> **그룹을 가려도 합계는 바뀌지 않습니다.** 위 옵션은 계산이 끝난 결과에서 행을 가립니다. 그래서 보이는 비율을 더해도 100%가 안 될 수 있습니다. 합계까지 바꾸려면 원본 표에 필터를 적용하세요.

### 특정 열에만 조건 걸기

`valueFilters`에 `column`을 더하면 그 열의 값만 봅니다. 조건을 여러 개 적으면 모두 만족하는 그룹만 남습니다.

```ts
valueFilters: [
  { valueKey: "amount_SUM", operator: "gte", value: 1000000 },
  { valueKey: "amount_SUM", column: { status: "완료" }, operator: "top_pct", value: 25 },
]
```

`column`에는 화면에 보이는 이름이 아니라 원래 값을 적습니다. 숫자 `1`과 문자열 `"1"`은 다른 값입니다. 결과의 열 이름(`pivot.result.leafKeys` 중 하나, 여러 단계면 `"2026|202611"`)으로 이 값을 구할 때는 `pivotColumnRef(result, spec, leafKey)`를 호출하세요.

### 상위 비율을 계산하는 순서

1. `gte` 같은 비교 조건에 맞는 그룹을 먼저 고릅니다.
2. 남은 그룹에 순위를 매기고 비율만큼 남깁니다. 개수가 딱 떨어지지 않으면 올림합니다. 그룹이 10개이고 25%면 3개가 남습니다.
3. 남은 그룹 중 꼴찌와 값이 같은 그룹이 더 있으면 함께 남깁니다.

값이 없는 그룹은 가장 마지막 순위가 됩니다.

## 전월 · 전년과 비교하기 — `compare`

셀의 값을 이전 기간과의 차이로 바꿉니다.

```ts
axes: [[{ source: "channel" }], [{ source: "ordered_at", transform: "year_month" }]],
compare: { period: "month", mode: "diff" },
```

| 항목 | 고를 수 있는 값 |
|---|---|
| `period` | `"month"`는 지난달과, `"year"`는 지난해와 비교합니다. |
| `mode` | `"diff"`는 차이, `"pct"`는 증감률입니다. |

- 월 비교에는 `year_month`, 연 비교에는 `year` 단위의 축이 있어야 합니다. 없으면 비교하지 않습니다.
- 이전 기간의 값이 없으면 빈칸입니다.
- 비교하는 동안에는 `showAs`, 특정 열의 조건, 특정 열의 정렬을 함께 쓸 수 없습니다. 함께 적으면 비교가 적용되지 않습니다. 설정 패널의 **기간 비교**는 비교할 수 있는 축이 있을 때만 나옵니다.

## 결과 열의 순서 — `columnOrder`

상태 열을 ‘완료, 대기’ 순으로 놓는 것처럼 계산된 열의 순서를 정합니다. 적지 않은 열은 뒤에 붙습니다.

```ts
columnOrder: [{ status: "완료" }, { status: "대기" }]
```

순서만 바뀌고 다시 계산하지 않습니다. 단계가 여럿이면 같은 상위 열 안에서만 옮길 수 있습니다.

열을 옮기는 화면을 직접 만들 때는 `kokotable`의 함수를 씁니다.

| 함수 | 하는 일 |
|---|---|
| `withPivotColumnOrder(result, spec, leafKeys)` | 화면에 놓인 열 이름의 순서를 `columnOrder`로 바꾼 새 설정을 돌려줍니다. |
| `orderPivotColumns(result, spec)` | 이미 계산한 결과의 열만 `columnOrder` 순서로 다시 놓습니다. |
| `pivotColumnRefs(result, spec)` | 열 이름마다 원래 값(`{ status: "완료" }`)을 찾아 한 번에 돌려줍니다. |
| `sanitizePivotAnalysis(spec)` | 저장해 둔 설정에서 지금의 행, 열, 값과 맞지 않는 조건과 순서를 뺍니다. |

## 사용자가 헤더에서 바꾸게 하기

정렬(`rowSort`, `prioritySort`), 집계 조건(`valueFilters`), 열 순서(`columnOrder`)는 사용자가 헤더에서 바로 바꿀 수 있습니다. 따로 켤 것은 없습니다([일반 표처럼 다루기](pivot.md#일반-표처럼-다루기)).

바뀐 설정을 저장하거나 설정 패널과 함께 쓰려면 React 상태로 두고 갱신 함수를 넘깁니다.

```tsx no-check
const [spec, setSpec] = useState<PivotSpec>(initialSpec);
const pivot = usePivot(table, spec, { onSpecChange: setSpec });
return <PivotTable pivot={pivot} />;
```

`usePivot` 없이 계산한 결과를 `result`로 넘길 때는 `spec`과 `onSpecChange`를 `PivotTable`에 직접 적습니다.

행과 열의 기준 자체를 바꾸게 하려면 [피벗 설정 패널](pivot-panel.md)을 쓰세요.
