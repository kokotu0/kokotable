# Tailwind CSS 화면

## 소개 및 설치

UI 라이브러리 없이 Tailwind CSS만 쓰는 앱에 맞는 화면 키트입니다. HTML 요소와 Tailwind 클래스로 표를 그립니다. shadcn/ui는 설치하지 않아도 됩니다.

<a id="패키지-설치하기"></a>

React 19.2 이상과 Tailwind CSS 4를 쓰는 앱에서 다음 명령을 실행합니다.

```bash
npm i kokotable@1.11.0 @tanstack/react-table@8 tailwindcss@4
```

<a id="css-불러오기"></a>

그다음 앱의 기본 CSS(`src/index.css`)에서 표의 스타일을 불러옵니다.

```css
@import "tailwindcss";
@import "kokotable/theme.css";
```

앱에 Tailwind CSS를 처음 넣는다면 [빌드에도 연결](../install.md#tailwind-빌드-연결하기)하세요. 연결하지 않으면 표에 모양이 나오지 않습니다.

## 기본 사용법

앱 최상위에서 `KokoProvider`에 렌더러 `tailwindRenderer`를 한 번 넘깁니다. 렌더러는 화면 키트를 표에 연결하는 객체입니다. 그 아래의 모든 표가 Tailwind CSS 모양이 됩니다.

```tsx no-check
// src/main.tsx
import { KokoProvider } from "kokotable/table";
import { tailwindRenderer } from "kokotable/renderers/tailwind";

<KokoProvider renderer={tailwindRenderer}><App /></KokoProvider>
```

<a id="빈-앱에서-실행하기"></a>

아직 만든 표가 없다면 아래 파일을 그대로 저장하고 앱에서 `<Orders />`를 띄우세요. 주문 두 건이 나옵니다. 주문번호 필터에 `002`를 입력하면 한 건만 남습니다.

```tsx check
// src/Orders.tsx
"use client";
import { defineColumns, KokoProvider, KokoTable, useKokoTable } from "kokotable/table";
import { tailwindRenderer } from "kokotable/renderers/tailwind";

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
  return <KokoProvider renderer={tailwindRenderer}><OrdersTable /></KokoProvider>;
}
```

## 컴포넌트

표 컴포넌트는 모두 `kokotable/table`에서 가져옵니다. 화면 키트를 바꿔도 이름과 속성은 같습니다.

| 하려는 일 | 컴포넌트 |
|---|---|
| 필터, 본문, 페이지 이동이 갖춰진 표 그리기 | [`KokoTable`](table-screen.md) |
| 필터나 페이지 이동의 위치를 직접 정하기 | [`TableRoot`](table-screen.md#자리-옮기기--tableroot) |
| 행이 수천 개일 때 보이는 행만 그리기 | [`VirtualKokoTable`](pagination-virtualization.md#가상-스크롤-설치하기) |
| 행과 열로 집계하기 | [`PivotTable`](pivot.md) |

## 스타일과 테마

각진 틀, 색을 옅게 깐 툴바, 좁은 셀 여백을 씁니다. 한 화면에 행을 많이 보여 줄 때 알맞습니다.

<a id="앱-전체-색-변경하기"></a>

버튼, 선택 표시, 그룹 행, 툴바의 색은 CSS 변수 `--primary`를 따릅니다. 앱 CSS에서 이 값을 바꾸면 표도 함께 바뀝니다. 키트마다 색을 넘기는 방법은 [앱 전체를 팔레트 하나로 묶기](../theming.md#앱-전체를-팔레트-하나로-묶기)에 있습니다.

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

검색, 필터, 피벗의 버튼을 앱의 버튼으로 바꾸려면 렌더러의 컴포넌트 목록(`parts`)에서 `Button`을 바꿉니다. `defineRenderer(tailwindRenderer, { parts: { Button: MyButton } })`의 결과를 `KokoProvider`에 넘기세요. 전체 코드와, 정렬이나 페이지 번호 버튼까지 바꾸는 방법은 [컴포넌트 하나 바꾸기](../customization.md#부품-하나-바꾸기)에 있습니다.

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

1. **데모 설정**의 **렌더러**에서 **Tailwind CSS**를 고르세요. 아래 표가 Tailwind CSS 모양으로 바뀝니다.
2. 상태에서 **완료**를 고르세요. 완료된 주문만 남습니다.
3. **금액** 헤더를 누르세요. 금액이 작은 주문부터 보입니다.
