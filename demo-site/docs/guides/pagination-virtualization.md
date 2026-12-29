# 페이지 · 가상화

페이지는 행을 나눠 보여 주는 단위이고, 가상화는 한 페이지에 행이 많을 때 화면에 보이는 행만 그리는 기능입니다. 페이지 번호 대신 [끝까지 내리면 이어 받게](#무한-스크롤--infinite) 할 수도 있습니다. 기본은 한 페이지에 30행입니다. 한 페이지에 수백 행 이상을 놓을 때는 가상화를 함께 쓰세요.

<a id="1-페이지-상태"></a>
<a id="쪽-크기--initialpagesize"></a>

## 페이지 크기 — `initial.pageSize`

```tsx
useKokoTable({ rows: ORDERS, columns, initial: { pageSize: 50 } });
```

모든 표의 기본 크기를 바꾸려면 `<KokoProvider defaults={{ pageSize: 50 }}>`를 씁니다.

<!-- example: pagination-virtualization/page-size -->

**해 볼 것**: 다음 페이지로 넘기고 **요청** 탭을 보세요. `pageIndex`가 1로 바뀌고, 첫 행의 번호는 16입니다. **페이지당 행 수**를 열고 `25`를 입력한 뒤 Enter를 누르면 `pageSize`가 25로 바뀌고 첫 페이지로 돌아갑니다.

숫자를 입력하면 일치하는 기존 후보도 함께 보입니다. 직접 입력은 1부터 1,000까지의 정수만 받습니다. 더 큰 크기나 **전체**는 표에 설정된 후보에서 고를 수 있습니다. Esc를 누르면 바꾸지 않고 닫습니다.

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
| `pageSizeOptions` | 페이지 크기 자동완성 후보. `PAGE_SIZE_ALL`을 넣으면 **전체**가 생깁니다. | `[15, 30, 50, 100]` |
| `total` | 건수 표시. `"range"`는 `1–30 / 1,332건`, `"count"`는 `1,332건`입니다. | `"range"` |
| `showTotal` | 건수를 보여 줄지 | `true` |
| `showEdges` | 처음과 마지막 페이지로 가는 버튼 | `true` |
| `jumpTo` | 번호를 입력해 이동하는 **페이지로 이동** | `false` |
| `pageTooltip` | 페이지 번호에 마우스를 올리면 행 범위(`31–60`) 표시 | `false` |

모든 표에 적용하려면 `KokoProvider`의 `defaults`에 `pageSizeOptions`, `paginationTotal`, `paginationJumpTo`, `paginationPageTooltip`을 적습니다.

## 무한 스크롤 — `infinite`

`infinite: true`를 켜면 표를 끝까지 내릴 때 다음 행을 이어 받습니다. 페이지 번호가 있던 자리에는 `90 / 전체 1,332건`처럼 받은 건수가 나옵니다.

```tsx
const table = useKokoTable({ getRows: fetchOrders, columns, infinite: true, initial: { pageSize: 50 } });
return <KokoTable table={table} contentProps={{ maxHeight: 600 }} />;
```

한 번에 받는 행 수는 `initial.pageSize`입니다. `maxHeight`를 정하면 표 안에서, 정하지 않으면 페이지를 스크롤할 때 이어 받습니다.

<!-- example: pagination-virtualization/infinite-scroll -->

**해 볼 것**: 서버 모드에서 표를 끝까지 내리고 **요청** 탭의 **요청 JSON**을 보세요. `pageIndex`만 0, 1, 2로 늘어나고 나머지는 그대로입니다. 페이지를 나누던 서버를 고치지 않고 그대로 씁니다. 클라이언트 모드는 처음에 전체 행을 한 번 받고, 내릴 때는 요청 없이 이어서 보여 줍니다.

필터, 검색어, 정렬을 바꾸면 처음부터 다시 받습니다. `maxHeight`를 정한 표는 스크롤도 맨 위로 갑니다. 주소에 저장된 페이지 번호와 `initial.page`는 쓰지 않습니다.

### 이어 받는 상태 읽기 — `table.more`

| 코드 | 뜻 |
|---|---|
| `table.rows` | 지금까지 받은 행 전부 |
| `table.more.loaded` | 받은 행 수 |
| `table.more.hasMore` | 더 받을 행이 있는지 |
| `table.more.loading` | 받는 중인지 |
| `table.more.error` | 다음 행을 받지 못한 오류. 이미 받은 행은 그대로 있습니다. |
| `table.more.load()` | 다음 행을 받습니다. 실패한 뒤에는 다시 시도합니다. |

무한 스크롤을 켜지 않았거나 그룹으로 묶은 동안에는 `table.more`가 없습니다.

받기에 실패하면 표 아래에 **다시 시도** 버튼이 나오고, 누를 때까지 저절로 다시 부르지 않습니다. 아래 줄을 없애려면 `features: { page: false }`를 함께 쓰세요. 스크롤로 이어 받는 동작은 그대로이고, 받기에 실패했을 때만 아래 줄과 **다시 시도** 버튼이 나옵니다.

### 받는 사이 데이터가 바뀌면

- **행이 추가되면** 같은 행이 다음 요청에 또 올 수 있습니다. 표가 행 ID로 겹친 행을 뺍니다. 데이터에 `id`가 없으면 [`rowId`](rows.md)를 정하세요.
- **행이 지워져 전체 건수가 줄면** 건너뛴 행이 생길 수 있어, 지금까지 받은 곳을 처음부터 다시 받습니다.
- **추가와 삭제가 같은 수로 일어나면** 전체 건수가 그대로라 알아채지 못합니다. 빠짐없이 봐야 하는 화면에는 페이지 번호를 쓰거나 `table.refetch()`를 호출하세요.
- **다시 받는 동안에는** 앞서 받은 행을 그대로 보여 주고, 다 받으면 한 번에 바꿉니다. 중간에 실패해도 앞서 받은 행이 남습니다.

`table.refetch()`는 지금까지 받은 곳을 모두 다시 받습니다. 많이 내린 표에서는 요청이 그만큼 여러 번 나갑니다.

### 서버가 전체 건수를 주지 않으면

서버가 `total`을 주지 않아도 이어 받을 수 있습니다. 다만 세 가지가 달라집니다.

- `pageSize`보다 적은 행이 오면 끝으로 봅니다. 같은 행만 세 번 이어서 와도 멈춥니다.
- 전체 건수 대신 `90건`처럼 받은 수만 보여 줍니다.
- 행이 지워진 것을 알 수 없어 처음부터 다시 받지 않습니다.

### 함께 쓸 때

- **그룹**: 묶은 동안에는 페이지로 나누고, 풀면 다시 이어 받습니다.
- **행 선택**: 머리의 전체 선택은 지금까지 받은 행만 고릅니다. 내보내기 버튼의 [`all`](export.md#내보내기-단추--exportbuttons)은 받지 않은 행까지 내보냅니다.
- **행이 수천 개까지 늘어나는 표**: `KokoTable` 대신 아래의 [`VirtualKokoTable`](#가상화--virtualkokotable)을 쓰면 보이는 행만 그립니다. 표 옵션은 같습니다.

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

[`TableRoot`로 직접 배치한 화면](table-screen.md#위치-옮기기--tableroot)에서는 `TableContent` 자리에 `VirtualTableContent`를 놓습니다. 이때는 `maxHeight`를 꼭 적어야 합니다.

`VirtualKokoTable`에 `maxHeight`를 적지 않으면 `contentProps.maxHeight`, `layoutProps.fillHeight`, `KokoProvider`의 `defaults.maxHeight` 순서로 찾고, 모두 없을 때 520을 씁니다.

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

- 저장한 페이지가 지금의 마지막 페이지보다 뒤면 마지막 페이지로 옮깁니다. 보던 페이지의 행이 모두 지워졌을 때도 같습니다.
- 주소에 적힌 페이지 크기는 1,000까지만 받습니다. 표의 처음 크기가 더 크면 그 크기까지 받습니다. 상한은 [`urlSync.sanitize`](presets-url.md)에서 바꿉니다.
