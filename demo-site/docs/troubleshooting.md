# 문제 해결

표가 예상과 다르게 동작할 때 증상으로 찾아보는 글입니다. 오류 문구가 보이면 문서 찾기(<kbd>/</kbd>)에 문구를 붙여 넣어도 됩니다.

<a id="표--행"></a>

## 표가 뜨지 않거나 느릴 때

<a id="데이터-연결-오류-해결하기"></a>
<a id="설정-저장-오류-해결하기"></a>

| 증상 | 원인과 해결 | 더 읽기 |
|---|---|---|
| 표는 나오는데 필터가 세로로 늘어서고 모양이 없습니다(MUI · Mantine · 기본 HTML). | CSS를 불러오지 않았습니다. 앱 시작 파일에 `import "kokotable/styles.css";`를 넣으세요. Mantine은 CSS가 하나 더 있습니다. | [CSS 불러오기](install.md#css-불러오기) |
| 표는 나오는데 모양이 없습니다(shadcn/ui · Tailwind CSS). | 앱의 빌드에 Tailwind CSS가 연결되지 않았습니다. Vite 앱은 `@tailwindcss/vite` 플러그인을 추가하세요. | [빌드에 연결하기](install.md#tailwind-빌드-연결하기) |
| 버튼과 입력칸이 고른 UI 라이브러리의 모양이 아닙니다. | `KokoProvider`가 없거나 `renderer`를 넘기지 않았습니다. 이때는 오류 없이 기본 HTML로 그립니다. | [시작하기](getting-started.md#화면에-표-띄우기) |
| 표가 느리고 셀이 계속 다시 그려집니다. | 컴포넌트 안에서 열을 매번 새로 만들고 있습니다. `columns`를 컴포넌트 밖으로 옮기거나 `useMemo`로 감싸세요. | [시작하기](getting-started.md) |
| “rows 와 getRows 는 둘 중 하나만 줍니다” | 두 옵션을 함께 넘겼습니다. 배열이면 `rows`, 서버 조회 함수면 `getRows` 하나만 넘기세요. | [클라이언트 · 서버 고르기](guides/data-modes.md) |
| “자료 칸이 없습니다” | ‘자료 칸’은 `rows`와 `getRows`를 말합니다. 둘 다 빠뜨렸습니다. 데이터를 받는 중이라면 `rows: undefined`를 넘기세요. | [클라이언트 · 서버 고르기](guides/data-modes.md) |
| “마운트된 뒤 자료 칸이 … 바뀌었습니다” | 표를 띄운 뒤 `rows`와 `getRows`를 서로 바꿨습니다. 컴포넌트에 다른 React `key`를 주어 새로 띄우세요. | [클라이언트 · 서버 고르기](guides/data-modes.md) |
| “getRows 는 … 함수여야 합니다” | 주소 문자열을 넘겼습니다. 그 주소로 요청하는 함수를 넘기세요. | [서버에 연결하기](guides/server-quickstart.md) |
| “remember 는 저장할 이름이 필요합니다” | 설정을 저장하려면 표에 이름이 있어야 합니다. `key: "orders"`처럼 적으세요. | [프리셋 · URL · 기억](guides/presets-url.md) |

## 조회

<a id="검색과-로딩-상태-확인하기"></a>
<a id="응답-상태와-오류-문구-확인하기"></a>

### 결과가 예상과 다를 때

| 증상 | 원인과 해결 | 더 읽기 |
|---|---|---|
| 필터에 값을 넣어도 결과가 그대로입니다. | 기본 설정에서는 **검색**을 눌러야 적용됩니다. 바로 적용하려면 `apply: "instant"`를 더하세요. | [필터 개요](guides/filters.md) |
| 데이터를 받는 동안 “데이터 없음”이 보입니다. | 받기 전에 빈 배열을 넘겼습니다. 받는 동안에는 `rows: undefined`를 넘기세요. | [클라이언트 모드](guides/client-mode.md) |
| 서버 모드에서 항상 “데이터 없음”이거나 페이지가 하나뿐입니다. | 응답의 형식이 다릅니다. `getRows`는 koko 백엔드의 응답(`{ data, meta }`)을 그대로 돌려주거나, 다른 서버라면 `{ rows, total }`로 바꿔 돌려주어야 합니다. | [서버 모드](guides/server-mode.md#getrows-결과) |
| 클라이언트 모드와 서버 모드의 결과가 다릅니다. | 문자열 정렬처럼 두 모드의 규칙이 다른 경우가 있습니다. | [클라이언트 / 서버 의미 일치](client-server-parity.md) |

<a id="서버에-연결할-수-없을-때"></a>
<a id="인증에-실패했을-때"></a>

### 요청이 실패할 때

브라우저 개발자 도구의 Network 탭에서 상태 코드를 먼저 확인하세요.

| 상태 | 원인과 해결 |
|---|---|
| `Failed to fetch` | 서버가 꺼져 있거나 주소가 틀렸습니다. 콘솔에 CORS 오류가 있으면 [개발 서버 프록시](guides/server-quickstart.md#프론트와-백엔드-잇기)를 설정하세요. |
| 401 | 로그인이 풀렸거나 인증 헤더가 빠졌습니다. `getRows`를 쓰면 [로그인 정보 보내기](guides/server-quickstart.md#로그인-정보-보내기)를, `options.endpoint`를 쓰면 [서버 요청에 인증 추가하기](customization.md#서버-요청에-인증-추가하기)를 보세요. |
| 404 | `getRows`가 호출하는 주소와 서버의 주소가 다릅니다. |
| 400 `허용되지 않은 컬럼 경로` | 서버가 허용하지 않은 필드(열)로 조회했습니다. 필드 이름의 철자를 확인하고, 맞다면 서버의 표 선언에 그 필드를 추가하세요. Python은 `TableQuery`의 `request` 모델입니다([조회할 수 있는 열](guides/server-quickstart.md#조회할-수-있는-열과-행-제한하기)). |

400인데 화면에 “데이터 없음”이나 일반 오류가 나오면 `getRows`가 상태 코드를 알려 주지 않은 것입니다. 실패한 응답은 `status`를 담아 던지세요.

```tsx no-check
if (!res.ok) throw Object.assign(new Error(await res.text()), { status: res.status });
```

<a id="400-오류가-난-열-찾기"></a>

어떤 필드가 문제인지 모르겠다면 요청 내용을 보세요. 아래 표에서 **금액** 헤더를 누르면 **요청** 탭의 `sorting[0].id`가 `"amount"`가 됩니다. 앱의 요청에서 같은 위치를 찾아 서버의 필드 이름과 비교하세요.

<!-- example: getting-started/basic -->

<a id="행-id와-선택-상태-확인하기"></a>

## 행 선택과 펼침

| 증상 | 원인과 해결 | 더 읽기 |
|---|---|---|
| 페이지를 넘기면 선택이 풀리거나 다른 행이 선택됩니다. 콘솔에 행 ID 경고가 나옵니다. | 행을 구별할 ID가 없습니다. 데이터에 `id`나 `idx` 필드를 넣거나 `rowId`로 고유한 값을 정하세요. | [행 다루기](guides/rows.md) |
| 한 행을 펼쳤는데 여러 행이 함께 펼쳐집니다. | 행 ID가 겹칩니다. `rowId`가 행마다 다른 값을 돌려주는지 확인하세요. | [행 다루기](guides/rows.md) |
| 행 안의 버튼을 누르면 행이 선택됩니다. | 클릭이 행에도 전달됩니다. 버튼에서 `event.stopPropagation()`을 호출하세요. | [행 다루기](guides/rows.md) |

<a id="필터-선택지와-검색창-확인하기"></a>
<a id="정렬-순서와-기준-확인하기"></a>

## 필터 · 정렬

| 증상 | 원인과 해결 | 더 읽기 |
|---|---|---|
| 필터에서 빈 값을 고를 수 없습니다. | 열에 `filter: { allowEmpty: true }`를 더하면 ‘(비어 있음)’이 나옵니다. | [필터 개요](guides/filters.md) |
| 위쪽 검색창에서 숫자나 날짜가 검색되지 않습니다. | 검색창은 텍스트 열만 찾습니다. 숫자와 날짜는 열 필터를 쓰세요. | [전역 검색](guides/search.md) |
| 필터 영역을 접으면 검색창도 사라집니다. | 검색창이 필터 영역 안에 있습니다. `<KokoTable searchPlacement="toolbar">`로 옮기세요. | [필터 구역 배치](guides/filter-layout.md) |
| 헤더를 눌러도 정렬되지 않습니다. | 열에 `sort: false`가 있거나 정렬할 수 없는 종류(`relation`, `linear`, `composite`, `display`)입니다. 표 전체에서 껐다면 `features.sort`를 확인하세요. | [정렬](guides/sorting.md) |
| 두 번째 열을 누르면 첫 번째 정렬이 사라집니다. | 두 번째 열의 ⋯에서 **정렬 추가**를 고르거나 Shift를 누른 채 누르세요. | [정렬](guides/sorting.md) |
| 서버 모드에서 `"10"`이 `"9"`보다 앞에 옵니다. | 데이터베이스의 열이 텍스트라서 글자로 비교했습니다. 숫자라면 데이터베이스 열의 타입을 숫자로 바꾸세요. 화면의 `type: "number"`는 서버의 정렬을 바꾸지 않습니다. | [정렬](guides/sorting.md) |

<a id="묶기--열"></a>
<a id="묶음과-집계-확인하기"></a>
<a id="숨긴-열과-식-열-찾기"></a>

## 그룹 · 열

| 증상 | 원인과 해결 | 더 읽기 |
|---|---|---|
| 열로 묶을 수 없습니다. | 표에 `features: { group: true }`, 묶을 열에 `group: true`가 모두 필요합니다. | [그룹핑](guides/grouping.md) |
| 묶은 뒤 페이지에 “12개 그룹”이라고 나옵니다. | 묶으면 그룹 단위로 페이지를 나눕니다. | [그룹핑](guides/grouping.md) |
| 그룹 줄에 합계가 나오지 않습니다. | 열에 `agg: "sum"`을 더하세요. | [집계와 합계 줄](guides/aggregation.md) |
| 숨긴 열이 계속 숨어 있습니다. | 저장된 열 설정이 남아 있습니다. 열 표시 메뉴에서 **기본값으로 초기화**를 누르세요. | [열 배치](guides/column-layout.md) |
| 식 열을 만들 수 없습니다. | 표에 `formulaColumns: true`가 필요합니다. 식에는 정의한 열만 쓸 수 있습니다. | [식 열](guides/formula-columns.md) |

<a id="칸-편집하기"></a>
<a id="내보내기-확인하기"></a>
<a id="화면-문구와-메뉴-확인하기"></a>

## 편집 · 내보내기 · 화면

| 증상 | 원인과 해결 | 더 읽기 |
|---|---|---|
| 셀이 편집되지 않습니다. | 열에 `edit: true`를 더하세요. 기본으로는 셀을 두 번 눌러야 편집이 시작됩니다. | [편집](guides/editing.md) |
| 고친 값이 화면에 남지 않습니다. | 클라이언트 모드에서는 고친 값이 든 **새 배열**을 `rows`에 넘기세요. 서버 모드에서는 저장한 뒤 `table.refetch()`를 호출하세요. | [편집](guides/editing.md) |
| 입력 오류가 다른 행에 표시됩니다. | `cellErrors`는 행 ID로 행을 찾습니다. `rowId`로 고유한 ID를 정하세요. | [편집](guides/editing.md) |
| CSV에 한 페이지만 들어 있습니다. | 현재 페이지의 행만 넘겼습니다. 전체는 `table.fetchAll()`로 받으세요. | [내보내기](guides/export.md) |
| 전체 내보내기만 400으로 실패합니다. | 서버의 최대 페이지 크기(`max_page_size`)를 넘었습니다. 상한을 올리거나 내보내기 전용 주소를 만드세요. | [내보내기](guides/export.md) |
| CSV의 상태가 이름이 아니라 코드로 나옵니다. | 화면에서만 이름을 그렸습니다. 열의 `options`에 이름을 적으면 화면과 CSV에 함께 적용됩니다. | [열 정의](column-definition.md) |
| 영어 화면에 한국어가 남아 있습니다. | 열 헤더와 선택지 이름은 앱에서 적은 글자입니다. 앱에서 번역하세요. 숫자 형식은 `defaults.locale`로 바꿉니다. 날짜는 언어와 관계없이 `2026-11-03`처럼 나옵니다. | [덮어쓰기와 확장](customization.md) |
| shadcn/ui나 Radix로 만든 창 안에서 표의 메뉴를 누르거나 검색어를 쓸 수 없고, Esc를 누르면 앱의 창이 닫힙니다. | 앱에 Radix가 두 버전 설치되어 서로를 모릅니다. [한 버전으로 맞추세요](#radix-한-버전으로-맞추기). | [설치와 의존성](install.md) |
| 창(Dialog, Modal, Drawer) 안에 둔 표의 메뉴가 창 뒤에 열립니다. | 그 창이 초점을 받지 못합니다. 창 요소에 `tabIndex={-1}`을 적으세요. | [변경 기록 1.7.1](../../CHANGELOG.md) |
| Mantine `Modal` 안의 표에서, 편집 창 위에 띄운 확인용 `Modal`이 보이지 않습니다. | 두 창의 층이 같습니다. 확인용 `Modal`에 `zIndex={201}`을 적으세요. | [변경 기록 1.7.1](../../CHANGELOG.md) |
| 우클릭하면 브라우저 메뉴가 나옵니다. | 그 위치에 표시할 메뉴 항목이 없습니다. | [메뉴 · 행 작업](guides/menus.md) |

### Radix 한 버전으로 맞추기

앱에 Radix가 두 버전 있는지 봅니다. 버전 번호가 둘 이상 나오면 두 벌입니다.

```bash
npm ls @radix-ui/react-dismissable-layer     # pnpm은 pnpm why @radix-ui/react-dismissable-layer
```

- **npm**: `npm dedupe`를 실행하세요. 그래도 둘이면 앱이 설치한 Radix를 올리세요. `npm i radix-ui@latest`이고, `@radix-ui/react-dialog`처럼 따로 설치했으면 `npm i @radix-ui/react-dialog@latest`입니다.
- **pnpm**: 앱이 쓰는 Radix를 올리세요. `pnpm update --latest radix-ui`입니다. `@radix-ui/react-dialog`처럼 따로 설치했으면 그 이름을 적으세요.

## 휴대폰

| 증상 | 원인과 해결 | 더 읽기 |
|---|---|---|
| 화면 전체가 작게 나옵니다. | 페이지에 `<meta name="viewport" content="width=device-width, initial-scale=1" />`이 없습니다. | [휴대폰 화면](guides/phone.md) |
| 고정한 열이 고정되지 않습니다. | 고정한 열이 넓어 나머지를 가릴 때는 표가 고정을 잠시 풉니다. 표가 넓어지면 다시 고정합니다. | [열 배치](guides/column-layout.md#고정) |
| 행을 길게 눌러도 메뉴가 나오지 않습니다. | 아이폰은 길게 누르기로 메뉴를 열지 않습니다. `rowActions`로 행 끝에 버튼을 두세요. | [행 다루기](guides/rows.md#행-작업--rowactions) |
| 헤더를 끌어도 열이 옮겨지지 않습니다. | 손가락으로는 끌 수 없습니다. 헤더의 ⋯에서 **왼쪽으로 이동**, **오른쪽으로 이동**을 고르세요. | [열 배치](guides/column-layout.md#순서) |
| 입력칸을 누르면 화면이 확대됩니다. | 앱의 CSS가 입력칸의 글자를 16px보다 작게 정했습니다. 아이폰은 이때 확대합니다. | [휴대폰 화면](guides/phone.md) |

<a id="그래도-안-풀리면"></a>

## 그래도 해결되지 않으면

문서 사이트의 예제에서 같은 조건을 만들어 **요청** 탭의 내용을 앱의 요청과 비교해 보세요. 요청이 같은데 응답이 다르면 서버 쪽 문제입니다.
