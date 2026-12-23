`headers.tsx` 는 런타임 테스트가 아니라 **타입 레벨 검증**이다 — `npx tsc -p tests/renderers/checks`.

확인하는 것:

| 조건 | 위반 시 |
|---|---|
| 컬럼 메뉴 `run(ctx)` 의 ctx 는 `ColumnMenuCtx` (column · sort · grouping …), 행 메뉴는 `RowMenuCtx` (row · group …) | 서로 바꿔 쓰면 TS2322 |
| `run` 시그니처가 다르면(인자 둘·ctx 아닌 타입) 오류 | TS2322 |
| `defineHeader` 의 `slots`/`rules` 키는 다섯·여섯 개로 닫혀 있다 | 없는 키는 TS2353 |
| `menus.column` 패치에 행 메뉴 항목을 넣을 수 없다 | TS2322 |

`slots.tsx` 는 자리 스타일(`slotProps`) 계약을 본다:

| 조건 | 위반 시 |
|---|---|
| `KokoTableSlotProps` 의 키는 `KOKO_TABLE_SLOTS` 의 스물여섯으로 닫혀 있다 (표·Provider·`FilterArea` 등 모두) | 없는 자리 이름은 TS2353 |
| 함수 꼴 값은 행·열이 있는 자리만 받고, 그 자리의 ctx(`row`·`column`·`header`·`node` …)가 행 타입 `T` 로 좁혀진다 | 다른 자리의 ctx 를 읽으면 TS2339, 객체만 받는 자리에 함수를 주면 TS2559 · TS2560, 함수가 그 자리에 없는 값을 돌려주면 TS2322 |
| 피벗 자리(`KokoPivotSlotProps`)는 `headerCell`·`row`·`cell`·`totalRow` 넷이고 객체만 받는다 | 없는 자리는 TS2353, 함수는 TS2559 |
| `PivotTable`·`VirtualPivotTable` 의 `slotProps` 가 피벗 자리 타입이고, Provider `slotProps` 는 피벗만의 자리(`totalRow`)를 받지 않는다 | Provider 에 `totalRow` 는 TS2353 |
| Provider `defaults.filterInput` 은 자리 `filterInput` 과 같은 `variant`·`size` 만 받고 키마다 줄 수 있다 | 없는 모양·크기는 TS2322, `sx` 는 TS2353 |
| 자리 값의 props 는 공통 스타일과 자리별 속성을 받는다 | 없는 값은 TS2322 |
