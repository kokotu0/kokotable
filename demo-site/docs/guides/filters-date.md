# 날짜 필터

날짜 열(`type: "date"`)에서 기간이나 기준일에 맞는 행을 찾는 필터입니다. 기본 입력칸에는 시작일과 종료일을 넣고, 두 날짜를 모두 포함합니다. ‘지난 달’이나 ‘최근 30일’처럼 오늘을 기준으로 한 기간도 고를 수 있습니다.

```tsx
const columns = defineColumns<Order>([
  { type: "date", key: "ordered_at", header: "주문일" },   // 기본: 범위 · 기간
  { type: "date", key: "closed_at", header: "마감월", filter: { dateMode: "month" } },   // 월로 고르기
  { type: "date", key: "shipped_at", header: "출고일",
    filter: { operators: ["equals", "lessThanOrEqualTo", "greaterThanOrEqualTo"] } },    // 하루와 비교
]);
```

<a id="날짜-연산자-고르기"></a>

## 연산자 고르기

| 찾으려는 것 | 연산자 | 화면의 이름 | 요청 값 |
|---|---|---|---|
| 3월 1일부터 31일까지 | `betweenInclusive`(기본) | 범위 | `["2026-03-01", "2026-03-31"]` |
| 3월 1일과 31일은 빼고 그 사이 | `between` | 범위(초과·미만) | `["2026-03-01", "2026-03-31"]` |
| 지난 달, 최근 30일처럼 오늘 기준 기간 | `inPeriod` | 기간 | `"lastMonth"` |
| 3월 15일 하루 | `equals` | 같음 | `"2026-03-15"` |
| 3월 15일이 아닌 날 | `notEquals` | 다름 | `"2026-03-15"` |
| 3월 15일보다 전 | `lessThan` | 미만 | `"2026-03-15"` |
| 3월 15일까지 | `lessThanOrEqualTo` | 이하 | `"2026-03-15"` |
| 3월 16일부터(15일은 뺌) | `greaterThan` | 초과 | `"2026-03-15"` |
| 3월 15일부터 | `greaterThanOrEqualTo` | 이상 | `"2026-03-15"` |
| 아직 출고하지 않아 날짜가 없는 행 | `isEmpty` | 비어 있음 | `true` |

기본 메뉴에는 **범위**, **기간**, **비어 있음**이 나옵니다. 나머지는 열의 `filter.operators`에 적어야 합니다.

날짜는 하루 단위로 비교합니다. 열에 시각이 들어 있어도 ‘3월 31일까지’는 31일 밤 11시 59분 주문까지 포함합니다.

<a id="시작일과-종료일-포함하기"></a>

## 두 날짜 사이 찾기

`betweenInclusive`는 시작일과 종료일을 모두 포함합니다.

<!-- example: filters-date/between-inclusive -->

`between`은 두 날짜를 빼고 그 사이만 찾습니다.

<!-- example: filters-date/between -->

<a id="시작일이나-종료일만-지정하기"></a>
<a id="날짜가-비었을-때"></a>

한쪽 날짜만 넣어도 됩니다. 비운 날짜는 요청에 `null`로 들어갑니다. 이때 `betweenInclusive`는 입력한 날을 포함하고, `between`은 뺍니다. 숫자 필터의 `between`은 한쪽만 넣으면 그 값을 포함하므로 서로 다릅니다. 두 날짜를 모두 지우면 조건이 없어집니다.

<!-- example: filters-date/empty -->

<a id="달력에서-고르거나-직접-입력하기"></a>

### 달력과 직접 입력

<!-- example: filters-date/calendar -->

- 달력에서 첫 날짜를 누르면 그날부터의 주문을 찾습니다. 두 번째 날짜를 누르면 기간이 됩니다. 늦은 날짜를 먼저 눌러도 순서를 맞춰 줍니다.
- 위쪽의 시작일이나 종료일을 누르면 그 날짜만 다시 고릅니다. 옆의 ×를 누르면 그 날짜가 없어집니다.
- **월**이나 **연도**를 누르면 달이나 해를 통째로 고를 수 있습니다.
- 아래쪽의 ‘오늘’, ‘이번 달’, ‘최근 7일’ 같은 버튼은 그 기간의 날짜를 채웁니다. 날짜가 고정되므로 내일 다시 열어도 같은 날짜입니다. 날마다 범위가 따라 바뀌게 하려면 달력 버튼 대신 아래의 [기간](#상대-기간--inperiod)을 쓰세요.
- 입력칸에 `20260301`을 넣으면 `2026-03-01`이 됩니다. 날짜를 다 쓰지 않고 입력칸을 벗어나면 이전 값으로 돌아갑니다.

날짜를 다 골라도 달력은 열려 있습니다. 바로 닫히게 하려면 `KokoProvider`에 `defaults={{ dateCloseOnSelect: true }}`를 넘기세요.

<a id="상대-기간--inperiod"></a>

## 오늘 기준 기간으로 찾기 — `inPeriod`

‘지난 달’처럼 날마다 범위가 달라지는 조건입니다. 연산자 메뉴에서 **기간**을 고르면 기간 목록이 나옵니다. 요청과 프리셋에는 날짜가 아니라 기간 이름이 들어갑니다. 그래서 저장해 둔 ‘지난 달’ 조건을 다음 달에 열면 그때의 지난 달을 찾습니다.

<!-- example: filters-date/period -->

처음부터 최근 30일만 보여 주려면 열에 이렇게 적습니다.

```tsx
{ type: "date", key: "ordered_at", header: "주문일",
  filter: { defaultOperator: "inPeriod", defaultValue: "last30days" } }
```

| 화면의 이름 | 요청 값 | 범위 |
|---|---|---|
| 오늘 · 어제 | `today` · `yesterday` | 하루 |
| 이번 주 · 지난 주 | `thisWeek` · `lastWeek` | 월요일부터 일요일까지 |
| 이번 달 · 지난 달 | `thisMonth` · `lastMonth` | 그 달 전체 |
| 이번 분기 · 지난 분기 | `thisQuarter` · `lastQuarter` | 그 분기 전체 |
| 올해 · 작년 | `thisYear` · `lastYear` | 그 해 전체 |
| 최근 7일 · 최근 30일 · 최근 90일 | `last7days` · `last30days` · `last90days` | 오늘을 포함한 날수 |
| 최근 12개월 | `last12months` | 이번 달과 앞의 열한 달 |

앱이 `PERIODS`에 더한 기간은 `<KokoProvider labels={{ ui: { periodNames: { past2weeks: "최근 2주" } } }}>`처럼 이름을 적습니다. 목록에는 그 기간이 걸려 있을 때만 나옵니다. 서버 모드에서는 서버도 같은 기간을 알아야 합니다. Python 서버는 `kokotable_server.query.filters.date`의 `PERIODS`에 같은 이름과 범위를 더하세요. Node, Rust, Java 서버의 기간 목록은 앱에서 늘릴 수 없습니다. 서버가 모르는 기간은 오류가 됩니다.

‘오늘’은 클라이언트 모드에서는 브라우저의 시계로, 서버 모드에서는 서버의 시계로 정합니다. 두 시간대가 다르면 결과가 다를 수 있습니다. 서버의 기준 시각을 바꾸는 법은 [클라이언트 / 서버 의미 일치](../client-server-parity.md#여전히-다를-수-있는-지점)에 있습니다.

<a id="고르는-방식--datemode"></a>
<a id="월-고르기"></a>

## 월 · 분기 · 연도로 고르기 — `dateMode`

마감월이나 분기 실적처럼 단위가 정해진 조건에 씁니다. `filter.dateMode`에 `"month"`, `"quarter"`, `"year"` 중 하나를 넣으세요. 달력 대신 연도와 월(분기)을 고르는 목록이 나옵니다.

<!-- example: filters-date/month -->

<a id="분기-고르기"></a>

<!-- example: filters-date/quarter -->

<a id="연도-고르기"></a>

<!-- example: filters-date/year -->

- 요청에는 고른 기간의 첫날과 마지막 날이 들어갑니다. 2026년 2월이면 `["2026-02-01", "2026-02-28"]`입니다.
- 연도를 먼저 고릅니다. 연도를 고르면 1월이나 1분기가 함께 선택됩니다.
- 연도 목록은 6년 전부터 내년까지입니다.
- 범위 연산자(`betweenInclusive`, `between`)에서만 적용됩니다.

<a id="하루-단위-비교"></a>
<a id="특정일-찾기"></a>

## 하루와 비교하기

기준일 하루를 찾거나 뺄 때는 `equals`와 `notEquals`를 씁니다.

<!-- example: filters-date/equals -->

<a id="특정일-제외하기"></a>

<!-- example: filters-date/not-equals -->

<a id="기준일을-제외하고-앞선-날짜-찾기"></a>

기준일보다 앞선 날은 `lessThan`으로 찾습니다. 기준일도 포함하려면 `lessThanOrEqualTo`를 씁니다.

<!-- example: filters-date/less-than -->

<a id="기준일까지-포함하기"></a>

<!-- example: filters-date/less-or-equal -->

<a id="기준일을-제외하고-뒤의-날짜-찾기"></a>

기준일보다 뒤의 날은 `greaterThan`으로 찾습니다. 기준일도 포함하려면 `greaterThanOrEqualTo`를 씁니다.

<!-- example: filters-date/greater-than -->

<a id="기준일부터-포함하기"></a>

<!-- example: filters-date/greater-or-equal -->

<a id="비교할-시각-직접-지정하기"></a>

## 알아둘 점

- 날짜가 없는 행은 `isEmpty`로만 찾습니다. 다른 조건에는 맞지 않고, `notEquals`로 찾아도 나오지 않습니다. 코드에서 `isEmpty`에 `false`를 넣으면 날짜가 있는 행만 찾습니다.
- 입력칸에서는 날짜만 고를 수 있고, 주소와 프리셋에도 날짜만 저장됩니다. 코드에서 `"2026-03-15T09:00"`처럼 시각까지 넣으면 하루 단위가 아니라 그 시각을 기준으로 비교합니다.
- 값 끝에 붙은 시간대(`Z`, `+09:00`)는 무시하고, 적힌 시각을 그대로 비교합니다. Python 서버에서 [`datetime`으로 적은 SQLModel 열](../server/README.md#databases)만 그 시간대의 시각으로 읽습니다.
- `dateBetween`은 `betweenInclusive`와 같은 연산자입니다.

다음 글: [선택 · 목록 필터](filters-list.md)
