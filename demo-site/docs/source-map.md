# 코어 폴더 지도

kokotable의 소스를 읽거나 고칠 때 어느 폴더를 열어야 하는지 찾는 글입니다. 앱에서 쓰는 방법만 필요하다면 [시작하기](getting-started.md)부터 읽으세요.

## 저장소 구성

| 폴더 | 들어 있는 것 |
|---|---|
| `packages/core/src` | 표의 계산과 상태. 화면은 없습니다. [아래](#열과-행-정의-찾기)에서 폴더별로 설명합니다. |
| `packages/table` | 표 화면. 네 키트가 함께 쓰고 `kokotable/table`로 나갑니다. |
| `packages/renderers/core/src` | 화면을 만드는 훅과 렌더러 계약. 기본 HTML 컴포넌트는 `html/`, 화면의 문구는 `labels.ts`에 있습니다. |
| `packages/renderers/{mui,shadcn,tailwind,mantine}/src` | 키트마다 다른 컴포넌트와 렌더러 객체(`renderer.tsx`) |
| `packages/registry/shadcn` | shadcn CLI로 앱에 복사하는 컴포넌트 |
| `servers/{python,node,rust,java}/src` | [백엔드](backend-contract.md). 네 폴더의 구성이 같습니다. 필터는 `query/filters`, 그룹은 `query/grouping`, 피벗은 `pivot`에 있습니다. |
| `contract` | 프런트엔드와 백엔드가 함께 쓰는 요청 스키마 |
| `demo-site` | 이 문서 사이트와 예제 |

<a id="필터-요청-따라가기"></a>

## 필터 하나를 따라가 보기

사용자가 필터를 고른 뒤 결과가 나올 때까지 코드가 거치는 폴더입니다.

1. `packages/renderers/core/src/filters`의 입력기가 값을 받습니다.
2. `packages/core/src/filters`가 값을 모으고, 적용하면 요청의 `columnFilters`로 만듭니다.
3. 서버 모드에서는 `packages/core/src/server`가 요청을 보냅니다. 클라이언트 모드에서는 `packages/core/src/client`가 행을 직접 거릅니다.

<!-- example: getting-started/basic -->

**해 볼 것**: **데모 설정**에서 서버 모드를 고르고 **상태**에서 **완료**를 골라 검색하세요. **요청** 탭의 `columnFilters`가 2번에서 만든 값입니다.

아래 표의 폴더는 모두 `packages/core/src` 안에 있습니다.

## 열과 행 정의 찾기

| 폴더 | 하는 일 | 안내서 | API |
|---|---|---|---|
| `options` | `useKokoTable`이 있는 곳입니다. 앱이 넘긴 옵션을 내부 정의로 바꾸고, 앱에 돌려줄 표 객체를 만듭니다. | [핵심 개념](concepts.md) | [`KokoTableOptions`](api-kokotable.md#kokotableoptions) |
| `definition` | 내부 정의에서 처음 조건과 표 상태를 만듭니다. | [핵심 개념](concepts.md) | |
| `hooks` | TanStack Table을 연결해 행, 열, 상태를 묶습니다. | [핵심 개념](concepts.md) | [kokotable](api-kokotable.md) |
| `columns` | 열을 만들고 셀 표시, 편집 방법, 날짜 형식을 정합니다. | [열 정의](column-definition.md) · [셀 정의](cell-definition.md) · [계산 열](guides/computed-columns.md) | [kokotable](api-kokotable.md) |
| `formulaColumns` | 사용자가 입력한 식으로 열 값을 계산합니다. | [식 열](guides/formula-columns.md) | [kokotable](api-kokotable.md) |
| `rows` | 행 ID를 정합니다. | [행 다루기](guides/rows.md) | [kokotable](api-kokotable.md) |
| `types` | 여러 폴더가 함께 쓰는 타입입니다. | | |
| `utils` | 값을 읽고 비교합니다. | [열 정의](column-definition.md) | [`getValue`](api-engine.md#getvalue) |

## 조회 처리 찾기

| 폴더 | 하는 일 | 안내서 | API |
|---|---|---|---|
| `client` | 브라우저에서 행을 거르고 정렬하고 페이지로 나눕니다. | [클라이언트 모드](guides/client-mode.md) | [kokotable/engine](api-engine.md) |
| `server` | 요청을 보내고 결과를 보관합니다. 그룹을 펼칠 때 하위 행을 받습니다. | [서버 모드](guides/server-mode.md) | [kokotable](api-kokotable.md) |
| `filters` | 열 필터의 상태를 관리하고 요청을 만듭니다. 필터 종류마다 조건을 판정하고 값을 문구로 바꿉니다. 단계별 필터, 종속 필터, 여러 열에서 찾는 전역 검색도 여기에 있습니다. | [필터 개요](guides/filters.md) · [종속 필터](guides/filters-cascade.md) · [전역 검색](guides/search.md) · [텍스트](guides/filters-text.md) · [숫자](guides/filters-number.md) · [날짜](guides/filters-date.md) · [선택 · 목록](guides/filters-list.md) · [참거짓](guides/filters-boolean.md) · [구조 값](guides/filters-structured.md) | [kokotable](api-kokotable.md) · [kokotable/engine](api-engine.md) |
| `sorting` | 여러 기준으로 정렬합니다. | [정렬](guides/sorting.md) | [kokotable/engine](api-engine.md) |
| `pagination` | 페이지로 나누고 보던 페이지를 복원합니다. | [페이지 · 가상화](guides/pagination-virtualization.md) | [kokotable](api-kokotable.md) |
| `grouping` | 행을 그룹으로 묶고 집계와 합계를 계산합니다. | [그룹핑](guides/grouping.md) · [집계와 합계 줄](guides/aggregation.md) | [kokotable/engine](api-engine.md) |
| `pivot` | 브라우저에서 피벗을 계산하고, 서버 피벗을 요청합니다. | [피벗](guides/pivot.md) · [서버 피벗](guides/pivot-server.md) | [kokotable](api-kokotable.md) · [kokotable/engine](api-engine.md) |
| `adapters` | 표에서 필터, 페이지, 선택한 행만 꺼내 화면 컴포넌트에 넘깁니다. | | [`filterSourceFromTable`](api-engine.md#filtersourcefromtable) |

<a id="설정과-부가-기능-찾기"></a>

## 저장과 부가 기능 찾기

| 폴더 | 하는 일 | 안내서 | API |
|---|---|---|---|
| `state` | 조회 조건을 복원하고 주소와 맞춥니다. | [프리셋 · URL · 기억](guides/presets-url.md) | [kokotable](api-kokotable.md) |
| `addons` | 내보내기, 프리셋, 열 설명을 제공합니다. | [내보내기](guides/export.md) · [프리셋 · URL · 기억](guides/presets-url.md) | [kokotable](api-kokotable.md) |

폴더 밖의 파일도 있습니다.

| 파일 | 하는 일 |
|---|---|
| `index.ts` · `engine.ts` | `kokotable`과 `kokotable/engine`에서 내보내는 이름 |
| `contract.ts` | 요청과 응답의 타입, 계약 번호 |
| `defaults.ts` | 표 옵션의 기본값 |
| `registry.ts` | 필터와 집계를 직접 등록하는 저장소([확장 설계](extension-design.md)) |

<a id="화면과-서버-찾기"></a>
<a id="표-화면과-키트-찾기"></a>
<a id="서버-요청-처리-찾기"></a>

공개된 이름은 [API 참조](api.md)에서 찾을 수 있습니다. 여러 구현의 결과를 비교하는 시험은 [공통 시험 묶음](guides/conformance.md)에 있습니다.
