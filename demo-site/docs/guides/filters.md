# 필터 개요

필터는 사용자가 조건을 넣어 표의 행을 좁히는 입력칸입니다. 열의 데이터 종류(`type`)를 정하면 알맞은 입력칸이 자동으로 생깁니다. 클라이언트 모드와 서버 모드에서 쓰는 법이 같습니다.

```tsx
const columns = defineColumns<Order>([
  { type: "text", key: "order_no", header: "주문번호" },     // 검색어
  { type: "number", key: "amount", header: "금액" },         // 최소와 최대
  { type: "date", key: "ordered_at", header: "주문일" },     // 시작일과 종료일, 달력
  { type: "text", key: "status", header: "상태",
    options: ["대기", "진행", "완료", "취소"] },             // 목록에서 고르기
]);
```

아래 [필터 종류 예제](#example-filters-kinds)는 열마다 종류가 다른 표입니다.

<a id="종류별로-요청-확인하기"></a>
<a id="여러-조건-넣기"></a>
<a id="미입금-주문-찾기"></a>

<!-- example: filters/kinds -->

**해 볼 것**: ‘처음 입금 조건’을 ‘전체’로 두고 상태에서 **완료**, 입금에서 **거짓**을 고르세요. 완료됐지만 입금하지 않은 주문만 남습니다. 여러 열에 조건을 넣으면 모두 만족하는 행만 보이기 때문입니다.

<a id="데이터에-맞는-필터-찾기"></a>

## 종류별 안내서

| 찾으려는 것 | 필터 |
|---|---|
| 메모의 한 구절, 주문번호 앞자리 | [텍스트 필터](filters-text.md) |
| 10만 원 이상 주문, 정상 범위를 벗어난 값 | [숫자 필터](filters-number.md) |
| 3월 주문, 최근 30일, 분기 실적 | [날짜 필터](filters-date.md) |
| 상태나 등급처럼 값이 정해진 열 | [선택 · 목록 필터](filters-list.md) |
| 입금 여부처럼 예/아니오인 열 | [참거짓 필터](filters-boolean.md) |
| 이어폰이 3개 이상 든 주문처럼, 행에 딸린 목록 | [구조 값 필터](filters-structured.md) |
| 분류를 고르면 상품 목록이 좁혀지는 필터 | [종속 필터](filters-cascade.md) |
| 사용자가 바꿀 수 없는 조건 | [단계별 필터](#단계별-필터) |

<a id="3-열이-필터를-선언하는-법--columnfilter"></a>
<a id="열의-filter"></a>

## 열마다 다르게 설정하기 — `filter`

기본 입력칸을 바꾸려면 열에 `filter`를 적습니다.

```tsx
const STATUSES = ["대기", "진행", "완료", "취소"];

const columns = defineColumns<Order>([
  { type: "text", key: "order_no", header: "주문번호", filter: false },                 // 입력칸 숨기기
  { type: "text", key: "status", header: "상태", options: STATUSES, filter: "multiSelect" }, // 여러 개 고르기
  { type: "number", key: "amount", header: "금액",
    filter: { operators: ["greaterThanOrEqualTo", "lessThan"], defaultValue: 100000 } }, // 처음부터 10만 원 이상
]);
```

`filter: false`는 입력칸만 숨깁니다. 코드, 주소, 프리셋으로 넣은 조건은 그대로 적용됩니다. `filter: "multiSelect"`는 `filter: { variant: "multiSelect" }`를 줄여 쓴 것입니다.

객체로 적을 때 쓸 수 있는 옵션은 다음과 같습니다.

| 옵션 | 뜻 | 기본값 |
|---|---|---|
| `variant` | 입력 방식. 예: `"select"`(하나 고르기), `"multiSelect"`(여러 개 고르기) | 열의 `type`과 `options`로 정함 |
| `operators` | 사용자가 고를 수 있는 연산자. `"all"`이면 그 종류의 연산자를 모두 넣습니다. | [아래 표](#연산자) |
| `defaultOperator` | 처음 연산자 | `operators`의 첫 항목 |
| `defaultValue` | 처음 값. **초기화**를 누르면 이 값으로 돌아옵니다. 여러 개 고르기면 `["완료"]`처럼 배열로 적습니다. | 없음 |
| `apply` · `debounceMs` | 이 열의 조건을 [언제 적용할지](#적용-시점--apply) | 표의 설정 |
| `layout` | `"compact"`이면 조건을 한 줄로 보여 주고, 누르면 입력칸을 엽니다. | `"inline"`(입력칸을 바로 보여 줌) |
| `allowEmpty` | 고르는 목록에 ‘(비어 있음)’을 넣을지 | `false` |
| `allOption` | 고르는 목록에 ‘전체’를 넣을지 | `true` |
| `dateMode` | 날짜를 [월, 분기, 연도로 고르게](filters-date.md#월--분기--연도로-고르기--datemode) 할지 | 날짜 범위 |
| `render` | [직접 만든 입력칸](#입력칸-직접-만들기--filterrender) | 기본 입력칸 |
| `kind` | 값을 비교하는 방법. [직접 정의한 필터](../customization.md#필터-kind-정의하기)를 쓸 때 적습니다. | 열의 `type`으로 정함 |

표에는 보이지 않고 필터에만 쓰는 열은 `hidden: "always"`로 만듭니다.

<a id="4-연산자와-값-모양"></a>
<a id="41-variant--kind--연산자-후보"></a>
<a id="연산자-후보"></a>

## 연산자

연산자는 입력한 값을 열과 어떻게 비교할지 정합니다. ‘이상’, ‘포함’, ‘같음’ 같은 것입니다. 사용자는 입력칸 옆의 메뉴에서 연산자를 바꿉니다. 고를 연산자가 하나뿐이면 메뉴가 나오지 않습니다.

| 종류 | 기본 메뉴(첫 항목이 처음 연산자) | `operators: "all"`일 때 더해지는 것 |
|---|---|---|
| 텍스트 | `fuzzy` · `equals` · `empty` | `contains` · `notContains` · `notEquals` · `startsWith` · `endsWith` · `notEmpty` |
| 숫자 | `betweenInclusive` · `outsideRange` · `isEmpty` | `between` · `equals` · `notEquals` · `lessThan` · `lessThanOrEqualTo` · `greaterThan` · `greaterThanOrEqualTo` |
| 날짜 | `betweenInclusive` · `inPeriod` · `isEmpty` | `between` · `equals` · `notEquals` · `lessThan` · `lessThanOrEqualTo` · `greaterThan` · `greaterThanOrEqualTo` |
| 하나 고르기 | `inArray` · `notInArray` | `equals` |
| 여러 개 고르기 | `inArray` · `notInArray` | 없음 |
| 참거짓 | `equals` | 없음 |

- 메뉴에 나오는 순서는 `operators`에 적은 순서입니다.
- ‘비어 있음’처럼 값이 필요 없는 연산자를 고르면 입력칸이 사라집니다. 요청에는 값으로 `true`가 들어갑니다.
- 연산자를 바꿔도 값의 형식이 맞으면 입력한 값이 남습니다. 맞지 않으면 지워집니다.
- **크기 비교(`lessThan` · `greaterThan` 등)는 숫자와 날짜 열에서만 됩니다.** 글자 열에 적으면 타입 오류이고, 요청으로 보내면 두 모드 모두 오류가 납니다. 관계 필터의 안쪽 필드와 전역 검색도 같습니다.
- 서버도 같은 이름을 씁니다. 없는 이름을 보내면 두 모드 모두 오류가 납니다.

<a id="5-언제-조회되나--검색-방식과-즉시-조회"></a>
<a id="거는-때--apply"></a>
<a id="자동-검색-설정하기"></a>

## 적용 시점 — `apply`

입력한 조건을 언제 표에 적용할지 정합니다.

| 값 | 적용하는 때 |
|---|---|
| `"button"`(기본) | **검색**이나 Enter를 누를 때, 입력한 조건을 한 번에 적용합니다. |
| `"instant"` | 목록에서 고르면 바로, 글자 · 숫자 · 날짜는 입력을 멈추고 0.3초 뒤에 적용합니다. 표는 `"button"`이고 날짜 열만 `"instant"`면 날짜를 고르는 즉시 적용합니다. |

표 전체, 열 하나, 앱 전체에 각각 정할 수 있습니다. 열의 설정이 표보다, 표의 설정이 앱보다 우선합니다.

```tsx
// 이 표 전체
useKokoTable({ rows, columns, apply: "instant" });

// 이 열만
{ type: "text", key: "status", header: "상태", options: STATUSES, filter: { apply: "instant" } }

// 앱의 모든 표. 기다리는 시간도 0.5초로 바꿉니다
<KokoProvider defaults={{ apply: "instant", debounceMs: 500 }}>
```

<!-- example: filters/apply-timing -->

**해 볼 것**

1. 데모 설정의 **필터 적용**을 **검색 버튼**으로 바꾸고 고객에 ‘김’을 입력하세요. **검색**을 누를 때까지 목록이 그대로입니다.
2. **자동**으로 바꾸고 다시 입력하세요. 입력을 멈추면 잠시 뒤 목록이 바뀝니다.

<a id="아직-적용하지-않은-입력-확인하기"></a>

- `"instant"`인 표에는 **검색** 버튼이 없습니다. 이 표에서 한 열만 `"button"`으로 두면 글자와 숫자는 Enter를 누를 때 적용됩니다. 목록, 트리, 기간은 그래도 고르는 즉시 적용됩니다.
- 즉시 적용하는 열의 값을 바꾸면, 아직 적용하지 않은 다른 열의 입력도 함께 적용됩니다.
- 적용하지 않은 입력이 있으면 **검색** 버튼이 강조됩니다. 코드에서는 `table.unapplied`로 확인합니다.
- 정렬, 페이지 이동, 그룹핑은 **검색**을 누르지 않아도 바로 적용됩니다. 이때 적용하지 않은 필터는 반영되지 않습니다.

<a id="처음-조건으로-돌아가기"></a>
<a id="코드로-걸기--tablefilters"></a>

## 코드로 조건 넣기 — `table.filters`

처음 조건은 `initial`에 적고, 이후에는 `table.filters`로 바꿉니다.

```tsx
const table = useKokoTable({
  rows, columns,
  initial: { filters: { status: "완료", amount: [100000, null] } },
});

table.filters.set("status", "취소");                          // 한 열
table.filters.set("amount", 50000, "greaterThanOrEqualTo");   // 연산자도 함께
table.filters.set({ status: "완료", order_no: "ORD-2026" });  // 여러 열
table.apply();                                                // 적용
```

| 이름 | 뜻 |
|---|---|
| `initial.filters` · `initial.operators` | 열마다 처음 값과 처음 연산자 |
| `filters.set(열, 값, 연산자?)` | 입력칸의 값을 바꿉니다. 적용 시점이 `"button"`이면 `table.apply()`를 호출해야 조회합니다. |
| `filters.clear(열?)` | 한 열의 조건을 지웁니다. 열을 생략하면 모두 지웁니다. `set`처럼 적용 시점이 `"button"`이면 `table.apply()`가 필요합니다. |
| `filters.values` · `filters.operators` | 입력칸에 있는 값과, 기본값에서 바뀐 연산자 |
| `table.reset()` | **초기화** 버튼과 같습니다. `initial`의 조건으로 돌아갑니다. |

`filters.values`에는 아직 적용하지 않은 입력도 들어 있습니다. 실제로 적용한 조건은 `table.request`의 `columnFilters`와 `columnFilterFns`에 있습니다. 열마다 값의 형식은 종류별 안내서의 표에 있습니다.

<a id="7-입력-바꾸기--filterfield-계약"></a>
<a id="입력-바꾸기--filterrender"></a>

## 입력칸 직접 만들기 — `filter.render`

기본 입력칸 대신 직접 만든 컴포넌트를 쓰려면 열의 `filter.render`에 함수를 넘깁니다. 함수는 현재 값과 바꾸는 함수가 담긴 `field`를 받습니다. 아래는 연산자 메뉴와 날짜 하나로 만든 입력칸입니다.

```tsx
import { defineColumns } from "kokotable";
import { DateField, OperatorMenu } from "kokotable/table";
import type { Order } from "./OrdersPage";

const columns = defineColumns<Order>([
  {
    type: "date", key: "ordered_at", header: "주문일",
    filter: {
      operators: ["greaterThanOrEqualTo", "lessThanOrEqualTo"],
      render: (field) => (
        <div style={{ display: "flex" }}>
          <OperatorMenu operator={field.operator} options={field.operatorOptions} onChange={field.onOperatorChange} />
          <DateField value={String(field.value ?? "")} onChange={(day) => field.onChange(day || undefined)} onEnter={field.applyOnEnter} />
        </div>
      ),
    },
  },
]);
```

| `field`의 속성 | 뜻 |
|---|---|
| `value` · `onChange(value)` | 현재 값과 바꾸는 함수. `undefined`를 넘기면 조건을 지웁니다. |
| `operator` · `onOperatorChange` · `operatorOptions` | 현재 연산자, 바꾸는 함수, 고를 수 있는 연산자 |
| `apply?.()` | 고르는 즉시 조회하게 할 때 `onChange` 다음에 호출합니다. 즉시 적용하는 열과 `"instant"`인 표의 모든 열에 있습니다. |
| `applyOnEnter?.()` | Enter를 눌렀을 때 호출합니다. 입력한 조건을 모두 적용합니다. |
| `header` · `id` · `meta` · `disabled` | 열 이름, 열 ID, 선택지 등 열의 정보, 입력을 막을지 |

입력칸을 만들 때 가져다 쓸 수 있는 컴포넌트입니다. 모두 `kokotable/table`에 있습니다.

| 컴포넌트 | 하는 일 | 속성 |
|---|---|---|
| `MultiSelectFilterInput` | 여러 개를 고르는 입력칸 | `field` |
| `DateField` | 날짜 하나를 넣는 입력칸과 달력. 값은 `"2026-03-15"` 또는 `""`입니다. | `value` · `onChange(날짜)` · `onEnter` · `ariaLabel` |
| `DateRangeField` | 시작일과 종료일 입력칸, 기간 달력 | `from` · `to` · `onChange(시작일, 종료일)` · `onEnter` · `closeOnSelect` |
| `OperatorMenu` | 연산자 메뉴. 연산자가 하나뿐이면 누를 수 없는 아이콘만 그립니다. | `operator` · `options` · `onChange` |

같은 종류의 입력칸을 앱 전체에서 바꾸려면 `KokoProvider`의 `filterInputs`에 넘기세요.

```tsx
<KokoProvider filterInputs={{ text: (field) => <MyTextInput field={field} /> }}>
```

한 열에 여러 설정이 겹치면 열의 `filter.render`가 가장 우선합니다. 전체 순서는 [필터 입력기 고르기](headless.md#필터-입력기-고르기)에 있습니다. 비교 방법까지 새로 만들려면 [`defineFilterKind`](../customization.md#필터-kind-정의하기)를 쓰세요.

<a id="고급-필터--단계별-필터링"></a>
<a id="단계별-필터"></a>

## 단계별 필터 — `initial.filterStages`

사용자가 바꿀 수 없는 조건을 코드로 걸거나, 같은 열에 조건을 두 개 이상 넣을 때 씁니다. 필터와 검색을 적용하고 남은 행에 단계마다 조건을 차례로 적용합니다. 아래는 가격이 2,900 이하이면서 판매량이 190 이상인 행만 남깁니다.

```tsx
initial: {
  filterStages: [
    { columnFilters: [{ id: "price", value: 2900 }], columnFilterFns: { price: "lessThanOrEqualTo" } },
    { columnFilters: [{ id: "sales", value: 190 }], columnFilterFns: { sales: "greaterThanOrEqualTo" } },
  ],
}
```

<!-- example: filters/stages -->

**해 볼 것**: **가격과 판매량**을 고르세요. 2,900원 이하인 달력 20종 중 190개 이상 팔린 두 종만 남습니다.

- `columnFilters`에는 열과 값을, `columnFilterFns`에는 그 열의 연산자를 적습니다.
- 단계는 1~8개이고, 단계마다 조건이 하나 이상 있어야 합니다. 한 단계 안에서 같은 열을 두 번 쓸 수 없습니다.
- 직접 만든 연산자는 쓸 수 없습니다.
- 이 조건은 입력칸이나 ‘적용 조건’ 창에 나타나지 않습니다.
- 형식이 잘못되면 두 모드 모두 오류가 납니다. 서버에 보내는 형식은 [계약 스키마](../backend-contract.md#단계별-필터)에 있습니다.

## 다음에 읽을 글

| 하려는 일 | 글 |
|---|---|
| 입력칸을 옆으로 옮기거나 접기 | [필터 구역 배치](filter-layout.md) |
| 여러 열을 한 번에 검색하기 | [전역 검색](search.md) |
| 조건을 저장하거나 주소로 공유하기 | [프리셋 · URL](presets-url.md) |
| 두 모드의 결과가 다를 때 | [클라이언트 / 서버 의미 일치](../client-server-parity.md) |
