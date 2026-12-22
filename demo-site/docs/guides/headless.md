# 기본 HTML과 직접 조립하기

UI 라이브러리 없이 표를 그리거나, 표의 HTML을 앱에서 직접 쓰는 방법입니다. 둘 다 `kokotable/renderers/core`에서 가져옵니다.

| 하려는 일 | 쓰는 것 |
|---|---|
| 준비된 HTML 표를 놓고 필요한 곳만 바꾸기 | [`HtmlTable`](#기본-html-표--htmltable) |
| HTML을 전부 직접 쓰고 정렬, 필터, 페이지 상태만 가져오기 | [훅](#훅으로-그린-주문-표) |

MUI 같은 화면 키트를 쓰면서 일부만 바꾸려면 [어디까지 바꿀지 고르기](../customization.md#어디까지-바꿀지-고르기)를 먼저 보세요.

<a id="조각으로-직접-조립하기"></a>
<a id="기본-html-표와-입력기-교체"></a>

## 기본 HTML 표 — `HtmlTable`

표 객체를 넘기면 HTML 요소로 표를 그립니다. CSS 파일을 불러오지 않아도 됩니다.

```tsx no-check
import { HtmlTable } from "kokotable/renderers/core";

<HtmlTable table={table} caption="주문" />
```

<!-- example: headless/html -->

<a id="진행-중인-주문-찾기"></a>
<a id="앱-공통-스타일-적용하기"></a>
<a id="선택-상자로-바꾸기"></a>

**해 볼 것**

1. **상태**에 `진행`을 입력하세요. 진행 중인 주문만 남습니다.
2. **앱 공통 스타일**을 켜세요. 헤더가 짙은 초록색으로 바뀝니다.
3. **상태를 선택 상자로**를 켜세요. 입력칸이 선택 상자로 바뀌고 조건은 그대로 남습니다.

| | 기능 |
|---|---|
| 그리는 것 | 검색창, 필터, 정렬, 열 메뉴, 행 선택, 행 펼침, 편집, 그룹 펼침, 맨 아래 합계, 페이지 번호 |
| 그리지 않는 것 | 제목과 툴바, 그룹 표시줄, 열 표시 메뉴, 페이지 크기 선택, 선택 막대, 식 열 구역, 헤더를 끌어 열을 옮기거나 너비를 바꾸는 기능(순서는 열 메뉴에서 바꿉니다) |

그리지 않는 것까지 필요하면 `KokoTable`을 쓰세요. 렌더러를 넘기지 않은 `KokoTable`도 HTML 요소로 그립니다. 이때는 [표의 CSS](../install.md#css-불러오기)를 불러와야 합니다.

`HtmlTable`이 받는 속성입니다.

| 속성 | 뜻 |
|---|---|
| `table` | `useKokoTable`이 돌려준 표 객체 |
| `caption` | 표의 이름 |
| `styles` | 영역별 스타일([테마](../theming.md#styles)) |
| `components` · `renderer` | 바꿀 컴포넌트, 또는 그것을 담은 렌더러 |
| `filterInputs` · `filterKinds` | 필터 종류별 입력칸 |

HTML 표 여러 개에 같은 스타일을 주려면 `<RendererProvider styles={…}>`로 감싸세요. 표에 준 스타일과 겹칠 때의 순서는 [테마](../theming.md#합치는-규칙)에 있습니다.

<a id="부품-바꾸기"></a>
<a id="기본-부품을-상속해-렌더러-만들기"></a>

## 컴포넌트 바꾸기

입력칸이나 버튼을 앱의 것으로 바꾸려면 기본 렌더러(`htmlRenderer`)에 새 컴포넌트를 얹습니다. 아래 코드는 기본 입력칸을 그대로 쓰면서 상태 필터의 안내 문구만 바꿉니다.

```tsx check
import { defineRenderer, HtmlTable, htmlComponents, htmlRenderer, type RendererTextInputProps } from "kokotable/renderers/core";
import type { KokoTableInstance } from "kokotable";

function OrderInput(props: RendererTextInputProps) {
  const hint = props.columnId === "status" ? "진행 또는 취소" : props.placeholder;
  return <htmlComponents.TextInput {...props} placeholder={hint} />;
}

const orders = defineRenderer(htmlRenderer, { parts: { TextInput: OrderInput } });

export function Orders({ table }: { table: KokoTableInstance<object> }) {
  return <HtmlTable table={table} renderer={orders} />;
}
```

받은 `props`는 모두 넘기세요. 포커스와 키보드 동작이 그 안에 들어 있습니다. 렌더러를 처음부터 만드는 방법은 [렌더러 만들기](../customization.md#렌더러-만들기)에 있습니다.

<a id="입력기와-열-메뉴-교체하기"></a>

### 입력칸과 열 메뉴 바꾸기

모양만 바꿀 때는 `styles`를, 동작까지 바꿀 때는 `components`를 씁니다. 화면 키트를 쓰는 표에서도 같습니다.

| 바꿀 것 | 모양 | 컴포넌트 | 컴포넌트가 할 일 |
|---|---|---|---|
| 필터 입력칸 | `styles.filterInput` | `TextInput` | `value`를 보여 주고, 새 글자를 `onValueChange(text)`로 넘깁니다. |
| 셀 편집 입력칸 | `styles.editInput` | `EditInput` | 확정하면 `onCommit(value)`, 취소하면 `onCancel()`을 호출합니다. |
| 열 메뉴 | `styles.columnMenu` · `styles.menuItem` | `ColumnMenu` | `entries`를 그리고, 누른 항목의 `onSelect()`를 호출합니다. 닫을 때는 `close()`를 호출하고 `anchorElement?.focus()`로 포커스를 돌려줍니다. |

받은 `className`과 `style`을 실제 요소에 붙여야 `styles`가 적용됩니다.

<a id="스타일과-필터의-적용-순서"></a>
<a id="필터-입력기-고르기"></a>

### 필터 입력칸을 고르는 순서

필터 입력칸은 여러 곳에서 바꿀 수 있습니다. 위에서부터 찾아 처음 나온 것을 씁니다. 화면 키트를 쓰는 표에서도 같습니다.

1. 열의 `filter.render`: 그 열 하나만 바꿀 때
2. 앱의 `filterKinds[id].editor`: 직접 만든 [필터 종류](../extension-design.md#1-필터-kind)의 입력칸을 바꿀 때
3. 앱의 `filterInputs[variant]`: 날짜나 선택 상자처럼 한 종류의 입력칸을 모두 바꿀 때
4. 필터 종류를 만들 때 적은 `editor`
5. 기본 입력칸

여기서 ‘앱’은 `KokoProvider`, `RendererProvider`, 표의 속성을 말합니다.

### 피벗 결과 표시하기

피벗 결과를 HTML 표로 그리려면 `<HtmlPivot result={result} />`를 씁니다. `result`는 [`usePivot`](pivot.md#usepivot이-돌려주는-값)이 돌려줍니다. 스타일은 `pivotStyles`로 줍니다.

## 훅으로 그린 주문 표

HTML을 직접 쓰고 표의 상태와 이벤트 함수만 훅에서 가져옵니다. 훅은 색이나 여백을 정하지 않습니다.

```tsx no-check
const table = useKokoTable({ getRows: fetchOrders, columns });
const body = useTableBody({ table });          // 그릴 행과 상태(rows | empty | loading | error)
const page = usePagination({ table });         // 페이지 번호, 이전과 다음, 전체 건수
const search = useGlobalSearch({ table });     // 검색창의 값과 입력 함수

<input value={search.value} onChange={(e) => search.setValue(e.target.value)} onKeyDown={search.onKeyDown} />
<button type="button" onClick={page.next} disabled={!page.canNext}>›</button>
```

<!-- example: headless/plain -->

**해 볼 것**

1. **금액** 헤더를 두 번 누르세요. 금액이 큰 주문부터 보입니다.
2. **한 페이지에**에서 **4행**을 고르세요. 페이지 번호가 늘어납니다.

예제의 전체 코드는 **코드 보기**에 있습니다. 여기서 시작해 필요한 훅을 더하면 됩니다.

<a id="자리--훅"></a>

### 영역마다 쓰는 훅

| 화면의 부분 | 훅 | 얻는 것 |
|---|---|---|
| 검색창 | `useGlobalSearch` | `value`, `setValue`, `commit`, `clear` |
| 검색 버튼과 초기화 버튼 | `useSearchBar` | `apply`, `reset`, 아직 적용하지 않은 조건이 있는지 |
| 필터 목록 | `useFilterArea` | 그릴 필터와 배치 |
| 필터 입력칸 하나 | `useFilterInput` · `useCompactFilter` | 연산자와 값, 한 줄로 줄인 필터의 요약과 열고 닫기 |
| 본문 | `useTableBody` | `status.view`, `itemCount`, `getItem(i)`, 빈 결과 문구 |
| 오류 화면 | `useErrorState` | 제목, 원인, 다시 시도 버튼의 글자 |
| 열 헤더 | `useHeaderCell` · `useColumnMenu` | `content`, `sortDirection`, `sortHandlers`, 열 메뉴의 항목 |
| 행과 셀 | `useRow` · `useCell` · `useRowContextMenu` | 선택과 펼침, `rowProps`, 편집과 오류, 행 메뉴 |
| 선택 막대 | `useSelectionBar` | 선택한 개수, 모두 선택과 해제 |
| 그룹 표시줄 | `useGroupingBar` | 지금 그룹 기준, 더하기, 순서 바꾸기 |
| 페이지 이동 | `usePagination` | `items`, `totalText`, `setPage`, `setPageSize`, `prev`, `next` |
| 화면 전체 | `useTableScreen` | 켜진 기능, 간격, 본문과 페이지 이동에 넘길 값 |

받는 값과 돌려주는 값은 [kokotable/renderers/core API](../api-renderers-core.md)에 모두 있습니다.

<a id="자리-class"></a>

### CSS 클래스

훅이 돌려주는 `className`에는 `koko-row`처럼 영역을 나타내는 클래스가 들어 있습니다. 요소에 붙이면 화면 키트로 그린 표와 같은 CSS를 쓸 수 있습니다. 전체 이름은 [테마](../theming.md#자리-이름)에 있습니다.

```css
.koko-header-cell { font-weight: 600; }
.koko-row.koko-selected .koko-cell { background: #eff6ff; }
.koko-cell.koko-error { outline: 1px solid #dc2626; }
```

<a id="훅-셋--3층"></a>

### 표 없이 데이터 조회하기

카드나 차트에서 조회 결과만 필요하면 `kokotable/engine`의 `useTableSearch`(검색 조건)와 `useTableData`(조회)를 함께 씁니다. 사용법은 [kokotable/engine API](../api-engine.md)에 있습니다.

## 문구 · 기본값 — `KokoHeadlessProvider`

`KokoProvider`를 쓰는 앱에서는 훅도 그 문구와 기본값을 따릅니다. `kokotable/table`을 전혀 쓰지 않는 앱에서는 `KokoHeadlessProvider`로 정합니다.

```tsx no-check
import { EN_LABELS, KokoHeadlessProvider } from "kokotable/renderers/core";

<KokoHeadlessProvider labels={EN_LABELS} defaults={{ pageSize: 50 }}>
  <PlainOrders />
</KokoHeadlessProvider>
```

`labels`와 `defaults`에 적을 수 있는 값은 [`KokoProvider`](../customization.md#provider-로-덮어쓰기)와 같습니다. `locale` 속성은 없으므로 영어 문구는 위처럼 `EN_LABELS`를 넘깁니다.
