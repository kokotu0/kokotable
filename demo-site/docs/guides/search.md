# 전역 검색

전역 검색은 검색창 하나로 여러 열을 한꺼번에 찾는 기능입니다. 따로 켜지 않아도 표 위에 검색창이 있습니다. 열 필터와 함께 쓰면 두 조건을 모두 만족하는 행만 남습니다.

<a id="1-켜기"></a>
<a id="검색-대상-열-고르기--searchin"></a>

## 검색할 열 정하기 — `searchIn`

아무것도 정하지 않으면 표에 있는 텍스트 열(`type: "text"`)을 모두 찾습니다. 다른 열을 찾으려면 `searchIn`에 적습니다.

```tsx
useKokoTable({
  getRows: fetchOrders,
  columns,
  searchIn: ["order_no", "customer.name", "memo"],   // 표에 없는 필드도 적을 수 있습니다
});
```

숫자나 날짜 열은 검색할 수 없습니다. `searchIn`에 넣거나 빈 배열을 넘기면 오류가 납니다.

<!-- example: search/fields -->

**해 볼 것**: 전역 검색에 `매장`을 입력하고 Enter를 누르세요. 채널 열은 표에 없지만 `searchIn`에 있어서 매장 주문이 나옵니다.

## 검색어를 비교하는 방법

- 검색어가 **들어 있기만 하면** 찾습니다.
- 띄어쓰기와 대소문자는 무시합니다. `한빛`으로 `한 빛 상사`를 찾을 수 있습니다.
- 검색어 전체를 하나로 봅니다. 두 단어를 적어도 나눠서 찾지 않습니다.

<a id="연결된-품목-찾기"></a>

주문 하나에 품목이 여러 개라면 `items.product.name`처럼 품목의 필드도 적을 수 있습니다. 품목 하나만 맞아도 그 주문이 나옵니다.

<a id="검색어는-언제-적용되나요"></a>

## 검색이 시작되는 때

표 옵션 `apply`에 따라 다릅니다. 열 필터와 같은 설정입니다.

| 사용자가 한 일 | `apply: "button"`(기본값) | `apply: "instant"` |
|---|---|---|
| 입력했습니다. | **검색** 버튼을 누를 때까지 기다립니다. 그동안 버튼이 강조됩니다. | 입력을 멈추고 0.3초 뒤에 찾습니다. |
| Enter를 눌렀습니다. | 바로 찾습니다. 아직 적용하지 않은 열 필터도 함께 적용합니다. | 바로 찾습니다. |

0.3초는 `<KokoProvider defaults={{ debounceMs: 500 }}>`처럼 바꿀 수 있습니다.

코드에서는 `table.search.set("매장")`으로 검색창의 글자를 바꾸고 `table.search.text`로 읽습니다. 적용 시점이 `"button"`이면 이어서 `table.apply()`를 호출해야 찾습니다. 처음부터 검색어를 넣어 두려면 `initial: { search: "매장" }`을 씁니다.

```tsx
table.search.set("매장");
table.apply();   // apply: "instant"인 표에는 필요 없습니다
```

<a id="검색창-끄기--놓을-곳--featuressearch--searchplacement"></a>
<a id="검색창을-툴바로-옮기기"></a>

## 검색창 위치 — `searchPlacement`

기본 위치는 필터 옆입니다. 필터를 접으면 검색창도 함께 접힙니다. 항상 보이게 하려면 표의 툴바로 옮기세요.

```tsx
<KokoTable table={table} searchPlacement="toolbar" />
```

<!-- example: search/auto-toolbar -->

**해 볼 것**: **검색어 위치**를 **검색 바**로 바꾸세요. 검색창이 표 툴바에서 필터 옆으로 옮겨 갑니다.

그 밖의 위치에 두려면 `TableRoot` 안에 `SearchField`를 직접 놓으세요([필터 구역 배치](filter-layout.md#자리-옮기기--tableroot)).

<a id="검색창-숨기기"></a>

## 검색창 숨기기 — `features.search`

```tsx
useKokoTable({ rows: ORDERS, columns, features: { search: false } });
```

검색창만 없어지고 검색 기능은 남습니다. `initial.search`나 주소, 프리셋에 있는 검색어는 그대로 적용됩니다.

<!-- example: search/hidden-field -->

**해 볼 것**: **처음 검색어**를 **온라인**으로 바꾸세요. 검색창이 없어도 온라인 주문만 나옵니다.

<a id="검색할-열-허용하기"></a>
<a id="실제-검색한-열-확인하기"></a>

## 서버 모드에서는

검색할 때 요청에 검색어(`globalFilter`)와 검색할 열(`globalFilterFields`)이 함께 들어갑니다. 서버는 그중 **검색을 허용한 열만** 찾습니다. 허용하지 않은 열은 오류 없이 빠지므로, 클라이언트 모드보다 결과가 적을 수 있습니다.

| 백엔드 | 찾을 열을 적는 곳 | 적지 않으면 |
|---|---|---|
| Python | 모델의 `Field(search=True)` 또는 `TableQuery`의 `search` | 조회할 수 있는 텍스트 열과 선택지 열 |
| Node | `globalSearch` | 공개한 텍스트 열과 선택지 열 |
| Java | `globalSearch` | 공개한 텍스트 열과 선택지 열. 글자를 돌려주는 계산 열도 찾습니다. |
| Rust | `global_search` | 공개한 텍스트 열과 선택지 열 |

찾을 열이 하나도 없으면 검색어를 무시하지 않고 0건을 돌려줍니다. 허용하지 않은 열만 `searchIn`에 적었을 때도 0건입니다.

Python에서 두 곳에 모두 적으면 `search`가 이깁니다. 모델에 표시하는 법은 [Python 백엔드](../server/README.md#모델에-표시하기)에 있습니다.

서버가 실제로 찾은 열은 응답의 `meta.globalFilterFields`에 있습니다. 요청과 다르면 개발 중에 브라우저 콘솔에 경고가 한 번 나옵니다.
