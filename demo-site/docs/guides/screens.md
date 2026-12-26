# 화면 고르기

kokotable은 표의 버튼, 입력칸, 메뉴를 앱이 이미 쓰는 UI 라이브러리의 모양으로 그립니다. 이 글은 앱에 맞는 라이브러리를 고르고 표에 연결하는 방법을 설명합니다.

- **화면 키트**는 표를 그리는 UI 라이브러리입니다. MUI, shadcn/ui, Tailwind CSS, Mantine 중에서 고릅니다.
- **렌더러**는 고른 키트를 표에 연결하는 객체입니다. MUI라면 `muiRenderer`이고, 앱 최상위의 `KokoProvider`에 한 번만 넘깁니다.

```tsx no-check
import { KokoProvider } from "kokotable/table";
import { muiRenderer } from "kokotable/renderers/mui";

<KokoProvider renderer={muiRenderer}>
  <App />
</KokoProvider>
```

<a id="고르는-표"></a>

## 앱에 맞는 키트 고르기

앱이 지금 쓰는 UI 라이브러리를 그대로 고르면 됩니다.

| 앱의 상황 | 고를 것 | 렌더러 | 색을 정하는 곳 |
|---|---|---|---|
| MUI를 씁니다. | [MUI](mui.md) | `muiRenderer` | MUI `ThemeProvider` |
| Mantine을 씁니다. | [Mantine](mantine.md) | `mantineRenderer` | `MantineProvider` |
| shadcn/ui를 씁니다. | [shadcn/ui](shadcn.md) | `shadcnRenderer` | CSS 변수 |
| Tailwind CSS만 씁니다. | [Tailwind CSS](tailwind.md) | `tailwindRenderer` | CSS 변수 |
| UI 라이브러리도 CSS 도구도 쓰지 않습니다. | [기본 HTML 표](headless.md) | 필요 없음 | `styles`, 앱의 CSS |
| 회사의 디자인 시스템을 씁니다. | [렌더러 만들기](../customization.md#렌더러-만들기) | `defineRenderer`로 만든 객체 | 디자인 시스템 |

<a id="shadcnui--npm과-레지스트리"></a>

shadcn/ui는 설치 방법이 둘입니다. npm으로 설치하면 버전을 올려 업데이트합니다. 레지스트리로 설치하면 화면 코드가 앱에 복사되어 직접 고칠 수 있습니다. 차이는 [shadcn/ui 화면](shadcn.md#소개-및-설치)에 있습니다.

<a id="키트를-바꿔-같은-주문-조회하기"></a>

### 키트마다 다른 모양 비교하기

<!-- example: quick/basic -->

**해 볼 것**: **데모 설정**의 **렌더러**를 다른 키트로 바꾸세요. 표의 모양만 달라지고 열과 데이터는 그대로입니다.

| 키트 | 기본 모양 |
|---|---|
| MUI | 넉넉한 셀 여백, 그림자가 있는 틀, 테두리를 두른 입력칸 |
| shadcn/ui | 테두리가 있는 표, 점선 필터 버튼 |
| Tailwind CSS | 각진 틀, 색을 옅게 깐 툴바, 좁은 셀 여백 |
| Mantine | 둥근 틀, 배경이 채워진 입력칸, 알약 모양의 전체 건수 |

<a id="네-키트가-같이-쓰는-것"></a>
<a id="다섯-화면과-헤드리스-훅"></a>

## 키트를 바꿔도 그대로인 것

키트마다 다른 것은 렌더러 객체 하나뿐입니다. 표를 만드는 코드는 고치지 않아도 됩니다.

| 그대로인 것 | 설명 |
|---|---|
| 컴포넌트 | `KokoTable`, `TableRoot` 등은 모두 `kokotable/table`에서 가져오고 속성도 같습니다. |
| 기능과 서버 요청 | 필터, 정렬, 페이지 이동, 선택이 똑같이 동작합니다. 같은 조건이면 서버에 보내는 요청도 같습니다. |
| [`styles`](../theming.md#styles) | 행이나 셀에 준 스타일이 기본 HTML과 네 키트에 똑같이 적용됩니다. |
| [`components`](../customization.md#부품-바꾸기--components) | 입력칸이나 열 메뉴를 바꾸는 이름과 속성이 같습니다. |
| [문구와 기본값](../customization.md#provider-로-덮어쓰기) | `KokoProvider`에서 앱 전체에 정합니다. |

타입은 API 참조에 있습니다: [`KokoProvider`](../api-table-components.md#kokoprovider) · [`Renderer`](../api-renderers-core.md#renderer) · [`defineRenderer`](../api-renderers-core.md#definerenderer) · [`RendererComponents`](../api-renderers-core.md#renderercomponents) · [`RendererStyles`](../api-renderers-core.md#rendererstyles)

## `KokoTable`과 `TableRoot`

표를 그리는 컴포넌트는 둘입니다. 대부분은 `KokoTable` 하나로 충분합니다. 필터를 앱의 옆 메뉴에 넣는 것처럼 위치를 직접 정해야 할 때 `TableRoot`를 씁니다.

| | `KokoTable` | `TableRoot` |
|---|---|---|
| 그리는 것 | 툴바, 필터, 본문, 페이지 이동을 정해진 위치에 모두 | 안에 넣은 컴포넌트만 |
| 바꾸는 법 | 속성과 `components` | 컴포넌트를 원하는 위치에 배치 |

```tsx no-check
<KokoTable table={table} title="주문" />

<TableRoot table={table}>
  <aside><FilterArea /></aside>
  <main><TableContent /><Pagination /></main>
</TableRoot>
```

둘 다 `table` 대신 `options`를 받을 수도 있습니다. `KokoTable`은 JSON 설정을, `TableRoot`는 `useKokoTable`에 넘기는 설정을 받습니다. 자세한 사용법은 [KokoTable props](table-screen.md)에 있습니다.

<a id="카드와-그림-타일-선택하기"></a>
<a id="기본-html-표-쓰기"></a>
<a id="앱에서-직접-그리기"></a>
<a id="긴-표에-가상-스크롤-쓰기"></a>

## 표가 아닌 모양이 필요할 때

| 하려는 일 | 글 |
|---|---|
| 휴대폰에서 카드로 보여 주기 | [모양 바꾸기](shapes.md) |
| UI 라이브러리 없이 표 그리기 | [기본 HTML 표](headless.md#기본-html-표--htmltable) |
| HTML을 직접 쓰고 표의 상태만 가져오기 | [훅으로 그린 주문 표](headless.md#훅으로-그린-주문-표) |
| 행이 수천 개일 때 보이는 행만 그리기 | [가상 스크롤](pagination-virtualization.md#가상-스크롤-설치하기) |

고른 키트의 설치 방법으로 이어집니다: [MUI](mui.md) · [shadcn/ui](shadcn.md) · [Tailwind CSS](tailwind.md) · [Mantine](mantine.md)
