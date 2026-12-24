# 기능 둘러보기

kokotable로 할 수 있는 일을 예제로 하나씩 보여 주는 글입니다. 필요한 기능을 찾으면 예제 아래의 링크에서 쓰는 법을 읽으세요. 모든 예제는 같은 온라인 쇼핑몰의 주문 데이터를 씁니다.

<a id="예제-쓰는-법"></a>

## 예제 보는 법

예제 위의 **코드 보기**를 누르면 지금 화면을 만든 코드가 나옵니다. 서버 모드에서는 **요청** 탭에서 서버로 보낸 내용도, **서버 코드** 탭에서 그 요청에 답하는 서버를 만드는 코드도 볼 수 있습니다. 휴대폰에서는 이 탭들이 한 줄에 나오고, 옆으로 밀면 나머지가 보입니다.

화면 상단 오른쪽에 있는 설정 버튼(예: **서버 · Python · MUI**, 휴대폰에서는 **MUI**)을 누르면 모든 예제의 환경을 한 번에 바꿀 수 있습니다.

| 설정 | 고르는 것 |
|---|---|
| **데이터 모드** | 서버가 조회할지, 브라우저가 처리할지([차이](guides/data-modes.md)) |
| **백엔드** | 데이터를 줄 서버(Python · Node · Rust · Java) |
| **서버 코드** | **서버 코드** 탭에 보일 코드. 데이터베이스(SQLite · PostgreSQL), 연결 방법(준비된 라우터 · 직접 만든 주소), 사용자별 권한 조건을 고릅니다. 공개 사이트에서는 서버 언어도 여기서 고릅니다. 그 언어에 없는 것은 고를 수 없습니다. 보이는 코드만 바뀌고, 예제가 조회하는 데이터베이스는 그대로입니다. |
| **렌더러** | 화면을 그릴 UI 라이브러리([MUI](guides/mui.md) · [shadcn/ui](guides/shadcn.md) · [Tailwind CSS](guides/tailwind.md) · [Mantine](guides/mantine.md)) |
| **필터 적용** | **자동**은 값을 바꾸는 즉시, **검색 버튼**은 검색 버튼을 누를 때 적용합니다. |
| **그룹 열 배치** | 그룹으로 묶은 열을 맨 앞으로 모을지, 본문에서 뺄지 |
| **그룹 더 보기** | 그룹을 펼치거나 더 볼 때 한 번에 보일 행 수 |
| **화면 모드 · 팔레트** | 문서와 표의 밝기와 색 |
| **행 밀도 · 셀 좌우 여백 · 구분선 · 행 줄무늬** | 표의 모양 |

### 설정 링크 복사하기

**설정 링크 복사**를 누르면 지금 보는 글과 설정이 담긴 주소가 복사됩니다. 필터나 선택한 행은 담기지 않습니다. 주소의 `renderer` 값은 `mui`, `shadcn`, `tailwind`, `mantine` 중 하나입니다.

### 서버 모드를 내 컴퓨터에서 켜기

공개 사이트의 예제는 모두 브라우저에서 계산합니다. 서버 모드로만 여는 편집 예제도 브라우저가 서버 대신 답합니다. 서버가 조회하는 모습과 요청, 응답, SQL을 보려면 데모 서버를 내 컴퓨터에서 켜세요. Node.js 24와 [uv](https://docs.astral.sh/uv/getting-started/installation/)가 필요합니다. 명령은 macOS와 Linux 기준이고, Windows에서는 WSL에서 실행합니다.

1. 저장소를 받아 설치합니다.

   ```bash
   git clone https://github.com/kokotu0/kokotable.git
   cd kokotable
   npm ci
   uv venv --python 3.13 servers/python/.venv
   uv pip install -e "./servers/python[fastapi]" uvicorn --python servers/python/.venv/bin/python
   ```

2. 서버를 켭니다. 처음 한 번은 주문 3만 건을 만드느라 시간이 걸립니다.

   ```bash
   npm run demo:server
   ```

3. 같은 폴더에서 터미널을 하나 더 열어 사이트를 켭니다.

   ```bash
   npm run site:dev
   ```

4. 브라우저에서 `http://localhost:5173`을 엽니다. 상단 설정 버튼에 **서버 · Python · MUI**가 보이면 서버에 연결된 것입니다.

Node, Rust, Java 서버로 켜는 법은 [저장소 README](https://github.com/kokotu0/kokotable#문서-데모의-서버-선택)에 있습니다.

## 데이터 다루기

<a id="두-모드"></a>

### 브라우저와 서버의 결과 비교하기

주문 3만 건을 두 방식으로 조회합니다. **서버 표**는 한 페이지씩 받고, **클라이언트 표**는 전부 받아 브라우저에서 처리합니다. 같은 조건을 걸면 같은 주문이 남습니다.

<!-- example: compare/orders-30k -->

쓰는 법: [클라이언트 · 서버 고르기](guides/data-modes.md)

<a id="서버-모드--요청--sql--응답"></a>

### 서버에서 조회하기

필터를 바꾸고 **요청**과 **SQL** 탭을 보세요. 화면에서 고른 조건이 SQL로 바뀌어 실행됩니다.

<!-- example: server-mode/request -->

쓰는 법: [서버 모드](guides/server-mode.md)

<a id="쪽-크기-바꾸기"></a>

### 페이지 나누기

한 페이지에 보여 줄 행의 수를 바꿉니다. 페이지 번호 대신 [끝까지 내리면 이어 받는 무한 스크롤](guides/pagination-virtualization.md#무한-스크롤--infinite)도 고를 수 있습니다. 행이 수천 개면 [보이는 행만 그리는 가상화](guides/pagination-virtualization.md#가상화--virtualkokotable)를 쓸 수 있습니다.

<!-- example: pagination-virtualization/page-size -->

쓰는 법: [페이지 · 가상화](guides/pagination-virtualization.md)

<a id="필터--데이터-종류마다-다른-입력"></a>
<a id="필터-종류별-기본-연산자"></a>
<a id="필터"></a>

## 찾기

### 열마다 필터 걸기

열의 종류에 맞는 필터가 자동으로 나옵니다. 금액은 범위로, 날짜는 달력으로, 상태는 목록으로 고릅니다.

<!-- example: filters/kinds -->

쓰는 법: [필터 개요](guides/filters.md)

<a id="구조-값-필터"></a>

### 주문 안의 품목으로 찾기

주문 하나에 품목이 여러 개일 때도 거를 수 있습니다. **이어폰 5개 초과**를 켜면 이어폰을 5개 넘게 담은 주문만 남습니다.

<!-- example: filters-structured/relation-items -->

쓰는 법: [구조 값 필터](guides/filters-structured.md)

<a id="종속-필터"></a>

### 앞에서 고른 값에 따라 선택지 줄이기

상품 분류를 고르면 상품 목록에 그 분류의 상품만 남습니다.

<!-- example: filters-cascade/category-product -->

쓰는 법: [종속 필터](guides/filters-cascade.md)

<a id="전역-검색"></a>

### 여러 열을 한 번에 검색하기

찾는 말이 어느 열에 있는지 모를 때 씁니다.

<!-- example: search/fields -->

쓰는 법: [전역 검색](guides/search.md)

<a id="정렬"></a>

### 정렬하기

헤더를 누르면 정렬됩니다. 다른 헤더의 ⋯에서 **정렬 추가**를 고르거나 Shift를 누른 채 누르면 기준이 하나 더 생깁니다. 이 예제는 같은 상태끼리 다시 금액순으로 정렬합니다.

<!-- example: sorting/multi -->

쓰는 법: [정렬](guides/sorting.md)

<a id="묶고-요약하기"></a>

## 요약하기

<a id="그룹핑"></a>

### 같은 값끼리 묶기

주문을 채널로 묶고 그 안에서 고객 등급으로 다시 묶습니다.

<!-- example: grouping/nested -->

쓰는 법: [그룹핑](guides/grouping.md)

<a id="집계"></a>

### 그룹마다 합계와 평균 보기

그룹 줄에 합계, 평균, 개수 등을 표시합니다.

<!-- example: aggregation/sum-avg -->

쓰는 법: [집계와 합계 줄](guides/aggregation.md)

<a id="피벗--행-축--열-축-교차표"></a>

### 피벗으로 행과 열 비교하기

채널을 행에, 분기를 열에 놓고 금액을 비교합니다. 행과 열이 만나는 셀에 그 채널, 그 분기의 금액 합계가 나옵니다.

<!-- example: pivot/channel-quarter -->

쓰는 법: [피벗](guides/pivot.md)

## 열 다루기

<a id="열-배치"></a>

### 열을 고정하고 옮기기

표를 가로로 밀어도 주문번호와 고객은 왼쪽에 남습니다. 열의 순서와 너비를 바꾸거나 숨길 수도 있습니다.

<!-- example: column-layout/pinning -->

쓰는 법: [열 배치](guides/column-layout.md)

<a id="식-열"></a>

### 사용자가 식으로 열 만들기

화면에서 `{amount} / {quantity}` 같은 식을 입력하면 열이 생깁니다. 이 열로도 정렬하고 거를 수 있습니다.

<!-- example: formula-columns/basic -->

쓰는 법: [식 열](guides/formula-columns.md)

<a id="계산-열"></a>

### 개발자가 계산한 열 넣기

품목 금액처럼 항상 필요한 계산은 코드에 미리 적어 둡니다.

<!-- example: computed-columns/server-fields -->

쓰는 법: [계산 열](guides/computed-columns.md)

<a id="행-펼침"></a>

## 행 다루기

### 행을 펼쳐 자세히 보기

주문을 펼치면 그 주문의 품목이 나옵니다.

<!-- example: rows/detail-items -->

쓰는 법: [행 다루기](guides/rows.md)

<a id="선택--행-작업"></a>
<a id="여러-주문-한꺼번에-처리하기"></a>
<a id="한-주문의-메뉴-열기"></a>

### 행마다 메뉴 달기

행 끝의 ⋮를 누르면 그 주문으로 할 수 있는 일이 나옵니다. 여러 주문을 골라 한꺼번에 처리하는 방법은 [행 선택 예제](guides/rows.md#example-rows-selection)에 있습니다.

<!-- example: menus/row-actions -->

쓰는 법: [메뉴 · 행 작업](guides/menus.md)

<a id="남기고-내보내기"></a>
<a id="편집"></a>

## 고치고 내보내기

### 셀에서 바로 고치기

셀을 두 번 누르면 값을 고칠 수 있습니다. 바뀐 값은 앱이 받아서 저장합니다.

<!-- example: editing/cell-kinds -->

쓰는 법: [편집](guides/editing.md)

<a id="내보내기"></a>

### 파일로 받기

고른 주문을 CSV나 엑셀 파일로 받습니다. 페이지를 넘겨 가며 골라도 선택이 유지됩니다.

<!-- example: export/selected-files -->

쓰는 법: [내보내기](guides/export.md)

<a id="조건을-저장하고-다시-적용하기"></a>

### 자주 쓰는 조건 저장하기

필터와 정렬에 이름을 붙여 저장하고, 나중에 한 번에 불러옵니다.

<!-- example: presets-url/save-apply -->

쓰는 법: [프리셋 · URL · 기억](guides/presets-url.md)

<a id="화면-꾸미기와-덧붙이기"></a>
<a id="테마--문구"></a>

## 화면 꾸미기

앱의 테마 색이 표에도 적용됩니다. 화면에 나오는 문구도 바꿀 수 있습니다.

<!-- example: theming/override -->

쓰는 법: [테마](theming.md) · [덮어쓰기와 확장](customization.md)

## 아직 없는 기능

도입하기 전에 확인하세요. 아래 기능은 없습니다.

| 기능 | 대신 쓸 수 있는 것 |
|---|---|
| 부모와 자식이 있는 트리 데이터 펼치기 | [그룹핑](guides/grouping.md), [행 펼치기](guides/rows.md#펼치기--detail) |
| 행을 끌어 순서 바꾸기 | 없음 |
| 셀 여러 개를 골라 복사하고 붙여 넣기 | [한 행 복사](guides/export.md#클립보드) |
