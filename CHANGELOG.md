# 변경 기록

깨지는 변경과 소비 앱이 손대야 하는 것만 적는다.

## 버전 번호의 뜻

1.5.2 부터 이 기준으로 올린다. 이미 낸 버전의 번호는 바꾸지 않고 거두지도 않는다.

| 올리는 자리 | 언제 | 앱이 할 일 |
|---|---|---|
| 수정 `1.5.1 → 1.5.2` | 잘못된 동작을 고칠 때만 | 없다 |
| 기능 `1.5 → 1.6` | 기능을 더하거나, 쓰던 화면의 모양이 눈에 띄게 달라질 때 | 코드는 그대로 돈다. 모양을 한 번 본다 |
| 큰 변경 `1 → 2` | 앱의 코드를 고쳐야 할 때 — 이름을 없애거나 바꿈, 타입이 바뀜, 결과가 달라지는 기본값 | 그 버전의 기록을 보고 고친다 |

- **큰 변경은 모아서 한 번에 낸다.** 할 수 있으면 기능 버전에서 새 이름을 먼저 내고 옛 이름에 `@deprecated` 를 단다.
- **예외는 보안이다.** 자료가 새는 구멍을 막느라 잘못 쓴 코드가 오류가 될 수 있다. 이때는 기능 버전으로도 내고, 그 버전 기록의 맨 위에 적는다.
- **화면 `kokotable` 과 네 서버는 번호가 같다.** 한쪽만 고쳐도 함께 오르고, 한쪽만 깨져도 큰 변경이다.
- **함께 쓸 수 있는지는 계약 번호가 정한다.** 요청 형식의 번호이고 위 번호와 따로 간다([백엔드 계약](demo-site/docs/backend-contract.md#버전--릴리스-번호와-계약-번호)). 전에 되던 요청을 서버가 받지 못하게 되면 큰 변경이고, 형식에 더하기만 하면 기능 버전이다. 기능 버전에서 계약 번호가 바뀌었으면 서버를 먼저 올린다.
- 1.5.1 까지는 이 기준이 없었다. 1.3.0 · 1.4.0 · 서버 1.5.0 은 기능 버전인데 깨지는 변경이 있으니, 그보다 앞선 버전에서 올릴 때는 아래 기록을 확인한다.

## 1.11.1 (2026-12-30) — 피벗에서 빈 관계를 한 그룹으로 집계

- 클라이언트 피벗에서 연결된 행이 없을 때와 연결된 행의 값이 `null`일 때를 서버처럼 한 그룹으로 묶습니다. 예를 들어 고객이 없는 주문과 고객 등급이 비어 있는 주문은 등급 축의 같은 칸에 합산됩니다. 글자 `"null"`과 `"undefined"`는 각각 따로 남습니다.

## 1.11.0 (2026-12-30) — 피벗 표시 형식과 결과 조건

- [피벗 설정](demo-site/docs/guides/pivot-panel.md)에서 묶는 기준은 그대로 두고 행과 열의 표시 이름, 날짜 표기, 금액 단위를 바꿀 수 있습니다. 값의 집계와 추가 계산, 숫자 서식을 따로 고릅니다.
- `conditions="panel"` 또는 `conditions="result"`와 `PivotView`의 `resultConditions`로 이름·순위·금액 조건을 한곳에서 편집합니다. 지정하지 않으면 기존 배치입니다.
- [서버 피벗](demo-site/docs/guides/pivot-server.md)에 앱이 선택한 표시 속성을 붙일 수 있습니다. `serverPivotPageFromLong`은 전체 집계에 조건과 순위를 적용한 뒤 [페이지](demo-site/docs/guides/pivot-pages.md)를 나눕니다.

## 1.10.0 (2026-12-29) — 페이지 크기 직접 입력

- **페이지당 행 수**와 **페이지당 그룹 수**에서 기존 후보를 검색하거나 1부터 1,000까지의 정수를 직접 입력해 Enter로 적용할 수 있습니다. `pageSizeOptions`는 자동완성 후보이며 입력 가능한 값의 제한 목록이 아닙니다. 서버에서 별도 상한을 쓰는 앱은 요청 검사를 유지하세요.

## 1.9.0 (2026-12-29) — 열 그룹 표시·숨김과 필터 이름

- **컬럼** 메뉴에서 그룹을 누르면 그 아래 열을 함께 숨기거나 다시 표시한다. 일부만 보이는 그룹을 누르면 모두 보인다. 숨김을 허용하지 않은 열은 바뀌지 않는다.
- 중첩 그룹에서 **이 그룹 숨기기**는 선택한 그룹에만 적용된다. 전에는 가장 바깥 그룹까지 숨겨졌다.
- 필터에 `분기별 / 1분기 / 수량`처럼 상위 헤더를 함께 표시한다. 직접 지정한 `filterLabel`은 그대로 쓴다. 필터 이름으로 입력란을 찾는 화면 시험은 새 이름을 사용한다.

## 1.8.2 (2026-12-28) — 좁은 칸의 합계가 잘리지 않음, 합계 줄의 맞춤

앱이 고칠 코드는 없다.

- **묶은 줄의 합계가 좁은 열에서 끝자리가 말없이 잘리지 않는다.** 전에는 “합계: 1,718”이 “합계:1,71”처럼 보여 다른 값으로 읽혔다. 이제 좁으면 이름(“합계”)을 빼고 숫자를 다 보인다. 숫자도 못 들어가면 …를 붙이고, 올려 두면 이름과 값이 모두 나온다. 칩으로 그리는 칸(`cell: { chip: true }`)도 잘리면 …를 붙인다.
- **합계 줄(`total`)의 값을 제 열과 같은 쪽에 맞춘다.** 전에는 숫자 열이 오른쪽 맞춤이어도 합계만 왼쪽에 있었다. `slotProps` 의 `footerCell` 로 정한 맞춤은 그대로 이긴다.
- 전체 화면으로 편 피벗에서 Esc 는 열린 메뉴부터 닫는다. 전에는 한 번에 전체 화면까지 풀렸다.
- 번호를 여러 개 넣는 숫자 필터의 테두리가 두 겹으로 그려지지 않는다.

## 1.8.1 (2026-12-27) — 묶은 서버 표의 `table.rows` 가 렌더마다 새로 만들어지지 않음

- 서버 모드로 묶은 표에서 `columns` 를 렌더마다 새로 만드는 앱도, 행이 그대로면 `table.rows` 가 같은 배열이다. 1.8.0 에서는 렌더마다 새 배열이라 `table.rows` 를 보는 `useEffect` 가 렌더마다 돌았다. 그 안에서 상태를 바꾸는 앱은 렌더가 끝나지 않을 수 있었다. `columns` 를 컴포넌트 밖에 두거나 `useMemo` 로 감싼 앱은 1.8.0 에서도 괜찮다.

## 1.8.0 (2026-12-27) — 피벗에서 한 갈래만 자세히 보기, 펼친 그룹 지키기, 숫자 단위는 적은 것만

- **피벗에서 한 갈래만 보려면 이름 옆의 돋보기(“자세히 보기”)를 누른다.** 전에는 이름 자체를 눌렀다. 이제 이름은 눌러도 바뀌지 않고, 화살표는 접고 펼치기만 한다. 앱이 고칠 코드는 없다. 피벗의 이름을 눌러 들어가는 앱의 화면 시험은 돋보기(`button[data-pivot-drill]`)를 누르게 바꾼다.
- **자세히 보는 갈래가 행 머리에 칩으로 보인다: “채널 [매장] › 고객 등급”.** 칩을 누르면 나온다. 전에는 “행 전체 › 매장”이 표 위에 따로 있고 행 머리는 “채널 › 고객 등급” 그대로였다.
- **열의 깊이 고르기가 표 위에서 표의 왼쪽 위 칸으로 들어갔다.** 비어 있던 칸이라 표가 한 줄 위로 올라온다. 머리글이 한 줄이면 행의 고르기와 한 칸에 위아래로 선다.
- 열 머리글은 모두 가운데에 맞춘다. 전에는 묶음(연도)은 왼쪽, 그 아래(월)는 오른쪽이었다. 숫자는 그대로 오른쪽이고, 넓은 묶음의 이름은 옆으로 넘겨도 보이는 자리의 가운데에 있다.
- 앱의 제목(`h3` · `h4`) 여백과 크기가 피벗 결과와 설정 패널의 제목을 밀지 않는다. 여백과 크기를 `!important` 로 정하므로, 이 제목의 모양을 앱의 CSS 로 바꾸던 곳은 듣지 않을 수 있다.
- 자세히 보는 동안의 깊이 고르기에는 그 아래 단계만 나온다. 고를 단계가 하나뿐이면 이름만 보인다.
- 피벗 설정 패널의 날짜 단위에서 “날짜”를 “연-월-일”(영어는 “Date”를 “Year-month-day”)로 바꾸고 “그대로”를 뺐다. 이 이름은 피벗의 머리글, 차트의 이름, 내보낸 CSV 의 열 이름에도 나온다. “그대로”는 시각이 있는 값을 초마다 갈랐다. 원래 값으로 저장해 둔 피벗은 그대로 열린다. 다시 고르게 하려면 그 필드의 `transforms` 에 `"none"` 을 적는다.
- **숫자 열의 묶는 단위(1만 · 10만 · 100만 · 1천만 · 1억)는 더 이상 저절로 나오지 않는다.** 그룹 설정의 “묶는 단위”와 피벗 설정 패널에는 열이 적은 단위만 나온다. 전처럼 고르게 하려면 그 열에 `group: { transforms: ["range_100k", "range_1m"] }` 를 적는다. 피벗 설정 패널에 `fields` 를 직접 주는 앱은 그 필드의 `transforms: ["none", "range_100k"]` 에 적는다. 날짜 단위는 그대로다. 이미 저장한 보기와 피벗은 그대로 열리고, 그 열에 다른 단위를 새로 적은 뒤에도 같다. `kokotable/engine` 의 `groupingTransformsFor("number")` 는 이제 빈 목록이다. 이름이 정해진 단위 전체는 `NUMBER_GROUPING_TRANSFORMS` 에 있다. (큰 변경이 아니라 기능 버전인 까닭: 앱의 코드는 그대로 돌고, 단위를 고르지 않은 숫자 열은 전에도 원래 값으로 묶여 기본 결과가 같다. 줄어든 것은 화면의 선택지다.)
- 숫자 열의 `group` 에 적은 단위가 피벗 설정 패널에도 나온다. 전에는 표에서만 읽었다. `range:5000` 처럼 직접 정한 간격은 피벗에 없다.
- **서버 모드에서 필터 · 정렬 · 쪽을 바꿔도 펼친 그룹이 접히지 않는다.** 전에는 조건이 바뀔 때마다 처음 상태로 돌아갔다. 이제 안의 행만 새 조건으로 다시 받는다. 받는 동안 앞의 행이 “받는 중” 표시와 함께 보이고 고를 수는 없다(`keepPreviousData: false` 면 보이지 않는다). 펼친 그룹마다 요청이 하나씩 나가고, “더 보기”로 늘린 그룹은 배치 크기씩 나눠 받는다. 동시에 4개까지고, 조건이 또 바뀌면 앞의 요청은 끊는다. **`getRows` 가 `signal` 을 `fetch` 에 넘기지 않으면** 앞의 요청이 끝날 때까지 새 요청이 기다린다. 묶는 열이나 단위를 바꾸면 전처럼 처음 상태로 돌아간다. 클라이언트 모드는 원래 펼침을 지켰다.
- 저장한 뒤 “더 보기”로 늘린 그룹을 다시 받을 때 늘린 만큼을 한 번에 달라고 해서, 서버의 `max_group_expansion_limit` 을 넘으면 그 그룹이 오류가 됐다. 이제 배치 크기씩 나눠 받는다.
- 펼친 그룹을 받는 사이에 저장하거나 행을 지웠을 때의 잘못을 고쳤다. 그 요청이 실패한 뒤 다시 시도하면 저장 전의 행이 남았고, 그사이 지워져 표에서 사라진 그룹의 행이 “모두 고르기”에 들어갔다. 화면을 숨겼다 다시 보이면(React `Activity`) 끊긴 요청이 오류로 남지 않고 다시 받는다.
- **열의 `cell` 이 묶지 않은 칸을 읽어도 그룹 이름이 비거나 틀리게 나오지 않는다.** `cell: ({ row }) => row.ram || "—"` 인 `ramGB` 열로 묶으면 모든 그룹이 “—” 였고, `row.customer.name` 처럼 없는 칸 아래를 읽으면 표 전체가 오류로 멈췄다. 이제 브라우저에서는 묶지 않은 칸을 읽은 이름이 값의 글자(`renderedValue`)로 보이고 개발 콘솔에 읽은 칸을 알린다. 묶은 값에 옆 칸의 배지를 덧붙이던 `cell` 도 그룹 이름에서는 글자만 보인다. 그룹 이름을 따로 그리려면 `contentProps.renderGroupValue` 를 쓴다.
- 화면 문구 `pivotDrill` 이 “눌러서 안으로”에서 “자세히 보기”로 바뀌고 `pivotDrillUp`(“자세히 보기 끝내기”)이 생겼다. 아이콘 `ZoomInIcon` 도 생겼다. 새 문구는 없어도 되므로 문구 묶음 전체를 만든 앱은 그대로 컴파일된다.

## 1.7.2 (2026-12-26) — 칸 편집을 끝낸 뒤의 초점, 목록의 Esc

- **칸을 고치다가 검색칸 · 필터 · 다른 칸을 누르면 누른 곳에 초점이 간다.** 전에는 초점이 고치던 칸으로 되돌아가 그다음에 친 글이 사라졌고, Tab 도 같은 칸에 머물렀다. 1.0.0 부터 1.7.1 까지 `edit: { mode: "cell" }` 로 두 번 또는 한 번 눌러 여는 표가 모두 그렇다. Enter 나 Escape 로 끝내거나 목록에서 고르면 전처럼 그 칸으로 돌아온다.
- 초점을 받지 않는 곳(페이지의 빈 곳, 머리글의 글자, 읽기 전용 칸)을 눌러 편집을 끝내도 이제 초점을 고치던 칸으로 되돌리지 않는다. 브라우저의 보통 동작이고, Tab 은 누른 자리에서 이어 간다.
- 컬럼 표시 메뉴처럼 목록이 있는 팝오버에서 항목을 마우스로 고른 뒤에도 Esc 로 닫힌다. 전에는 바깥을 눌러야만 닫혔다. 앱이 만든 편집기에 늘 펼쳐 둔 `role="listbox"` 가 있어도 편집 창이 Esc 로 닫힌다.
- 저장이 거부된 칸에 초점이나 마우스가 있어도 오류 표시가 보인다. 전에는 브라우저의 초점 테두리와 마우스를 올린 바탕색이 가렸다.

## 1.7.1 (2026-12-26) — 창 안에 둔 표의 메뉴

- **MUI `Dialog` · `Drawer` 와 Mantine `Modal` · `Drawer` 안에 둔 표의 메뉴 · 필터 목록 · 달력 · 편집 창이 그 창 위에 열린다.** 전에는 창 뒤에 열렸다. 창과 같은 `z-index` 를 쓰므로 더 위에 두는 알림은 가리지 않는다. 앱이 `.koko-portal` 에 직접 적은 `z-index` 는 그대로 이긴다.
- **앱의 창과 표가 같은 키트면 Esc 는 맨 위의 것만 닫는다.** Mantine `Modal` 안의 Mantine 표에서 메뉴를 닫으려고 누른 Esc 가 `Modal` 을 닫지 않는다.
- MUI 와 Mantine 의 편집 창에서 선택 목록을 연 채 Esc 를 누르면 목록만 닫힌다. 창 밖의 표에서도 그렇게 바뀐다.
- `z-index` 가 120보다 큰 머리글이나 창에 둔 표도 메뉴가 그 앞에 열린다.

**남은 한계.**

- Mantine `Modal` 안에 shadcn · Tailwind · MUI 키트의 표를 두면, 선택 목록에서 누른 Esc 가 `Modal` 도 닫는다. 전체 화면으로 편 피벗에서는 Esc 한 번에 메뉴가 닫히고 전체 화면도 풀린다.
- 표가 Mantine `Modal` 안에 있을 때, 우리 편집 창 위에 띄운 다른 `Modal`(저장 확인 등)은 편집 창 뒤에 가려진다. 그 `Modal` 에 `zIndex={201}` 을 적는다.
- 표를 둔 창이 초점을 받지 못하면 메뉴가 그 뒤에 열릴 수 있다. 우클릭 메뉴가 그렇고, Safari 에서는 더 많은 메뉴가 그렇다. 늘 열어 두는 MUI `Drawer` 나 직접 만든 창이면 그 요소에 `tabIndex={-1}` 을 적는다.
- shadcn/ui 창 안에서 메뉴를 누를 수 없으면 Radix 가 두 버전 설치된 것이다. [맞추는 법](demo-site/docs/troubleshooting.md#radix-한-버전으로-맞추기)

## 1.7.0 (2026-12-26) — MUI · Mantine 표가 앱 테마의 밝기를 따름

컴포넌트 코드는 고칠 것이 없다. 앱 CSS 로 메뉴나 표의 색을 바꿨으면 아래를 확인한다.

- **MUI 와 Mantine 표의 안은 페이지가 아니라 테마의 밝기로 그린다.** 전에는 앱 CSS 에 `color-scheme: light dark` 를 적고 OS 의 밝기가 테마와 다르면 필터의 글이 보이지 않았다. 밝은 MUI 표와 어두운 MUI 표를 한 페이지에 둘 수도 있다. `TableRoot` 로 따로 놓은 부품은 전과 같이 페이지의 밝기를 따른다. [안내](demo-site/docs/theming.md#색--css-변수)
- 표 안에서는 CSS 의 `color-scheme` 도 테마의 밝기가 된다. 셀에 앱이 쓴 `light-dark()` 색과 날짜 입력칸의 달력 아이콘이 테마를 따른다.
- MUI 표의 제목처럼 색을 적지 않은 글은 페이지의 글자색 대신 테마의 `text.primary` 다. `CssBaseline` 을 쓰는 앱은 전과 같다.
- **메뉴와 창도 표를 연 테마를 따른다.** MUI 에서는 바탕이 `background.paper`, 체크 상자와 테두리가 테마의 색이 된다. MUI 앱이 `:root` 에 적은 `--foreground` · `--primary` · `--muted` · `--border` 는 표 안에서처럼 메뉴에서도 쓰이지 않는다. `.koko-portal` 에 적은 색도 테마에 진다. `--popover` 와 `--accent` 는 전과 같이 앱의 색이 앞선다.
- **`--popover` 를 적은 앱은 `--popover-foreground` 도 함께 적는다.** 어두운 MUI 테마에서 `:root` 에 흰 `--popover` 와 `--foreground` 만 적으면 메뉴의 글이 흰 바탕에 흰색이 된다.
- **Mantine 은 페이지와 테마의 밝기가 다를 때 카드 · 메뉴 · 강조 색을 테마의 밝기로 다시 정한다.** 이때는 앱의 `--color-primary` · `--color-popover` · `--color-card` 가 쓰이지 않는다. 밝기가 같으면 전과 같이 앱의 색을 쓴다.
- CSS 로 페이지만 어둡게 칠하고 `MantineProvider` 는 밝게 둔 앱에서 표의 글과 도구 단추가 보인다. 전에는 페이지의 밝은 글자색이 밝은 칸에 그대로 쓰였다.
- Tailwind 키트의 편집 창에서 취소 단추와 초점을 받은 입력칸의 테두리가 검정 대신 표 안의 단추와 같은 색이 된다.
- 메뉴와 창을 감싸는 `.koko-portal` 과 내용 사이에 요소가 하나 늘었다. 앱 CSS 에 `.koko-portal > *` 처럼 바로 아래를 고르는 규칙이 있으면 `.koko-portal [data-slot]` 으로 바꾼다. `defineRenderer` 에 직접 만든 `Boundary` 를 준 앱은 전과 같다. 그 `Boundary` 는 메뉴와 창에 두르지 않는다.

**남은 한계.** 어두운 `MantineProvider` 안에 밝은 `MantineProvider` 를 넣어도 표는 어둡다. 어두운 MUI 표와 같은 페이지에 둔 shadcn · Tailwind 표도 어두워진다.

## 1.6.0 (2026-12-26) — 지운 행을 내보내던 Python 코드가 오류가 됨

**Python 서버를 쓰는 앱은 올리기 전에 고칠 곳이 있는지 확인한다.** 자료가 새는 구멍을 막는 변경이라 기능 버전이지만 오류가 될 수 있다. 1.5.2 까지는 아래 코드가 오류 없이 돌았고, `deleted` 로 표시해 지운 행이 응답에 섞였다.

- **표가 읽지 않은 관계를 행에서 꺼내면 몇 층 아래든 오류다.** `'OrderItem.options' is not available due to lazy='raise_on_sql'` 이라고 나온다. 전에는 표의 모델에 바로 연결된 관계만 오류였다. 라우트의 `TableResponse[…]` 에 표의 `response` 보다 깊은 관계를 적은 주소는 500 이 된다. 목록만이 아니라 하나만 연결된 관계도 같다. 읽지 않은 목록에 값을 넣거나 `append` 해도 오류다. 지운 행이 없던 앱도 오류가 난다.
- **표의 행을 들고 있는 동안에는 앱이 `session.get` 으로 가져온 같은 행도 그렇다.** 앱의 조회에 `options(selectinload(…))` 로 읽을 관계를 적는다.
- **모델의 관계에 적은 `lazy="selectin"` · `lazy="joined"` 목록도 `response` 에 없으면 오류다.** 전에는 두 단계 아래의 것이 지운 행까지 읽혔다.
- **`Records.get` 이 돌려준 행도 같다.** 줄과 그 아래의 줄, 하나만 연결된 행은 전과 같이 읽혀 있다. 하나만 연결된 행이 가진 목록(고객의 다른 주문)을 꺼내면 오류다.
- **`select` 의 `options(selectinload(Order.items))` 는 앱이 뜰 때 `ValueError` 다.** `response` 에 없는 목록이고 그 모델에 `deleted` 표시가 있을 때만 그렇다. `selectinload(Order.items.and_(…))` 처럼 앱이 조건을 적었으면 넘어간다. 조건이 삭제 표시와 상관없으면 지운 행이 나가니 직접 확인한다. `immediateload` 는 조건을 적어도 오류다.

고칠 때는 그 관계를 표의 `response` 에 적는다. 한 주소에서만 필요하면 `TableQuery` 를 하나 더 선언한다.

- 고칠 곳은 지금 쓰는 버전에서 [짧은 점검 코드](demo-site/docs/server/README.md#find-unread-relations)로 찾는다. 이 코드가 찾지 못하는 것은 따로 검색한다: `TableQuery` 의 `select` 에 적은 `options(`, 모델의 관계에 적은 `lazy=`.
- [오류 문구와 고치는 법](demo-site/docs/server/README.md#is-not-available-due-to-lazy)

**1.6.0 에서도 남아 있는 한계.** 모두 전 버전에도 있던 것이고, 앱이 직접 확인해야 한다.

- **세션을 닫은 뒤 표나 `Records.get` 의 행을 다른 세션의 `merge` 에 넘기면, 숨겨 둔 삭제된 줄이 데이터베이스에서 정말로 지워진다.** 저장은 `Records` 의 `patch` 나 `update` 로 한다. [안내](demo-site/docs/server/README.md#merge)
- 조회한 뒤 `commit` · `expire_all` · `refresh` 하고 행을 돌려주면 오류 없이 지운 행이 나간다. 위의 점검 코드에는 `commit` 한 주소가 나온다. [안내](demo-site/docs/server/README.md#조회한-행을-돌려주기-전에-commit하지-않기)
- 같은 세션에서 앱이 먼저 읽어 둔 행의 읽지 않은 목록은 오류 없이 지운 행까지 나간다. 그 목록을 `response` 에 적으면 빠진다. [안내](demo-site/docs/server/README.md#unread-without-error)
- SQLAlchemy 2.0 에서는 하나만 연결된 행이 `None` 으로 나올 때가 있다. 2.1.10 은 바르다. 필요한 최소 버전은 2.0.36 그대로다. [안내](demo-site/docs/server/README.md#sqlalchemy-20-single-link)

화면과 Node · Rust · Java 서버는 번호만 올랐다. 계약 번호는 `0.102.0` 그대로다.

## 1.5.2 (2026-12-26) — 지운 행을 내보내던 Python 안내 고침 · MUI 필터의 단추

**Python 서버를 쓰는 앱은 아래 세 가지를 적었는지 확인한다.** `deleted` 로 표시해 지운 행이 응답에 들어간다. 1.5.2 에서 생긴 것이 아니라 지금까지 낸 모든 버전이 그렇다. 1.5.1 까지의 안내가 첫째 방법을 권하고 있었다.

- 품목 같은 **목록**을 표의 `select` 에 적었다: `TableQuery(select(Order).options(selectinload(Order.items)))`. 고객처럼 하나만 연결된 관계는 괜찮다.
- 라우트의 `TableResponse[…]` 에 표의 `response` 에 없는, 두 단계 아래의 목록을 적었다: 주문 → 품목 → 옵션.
- 조회한 뒤 같은 세션에서 `commit` 하고 그 행을 돌려준다. `response` 에 적은 목록도 같고, `Records.get` 이 돌려준 행도 같다.

첫째와 둘째는 그 목록을 `response` 에 적은 `TableQuery` 를 하나 더 선언해 바꾼다. 그러면 지운 행이 빠지고 쿼리도 관계마다 하나다. [안내](demo-site/docs/server/README.md#한-주소에서만-다르게-하기)

셋째는 먼저 `commit` 하고 나서 조회한다. 순서를 바꿀 수 없으면 `commit` 전에 응답 모델로 바꾸거나 세션을 `expire_on_commit=False` 로 연다. [안내](demo-site/docs/server/README.md#조회한-행을-돌려주기-전에-commit하지-않기) (이 셋째는 1.5.2 를 낸 뒤에 적었다.)

바뀐 것:

- **MUI 의 관계 필터와 선형 필터, 한 줄로 접은 필터에서 글이 단추 밑으로 들어가지 않는다.** 1.5.1 은 글자 필터만 고쳤다. 이 칸에 `padding-right` 를 준 CSS 는 지워도 된다.
- **shadcn · Tailwind 에서 페이지의 일부만 `.dark` 로 어둡게 할 때 적을 변수에 `--color-border` 와 `--color-input` 을 더했다.** 빠지면 입력칸이 회색이 되고 안내 글이 흐리다. 안내만 바뀌었다. [안내](demo-site/docs/theming.md#색--css-변수)
- **Mantine 과 MUI 앱의 CSS 에 `color-scheme` 을 적는다면 테마와 같은 밝기로 적으라는 안내를 더했다.** 테마를 밝거나 어둡게 정해 두고 `color-scheme: light dark` 를 적으면, OS 의 밝기가 다를 때 필터의 글이 보이지 않는다. [안내](demo-site/docs/guides/mantine.md)
- 버전 번호를 올리는 기준을 위에 적었다.

## 1.5.1 (2026-12-26) — 배포용 빌드에서 메뉴가 비치지 않음 · MUI 검색 칸

TypeScript 코드는 고칠 것이 없다. 서버는 번호만 올랐다.

**어두운 shadcn · Tailwind 앱은 올리기 전에 확인한다.** 아래 두 경우는 배포용 빌드에서 글이 읽히지 않게 된다. 전에는 표의 바탕이 투명해서 읽혔다.

- `color-scheme` 을 스크립트로 넣은 스타일 시트나 Tailwind 의 `theme` 층보다 앞선 층에만 적은 앱은 흰 바탕에 흰 글이 된다. 앱 CSS 파일의 층 밖이나 `base` 층에 `:root { color-scheme: dark; }` 를 적는다.
- 페이지의 일부만 `.dark` 로 어둡게 하는 앱은 필터의 이름과 고른 값이 흐려진다. `dark` class 를 `<html>` 로 옮기거나, `.dark` 에 `color-scheme: dark` 와 `--color-background` · `--color-foreground` · `--color-secondary` · `--color-muted-foreground` 를 함께 적는다. `--background` 처럼 `color` 가 없는 이름은 `<html>` 에 적을 때만 듣는다. [안내](demo-site/docs/theming.md#색--css-변수)

바뀐 것:

- **배포용으로 빌드한 앱에서 필터 목록과 메뉴의 배경이 비치지 않고, 테두리와 체크 상자에 두 색이 섞이지 않는다.** Vite 와 Tailwind 가 쓰는 Lightning CSS 가 표의 `light-dark()` 색을 옛 브라우저용으로 바꾸면서, 앱 CSS 에 `color-scheme` 이 없으면 두 색을 함께 남겼다. 네 키트 모두 그랬고, 개발 서버에서는 보이지 않는다. 1.5.0 까지는 앱 CSS 에 `:root { color-scheme: light; }`(어두운 앱은 `dark`)를 적으면 된다. 메뉴에 흰 배경을 따로 준 CSS 는 지워도 된다.
- **밝기는 앱 CSS 의 `color-scheme` · `<meta name="color-scheme">` · 요소의 `style` · Mantine 과 MUI 의 테마에서 읽고, 없으면 밝은 색으로 그린다.** [안내](demo-site/docs/theming.md#색--css-변수)
- **어두운 MUI 테마에서 메뉴와 창이 어둡게 나오고 오류 칸에 표시가 보인다.** MUI 테마가 어두우면 표가 떠 있는 동안 Lightning CSS 의 두 변수를 페이지 전체에 어두운 쪽으로 둔다. 그래서 배포용 빌드에서는 앱이 직접 쓴 `light-dark()` 색도 함께 어두워진다. 앱 CSS 의 층 밖에 적은 `color-scheme` 은 이것을 이긴다. `:root { color-scheme: light; }` 를 적어 둔 어두운 앱은 메뉴가 1.5.0 처럼 흰색이니 지우거나 `dark` 로 바꾼다. 표 없이 `FilterArea` 만 놓은 페이지에는 닿지 않으므로, 그런 페이지가 있으면 `:root { color-scheme: dark; }` 를 적는다. 밝은 MUI 표와 어두운 MUI 표를 한 페이지에 함께 두면 밝은 표의 필터 구역이 검은 바탕에 어두운 글이 된다. 피할 방법이 아직 없으니, 그런 페이지가 있으면 올리지 않는다.
- **MUI 의 전체 검색 칸에서 돋보기가 글자를 덮지 않고, 글자 필터의 글이 + 단추 밑으로 들어가지 않는다.** 검색 칸에 `padding-left` 를 준 CSS 는 지워도 된다. 구조화 필터와 관계 필터는 1.5.0 과 같다.
- **MUI 의 필터에서 선택 칸도 다른 칸처럼 상자로 그린다.** 전에는 선택 칸만 밑줄이었다. 모두 밑줄로 두려면 `<KokoProvider defaults={{ filterInput: { variant: "standard" } }}>` 로 적는다. 전에는 MUI 의 입력칸이 이 설정을 따르지 않았다. [안내](demo-site/docs/theming.md)
- **shadcn · Tailwind 에서 색을 적지 않은 테두리가 `--border` 의 색을 따른다.** 표 바깥 테두리가 글자색(검정)이었다. 표 안에서 색 없이 테두리만 적은 앱의 요소도 같다.

## 1.5.0 (2026-12-26) — 서버와 번호를 맞춤

화면 `kokotable` 은 동작이 바뀌지 않았다. 앱이 손댈 것은 없다. 계약 번호도 `0.102.0` 그대로라 서버 1.4.0 과 함께 쓸 수 있다.

## 서버 1.5.0 (2026-12-26) — Python 의 행 범위가 말없이 풀리지 않음

**깨지는 변경이 있다.** Python 서버를 쓰는 앱은 올리는 것이 좋다. 1.4.0 까지는 잘못 적은 행 범위가 오류 없이 모든 행을 내보냈다. Node · Rust · Java 는 번호만 올랐다.

- **깨짐: Python 의 행 범위가 이어지지 않은 테이블을 보면 `ValueError` 다.** 주문 표에 `where=Customer.name == "김하늘"` 을 넘기면 그런 고객이 있기만 해도 모든 주문이 나갔다. 목록 · 건수 · 그룹 · 피벗 · `select` · `Records` 가 모두 그랬고, `Order.lines.any(Customer.name == "김하늘")` 처럼 안쪽에 적은 것도 같다. `Order.customer.has(Customer.name == "김하늘")` 로 적거나 `Order.customer_idx == Customer.idx` 를 함께 적는다. `!=` 는 잇는 조건으로 치지 않는다. `any(...)` 나 `in_(select(...))` 안의 `or_` 는 갈래마다 이어야 한다. 한 갈래에서만 이었으면 전에 맞게 나오던 조건도 오류이므로, 그 갈래를 `OrderItem.product.has(...)` 처럼 관계로 적는다. `TableQuery(select(Order).where(...))` 에 적은 조건은 선언할 때 오류가 나므로 앱이 뜨지 않을 수 있다. `text()` 와 주문에 잇지 않은 `exists()` 는 찾아내지 못한다. 1.4.0 을 쓰는 동안에는 서버 로그의 SQLAlchemy 경고 `SELECT statement has a cartesian product` 가 그런 조건의 단서다. [안내](demo-site/docs/guides/row-scope.md#연결된-테이블의-열로-정하기)
- **Python 에서 건수만 고른 `select` 가 지운 행을 세지 않는다.** `TableQuery(select(func.count().label("n")).where(Order.amount > 0))` 처럼 고른 열에 모델의 열이 없으면 지운 주문까지 셌다. `select_from(Order)` 도 같다. 지운 행까지 세려면 `with_deleted=True` 를 넘긴다. `select_from(Order.__table__)` 처럼 테이블을 직접 읽는 것은 전과 같다.

## 1.4.0 (2026-12-25) — 편집 · 선택이 다른 기록으로 새지 않음 · 틀리지 않는 합계

**깨지는 변경이 있다.** 아래에 "깨짐" 으로 적은 합계의 타입이다. 행 id 가 없는 표는 편집과 선택이 전보다 자주 풀리니 `rowId` 를 적는다.
계약 번호는 `0.102.0` 그대로라 서버 0.103.0 과도 함께 쓸 수 있다. 다만 관계 조건의 `startsWith` · `endsWith` · `empty` · `notEmpty` 는 서버 1.4.0 부터 된다.

- **앱이 `PERIODS` 에 더한 기간도 날짜 필터에 이름이 보인다.** `labels.ui.periodNames` 에 이름을 적는다. 전에는 그 기간으로 거르고 있어도 '전체 기간' 으로 보였다. 적용한 조건의 기간도 `thisMonth` 대신 '이번 달' 로 보인다. [안내](demo-site/docs/guides/filters-date.md)
- **접거나 거른 행을 빼고 `rows` 를 넘기는 표도 선택을 지킬 수 있다.** `select: { exists: (id) => 전체.has(id) }` 를 적으면 `rows` 에서 빠졌어도 아직 있는 행은 선택에 남고, 정말 없어진 행만 풀린다. `select` 를 끈 동안에는 `rows` 에서 빠진 행도 풀지 않는다. 적지 않으면 전처럼 `rows` 에서 빠진 행이 풀린다. [안내](demo-site/docs/guides/rows.md)
- **늘 열려 있는 숫자 · 날짜 입력칸(`activate: "always"`)에 읽을 수 없는 글(`1-2`, 덜 채운 날짜)을 두고 벗어나면 마지막에 저장한 값이 다시 보인다.** 전에는 그 글이 남아, 앱이 저장하는 값과 화면이 달랐다. 값이 밖에서 바뀌면 그 글과 빨간 테두리도 함께 사라진다. 일시 칸은 덜 채운 쪽만 되돌리고 온전히 친 쪽은 저장한다. 두 번 눌러 여는 칸 · 행 편집 · 편집 창은 전처럼 글을 남기고 알린다. [안내](demo-site/docs/guides/editing.md)
- **저장이 끝나기 전에 같은 셀에 이어서 친 글이 지워지지 않는다.** `onCommit` 이 Promise 를 돌려주는 표에서, 앞 저장이 끝나며 셀의 값이 바뀌면 그사이 친 글을 덮었다. 이제 친 글이 남고 셀을 벗어날 때 저장된다. 이어서 친 것이 없으면 전처럼 앱의 값을 보인다. [안내](demo-site/docs/guides/editing.md)
- **행 id 가 없는 표에서 한 칸을 저장한 뒤 다음 칸에 치던 글이 다른 기록에 저장되지 않는다.** 저장한 칸 말고 다른 칸까지 바뀌어 오면 다른 기록으로 보고 편집을 닫는다. 저장할 때마다 서버가 고친 시각이나 `version` 을 바꿔 주는 표도, 저장한 값을 빈칸 · 숫자 꼴 말고 다른 모양으로 다듬어 돌려주는 표도 닫힌다. `rowId` 를 적으면 이어진다.
- **행 편집 중에 다른 사람이 같은 셀을 먼저 바꾸면 `onSave` 가 고치기 시작할 때의 행을 받는다.** 전에는 표가 다시 읽은 새 `version` 이 함께 나가 409 없이 그 사람의 값을 덮어썼다. 치던 값은 그대로 남고, 다른 셀만 바뀌었으면 전처럼 새 행을 받는다. 저장을 기다리는 동안 더 고친 셀도 같다. [안내](demo-site/docs/guides/editing.md#서버에-저장하기)
- **행 id 가 없는 표에서 정렬하거나 거르거나 다시 조회해도 고르지 않은 행이 일괄 작업에 들어가지 않는다.** 고른 자리의 내용이 달라지면 그 선택을 푼다. 고른 행을 고쳐 저장해도 풀린다. 전에는 B 를 고르고 정렬하면 그 자리에 온 A 가 골라졌다. 자료에 `id` · `idx` 나 표 옵션 `rowId` 가 있으면 전처럼 선택이 남는다. 순번을 돌려주는 `rowId`(`(_, i) => String(i)`)는 없는 것과 같다. [안내](demo-site/docs/guides/rows.md#행-id--rowid)
- **여러 그룹에 함께 나오는 행을 고르면 일괄 작업과 내보내기가 그 행을 한 번만 받는다.** 전에는 의자와 책상 그룹을 모두 펼치고 1번 주문을 고르면 1번이 두 번 들어갔다.
- **`reduce: "sum"` 이 오차 없이 더한다.** `"0.10" + "0.20" - "0.30"` 이 0 이고, 2^53 을 넘는 `bigint` 와 글자 숫자도 적힌 자리를 지킨다. 필드가 글자나 `bigint` 면 number 로 나타낼 수 없는 합계는 글자로 오므로, 그런 열의 `cell` · `render` 가 받는 `value` 의 타입이 `number | string` 이 된다. 필드가 `number` 뿐이면 그대로 `number` 다. [안내](demo-site/docs/guides/computed-columns.md#목록의-값을-하나로-줄이기--reduce)
- **깨짐: 그룹과 합계 줄의 합계 · 최소 · 최대가 적힌 자리를 지키고, number 로 나타낼 수 없으면 글자로 온다.** `"9007199254740993"` 과 `"-9007199254740992"` 의 합계가 0 이 아니라 1 이고, 칸 · 그룹 줄 · 합계 줄 · 내보내기의 글자도 끝자리까지 같다. `pageTotal` 의 답과 `footerTotal` 의 `format` 이 받는 값의 타입이 `number | string` 이 된다. 평균과 피벗은 전처럼 number 로 셈한다. [안내](demo-site/docs/guides/aggregation.md)
- **관계 조건에 `startsWith` · `endsWith` · `empty` · `notEmpty` 를 쓸 수 있고, 링크와 프리셋에도 남는다.** 전에는 이 조건이 담긴 관계 필터를 링크 · 프리셋에서 읽을 때 말없이 버려 행이 더 많이 보였다. 글자 필드의 조건 창에도 넷이 나온다. 넷 중 일부만 보이려면 `operators` 를 적는다. 서버도 1.4.0 이어야 한다. [안내](demo-site/docs/guides/filters-structured.md#필드별-연산자-지정하기)
- **클라이언트 모드의 `empty` 가 서버와 같은 행을 찾는다.** 값이 숫자 `0` 이면 `false` 처럼 값이 있는 행을 찾고, 탭이나 줄바꿈만 든 칸은 비어 있지 않은 것으로 본다. 전에는 두 모드의 답이 달랐다. [안내](demo-site/docs/guides/filters-text.md)

## 서버 1.4.0 (2026-12-25) — 네 백엔드 함께

**깨지는 변경이 있다.** Python 의 `Records` 를 쓰는 앱과 삭제 열에 부분 인덱스를 둔 앱이 손댄다.
**서버의 번호를 화면 `kokotable` 과 같게 맞췄다.** 0.103.0 다음이 1.4.0 이고, 앞으로도 같은 번호로 함께 낸다. 태그도 하나라 Python 은 `server-v…` 대신 `v1.4.0` 으로 받는다. 계약 번호는 `0.102.0` 그대로다.

- **깨짐: Python 의 `Records` 가 판을 모델의 표시로 안다.** `Records(Order, version="version")` 를 `Records(Order)` 로 바꾸고 모델의 열을 `version: int = Field(default=1, version=True)` 로 적는다. 그대로 두면 `TypeError` 다. 열이 비울 수 있거나 기본값이 없으면 만들 때 `ValueError` 다. 표시가 달린 줄은 문서를 거쳐 고쳐도 판이 오른다. [안내](demo-site/docs/guides/records.md#모델)
- **깨짐: Python 의 `Records` 가 저장한 뒤에도 `where` 를 본다.** 저장해서 `where` 를 벗어나는 값은 403 이다. 전에는 입력 모델에 회사 번호가 있으면 주문을 남의 회사로 옮길 수 있었다. `where=Order.status == "대기"` 처럼 바꿀 값으로 거르던 앱은 그 확인을 [업무 규칙](demo-site/docs/guides/records.md#업무-규칙-더하기)으로 옮긴다. 조건이 있으면 저장마다 조회가 하나 는다.
- **Python 의 `Records` 가 거절한 쓰기는 하나도 남지 않는다.** 전에는 앱이 409 를 잡고 `commit` 하면 거절한 값이 저장될 수 있었다. 이제 쓰기마다 세이브포인트로 감싸 DB 와 세션에서 함께 되돌린다. 앱이 그 앞에 한 일은 남고, 같은 세션으로 이어서 저장할 수 있다. SQLite 는 `commit` 할 때까지 데이터베이스 전체를 잠그고, 거절했으면 바로 푼다. SQLAlchemy 의 `after_commit` 이벤트가 이 세이브포인트마다도 불리므로, 거기서 메일을 보내던 앱은 [걸러야 한다](demo-site/docs/guides/records.md#주소).
- **깨짐: Python 의 `Records` 가 되돌릴 수 없는 SQLite 연결에서 저장하지 않는다.** 앱의 `session.begin_nested()` 안에서 저장하던 앱은 그것을 빼거나 `connect_args={"autocommit": False}` 로 연결하고, `"autocommit": True` 로 연결하던 앱은 그것을 뺀다. 그대로 두면 `ValueError` 다. 앞의 것은 `rollback` 해도 저장이 남았고, 뒤의 것은 `commit` 해도 저장되지 않은 채 파일이 잠겼다. PostgreSQL 은 그대로다. [안내](demo-site/docs/guides/records.md#sqlite를-쓸-때)
- **Python 의 `Records.create` 가 서버가 정하는 값을 따로 받는다.** `records.create(session, data, tenant_idx=tenant)` 로 적는다. 입력 모델에 그 칸을 더한 모델을 하나 더 만들지 않아도 된다. `where` 도 받는다.
- **깨짐: Python 의 `Records` 는 SQLite 에서 삭제 표시가 없는 행을 지울 때 번호를 다시 쓰지 않는 테이블을 요구한다.** SQLite 는 지운 번호를 새 행에 다시 줘서, 지운 줄을 고치려던 늦은 요청이 새 줄을 고쳤다. 모델에 `__table_args__ = {"sqlite_autoincrement": True}` 를 적고 테이블을 다시 만들거나 삭제 표시를 단다. 적지 않으면 지울 때 `ValueError` 다. PostgreSQL 과 UUID · 직접 정하는 번호는 그대로다. [안내](demo-site/docs/guides/records.md#삭제와-되돌리기)
- **깨짐: `kokotable_server.serialize` 의 `row_to_dict` · `rows_to_dicts` 를 지웠다.** 그대로 두면 `ImportError` 다. 표의 응답은 `response_to_json(result)["data"]` 로, 행 하나는 `row.model_dump(mode="json")` 으로 바꾼다. 응답 모델의 칸만 내보내려면 `OrderRow.model_validate(row, from_attributes=True).model_dump(mode="json")` 이다.
- **Python 의 `Records.update` 가 이미 지운 줄의 판을 올리지 않는다.** 전에는 같은 요청을 보낼 때마다 지운 줄의 `version` 이 올랐다.
- **Python 에서 열만 고른 `select` 가 목록을 `outerjoin` 하면 지운 줄이 합계에 들어가지 않는다.** 전에는 `join` 만 지운 줄을 뺐다. 조인을 묶어 거는 `A LEFT JOIN (B JOIN C)` 도 같다. 줄이 남지 않은 행은 그대로 나온다.
- **Python 의 `Records.create` 에 빈 값(`null`)을 보낸 칸은 비어 있다.** 전에는 비울 수 있고 기본값이 있는 칸에 `null` 을 보내면 기본값이 들어갔다. 보내지 않은 칸에는 전처럼 기본값이 들어간다. 새로 넣는 줄도 같다.
- **Node · Rust · Java 도 삭제 열이 빈(`NULL`) 행을 지우지 않은 행으로 본다.** Python 은 이미 그랬고, 나머지 셋은 그 행을 목록 · 건수 · 합계 · 하위 목록에서 뺐다. 삭제 열이 거짓인 행만 담은 부분 인덱스(`WHERE NOT deleted`)를 쓰던 앱은 `WHERE deleted IS NOT TRUE` 로 다시 만든다.
- **네 서버가 하나만 연결된 관계(`customer`)의 `hasAny` 에 같은 답을 낸다.** Node 와 Java 는 "고객의 지역이 비었다" 에 고객이 아예 없는 행도 넣었다. 이제 연결된 행이 있어야 맞는다.
- **Python 이 SQLite 에 초까지만 적힌 시각(`2025-01-02 10:00:00`)이나 소수를 짧게 적은 시각(`10:00:00.500`)도 같은 시각으로 거른다.** 다른 프로그램이 넣은 행이 "같다" 와 그 날의 자정에서 빠지고 "보다 앞" 에는 들어갔다. 열 필터 · 목록 · 관계 조건 · 펼친 그룹이 모두 그렇다. PostgreSQL 의 답은 그대로다.
- **Node 의 묶음과 Java 의 jar 에 MIT 허가 문구(`LICENSE`)가 들어 있다.** 앱이 할 일은 없다.
- **관계 조건이 `startsWith` · `endsWith` · `empty` · `notEmpty` 를 받는다.** 전에는 네 서버 모두 400 이었다. 뜻은 글자 열의 필터와 같다.

## 1.3.0 (2026-12-25) — 열의 타입 검사 · 목록을 하나로 줄인 열 · 옛 이름 정리

**깨지는 변경이 있다.** 열을 `defineColumns` 로 적는 앱은 적는 모양이 그대로다. 아래 이름을 쓰던 자리와 틀리게 적은 열은 타입 오류로 알게 된다. 옛 이름은 남기지 않았다.
계약 번호는 `0.102.0` 그대로라 서버 0.102.0 과도 함께 쓸 수 있다. 다만 `reduce` 열과 목록 안의 목록에 거는 관계 필터는 Python 서버 0.103.0 부터 된다.

### 손대야 하는 것 — 옛 → 새

| 옛 | 새 |
|---|---|
| `kokotable/engine` 의 `ColumnProps` · `TextProps` · `NumberProps` · `BooleanProps` · `DateProps` · `RelationProps` · `LinearProps` · `CompositeProps` · `DisplayProps` · `FilterProps` · `KindFilterProps` · `AggProp` | `KokoColumn<T>` |
| `ColumnDataKind` · `ColumnKey` | `ColumnType` · `Path<T>` |
| `VisibilitySpec` · `FilterVisibility` | 열의 `hidden` · `filter: false` |
| `RelationInnerColumn` | `RelationField`(`kokotable`). 하위 열의 `label` 은 `header`, 종류 `"string"` 은 `"text"`, `loadOptions: fn` 은 `options: load(fn)` |
| `applyColumnProps` · `setAggRender` · `setLinearConfig` · `setLinearEditor` · `setRelationColumns` | `defineColumns` 의 칸 `aggRender` · `config` · `editor` · `fields` |
| `inferFilterVariant` | `inferVariant` |
| 직접 쓴 열 정의의 `filter: { applyOnChange: true }` · `false` | `filter: { apply: "instant" }` · `"button"`. 검색칸(`SearchField`)의 `applyOnChange` 는 다른 칸이라 그대로다 |
| 필터의 `detail` | `layout`(`detail` 은 적어도 무시되던 칸이다) |
| 표 정의의 `debounceMs` · `features.remember` | `search.debounceMs` · 맨 위의 `remember` |
| `ColumnMenu` 의 `anchorPosition` · `onAnchorPositionClose` | `anchor`(좌표도 받는다) · `onAnchorClose` |
| 열 자료 종류 `"select"` | `"enum"` |
| 오류 · 경고 문구의 머리말 `[koko-table]` | `[kokotable]` — 문구로 로그를 거르는 앱만 |

- **타입이 잡는 틀린 열이 늘었다.** 열 종류가 받지 않는 연산자(숫자 열의 `contains`, 글자 열의 `betweenInclusive` · `greaterThan`)와 필터 입력(숫자 열의 `filter: "text"`), 관계 열 `fields` 의 없는 경로와 그 필드의 `type` 에 없는 `operators`, 값 하나인 필드의 `relation` · `linear`, 참거짓 필드의 `number` · `date`, 자리에서 적은 선택지 가운데 그 열의 값이 아닌 것이 걸린다.
- **클라이언트 모드에서 잘 되던 열도 몇 가지는 타입 오류가 된다.** 필터 입력을 다른 종류로 바꿔 달던 열이다. 필터 대신 열의 종류를 적는다.

  | 전에 되던 것 | 새로 적는 것 |
  |---|---|
  | 날짜가 든 글자 열의 `filter: { variant: "date" }` | `type: "date"` |
  | 참거짓이나 0 · 1 이 든 열의 `filter: "boolean"` | `type: "boolean"` |
  | 목록이 든 글자 열의 `filter: { variant: "relation" }` | `type: "relation"` 과 `fields` |
- **`key` 에서 `'"no"' is not assignable to …` 가 나는데 그 필드가 있으면 이름이 아니라 `type` 이 틀린 것이다.** 글자 필드의 `relation`, 참거짓 필드의 `number` 가 그렇다. 필드에 맞는 종류를 적는다.
  종류를 식으로 고르는 `map`(`type: key === "price" ? "number" : "boolean"`)도 행에 참거짓 필드가 있으면 걸린다. 열을 통째로 고른다: `key === "price" ? { type: "number", key, … } : { type: "boolean", key, … }`. `key` 를 `keyof Row` 로 넓게 받는 도우미는 받을 필드만 적는다(`key: "amount" | "price"`).
- `fields` 를 `RelationField[]` 변수로 빼 둔 앱은 `RelationField<"name" | "price">[]` 처럼 경로를 적는다.
- **앱으로 복사한 shadcn 관계 필터**(`RelationFilterInput`)는 `item.label` 을 `item.header` 로 고치거나 다시 받는다. `FilterDescribeContext` 와 `formatConditionValue` 에 넘기는 `relationColumns` 도 `label` 대신 `header` 다.

### 결과가 달라지는 것 (클라이언트 모드)

- **볼 열이 하나도 없는 검색은 0건이다.** 전에는 검색어가 있어도 모든 행이 나왔다.
- **하나만 이어진 관계**(`customer`)에 건 관계 필터와 수량 필터가 그 행 하나를 본다. 전에는 늘 0건이거나(관계 · 수량) 서버와 답이 달랐다.
- **목록 필터**(`inArray` 등)가 숫자 열의 `"0.10"` 과 `0.1`, 참거짓 열의 `"TRUE"` 와 `true` 를 같은 값으로 본다. 글자 열의 `between` 은 한쪽 끝이 비면 그쪽이 열려 있다.
- **글자 · 참거짓 열의 크기 비교**(`greaterThan` 등)는 오류다. 전에는 ‘포함’ 으로 걸렀다. 서버도 같은 요청에 400 으로 답한다. `TextOperator` 에서도 이 넷이 빠졌다. 전역 검색에 적은 크기 비교와, 관계 열의 `fields` 에 `type: "text"` · `"boolean"` 으로 적은 필드의 크기 비교도 오류다. 1.2.0 은 그런 관계 조건을 글자 순서로 견줬다.
- **`hasAny` 는 조건이 빈 묶음을 건너뛴다.** 전에는 빈 묶음이 하나 있으면 줄이 있는 모든 행이 나왔다. `match_all` 을 적지 않은 수량 필터는 서버처럼 모두 맞아야 한다.

### 더한 것 · 고친 것

- **`reduce`** — 목록을 지나는 열을 행마다 값 하나로 줄인다: `{ type: "number", key: "details.quantity", reduce: "sum", header: "총 수량" }`. `sum` · `count` · `max` · `min` 이고 칸 · 정렬 · 거르기 · 묶기 · 집계 · 피벗 · 내보내기가 같은 값을 쓴다. 목록을 지나는 `key` 에 `reduce` 가 없으면 타입 오류다. 서버의 응답에 그 목록이 없으면 틀린 0 대신 빈 칸이고 개발 콘솔이 알린다. 줄은 있는데 그 칸만 없으면 빈 값으로 친다. [안내](demo-site/docs/guides/computed-columns.md#목록의-값을-하나로-줄이기--reduce)
- **관계 필터를 목록 안의 목록에도 건다** — `{ type: "relation", key: "details.compositions", … }`. 한 묶음의 조건은 같은 행 하나가 모두 맞아야 한다.
- 관계 필터의 고르기 필드(`type: "select"`)에 `options: load(fn)` 을 주면 목록을 불러 고른다. 전에는 값 칸이 비어 있었다.
- shadcn 레지스트리의 표시 열 파일이 앱에 없는 파일을 부르지 않는다. 전에는 다시 받은 앱에서 행 작업 열이 깨졌다.

### 알아 둘 것

- **행 id 가 없는 표에서 고치는 동안 그 자리에 다른 기록이 오면 편집을 닫는다.** 전에는 치던 글이 다른 기록에 저장됐다. 자료에 `id` · `idx` 도 표 옵션 `rowId` 도 없을 때의 일이고, 고칠 열이 있는 그런 표는 콘솔에 한 번 경고한다. `rowId` 를 적으면 편집도 이어지고 경고도 없다.
- **`table.tanstack` 의 행 객체는 그 행을 읽을 때 만든다.** `getRowModel().rows` 는 전처럼 보통 배열이고 길이 · 훑기 · 자르기가 같다. 모든 행을 읽는 앱의 코드 · 바닥 합계 줄 · `select.can` 이 있는 표의 전체 선택은 처음 읽을 때 한 번 만드는 값을 치른다(전에는 표를 열 때). 바닥 합계가 있는 큰 표는 열거나 행을 바꿀 때 그 값이 전보다 조금 더 든다. `rowsById` 와 아직 다 읽지 않은 배열의 칸이 접근자(getter)라 `Object.getOwnPropertyDescriptor` 로 들여다보면 값 대신 함수가 보인다. 하위 행이 있는 표(`getSubRows`)는 전과 같다.
- **열 메뉴의 항목**(`columnMenuItems`, `menus.column` 의 `when` · `label` 등)은 그 열의 머리에 처음 초점이 가거나 메뉴를 처음 열 때부터 부른다. 전에는 닫혀 있어도 표를 그릴 때마다 모든 열에서 불렀다.
- **`select.can` · 행 작업의 `show` 의 답이 바뀌면 그 행의 체크 · 작업 칸이 바로 따라온다.** 전에는 행이 그대로면 앞의 답으로 남아, 이제 할 수 없는 행의 단추가 눌렸다. 두 함수를 화면을 다시 그릴 때마다 보이는 행에 묻는다.
- **쓰지 않는 피벗 · 필터 화면의 코드가 앱 묶음에서 빠진다.** `package.json` 에 `sideEffects` 를 적었다. 앱이 할 일은 없다.
- **서버가 먼저 그린 화면(Next.js 등)에도 체크 · 번호 · 펼침 · 작업 열과 식 열이 있다.** 전에는 브라우저가 이어받은 뒤에 나타났다. 앱이 할 일은 없다.
- **`fetchAll()` 은 50,000건이 넘거나 묶은 표면 여러 요청으로 나눠 받는다.** `getRows` 가 쪽 크기 50000 · 49999 · 49998 … 의 요청을 차례로 받고, 서버가 모든 행을 한꺼번에 메모리에 올리지 않는다. 받는 사이 행이 늘거나 줄거나 자리를 옮기거나, `total` · 행 id 가 없거나, 서버가 이 크기를 400 으로 거절하면 전처럼 999999 로 한 번에 받는다. 값만 바뀐 것은 알 수 없어 앞뒤 묶음이 다른 때의 값일 수 있다. 도중에 화면이 닫히면 나머지를 요청하지 않고 `AbortError` 로 끝난다. 묶지 않은 50,000건 이하는 전과 같다. 쪽 크기 999999 를 보고 내보내기를 가려내던 앱은 이 요청도 받는다.

1.2.0 에 들어 있었으나 그 판에 적지 않은 고침이다. 손댈 것은 없다.

- **편집에서 값이 잘못 저장되던 것** — 행 id 가 없는 표에서 고치던 값이 다른 행에 저장되지 않는다. 행을 고치다 다른 행을 두 번 눌러도 저장하지 않은 값이 남는다. 행 편집을 열기만 하면 고치지 않은 칸은 저장하지 않는다. 숫자나 날짜를 잘못 쳐도 저장된 값이 지워지지 않는다. 날짜만 고치면 저장된 시각은 그대로다.
- **보이는 값** — 한국보다 서쪽의 시간대에서 날짜가 하루 앞으로 보이지 않는다. 빈 숫자 칸을 0 으로 보이지 않는다. 자료가 바뀌면 피벗의 합계와 이름도 다시 나온다. 숫자와 글자가 섞인 열은 늘 같은 순서로 정렬된다.
- **그 밖** — 열을 컴포넌트 안에서 만들어도 선택지를 되풀이해 부르지 않는다. 마지막 쪽의 행이 모두 사라지면 클라이언트 모드도 남은 마지막 쪽으로 옮긴다.

## 서버 0.103.0 (2026-12-25) — 네 백엔드 함께

**깨지는 변경이 있다.** 네 서버의 이름이 `kokotable-server` 하나가 되고 판 번호도 같아졌다. Python 은 표를 적는 모양이 바뀌었다. 옛 이름과 옛 모양은 남기지 않았다.
Python 은 태그 `server-v0.103.0` 으로 받는다. 계약 번호는 `0.102.0` 그대로다.

### 설치 이름과 부르는 이름 — 옛 → 새

| 서버 | 옛 | 새 |
|---|---|---|
| Python 설치 · 부르기 | `koko-table-server` · `koko_table_server` | `kokotable-server` · `kokotable_server` |
| Node | `koko-table-server-node` | `kokotable-server` |
| Rust 의존 · 부르기 | `koko-table-server-rs` · `koko_table_server` | `kokotable-server` · `kokotable_server` |
| Java 설치 · 부르기 | `koko-table-server-java` · `koko.*` | `io.kokotable:kokotable-server` · `io.kokotable.server.*` |
| Python 옛 경로 `querybuilder` · `tablequery` · `pivotbuilder` · `schemas` | `koko_table_server.…` | `kokotable_server.query` · `table` · `pivot` · `serialize` |

**Python 은 옛 패키지를 먼저 지운다: `pip uninstall koko-table-server`.** 이름이 달라 새 것을 설치해도 옛 것이 남고, 고치지 않은 `import` 가 말없이 옛 서버를 부른다.
저장소를 받아 폴더로 설치하던 사람은 `servers/python` 의 `.venv` · `build` · `*.egg-info` 를 지우고 다시 설치한다. 남아 있으면 옛 이름이 계속 불린다. Java 의 jar 에는 이제 예제와 데모 자료가 들어 있지 않다.

### Python — 표 선언, 옛 → 새

```python
from kokotable_server import Field  # sqlmodel 의 Field 대신. deleted= · search= · secret= 은 여기에만 있다

# 옛
orders = TableQuery(Order, OrderRow, relationship_deleted_columns={"lines": "deleted"}, extra_paths=["memo"])
# 새 — 무엇을 읽는지, 무엇으로 거르고 정렬해도 되는지, 무엇이 나가는지
orders = TableQuery(select(Order), request=OrderFields, response=OrderRow)
```

| 옛 | 새 |
|---|---|
| `TableQuery(Order, OrderRow)` | `TableQuery(select(Order), request=OrderRow, response=OrderRow)` |
| `TableQuery.from_selectable(…)` | `TableQuery(select(…))` |
| `deleted_column` · `relationship_deleted_columns` | 모델의 `Field(deleted=True)`(`kokotable_server` 의 `Field`)나 `Annotated[bool, Deleted]`. 참거짓 열에만 단다 |
| `load_deleted` · `load_deleted_children` | `with_deleted=` |
| `allowed_paths` · `extra_paths` · `ALLOW_ALL_PATHS` · `PathPolicy` | `request=` |
| `global_filter_columns` | 모델의 `Field(search=True)` 나 `search=[…]` |
| `row_transform` | 라우트의 응답 모델 |
| `orders.get_by_idx(…)` | `Records(Order).get(…)` — 없으면 404 `찾을 수 없습니다` |
| `orders.rows(…)` · `orders.builder(…)` · `QueryBuilder` | `orders.run(…).data` · `orders.select(request)` · 조건은 `where=` |
| `PivotBuilder` 와 `from_model` · `from_cte` · `execute` | `orders.pivot(…)` |
| `table_query_router(response_model=, table=, …)` | 표의 `request=` 와 `response=` 둘 다 · 첫 인수 `orders` · 나머지는 `TableQuery` 에. `response=` 만 적으면 응답에 없는 자기 열도 거를 수 있어, 값을 바꿔 가며 물어 숨긴 값을 알아낼 수 있다 |
| `StandardResponse` · `StandardResponseMeta` | `TableResponse` · `TableResponseMeta` |
| `StrictTableRequest` · `validate_strict` · `interpret` · `RequestInterpreter` | `TableRequest` 의 `model_validate` · `model_validate_json` |
| 안쪽 모듈의 `AllowedPaths`(타입 별명) · `AUTO` · `DEFAULT_DELETED_COLUMN` | 없음. `request=` 와 모델의 표시가 그 일을 한다 |
| `PivotExecuteResult` | `orders.pivot(…)` 이 돌려주는 `PivotLongResult` |
| `PivotBuilder.include_totals` · `PivotBuilder.debug` | 없음(불러도 하는 일이 없었다). 합계는 스펙의 `subtotals` |
| `GroupHeader` · `GroupHeaderValue` · `QueryResult` · `LinearFilterConfig` · `LINEAR_FILTER_CONFIGS` · `ModelColumnInfo` · `ModelInfo` | 없음(늘 비어 있거나 쓰지 않던 것) |

- **`request=` 를 빼면 넓어진다.** 응답 모델은 이제 무엇으로 거를지 정하지 않는다. `request=` 가 없으면 자기 열은 모두, 연결된 표의 열은 `response=` 에 있는 것만 요청이 이름 댈 수 있다. 전처럼 두려면 `request=` 에도 응답 모델을 적고, 보이면 안 되는 열에는 `Secret` 을 단다.
- **`table_query_router` 는 `scope` 를 꼭 받는다.** 빼면 앱이 뜰 때 오류다. 모두에게 보일 표는 `scope=ALL_ROWS` 라고 적는다.
- **조건을 돌려주지 않은 scope 는 모든 행이 아니라 오류다(500).** `return` 을 빠뜨리면 `None` 이라 모두의 행이 나갔다. `run` · `pivot` · `select` · `Records` 의 `where=` 에 `None` 이나 빈 목록을 넘겨도 `TypeError` 다. 조건 목록에 `None` 이 하나라도 섞여 있으면 나머지만 걸지 않고 오류다. 모두 볼 사람에게는 `ALL_ROWS` 를 넘긴다. Node 의 `where` 도 적어 놓고 `undefined` 면 오류다.
- **`response=` 에 틀리게 적은 이름도 선언할 때 오류다.** 행에 없고 기본값도 없는 필드면 앱이 뜰 때 `ValueError` 다(전에는 모든 요청이 500). `request=` · `search=` · `Records` 의 오류도 있는 이름을 함께 적는다.
- **표시 없는 `deleted` 열이 있으면 선언할 때 오류다.** 표시가 있으면 몇 층 아래의 지운 줄도 빠진다. 이름이 `is_deleted` · `removed` 처럼 다르면 표시를 빠뜨려도 알리지 않고 지운 줄이 나간다. `relationship_deleted_columns` 에 적던 이름마다 표시를 단다.
- **삭제 열은 참거짓이어야 한다.** 비울 수 있으면 빈 값은 지우지 않은 행이다. 0 · 1 정수나 지운 시각을 담은 열은 올리기 전에 참거짓 열로 바꾼다. 전에는 0 · 1 열도 됐다.
- `run` 의 `data` 는 읽은 행 그대로다. 식 열의 값은 행의 속성이 아니라 나가는 JSON 에 있다.
- 관계는 층마다 SQL 하나로 미리 읽는다. `lazy="selectin"` 은 필요 없다. 응답 모델에 없는 관계를 행에서 꺼내면 이름을 적은 오류가 난다. 더 읽을 것은 `select(Order).options(selectinload(…))` 에, 읽지 않을 큰 목록은 `without=[…]` 에 적는다.
- pydantic 은 2.10.1 이상이어야 한다(전에는 2.10).
- SQLModel 을 0.0.45 이상으로 함께 올리면 `datetime` 으로 적은 열이 UTC 로 저장된다. 시간대 없이 두려면 `NaiveDatetime` 으로 적는다. 그대로 두면 `datetime.now()` 처럼 시간대 없는 값은 저장할 때 `ValueError` 다. 이 서버는 0.0.22 부터 받으므로 서둘러 올리지 않아도 된다.

### 이제 400 인 요청

전에는 그 조건을 말없이 버리고 다른 행을 주거나 500 이던 것이다.

- **네 서버 모두** — 글자 · 고르기 · 참거짓 열의 크기 비교(`lessThan` · `lessThanOrEqualTo` · `greaterThan` · `greaterThanOrEqualTo`, 전에는 ‘포함’ 으로 읽었다. 글자의 앞뒤는 `between` 으로 견준다), 관계 필터의 안쪽 조건이 글자 · 고르기 · 참거짓 열에 건 크기 비교(전에는 글자 순서로 견줬다)와 검색의 `globalfilterFns` 에 적은 크기 비교(전에는 ‘포함’), `hasAny` · `hasAll` 의 값이 `{ groups: [{ conditions: […] }] }` 모양이 아닐 때, 관계 조건의 비교 값이 `null` 일 때(빈 값은 `isNull` 로 찾는다), 수량 필터에 `relation` 이나 수량 열이 없거나 `match_all` 이 참거짓이 아니거나 `mode` 가 `exact` · `contains` · `exists` 가 아닐 때(`null` 과 빈 글자의 `target_fk` · `quantity_field` 도), `grouping` 없는 `groupExpansion.path` 와 빈 이름의 `grouping`, 하나만 이어진 관계의 열(`customer.balance`)과 관계 이름의 집계.
- **Python · Rust** — 계약에 없는 요청 칸(`paginaton` 같은 오타). Node · Java 는 전부터 400 이다. Rust 에서 본문을 직접 읽는 앱은 `axum::validate_keys(&body)` 를 부른다.
- **Python** — `"1_500"` 과 전각 숫자, `20260115` · 주 번호 날짜 · 공백이 붙은 날짜, 글자로 보낸 `target_idx`. 표의 라우터의 GET `filter_json` 은 JSON 이 아니거나, 객체가 아니거나, 모르는 칸이나 모르는 연산자가 있으면 422 대신 400 이다. 값의 형식이 틀린 것(`{"pagination": 3}`, 음수 쪽)은 POST 처럼 422 그대로다. **Rust** — `20260115`, 관계 조건의 연산자 `isNotNull`(`isNull` 에 `false`).
- **Node · Rust · Java** — 목록을 지나는 열의 집계(`items.qty`, 전에는 그 집계만 빠졌다). 줄인 열(`items.qty:sum`)과 목록 안의 목록에 거는 관계 필터도 400 이다. 이 셋은 아직 Python 만 된다.

### 결과가 달라지는 것

- **지운 행과 숨겨야 할 행이 더는 나가지 않는다(Python).** 두 단계 아래의 삭제 열이나 틀리게 적은 삭제 열 이름은 로그만 남기고 지운 줄을 내보냈다. 검색할 열을 적지 않은 `from_selectable` 표는 검색어를 무시하고 모든 행을 주었다.
- **볼 열이 없는 검색은 네 서버 모두 0건이다.** Rust 는 `global_search` 를 부르지 않으면 드러낸 글자 열을 모두 찾는다.
- **줄로 묶거나 줄의 값을 더해도 주문은 한 번만 센다(Python).** 의자 줄이 1번 주문(금액 1)에 하나, 2번 주문(금액 2)에 둘이면 의자 그룹의 금액은 5 가 아니라 3, 건수는 3 이 아니라 2 다. 주문마다 한 번을 고르는 만큼 줄의 열로 묶는 요청이 느려졌다. 주문 3만 건 · 줄 6만 개로 재면 주문의 금액까지 물을 때 묶기 19 → 57 ms, 피벗 40 → 84 ms(SQLite), 11 → 38 ms, 20 → 60 ms(PostgreSQL)다. 건수와 줄의 값만 물으면 묶기 18 → 26 ms(SQLite), 10 → 27 ms(PostgreSQL)이고 피벗은 거의 같다.
- 하나만 이어진 관계의 수량 필터가 Node · Java 에서도 된다. 품목이 아예 없는 줄은 `lines.item.name` 이 빈 줄로 찾는다(Python). 열에 맞지 않는 값으로 그룹을 펼치면 네 서버 모두 0건이다.
- 네 서버가 받는 날짜와 숫자의 꼴, SQLite 의 정각(`2025-01-02T10:00:00`), 글자 열과 참거짓의 비교가 같아졌다.
- 겹칠 수 있는 열로 이은 관계가 있는 표의 건수가 행 수와 같다. DB 의 이름이 필드 이름과 다른 열도 거르고 정렬하고 더한다(Python).

### 더한 것

- **`Records`(Python)** — 한 건을 읽고 등록 · 수정 · 삭제 · 복원한다. 하위 목록은 몇 층이든 기본 키로 맞추고, 먼저 고친 사람이 있으면 409 다. **입력 모델에 적은 칸은 모두 클라이언트가 쓸 수 있고 `create` 는 `where` 를 보지 않는다.** [안내](demo-site/docs/guides/backend-python-api.md)
- **`lines.qty:sum` 같은 줄인 열과 목록 안의 목록에 거는 관계 필터(Python)** — 화면의 `reduce` 열과 짝이다. 줄의 외래 키에 인덱스를 단다. 없으면 PostgreSQL 에서 3만 건을 정렬하는 데 1분을 넘긴다.
- `narrow(Fields)` 로 라우트 하나에서만 요청을 줄인다. `Secret` 열은 요청이 이름 댈 수 없고 서버 코드의 `unlock=[…]` 만 연다.
- 공통 시험이 445건에서 665건이 됐고, 그중 476건을 클라이언트 모드도 본다. 새 백엔드는 표 넷(`period_rows` · `shipments` · `shipment_lines` · `shipment_parts`)을 더 선언한다.
- `servers/<언어>/examples/connect/` 에 DB 와 연결 방법마다 그대로 도는 파일이 있다. 데모의 '서버 코드' 탭이 같은 파일을 보인다.

## 1.2.0 (2026-12-24) — 휴대폰 화면 · 그룹 합계의 표기 · 리뷰에서 찾은 고침

**손대야 하는 것이 있다.** 앞의 여덟은 앱의 코드나 서버가 걸릴 수 있고, 뒤는 보이는 것이나 부르는 때가 달라진다.

- **피벗에 넘기는 조건에 식 열의 식도 실린다.** `conditions(table.request)` 가 식 열이 있으면 `virtualColumns` 를 함께 넘긴다. 모르는 칸을 거절하는 앱의 API 는 이 칸을 받아 서버로 넘긴다 — 빼면 식 열로 거른 피벗이 전처럼 400 이다.
- **`fetchAll()` 은 전체를 다 받지 못하면 오류를 던진다.** 서버가 쪽 크기 상한에 걸려 `total` 보다 적게 주던 앱은 일부만 든 파일 대신 두 건수를 적은 오류를 받는다. 서버의 상한을 올리거나 파일을 만드는 주소를 따로 둔다. 행을 빼면서 `total` 을 그대로 두는 `getRows` 도 걸린다.
- **`getRows` 가 읽을 수 없는 결과를 주면 빈 표가 아니라 오류 화면이다.** 행 배열만 주거나 이름이 다른 것(`{ items, total }`), 200 으로 온 오류 본문이 걸린다. `{ rows, total }` · `{ groups, total }` · 서버 응답 그대로 중 하나로 돌려준다.
- **지운 행은 선택에서 빠진다.** `rows` 를 넘기는 표는 새 배열에 없는 행의 선택을 풀고 `onSelectedChange` 를 부른다. 앱이 직접 쪽을 나눠 한 쪽씩 넘기면 쪽을 옮길 때 앞 쪽의 선택이 풀린다. `getRows` 표에서 `select.actions` 로 지웠으면 `table.selection.clear()` 를 부른다.
- **직접 만든 편집기는 받은 `draft` 를 `useEditInput` · `useDateEditInput` 에 넘긴다.** 넘겨야 가상 표에서 스크롤해도 치던 글이 남는다. props 를 통째로 넘기면 할 일이 없다. 화면 밖에 글을 둔 채 다른 칸이나 행을 열면 그 글이 확정된다.
- **클라이언트 모드의 묶기가 `null` · 값 없음 · 빈 글자를 한 그룹으로 모아 맨 뒤에 둔다.** 코드로 빈 글자 그룹을 펼치던 앱은 경로 값을 `null` 로 적는다. `pathKey` 의 글자는 값이나 열 id 에 `/` · `\` 가 있거나 열 id 에 `=` 가 있거나 값이 글자 `null` 이면 달라진다. 네 서버는 전처럼 `null` 과 빈 글자를 나눈다.
- **`kokotable/styles.css` 에서 `collapse` · `visible` · `table` · `filter` · `blur` · `transition` · `outline` · `inline` 이 빠졌다.** 이 class 를 이 파일에서 얻어 쓰던 앱은 스스로 정한다.
- **shadcn CLI 로 새로 받는 화면 파일은 이 판 이상의 `kokotable` 이 있어야 한다.** 새 이름 `useStableProps`(`kokotable/renderers/core`)를 쓴다. `classNames` · `labels` 같은 설정은 내용으로 견주므로, 넘긴 객체의 안쪽을 직접 고치면 화면이 바뀌지 않을 수 있다 — 새 객체를 넘긴다.
- **관계 필터의 크기 비교**(클라이언트 모드) — 날짜는 시각으로, 글자는 글자 순서로 견준다. 전에는 한 행도 나오지 않았다. 숫자 칸에 값을 비워 둔 조건은 0 과 견주지 않고 맞는 행이 없다.
- **주소의 필터** — 주소에 필터 목록이 있으면 비어 있어도 그대로 열고, 열의 처음 값(`filter.defaultValue`)을 다시 걸지 않는다. '초기화' 도 주소를 열 때의 조건으로 간다. 모양이 틀린 관계 · 수량 조건과 모르는 기간은 그 조건만 빠진다.
- **서버가 먼저 그리는 앱**(Next.js 등) — 서버가 `initial` 의 조건으로 그린 화면이 보인 뒤 주소의 조건으로 바뀐다. `getRows` 는 주소의 조건으로 한 번만 부른다. `useSearchHistory` 의 `enabled` 를 나중에 켜면 기록은 켠 때의 조건에서 시작한다.
- **`initial.expand` 를 정한 서버 모드 표**는 조건 · 정렬 · 쪽을 바꿀 때마다 그 깊이까지 다시 펼쳐, 하위 요청이 더 나갈 수 있다.
- **영어 화면의 구간 이름** — 피벗 · 그룹 · 차트 · 내보내기의 "5월" · "10만~20만" · "(비어 있음)" 이 "May" · "100,000–200,000" · "(empty)" 로 나온다. `labels.ui.bucketLabel` 로 바꾼다. `runClientPivot` 의 결과를 직접 `planChart` · `pivotToCsv` 에 넘기는 앱은 `bucketLabel` 옵션을 함께 준다. `emptyOption` 문구를 바꿔 둔 앱은 피벗의 빈 값도 그 문구로 나온다.
- **저장을 기다리는 칸**은 그 사이 새 자료가 와도 고친 값을 흐리게 보이고, 저장이 거절되면 그 칸에 오류를 보인다.

휴대폰 화면 · 편집 · 그룹 합계에서 달라진 것도 확인한다.

- **고정 열이 좁은 표에서 잠시 풀린다.** 고정하지 않은 열이 표 너비의 절반(400px 이 넘는 표는 200px)보다 좁게 남으면 왼쪽 첫 데이터 열만 남기고 푼다. 고정 상태(`columnPinning`)와 저장된 배치는 그대로고, 표가 넓어지면 다시 붙는다.
  같은 일을 앱의 CSS 로 하던 규칙은 지워도 된다.
- **칸 편집에서 `edit.onSave` 만 준 표는 이제 `onSave(patch, row)` 를 부른다.** 예전에는 저장 함수를 부르지 않고 행 객체를 직접 고쳤다. `onCommit` 이 있으면 예전처럼 그것만 부른다.
- **기본 편집 창을 '취소' · Escape · 창 밖 누르기로 닫아도 `edit.onCancel` 을 부른다.** 예전에는 칸 · 행 편집을 취소할 때만 불렀다. `renderEditDialog` 로 만든 창은 그대로다.
- **날짜 필터의 기본 메뉴에 '비어 있음'(`isEmpty`)이 있다.** 네 백엔드가 이미 받는 연산자다. 빼려면 열에 `filter: { operators: ["betweenInclusive", "inPeriod"] }` 를 적는다. 달력의 '이번 주'는 기간 '이번 주'와 같이 월요일부터 센다.

- **그룹 줄과 합계 줄의 값이 열의 표기를 따른다.** 셀이 `₩12,000` 이면 합계도 `합계: ₩46,000` 이다(통화 · 단위 · 소수 자릿수 · 날짜 · 선택지 라벨). 개수와 비율은 숫자 그대로다.
  예전에는 숫자만 나왔고, `Date` 값 열의 최대는 `1,796,050,140,000` 처럼 보였다. 다르게 쓰려면 `components.AggregateChip` 을 바꾸거나 `footerTotal(열, 함수, format)`(`kokotable/engine`)을 쓴다. 피벗도 날짜 열의 최소 · 최대를 날짜로 적고, 소수에 천 단위를 구분한다.
- **그룹 줄에서 빠지던 집계가 나온다.** 묶은 열이 숨으면 첫 데이터 열이 그룹 이름을 맡는데, 그 열의 집계를 이름 옆에 함께 그린다. 글자 열의 최빈값 · 점유율도 고르면 나온다. 한 줄 그룹(`groupRowLayout: "inline"`)은 필드 키 대신 머리글을 쓴다.

더한 것:

- **날짜 열의 `min` · `max`** — 집계 메뉴에도 나온다. `agg: "max"` 면 그룹의 마지막 날이다.
- **사용자 집계의 `inheritFormat: true`** — 결과를 열의 통화 · 단위 · 날짜로 적는다. 없으면 예전처럼 숫자다.
- **`AggregateChipProps` 타입**(`kokotable/table`) — `components.AggregateChip` 을 바꾸는 부품이 받는 속성. `useAggregateChip(props)` 에 그대로 넘기면 단위가 붙은 글자가 나온다. [안내](demo-site/docs/guides/aggregation.md#칩-대신-숫자만-보이기)
- **손가락으로 쓰는 기기** — `kokotable/theme.css` · `kokotable/styles.css` 에 누르는 자리(세로 40px), 입력칸 글자 16px, 폭 손잡이 선이 들어 있다. `@media (pointer: coarse)` 안이라 마우스 화면은 그대로다. 칸 오류 문구는 칸 안에도 나온다.
  shadcn 레지스트리로 복사한 표는 앱 CSS 에 `@import "kokotable/touch.css";` 한 줄을 더한다. [안내](demo-site/docs/guides/phone.md)
- **`<ExportButtons all />`** — 조건에 맞는 전체를 내보내는 항목. 내보내지 못하면 단추 옆에 오류 문구가 나온다.
- UI 문구 넷(`exportPage` · `exportAll` · `exportFailed` · `bucketLabel`)이 늘었다. 라벨 묶음 전체를 직접 만든 앱도 빼도 된다 — 빠진 문구는 기본 문구로 채운다.

## 서버 0.102.0 (2026-12-24) — 네 백엔드 함께

Python 은 태그 `server-v0.102.0` 으로 받는다. 계약 번호는 그대로 `0.102.0` 이라 `kokotable` 1.1.0 과도 함께 쓸 수 있다.

**손대야 하는 것이 있다.** 아래에 걸리는 요청은 이제 400 이다.

- **응답에서 뺀 필드(Python `Field(exclude=True)`)로 거르거나 정렬 · 묶기 · 집계 · 식 열을 걸면 400 이다.** 예전에는 숨긴 값을 조건으로 알아낼 수 있었다.
  꼭 써야 하면 `TableQuery(…, extra_paths=["필드"])` 로 연다. `global_filter_columns` 에 그런 필드를 적은 표는 기동할 때 `ValueError` 로 멈춘다 — 목록에서 빼거나 `extra_paths` 에도 적는다.
- **요청 상한이 늘었다.** 연결된 행을 찾는 조건 30(`items.sku` 같은 점 경로 · 관계 · 선형 필터마다 1, `hasAll` 의 그룹과 모두 맞아야 하는 선형 항목마다 1) ·
  필터 목록의 값 합계 30,000 · 선형 필터의 항목 100 · 필터 하나가 함께 보는 열 20 · 식 열 100 · 펼칠 그룹의 경로 10 · 피벗 축마다 20단계 · 피벗 값 열 20 · 피벗 값 하나의 `aggs` 6(같은 집계를 두 번 적으면 둘 — 겹친 것은 빼고 보낸다) ·
  피벗 소계 조합 35 · 피벗 응답 5,000,000칸(소계까지 더한 줄 × (단계 + 집계)). 여러 열을 함께 보는 필터(`a|b`)의 목록은 열마다 센다.
  Python 은 목록 값 합계와 `aggs` 6 을 뺀 나머지를 `TableLimits` 로 바꾼다. 표와 세는 법은 [백엔드 계약](demo-site/docs/backend-contract.md#모든-백엔드에-공통인-규칙).
- **형식이 틀린 값은 서버 오류(500)나 빈 목록이 아니라 400 이다.** 날짜 열의 글자가 아닌 값(목록 · 숫자 · 참거짓), 숫자 열의 목록 필터에 넣은 공백뿐인 글자, 관계 조건의 `equals` · `greaterThan` 같은 비교에 넣은 목록이나 객체,
  피벗 `sort.column` 의 목록이나 객체, 그 열의 종류로 읽을 수 없는 `sort.column` 값(행을 쪽으로 나누지 않아도), 2^53 을 넘는 피벗 쪽 위치, 서버가 SQL 로 옮기지 못한 묶는 열(Python — 묶이지 않은 행이 나갔다. 계산 필드를 쓰는 식 열이 그렇다), 없는 시차(`+25:00`)와 0년의 날짜,
  식 열의 실수로 담을 수 없는 숫자(309자리 이상)가 걸린다.
- **네 서버의 답을 맞췄다.** 한 서버만 조건을 버리거나 엉뚱한 행을 주던 요청이다. 이제 400 인 것: 관계 조건의 `contains` · `notContains` · `isNull` 에 넣은 목록이나 객체(네 서버), 선형 필터의 목록이 아닌 `terms`(Python),
  날짜 · 참거짓 열의 목록 필터에 넣은 읽을 수 없는 값과 숫자 열의 `"0x5DC"`(Node), 묶기를 자식 열(`items.sku`)로 펼치기(Node · Java), 글자 열 하나를 숫자로 선언한 식 열 `{name}`(Rust),
  숫자 열에서 목록이 아닌 연산자에 넣은 `"EMPTY"`(Node, `contains` 는 Python 도).
  답이 바로잡힌 것: `isEmpty` 의 글자 `"false"` 는 `true` 와 같다(Python — 반대로 걸려면 JSON `false`. 숫자 열에서도 400 이 아니다), 글자 열 `between` 의 빈 글자 경계는 열린 경계이고(Python) 값이 셋이면 `null` 이 끼어도 목록이다(Python · Java),
  참거짓 그룹의 경로 값 `"true"`(Python · Node), 표의 열과 대소문자만 다른 식 열의 그룹 · 집계 · 피벗(SQLite 를 쓰는 Python),
  참거짓 열의 `notEquals`(네 서버 — 값이 있는 행을 모두 주었다. 참거짓으로 읽을 수 없는 값은 `equals` 처럼 400),
  날짜 열의 목록 필터와 관계 조건에 준 자정이 아닌 시각 · 관계 조건의 `equals` 에 준 `null` 과 숫자 칸의 `""` · 서버 코드가 `add_column_filter` 에 준 `date` · `datetime` 객체의 연산자(Python — 객체는 연산자와 상관없이 같은 값만 찾았다),
  관계 조건에서 글자 칸에 준 숫자(SQLite 를 쓰는 Node),
  숫자 글자 `"15e2"`(Node), 서버에 없는 열의 `custom` 필터 · 64비트를 넘는 정수 · 칸에 든 넓은 공백(U+2003 등)을 지우는 `fuzzy`(Java).
- **Python 라우터는 모르는 묶는 단위(`groupingTransforms: { amount: "quantile:4" }`)에 422 가 아니라 400 으로 답한다.** 다른 세 서버와 같다. GET 의 `filter_json` 은 그대로 422 다.

## 1.1.1 (2026-12-24) — 무한 스크롤 고침

깨지는 변경은 없다. `infinite` 를 켜지 않은 표는 달라지는 것이 없다.

- **섞이던 행** — 이어 받은 표를 다시 받는 동안, 또는 다시 받다가 뒤쪽에서 실패했을 때 새 첫 쪽과 옛 뒤쪽 행이 함께 보이던 것을 고쳤다. 다 받을 때까지, 그리고 실패하면 앞 행을 통째로 둔다.
- **끝없는 요청** — 서버가 전체 건수를 주지 않고 같은 쪽만 되풀이하면 새 행이 없는 쪽이 세 번 이어질 때 멈춘다.
- **다시 시도** — `features: { page: false }` 인 표도 다음 행을 받지 못하면 아래 줄과 '다시 시도' 가 나온다.
- **라벨 타입** — 1.1.0 에서 더한 UI 문구 넷(`loadedRows` · `loadMoreRows` · `loadMoreFailed` · `allRowsLoaded`)을 빼도 된다. 1.0.0 에서 만든 라벨 묶음 전체를 `mergeLabels` 등에 그대로 넘길 수 있고, 빠진 문구는 기본 문구로 채운다.

## 1.1.0 (2026-12-23) — 무한 스크롤

깨지는 변경이 하나 있었고 1.1.1 에서 고쳤다 — 라벨 묶음 전체를 앱이 직접 만들었으면 새 문구 넷이 없다는 타입 오류가 난다.

- **무한 스크롤** — 표 옵션 `infinite: true`. 끝까지 내리면 다음 행을 이어 받는다. 요청은 쪽 나누기와 같아(`pageIndex` 만 는다) 서버를 고치지 않는다. 상태와 `load()` 는 `table.more`. 클라이언트 · 서버 모드가 같은 뜻이고, 묶은 동안에는 쪽으로 나눈다. [안내](demo-site/docs/guides/pagination-virtualization.md#무한-스크롤--infinite)
- `Pagination` · `TableContent` · `CardContent` 를 `components` 로 바꾼 앱이 무한 스크롤을 켜면 새 prop `more` 를 받는다. `Pagination` · `TableContent` 는 받은 props 를 `Default` 에 그대로 넘기면 된다. `CardContent` 는 `Default` 를 받지 않으므로 카드 목록 끝에 `<ReachEnd more={more} />`(`kokotable/renderers/core`)를 `position: relative` 인 자리 안에 둔다. 켜지 않으면 달라지는 것이 없다.
- **좁은 화면의 필터 접기 고침** — 폭이 좁아진 뒤에 `collapsible` 이 켜지면 옆 · 위 필터가 스스로 접히지 않던 것을 고쳤다. 접힌 채 두고 싶지 않으면 `defaultCollapsed: false` 를 준다.
- **행 끝 단추 잘림 고침** — MUI 에서 행 끝 '삭제' 단추의 오른쪽이 잘리던 것을 고쳤다. 이 열이 140px 에서 168px 로 넓어진다.

## 1.0.0 (2026-12-22) — 공개 API 정리

**깨지는 변경이 있다.** 옛 이름을 남기는 감싸개는 없고, 옛 호출을 고쳐 주는 codemod 와 아래 옛 → 새 표를 함께 낸다.
공개 이름은 진입점마다 `tests/api/*.txt` 에 적혀 있고, 늘거나 바뀌면 시험(`tests/api/api-surface.test.ts`)이 막는다.
옛 이름이 무엇으로 바뀌었는지는 아래 [표 선언 — 옛 → 새](#표-선언--옛--새). codemod(`scripts/codemod/kokotable-props.mjs`)는 이 저장소를 태그 `v1.2.0` 으로 받아 `--dry` 로 먼저 돌린다. 그 뒤의 판에는 없다.
앱이 `extend` 팩이나 자기 함수(`useAppColumnHelper()` 등)로 만든 열 헬퍼의 `ColumnIs*` 는 고치지 않고 알린다 — 앱 팩의 메서드에는 앱 기본값(코드 경로 · 연산자 · 폭)이 들어 있어 옛 프리셋으로 알고 바꾸면 조용히 잃는다. 12월 중간판(`row: { … }` · `initial.pagination` · `tableOptions`)을 쓰던 앱은 `flatten-options` 바꿈이 1.0 이름으로 편다.

### 표 선언 — 옛 → 새

표는 훅 하나(`useKokoTable`)로 만들고 화면은 `<KokoTable table={table} />` 로 그린다. 필수는 자료 칸(`rows` 나 `getRows` 중 하나)과 `columns` 둘이고,
사용자가 표에서 하는 일(정렬 · 필터 · 열 메뉴 · 끌기 · 폭 조절 · 보이기 · 적용 조건)은 켜짐이 기본이라 `features` 로 끄기만 한다. 묶기만 꺼짐이 기본이다.
서버로 가는 요청 · 주소(`tp=`) · 저장된 프리셋 · 표 기억의 모양은 바뀌지 않는다.

| 옛 | 새 |
|---|---|
| `defineTable(…)` + `useClientTable` · `useServerTable` · `useTable` | `useKokoTable({ rows, columns, … })`(클라이언트) · `useKokoTable({ getRows, columns, … })`(서버) — `kokotable` · `kokotable/table` 의 같은 훅. `getRows` 는 앱의 도구(fetch · axios · 생성된 SDK)로 보낸다 |
| `TableScreen bundle={…}` · `VirtualTableScreen` · `TableBundle` | `KokoTable table={table}` · `VirtualKokoTable` · `KokoTableInstance` |
| `server: { queryFn, queryKey, transformResponse, keepPreviousData, staleTime, retry, refetchInterval, enabled }` | `getRows: (request, { signal }) => …` · `key`(바뀌는 바깥 값은 React `key` 로 표를 새로 띄움) · 함수 안에서 직접 · 늘 켬(조건이 바뀔 때만) · 재시도는 함수 안에서, 다시 받기는 `table.refetch()` |
| `status: { isLoading, isError, error }` | `rows: undefined`(받는 중), 오류는 `getRows` 가 던짐 — 표 객체 `status` 하나 |
| `mode: "client"` + `server` | 앱이 전체를 한 번 받아 `rows` 로 넘김(받는 동안 `undefined`) |
| `search: { mode: "auto" \| "button", debounceMs }` | `apply: "instant" \| "button"`, `debounceMs` 는 Provider 기본값 |
| `globalFilterFields` | `searchIn`(요청에도 실려 서버가 같은 열을 본다 — 계약 0.101.0) |
| `initial: { pagination, sorting, columnFilters, globalFilter, grouping }` · `initialOperators` | `initial: { page, pageSize, sort: "-price", filters, search, groupBy, expand }` · `initial.operators` |
| `grouping: { enabled, initial, initialExpandDepth, batchSize, aggregation }` | 묶기만 꺼짐이 기본(표에 `features: { group: true }`, 묶을 열에 `group: true` 로 켬) · `initial.groupBy` · `initial.expand` · Provider `defaults.groupBatchSize` · 열의 `agg` |
| `row: { id, select, detail, actions, numbers }` | `rowId` · `select`(`select.actions(rows, table)`) · `detail` · `rowActions` · `rowNumbers` |
| `features.filterStatus` · `columnVisibilityMenu` · `globalFilter` · `virtualColumns` · `virtualize` | `features.appliedFilters` · `columnVisibility` · `search` + `KokoTable searchPlacement` · 표 옵션 `formulaColumns` · `VirtualKokoTable` props |
| `features.density` · `cellAlign` · `groupedColumnMode` · `columnResizeMode` | `KokoTable density` · `groupedColumnMode` props와 Provider `defaults` |
| `tableOptions` (`enableSorting` · `enableColumnResizing` · `enableGrouping` …) | `tanstack`, 켜고 끄기는 `features: { sort, columnResize, group }` |
| `fieldErrors` (행 → 열 → `{ message }`) | `cellErrors` (행 → 열 → 문구) |
| `contentProps.editing` | 표 옵션 `edit`(방식 · 몸짓 · 확정), 칸 편집은 열의 `edit` |
| `configureTableDefaults({ searchMode, pageSize, getRowId, locale, … })` | `<KokoProvider defaults={{ apply, pageSize, rowId, locale, … }}>` |
| `KokoTableProvider` | `KokoProvider` |
| `slots.filter` · `content` · `pagination` · `groupingBar` · `emptyState` · `selectionActions` · `renderContent` | `components.FilterArea` · `TableContent` · `Pagination` · `GroupingBar` · `EmptyState`, 표 옵션 `select.actions`, 자리를 옮기려면 `TableRoot` |
| `contentProps.renderEmpty` · `renderError` · `LoadingSkeleton` | `components.EmptyState` · `ErrorFallback` · `LoadingFallback` |
| `GlobalFilterField` · `FilterStatusButton` · `VirtualColumnSection` | `SearchField` · `AppliedFiltersButton` · `FormulaColumnSection` |
| `bundle.data.rows` · `data.total` · `search.setFilter` · `setSorting` · `setPagination` · `setGrouping` · `params` · `fetchAllRows` | `table.rows` · `total` · `filters.set` · `sort.set` · `page.set` · `group.set` · `state` / `restore` · `fetchAll` |
| `useServerTableData` · `ServerTableBundle` | `useKokoTable` 하나(안쪽 조립 훅은 `kokotable/engine`) |
| `createColumnHelper` · `buildColumns` · `h.text({ … })` | `defineColumns([{ type: "text", … }])` |
| 열 `visibility: { column: "hidden" \| "never" }` · `agg: { aggregations: ["avg"] }` · `filter: { variant: "multiSelect" }` · `filter: { applyOnChange: true }` | `hidden: true \| "always"` · `agg: "avg"` · `filter: "multiSelect"` · `filter: { apply: "instant" }` |
| relation `innerColumns: [{ key, label, … }]` · `tanstack.initialState.columnPinning` | `fields: [{ key, header, … }]` · 열의 `pin: "left" \| "right"` |

### 자료 칸 — `data` → `rows` · `getRows`, `kokotable/query` 없앰

`useKokoTable` 은 `rows`(배열 또는 받는 중 `undefined`)와 `getRows`(요청을 받아 행을 돌려주는 함수) 중 **하나만** 받는다.
둘 다 주거나 둘 다 빼면 타입에서 막히고, 실행 중에도 한국어 오류로 멈춘다. 마운트된 뒤 `rows` ↔ `getRows` 를 바꾸면 오류 — 표에 React `key` 를 주어 새로 띄운다.
서버 자료는 표 안의 요청 관리자(같은 요청 한 번 · 앞 결과 유지 · 5분 신선)가 받고, `@tanstack/react-query` 는 더 이상 peer 가 아니다. 요청 본문(`TableRequest`)은 그대로다.

| 옛 | 새 |
|---|---|
| `data: rows`(배열) | `rows: rows` |
| `data: (request, { signal }) => …`(함수) | `getRows: (request, { signal }) => …` — 응답 본문(`{ data, meta }`) 외에 `{ rows, total? }` · 묶음 단계 `{ groups: [{ key, value, count, aggregates? }], total? }` 도 받는다 |
| `mode: "client"` + `TableLoader`(`({ signal }) => …`) | 앱이 받아 `rows` 로 넘김(받는 동안 `undefined`) |
| `deps: [tenantId]` | `<TenantOrders key={tenantId} />` 처럼 React `key`, 또는 표 `key` 에 넣기 |
| `query: { staleTime, retry, refetchInterval, enabled }` · `TableQueryOptions` | 없앰 — 재시도는 `getRows` 안에서, 다시 받기는 `table.refetch()`, 끄기는 `rows: undefined` |
| `server: { staleTime, enabled }`(정의) | 없앰 |
| `table.response` | 없앰 — 행은 `table.rows`, 건수는 `table.total`, 묶음은 `table.group` |
| `table.status === "idle"` | 없앰 — `loading` · `refreshing` · `error` · `ready` |
| `TableServerFn` | `GetRows`(결과 타입 `GetRowsResult` · `GroupRow`) |
| `usePivot(table, spec, { data, deps })`(`kokotable/query`) | `usePivot(table, spec, { getPivot })`(`kokotable` · `kokotable/table`) — 바뀌는 바깥 값은 React `key` |
| `kokotable/query` 의 `useKokoTable` · `usePivot` | `kokotable` · `kokotable/table` |
| `kokotable/query` 의 `toWireRequest` · `toServerSpec` · `serverPivotResult` · `serverPivotResultFromLong` · `ServerPivot*` 타입 | `kokotable/engine` |
| `<KokoTable options={{ data: [...] }} />` · `options={{ data: "/api/orders/query" }}`(JSON) | `options={{ rows: [...] }}` · `options={{ endpoint: "/api/orders/query" }}`, `TableRoot options` 도 같다 |
| peer `@tanstack/react-query` · 안쪽 `QueryClientProvider`(`EnsureQueryClient`) | 없앰 — 앱이 다른 데 쓰면 그대로 두어도 된다 |

### 프런트 — 손대야 하는 것

> 이 절의 일부 항목은 1.0 을 만드는 중간의 이름(`defineTable` · `TableScreen` · `KokoTableProvider` · `kokotable/mui` · `h.text` · `createColumnHelper` · `row: { … }`)으로 적혀 있다.
> 1.0.0 에는 이 이름들이 없다. 최종 이름은 위의 [표 선언 — 옛 → 새](#표-선언--옛--새)를 따른다. `kokotable/erp` 진입점도 1.0.0 패키지에 없다.

- **MUI · Mantine 앱은 Tailwind 없이 `kokotable/styles.css` 하나를 불러온다.** 표 화면 유틸리티를 미리 만든 CSS로, 앱 전체 Preflight 없이
  표가 그리는 요소(`koko-*` class 안)만 초기화한다. 앱 시작 파일에서 `import "kokotable/styles.css";`(Mantine 은 `@mantine/core/styles.layer.css` 보다 먼저).
  - `radix-ui` · `cmdk` · `clsx` · `tailwind-merge` 는 선택 peer 에서 `dependencies` 로 옮겨 `kokotable` 과 함께 깔린다. 앱 `package.json` 에서 빼도 된다.
    기본 HTML 표 · 헤드리스 진입점은 이것들을 불러오지 않아 번들은 그대로다.
  - `tailwindcss` 는 선택 peer 로 남는다 — shadcn/ui · Tailwind CSS 앱은 지금처럼 `@import "tailwindcss"; @import "kokotable/theme.css";`.
    MUI · Mantine 앱이 넣던 이 두 줄과 `tailwindcss` 설치는 `kokotable/styles.css` 로 바꿀 수 있다(그대로 두어도 동작한다).
- **렌더러를 런타임 값으로 고른다(키트별 화면 진입점 없앰).** 화면은 `kokotable/table` 한 벌이고, 키트는 Provider 에 넘기는 렌더러 객체다. 옛 화면 감싸개는 남기지 않는다.
  - 없앤 진입점: `kokotable/mui` · `kokotable/mui/virtual`, `kokotable/renderers/{mui,shadcn,tailwind,mantine}/virtual`, 줄임 경로 `kokotable/{shadcn,tailwind,mantine}`.
  - `KokoTable` · `KokoProvider` · `PivotTable` · `FilterInput` 은 `kokotable/table` 에서, `VirtualKokoTable` 은 `kokotable/table/virtual` 에서,
    `EN_LABELS` 는 `kokotable/renderers/core` 에서 가져온다.
  - `kokotable/renderers/<키트>` 는 렌더러 하나만 낸다 — `muiRenderer` · `shadcnRenderer` · `tailwindRenderer` · `mantineRenderer`.
    앱 뿌리에서 `<KokoProvider renderer={muiRenderer}>` 로 넘긴다. 안쪽 `KokoProvider` 에 다른 렌더러를 주면 그 구역은 안쪽 것으로 바뀐다.
  - `Renderer = { parts?, styles?, pivotStyles?, defaults?, Boundary? }`. `parts` 는 기본 부품 12개 + 자리 부품(`TextInput` · `HeaderCell` · `Row` …)
    + 교체 가능한 화면 부품(`SingleSelect` · `ToolbarRow` · `EmptyState` · `DateFilterInput` …). `defineRenderer(base, extra)` 가 둘을 합친다.
    부품 하나만 바꾸기: `defineRenderer(shadcnRenderer, { parts: { Button: MyButton } })`. 렌더러를 직접 만들 때는 키트 폴더 · 빌드 단계 없이
    `defineRenderer(htmlRenderer, { parts: { …기본 부품 12개 }, styles })` 를 앱에서 만든다.
  - `htmlRenderer` 는 이제 `Renderer` — 기본 부품 12개를 꾸밈 없는 HTML 요소로 담은 가장 작은 선언 예다. 옛 부품 묶음은 `htmlComponents` 로 이름이 바뀌었다
    (`htmlRenderer.TextInput` → `htmlComponents.TextInput`). `defineRenderer(htmlRenderer, { TextInput: X })` → `defineRenderer(htmlRenderer, { parts: { TextInput: X } })`.
    `HtmlTable` 의 `renderer` 도 `Renderer` 를 받는다.
  - 없앤 타입: `RendererKit` · `RendererLook` · `RendererSharedPart` · `Kit["shared"]`, 키트별 `look`. 키트 겉모양은 렌더러의 `styles` 와 `defaults` 로 옮겼다.
    새 자리 `title` · `searchHint` · `paginationTotal` · `filterTrigger`(class `koko-title` · `koko-search-hint` · `koko-pagination-total` · `koko-filter-trigger`).
  - `density` 는 `"compact" | "comfortable" | "spacious"`(`DensityLevel`) 외에 숫자 묶음 `DensityValues`
    (`{ cellPx, cellPy, size, filterGap, filterPadding, toolbarGap, toolbarRowGap, paginationPy }`)도 받는다.
  - API 참조 `api-mui*.md` → `api-table*.md`.
- **`filterProps.gridCols` 의 `sm` ~ `xl` 은 창이 아니라 필터 구역의 너비로 고른다**(경계 640 · 768 · 1024 · 1280px). 옆 패널 · 나눈 화면에서 입력칸이
  겹치지 않는다. 창 너비로 맞춰 둔 값은 본문이 창보다 좁은 만큼 한 줄의 수가 줄 수 있다.
- **열 너비를 조절하는 표(기본값)는 셀보다 긴 글을 말줄임표로 자른다.** 옆 셀 위로 겹쳐 그리던 것이다. 마우스를 올리면 전체 글이 나온다.
- **열 머리의 접근명이 보이는 이름이다.** 머리 칸은 `금액`, 메뉴 단추는 `금액 컬럼 메뉴`, 폭 손잡이는 `금액 너비 조절`. 전에는 필드 이름이 섞여
  `금액 amount 컬럼 메뉴 100` 으로 읽혔다. 시험이 `amount 컬럼 메뉴` 로 단추를 찾으면 보이는 이름으로 바꾼다. `getByLabelText("금액")` 은 머리 칸도 찾으므로 입력칸은 역할로 찾는다
  (`getByRole("textbox", { name: "금액" })`).
- 열의 ⋯ 메뉴에 **오름차순 정렬 추가** · **내림차순 정렬 추가**(`sort.addAsc` · `sort.addDesc`)가 생겼다. 다른 열로 정렬 중일 때 나온다. 문구 `sortAddAsc` · `sortAddDesc`.
- 여러 열로 정렬한 중에 한 열의 방향만 바꾸면 그 열이 맨 뒤 기준으로 밀리던 것을 고쳤다.
- `features.multiSort: false` 가 Shift+클릭을 막지 못하던 것을 고쳤다. `sortSource(search, { multi: false })` 로도 끈다.
- 서버 모드에서 그룹을 50개 넘게 펼치면 맨 위와 하위 요청을 끝없이 되풀이하거나 화면이 멈추던 것을 고쳤다.
- 고정한 열끼리도 끌기와 메뉴의 "이동"으로 순서가 바뀐다. 전에는 눌러도 화면이 그대로였다. 고정 구역의 끝에서는 "이동"이 꺼진다.
- 덜 입력한 문자 논리식(`샤워 ∨ `)은 조회하지 않는다 — Enter 는 무시하고, 입력칸을 벗어나면 앞의 조건으로 되돌린다. 전에는 서버가 400 을 냈다.
- 문구 `filterVariant` · `filterStatusImmediateHint` 를 없앴다(필터 이름 옆 "문자 ·", 적용 조건 창의 안내 한 줄). `prevPage` · `nextPage` 가 생겼다.
- 이름은 같고 뜻이 다르던 셋의 이름을 갈랐다:
  - `kokotable` 의 `FilterInput`(타입, `setFilter` 의 입력) → `FilterProps`(열 정의의 `filter` 칸과 같은 타입). `kokotable/mui` 의 `FilterInput`(필터 입력 컴포넌트)은 그대로다.
  - `kokotable/mui` 의 `headerMetaOf` → `headerDefOf`, `HeaderMeta` → `HeaderDefMeta`(헤더 정의 참조만 돌려준다).
    툴팁·정렬까지 돌려주는 코어 `headerMetaOf` · `HeaderMeta` 는 이름 그대로 `kokotable/engine` 으로 갔다(아래).
- **새 진입점 `kokotable/engine`.** `kokotable` 에는 표를 만들고 덮어쓰는 데 쓰는 이름만 남고, 렌더러·프리셋 팩을
  만드는 사람의 이름이 `kokotable/engine` 으로 옮겼다(진입점마다 지금 이름 수는 docs/api.md 의 표). 이름과 뜻은 그대로이고 import 경로만 바뀐다:
  - 필터 엔진 함수(`matchText` · `matchColumnFilter` · `parseTextLogic` · `describeFilter` · `encodeFilterValues` …)와 연산자 표
    (`OPERATORS_BY_VARIANT` · `TEXT_OPERATORS` · `OFFERED_OPERATORS` · `RELATION_CONDITION_OPERATORS` …)
  - 클라이언트 파이프라인(`runClientQuery` · `applySorting` · `groupRows` · `aggregateRows` · `runClientPivot` · `applyTransform` · `getValue` …)
  - 소스 어댑터(`contentSource` · `sortSource` · `paginationSource` · `toFilterSource` …)
  - meta 접근자(`linkOf` · `editOf` · `aggregationOf` · `columnVisibility` · `columnMetaOf` · `deriveOperators` …, `customOf` 만 `kokotable` 에 남음)와
    프리셋 팩 세터(`setRelationColumns` · `setLinearConfig` · `setLinearEditor` · `setScheduleFields` · `setAggRender`), meta 칸 타입(`LinkMeta` · `EditMeta` …)
  - 옮긴 이름 전부는 `tests/api/kokotable-engine.txt`. 옛 팩 세터 `setLink` · `setNumberFormat` 과 단계 세터 `setDependentFilter` · `setCascadeLevels` ·
    `setCustomCascade`(그리고 `customCascadeOf` · `CustomCascadeFilterMeta`)는 1.0 에 없다 — 셀 정의의 `cell.link` · `cell.format`, 열의 `options: cascade(…)` 가 대신한다(아래).
- **열 정의가 1.0 꼴로 바뀌었다**(docs/column-definition.md "옛 → 새"). `ColumnIs*` 프리셋 → 짧은 이름 `h.text` · `number` · `date` · `boolean` ·
  `relation` · `linear` · `schedule` · `composite` · `display`(옛 `ColumnIsCustom`). 선택지는 어느 열에나 `options` 칸으로 준다 —
  `ColumnIsEnum` → `h.text({ options })`, `ColumnIsCascade` · 단계 세터 → `options: cascade({ levels | dependsOn, items })`. ERP 규약 열
  (`ColumnIsIDX` · `ColumnIsSpecificNumber` · `ColumnIsReference` · 공통코드 · 사용자 · 단계)은 `kokotable/erp` 의 `erp.idx` · `erp.specificNumber` ·
  `erp.reference` · `erp.commonCode` · `erp.user` · `erp.cascade`. 모든 열이 `key` · `header` 를 받고(IDX 의 "참조번호", 일정의 기본 `key` 는 없음),
  공통 props 는 같은 이름 빌더 메서드(`header` = `setHeader` …)와 같다. 여러 열을 돌려주던 프리셋(일정 · 합성 · 단계)과 팩의 열은 빌더 하나를 돌려준다.
  `setProps` 는 `meta` 를 받지 않는다 — 앱 자료는 `custom` 칸 · `setCustom`, 타입은 `ColumnCustom` 보강으로 한 번 선언. `createColumnHelper<T>()` 는
  인자를 받지 않고, `builder.column` 은 `build()` 로, 옛 타입 이름(`ColumnParams` · `SizingSpec` · `HeaderOptions` …)은 1.0 이름으로.
- **칸이 보이는 법은 열의 `cell` 묶음 하나다**(docs/cell-definition.md): `format: { decimals, currency, unit }`(숫자 열만) · `chip` · `placeholder` ·
  `ellipsis` · `link` · `tooltip` · `render`, 고치는 법은 `edit`. 옛 자리는 없어졌다 — 숫자 열 맨 위 `decimals` · `currency` · `endAdornment`(→ `unit`) ·
  `editable` · `onCommit`, `ColumnIsLink`(→ `cell.link`), `ColumnIsCustom`(→ `h.display`), `setSizing({ ellipsis })`, 팩 세터 `setNumberFormat` · `setLink`.
- codemod `scripts/codemod/kokotable-props.mjs` 는 npm 패키지에 없다 — 이 저장소를 태그 `v1.2.0` 으로 받아 돌린다.
- `kokotable/legacy` 를 없앴다 — 옛 빌더 변환기(`createLegacyColumnHelper` · `LegacyColumnBuilder`), 옛 URL 포맷 폴백(`legacyUrlFallback` ·
  `decodeLegacyTableParams` · `normalizeLegacySearchState`), 옛 MRT 모양 변환(`toLegacyColumnDefs` …). 옛 `tp=`·`filter=` 링크를 읽어야 하는 앱은
  `urlSync.fallback` 에 자기 디코더를 끼운다(docs/guides/presets-url.md 3.4). 공개 이름 목록 `tests/api/*.txt` 는 맨 윗줄에 `# <진입점> 1.0` 을 단다.
- `kokotable/mui` 가 그리기 도우미를 내보내지 않는다: `pinnedSx` · `groupRowBgColor` · `groupRowHoverColor` · `GROUP_ROW_TINT_STEP` ·
  `GROUP_ROW_TINT_MAX_DEPTH` · `COLUMN_DRAG_TYPE` · `GROUP_DRAG_COLUMN_TYPE` · `GROUP_DRAG_INDEX_TYPE`. 그룹 행 색은 테마 글자색을 따른다(docs/theming.md).
- **행의 칸이 표 정의의 `row` 묶음으로 모였다**(docs/guides/rows.md). 옛 자리는 없어졌다:
  `getRowId` → `row.id`, `features.selection` → `row.select`(`selectOnRowClick` → `onRowClick`, `canSelect` → `can`),
  `features.expand` + `TableScreen slots.detailPanel` → `row.detail: { render, can, expandAll }`(`canExpand` → `can`),
  `features.rowActions` · `TableScreen slots.rowActions` → `row.actions`(작업 목록 `[{ id, label, onClick }]` 이면 오른쪽 클릭 메뉴에도 붙는다),
  `features.rowNumbers` → `row.numbers`. 행 콜백(`can` · `render` · 작업의 `onClick` · `show`)은 TanStack `Row` 가 아니라 **행 자료 `T` 와
  `{ id, index, selected, expanded }`** 를 받는다 — `row.original` 을 `row` 로. 선택은 `row.select.selected` · `onSelectedChange`(행 id 목록)로
  앱이 쥘 수 있고, 행 id 가 없으면 행 자료의 `id` 칸, 그것도 없으면 순번(선택·펼침을 켠 표는 한 번 경고)이다. 쪽을 넘긴 선택은 id 로 기억해
  선택 바의 수 · `getSelectedRows()` · 내보내기 `getSelectedData()` 가 모든 쪽의 고른 행을 낸다. codemod `move-row-bundle` 이 `defineTable` 의
  `getRowId` · `selection` · `rowNumbers` · `rowActions` 를 옮기고, 펼침과 `TableScreen` 의 행 슬롯은 경고만 한다.
- 칸 오류 `fieldErrors` 의 바깥 키가 쪽 안 순번(`row.index`)에서 **행 id**(`row.id`)로 바뀌었다 — 정렬·쪽 넘김 뒤에도 오류가 그 행에 붙는다
  (`getCellError(fieldErrors, rowId, columnId)` 도 행 id 를 받는다). 순번으로 모으던 오류는 행 id 로 바꿔 넘긴다. react-hook-form 배열 필드의
  오류를 그대로 넘기던 화면은 한 줄이다(폼 배열이 표 자료와 같은 차례일 때):
  `Object.fromEntries(Object.entries(errors.rows ?? {}).map(([i, e]) => [String(rows[Number(i)].id), e]))`(`String(….id)` 자리에 그 표의 행 id 를 만드는 식) — docs/guides/editing.md 6절.
- 같은 개념은 프런트 이름 한 벌로 — 요청 모양은 그대로다. 피벗 `agg` 는 열 `agg` 와 같은 소문자 id(`"sum"`)가 기본 이름이 되었고
  대문자(`"SUM"`)도 그대로 받는다(값 키는 여전히 `amount_SUM`). 그래서 `AGG_FUNCS_BY_TYPE`(`kokotable/engine`)가 소문자를 낸다 —
  대문자와 견주던 코드는 소문자로 견준다. 관계 조건의 크기 비교는 열 필터와 같은 `greaterThanOrEqualTo` · `lessThanOrEqualTo` 가 기본 이름이고
  (`RELATION_OPERATORS_BY_TYPE` 도 그것을 낸다) 옛 `greaterThanOrEqual` · `lessThanOrEqual` 도 받는다. 식 열 안내서 주소는
  `guides/formula-columns` 로 바뀌었고 옛 주소는 새 주소로 보낸다.

### 프런트 — 더한 것

- **새 진입점 `kokotable/renderers/core`(화면 계약).** 표의 자리마다 값 · 상태 · 바꾸기 함수를 내는 React 훅(`useHeaderCell` · `useFilterInput` ·
  `useTextFilter` … · `useTableBody` · `useRow` · `useCell` · `usePagination` · `useGroupingBar` · `useColumnMenu` · `useTableScreen` …)과
  `KokoHeadlessProvider`, 자리 이름 · class(`KOKO_TABLE_SLOTS` · `KOKO_SLOT_CLASSES` · `slotClass`). MUI · emotion 을 끌고 오지 않는다.
  MUI 화면의 부품은 이제 이 훅을 읽어 그리기만 한다 — `kokotable/mui` 의 공개 이름 · 모습 · 동작은 그대로이고 손댈 것은 없다.
  다른 화면 키트로 그리는 법은 docs/guides/headless.md, 이름 전부는 docs/api-renderers-core.md.
- 훅 · 부품이 든 모듈 첫 줄에 `'use client'` 를 붙였다(빌드 결과에도 남는다). Next.js App Router 의 서버 컴포넌트가 `TableScreen` 같은
  부품을 감싸개 없이 부른다. 묶음 진입점(`kokotable` · `kokotable/mui` …)에는 붙이지 않아 `buildColumns` · `createColumnHelper` · `defineTable`
  같은 순수 함수는 서버 컴포넌트에서도 그대로 부른다.
- 자리 스타일: 표와 둘레의 자리마다 `slotProps.<자리>`(표의 prop·`KokoTableProvider`, 행·열을 받는 함수 꼴도)로 `sx`·`className`·MUI props 를 걸고, 모든 자리에 class `koko-<자리>`, 행·칸에 상태 class `koko-selected`·`koko-editing`·`koko-error`·`koko-pinned` 가 붙는다. 지금 있는 통로는 그대로 동작하고, 같은 자리에 `slotProps` 를 같이 주면 `slotProps` 가 이긴다. 피벗 표는 `PivotTable slotProps`(`headerCell`·`row`·`cell`·`totalRow`)로 받는다 — 자리 이름과 예는 docs/theming.md '자리 스타일'.
- Provider `defaults.filterInput`(`variant`·`size`)으로 내장 필터 입력의 모양·크기를 앱 전체에서 정한다(기본은 지금처럼 밑줄 모양·small).
- 밀도(`density`)가 필터 구역·툴바·페이지네이션 여백까지 정한다. compact·comfortable 을 준 화면은 둘레 간격이 좁아지고, 밀도가 없거나 spacious 면 지금 그대로다.
- 숫자 칸과 내보내기가 `cell.format.currency`(앱 로캘의 통화 표기, `ko-KR` 에 `KRW` 면 `₩1,000`)와 `unit`(숫자 뒤 글자, `1,000개`)을 그린다.
  소수 자릿수만 준 열의 내보내기는 지금처럼 날값(`1234`)이다(docs/cell-definition.md 1절).
- `useExportFormatters()`(`kokotable/mui`)가 Provider `labels.ui` 를 싣는다 — `useTableExport(table, adapter, { formatters })` 로 넘기면 참거짓 열의
  내보내기가 Provider 문구를 따른다(`EN_LABELS` 면 `True`·`False`). 넘기지 않으면 정의의 기본 문구(`참`·`거짓`)다.
- 공개 이름 목록 `docs/api.md`(API 목록) — `npm run api:surface` 가 진입점마다 이름·종류·JSDoc 첫 문장으로 만들고, `--check` 가 낡은 목록을 막는다.

### 프런트 — 고친 것

- `moduleResolution: "nodenext"`(또는 `node16`)인 앱에서 배포본 타입이 일부 빠지던 결함. 빌드 뒤처리(`scripts/fix-esm-extensions.mjs`)가
  `.d.ts` 의 상대 `declare module "../../types/filterKind"` 와 `import("..")` 에 `.js` · `/index.js` 를 붙이지 않아, 내장 kind id 보강
  (`FilterKindRegistry` 의 `"text"` 등)이 사라져 `filter: { kind: "text" }` 가 타입 오류가 나고 `ColumnIsCascade` 등의 props 타입이
  풀리지 않았다. 이제 둘 다 고쳐 쓴다. `bundler` 해석을 쓰는 앱은 원래 영향이 없었다.
- 다크 모드에서 흰 띠가 남던 고정 색 일곱 곳(칸 오류 표시, 표 바탕, 고정 열, 행, 표시 전용 열, 필터 상태 창, 기간 달력)을 앱 테마의
  의미 토큰으로 바꿨다. 고정 열 칸은 행의 바탕을 물려받아, 앱이 선택·hover 행 색을 바꾸면 고정 칸도 같은 색이 된다.

### 백엔드 `koko-table-server` 0.101.0 (2026-12-22)

태그 `server-v0.101.0` 으로 설치한다. 계약은 0.102.0 이다. 저장소 안의 위치가 `server` 에서 `servers/python` 으로 바뀌었으므로, 옛 설치 주소를 쓰던 앱은
주소의 `subdirectory` 도 함께 바꾼다([설치](demo-site/docs/server/README.md)).

- **결과가 달라진다:** N:1 열로 정렬 · 그룹 · 필터해도 부모가 없는 행을 남긴다. 예전에는 고객 없는 주문이 빠졌다.
- **오류가 난다:** 해석하지 못한 조건은 말없이 넘기지 않고 400 으로 거절한다.
- DATE 열(시각 없는 날짜)에 날짜 필터를 걸면 그 날의 행이 빠지던 결함 — 날짜만 준 값은 DATE 열에서도 그 날 전체다.
- 숫자 가상 열로 거르면 500 이던 결함.
- 참 개수 집계 `count_true` 가 참이 하나도 없는 그룹에서 `null` 이던 것 — 이제 `0`(클라이언트 모드와 같다).

### 계약 0.101.0 — 전역 검색 대상 열 (네 백엔드 함께)

- 요청의 소스 부분(표 · 피벗 공통)에 선택 칸 `globalFilterFields?: string[]` 를 더했다. 프론트는 **검색어가 있을 때만** 표 옵션 `searchIn`(없으면 선언한 글자 열)을 싣는다 — 검색어가 없으면 옛 서버 · 새 서버의 답이 같다.
- 서버는 받은 목록과 자기가 허용한 열(Python `global_filter_columns`, 없으면 경로 경계 안의 글자 열 + N:1 대상 / Node · Rust · Java 표의 `globalSearch`)이 겹치는 열만 찾고, 허용 밖 이름은 오류 없이 버린다. 실제로 본 열을 응답 `meta.globalFilterFields` 로 돌려준다. 목록이 없으면 지금과 같다.
- **바뀌는 점:** 새 프론트와 새 서버를 함께 쓰면 서버 모드의 검색 범위가 '경계 안 글자 열 + N:1 대상'에서 '화면에 선언한 글자 열'로 좁아진다. N:1 대상(`supplier.name` 등)도 찾으려면 `searchIn` 에 적는다.
- 옛 서버(목록을 모름)에 붙거나 서버가 이름을 버리면 개발 모드에서 경고가 한 번 뜬다. conformance 케이스 `tests/conformance/cases/global-fields.json`.

### 새로

- **shadcn/ui 화면** `packages/renderers/shadcn/` — `kokotable/renderers/core` 훅 위의 shadcn 레지스트리 32항목(표 블록 `koko-table` · 긴 목록 `koko-table-virtual` …).
  npm 이 아니라 `npx shadcn add https://kokotu0.github.io/kokotable/r/koko-renderer.json` 으로 앱에 복사된다(docs/guides/shadcn.md).
- **Node 백엔드** `koko-table-server-node`(`servers/node/`, Kysely — SQLite · PostgreSQL)와 **Rust 백엔드** `koko-table-server-rs`(`servers/rust/`,
  SeaQuery + sqlx, axum 도우미). npm · crates.io 에는 아직 내지 않았다(docs/guides/backend-node.md · backend-rust.md).
- **공통 시험 묶음** `tests/conformance/` — 씨앗 DB(SQLite · PostgreSQL) · 서버 케이스 251건과 HTTP 실행기 `npm run conformance -- <주소>`. 클라이언트 모드 엔진은
  그중 207건을 검사한다(`knownClientGap` 1건은 서버 답과 다른지 확인). CI 의 `conformance` · `server-node` · `server-rust` 잡이 Python · Node · Rust 를 검사한다(docs/guides/conformance.md). 예전 케이스 파일
  `packages/core/src/filters/parity.cases.json` · `quantile.cases.json` 은 이 묶음으로 옮겼다.

## 0.100.0 (2026-12-04) — 프런트 `kokotable` · 백엔드 `koko-table-server` 함께

**깨지는 변경이 있다.** 보안 수정(서버 경로 경계·프런트 입력 정규화)과 ERP 규약 프리셋 분리. 계약 버전(`CONTRACT_VERSION`)은
0.95.0 그대로다 — 요청 모양은 같고, 스키마에는 `pageIndex`·`pageSize`·`offset`·`limit` 의 `minimum: 0` 과 strict 모델의
`additionalProperties: false`(이미 거부하던 것)만 더해졌다.

### 프런트 — 손대야 하는 것

- **ERP 규약 프리셋이 `kokotable/erp` 로 나갔다.** 코어 `createColumnHelper` 는 조회기(`commonCodeLookup` · `userLookup` ·
  `activeOnly`)를 받지 않는다. 바꾸는 법은 import 한 줄이다:
  `createColumnHelper<T>({ commonCodeLookup, userLookup })` → `createErpColumnHelper<T>({ commonCodeLookup, userLookup })`
  (`import { createErpColumnHelper } from "kokotable/erp"`). 다른 팩과 겹쳐 쓰려면 `createColumnHelper<T>().extend(erpColumnPresets<T>(deps))`.
  `CommonCodeLookup` · `CommonCodeOption` · `UserLookup` · `commonCodeKind` · `commonCodePathOf` · `setCommonCodePath` 도 `kokotable/erp` 에서.
  계층 선택지(`setDependentFilter` · `dependentFilterOf` · `DependentFilterMeta`)는 코어에 남는다.
  `kokotable/legacy` 의 `createLegacyColumnHelper({ commonCodeLookup })` 는 이 팩을 얹어 돌려주므로 **그대로 돈다**.
- 코어 `ColumnIsCascade` 는 `codePath` 대신 `options` 를 받는다 — 공통코드 경로로 채우는 `ColumnIsCascade({ codePath })` 는 ERP 팩 쪽이다.
- **공유 링크(`tp=`·옛 `filter=`)·뒤로/앞으로·프리셋 복원 값은 `sanitizeSearchState` 를 거친다.** 정의에 없는 컬럼·허용하지 않는
  연산자·`__proto__` 키는 버리고, `pageSize` 는 1000(또는 앱 기본 pageSize)으로 줄이며, "전체"(`PAGE_SIZE_ALL`)는 기본으로 막는다.
  넓히려면 `defineTable({ urlSync: { sanitize: { maxPageSize, allowAll } } })`. 모양이 틀린 링크는 더 이상 화면을 죽이지 않는다.
  단 **정의가 직접 쓴 `initial`·`initialOperators`**(그리고 프리셋을 고를 때 지금 걸린 상태)는 믿는다 — 선언 안 된 범위 조건·`PAGE_SIZE_ALL` 도
  새로고침·뒤로/앞으로·프리셋 뒤에 그대로다. 마운트 때 기본 프리셋을 직접 읽는 앱은 `presetToSearchInitial(preset, columns, 정의의 initial)`.
- **CSV 내보내기**는 `= + - @` 탭·CR 로 시작하는 글자 셀·헤더 앞에 `'` 를 붙인다(수식 주입 방어). 끄려면 `toCsv(data, { escapeFormulas: false })`.
- **링크 셀**은 `/` 로 시작하는 앱 안 경로(`//`·`/\` 제외)와 `?…`·`#…` 만 링크가 된다. 외부 `http(s)` 는 `ColumnIsLink({ external: true })`.
  통과하지 못한 주소는 글자만 그리고 `onNavigate` 에도 걸러진 값만 간다.
- **zustand peer 가 없어졌다** — 사용자 설정 기억은 내장 스토어다. 저장 형식이 같아 이미 남은 기억을 그대로 읽는다.
  `TableMemoryStore` 는 zustand `StoreApi` 와 같은 모양(`getState · getInitialState · setState · subscribe`)이다.

### 프런트 — 고친 것 · 더한 것

- 컴포넌트 안에서 컬럼을 매 렌더 새로 만들면 `TableScreen` 이 "Maximum update depth exceeded" 로 죽던 결함. `setTableColumns` 가
  변환 함수(`(base) => columns`)도 받고, `TableScreen` 은 변환을 한 번 등록한다. 컬럼 **정의**만 바뀌어도 행이 다시 그려진다(옛 셀이 남던 결함).
- `configureTableDefaults({ locale })` — 숫자·날짜 표기 로캘(기본 `ko-KR`, 지금과 같다). `formatLocaleNumber` · `formatLocaleDate`.
- `EN_LABELS` — 영문 문구 한 벌(`<KokoTableProvider labels={EN_LABELS}>`). 페이지네이션·전역검색 문구가 `labels.ui` 로 들어왔다
  (`totalCount` · `rowsPerPage` · `pageSizeOption` · `goToPage` · `goToPageInput` · `globalFilterLabel` · `globalFilterPlaceholder` · `searchPending`).
  고급 위젯(가상 컬럼 다이얼로그·프리셋 바·필터 상태 모달) 일부는 아직 한국어다.
- `sanitizeSearchState` · `safeLinkHref` · `escapeSpreadsheetFormula` 를 내보낸다.
- 연산자를 바꾸면 값을 새 연산자 모양으로 옮긴다(`v` ↔ `[v]`, 일정 "그 날 포함 d" ↔ "기간 겹침 [d, d]"), 옮길 수 없으면 지운다.
  자동 조회에서는 값이 걸린 열의 연산자 변경도 바로 다시 조회한다(예전엔 다음 입력까지 반영되지 않았다).

### 백엔드 `koko-table-server` — 손대야 하는 것

- **클라이언트가 이름 댈 수 있는 경로에 경계가 생겼다(기본 켜짐).** 넘겨준 모델의 일부가 곧 범위다 — `response_model` 의 필드
  (중첩 모델이면 관계 경로까지), 없으면 루트 컬럼만, `from_selectable` 이면 그 컬럼 전부. 밖의 경로로 필터·정렬(`key` 포함)·그룹·
  집계·가상 컬럼을 걸면 400. 넓히는 법: `extra_paths=[…]`(더하기) · `allowed_paths=[…]`(바꾸기, `"items.*"`) ·
  `ALLOW_ALL_PATHS`(옛 동작, 이행 기간용). 3 hop 초과·`_` 로 시작하는 마디는 언제나 거부.
- `global_filter_columns` 가 경계 밖이면 `TableQuery` 를 만들 때 `ValueError` — 기동 시점에 드러난다.
- 전역검색 자동 탐색은 경계 안의 컬럼만 본다(FK 대상은 그 N:1 관계가 열려 있을 때만).
- 1:N 관계를 지나는 경로(필터·정렬·그룹·관계/선형 필터·전역검색)는 soft delete 된 자식을 세지 않는다.
  끄려면 `relationship_deleted_columns={"items": None}` 또는 `load_deleted=True`.
- `%`·`_`·`\` 는 LIKE 에서 글자 그대로다(클라이언트와 같은 결과).
- 입력 오류는 400/422 다 — 가상 컬럼 수식 오류(예전 500, 메시지에 물리 컬럼 목록이 실렸다), GET `filter_json` 형식 오류, 음수 페이지.
- 요청 상한 `TableLimits`(`max_group_expansion_limit` 기본은 `max_page_size` 를 따름 · `max_in_list` 10000 · `max_text_length` 1000 · `max_path_depth` 3 ·
  `max_filter_json_bytes` 64KB · `max_page_size` 기본 끔) — 넘으면 400.
- 스코프 훅: `TableQuery.run(…, where=…)`, `table_query_router(…, scope=<의존성>)` — 목록·건수·그룹·집계 모두에 걸린다.
- `response_to_json(response)` — REST 라우터와 같은 JSON 봉투(dict)를 만든다. GraphQL `JSON` 스칼라·웹소켓처럼 dict 를 그대로
  넘기는 전송용. GraphQL 로 붙이는 예제(`server/examples/graphql_app.py`, Strawberry)와 문서 `docs/graphql.md` — 프런트 계약 요청
  17종이 REST 와 같은 봉투를 받는지 `tests/test_graphql_example.py` 가 본다(dev 의존에 `strawberry-graphql[fastapi]`).
- `scheduleContains` 의 상한이 반열린 `< D+1` 이 됐다 — 다음 날 00:00 에 시작하는 일정은 그 날에 들지 않는다(클라이언트·`scheduleOverlaps [D, D]` 와 같다).
- 이행 순서는 `server/README.md` 와 `server/docs/migration-from-erp.md` 의 표.

### CI

- `publish` · `publish-server` · `pages`: 의존성 설치·테스트 job 과 OIDC 배포 job 을 나눴다. npm 은 `11.21.3` 으로 고정.
- `pages`: 랜딩·문서·라이브 데모(`site/`)와 Storybook 을 GitHub Pages 로 낸다.

## 0.99.4 (2026-11-02)

깨지는 것 없음 — 추가만 (ERP R98).

- **`editing.activate: "always"`** — `cell` 모드에서 편집 가능한 칸을 처음부터 입력으로 그린다. 셀 어디를 눌러도 그 칸
  입력에 포커스가 가고, Enter/포커스 이탈에 **값이 바뀐 경우만** `onCommit` 이 불린다. Escape 는 원래 값으로 되돌린다.
  앱 기본(`configureTableDefaults({ editActivate })`)에도 줄 수 있지만 보통은 문서 줄 표에만 표 단위로 준다.
- 타입 `EditActivate`(`"doubleClick" | "singleClick" | "always"`) 를 `kokotable` 이 내보낸다.

## 0.99.3 (2026-10-07)

깨지는 것 없음 — 추가와 결함 하나.

- **`useTable(definition)`**(`kokotable/query`) — 정의의 모드(`mode`, 없으면 `server` 유무)를 보고 서버·클라이언트 조립을 고른다.
  반환 `UseTableResult` 는 `mode` 로 갈리고 서버면 `query` 가 있다. 마운트된 동안 모드가 바뀌면 던진다(`key` 로 새로 마운트).
  클라이언트 조립은 **`useClientTable`**(`kokotable`) 이 새 이름이고, `useTableFromDefinition` 은 그 별칭으로 남는다.
- **`configureTableDefaults({ getRowId })`** — 정의에 `getRowId` 를 안 적은 모든 표의 행 식별자. 정의 → `tableOptions.getRowId`
  → 앱 기본 → 행 순번 순이다. 서버 + 선택/확장인데 셋 다 없을 때의 경고는 `defineTable` 이 아니라 **조립할 때** 표마다 한 번 낸다
  (정의가 모듈 상수라 앱 기본보다 먼저 만들어져 거짓 경고가 났다).
- **결함: `configureTableDefaults({ pageSize })` 가 아무 데도 안 닿았다** — 선언만 있고 검색 상태는 내장값 30 을 썼다.
  이제 첫 상태·검색 뒤 페이지·프리셋 복원·서버 그룹 첫 페이지가 이 값을 쓴다(`defaultPagination()` 을 core 가 내보낸다).
  **30 이 아닌 값을 넣어 둔 앱은 이번에 처음으로 그 값이 적용된다.**

## 0.99.2 (2026-10-04)

깨지는 것 없음 — 추가만 (ERP R90).

- `TableScreen` 이 그룹 줄 행 메뉴 "N단계까지 펼치기 / 하위 펼치기" 를 기본으로 단다 — **그 노드 아래만** 펼친다.
  클라이언트(`useGrouping`)·서버(`useServerGrouping`) 그룹핑 둘 다. 새 `ExpandState.expandNodeToDepth?(path, depth)`
  (선택 항목 — 직접 만든 `ExpandState` 는 없어도 된다)와 `isPathWithin(path, scope)` 를 core 가 내보낸다.
  `TableContent` 를 직접 쓰면 `onExpandGroupToDepth={(depth, node) => group.expand.expandNodeToDepth?.(node.path, depth)}`.
- 그룹 모드 말단 줄의 묶인 열 셀을 비울 수 있다: `TableContent groupedLeafCells` / Provider `defaults.groupedLeafCells`
  = `"show"`(기본, 지금 그대로) · `"hide"`(칸은 남기고 값을 그리지 않는다).

## 0.99.1 (2026-10-04)

깨지는 것 없음 — 추가만.

- 그룹 줄 값 옆 건수 `(n)` 을 고를 수 있다 (ERP R89): `TableContent groupCount` / Provider `defaults.groupCount`
  = `"always"`(기본, 지금 그대로) · `"multiple"`(한 건짜리 묶음의 `(1)` 을 뺀다) · `"never"`.
  아직 모르는 건수(숫자가 아닌 값)는 `"multiple"` 이어도 지금처럼 그린다. 타입 `GroupCountDisplay` 를 내보낸다.

## 0.99.0 (2026-10-04)

### ⚠️ 깨지는 변경 — 그룹 기준은 열이 직접 켠다 (ERP R88)

열의 그룹 가능 여부 **기본값이 false** 가 됐다. `enableGrouping: true`(`setGroup(true)`)를 선언한 열만
그룹 기준 후보다. 판정은 `isGroupableColumn(column)`(core, `column.enableGrouping === true`) 하나이고
세 경로가 모두 이것을 쓴다:

- 열 머리 메뉴 "그룹 기준에 추가"
- 그룹 바 "+" 목록
- 머리를 그룹 바로 끌어 놓기 (`HeaderCell draggableGroup`)

**없어진 것** — dataType 추측. 전에는 그룹 바가 숫자·날짜·일시 열을 빼고 나머지(텍스트·enum·boolean…)를
선언 없이 후보로 올렸고, 메뉴는 `enableGrouping !== false` 면 받아 줘서 두 경로의 답이 달랐다.

**소비 앱이 할 일** — 묶을 열에 `setGroup(true)` 를 단다. 달지 않으면 그 열은 메뉴·+·끌기 어디에서도
안 나온다. 손으로 쓴 정의라면 `enableGrouping: true`.

```ts
helper.ColumnIsEnum({ key: "channel", header: "채널", options }).setGroup(true),
helper.ColumnIsNumber({ key: "item_idx", header: "품목" }).setGroup(true), // 번호도 선언하면 묶인다
helper.ColumnIsDate({ key: "work_date", header: "작업일" }).setGroup(true), // 날짜도
```

- `grouping.initial` 이나 앱 코드로 직접 넣은 그룹은 그대로 걸린다 — 후보 판정은 사용자가 고르는 경로에만 쓴다.
- 헤더 정의의 `rules.canGroup` 은 여전히 그 헤더(메뉴·끌기)에서 선언을 덮어쓴다. 그룹 바 "+" 는 헤더 규칙을 모른다.

### 고침

- 그룹 바 칩 라벨이 후보 목록이 아니라 **전체 열**에서 헤더를 찾는다 — 후보가 아닌 열로 묶여 있어도
  `1. item_idx` 처럼 id 로 새지 않는다.
- 그룹 바가 다단 헤더(중첩 `columns`) 안의 열도 후보·라벨로 읽는다.
- core 가 `isGroupableColumn` · `flattenColumnDefs` · `isColumnGroupDef` 를 내보낸다.
