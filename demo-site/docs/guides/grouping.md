# 그룹핑

그룹핑은 같은 값을 가진 행을 한 줄로 모으고, 필요할 때 펼쳐 보는 기능입니다. 주문을 상태별로 묶으면 `완료 (12)` 한 줄이 되고, 누르면 완료 주문 12건이 나옵니다.

<!-- example: grouping/switches -->

**해 볼 것**

1. **열을 골라 묶기**에서 상태를 고르세요. 주문이 상태별로 모입니다.
2. 열을 하나 더 고르세요. 상태 안에서 한 번 더 나뉩니다. 칩을 끌면 순서가 바뀝니다.

## 그룹핑 켜기

그룹핑은 기본으로 꺼져 있습니다. 두 가지를 켜야 합니다.

1. 표에서 그룹핑 도구를 켭니다: `features: { group: true }`
2. 묶을 수 있는 열을 정합니다: 열에 `group: true`

```tsx no-check
const columns = defineColumns<Order>([
  { type: "text", key: "order_no", header: "주문번호" },
  { type: "text", key: "status", header: "상태", group: true },
  { type: "text", key: "customer.grade", header: "고객 등급", group: true },
]);

const table = useKokoTable({ rows: orders, columns, features: { group: true } });
```

이제 사용자는 열 헤더 메뉴에서 그 열로 묶을 수 있습니다. 한 번 묶으면 표 위에 그룹 표시줄이 나타나고, 거기서 기준을 더하거나 순서를 바꿉니다. 묶기 전부터 표시줄을 보여 주려면 `<KokoTable showEmptyGroupingBar />`를 쓰세요.

<a id="처음-묶기--initialgroupby"></a>

### 처음부터 묶어 두기

`initial.groupBy`에 바깥 단계부터 적습니다. 사용자가 바꿀 필요가 없으면 `features.group`을 켜지 않아도 됩니다.

```tsx no-check
const table = useKokoTable({
  rows: orders, columns,
  initial: { groupBy: ["status", "customer.grade"], expand: 1 },
});
```

`expand`는 처음에 펼칠 단계 수입니다. `1`이면 첫 단계만, `"all"`이면 끝까지 펼칩니다.

<a id="묶기-허용-범위-설정하기"></a>

### 대부분의 열을 허용하기

열마다 `group: true`를 적기 번거로우면 기본값을 뒤집으세요. 묶지 않을 열에만 `group: false`를 적습니다.

```tsx no-check
useKokoTable({ rows, columns, features: { group: true }, columnDefaults: { group: true } });
```

앱의 모든 표에 적용하려면 같은 값을 `<KokoProvider defaults={{ … }}>`에 넣습니다. 여러 곳에 적었을 때는 열, 표, 앱 순서로 우선합니다.

주소나 프리셋에서 그룹을 되살릴 때도 허용한 열만 적용합니다.

<a id="묶는-단위--날짜--금액을-구간으로"></a>

## 날짜와 금액을 구간으로 묶기

날짜와 금액은 값이 거의 다 달라서 그대로 묶으면 행마다 그룹이 생깁니다. `group`에 `true` 대신 묶는 단위를 적으세요. 이 열로 묶는 것도 함께 허용됩니다.

```tsx no-check
{ type: "date", key: "ordered_at", header: "주문일", group: { transform: "year_month" } },
{ type: "number", key: "amount", header: "금액", group: { transform: "range_100k", transforms: ["range_100k", "range_1m"] } },
```

| 단위 | 결과 예 | 대상 |
|---|---|---|
| `year` · `year_quarter` · `year_month` | 2026년 · 2026년 4분기 · 2026년 11월 | 날짜 |
| `date` | 2026-11-03 | 날짜 |
| `hour` · `minute` · `second` | 2026-11-03 09시 | 시각이 있는 날짜 |
| `range_10k` ~ `range_100m` | 10만~20만 | 숫자 |
| `range:5000` | 5000~1만 | 숫자. 간격을 1 이상, 13자리까지의 정수로 직접 정합니다. |

- <a id="날짜를-월별로-묶기"></a>날짜 열에 단위를 적지 않으면 하루(`date`) 단위로 묶습니다. 원래 값 그대로 묶으려면 `transform: null`을 씁니다.
- <a id="금액을-일정한-간격으로-묶기"></a>사용자는 그룹 설정(톱니 버튼)의 **묶는 단위**에서 바꿀 수 있습니다. 날짜 열에는 날짜 단위가 모두 나오고, 숫자 열에는 `transforms`에 적은 단위만 나옵니다. 알맞은 간격은 열마다 다르기 때문입니다. 원래 값과 간격을 오가게 하려면 `transform` 없이 `group: { transforms: ["range:5000", "range_100k"] }`처럼 적습니다.
- `transforms`에 적은 `range_10k` ~ `range_100m`은 [피벗 설정 패널](pivot-panel.md#선택할-열-지정하기)에서도 고를 수 있습니다. `range:5000`처럼 직접 정한 간격은 피벗에서 쓸 수 없습니다.

## 그룹 이름

그룹 이름은 그 열의 셀과 같은 모양으로 나옵니다. `cell`을 직접 그렸다면 그룹 이름도 그 함수가 그립니다. 그룹에는 묶은 열의 값만 있으므로 `row`의 다른 칸이 아니라 `value`로 그리세요([셀 정의](../cell-definition.md#그룹-이름)).

<a id="펼치기"></a>

## 그룹 펼치기

<!-- example: grouping/nested -->

**해 볼 것**: **고객 등급부터 묶기**를 켜세요. 바깥 그룹이 채널에서 고객 등급으로 바뀝니다.

그룹 줄을 누르거나 Enter, Space 키로 펼칩니다. 본문 첫 번째 열의 헤더에 있는 펼치기 버튼은 모든 그룹을 한 단계씩 펼칩니다. 이 버튼을 우클릭하면 **모두 펼치기**와 **모두 접기**를 고를 수 있습니다.

<a id="한-번에-불러올-행-수-정하기"></a>

### 서버 모드에서 펼칠 때

그룹을 펼치는 순간 그 안의 행을 서버에서 받습니다. 한 번에 한 페이지 크기만큼 받고, 더 있으면 **더 보기** 줄이 나옵니다. 개수를 따로 정하려면 `<KokoProvider defaults={{ groupBatchSize: 50 }}>`을 쓰세요.

필터나 정렬을 바꿔도 펼친 그룹은 펼친 채로 남고, 안의 행만 새 조건으로 다시 받습니다. 묶는 열이나 단위를 바꾸면 처음 상태로 돌아갑니다.

<a id="펼침-상태-expandstate"></a>

### 코드로 펼치기

표 객체의 `table.group.expand`를 씁니다. 어떤 그룹인지는 바깥 단계부터의 경로로 가리킵니다.

```tsx no-check
const path = [
  { key: "channel", value: "온라인" },
  { key: "customer.grade", value: "VIP" },
];
if (!table.group.expand.isExpanded(path)) table.group.expand.toggle(path);
```

| 이름 | 하는 일 |
|---|---|
| `isExpanded(path)` · `toggle(path)` | 그룹 하나가 펼쳐졌는지 확인하고, 펼치거나 접습니다. |
| `expandAll()` · `collapseAll()` | 모두 펼치거나 접습니다. |
| `expandToDepth(n)` | 모든 그룹을 `n`단계까지 펼칩니다. `0`이면 모두 접습니다. |
| `depth` · `maxDepth` | 지금 펼친 단계와 전체 단계 수 |

<a id="트리-노드-grouptreenodet"></a>

화면을 직접 그린다면 `table.group.items`를 쓰세요. 그룹 줄과 데이터 행이 화면에 보이는 순서대로 들어 있습니다([`GroupTreeNode`](../api-engine.md#grouptreenode)).

<a id="묶는-규칙"></a>
<a id="그룹-순서-정하기"></a>
<a id="그룹-건수와-집계값-확인하기"></a>

## 순서와 건수

- **그룹의 순서**는 값이 작은 것부터입니다. 묶은 열을 내림차순으로 정렬하면 그룹도 내림차순이 됩니다. 다른 열을 정렬하면 그룹 안의 행만 순서가 바뀝니다.
- **빈 값**은 **(비어 있음)** 그룹에 모이고 항상 맨 뒤에 놓입니다. `null`, 값이 없는 칸, 빈 글자가 한 그룹이고 경로의 값은 `null`입니다(서버 모드에서는 [빈 글자가 따로 묶입니다](../client-server-parity.md)).
- **괄호 안의 숫자**는 그 그룹에 속한 행의 수입니다.
- **페이지**는 첫 단계 그룹을 기준으로 나뉩니다. 페이지 크기가 30이면 한 페이지에 그룹 30개가 나옵니다([페이지 · 가상화](pagination-virtualization.md)).
- 숫자 `1`과 문자열 `"1"`은 같은 그룹이 됩니다.

<a id="품목의-열로-묶을-때"></a>

## 품목의 열로 묶을 때

주문 하나에 품목이 여러 개인데 품목의 상품명(`items.product`)으로 묶는 경우입니다. **서버 모드에서만 됩니다.**

| 주문 | 금액 | 품목 |
|---|---|---|
| 1번 | 1만 원 | 의자 1개, 책상 9개 |
| 2번 | 2만 원 | 의자 5개, 의자 6개 |

상품명으로 묶으면 이렇게 나옵니다.

| 그룹 | 건수 | 금액 합계 | 수량 합계 |
|---|---|---|---|
| 의자 | 2 | 3만 원 | 12개 |
| 책상 | 1 | 1만 원 | 9개 |

- **건수는 품목이 아니라 주문의 수입니다.** 2번 주문에 의자가 두 줄 있어도 한 번 셉니다.
- **주문의 금액은 그룹마다 한 번만 더합니다.** 품목 수만큼 겹쳐 더하지 않습니다. 품목의 수량은 그 그룹에 속한 품목만 더합니다.
- **그룹의 금액을 모두 더하면 전체 금액보다 클 수 있습니다.** 1번 주문은 의자와 책상 두 그룹에 들어가므로 1만 원이 두 번 보입니다. 위에서 그룹의 합은 4만 원이고 실제 합계는 3만 원입니다. 피벗의 소계와 총계는 원래 주문에서 다시 계산하므로 3만 원이 맞게 나옵니다.
- 품목이 없는 주문은 어느 그룹에도 들어가지 않습니다. 피벗에서는 빈 값으로 나옵니다.

주문을 겹치지 않게 나누려면 품목의 열 대신 [`reduce`로 줄인 열](computed-columns.md#목록의-값을-하나로-줄이기--reduce)로 묶으세요.

<a id="본문에-묶기-기준-열-표시하기"></a>

## 묶은 열의 위치

묶은 열은 그룹 줄에만 나오고 본문에서는 빠집니다. `KokoTable`의 `groupedColumnMode`로 바꿀 수 있습니다.

| 값 | 묶은 열의 위치 |
|---|---|
| `"remove"`(기본값) | 본문에서 뺍니다. |
| `"reorder"` | 본문 맨 앞으로 옮깁니다. |
| `false` | 원래 위치에 둡니다. |

그룹 줄의 집계값을 한 셀에 모으거나 건수를 숨기는 설정은 [모양 기본값](../customization.md#내장-기본값-확인하기)의 `groupRowLayout`과 `groupCount`에 있습니다.

<a id="통합-열-묶는-방식"></a>

## 두 필드를 합친 열로 묶기

시 · 도와 시 · 군을 한 열에 보여 주는 지역 열([만드는 방법](filters-cascade.md))은 두 가지로 묶을 수 있습니다.

| 방식 | 결과 |
|---|---|
| `"levels"` 단계별 | 경상북도를 펼치면 안동시가 나옵니다. |
| `"leaf"` 하나로 | 경상북도 / 안동시가 한 그룹입니다. |

열에 `group: { cascade: "leaf" }`처럼 기본값을 정합니다. 사용자는 그룹 설정의 **묶는 방식**에서 바꿉니다. 서울 중구와 부산 중구처럼 이름이 겹치는 지역이 있으면 섞이지 않도록 항상 단계별로 묶습니다.

다음: [집계와 합계 줄](aggregation.md)
