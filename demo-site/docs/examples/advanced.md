# 고급 예제

주문을 찾고, 여러 건을 고르고, 한 번에 처리하는 업무 화면입니다. 필터, 검색, 그룹, 행 선택, 행 작업, 상세 패널을 표 하나에 모았습니다.

데이터는 주문 30,000건이고, **한 행이 주문 한 건**입니다. 주문에 든 품목은 행을 펼치면 나옵니다.

<!-- example: quick/advanced -->

**해 볼 것**

1. 상태 열의 헤더 메뉴에서 **그룹 기준에 추가**를 고르세요. 주문이 상태별로 모이고 금액 합계가 나옵니다.
2. 행을 펼치세요. 그 주문의 품목과 수량이 보입니다.
3. 행을 두 개 고르고 **처리**를 누르세요. 고른 주문번호가 알림에 나옵니다.

## 이 예제에서 볼 것

| 설정 | 바뀌는 것 | 코드 |
|---|---|---|
| 필터 위치 | 필터를 표 위에 둘지, 폭 320px의 옆 패널에 둘지 정합니다. 좁은 화면에서는 패널도 표 위로 올라갑니다. | `<KokoTable layout>` · `layoutProps.filterWidth` |
| 열 표시 메뉴 | 처음에 숨긴 수량과 메모 열을 툴바에서 켭니다. | `features.columnVisibility` |
| 적용 조건 보기 | 지금 적용한 조건을 한 창에 모아 보여 줍니다. | `features.appliedFilters` |
| 묶기 | 끄면 헤더 메뉴에서 그룹 항목이 사라집니다. | `features.group` |
| 행 선택 | 행 앞에 체크박스가 생깁니다. 행을 고르면 선택 막대에 **처리** 버튼이 나옵니다. | `select` · `select.actions` |
| 상세 패널 | 행을 펼치는 버튼이 생깁니다. | `detail.render` |

설정으로 끄지 않는 기능은 열과 표 옵션에 적혀 있습니다.

| 기능 | 이 예제의 동작 | 코드 |
|---|---|---|
| 필터 종류 | 상태는 여러 개를, 등급과 채널은 하나를 고릅니다. 주문번호, 수량, 메모에는 필터가 없습니다. | 열의 `filter: "multiSelect"` · `options` · `filter: false` |
| 검색창 | 툴바에 있습니다. 검색어와 필터를 모두 만족하는 주문만 남습니다. | `<KokoTable searchPlacement="toolbar">` |
| 행 작업 | 행 끝의 메뉴와 우클릭 메뉴에 나옵니다. 이미 취소된 주문에는 **취소하기**가 없습니다. | `rowActions.items` · `show` |
| 처음에 숨긴 열 | 수량, 메모 | 열의 `hidden: true` |
| 그룹 합계 | 그룹마다 금액과 수량을 더합니다. | 열의 `agg: "sum"` |

## 언제 서버에 요청하나

서버 모드에서는 결과가 달라지는 동작만 요청을 보냅니다. **요청** 탭에서 확인할 수 있습니다.

| 동작 | 요청 |
|---|---|
| 필터, 검색, 정렬, 묶기, 페이지 이동 | 새 `TableRequest`를 보냅니다. |
| 그룹 펼치기 | `groupExpansion`을 넣어 그 그룹의 하위 행만 요청합니다. |
| 행 선택, 상세 펼치기, 행 작업 | 보내지 않습니다. 이미 받은 데이터를 씁니다. |

<a id="한-표에서-조회하고-선택하기"></a>
<a id="어떤-설정을-어디에-둘까"></a>

## 사용자가 바꾼 것을 어디에 남기나

| 남길 것 | 쓰는 기능 |
|---|---|
| 열 순서, 폭, 표시 여부, 페이지 크기 | [기억](../guides/presets-url.md#example-presets-url-remember). 다음에 열어도 그대로입니다. |
| ‘정산 대기’처럼 이름을 붙여 다시 쓸 조건 | [프리셋](../guides/presets-url.md#example-presets-url-save-apply) |
| 동료에게 보낼 지금 조건 | [공유 URL](../guides/presets-url.md#example-presets-url-url-sync) |
| 저장하기 전의 수량과 단가 | 앱의 상태. [클라이언트 편집](editing.md#example-editing-purchase-lines)처럼 화면에서 먼저 바꾸고, 문서를 저장할 때 서버로 보냅니다. |

<a id="구매-주문-화면-조립하기"></a>

## 구매 주문 화면에 더할 기능

구매 주문 화면을 만든다면 아래 예제를 함께 보세요. 예제마다 따로 만든 표라 조건과 선택은 이어지지 않습니다.

| 하려는 일 | 예제 |
|---|---|
| 책장이나 원두가 든 주문 찾기 | [자재 여러 개 선택](../guides/filters-structured.md#example-filters-structured-purchase-items) |
| 분류를 고르면 그 분류의 상품만 보이기 | [분류 → 상품](../guides/filters-cascade.md#example-filters-cascade-category-product) |
| 고른 날짜가 예정 기간이나 실제 기간에 든 주문 찾기 | [예정·실제 기간 비교](../guides/filters-structured.md#example-filters-structured-purchase-schedule) |
| 수량과 단가를 고치며 합계 확인하기 | [구매 상세 초안](editing.md#example-editing-purchase-lines) |

안내서: [메뉴 · 행 작업](../guides/menus.md) · [행 다루기](../guides/rows.md)
