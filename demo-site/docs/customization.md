# 덮어쓰기와 확장

앱의 모든 표에 같은 기본값, 문구, 버튼을 적용하는 방법입니다. 셀 표시 규칙이나 집계 함수를 새로 만들어 앱 전체에서 쓰는 방법도 다룹니다. 설정은 모두 `KokoProvider`에 넘깁니다.

## 어디까지 바꿀지 고르기

바꾸려는 범위에 따라 읽을 글이 다릅니다. 아래로 갈수록 직접 쓰는 코드가 많아집니다.

| 이만큼 바꾸려면 | 이것을 쓰고 | 이 글을 보세요 |
|---|---|---|
| 표 하나의 제목, 필터 위치, 페이지 크기 목록 | `KokoTable`의 속성 | [KokoTable props](guides/table-screen.md) |
| 색, 간격, 글자 모양 | CSS 변수, `styles`, `classNames` | [테마](theming.md) |
| 열 하나의 셀이나 필터 입력칸 | 열의 `cell`, `filter.render` | [셀 정의](cell-definition.md) · [필터 개요](guides/filters.md) |
| 앱의 모든 표의 기본값, 문구, 버튼 | `KokoProvider` | 이 글 |
| 필터나 본문 같은 구역 하나를 통째로 | `components` | [구역 바꾸기](guides/table-screen.md#구역-바꾸기--kokoregionprops) |
| 구역의 위치 | `TableRoot` | [위치 옮기기](guides/table-screen.md#자리-옮기기--tableroot) |
| 표 대신 카드나 그림 | `CardContent` | [모양 바꾸기](guides/shapes.md) |
| 화면 전체의 HTML | 훅 | [기본 HTML과 직접 조립하기](guides/headless.md) |
| 새 필터 종류나 메뉴를 만들 때의 타입과 규칙 | `defineFilterKind`, `defineHeader` 등 | [확장 계약 설계](extension-design.md) |

같은 옵션을 여러 곳에 적으면 범위가 좁은 쪽이 이깁니다. 열에 적은 값이 가장 우선하고, 그다음이 표, 마지막이 앱입니다.

<a id="기본값-지정하기"></a>
<a id="앱-기본값-설정하기"></a>
<a id="provider-로-덮어쓰기"></a>

## 앱 전체에 적용하기 — `KokoProvider`

`KokoProvider`로 앱을 감싸면 그 안의 모든 표가 설정을 함께 씁니다. 아래 코드는 모든 표에서 열 이동을 끄고, 한 페이지에 50행씩 촘촘하게 보여 줍니다.

```tsx check
import type { ReactNode } from "react";
import { KokoProvider } from "kokotable/table";

export function AppTables({ children }: { children: ReactNode }) {
  return (
    <KokoProvider
      defaults={{ features: { columnDrag: false }, apply: "instant", pageSize: 50, density: "compact" }}>
      {children}
    </KokoProvider>
  );
}
```

화면 일부에만 적용하려면 그 부분을 `KokoProvider`로 한 번 더 감쌉니다. 안쪽에 적지 않은 설정은 바깥 값을 그대로 씁니다.

| 속성 | 하는 일 |
|---|---|
| `renderer` | 화면 키트를 정합니다([아래](#렌더러-바꾸기)). |
| `defaults` | 표 옵션의 기본값을 정합니다([아래](#내장-기본값-확인하기)). |
| `locale` · `labels` | 화면 문구의 언어와 낱말을 바꿉니다([아래](#문구)). |
| `styles` · `classNames` · `slotProps` | 영역별 스타일, 클래스, 속성을 줍니다([테마](theming.md)). 피벗에는 `pivotStyles`와 `pivotSlotProps`를 씁니다. |
| `components` | 입력칸이나 열 메뉴 같은 컴포넌트를 바꿉니다([아래](#부품-바꾸기--components)). |
| `filterInputs` · `filterKinds` | 필터 종류별 입력칸을 바꿉니다([입력칸을 고르는 순서](guides/headless.md#필터-입력기-고르기)). |
| `headers` | 열 헤더의 내용과 규칙을 등록합니다([아래](#헤더-정의하기)). |
| `menus` | 열 메뉴와 행 메뉴의 항목을 더하고 뺍니다([메뉴 · 행 작업](guides/menus.md)). |
| `cellRenderers` · `aggregations` · `exportFormatters` | 셀 표시 규칙, 집계 함수, 내보내기 형식을 등록합니다([아래](#셀--집계--내보내기-늘리기)). |
| `fetch` | `options.endpoint`로 조회할 때 쓸 요청 함수입니다([아래](#서버-요청에-인증-추가하기)). |
| `onOpenFilter` | 열 메뉴에 필터 열기 항목을 더합니다. 누르면 열과 표를 받는 이 함수를 호출합니다. |

<a id="내장-기본값-확인하기"></a>

### 기본값 — `defaults`

표의 동작에 관한 기본값입니다.

| 이름 | 뜻 | 기본값 |
|---|---|---|
| `features` | 켜고 끌 기능 | `group`만 꺼짐 |
| `columnDefaults.group` | 열에 `group`을 적지 않았을 때 그 열로 묶을 수 있는지 | `false` |
| `apply` | 필터를 적용하는 때. 입력 즉시(`"instant"`) 또는 검색 버튼을 누를 때(`"button"`) | `"button"` |
| `debounceMs` | `"instant"`에서 입력이 멈춘 뒤 기다리는 시간(ms) | `300` |
| `pageSize` · `pageSizeOptions` | 한 페이지의 행 수와 고를 수 있는 목록 | `30` · `[15, 30, 50, 100]` |
| `groupBatchSize` | 그룹을 펼치거나 더 볼 때 한 번에 보여 주는 행의 수 | 페이지 크기 |
| `rowId` | 행을 구별하는 ID | 행의 `id`, 없으면 `idx`, 둘 다 없으면 순번 |
| `remember` | 열 너비와 순서를 기억할지 | 기억하지 않음 |
| `locale` | 숫자를 표시하는 형식. 날짜는 항상 `2026-11-03`처럼 나옵니다. | `"ko-KR"` |
| `editActivate` | 셀 편집을 시작하는 동작 | `"doubleClick"` |
| `pivot` | 피벗에만 있는 설정의 기본값. 소계 위치, 합계 고정 등([피벗](guides/pivot.md#피벗-기본값)) | 해당 글 참고 |
| `columnResizeMode` | 열 너비를 바꾸는 방식. 끄는 동안 바로 바꾸거나(`"onChange"`), 놓을 때 바꾸거나(`"onEnd"`), 안내선만 먼저 보여 줍니다(`"guide"`). | `"onEnd"` |

표의 모양에 관한 기본값입니다.

| 이름 | 뜻 | 기본값 |
|---|---|---|
| `density` | 셀 여백과 간격([아래](#구역-모양과-밀도)) | 키트마다 다름 |
| `cellAlign` | 셀 맞춤. 숫자 열은 따로 정하지 않으면 오른쪽에 맞춥니다. | `"center"` |
| `stickyHeader` · `maxHeight` | 스크롤할 때 헤더 고정, 표의 최대 높이 | `true` · 없음 |
| `cellOverflow` | 셀보다 긴 내용을 자를지(`"hidden"`). 너비를 조절하는 표는 항상 말줄임표로 자릅니다. | `"visible"` |
| `skeletonRows` · `dimWhileLoading` | 첫 조회 때 보여 줄 빈 행 수, 다시 조회할 때 표를 흐리게 할지 | `5` · `false` |
| `groupedColumnMode` | 묶은 열을 숨기거나(`"remove"`) 앞으로 옮기거나(`"reorder"`) 그대로 둡니다(`false`). | `"remove"` |
| `groupRowLayout` | 그룹 줄의 집계값을 열마다 놓거나(`"columns"`) 한 셀에 모읍니다(`"inline"`). | `"columns"` |
| `groupCount` | 그룹 이름 옆의 건수. 항상(`"always"`), 두 건 이상일 때만(`"multiple"`), 보이지 않게(`"never"`) | `"always"` |
| `groupedLeafCells` | 묶은 열을 본문에 남겼을 때 데이터 행에도 그 값을 보일지(`"show"`), 비울지(`"hide"`) | `"show"` |
| `resizeHandleVisibility` | 열 너비를 끄는 자리를 마우스를 올릴 때(`"hover"`) 또는 항상(`"always"`) 표시 | `"hover"` |
| `paginationTotal` | 전체 건수를 `1–30 / 1,332건`(`"range"`)이나 `1,332건`(`"count"`)으로 표시 | `"range"` |
| `paginationJumpTo` | 페이지 번호를 입력해 이동하는 버튼 | `false` |
| `compactFilters` | 복잡한 필터를 한 줄로 줄이고 누르면 펼칠지 | `true` |

나머지는 [`KokoProviderDefaults`](api-table-props.md#kokoproviderdefaults)에 있습니다.

이 기본값은 일반 표와 피벗에 함께 적용됩니다. `cellAlign`만 일반 표에만 적용됩니다. 피벗의 정렬은 `pivot` 안에 따로 적습니다.

### 문구

화면 문구는 한국어가 기본입니다. `locale="en"`을 주면 모두 영어로 바뀝니다. 몇 낱말만 바꾸려면 `labels`에 그 낱말만 적습니다. 아래 코드는 **검색** 버튼을 **조회**로 바꿉니다. 표 하나만 바꾸려면 같은 속성을 `KokoTable`에 줍니다.

```tsx no-check
<KokoProvider labels={{ ui: { search: "조회", empty: "주문이 없습니다" } }}>{children}</KokoProvider>
```

바꿀 수 있는 낱말의 이름은 [`DEFAULT_UI_LABELS`](api-renderers-core.md#default_ui_labels)에 모두 있습니다. 묶은 그룹과 피벗의 구간 이름(`5월` · `10만~20만`)은 `bucketLabel` 함수 하나가 정합니다.

`locale`은 화면 문구의 언어이고 `defaults.locale`은 숫자의 형식입니다. 영어 화면에서 숫자 형식까지 바꾸려면 둘 다 지정하세요. 날짜는 둘과 관계없이 `2026-11-03`처럼 나옵니다.

<!-- example: theming/english-parts -->

**해 볼 것**

1. **Choose a column to group by**를 누르고 **Status**를 고르세요. 상태별 합계가 나옵니다.
2. **문구**를 **한국어**로 바꾸세요. 버튼과 피벗의 합계 이름이 한국어로 바뀝니다. 앱이 정한 열 이름은 영어로 남습니다.

<a id="서버-집계-값-확인하기"></a>
<a id="example-aggregation-sum-avg"></a>

서버가 계산한 합계를 보려면 [채널별 집계 예제](guides/aggregation.md#example-aggregation-sum-avg)를 여세요.

### 서버 요청에 인증 추가하기

`KokoTable`에 [`options.endpoint`](guides/table-screen.md#nextjs에서-json으로-설정하기--options)를 적으면 표가 직접 서버에 요청합니다. 이 요청에 로그인 토큰을 넣으려면 `fetch`를 바꿉니다.

```tsx check
import type { ReactNode } from "react";
import { KokoProvider } from "kokotable/table";

export function AuthTables({ token, children }: { token: string; children: ReactNode }) {
  const authedFetch: typeof fetch = (input, init) => {
    const headers = new Headers(init?.headers);
    headers.set("Authorization", "Bearer " + token);
    return fetch(input, { ...init, headers });
  };
  return <KokoProvider fetch={authedFetch}>{children}</KokoProvider>;
}
```

`getRows`를 직접 만들었다면 그 함수 안에서 헤더를 추가하세요([서버 모드](guides/server-mode.md)).

## 렌더러 바꾸기

렌더러는 화면 키트를 표에 연결하는 객체입니다. 컴포넌트(`parts`), 영역별 스타일(`styles`), 기본값(`defaults`)이 들어 있습니다. 키트를 고르는 방법은 [화면 고르기](guides/screens.md)에 있습니다.

렌더러와 교체할 컴포넌트는 React 컴포넌트 함수 밖에서 만드세요. 안에서 만들면 렌더링할 때마다 새 컴포넌트가 되어 입력하던 내용이 사라질 수 있습니다.

안쪽 `KokoProvider`에 다른 렌더러를 넘기면 바깥 렌더러는 쓰지 않습니다. 바깥에서 준 `components`와 `styles`는 계속 적용됩니다.

<a id="부품-하나-바꾸기"></a>

### 컴포넌트 하나 바꾸기

쓰던 키트에서 버튼만 앱의 버튼으로 바꾸려면 `defineRenderer`에 키트의 렌더러와 새 버튼을 넘깁니다. `parts`는 렌더러가 쓰는 컴포넌트의 목록이고, 적은 것만 바뀝니다.

```tsx check
import type { ReactNode } from "react";
import { KokoProvider } from "kokotable/table";
import { muiRenderer } from "kokotable/renderers/mui";
import { defineRenderer, type RendererButtonProps } from "kokotable/renderers/core";

// variant와 size만 앱의 버튼에 맞게 바꾸고 나머지(ref, disabled, onClick)는 그대로 넘깁니다
function TableButton({ variant, size, ...rest }: RendererButtonProps) {
  return <button {...rest} data-tone={variant === "ghost" ? "plain" : "solid"} data-small={size === "sm" || undefined} />;
}

const renderer = defineRenderer(muiRenderer, { parts: { Button: TableButton } });

export function AppTables({ children }: { children: ReactNode }) {
  return <KokoProvider renderer={renderer}>{children}</KokoProvider>;
}
```

- `variant`는 `"default"`, `"outline"`, `"ghost"`, `"destructive"` 중 하나이고, `size`는 `"default"`, `"sm"`, `"icon"` 중 하나입니다.
- 필터 구역이나 본문처럼 큰 구역도 `parts`로 바꿉니다. 모든 표의 본문을 바꾸려면 `parts: { TableContent: MyContent }`라고 적습니다.
- 바꿀 수 있는 이름은 [`RendererParts`](api-renderers-core.md#rendererparts)에 있습니다.

### 렌더러 만들기

회사의 디자인 시스템처럼 네 키트에 없는 UI 라이브러리는 렌더러를 직접 만들어 연결합니다. 기본 HTML 렌더러(`htmlRenderer`)를 바탕으로 기본 컴포넌트 12개를 바꾸면 됩니다.

`Button`, `Badge`, `Input`, `Label`, `Skeleton`, `Separator`, `TableHeader`, `TableBody`, `TableFooter`, `TableRow`, `TableHead`, `TableCell`

```tsx no-check
import { defineRenderer, htmlRenderer, type RendererPrimitives } from "kokotable/renderers/core";
import { Button, Badge, TextField, Skeleton, Divider /* … */ } from "@/design-system";

const parts = {
  Button: ({ variant, size, ...rest }) => <Button kind={variant} dense={size === "sm"} {...rest} />,
  Badge, Input: TextField, Skeleton, Separator: Divider,
  /* 나머지 기본 컴포넌트. 빠뜨리면 satisfies가 컴파일 오류로 알려 줍니다 */
} satisfies RendererPrimitives;

export const myRenderer = defineRenderer(htmlRenderer, {
  parts,
  styles: { root: { className: "rounded-none border-2" }, toolbar: { className: "bg-gray-50 px-4 py-2" } },
  defaults: { density: "compact" },
});
```

12개를 다 바꾸지 않아도 됩니다. 이때는 `satisfies RendererPrimitives`를 빼세요. 빠진 것은 기본 HTML로 그립니다.

<a id="구역-모양과-밀도"></a>
<a id="구역-스타일-지정하기"></a>
<a id="행-밀도-조절하기"></a>

### 밀도와 여백

표를 촘촘하게 하거나 넓히려면 `defaults.density`를 바꿉니다. `"compact"`, `"comfortable"`, `"spacious"` 중에서 고르거나 여백을 숫자로 적습니다. 숫자 1은 8px입니다. 셀의 좌우 · 위아래 여백은 `"compact"`가 8px · 2px, `"comfortable"`이 12px · 6px, `"spacious"`가 16px · 12px입니다.

```tsx check
import type { ReactNode } from "react";
import { KokoProvider } from "kokotable/table";
import { muiRenderer } from "kokotable/renderers/mui";

export function DenseTables({ children }: { children: ReactNode }) {
  return (
    <KokoProvider renderer={muiRenderer} styles={{ paginationTotal: { style: { fontWeight: 600 } } }}
      defaults={{ density: { cellPx: 1, cellPy: 0.5, filterPadding: "8px 4px" } }}>
      {children}
    </KokoProvider>
  );
}
```

| 이름 | 여백의 위치 |
|---|---|
| `cellPx` · `cellPy` | 셀의 좌우 · 위아래 |
| `filterPadding` · `filterGap` | 필터 구역의 안쪽 여백 · 필터 사이 간격. `filterPadding`에는 CSS 값도 적을 수 있습니다. |
| `toolbarGap` · `toolbarRowGap` | 툴바 항목 사이 · 툴바 줄 사이 간격 |
| `paginationPy` | 페이지 이동 줄의 위아래 |

위 코드의 `styles`는 전체 건수를 굵게 표시합니다. 영역 이름은 [테마](theming.md#자리-이름)에 있습니다.

<a id="부품-바꾸기--components"></a>

## 컴포넌트 바꾸기 — `components`

입력칸이나 빈 표 안내처럼 표 안의 작은 컴포넌트를 바꿉니다. 화면 키트와 상관없이 같은 이름을 씁니다. `KokoProvider`에 주면 모든 표에, `KokoTable`에 주면 그 표에만 적용됩니다.

| 이름 | 바뀌는 곳 |
|---|---|
| `TextInput` · `EditInput` | 텍스트 필터의 입력칸 · 셀을 편집하는 입력칸 |
| `ColumnMenu` | 열 메뉴 |
| `Table` · `Row` · `Cell` · `HeaderCell` | 표를 이루는 `<table>`, `<tr>`, `<td>`, `<th>` |
| `Button` | 헤더의 정렬과 열 메뉴, 페이지 번호, 검색과 초기화 버튼 |
| `EmptyState` · `ErrorFallback` · `LoadingFallback` | 결과가 없을 때, 조회에 실패했을 때, 처음 불러오는 중일 때 |
| `GroupRow` · `AggregateChip` | 그룹 줄 · 그룹 줄의 집계값 |
| `DetailPanelRow` | 펼친 행의 상세 내용 |

- 받은 `className`, `style`, `ref`를 실제 요소에 넘기세요. 그래야 공통 스타일과 키보드 동작이 유지됩니다.
- 필터 창, 그룹 줄, 피벗처럼 그 밖의 버튼은 [렌더러의 `parts.Button`](#부품-하나-바꾸기)이 맡습니다. 다만 피벗의 접기 버튼은 `components.Button`이 있으면 그것을 먼저 씁니다. 표의 버튼을 모두 바꾸려면 둘 다 바꾸세요.
- `TextInput`, `EditInput`, `ColumnMenu`를 만드는 법은 [입력칸과 열 메뉴 바꾸기](guides/headless.md#입력기와-열-메뉴-교체하기)에 있습니다. 받는 속성은 [컴포넌트 API](api-table-components.md)에 있습니다.
- 필터 구역이나 본문을 통째로 바꾸는 방법은 [구역 바꾸기](guides/table-screen.md#구역-바꾸기--kokoregionprops)에 있습니다.

## 헤더 정의하기

열 헤더 안의 내용을 바꾸거나, 특정 열을 고정하거나 숨기지 못하게 할 때 `defineHeader`를 씁니다. 아래 코드는 금액 열의 정렬 표시를 `▼`로 바꾸고 열 고정을 막습니다.

```tsx check
import { defineColumns } from "kokotable";
import { defineHeader } from "kokotable/table";

type Sale = { idx: number; amount: number };
const amountHeader = defineHeader<Sale>({
  id: "amount",
  slots: { sortIndicator: (ctx) => (ctx.sortState ? "▼" : null) },   // 나머지는 기본 모양
  rules: { canPin: () => false },
});

export const columns = defineColumns<Sale>([
  { type: "number", key: "amount", header: { label: "금액", def: amountHeader } },
]);
```

여러 표에서 쓰려면 `when: ({ column }) => column.id === "amount"`처럼 적용할 열을 정하고 `<KokoProvider headers={[amountHeader]}>`에 등록합니다. 바꿀 수 있는 부분과 규칙은 [확장 계약 설계](extension-design.md#2-헤더)에 있습니다.

## 셀 · 집계 · 내보내기 늘리기

셀 표시 규칙, 집계 함수, 내보내기 형식은 만들어서 `KokoProvider`에 배열로 넘깁니다. 기본으로 들어 있는 항목과 `id`가 같으면 새 항목으로 바뀝니다.

<a id="상태-칸에-배지-표시하기"></a>

**셀 표시 규칙**은 `when`에 맞는 셀을 `render`로 그립니다. 아래 코드는 상태 열을 앱의 `Badge`로 보여 줍니다.

```tsx no-check
import { defineCellRenderer } from "kokotable/table";

const badge = defineCellRenderer({
  id: "status-badge",
  when: ({ columnId }) => columnId === "status",
  render: ({ value }) => <Badge>{String(value)}</Badge>,
});
```

<a id="금액의-90분위-값-구하기"></a>

**집계 함수**는 그룹이나 합계 줄의 값을 `compute`로 계산합니다. `applies`는 이 함수를 고를 수 있는 열의 종류입니다. `percentile`은 앱이 만든 함수입니다. 전체 코드는 [90분위 집계 예제](guides/aggregation.md#example-aggregation-custom)에 있습니다.

```tsx no-check
import { defineAggregation } from "kokotable";

const p90 = defineAggregation({
  id: "p90", label: "90분위", shortLabel: "P90",
  applies: (type) => type === "number",
  compute: (values) => percentile(values, 0.9),
});
```

<a id="파일에-원-단위-붙이기"></a>

**내보내기 형식**은 파일에 쓸 글자를 `format`으로 만듭니다. 아래 코드는 금액 뒤에 ‘원’을 붙입니다.

```tsx no-check
import { defineExportFormatter } from "kokotable";

const won = defineExportFormatter({
  id: "won",
  when: (column) => column.id === "amount",
  format: (value) => `${value}원`,
});
```

<a id="세-설정을-표에-적용하기"></a>

세 가지를 등록합니다.

```tsx no-check
<KokoProvider cellRenderers={[badge]} aggregations={[p90]} exportFormatters={[won]}>
  {children}
</KokoProvider>
```

여러 규칙이 겹칠 때의 순서는 [확장 계약 설계](extension-design.md#4-칸-표시-함수집계-함수내보내기-서식-등록하기)에 있습니다.

<a id="필터-kind-정의하기"></a>

## 필터 종류 만들기

금액과 통화를 함께 비교하는 것처럼 기본 필터로 할 수 없는 비교는 `defineFilterKind`로 만듭니다. 만든 필터는 열의 `filter: { kind }`에 연결합니다.

날짜 하나로 두 기간을 검사하는 [발주일 필터 예제](guides/filters-structured.md#example-filters-structured-purchase-schedule)에서 시작하세요. 항목 전체는 [확장 계약 설계](extension-design.md#1-필터-kind)에 있습니다.
