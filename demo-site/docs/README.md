# 개발 이유

<a id="문서-안내"></a>

KokoTable은 React용 표 라이브러리입니다. 열을 한 번 정의하면 필터, 정렬, 그룹핑, 피벗을 쓸 수 있습니다. 데이터를 브라우저에서 처리하든 서버에서 조회하든 같은 결과가 나옵니다.

## 왜 만들었나요?

> 가격이 5,000원 이상인 상품만 보여 주세요.

상품 목록을 이미 내려받았다면 `product.price >= 5000`으로 걸러낼 수 있습니다. 상품이 수백만 개라면 전부 내려받기보다 데이터베이스에서 `WHERE price >= 5000`으로 조회하는 편이 낫습니다. 그런데 같은 조건을 자바스크립트와 SQL로 두 번 만들면, 한쪽을 고칠 때마다 다른 쪽도 고쳐야 합니다.

<a id="조회-조건을-표의-상태로-관리합니다"></a>

KokoTable에서는 **조건을 한 번만 정의합니다.** 프런트엔드에는 열과 연산자를, 서버에는 조회할 필드와 관계를 적습니다. 사용자가 조건을 바꾸면 두 가지 중 하나로 처리됩니다.

- **브라우저에서 처리할 때**: 조건에 맞는 행을 배열에서 고릅니다.
- **서버에서 조회할 때**: 같은 조건을 `TableRequest`라는 형식으로 보내고, 서버가 SQL로 바꿔 조회합니다.

[두 방식의 결과 비교](guides/data-modes.md)

## 조건이 복잡해지면 어떻게 될까요?

조건이 늘어날수록 브라우저와 서버의 결과를 똑같이 맞추기 어렵습니다. 가격 범위의 양 끝을 포함할지, 가격이 비어 있으면 어떻게 할지도 양쪽에서 정해야 합니다. KokoTable은 이런 조건을 연산자로 제공합니다.

| 찾고 싶은 상품 | KokoTable에서 지정하는 조건 |
|---|---|
| 상품명에 달력은 있고 스탬프는 없는 상품 | `fuzzy`(검색식)에 `달력 ∧ ¬스탬프` |
| 상품명에 달력과 스탬프 중 하나라도 들어간 상품 | `fuzzy`에 `달력 ∨ 스탬프` |
| 가격이 4,000원 이상 5,000원 이하인 상품 | `betweenInclusive`에 `[4000, 5000]` |
| 가격이 4,000원 초과 5,000원 미만인 상품 | `between`에 `[4000, 5000]` |
| 가격이 4,000원 미만이거나 5,000원 초과인 상품 | `outsideRange`에 `[4000, 5000]` |
| 가격이 2,900원 이하인 상품 | `lessThanOrEqualTo`에 `2900` |

`∧`는 ‘그리고’, `∨`는 ‘또는’, `¬`는 ‘제외’입니다. 자세한 내용은 [텍스트 필터](guides/filters-text.md#example-filters-text-logic)와 [숫자 필터](guides/filters-number.md)에 있습니다.

## 고급 조회 기능

> 최근 30일 동안 같은 이어폰을 한 번에 5개 넘게 산 주문만 골라 주세요. 어느 판매 채널에서 주문이 가장 많고, 매출은 얼마나 되나요?

| 조회 단계 | KokoTable에서 할 일 |
|---|---|
| 기간 좁히기 | [상대 기간](guides/filters-date.md#example-filters-date-period)으로 최근 30일을 지정합니다. |
| 주문 안의 품목 찾기 | [관계 필터](guides/filters-structured.md#example-filters-structured-relation-items)로 상품명과 수량이 **같은 품목**에서 모두 맞는 주문을 찾습니다. |
| 채널별 집계 | [판매 채널별로 묶고](guides/grouping.md#example-grouping-nested) 주문 건수와 주문 금액 합계를 [집계](guides/aggregation.md#example-aggregation-sum-avg)합니다. |

여기서 매출은 **조건을 통과한 주문 전체의 금액**입니다. 이어폰과 케이블을 함께 샀다면 케이블 금액도 포함됩니다.

분기별 매출까지 비교하려면 [피벗](guides/pivot.md#example-pivot-channel-quarter)에서 채널을 행에, 분기를 열에 놓습니다. 평균 단가처럼 데이터에 없는 값은 [식 열](guides/formula-columns.md#example-formula-columns-basic)에 `{amount} / {quantity}`를 입력해 만듭니다.

## 품목 조건을 두 모드에서 비교하기

아래 예제는 **이어폰을 5개 넘게 산 주문**을 찾습니다. 이어폰 1개와 케이블 6개를 산 주문은 나오지 않습니다. 상품명과 수량이 같은 품목에서 함께 맞아야 하기 때문입니다.

1. **처음 품목 조건: 이어폰 5개 초과**를 켜세요.
2. 상단 **데모 설정**에서 **데이터 모드**를 클라이언트에서 서버로 바꾸세요. 첫 주문번호와 전체 건수가 그대로입니다.
3. 서버 모드에서 표 위의 **요청**, **SQL**, **응답** 탭을 차례로 여세요. 조건이 SQL로 바뀌는 과정이 보입니다.

<!-- example: filters-structured/relation-items -->

## 다음 문서 고르기

| 하려는 일 | 읽을 문서 |
|---|---|
| 처음 써 보기 | [시작하기](getting-started.md) → [내 데이터로 표 만들기](examples/own-data.md) → [기능 둘러보기](features.md) → [핵심 개념](concepts.md) |
| 서버에 연결하기 | [클라이언트 · 서버 고르기](guides/data-modes.md) → [서버에 연결하기](guides/server-quickstart.md) → [koko 백엔드와 계약](backend-contract.md) → [클라이언트 / 서버 의미 일치](client-server-parity.md) |
| 화면 키트 고르기 | [화면 고르기](guides/screens.md) → 고른 키트의 글 → [테마](theming.md) → [덮어쓰기와 확장](customization.md) |
| 이름과 옵션 찾기 | 문서 찾기(<kbd>/</kbd>) → [API 목록](api.md) |
