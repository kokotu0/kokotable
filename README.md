<div align="center">

# kokotable

**열을 한 번 정의하면 브라우저에서도 서버에서도 같은 결과가 나오는 React 표**

필터 · 정렬 · 그룹핑 · 피벗 · 편집 · 내보내기<br/>
화면: MUI · shadcn/ui · Tailwind CSS · Mantine · 기본 HTML &nbsp;|&nbsp; 백엔드: Python

[![ci](https://github.com/kokotu0/kokotable/actions/workflows/ci.yml/badge.svg)](https://github.com/kokotu0/kokotable/actions/workflows/ci.yml)
[![license](https://img.shields.io/badge/license-MIT-64748b)](LICENSE)

[**라이브 데모**](https://kokotu0.github.io/kokotable/#demo) ·
[**문서**](https://kokotu0.github.io/kokotable/#/docs/getting-started) ·
[**AI 사용 가이드**](https://kokotu0.github.io/kokotable/llms/usage.md) ·
[**Storybook**](https://kokotu0.github.io/kokotable/storybook/) ·
[CHANGELOG](CHANGELOG.md)

[![KokoTable 소개 영상. 주문 표를 금액순으로 정렬한 화면과 MUI, shadcn/ui, Tailwind CSS, Mantine 이름](https://raw.githubusercontent.com/kokotu0/kokotable/master/demo-site/public/intro.png)](https://kokotu0.github.io/kokotable/intro.mp4)

사진을 누르면 소개 영상이 열립니다.

</div>

---

**AI 코딩 도구에 건넬 문장**: KokoTable 코드를 작성하기 전에 설치한 패키지의 `node_modules/kokotable/llms.txt`를 읽고, 구현할 기능의 예제와 공개 타입을 확인하세요. 웹에서는 [사용법과 예제 목록](https://kokotu0.github.io/kokotable/llms.txt)에서 Markdown 원문을 읽을 수 있습니다.

## 무엇을 할 수 있나요?

- **데이터가 적으면 브라우저에서, 많으면 서버에서 처리합니다.** 배열이면 `rows`, 서버에 요청하는 함수면 `getRows`를 넘깁니다. 열 정의와 화면 코드는 같습니다.
- **두 방식의 결과가 같습니다.** 필터와 정렬의 규칙을 맞추고 [공통 시험](demo-site/docs/guides/conformance.md)으로 확인합니다. 예외는 [클라이언트 / 서버 의미 일치](demo-site/docs/client-server-parity.md)에 있습니다.
- **앱에서 쓰던 UI 라이브러리로 그립니다.** `<KokoProvider renderer={muiRenderer}>`처럼 한 번만 고르면 됩니다. 버튼 하나만 바꾸거나 [기본 HTML](demo-site/docs/guides/headless.md)로 직접 그릴 수도 있습니다.
- **요약하고 분석합니다.** [그룹핑](demo-site/docs/guides/grouping.md), [집계](demo-site/docs/guides/aggregation.md), [피벗](demo-site/docs/guides/pivot.md)을 화면에서 바로 쓸 수 있습니다.
- **서버 요청의 형식이 공개되어 있습니다.** 준비된 Python 백엔드를 쓰거나, [JSON Schema](demo-site/docs/backend-contract.md)에 맞춰 직접 만들 수 있습니다.

기능을 예제로 보려면 [기능 둘러보기](demo-site/docs/features.md)로 가세요.

## 설치

React 19.2 이상이 필요합니다.

```bash
npm i kokotable@1.11.1 @tanstack/react-table@8
```

앱에서 쓰는 UI 라이브러리를 골라 추가로 설치하고 CSS를 불러옵니다.

| 화면 키트 | 추가 설치 | CSS |
|---|---|---|
| [MUI](demo-site/docs/guides/mui.md) | `npm i @mui/material@7 @emotion/react@11 @emotion/styled@11` | `import "kokotable/styles.css"` |
| [Mantine](demo-site/docs/guides/mantine.md) | `npm i @mantine/core@9 @mantine/hooks@9` | `import "kokotable/styles.css"` 다음에 `import "@mantine/core/styles.layer.css"` |
| [shadcn/ui](demo-site/docs/guides/shadcn.md) | `npm i tailwindcss@4 class-variance-authority` | 앱 CSS에 아래 두 줄 |
| [Tailwind CSS](demo-site/docs/guides/tailwind.md) | `npm i tailwindcss@4` | 앱 CSS에 아래 두 줄 |

```css
@import "tailwindcss";
@import "kokotable/theme.css";
```

Tailwind CSS를 처음 넣는 앱은 [빌드에도 연결](demo-site/docs/install.md#tailwind-빌드-연결하기)해야 표에 모양이 나옵니다.

가져올 수 있는 경로와 지원 버전은 [설치와 의존성](demo-site/docs/install.md)에 있습니다.

## 빠른 시작

### 배열로 표 만들기

```tsx
import { defineColumns, KokoProvider, KokoTable, useKokoTable } from "kokotable/table";
import { muiRenderer } from "kokotable/renderers/mui";
import "kokotable/styles.css";

type Order = { id: number; status: string; amount: number };

const columns = defineColumns<Order>([
  { type: "text", key: "status", header: "상태", options: ["진행", "취소"], filter: "multiSelect" },
  { type: "number", key: "amount", header: "금액" },
]);
const orders: Order[] = [{ id: 1, status: "진행", amount: 12000 }, { id: 2, status: "취소", amount: 4500 }];

function Orders() {
  const table = useKokoTable({ rows: orders, columns });
  return <KokoTable table={table} title="주문" />;
}

export default function App() {
  return (
    <KokoProvider renderer={muiRenderer}>
      <Orders />
    </KokoProvider>
  );
}
```

- `columns`는 컴포넌트 밖에 두거나 `useMemo`로 감싸세요. 컴포넌트 안에서 매번 만들면 표가 느려집니다.
- 화면 문구는 한국어입니다. 영어로 바꾸려면 `<KokoProvider locale="en" defaults={{ locale: "en-US" }}>`를 쓰세요.

### 서버에서 조회하기

`rows` 대신 `getRows`에 함수를 넘깁니다. 필터, 정렬, 페이지가 바뀔 때마다 표가 이 함수를 호출합니다.

```tsx
import { defineColumns, KokoTable, useKokoTable, type GetRows } from "kokotable/table";

type Order = { idx: number; status: string; amount: number | null };

const columns = defineColumns<Order>([
  { type: "text", key: "status", header: "상태" },
  { type: "number", key: "amount", header: "금액" },
]);

const fetchOrders: GetRows<Order> = async (request, { signal }) => {
  const res = await fetch("/api/orders/query", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(request), signal,
  });
  if (!res.ok) throw Object.assign(new Error(await res.text()), { status: res.status });
  return res.json();
};

export function OrdersPage() {
  const table = useKokoTable({ key: "orders", getRows: fetchOrders, columns, rowId: (row) => String(row.idx) });
  return <KokoTable table={table} title="주문" />;
}
```

FastAPI와 SQLModel을 쓰는 서버라면 주소를 한 줄로 만들 수 있습니다.

```bash
pip install "kokotable-server[fastapi] @ git+https://github.com/kokotu0/kokotable.git@v1.11.1#subdirectory=servers/python"
```

```python
from kokotable_server import ALL_ROWS, TableQuery
from kokotable_server.fastapi import table_query_router
from sqlmodel import select

orders = TableQuery(select(Order), request=OrderRow, response=OrderRow)
app.include_router(table_query_router(orders, get_session, scope=ALL_ROWS, prefix="/api/orders"))   # POST /api/orders/query
```

`request`에 있는 필드로만 거르고 정렬할 수 있고, 그 밖의 필드를 요청하면 400으로 응답합니다. 행에는 `response`에 있는 필드만 담깁니다. 사용자마다 볼 수 있는 행이 다르면 `ALL_ROWS` 대신 조건을 만드는 함수를 `scope`에 넘기세요. 서버까지 처음부터 따라 하려면 [서버에 연결하기](demo-site/docs/guides/server-quickstart.md)를, 서버를 직접 만든다면 [koko 백엔드와 계약](demo-site/docs/backend-contract.md)을 보세요.

## 문서

웹에서 보기: **https://kokotu0.github.io/kokotable/**

공개 사이트의 예제는 브라우저에서 계산합니다. 서버 모드는 데모 서버를 [내 컴퓨터에서 켜면](demo-site/docs/features.md#서버-모드를-내-컴퓨터에서-켜기) 볼 수 있습니다.

| 하려는 일 | 읽을 글 |
|---|---|
| 처음 써 보기 | [시작하기](demo-site/docs/getting-started.md) · [내 데이터로 표 만들기](demo-site/docs/examples/own-data.md) · [핵심 개념](demo-site/docs/concepts.md) |
| 데이터 연결하기 | [클라이언트 · 서버 고르기](demo-site/docs/guides/data-modes.md) · [서버에 연결하기](demo-site/docs/guides/server-quickstart.md) · [페이지 · 가상화](demo-site/docs/guides/pagination-virtualization.md) |
| 열과 행 꾸미기 | [열 정의](demo-site/docs/column-definition.md) · [셀 정의](demo-site/docs/cell-definition.md) · [행 다루기](demo-site/docs/guides/rows.md) · [열 배치](demo-site/docs/guides/column-layout.md) |
| 찾기 | [필터 개요](demo-site/docs/guides/filters.md) · [전역 검색](demo-site/docs/guides/search.md) · [정렬](demo-site/docs/guides/sorting.md) |
| 요약하기 | [그룹 · 집계 · 피벗 고르기](demo-site/docs/guides/grouping-pivot.md) · [그룹핑](demo-site/docs/guides/grouping.md) · [피벗](demo-site/docs/guides/pivot.md) |
| 고치고 저장하기 | [편집](demo-site/docs/guides/editing.md) · [내보내기](demo-site/docs/guides/export.md) · [프리셋 · URL · 기억](demo-site/docs/guides/presets-url.md) |
| 화면 바꾸기 | [화면 고르기](demo-site/docs/guides/screens.md) · [테마](demo-site/docs/theming.md) · [덮어쓰기와 확장](demo-site/docs/customization.md) |
| 백엔드 만들기 | [서버가 하는 일](demo-site/docs/guides/server-concepts.md) · [Python](demo-site/docs/server/README.md) · [GraphQL](demo-site/docs/graphql.md) |
| 문제가 생겼을 때 | [문제 해결](demo-site/docs/troubleshooting.md) |
| 이름과 옵션 찾기 | [API 목록](demo-site/docs/api.md) |

## 저장소 구조

```
packages/core              → kokotable               표 엔진 (UI 라이브러리 없음)
                           → kokotable/engine        필터 계산 · 요청 변환 (확장을 만들 때)
packages/table             → kokotable/table         표 화면 (네 키트가 함께 씀)
packages/renderers/core    → kokotable/renderers/core 기본 HTML 표 · 화면 훅 (UI 라이브러리 없음)
packages/renderers/{kit}/  → kokotable/renderers/{kit}  키트마다의 버튼 · 입력칸과 테마
packages/registry/shadcn/  → shadcn 레지스트리       npx shadcn add 로 앱에 복사
contract/                  → JSON Schema             프런트엔드와 백엔드가 공유하는 요청 형식
tests/                     → 공통 시험               api · conformance · consumer · contract · perf · scripts · site · table
tests/conformance/         → 결과 비교               같은 데이터로 서버 676건, 클라이언트 487건 검사
servers/python/            → kokotable-server        Python 백엔드 (TableRequest → SQLAlchemy → TableResponse)
stories/                   → Storybook               기능별 화면
demo-site/                 → GitHub Pages            랜딩 + 문서 + 라이브 데모
demo-site/vendor/          → @hq/library-docs        문서 사이트 전용 설치 파일
```

[표 엔진 소스](packages/core/src/)는 기능별로 폴더가 나뉘어 있습니다. 필터와 전역 검색은 `filters/`, 정렬은 `sorting/`, 그룹핑은 `grouping/`, 피벗은 `pivot/`에 있습니다. 요청과 응답의 타입은 `contract.ts`에 있습니다.

프런트엔드와 백엔드는 따로 배포하지만 한 저장소에 둡니다. 요청 형식이 바뀌면 `npm run contract:verify`가, 결과가 달라지면 공통 시험이 실패해서 바로 알 수 있습니다.

## 개발

```bash
npm ci
npm test                  # vitest
npm run typecheck         # 패키지 · 설계 조건의 타입과 문서 코드 예제 검증
npm run api:surface:check # 진입점별 공개 이름과 생성된 API 문서 대조
npm run storybook         # http://localhost:6006
npm run site:dev          # 랜딩 · 문서 · 라이브 데모 (http://localhost:5173)
npm run site:build        # site-dist/ (+ storybook) — GitHub Pages 산출물
npm run release:check     # 배포 전 관문
```

<a id="문서-데모의-서버-선택"></a>

### 문서 데모의 서버

[데모 의존성](demo-site/docs/server/README.md#development)을 설치한 뒤 `npm run demo:server`로 `127.0.0.1:8765`를 띄웁니다. 데이터는 저장소 루트의 `.demo-data/demo-<지문>.db`에 처음 한 번 만들고, 폴더는 `DEMO_DATA_DIR`로 바꿉니다.

`npm run site:dev`로 사이트를 연 뒤 상단 데모 설정에서 데이터 모드 · 렌더러를 고릅니다. 주문 예제의 서버 모드는 조건을 적용할 때마다 `POST /orders/query`를 보냅니다. 클라이언트 모드는 `GET /orders/all`로 받은 행을 같은 서버를 쓰는 주문 예제끼리 공유합니다. [데모 설정](demo-site/docs/features.md#예제-쓰는-법)에서 테마와 표 모양을 바꾸고 설정 링크를 복사할 수 있습니다.

다른 주소의 데모 서버를 쓰려면 `VITE_DEMO_API`에 적습니다. 빈 문자열을 지정하면 서버를 끕니다. 공개 사이트는 서버 없이 `VITE_DEMO_STATIC=1`로 빌드합니다. 조회 응답을 파일로 함께 올리고 클라이언트 모드만 엽니다. 공통 시험용 HTTP 서버와는 데이터와 스키마가 다릅니다.


## 라이선스

MIT
