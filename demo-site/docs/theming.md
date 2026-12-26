# 테마

표의 색, 간격, 글자 모양을 바꾸는 방법입니다. 앱 전체의 색을 맞추는 일부터 선택한 행 하나를 강조하는 일까지 다룹니다. 모양이 아니라 동작이나 문구를 바꾸려면 [어디까지 바꿀지 고르기](customization.md#어디까지-바꿀지-고르기)에서 맞는 글을 찾으세요.

<!-- example: theming/override -->

**해 볼 것**

1. 행을 하나 고르세요. 고른 행의 배경색이 바뀝니다.
2. **테마**를 **주황**으로 바꾸세요. 고른 행의 색만 주황으로 바뀝니다.

<a id="고르는-길"></a>

## 하려는 일에 맞는 방법 고르기

| 하려는 일 | 쓰는 것 |
|---|---|
| 버튼, 선택 표시, 그룹 행의 색을 앱의 색에 맞추기 | [CSS 변수나 키트의 테마](#색--css-변수) |
| 행의 상태나 값에 따라 모양 바꾸기 | [`styles`](#styles) |
| Tailwind 같은 CSS 클래스 붙이기 | [`classNames`](#classnames) |
| `title`, `data-*`, `onClick` 같은 HTML 속성 붙이기 | [`slotProps`](#slotprops) |
| 행을 촘촘하게 하거나 넓히기 | [`density`](#행-간격--density) |

`styles`, `classNames`, `slotProps`는 모두 **영역**마다 값을 적습니다. 영역은 행(`row`)이나 열 헤더(`headerCell`)처럼 따로 꾸밀 수 있는 화면의 부분입니다. `KokoProvider`에 주면 모든 표에, `KokoTable`에 주면 그 표에만 적용됩니다.

클래스 이름과 스타일처럼 값만 적은 객체는 JSX 안에 바로 써도 됩니다. 내용이 같으면 셀을 다시 그리지 않습니다. 함수와 컴포넌트(`components`)는 렌더링할 때마다 새로 만들면 셀을 모두 다시 그리므로 컴포넌트 밖에 두거나 `useCallback`으로 감싸세요.

## `styles`

영역마다 `{ className, style }`을 적거나, 상태를 받아 그 값을 돌려주는 함수를 적습니다. 기본 HTML과 네 화면 키트에서 똑같이 동작합니다. 아래 코드는 취소된 주문에 취소선을 긋고, 선택한 행에 배경색을 넣고, 큰 금액을 굵게 표시합니다.

```tsx check
import type { ReactNode } from "react";
import { KokoProvider } from "kokotable/table";

export function OrderStyles({ children }: { children: ReactNode }) {
  return (
    <KokoProvider
      styles={{
        row: ({ original, selected }) => ({
          style: {
            textDecoration: (original as { status: string }).status === "취소" ? "line-through" : undefined,
            backgroundColor: selected ? "#ea580c26" : undefined,
          },
        }),
        cell: ({ columnId, value }) => columnId === "amount" && Number(value) > 5_000_000 ? { style: { fontWeight: 700 } } : undefined,
      }}
      pivotStyles={{ totalRow: { style: { fontWeight: 700 } } }}
    >
      {children}
    </KokoProvider>
  );
}
```

`KokoProvider`는 여러 표를 감싸므로 행의 타입을 알 수 없습니다. 그래서 `original as { status: string }`으로 타입을 적었습니다. `KokoTable`에 `styles`를 주면 행 타입을 알기 때문에 적지 않아도 됩니다.

함수가 받는 상태입니다. 영역에 해당하는 값만 들어옵니다.

| 이름 | 뜻 |
|---|---|
| `original` · `rowId` | 행의 원본 데이터와 ID |
| `columnId` · `value` | 열 ID와 셀의 값 |
| `selected` · `expanded` | 선택한 행인지, 펼친 행인지 |
| `editing` · `error` | 편집 중인지, 오류가 있는지 |
| `pinned` · `sorted` | 고정한 열인지, 정렬한 열인지 |
| `disabled` | 누를 수 없는 상태인지 |
| `narrow` | 휴대폰처럼 좁은 화면인지 |

여러 스타일을 직접 비교하려면 [스타일 갤러리](examples/styling.md#행-스타일)를 보세요.

### 합치는 규칙

같은 영역에 여러 번 적으면 **렌더러, 바깥 `KokoProvider`, 안쪽 `KokoProvider`, 표** 순서로 적용합니다.

- `style`은 속성마다 나중 값을 씁니다. 색은 앱에, 굵기는 표에 적었다면 둘 다 적용됩니다.
- `className`은 모두 이어 붙입니다. 서로 충돌하는 Tailwind 클래스는 나중 것을 씁니다.

<a id="기본-스타일-지우기"></a>

키트가 넣은 테두리나 배경을 없애려면 그 영역에 `null`을 적습니다. 함수가 `null`을 돌려주면 그 상태에서만 지웁니다.

```tsx no-check
// Tailwind CSS 키트의 각진 틀과 툴바 색을 없앤 렌더러
const plain = defineRenderer(tailwindRenderer, { styles: { root: null, toolbar: null, searchBar: null } });
```

## `classNames`

영역마다 클래스 이름을 적습니다. Tailwind를 쓰는 앱에 알맞습니다. `bg-muted`처럼 테마 변수를 쓰는 클래스는 다크 모드도 따릅니다.

```tsx no-check
<KokoTable table={table} classNames={{
  headerCell: "bg-muted/60 uppercase tracking-wide",
  row: "hover:bg-primary/5 [&.koko-selected]:bg-primary/10",
  pagination: "border-t pt-3",
}} />
```

## `slotProps`

영역의 HTML 요소에 속성을 붙입니다. 행과 셀에는 함수를 적어 그 행의 데이터를 쓸 수 있습니다.

```tsx no-check
<KokoTable table={table} slotProps={{
  row: ({ row }) => ({ "data-order": row.id, title: "두 번 눌러 상세 보기" }),
  globalSearch: { placeholder: "주문번호 · 고객" },
  filterInput: { variant: "outlined" },
}} />
```

| 영역 | 줄 수 있는 속성 | 함수가 받는 값 |
|---|---|---|
| `row` | `className`, `style`, `title`, `onClick`, `data-*` | `row`, `table` |
| `cell` | 위와 같음 | `cell`, `row`, `column`, `table` |
| `headerCell` · `footerCell` | 위와 같음 | `header`, `column`, `table` |
| `groupRow` | 위와 같음 | `node`, `depth`, `table` |
| `detailPanel` | 위와 같음 | `row`, `table` |
| `globalSearch` | `placeholder`, `className`, `style` | |
| `filterInput` | `variant`(`"standard"` · `"outlined"` · `"filled"`), `size`(`"small"` · `"medium"`), `className`, `style` | |
| `pagination` | `onClick`, `className`, `style` | |
| `columnMenu` · `contextMenu` | `onClose`, `className`, `style` | |
| 나머지 | `className`, `style` | |

`onClick`처럼 `on`으로 시작하는 함수는 표의 원래 동작과 함께 실행됩니다. 앱의 함수가 먼저 실행되고, 그 안에서 `event.preventDefault()`를 호출하면 행 선택 같은 기본 동작을 막습니다.

<a id="자리-이름"></a>

## 영역 이름

| 범위 | 이름 |
|---|---|
| 표와 도구 | `root`, `toolbar`, `title`, `globalSearch`, `groupingBar`, `pagination`, `paginationTotal` |
| 필터 | `filter`, `filterLabel`, `filterInput`, `filterTrigger`, `filterPopover`, `searchBar`, `searchHint` |
| 본문 | `table`, `headerCell`, `row`, `cell`, `groupRow`, `footerCell`, `detailPanel` |
| 조회 상태 | `emptyState`, `errorState`, `loadingRow` |
| 메뉴 | `columnMenu`, `contextMenu` |
| `styles`에만 있는 이름 | `editInput`, `menuItem` |
| `classNames`에만 있는 이름 | `selectionBar`, `detailPanelCell`, `groupingChip`, `aggregationChip`, `presetBar`, `pivot` |
| 피벗(`pivotStyles`) | `headerCell`, `row`, `cell`, `totalRow` |

피벗 표에는 `styles`와 `slotProps` 대신 `pivotStyles`와 `pivotSlotProps`를 씁니다.

### 상태 class

앱의 CSS 파일에서 직접 꾸밀 수도 있습니다. 영역마다 `koko-row`, `koko-header-cell`처럼 `koko-`로 시작하는 클래스가 늘 붙습니다. 상태는 아래 클래스로 표시합니다.

| 클래스 | 붙는 때 |
|---|---|
| `koko-selected` | 선택한 행 |
| `koko-editing` | 편집 중인 행이나 셀 |
| `koko-error` | 입력 오류가 있는 셀 |
| `koko-pinned` | 고정한 열의 셀과 헤더 |

```css
.koko-row.koko-selected .koko-cell { background: #eff6ff; }
```

코드에서 클래스 이름이 필요하면 `kokotable/renderers/core`의 `KOKO_SLOT_CLASSES`와 `KOKO_STATE_CLASSES`를 쓰세요.

## 색 — CSS 변수

[표의 CSS](install.md#css-불러오기)를 불러오면 아래 변수로 색을 정할 수 있습니다. shadcn/ui와 Tailwind CSS 키트는 이 변수를 바로 읽습니다. MUI 키트는 앱의 테마에서 `--background`, `--foreground`, `--muted`, `--muted-foreground`, `--primary`, `--primary-foreground`, `--border`, `--input`을 채웁니다. 메뉴와 창에서도 같습니다. 메뉴의 `--popover`와 `--accent`는 앱이 적으면 그 색이고, 적지 않으면 테마의 색입니다. Mantine 키트는 이 변수를 채우지 않고 Mantine 테마의 `--mantine-*` 값을 바로 씁니다.

| CSS 변수 | 쓰는 곳 |
|---|---|
| `--background`, `--foreground` | 화면 배경과 본문 글자 |
| `--primary`, `--primary-foreground` | 주요 버튼과 선택 표시의 배경, 그 위의 글자 |
| `--secondary`, `--secondary-foreground` | 배지 |
| `--muted`, `--muted-foreground` | 옅은 배경과 보조 글자 |
| `--accent`, `--accent-foreground` | 마우스를 올린 버튼과 메뉴 항목 |
| `--popover`, `--popover-foreground` | 펼친 메뉴의 배경과 글자 |
| `--border`, `--input`, `--ring` | 구분선, 입력칸 테두리, 포커스 표시 |
| `--destructive` | 오류와 삭제 |
| `--koko-group` | 그룹 행의 배경에 섞는 색. 기본은 `--primary`입니다. |

MUI와 Mantine에서는 다크 모드도 앱의 테마를 따릅니다. MUI는 `createTheme({ palette: { mode: "dark" } })`, Mantine은 `<MantineProvider defaultColorScheme="dark">`로 켭니다. 아래 CSS는 shadcn/ui, Tailwind CSS, 기본 HTML에서 씁니다.

기본 색은 `light-dark()`로 밝은 색과 어두운 색을 함께 정해 둡니다. 변수를 바꿀 때도 두 색을 함께 적으면 다크 모드가 유지됩니다.

```css
:root {
  color-scheme: light dark;
  --primary: light-dark(#1d4ed8, #93c5fd);
  --primary-foreground: light-dark(#fff, #111827);
}
```

`color-scheme`은 앱의 CSS 파일에 적으세요. `<meta name="color-scheme">`이나 요소의 `style`에 적어도 됩니다. 스크립트로 넣은 스타일 시트에만 적으면 배포용으로 빌드한 어두운 앱에서 표가 흰 바탕에 흰 글이 됩니다. shadcn과 Tailwind에서 페이지의 일부만 `.dark`로 어둡게 할 때는 `.dark`에 `color-scheme: dark`와 `--color-background` · `--color-foreground` · `--color-secondary` · `--color-muted-foreground` · `--color-border` · `--color-input`을 함께 적으세요. 이 두 키트의 메뉴와 창은 `<body>`에 그려지므로 페이지의 밝기를 따릅니다. 아무 데도 적지 않으면 밝은 색입니다. MUI와 Mantine은 앱의 테마를 따르므로 적지 않아도 됩니다. CSS에 다른 밝기를 적어도 `KokoTable`과 피벗 표, 거기서 연 메뉴와 창은 테마의 밝기로 그리고, 밝은 표와 어두운 표를 한 페이지에 두어도 됩니다. `TableRoot`로 따로 놓은 필터와 피벗 설정은 페이지의 밝기를 따릅니다. 그런 부품은 밝은 것과 어두운 것을 한 페이지에 섞지 마세요.

### 앱 전체를 팔레트 하나로 묶기

표의 색은 앱 테마의 주요 색을 따릅니다. 표만 따로 칠하지 말고 키트의 테마를 바꾸세요.

| 화면 키트 | 표가 읽는 주요 색 | 앱에서 정하는 곳 |
|---|---|---|
| MUI | `theme.palette.primary` | `createTheme({ palette: { primary, background, text, divider } })` |
| Mantine | `--mantine-primary-color-filled` | `createTheme({ primaryColor })`. 배경, 글자, 구분선은 `cssVariablesResolver`로 정합니다. |
| shadcn/ui · Tailwind CSS | `--primary` | 위 표의 CSS 변수 |

<a id="그룹-행의-색-조절하기"></a>

그룹 행의 배경에는 주요 색을 바깥 단계부터 7%, 5%, 3%, 2%씩 섞습니다. 그룹 행의 색만 바꾸려면 `--koko-group`을 정하세요.

<a id="데모에서-팔레트-전환하기"></a>

이 사이트의 **데모 설정**에서 **팔레트**를 바꾸면 문서와 표의 색이 함께 바뀌는 것을 볼 수 있습니다.

<a id="자리와-함께-정하는-기본값"></a>

## 행 간격 — `density`

표 하나는 `<KokoTable density="compact" />`로, 앱 전체는 `<KokoProvider defaults={{ density: "compact" }}>`로 정합니다. `"compact"`, `"comfortable"`, `"spacious"` 중에서 고릅니다. 여백을 숫자로 정하는 방법은 [밀도와 여백](customization.md#구역-모양과-밀도)에 있습니다.
