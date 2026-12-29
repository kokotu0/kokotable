# kokotable

> React와 TypeScript용 표 라이브러리입니다. 같은 열 정의로 브라우저 배열을 다루거나 서버에 필터·정렬·페이지를 요청합니다. 기본 HTML 표, MUI·shadcn/ui·Tailwind CSS·Mantine 화면, 직접 그리는 화면용 훅이 있습니다.

**코딩 도구**: [표·피벗 선택 기준과 완성 예제](llms/usage.md)를 먼저 읽으세요. 앱에 설치한 버전의 가이드는 `node_modules/kokotable/llms.txt`입니다. `PivotTable`에는 `usePivot(table, spec)`의 `pivot` 또는 `runClientPivot(rows, spec)`의 `result`를 넘깁니다. 서버 표에서는 `usePivot(table, spec, { getPivot })`을 쓰세요. 현재 페이지의 행만 집계하면 전체 합계가 틀립니다.

### 설치

```sh
npm i kokotable@1.10.0 @tanstack/react-table@8
# 아래 첫 표와 피벗 예제는 MUI 사용
npm i @mui/material@7 @emotion/react@11 @emotion/styled@11
npm i -D typescript@5 @types/react@19 @types/react-dom@19
```

앱 시작 파일(`src/main.tsx`)에서 `import "kokotable/styles.css";`를 불러오세요. Tailwind CSS는 필요 없습니다.

### 첫 표

Vite React 앱의 App.tsx입니다. JSX는 react-jsx, 모듈 해석은 bundler를 씁니다. 상태 필터와 제목 검색은 즉시 적용되고, 처음에는 쪽수가 큰 책부터 보입니다. 열 헤더를 눌러 정렬합니다.

```tsx
import { defineColumns, KokoProvider, KokoTable, useKokoTable } from "kokotable/table";
import { muiRenderer } from "kokotable/renderers/mui";

type Book = { id: number; title: string; state: string; pages: number };
const books: Book[] = [
  { id: 1, title: "밤 산책", state: "대출", pages: 128 },
  { id: 2, title: "별자리", state: "보관", pages: 310 },
  { id: 3, title: "낮 산책", state: "보관", pages: 206 },
];
const columns = defineColumns<Book>([
  { type: "text", key: "title", header: "제목", filter: { defaultOperator: "contains" } },
  { type: "text", key: "state", header: "상태", options: ["대출", "보관"], filter: "multiSelect" },
  { type: "number", key: "pages", header: "쪽수", agg: "sum" },
]);
function Books() {
  const table = useKokoTable({
    key: "library", rows: books, columns, rowId: book => String(book.id),
    apply: "instant", initial: { sort: "-pages", pageSize: 10 },
  });
  return <KokoTable table={table} title="도서" />;
}
export default function App() {
  return (
    <KokoProvider renderer={muiRenderer} styles={{
      row: ({ original }) => (original as Book).state === "대출"
        ? { style: { fontWeight: 700 } }
        : undefined,
    }}>
      <Books />
    </KokoProvider>
  );
}
```

열의 key는 행 필드 경로입니다. 날짜는 `type: "date"`, 참거짓은 `type: "boolean"`입니다. `columns`는 모듈 상수나 `useMemo`로 두세요. 행 배열(`rows`)이 바뀌면 다시 계산합니다. 받는 동안은 `rows: undefined`를 넘깁니다. `apply`를 생략하면 검색 버튼을 눌러야 적용됩니다.

### 화면을 바꿔도 같은 스타일 쓰기

첫 표의 `KokoProvider`는 `renderer`로 키트를 고르고 `styles.row`로 대출 중인 책을 굵게 표시합니다. 표 화면은 늘 `kokotable/table`에서 가져오고, 키트를 바꾸려면 렌더러만 `kokotable/renderers/{mui,shadcn,tailwind,mantine}`의 `muiRenderer` · `shadcnRenderer` · `tailwindRenderer` · `mantineRenderer` 중 하나로 바꿉니다. `renderer`를 빼면 꾸밈 없는 기본 HTML(`htmlRenderer`)로 그리므로 MUI import와 설치가 필요 없습니다. 버튼 하나만 앱 것으로 바꾸려면 `defineRenderer(muiRenderer, { parts: { Button: MyButton } })`를 넘깁니다.

### 그룹핑으로 원래 행 펼치기

표 옵션에 `initial: { groupBy: ["state"] }`를 더하면 상태별로 묶여 시작합니다. 그룹을 펼치면 책이 보이고, 쪽수 열의 소계는 열의 `agg: "sum"`으로 정합니다. 그룹을 펼쳐 두려면 `initial.expand: 1`을 더합니다. 그룹 이름도 그 열의 `cell` 함수가 그리는데 이때 `row`에는 묶은 열의 값만 있으니, `cell`은 `row`의 다른 칸이 아니라 `value`나 `renderedValue`로 그리세요([셀 정의](llms/cell-definition.md)).

### 피벗 표 만들기

행과 열에 놓은 값으로 새 표를 만듭니다. 각 셀의 값은 집계 함수로 정합니다. 아래는 독립된 App.tsx입니다. 원래 행을 펼치는 표 설정이나 TableRequest를 쓰지 않습니다. 필터가 필요하면 먼저 거른 배열을 넘깁니다.

```tsx
import type { PivotSpec } from "kokotable";
import { runClientPivot } from "kokotable/engine";
import { PivotTable } from "kokotable/table";

const rows = [
  { room: "서관", month: "3월", count: 5 },
  { room: "서관", month: "4월", count: 8 },
  { room: "동관", month: "4월", count: 2 },
];
const spec: PivotSpec = {
  axes: [[{ source: "room" }], [{ source: "month" }]],
  values: [{ source: "count", agg: "sum" }],
};
export default function App() {
  return <PivotTable result={runClientPivot(rows, spec)} />;
}
```

### 서버와 화면 선택

서버 모드는 `rows` 대신 `getRows`에 함수를 줍니다. `getRows(request, { signal })`는 걸린 조건(`TableRequest`)을 JSON으로 POST하고, 실패하면 예외를 던지며, 성공하면 `{ rows, total }`이나 koko 백엔드의 응답 본문(`TableResponse`)을 돌려줍니다. 추가 설치는 없습니다. 가상화 화면은 `kokotable/table/virtual`의 `VirtualKokoTable`과 `@tanstack/react-virtual@3`을 씁니다.

## 사용법

- [전체판](llms-full.txt): 설치부터 기능별 예제, 서버 계약까지 한 파일
- [시작하기](llms/getting-started.md): 클라이언트와 서버 각각의 완성 코드
- [열 정의](llms/column-definition.md): 열의 종류와 옵션
- [필터](llms/guides/filters.md): 연산자와 열 종류별 필터
- [검색](llms/guides/search.md): 여러 열에서 찾기
- [편집](llms/guides/editing.md): 값 검증과 저장
- [그룹핑](llms/guides/grouping.md): 원래 행 접기와 펼치기
- [집계](llms/guides/aggregation.md): 소계와 합계 줄
- [피벗](llms/guides/pivot.md): 행 축 × 열 축, 측정값, 별도 서버 응답
- [서버 모드](llms/guides/server-mode.md): 요청과 응답 연결
- [서버가 하는 일](llms/guides/server-concepts.md): TableQuery, 행 범위, Records, 피벗을 언제 쓰나
- [백엔드 계약](llms/backend-contract.md): TableRequest와 TableResponse
- [기본 HTML 표](llms/code/headless/html.md): 입력기와 스타일 교체
- [행 강조](llms/code/styling/rows.md): 취소 주문과 VIP 고객에 공통 스타일 적용
- [MUI](llms/guides/mui.md): 설치와 렌더러 설정
- [shadcn/ui](llms/guides/shadcn.md) 레지스트리에서 KokoTable 가져오기
- [Tailwind CSS](llms/guides/tailwind.md) 유틸리티로 꾸미기
- [Mantine](llms/guides/mantine.md) 앱 테마 연결하기
- [헤드리스](llms/guides/headless.md): kokotable/renderers/core 훅과 HTML

## Optional

- [API 목록](llms/api.md): 진입점별 공개 타입과 함수
