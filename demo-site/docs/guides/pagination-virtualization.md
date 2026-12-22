# 페이지 · 가상화

페이지는 행을 나눠 보여 주는 단위이고, 가상화는 한 페이지에 행이 많을 때 화면에 보이는 행만 그리는 기능입니다. 기본은 한 페이지에 30행입니다. 한 페이지에 수백 행 이상을 놓을 때는 가상화를 함께 쓰세요.

<a id="1-페이지-상태"></a>
<a id="쪽-크기--initialpagesize"></a>

## 페이지 크기 — `initial.pageSize`

```tsx
useKokoTable({ rows: ORDERS, columns, initial: { pageSize: 50 } });
```

모든 표의 기본 크기를 바꾸려면 `<KokoProvider defaults={{ pageSize: 50 }}>`를 씁니다.

<!-- example: pagination-virtualization/page-size -->

**해 볼 것**: 다음 페이지로 넘기고 **요청** 탭을 보세요. `pageIndex`가 1로 바뀌고, 첫 행의 번호는 16입니다. 이 예제는 한 페이지가 15행이기 때문입니다.

피벗의 페이지 크기는 [피벗 페이지 나누기](pivot-pages.md#페이지-크기-정하기)에서 정합니다.

지금 페이지는 `table.page`로 읽고 바꿉니다. 번호는 0부터 셉니다.

| 코드 | 하는 일 |
|---|---|
| `table.page.index` · `table.page.size` | 지금 페이지 번호와 크기 |
| `table.page.set({ index: 2 })` | 세 번째 페이지로 갑니다. |
| `table.page.set({ size: 100 })` | 크기를 바꾸고 첫 페이지로 갑니다. |
| `table.pageCount` | 전체 페이지 수 |
| `initial.page` | 처음에 보여 줄 페이지 |

필터, 검색어, 페이지 크기, 그룹을 바꾸면 첫 페이지로 돌아갑니다. 정렬을 바꾸면 보던 페이지에 그대로 있습니다.

<a id="전체-보기-전환하기"></a>

## 한 페이지에 전체 보기

모든 행을 한 페이지에 놓으려면 크기를 `PAGE_SIZE_ALL`로 정합니다. `pageSize: 0`은 전체가 아니라 0건입니다.

```tsx no-check
import { PAGE_SIZE_ALL } from "kokotable";

useKokoTable({ rows: ORDERS, columns, initial: { pageSize: PAGE_SIZE_ALL } });
```

<!-- example: pagination-virtualization/all-rows -->

**해 볼 것**: **전체 보기**를 끄세요. 한 페이지가 50행으로 바뀌고 다음 페이지로 넘길 수 있습니다. 상태 필터는 비우지 마세요. 30,000행을 한꺼번에 그려 브라우저가 한동안 멈춥니다.

<a id="쪽-끄기--featurespage"></a>

## 페이지 나누기 끄기 — `features.page`

페이지 막대까지 없애려면 `features.page`를 끕니다. 조건에 맞는 행이 모두 나옵니다.

```tsx
useKokoTable({ getRows: fetchOrders, columns, features: { page: false } });
```

서버 모드에서는 요청의 `pageSize`가 999999(`PAGE_SIZE_ALL`)가 됩니다. 서버에 페이지 크기 상한이 있다면 주의하세요.

- koko 백엔드에 상한(`max_page_size`)을 정했다면 서버가 이 요청을 400으로 거절합니다. **전체** 선택과 내보내기도 같은 크기로 요청하므로 함께 막힙니다. 상한은 기본으로 꺼져 있습니다.
- 직접 만든 서버가 일부만 잘라 보내면 표 아래에 `1,000 / 전체 1,234건`처럼 받은 수를 알려 줍니다.

<a id="그룹핑-중의-쪽"></a>
<a id="묶었을-때의-쪽"></a>

## 그룹으로 묶었을 때

행을 [그룹으로 묶으면](grouping.md) 페이지를 행이 아니라 **맨 바깥 그룹의 수**로 나눕니다. 페이지 크기가 5면 한 페이지에 그룹 5개가 나옵니다. 한 그룹이 두 페이지로 나뉘는 일은 없습니다.

<!-- example: client-mode/grouped-pages -->

**해 볼 것**: **한 페이지의 지역 수**를 **10**으로 바꾸세요. 지역 17곳이 4페이지에서 2페이지로 줄고, 지역별 건수와 합계는 그대로입니다.

그룹을 펼치면 안의 행이 페이지 크기만큼 먼저 나옵니다. 더 있으면 **더 보기** 줄이 나옵니다. 이 개수만 따로 정하려면 `<KokoProvider defaults={{ groupBatchSize: 50 }}>`를 씁니다.

<a id="5-paginationarea"></a>
<a id="쪽-막대--paginationprops"></a>

## 페이지 막대 — `paginationProps`

표 아래의 페이지 막대를 바꿉니다. 바꿀 것만 넘기세요.

```tsx
<KokoTable table={table} paginationProps={{ pageSizeOptions: [100, 250, 500], jumpTo: true }} />
```

| 속성 | 뜻 | 기본값 |
|---|---|---|
| `pageSizeOptions` | 고를 수 있는 페이지 크기. `PAGE_SIZE_ALL`을 넣으면 **전체**가 생깁니다. | `[15, 30, 50, 100]` |
| `total` | 건수 표시. `"range"`는 `1–30 / 1,332건`, `"count"`는 `1,332건`입니다. | `"range"` |
| `showTotal` | 건수를 보여 줄지 | `true` |
| `showEdges` | 처음과 마지막 페이지로 가는 버튼 | `true` |
| `jumpTo` | 번호를 입력해 이동하는 **페이지로 이동** | `false` |
| `pageTooltip` | 페이지 번호에 마우스를 올리면 행 범위(`31–60`) 표시 | `false` |

모든 표에 적용하려면 `KokoProvider`의 `defaults`에 `pageSizeOptions`, `paginationTotal`, `paginationJumpTo`, `paginationPageTooltip`을 적습니다.

<a id="6-가상화--kokotablemuivirtual"></a>
<a id="6-가상화--kokotabletablevirtual"></a>
<a id="featuresvirtualize"></a>

## 가상화 — `VirtualKokoTable`

`KokoTable` 대신 쓰면 화면에 보이는 행만 그립니다. 스크롤하면 그때그때 바꿔 그립니다. 서버에서 받는 행 수와 필터, 정렬 결과는 그대로이고 브라우저가 그리는 양만 줄어듭니다.

<a id="가상-스크롤-설치하기"></a>

패키지를 하나 더 설치합니다.

```bash
npm i @tanstack/react-virtual@3
```

```tsx
import { VirtualKokoTable } from "kokotable/table/virtual";

const table = useKokoTable({ getRows: fetchOrders, columns, initial: { pageSize: 1000 } });
return <VirtualKokoTable table={table} maxHeight={600} />;
```

<!-- example: pagination-virtualization/virtual-rows -->

**해 볼 것**: 표를 빠르게 스크롤해 보세요. 1,000행이 끊기지 않고 이어집니다. 개발자 도구에서 `<tr>`을 세면 보이는 행과 그 앞뒤 몇 행만 있습니다.

<a id="미리-그릴-행-수-조절하기"></a>
<a id="스크롤-영역과-행-높이-정하기"></a>

속성은 `KokoTable`과 같고 네 가지가 더 있습니다.

| 속성 | 뜻 | 기본값 |
|---|---|---|
| `maxHeight` | 표의 높이. 이 안에서 스크롤합니다. | 520 |
| `overscan` | 보이는 행의 위아래로 미리 그릴 행 수. 빠르게 스크롤할 때 빈 곳이 보이면 늘리세요. | 8 |
| `estimateRowHeight` | 예상하는 행 높이(px). 그린 뒤에는 실제 높이를 씁니다. | 37 |
| `virtualizeColumns` | 열도 보이는 것만 그립니다. | `false` |

`maxHeight`를 적지 않으면 `contentProps.maxHeight`, `layoutProps.fillHeight`, `KokoProvider`의 `defaults.maxHeight` 순서로 찾고, 모두 없을 때 520을 씁니다.

<a id="보이는-열만-그리기"></a>

### 열이 많을 때

`virtualizeColumns`를 켜면 고정하지 않은 열 중 보이는 열만 그립니다. 양쪽에 3열씩 미리 그리고, `{ overscan: 2 }`처럼 바꿀 수 있습니다. 열마다 `size`를 적어 두면 위치가 정확합니다. 열 헤더가 두 줄 이상이면 이 설정은 적용되지 않습니다.

<a id="가상화된-행-검색하기"></a>

### 브라우저 찾기

브라우저의 찾기(Ctrl+F)는 지금 화면에 그린 행만 찾습니다. 전체에서 찾으려면 표의 [검색창](search.md)을 쓰세요.

<a id="피벗-가상화하기"></a>

### 피벗 표

피벗의 행이 많으면 `kokotable/table/virtual`의 `VirtualPivotTable`을 쓰세요([피벗](pivot.md)). `maxHeight`를 꼭 적어야 합니다.

<a id="서버만--쪽이-총-건수를-넘을-때"></a>
<a id="4-주소창에서-온-쪽-크기"></a>

## 주소에서 되살린 페이지

`urlSync`로 주소에 페이지를 저장하면 두 가지를 알아 두세요.

- 저장한 페이지가 지금의 마지막 페이지보다 뒤일 수 있습니다. 서버 모드는 마지막 페이지로 옮기고, 클라이언트 모드는 빈 페이지를 보여 줍니다.
- 주소에 적힌 페이지 크기는 1,000까지만 받습니다. 표의 처음 크기가 더 크면 그 크기까지 받습니다. 상한은 [`urlSync.sanitize`](presets-url.md)에서 바꿉니다.
