# kokotable shadcn 화면 (레지스트리)

`kokotable` 표를 shadcn/ui 부품 + Tailwind 로 그리는 코드다. 이 폴더는 **shadcn 레지스트리**를 관리한다.
`npx shadcn add` 가 부품 코드를 앱의 `components/kokotable/` 로 복사해 간다 — 복사된 코드는 앱의 것이니 마음대로 고친다.

기본 HTML · MUI · shadcn은 `kokotable/renderers/core`의 화면 훅과 렌더러 계약을 함께 쓴다.
표 정의와 조회 조건을 유지하면서 [같은 주문의 행 스타일](../../../demo-site/docs/examples/styling.md#행-스타일)을 비교할 수 있다.

## 들여오기

앱에 복사하려면 `koko-renderer.json`을 설치하고 표와 Provider를 `@/components/kokotable`에서 불러온다.
가상화는 `koko-table-virtual.json`을 설치하고 `@/components/kokotable/virtual`을 사용한다.
npm 판 `shadcnRenderer`와 같은 것은 `@/components/kokotable/shadcn-renderer`에 있다.
원본 화면은 [공통 소스](../../renderers/core/src/view/index.tsx) 한 곳에서 관리한다. 레지스트리판에만 따로 두는 파일은 둘이다.

- [`ui.tsx`](ui.tsx) — 패키지판 `view/ui.tsx` 대신 들어간다. 이름은 같고 기본 구현이 앱의 `@/components/ui/*`다. 렌더러 `parts`가 주는 부품이 이긴다. `registry:build`가 두 판의 내보내는 이름이 같은지 본다.
- [`shadcn-renderer.tsx`](shadcn-renderer.tsx) — 구역 모양만 적은 `shadcnRenderer`.

묶을 때 패키지 안쪽 경로 `../elements/controls`(`cn`)는 앱의 `@/lib/utils`로 바뀐다(`scripts/registry-stage.mjs`).

앱에 표를 넣을 때는 [설치 안내](../../../demo-site/docs/guides/shadcn.md#소개-및-설치)를 따른다.

### 로컬 변경 확인

배포 전 변경을 확인하려면 저장소 루트에서 같은 소스로 패키지와 레지스트리를 만든다.

```bash
npm ci
npm pack
npm run registry:build -- --base http://127.0.0.1:4100/r
python3 -m http.server 4100 --bind 127.0.0.1 --directory packages/registry/shadcn/dist
```

다른 터미널에서 저장소와 같은 상위 폴더에 있는 시험용 shadcn 앱으로 이동한다. `add`가 npm의 `kokotable`을 설치할 수 있으므로 부품을 추가한 뒤에 로컬 패키지를 다시 설치한다.

```bash
npx shadcn@4.24.1 add http://127.0.0.1:4100/r/koko-renderer.json
npm i ../koko-table/kokotable-1.1.0.tgz @tanstack/react-table@8
```

가상 스크롤도 확인하려면 다음 명령을 실행한다.

```bash
npx shadcn@4.24.1 add http://127.0.0.1:4100/r/koko-table-virtual.json
npm i ../koko-table/kokotable-1.1.0.tgz @tanstack/react-virtual@3
```

### 항목

| 항목 | 담는 것 |
|---|---|
| `koko-table` (block) | `KokoTable` · `TableRoot` — 아래를 모아 표 화면 하나 |
| `koko-table-virtual` (block) | `VirtualKokoTable` — 가상 스크롤 본문 |
| `koko-provider` | `KokoProvider` — 문구(한국어 · 영어) · 기본값 · 자리 class 를 앱 전체에 |
| `koko-table-layout` | 위 · 옆 필터 레이아웃, 도구 막대, 필터 접기, 옆 패널 폭 |
| `koko-global-search` | 전역 검색 칸, 검색 · 초기화 막대 |
| `koko-filter-area` · `koko-filter-inputs` · `koko-operator-menu` · `koko-compact-filter` | 필터 구역과 입력 종류마다의 입력(텍스트 논리식 · 숫자 범위/목록 · 날짜 한 날/기간/기간 이름 · 선택/다중 선택/참거짓 · 관계 · 선형), 연산자 메뉴, 요약 팝오버 |
| `koko-filter-status` | 적용 조건 단추 · 창 |
| `koko-table-content` | 표 본문 — 행 · 그룹 행 · 집계 칩 · 상세 패널 · 편집 · 단계 펼치기 |
| `koko-header-cell` · `koko-column-menu` · `koko-context-menu` | 머리 칸(정렬 · 폭 · 끌어 옮기기), 열 메뉴, 행 문맥 메뉴 |
| `koko-display-columns` · `koko-edit-cell` · `koko-table-states` | 번호 · 선택 · 펼침 · 작업 열, 칸 편집기, 0건 · 오류 · 불러오는 중 |
| `koko-pagination` · `koko-column-visibility` | 쪽 나눔, 열 표시 메뉴 |
| `koko-grouping-bar` · `koko-selection-bar` | 그룹 막대(집계 칩 · 그룹 설정), 선택 막대 |
| `koko-pivot-table` · `koko-pivot-chart` | 피벗 표, 피벗 차트 |
| `koko-pivot-config` · `koko-pivot-view` | 피벗 설정 패널, 표와 차트를 오가는 결과 화면 |
| `koko-virtual-table` | 가상 스크롤 본문 |
| `koko-virtual-columns` | 식 열 구역(`FormulaColumnSection`) |
| `koko-export` · `koko-preset-bar` · `koko-share` | 내보내기, 프리셋 막대, 공유 (표 블록이 끌고 오지 않는다 — 필요하면 따로 add. 피벗 · 가상 스크롤 본문도 같다) |
| `koko-kit` | 자리 class 문맥 · 기본 select · checkbox · 아이콘 |

## 쓰는 법

두 꼴 가운데 하나로 넘긴다.

```tsx
// 1) 직렬화 꼴 — 함수가 없어 Next.js 서버 컴포넌트에서 그대로 부를 수 있다
import { KokoTable } from "@/components/kokotable";

export default function Page() {
  return <KokoTable title="주문" options={{
    key: "orders", endpoint: "/api/orders/query", select: true, initial: { pageSize: 20 },   // 클라이언트 모드면 endpoint 대신 rows 에 행 배열
    columns: [
      { type: "text", key: "name", header: "이름" },
      { type: "text", key: "region", header: "지역", options: ["서울", "부산"] },
      { type: "number", key: "amount", header: "금액", agg: "sum" },
    ],
  }} />;
}
```

```tsx
// 2) 표 객체 — 셀 그리기 · 행 작업 · 상세 패널처럼 함수가 드는 기능은 이 꼴로 ('use client' 컴포넌트 안에서)
"use client";
import { defineColumns, KokoTable, useKokoTable } from "@/components/kokotable";

const columns = defineColumns<Order>([
  { type: "text", key: "name", header: "이름" },
  { type: "number", key: "amount", header: "금액" },
]);

export function Orders() {
  const table = useKokoTable({
    key: "orders", columns,
    getRows: (request, { signal }) => fetchOrders(request, signal),   // 클라이언트 모드면 getRows 대신 rows: 행 배열
    select: true, detail: (order) => <OrderDetail order={order} />,
  });
  return <KokoTable table={table} title="주문" />;
}
```

자리를 직접 정하려면 `TableRoot` 안에 `FilterArea` · `TableContent` · `Pagination` … 을 props 없이 놓는다.
각 부품의 props는 복사된 파일에서 확인한다.

## 꾸미기

[공통 스타일](../../../demo-site/docs/theming.md#styles)은 `KokoProvider`의 `styles`에 둔다. 표 하나에는 `KokoTable`의 `styles`를 쓴다.
아래 코드는 클라이언트 컴포넌트에서 선택한 행만 강조한다.

```tsx
import { KokoProvider } from "@/components/kokotable";

<KokoProvider styles={{ row: ({ selected }) => selected ? { className: "bg-primary/10" } : undefined }}>
  <Orders />
</KokoProvider>
```

### shadcn 전용 class

공통 자리에 다른 키트와 같은 class 가 붙는다: `koko-<자리>`(`koko-root` · `koko-toolbar` · `koko-filter` · `koko-header-cell` ·
`koko-row` · `koko-cell` · `koko-group-row` · `koko-pagination` …)와 상태 class `koko-selected` · `koko-editing` ·
`koko-error` · `koko-pinned`. 그 위에 Tailwind class 를 자리마다 얹는다:

```tsx
<KokoTable
  table={table}
  classNames={{
    headerCell: "bg-muted/60 uppercase tracking-wide",
    row: "hover:bg-primary/5 [&.koko-selected]:bg-primary/10",
    pagination: "border-t pt-3",
  }}
/>
```

앱 전체에 줄 것은 `KokoProvider` 에 준다(표의 `classNames` 는 그 위에 얹힌다):

```tsx
<KokoProvider classNames={{ table: "rounded-xl" }}>{children}</KokoProvider>
```

앱 CSS 로 class 를 직접 잡아도 된다 — `.koko-header-cell { … }`. 색은 shadcn 테마 변수(`bg-background` · `text-muted-foreground` ·
`border` · `bg-accent` …)만 써서 앱의 테마 · 다크 모드를 그대로 따른다. 더 바꿀 것은 복사된 `components/kokotable/*.tsx` 를 고친다.

### 문구

기본은 한국어다. 영어는 `locale="en"`, 일부만 바꿀 때는 `labels`(준 키만 바뀐다):

```tsx
<KokoProvider locale="en">{children}</KokoProvider>
<KokoTable table={table} labels={{ ui: { empty: "주문이 없습니다" } }} />
```

## 두 판(radix · base)을 다 받는 규칙

shadcn 은 `init` 때 고른 판(Radix UI · Base UI)대로 `button` · `popover` · `dropdown-menu` … 를 깐다. 여기 부품은 두 판에서 같은
코드가 돌도록 **두 판이 같이 받는 props 만** 쓴다:

- `asChild`(radix) · `render`(base) 를 쓰지 않는다 — 트리거는 스스로 `<button>` 을 그리고 모양은 `buttonVariants()` class 로.
- 메뉴 항목은 `onClick` 으로 받는다(radix 의 `onSelect` 는 base 에 없다). `DropdownMenuLabel` 은 `DropdownMenuGroup` 안에서만.
- shadcn `select` · `checkbox` · `tooltip` · `calendar` 는 쓰지 않는다 — 값 바꾸기 · 반쯤 선택 props 가 판마다 달라
  기본 `<select>` · `<input type="checkbox">`(`kit.tsx`) · `title` · 자체 달력(`useMonthCalendar`)을 쓴다.
- 아이콘은 `icons.tsx` 에 둔다 — lucide-react 판마다 아이콘 이름이 달라진다.

`npm run registry:typecheck` 가 이것을 막는다: `typecheck/ui/` 의 대역이 두 판의 공통 props 만 적어 두어, 한쪽에만 있는
props 를 쓰면 타입 검사가 깨진다. 대역에 없는 shadcn 부품을 들이려면 대역을 먼저 더한다.

## 개발

```bash
npm run registry:typecheck   # kokotable 선언 파일을 만들고 부품 코드를 shadcn 앱과 같은 엄격함으로 본다
npm run registry:build       # registry.json 검사(파일 · import 와 항목 의존이 맞나) + shadcn build → dist/r/*.json
npm run registry:smoke       # 빈 Vite(radix) · Next.js(base) 앱에 add → build → Playwright (scripts/registry-smoke.sh)
```

- 부품을 더하면 `registry.json` 의 항목에 파일을 넣는다. 다른 항목의 파일을 부르면 그 항목을 `registryDependencies` 에 이름으로
  적는다 — `registry:build` 가 주소(`--base`)로 바꿔 넣고, import 와 어긋나면 멈춘다.
- 첫 줄은 `'use client'` — Next.js App Router 의 서버 컴포넌트가 부품을 그대로 부른다.
- 시험 앱이 쓰는 페이지 · 자료는 `smoke/` 에 있다. 사진은 `smoke-shots/`(저장소 밖).
- 본뜬 코드의 라이선스: [LICENSE-THIRD-PARTY.md](LICENSE-THIRD-PARTY.md) (tablecn MIT · Lucide ISC).
