`constraints.tsx` 는 런타임 테스트가 아니라 **타입 레벨 검증**이다.
일부 훅이 `declare` 라 실행되지 않고, 컴파일이 통과하는지만 본다.

작성 시점에 아래 위반이 각각 잡히는 것을 확인했다:

| 위반 | 오류 |
|---|---|
| 백엔드에 없는 연산자 (`"startsWithh"`) | TS2820 — `"startsWith"` 오타 제안까지 |
| 행에 없는 열 `key` | TS2322 |
| 열을 돌려주는 함수의 인자 타입 위반 | TS2322 |

`props.tsx` 는 `defineColumns` 의 열이 받는 칸을 본다(`src/columns/defineColumns.ts`).
막는 칸은 `@ts-expect-error` 로 적는다 — 그 줄이 오류가 아니게 되면(막던 칸이 풀리면) 컴파일이 깨진다.
막는 것: 행에 없는 `key`, 머리글 없음, `filter.hidden` · `filter.options` · `filter.detail` · `grow`, 날짜 아닌 열의 `dateMode` · `withTime`,
열 값 타입과 다른 선택지(`load` · `cascade` 포함), `cascade` 에 `levels` 와 `dependsOn` 둘 다, 선언한 `ColumnCustom` 에 없는 칸,
`props` 의 `meta` · `enableSorting` · `filter`, 구조 값 열의 맨 위 `operators`.

`defineColumns.tsx` 는 열 종류와 행 타입이 맞는지 본다. 막는 것마다 바로 옆에 되는 것을 함께 적는다.
막는 것: 행에 없는 `key` 와 모르는 종류, 그 종류에 없는 연산자(숫자 열의 `contains`, 글자 열의 `betweenInclusive` · `lessThan` 등)와 필터 입력(숫자 열의 `filter: "text"`),
관계 열 안쪽 필드의 `type` 에 없는 연산자, 값 하나인 필드의 `relation` · `linear`, 참거짓 필드의 `number` · `date`,
관계 열 `fields` 의 `key` · `levels` 오타, 목록을 지나는 `key` 에 `reduce` 가 없는 것(지나지 않는 `key` 에 있는 것도), 열의 값이 아닌 선택지를 자리에서 적은 것.

막지 않는 것과 까닭:

| 통과하는 것 | 까닭 |
|---|---|
| `number` 열과 글자 필드 | 소수를 글자로 싣는 서버가 있다 |
| `date` 열과 숫자 필드 | 시각을 밀리초로 싣는 서버가 있다 |
| `boolean` 열과 숫자 · 글자 필드 | `0` · `1` 이나 `"TRUE"` 로 싣는 서버가 있고, 필터가 같은 값으로 읽는다 |
| `text` 열과 목록 · 객체 필드 | 칸을 앱이 직접 그리는 열을 이렇게 적는다 |
| `number` · `date` · `boolean` 열과 목록 필드 | 여러 값을 가진 칸(번호 목록 등)에 선택지를 단다 |
| 모르는 집계 이름 | 앱이 등록한 집계일 수 있다 |
| 상수로 빼 둔 `string[]` 의 내용 | 타입에 값이 없다 |
| `filter: { kind }` 로 준 직접 만든 필터 종류의 연산자 이름 | `filterSpec(kind, …)` 은 검사한다 |

`key` 를 넓게 받는 도우미(`(key: keyof Row & string) => ({ type: "number" as const, key, … })`)는 행에 참거짓 필드가 있으면 걸린다.
받을 필드만 적는다(`key: "amount" | "price"`).
