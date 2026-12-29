# 시작하기

React 앱에 주문 세 건이 든 표를 띄웁니다. 파일 두 개를 만들면 필터, 정렬, 페이지 이동이 되는 표가 완성됩니다. React 19.2 이상이 필요합니다.

<a id="판-안내"></a>

## 설치

```bash
npm i kokotable@1.11.1 @tanstack/react-table@8
```

<!-- kit-install -->

표를 그릴 UI 라이브러리도 골라야 합니다. 이 글은 **MUI**를 기준으로 설명합니다. 필요한 패키지를 함께 설치하세요.

```bash
npm i @mui/material@7 @emotion/react@11 @emotion/styled@11
```

다른 UI 라이브러리를 쓰는 앱은 [키트별 설치 명령](install.md#키트별-설치-명령)을 보세요.

<!-- /kit-install -->

<a id="첫-표--클라이언트-모드"></a>
<a id="첫-표부터-따라가기"></a>

## 첫 표 만들기

Vite로 만든 React 앱을 기준으로 설명합니다. 앱이 없다면 `npm create vite@latest my-app -- --template react-ts`로 만들고, 그 폴더에서 위의 설치 명령을 실행하세요.

<a id="주문-데이터와-열-만들기"></a>
<a id="열을-정의하고-표-만들기"></a>

### 1. 표 만들기

아래 코드를 `src/OrdersPage.tsx`에 저장하세요. 하는 일은 세 가지입니다.

1. `defineColumns`로 어떤 열을 보여 줄지 적습니다.
2. `useKokoTable`에 데이터와 열을 넘겨 표를 만듭니다.
3. `<KokoTable>`로 화면에 그립니다.

```tsx
// src/OrdersPage.tsx
import { defineColumns, KokoTable, useKokoTable } from "kokotable/table";

export interface Order {
  idx: number;
  order_no: string;
  status: "대기" | "진행" | "완료" | "취소";
  amount: number | null;
  ordered_at: string; // ISO 형식의 날짜, 예: "2026-11-28T10:00:00"
  customer: { idx: number; name: string; grade: "VIP" | "GOLD" | "NORMAL" };
}

const ORDERS: Order[] = [
  { idx: 1, order_no: "ORD-0001", status: "완료", amount: 120000, ordered_at: "2026-11-28T10:00:00",
    customer: { idx: 1, name: "김하늘", grade: "VIP" } },
  { idx: 2, order_no: "ORD-0002", status: "대기", amount: 45000, ordered_at: "2026-11-29T14:30:00",
    customer: { idx: 2, name: "이바다", grade: "GOLD" } },
  { idx: 3, order_no: "ORD-0003", status: "진행", amount: null, ordered_at: "2026-11-30T09:15:00",
    customer: { idx: 1, name: "김하늘", grade: "VIP" } },
];

// 열은 컴포넌트 밖에서 한 번만 만듭니다
export const columns = defineColumns<Order>([
  { type: "text", key: "order_no", header: "주문번호" },
  { type: "text", key: "customer.name", header: "고객" },   // 안쪽 필드는 점(.)으로 잇습니다
  { type: "text", key: "status", header: "상태",
    options: ["대기", "진행", "완료", "취소"], filter: "multiSelect" },   // 필터에서 여러 개 고르기
  { type: "number", key: "amount", header: "금액" },
  { type: "date", key: "ordered_at", header: "주문일" },
]);

export function OrdersPage() {
  const table = useKokoTable({ rows: ORDERS, columns });
  return <KokoTable table={table} title="주문" />;
}
```

열마다 적은 `type`이 필터의 모양을 정합니다. 금액은 범위로, 주문일은 달력으로 거를 수 있습니다.

<a id="화면에-표-띄우기"></a>

### 2. 앱에 띄우기

`src/main.tsx`에서 표를 `KokoProvider`로 감쌉니다. `renderer`는 버튼과 입력칸을 어떤 UI 라이브러리로 그릴지 정합니다.

```tsx
// src/main.tsx
import { createRoot } from "react-dom/client";
import { CssBaseline } from "@mui/material";
import { KokoProvider } from "kokotable/table";
import { muiRenderer } from "kokotable/renderers/mui";
import "kokotable/styles.css";
import { OrdersPage } from "./OrdersPage";

createRoot(document.getElementById("root")!).render(
  <KokoProvider renderer={muiRenderer}>
    <CssBaseline />
    <OrdersPage />
  </KokoProvider>,
);
```

`CssBaseline`은 앱의 글꼴과 바깥 여백을 MUI 테마에 맞춥니다. 앱에 이미 있으면 빼세요.

### 3. 확인하기

`npm run dev`로 앱을 실행하면 주문 세 건이 나옵니다.

- **금액** 헤더를 누르면 금액순으로 정렬됩니다.
- 상태에서 **완료**를 고르고 **검색**을 누르면 ORD-0001만 남습니다.

**검색**을 누르지 않아도 바로 걸러지게 하려면 `useKokoTable`에 `apply: "instant"`를 더하세요.

## 직접 만져 보기

같은 열로 만든 표에 주문 3만 건을 넣은 예제입니다.

<!-- example: getting-started/basic -->

**해 볼 것**: 상단 **데모 설정**에서 **데이터 모드**를 서버로 바꾸세요. 화면은 그대로인데 이제 서버가 조회합니다. 표 위의 **요청**과 **응답** 탭에서 주고받은 내용을 볼 수 있습니다.

## 다음에 읽을 글

[내 데이터로 표 만들기](examples/own-data.md)에서 열과 행을 직접 바꿔 보세요. 그다음에는 필요한 것부터 읽으면 됩니다.

<nav class="learning-steps" aria-label="다음에 읽을 글">

1. **[데이터를 어디서 처리할지](guides/data-modes.md)** 클라이언트 · 서버 고르기 → [서버에 연결하기](guides/server-quickstart.md)
2. **[찾기](guides/filters.md)** 필터 개요 → [전역 검색](guides/search.md) → [정렬](guides/sorting.md)
3. **[요약하기](guides/grouping-pivot.md)** 그룹 · 집계 · 피벗 고르기 → [그룹핑](guides/grouping.md) → [피벗](guides/pivot.md)
4. **[열과 행 꾸미기](column-definition.md)** 열 정의 → [셀 정의](cell-definition.md) → [행 다루기](guides/rows.md)
5. **[고치고 내보내기](guides/editing.md)** 편집 → [내보내기](guides/export.md)

</nav>
