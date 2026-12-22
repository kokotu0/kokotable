`constraints.tsx` 는 런타임 테스트가 아니라 **타입 레벨 검증**이다.
일부 훅이 `declare` 라 실행되지 않고, 컴파일이 통과하는지만 본다.

작성 시점에 아래 위반이 각각 잡히는 것을 확인했다:

| 위반 | 오류 |
|---|---|
| 백엔드에 없는 연산자 (`"startsWithh"`) | TS2820 — `"startsWith"` 오타 제안까지 |
| 확장하지 않은 헬퍼 메서드 호출 | TS2339 |
| 확장 메서드의 인자 타입 위반 | TS2322 |

`props.tsx` 는 1.0 열 정의 props(`src/columns/props.ts`)를 본다. 실제 `createColumnHelper`로 열을 만들고,
막는 칸은 `@ts-expect-error` 로 적는다 — 그 줄이 오류가 아니게 되면(막던 칸이 풀리면) 컴파일이 깨진다.
막는 것: 머리글 없음, `filter.hidden` · `filter.options` · `filter.detail` · `grow`, 날짜 아닌 열의 `dateMode` · `withTime`,
열 값 타입과 다른 선택지(`load` · `cascade` 포함), `cascade` 에 `levels` 와 `dependsOn` 둘 다, 선언한 `ColumnCustom` 에 없는 칸,
`setProps` 의 `meta` · `enableSorting` · `filter`, 빌더 `key` 쓰기, 구조 값 열의 맨 위 `operators`, 배열을 돌려주는 팩.
