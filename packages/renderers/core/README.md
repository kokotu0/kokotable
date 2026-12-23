# 렌더러 만들기

렌더러는 표를 어떤 부품 · 모양 · 기본값으로 그릴지 담은 **객체 하나**(`Renderer`)입니다. 키트 폴더나 빌드 단계는 없습니다. 앱에서 [기본 부품 12개](index.tsx)를 `parts`에 담아 `defineRenderer`로 만들고 `<KokoProvider renderer={myRenderer}>`에 넘기면, `kokotable/table`의 모든 표가 그 부품으로 그려집니다. 달력, 메뉴, 피벗 같은 나머지는 공통 구현이 이 기본 부품으로 그립니다. `muiRenderer` · `shadcnRenderer` · `tailwindRenderer` · `mantineRenderer`도 같은 방법으로 만든 객체입니다. **이미 있는 렌더러의 부품 하나만 교체**하려면 [마지막 예제](#앱에서-부품-하나만-바꿀-때)로 가세요.

```ts no-check
interface Renderer {
  parts?: Partial<RendererParts>;            // 기본 부품 12개 + 자리 부품(TextInput · HeaderCell · Row …) + 구역 부품(ToolbarRow · EmptyState …)
  styles?: RendererStyles;                   // 표가 직접 그리는 구역의 모양 — root · toolbar · title · searchBar · table · pagination …
  pivotStyles?: RendererPivotStyles;         // 피벗 구역의 모양
  defaults?: Partial<KokoTableDefaults>;     // density · filterInput.variant 같은 기본값
  Boundary?: ComponentType<{ children }>;    // 테마 변수 등을 까는 감싸개(선택)
}
```

## 필수 부품 구현
아래 객체에서 키 하나를 지우면 TypeScript가 빠진 부품을 알려 줍니다.
아래 예시는 앱의 `src/table/primitives.tsx`에서 기본 부품 12개를 정의하는 방법입니다.
이 타입은 기본 부품의 이름과 props를 검사합니다. 필터 메뉴, 달력, 검색 목록의 연결과 동작까지 검사하지는 않습니다.

```tsx
import type { RendererPrimitives } from "kokotable/renderers/core";

const primitives = {
  Button: ({ variant, size, ...props }) => (
    <button type="button" data-variant={variant} data-size={size} {...props} />
  ),
  Badge: ({ variant, ...props }) => <span data-variant={variant} {...props} />,
  Input: props => <input {...props} />,
  Label: props => <label {...props} />,
  Skeleton: props => <div aria-hidden="true" {...props} />,
  Separator: () => <hr />,
  TableHeader: props => <thead {...props} />,
  TableBody: props => <tbody {...props} />,
  TableFooter: props => <tfoot {...props} />,
  TableRow: props => <tr {...props} />,
  TableHead: props => <th {...props} />,
  TableCell: props => <td {...props} />,
} satisfies RendererPrimitives;

export const {
  Button, Badge, Input, Label, Skeleton, Separator,
  TableHeader, TableBody, TableFooter, TableRow, TableHead, TableCell,
} = primitives;
```

이 부품들로 렌더러를 만들고 앱 뿌리에서 넘깁니다. 구역 모양은 `styles`, 밀도 같은 기본값은 `defaults`에 둡니다. 렌더러는 모듈 상수로 두세요 — 매 렌더 새로 만들면 표가 다시 그려집니다.

```tsx no-check
// src/table/renderer.tsx
import { defineRenderer, htmlRenderer } from "kokotable/renderers/core";
import * as primitives from "./primitives";

export const myRenderer = defineRenderer(htmlRenderer, {
  parts: { ...primitives },
  styles: {
    root: { className: "rounded-none border-2" },
    toolbar: { className: "bg-gray-50 px-4 py-2" },
    title: { className: "text-lg font-semibold" },
    pagination: { className: "justify-end gap-4" },
  },
  defaults: { density: "compact", filterInput: { variant: "outlined" } },
});

// src/main.tsx
<KokoProvider renderer={myRenderer}><App /></KokoProvider>
```

[`htmlRenderer`](src/html/components.tsx)는 같은 모양의 가장 작은 선언 예입니다. 기본 부품 12개를 꾸밈 없는 HTML 요소로 담았을 뿐이고 일부러 모양을 넣지 않았습니다. 렌더러를 주지 않은 표는 이 객체가 아니라 공통 화면에 들어 있는 기본 HTML 부품([`ui.tsx`](src/view/ui.tsx))으로 그려집니다.

## 어떤 값을 전달하나요?

| 부품 | 꼭 연결할 내용 |
|---|---|
| `Button`, `Badge` | `variant`와 버튼의 `size`를 키트의 스타일로 변환합니다. 버튼의 클릭과 비활성 상태를 유지합니다. |
| `Input`, `Label` | 입력칸의 값, 변경·키보드·한글 조합 이벤트, `ref`, `id`와 레이블의 `htmlFor`를 전달합니다. |
| `Skeleton`, `Separator` | 로딩 영역의 크기를 유지하고 구분선의 의미를 표시합니다. |
| `TableHeader`, `TableBody`, `TableFooter` | 각각 머리글, 본문, 합계 영역입니다. 행과 열의 HTML 구조를 유지합니다. |
| `TableRow`, `TableHead`, `TableCell` | 행, 머리 칸, 본문 칸입니다. 선택 상태, 정렬, 셀 병합, 이벤트, 스타일과 `ref`를 해당 요소에 전달합니다. |

`Boundary`는 선택 사항입니다. 키트가 자체 테마를 요구할 때 기존 앱의 테마를 보존하면서 표 전체를 감쌉니다.

## 모양과 기본값

- **구역 모양(`styles`)**. 자리 이름은 [slots.ts](src/slots.ts)의 `KOKO_TABLE_SLOTS`입니다. 렌더러가 주로 쓰는 자리는 `root` · `toolbar` · `title` · `searchBar` · `searchHint` · `table` · `pagination` · `paginationTotal` · `filterTrigger`이고, 자리마다 `koko-<자리>` class(`koko-title`, `koko-search-hint`, `koko-pagination-total`, `koko-filter-trigger` …)가 늘 붙습니다. 렌더러의 `styles`가 먼저 깔리고, 앱의 `KokoProvider` · `KokoTable`의 `styles`가 그 위에 얹힙니다. class 는 이어 붙고 같은 CSS 속성은 뒤가 이깁니다.
- **기본값(`defaults`)**. `density`는 `"compact"` · `"comfortable"` · `"spacious"`(`DensityLevel`) 외에 숫자 묶음 `DensityValues`(`{ cellPx, cellPy, size, filterGap, filterPadding, toolbarGap, toolbarRowGap, paginationPy }`, 칸 여백은 8px 단위, `filterPadding`은 수 또는 CSS 문자열)도 받습니다. `filterInput.variant`는 필터 입력칸의 기본 모양입니다. 앱의 `defaults`가 키마다 덮습니다.
- **색**. 부품에서 `kokotable/theme.css`의 CSS 변수(`--primary`, `--border` …)를 쓰면 앱 팔레트를 따라갑니다. 표 부품 여섯 개는 [nativeTable](src/elements/table.tsx)에 `{ header, row, footer }` 클래스를 넘겨 재사용할 수 있습니다.
- **합치기**. `defineRenderer(base, extra)`는 부품은 이름마다 바꾸고, 모양은 자리마다 이어 붙이고, 기본값은 키마다 덮습니다.
- **확인**. [별도 앱 시험](../../../tests/optional-renderers/minimal.mjs)은 첫 예제만 넣은 렌더러와 일부를 교체한 렌더러로 표를 띄워 봅니다.

## 공통 부품을 그대로 쓰거나 교체하기

[RendererParts](src/renderer.tsx)에 전체 이름이 있습니다. 렌더러의 `parts`에 바꿀 부품만 넣습니다. 편집기에서 각 키를 선택하면 원본과 같은 props가 보입니다. [교체 예시](../../../tests/optional-renderers/minimal.mjs)는 검색 입력·행 선택·툴바·빈 화면·아이콘을 바꿉니다. [스타일 자리](src/slots.ts)는 표와 피벗에 클래스와 스타일을 적용할 때 쓰는 별도 목록입니다.

[숫자 목록 입력칸](src/view/filter/inputs/NumberFilterInput.tsx)의 `<input>`과 [달력](src/view/filter/inputs/DateInput.tsx)의 날짜 `<button>`은 기본 부품 `Input`과 `Button`을 바꿔도 그대로입니다. 구조나 동작을 바꾸려면 각각 `NumberFilterInput`, `MonthCalendar`를 교체하세요. [기본 대화상자](src/elements/controls.tsx)의 포털·배경·닫기 단추도 개별 키가 없으므로 `DialogContent`에서 함께 구현합니다.

| 기본값 | 렌더러에서 바꿀 때 지킬 동작 |
|---|---|
| [Popover·DropdownMenu·Dialog·Command와 하위 부품](src/elements/controls.tsx) | 트리거와 본문의 같은 문맥, 포털 위치, Esc와 닫은 뒤 초점, 검색·선택, 접근성 이름을 유지합니다. `cn`, `buttonVariants`, `badgeVariants`도 기본 제공됩니다. |
| [SingleSelect](src/view/kit.tsx) | 필터, 셀 편집, 페이지당 행 수 등의 목록에서 한 값을 고릅니다. 빈 문자열도 선택할 수 있게 하고 비활성 항목과 키보드 탐색을 유지하며 선택한 값을 `onValueChange`로 전달합니다. |
| [NativeSelect·NativeCheckbox·Spinner·ProgressBar](src/view/kit.tsx) | 값, 비활성 상태, 키보드 이벤트, 반선택과 ref를 전달합니다. |
| [필터와 달력](src/view/filter/FilterInput.tsx) | 아래 표의 입력기, 연산자 메뉴, 월·기간 달력, 선택 목록이 기본입니다. 값 변경과 확정·취소를 연결합니다. |
| [레이아웃과 툴바](src/view/TableLayout.tsx) · [페이지 이동](src/view/pagination/Pagination.tsx) · [그룹](src/view/grouping/GroupingBar.tsx) | 적용·초기화, 쪽 이동, 그룹 펼침, 집계 함수 변경을 연결합니다. 선택 막대·프리셋·공유·내보내기·가상 열도 공통입니다. |
| [표](src/view/content/TableContent.tsx) · [피벗](src/view/pivot/PivotTable.tsx) · [가상화](src/view/virtual.tsx) | 행 높이 측정 ref, 헤더와 셀의 병합, 정렬·편집·선택 상태를 보존합니다. [아이콘](src/view/icons.tsx)도 이름별로 교체할 수 있습니다. |
| [상태·상세·편집](src/view/kit.tsx) | `EmptyState`, `LoadingFallback`, `ErrorFallback`, `GroupRow`, `DetailPanelRow`, `AggregateChip`, `EditCell`은 앱에서 `KokoProvider`나 `KokoTable`의 `components`로도 바꿉니다. 그룹 행은 `rowProps`를 실제 행에 전달합니다. |

## 필터는 누가 그리나요?

렌더러마다 달력과 조건 편집기를 다시 작성할 필요는 없습니다. [입력기 선택 규칙](src/filters/filterInput.ts)이 입력 종류를 정하고 필터 화면이 기본 부품과 공통 컨트롤을 조합합니다.

| 화면에서 쓰는 조건 | 내장 입력 종류 | 함께 필요한 기능 |
|---|---|---|
| 텍스트 | `text` | 문자열 입력, 연산자 메뉴, 한글 조합 처리 |
| 숫자·범위 | `number` | 연산자에 따른 단일 값·두 끝값 입력 |
| 날짜·날짜와 시간·상대 기간 | `date` | 달력과 기간 선택. 날짜·시간 열의 날짜 비교는 하루 전체를 포함 |
| 참·거짓 | `boolean` | 미선택과 거짓 구분 |
| 단일·다중 선택 | `select`, `multiSelect` | 팝오버, 검색 목록, 선택과 해제 |
| 종속 선택 | `select` 또는 `multiSelect` | 상위 값에 따른 선택지 갱신 |
| 관계 | `relation` | 하위 필드와 연산자, 조건 조합 |
| 선형 | `linear` | 대상 검색, 수량과 비교 조건 |

`custom`에는 기본 입력기가 없습니다. 열의 `filter.render` 또는 등록한 편집기로 값의 모양에 맞는 UI를 제공하세요.
기본 부품의 `Input`은 HTML 입력 요소에 해당합니다. 날짜 필터 전체를 바꾸려면 `RendererProvider`의 `filterInputs.date`를 사용하세요. 시각이 있는 열은 `filterInputs.datetime`을 따로 바꿉니다.

## 앱에서 부품 하나만 바꿀 때

이미 쓰는 렌더러를 바탕으로 `defineRenderer`에 바꿀 부품만 줍니다. 나머지 부품 · 모양 · 기본값은 바탕 렌더러의 것을 씁니다.
[`htmlComponents`](src/html/components.tsx)에는 자리 부품(`Table`, `Row`, `HeaderCell`, `Cell`, `TextInput`, `EditInput`, `ColumnMenu` …)의 기본 구현이 있어 감싸서 쓸 수 있습니다.
예를 들어 아래처럼 `TextInput`만 바꿉니다.

```tsx
import { defineRenderer, htmlRenderer, type RendererTextInputProps } from "kokotable/renderers/core";

function TextInput({ columnId, onValueChange, onChange, ...props }: RendererTextInputProps) {
  return (
    <input
      {...props}
      data-column={columnId}
      onChange={event => {
        onChange?.(event);
        if (!event.defaultPrevented) onValueChange(event.currentTarget.value);
      }}
    />
  );
}

export const renderer = defineRenderer(htmlRenderer, { parts: { TextInput } });
```

MUI 같은 키트 위에서 바꾸려면 바탕만 `muiRenderer`로 바꿉니다 — `defineRenderer(muiRenderer, { parts: { Button: MyButton } })`. 만든 렌더러는 `<KokoProvider renderer={renderer}>`에 넘기세요. 안쪽에 다른 렌더러를 준 `KokoProvider`를 두면 그 구역은 안쪽 렌더러로 바뀝니다.
색이나 여백만 바꿀 때는 `KokoProvider`나 `KokoTable`의 `styles`와 [자리 이름](src/slots.ts)을 사용합니다.
