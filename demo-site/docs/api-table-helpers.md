# kokotable/table — 훅과 도우미

`kokotable/table`에서 가져오는 이름 15개를 이름마다 한 절씩 적었습니다. 절마다 시그니처, 인자, 반환값, 속성이 있습니다. 이름과 한 줄 설명만 훑으려면 [API 목록](api.md#kokotabletable)을 보세요.

앱 코드가 한 import 줄로 쓰는 이름입니다. 표 만들기(`defineColumns` · `useKokoTable`), `KokoProvider` · `KokoTable` · `TableRoot`, 자리에 놓는 부품이 여기 있습니다. 키트 모양은 `KokoProvider`의 `renderer`에 `kokotable/renderers/<키트>`의 렌더러(`muiRenderer` 등)를 넘겨 고릅니다. 안내: [KokoTable props](guides/table-screen.md) · [덮어쓰기와 확장](customization.md) · [테마](theming.md).

**읽는 법.** 타입은 소스에 적힌 그대로 옮겨 제네릭과 overload가 남아 있고, 상속한 속성은 이 타입에 적용된 타입 인자로 보입니다. 기본값 칸에 값이 있으면 JSDoc `@default`나 인자 초깃값입니다. `없음`은 기본값이 없다고 적힌 것, `미기재`는 기본 동작이 문서에 없는 것, `해당 없음 (필수)`는 꼭 넘겨야 하는 속성·인자입니다. Provider나 앱 기본값을 주면 여기 적힌 내장값보다 그 값이 먼저입니다.

하려는 일에서 출발하려면 [작업별 핵심 API](api.md#작업별-핵심-api)를 보세요. 다른 진입점에서 먼저 내보낸 이름은 그 진입점의 절로 연결합니다. 이 글은 `npm run api:surface`가 코드의 타입과 JSDoc에서 만들므로, 고칠 내용은 소스의 JSDoc에 적습니다.

## 전체 참조

### `cascade`

`kokotable`에서 내보내는 것과 같은 선언입니다. 설명은 [`cascade`](api-kokotable.md#cascade) 절에 있습니다.

### `conditions`

`kokotable`에서 내보내는 것과 같은 선언입니다. 설명은 [`conditions`](api-kokotable.md#conditions) 절에 있습니다.

### `copyToClipboard`

함수 · `packages/renderers/core/src/menus/copy.ts` · 안내: [내보내기 › 클립보드](guides/export.md#클립보드)

클립보드 복사 — 메뉴 항목의 `ctx.copy(text)`.
`navigator.clipboard` 가 없으면(비보안 컨텍스트·구형 브라우저) 조용히 실패한다.

```ts
function copyToClipboard(text: string): void
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `text` | `string` | 해당 없음 (필수) | 클립보드에 복사할 문자열. |

### `defineCellRenderer`

함수 · `packages/renderers/core/src/cells.ts` · 안내: [덮어쓰기와 확장 › 셀 · 집계 · 내보내기 늘리기](customization.md#셀--집계--내보내기-늘리기)

정의 헬퍼 — `T` 를 고정해 `ctx.row` 가 좁혀진다

```ts
function defineCellRenderer<T extends RowData = any>(def: CellRendererDef<T>): CellRendererDef<T>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `def` | `CellRendererDef<T>` | 해당 없음 (필수) | 속성은 [`CellRendererDef`](api-table-props.md#cellrendererdef) |

반환: `CellRendererDef<T>`

관련: [`CellRendererDef`](api-table-props.md#cellrendererdef)

### `defineColumns`

`kokotable`에서 내보내는 것과 같은 선언입니다. 설명은 [`defineColumns`](api-kokotable.md#definecolumns) 절에 있습니다.

### `defineHeader`

함수 · `packages/renderers/core/src/columns/defineHeader.ts` · 안내: [덮어쓰기와 확장 › 헤더 정의하기](customization.md#헤더-정의하기)

헤더 정의 — 타입을 좁혀 주는 항등 함수. Provider `headers[]` 나 `setHeader({ label, def })` 에 넣는다

```ts
function defineHeader<T extends RowData = any>(def: HeaderDef<T>): HeaderDef<T>
```

| 인자 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `def` | `HeaderDef<T>` | 해당 없음 (필수) | 헤더 정의. |

반환: `HeaderDef<T>`

관련: [`HeaderDef`](api-table-props.md#headerdef)

### `extractRowValues`

`kokotable/engine`에서 내보내는 것과 같은 선언입니다. 설명은 [`extractRowValues`](api-engine.md#extractrowvalues) 절에 있습니다.

### `invalidateTables`

`kokotable`에서 내보내는 것과 같은 선언입니다. 설명은 [`invalidateTables`](api-kokotable.md#invalidatetables) 절에 있습니다.

### `load`

`kokotable`에서 내보내는 것과 같은 선언입니다. 설명은 [`load`](api-kokotable.md#load) 절에 있습니다.

### `planChart`

`kokotable`에서 내보내는 것과 같은 선언입니다. 설명은 [`planChart`](api-kokotable.md#planchart) 절에 있습니다.

### `transposePivot`

`kokotable/engine`에서 내보내는 것과 같은 선언입니다. 설명은 [`transposePivot`](api-engine.md#transposepivot) 절에 있습니다.

### `useIsNarrow`

훅 · `packages/renderers/core/src/view/TableLayout.tsx` · 안내: [모양 바꾸기 › 앱의 모든 표에 적용하기](guides/shapes.md#앱의-모든-표에-적용하기)

좁은 화면(Tailwind sm 아래)인가 — 서버 렌더와 첫 렌더는 넓은 화면으로 본다(수화 불일치를 막으려고)

```ts
function useIsNarrow(): boolean
```

반환: `boolean`

### `useKokoTable`

`kokotable`에서 내보내는 것과 같은 선언입니다. 설명은 [`useKokoTable`](api-kokotable.md#usekokotable) 절에 있습니다.

### `usePivot`

`kokotable`에서 내보내는 것과 같은 선언입니다. 설명은 [`usePivot`](api-kokotable.md#usepivot) 절에 있습니다.

### `useTableRoot`

훅 · `packages/renderers/core/src/view/rootContext.tsx` · 안내: [애드온 › 직접 만든 버튼 쓰기](guides/addons.md#직접-만든-버튼-쓰기)

가장 가까운 `TableRoot` 의 표 — `KokoTable` 안(바꾼 부품 등)에서는 그 화면의 표. 둘 다 밖이면 던진다.

```tsx
function SelectedCount() {
  const table = useTableRoot();
  return <span>{table.selection.ids.length}</span>;
}
```

```ts
function useTableRoot<T extends RowData = RowData>(): KokoTableInstance<T>
```

반환: `KokoTableInstance<T>`

관련: [`KokoTableInstance`](api-kokotable.md#kokotableinstance)
