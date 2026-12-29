# shadcn/ui 화면

## 소개 및 설치

shadcn/ui를 쓰는 앱에 맞는 화면 키트입니다. 설치 방법은 두 가지입니다. 화면 코드를 고칠 계획이 없으면 npm을 고르세요. 파일을 직접 고치려면 코드를 앱에 복사해 주는 레지스트리(`npx shadcn add`)를 고르세요.

<a id="설치-방식에-맞게-모듈-가져오기"></a>

| | npm | 레지스트리 |
|---|---|---|
| 화면 코드 | 패키지 안에 있습니다. | 앱의 `components/kokotable`에 복사됩니다. |
| 모양 바꾸기 | 렌더러와 스타일 옵션 | 복사된 파일을 직접 수정 |
| 업데이트 | 패키지 버전을 올립니다. | `add`를 다시 실행합니다. 고친 파일은 덮어쓸지 묻습니다. |
| 기본 표 | `kokotable/table` | `@/components/kokotable` |
| 가상 스크롤 | `kokotable/table/virtual` | `@/components/kokotable/virtual` |
| 렌더러 | `kokotable/renderers/shadcn` | `@/components/kokotable/shadcn-renderer` |

### npm으로 설치하기

React 19.2 이상과 Tailwind CSS 4를 쓰는 앱에서 다음 명령을 실행합니다.

```bash
npm i kokotable@1.11.1 @tanstack/react-table@8 tailwindcss@4 class-variance-authority
```

그다음 앱의 기본 CSS에서 표의 스타일을 불러옵니다.

```css
@import "tailwindcss";
@import "kokotable/theme.css";
```

앱에 Tailwind CSS를 처음 넣는다면 [빌드에도 연결](../install.md#tailwind-빌드-연결하기)하세요. 연결하지 않으면 표에 모양이 나오지 않습니다.

<a id="들여오기"></a>

### 레지스트리에서 복사하기

<a id="기존-앱에-표-설치하기"></a>

shadcn/ui를 쓰는 앱 폴더에서 다음 명령을 실행합니다. 표에 필요한 shadcn 컴포넌트도 함께 설치됩니다.

```bash
npx shadcn@4.24.1 add https://kokotu0.github.io/kokotable/r/koko-renderer.json
npm i kokotable@1.11.1 @tanstack/react-table@8
```

휴대폰에서도 쓰는 앱이면 앱의 기본 CSS에 한 줄을 더합니다. 손가락으로 누르는 영역과 입력칸의 글자 크기를 [휴대폰에 맞춥니다](phone.md). npm으로 설치한 앱은 `kokotable/theme.css`에 들어 있어 필요 없습니다.

```css
@import "kokotable/touch.css";
```

보이는 행만 그리는 가상 스크롤은 따로 설치합니다.

```bash
npx shadcn@4.24.1 add https://kokotu0.github.io/kokotable/r/koko-table-virtual.json
npm i kokotable@1.11.1 @tanstack/react-virtual@3
```

<a id="새-앱-만들기"></a>

shadcn 앱이 아직 없다면 먼저 만드세요. Next.js 앱은 `-t vite`를 `-t next`로 바꿉니다. Radix UI와 Base UI를 모두 지원합니다.

```bash
npx shadcn@4.24.1 init -t vite -b radix -p nova -n my-app --no-monorepo
```

<a id="기본-설치-항목-확인하기"></a>
<a id="추가-부품-설치하기"></a>

### 레지스트리 항목

`koko-renderer`에는 가상 스크롤을 뺀 모든 항목이 들어 있습니다. 일부만 필요하면 위 주소의 `koko-renderer`를 아래 이름으로 바꿔 설치하세요. `@/components/kokotable`에서 한꺼번에 가져오는 파일은 `koko-renderer`에만 있습니다. 일부만 설치했다면 `@/components/kokotable/koko-table`처럼 파일마다 가져오세요.

| 항목 | 들어 있는 것 |
|---|---|
| `koko-table` | `KokoTable`과 `TableRoot`. 아래 항목 중 피벗, 내보내기, 프리셋, 공유, 가상 스크롤을 뺀 나머지도 함께 설치됩니다. |
| `koko-provider` · `koko-kit` | `KokoProvider`, 공통 선택 상자와 체크박스, 아이콘 |
| `koko-table-layout` · `koko-global-search` | 필터를 위나 옆에 두는 배치, 툴바, 검색창 |
| `koko-filter-area` · `koko-filter-inputs` · `koko-operator-menu` · `koko-compact-filter` · `koko-filter-status` | 필터 구역, 필터 입력칸, 연산자 메뉴, 요약 필터, 적용 조건 버튼 |
| `koko-table-content` · `koko-header-cell` · `koko-edit-cell` · `koko-table-states` · `koko-display-columns` | 본문, 열 헤더, 셀 편집, 빈 결과 · 오류 · 로딩 화면, 번호 · 선택 · 펼침 · 작업 열 |
| `koko-column-menu` · `koko-context-menu` · `koko-column-visibility` | 열 메뉴, 행 메뉴, 열 표시 메뉴 |
| `koko-pagination` · `koko-grouping-bar` · `koko-selection-bar` · `koko-virtual-columns` | 페이지 이동, 그룹 표시줄, 선택 막대, 식 열 |
| `koko-pivot-table` · `koko-pivot-chart` | [피벗 표](pivot.md), [피벗 차트](pivot-visuals.md) |
| `koko-pivot-config` · `koko-pivot-view` | [설정 패널과 결과 화면](pivot-panel.md) |
| `koko-export` · `koko-preset-bar` · `koko-share` | 내보내기, 프리셋, 링크 공유 |
| `koko-table-virtual` | 가상 스크롤 표 `VirtualKokoTable` |

## 기본 사용법

앱 최상위에서 `KokoProvider`에 렌더러 `shadcnRenderer`를 한 번 넘깁니다. 렌더러는 화면 키트를 표에 연결하는 객체입니다. 그 아래의 모든 표가 shadcn/ui 모양이 됩니다.

```tsx no-check
// src/main.tsx
import { KokoProvider } from "kokotable/table";
import { shadcnRenderer } from "kokotable/renderers/shadcn";

<KokoProvider renderer={shadcnRenderer}><App /></KokoProvider>
```

레지스트리로 설치했다면 두 import 경로를 [위 표](#소개-및-설치)의 레지스트리 경로로 바꾸세요. 복사된 표는 렌더러가 없어도 앱의 `@/components/ui/*` 컴포넌트로 그려집니다. 점선 필터 버튼 같은 shadcn/ui 표의 모양까지 쓰려면 렌더러를 넘기세요.

<a id="빈-앱에서-실행하기"></a>

아직 만든 표가 없다면 아래 파일을 그대로 저장하고 앱에서 `<Orders />`를 띄우세요. 주문 두 건이 나옵니다. 주문번호 필터에 `002`를 입력하면 한 건만 남습니다.

```tsx check
// src/Orders.tsx
"use client";
import { defineColumns, KokoProvider, KokoTable, useKokoTable } from "kokotable/table";
import { shadcnRenderer } from "kokotable/renderers/shadcn";

type Order = { number: string; amount: number };
const orders: Order[] = [{ number: "ORD-001", amount: 12000 }, { number: "ORD-002", amount: 9000 }];
const columns = defineColumns<Order>([
  { type: "text", key: "number", header: "주문번호" },
  { type: "number", key: "amount", header: "금액" },
]);

function OrdersTable() {
  const table = useKokoTable({ key: "orders", rows: orders, columns, rowId: (order) => order.number, select: true, apply: "instant" });
  return <KokoTable table={table} title="주문" />;
}

export function Orders() {
  // 렌더러는 보통 앱 최상위에서 한 번만 넘깁니다. 여기서는 파일 하나로 실행하려고 함께 적었습니다.
  return <KokoProvider renderer={shadcnRenderer}><OrdersTable /></KokoProvider>;
}
```

### 서버 컴포넌트에서 바로 — `options`

Next.js 서버 컴포넌트에서는 `useKokoTable`을 호출할 수 없습니다. 대신 [JSON 설정](table-screen.md#nextjs에서-json으로-설정하기--options)을 `options`에 넘깁니다. 레지스트리로 설치했다면 `KokoTable`을 `@/components/kokotable`에서 가져옵니다.

## 컴포넌트

표 컴포넌트는 모두 `kokotable/table`에서 가져옵니다(레지스트리로 설치했다면 `@/components/kokotable`). 화면 키트를 바꿔도 이름과 속성은 같습니다.

| 하려는 일 | 컴포넌트 |
|---|---|
| 필터, 본문, 페이지 이동이 갖춰진 표 그리기 | [`KokoTable`](table-screen.md) |
| 필터나 페이지 이동의 위치를 직접 정하기 | [`TableRoot`](table-screen.md#자리-옮기기--tableroot) |
| 행이 수천 개일 때 보이는 행만 그리기 | [`VirtualKokoTable`](pagination-virtualization.md#가상-스크롤-설치하기) |
| 행과 열로 집계하기 | [`PivotTable`](pivot.md) |

## 스타일과 테마

테두리가 있는 표와 점선 필터 버튼을 씁니다.

<a id="앱-전체-색-변경하기"></a>

버튼, 선택 표시, 그룹 행의 색은 앱의 CSS 변수 `--primary`를 따릅니다. shadcn/ui 기본 테마는 이 값이 검정이라 그룹 행이 회색으로 보입니다. 키트마다 색을 넘기는 방법은 [앱 전체를 팔레트 하나로 묶기](../theming.md#앱-전체를-팔레트-하나로-묶기)에 있습니다.

<a id="shadcn-전용-클래스"></a>

영역마다 Tailwind 클래스를 붙이려면 [`classNames`](../theming.md#classnames)를 쓰세요. `bg-background`, `text-muted-foreground`처럼 테마 변수를 쓰는 클래스는 다크 모드도 따릅니다.

<a id="복사한-부품-수정하기"></a>

레지스트리로 설치했다면 `components/kokotable/*.tsx` 파일을 직접 고쳐도 됩니다.

### 선택한 행 강조하기

행의 상태나 값에 따라 모양을 바꾸려면 `styles`를 씁니다. 아래 코드는 체크박스로 선택한 주문에 주황색 배경을 넣습니다. 위에서 만든 `Orders`를 그대로 씁니다.

```tsx check
// src/HighlightedOrders.tsx
"use client";
import { KokoProvider } from "kokotable/table";
import type { RendererStyles } from "kokotable/renderers/core";
import { Orders } from "./Orders";

const styles: RendererStyles = {
  row: ({ selected }) => selected ? { style: { backgroundColor: "#ea580c26" } } : undefined,
};

export function HighlightedOrders() {
  return <KokoProvider styles={styles}><Orders /></KokoProvider>;
}
```

꾸밀 수 있는 영역과 적용 순서는 [테마](../theming.md)에 있습니다.

## 커스터마이징

### 텍스트 필터 입력기 교체하기

입력칸처럼 표 안의 작은 컴포넌트는 `components`로 바꿉니다. 아래 코드는 모든 텍스트 필터의 입력칸을 앱의 `OrderInput`으로 바꿉니다.

```tsx check
// src/CustomOrders.tsx
"use client";
import { KokoProvider } from "kokotable/table";
import type { RendererTextInputProps } from "kokotable/renderers/core";
import { HighlightedOrders } from "./HighlightedOrders";

function OrderInput({ columnId, value, onValueChange, ...props }: RendererTextInputProps) {
  return <input {...props} data-column={columnId} value={value}
    onChange={event => onValueChange(event.currentTarget.value)} />;
}

export function CustomOrders() {
  return <KokoProvider components={{ TextInput: OrderInput }}><HighlightedOrders /></KokoProvider>;
}
```

`props`에는 키트가 정한 `className`도 들어 있습니다. 클래스를 더할 때는 `props.className`과 이어 붙이세요. 열 메뉴와 편집 입력칸도 [같은 방법](headless.md#입력기와-열-메뉴-교체하기)으로 바꿉니다.

### 버튼 교체하기

검색, 필터, 피벗의 버튼을 앱의 버튼으로 바꾸려면 렌더러의 컴포넌트 목록(`parts`)에서 `Button`을 바꿉니다. `defineRenderer(shadcnRenderer, { parts: { Button: MyButton } })`의 결과를 `KokoProvider`에 넘기세요. 전체 코드와, 정렬이나 페이지 번호 버튼까지 바꾸는 방법은 [컴포넌트 하나 바꾸기](../customization.md#부품-하나-바꾸기)에 있습니다.

## API Reference

| 찾는 것 | 글 |
|---|---|
| 데이터, 처음 상태, 기능을 정하는 표 옵션 | [`KokoTableOptions`](../api-kokotable.md#kokotableoptions) |
| 화면 구성을 정하는 속성 | [KokoTable props](table-screen.md) |
| 렌더러, 스타일, 교체할 컴포넌트의 타입 | [네 키트에 공통인 것](screens.md#네-키트가-같이-쓰는-것) |
| 패키지마다 필요한 버전 | [설치와 의존성](../install.md) |

## 실습 예제

<!-- example: quick/basic -->

**해 볼 것**

1. **데모 설정**의 **렌더러**에서 **shadcn**을 고르세요. 아래 표가 shadcn/ui 모양으로 바뀝니다.
2. 상태에서 **완료**를 고르세요. 완료된 주문만 남습니다.
3. **금액** 헤더를 누르세요. 금액이 작은 주문부터 보입니다.

### 설치 결과 비교하기

레지스트리로 설치한 두 앱의 화면입니다. 위는 Vite 앱의 넓은 화면, 아래는 Next.js 앱의 휴대폰 화면입니다.

![Vite 앱에 설치한 shadcn/ui 표. 넓은 화면에 필터, 검색, 열 표시 메뉴, 행 선택, 페이지 이동이 보입니다.](img/shadcn-vite.png)

![Next.js 앱에 설치한 shadcn/ui 표. 휴대폰 너비에서 서버 컴포넌트가 표를 그렸습니다.](img/shadcn-next-390.png)
