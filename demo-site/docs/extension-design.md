# 확장 계약 설계

필터 종류, 열 헤더, 메뉴, 셀 표시, 집계, 내보내기 형식을 새로 만들 때 필요한 타입과 규칙입니다. 처음 만들어 본다면 짧은 예제가 있는 [덮어쓰기와 확장](customization.md)부터 읽으세요. 여기서는 그 예제에 없는 항목과 적용 순서를 찾습니다.

| 만들 것 | 함수 | 등록하는 곳 | 가져오는 곳 |
|---|---|---|---|
| [필터 종류](#1-필터-kind) | `defineFilterKind` | 열의 `filter.kind` | `kokotable` |
| [열 헤더](#2-헤더) | `defineHeader` | 열의 `header.def`, `KokoProvider headers` | `kokotable/table` |
| [메뉴 항목](#3-메뉴) | 없음. 타입 `ColumnMenuItemDef` · `RowMenuItemDef`에 맞는 객체를 적습니다. | `KokoProvider menus` | `kokotable/table` |
| [셀 표시 규칙](#셀-표시-규칙) | `defineCellRenderer` | `KokoProvider cellRenderers` | `kokotable/table` |
| [집계 함수](#집계-함수) | `defineAggregation` | `KokoProvider aggregations` | `kokotable` |
| [내보내기 형식](#내보내기-형식) | `defineExportFormatter` | `KokoProvider exportFormatters` | `kokotable` |

만든 항목은 모두 `id`로 구별합니다. 기본으로 들어 있는 항목과 `id`가 같으면 새 항목이 대신합니다. 아래 코드 블록은 타입의 요점만 적은 것입니다. 전체 선언은 API 참조에 있습니다.

## 1. 필터 kind

필터 종류(`kind`)는 사용자가 입력한 값으로 행을 고르는 규칙입니다. 아래 예제의 `purchaseDay`는 날짜 하나를 받아, 예정 기간이나 실제 기간에 그 날짜가 들어 있는 주문을 남깁니다.

<!-- example: filters-structured/purchase-schedule -->

<a id="발주일-필터로-주문-찾기"></a>

**해 볼 것**: **처음 조회일**에서 **3월 10일**을 고르세요. 그날이 예정 기간인 A와 실제 기간인 B만 남습니다.

예제의 필터는 다음과 같이 만들었습니다.

```tsx no-check
const purchaseDay = defineFilterKind<"purchaseDay", string, "onDay", Purchase>({
  id: "purchaseDay",
  dataKind: "date",              // 날짜 입력칸을 씁니다
  defaultOperator: "onDay",
  operators: {
    onDay: {
      client: (_cell, day, { row }) => row.plan_from <= day && day <= row.plan_to,   // 줄인 코드입니다
      describe: (day) => `예정 또는 실제 기간에 ${day} 포함`,
    },
  },
});

const columns = defineColumns<Purchase>([
  { type: "date", key: "plan_from", header: "발주일(예정)", filter: { kind: purchaseDay } },
]);
```

<a id="필터-종류-만들기"></a>

### 정의에 적는 항목

| 이름 | 뜻 | 적지 않으면 |
|---|---|---|
| `id` | 필터 종류의 이름 | 필수 |
| `operators` | 연산자 이름과 정의 | 필수 |
| `defaultOperator` | 처음에 쓸 연산자 | 필수 |
| `offered` | 사용자가 고를 수 있는 연산자 | `operators` 전부 |
| `dataKind` | 데이터의 종류. `"text"` · `"number"` · `"date"` · `"boolean"` · `"relation"` | |
| `variant` | 기본 입력칸의 종류 | `dataKind`에 맞는 입력칸. 둘 다 없으면 입력칸이 없습니다. |
| `editor` | 직접 만든 입력칸 | `variant`의 입력칸 |
| `chip` | 적용 조건에 보여 줄 내용 | 연산자의 `describe` |
| `isEmpty` | 입력하지 않은 값인지 판단합니다. 비어 있는 조건은 요청에서 뺍니다. | 공통 규칙 |
| `codec` | [프리셋과 주소](guides/presets-url.md)에 저장할 때 `encode`로 바꾸고 `decode`로 되돌립니다. | 값 그대로 |
| `split` | 조건 하나를 여러 필드의 조건으로 나눠 요청에 담습니다. `{ id, value }` 배열을 돌려줍니다. | 나누지 않음 |

<a id="연산자-정의하기"></a>
<a id="요청-값-변환하기"></a>

### 연산자에 적는 항목

```ts
interface FilterOperatorDef<TValue, TRow = unknown> {
  client(cell: unknown, value: TValue, ctx: { row: TRow; columnId: string; now?: Date }): boolean;
  describe(value: TValue, ctx: FilterDescribeContext): string;
  serialize?(value: TValue): unknown;
  valueless?: boolean;
  wire?: FilterOperator;
}
```

| 이름 | 뜻 |
|---|---|
| `client` | 클라이언트 모드에서 행을 남길지 판단합니다. **서버가 같은 연산자를 처리하는 방식과 결과가 같아야 합니다.** |
| `describe` | 적용한 조건을 사람이 읽는 문장으로 만듭니다. 값이 있을 때만 호출합니다. |
| `serialize` | 요청에 담을 값으로 바꿉니다. |
| `valueless` | ‘비어 있음’처럼 값이 필요 없는 연산자입니다. 입력칸을 그리지 않고 요청에는 `true`를 보냅니다. |
| `wire` | 서버가 쓰는 연산자 이름이 다를 때 적습니다. 요청의 `columnFilterFns`에서만 바뀝니다. |

<a id="열에-연결할-타입-확인하기"></a>
<a id="기본값과-연산자-검사하기"></a>

### 열에 연결하기

기본값이나 연산자를 바꾸지 않는다면 `filter: { kind: purchaseDay }`만 적습니다. 바꾸려면 `kokotable/engine`의 `filterSpec`을 쓰세요. 값과 연산자의 타입을 검사합니다.

```ts
const filter = filterSpec(purchaseDay, {
  defaultValue: "2025-03-10",   // string만 받습니다
  defaultOperator: "onDay",     // "onDay"만 받습니다
});
```

- 값의 타입은 `client`와 `describe`의 인자에서, 연산자 이름은 `operators`의 키에서 정해집니다. 셀의 타입과 달라도 됩니다. 숫자 열의 필터가 범위를 받을 수 있습니다.
- `FilterKindValue<typeof purchaseDay>`와 `FilterKindOperator<typeof purchaseDay>`로 두 타입을 꺼낼 수 있습니다. 둘 다 `kokotable/engine`에 있습니다.

처음 연산자는 다음 순서로 정합니다.

1. 열에 적은 `defaultOperator`
2. 열에 적은 `operators`의 첫 번째
3. 필터 종류의 `defaultOperator`

### 문자열 ID로 등록하기

여러 파일에서 쓰는 필터는 등록해 두고 이름으로 연결할 수 있습니다. 등록에는 `kokotable/engine`의 `filterKinds`를 씁니다. 타입 선언까지 더하면 이름으로 적어도 연산자를 검사합니다.

```ts
import "kokotable"; // 이 줄이 없으면 아래 선언이 원래 모듈을 덮어씁니다
import { filterKinds } from "kokotable/engine";

filterKinds.register(moneyKind);

declare module "kokotable" {
  interface FilterKindRegistry { money: typeof moneyKind }
}
// 이제 filter: { kind: "money", defaultOperator: "gte" }라고 적을 수 있습니다
```

<a id="입력기-선택하기"></a>

### 입력칸만 바꾸기

필터의 규칙은 두고 입력칸이나 조건 표시만 바꾸려면 `KokoProvider`에 `filterKinds={{ money: { editor, chip } }}`를 넘깁니다. 여러 곳에서 입력칸을 정했을 때의 순서는 [필터 입력칸을 고르는 순서](guides/headless.md#필터-입력기-고르기)에 있습니다.

## 2. 헤더

`defineHeader`는 열 헤더 안의 내용과, 그 열에 허용할 동작을 정합니다.

```ts
interface HeaderDef<T> {
  id: string;
  when?: (ctx: HeaderContext<T>) => boolean;
  rules?: Partial<Record<"canSort" | "canPin" | "canHide" | "canGroup" | "canResize" | "canFilter",
    (ctx: HeaderContext<T>) => boolean>>;
  slots?: Partial<HeaderSlots<T>>;
  render?: (ctx: HeaderRenderContext<T>, slots: HeaderSlots<T>) => ReactNode;
}
```

| 이름 | 뜻 |
|---|---|
| `when` | 어느 열에 쓸지 정합니다. 적지 않으면 모든 열에 씁니다. |
| `rules` | 정렬, 고정, 숨기기, 그룹, 너비 조절, 필터를 허용할지 정합니다. |
| `slots` | 헤더의 일부만 바꿉니다. 아래 다섯 부분입니다. |
| `render` | 헤더 안의 내용을 통째로 바꿉니다. 두 번째 인자로 받는 `slots`에 기본 부분이 들어 있습니다. |

| `slots`의 이름 | 부분 |
|---|---|
| `content` | 열 이름 |
| `sortIndicator` | 정렬 표시 |
| `menuTrigger` | 열 메뉴 버튼 |
| `pinIndicator` | 고정 표시 |
| `resizeHandle` | 너비를 조절하는 손잡이 |

<a id="허용할-동작과-표시-구분하기"></a>

- `when`과 `rules`는 `column`, `table`, `sortState`, `labels` 등이 든 `HeaderContext`를 받습니다.
- `slots`와 `render`는 여기에 규칙의 결과(`can`), 기본 내용(`defaultContent`), 메뉴를 여는 함수(`openMenu`)를 더 받습니다.
- 표 전체에서 끈 기능은 `rules`로 다시 켤 수 없습니다. 예를 들어 너비 조절을 끈 표에서는 `canResize`가 `true`를 돌려줘도 켜지지 않습니다. `canGroup`은 묶을 수 있게 한 열을 막을 수만 있습니다.
- 바꿀 수 있는 것은 헤더 셀(`<th>`) 안의 내용입니다. `<th>` 자체를 바꾸려면 `components.HeaderCell`을 쓰세요.

<a id="머리글-id-찾기"></a>

### 쓰는 헤더를 정하는 순서

1. 열에 적은 `header: { label, def }`. `def`에는 헤더 정의나 `id`를 적습니다.
2. `KokoProvider`의 `headers` 중 `when`이 맞는 첫 번째 정의. 안쪽 `KokoProvider`부터 찾습니다.
3. 기본 헤더

기본으로 들어 있는 `id`는 `"default"`와 `"compact"`입니다. `"compact"`에는 메뉴 버튼, 너비 손잡이, 고정 표시가 없습니다.

<a id="3-메뉴컨텍스트-메뉴-레지스트리"></a>

## 3. 메뉴

열 메뉴와 행 메뉴의 항목을 더하고, 빼고, 바꿉니다. 화면 예제는 [메뉴 · 행 작업](guides/menus.md)에 있습니다.

```ts
interface MenuItemDef<Ctx> {
  id: string;
  label: string | ((ctx: Ctx) => string);
  run: (ctx: Ctx) => void;
  icon?: ReactNode | ((ctx: Ctx) => ReactNode);
  when?: (ctx: Ctx) => boolean;       // false면 항목을 보여 주지 않습니다
  disabled?: (ctx: Ctx) => boolean;   // true면 흐리게 보여 주고 누를 수 없습니다
  order?: number;                     // 작을수록 위에 놓입니다
  group?: string;                     // 값이 바뀌는 곳에 구분선을 넣습니다
  divider?: boolean;                  // 이 항목 위에 구분선을 넣습니다
  items?: (ctx: Ctx) => MenuItemDef<Ctx>[];   // 항목 하나를 여러 항목으로 펼칩니다
}

// KokoProvider의 menus={{ column, row }}에 각각 넘깁니다
type MenuPatch<Ctx> = {
  replace?: MenuItemDef<Ctx>[];
  add?: MenuItemDef<Ctx>[];
  remove?: string[];
  order?: string[];
};
```

`replace`, `add`, `remove`, `order` 순서로 적용합니다. 안쪽 `KokoProvider`의 메뉴는 바깥 메뉴를 바탕으로 다시 고칩니다.

<a id="메뉴-순서-정하기"></a>

### 기본 항목과 순서

새 항목을 기본 항목 사이에 넣으려면 두 숫자 사이의 `order`를 적습니다. 예를 들어 `order: 15`는 정렬과 고정 사이에 놓입니다.

| 열 메뉴의 `id` | `order` |
|---|---|
| `sort.asc` · `sort.desc` · `sort.clear` | 10 · 11 · 12 |
| `sort.addAsc` · `sort.addDesc` | 13 · 14 |
| `pin.left` · `pin.right` · `pin.clear` | 20 · 21 · 22 |
| `move.left` · `move.right` | 30 · 31 |
| `hide` | 40 |
| `group.add` · `group.remove` · `aggregate` | 50 · 51 · 55 |
| `filter.open` | 60 |
| `resize.reset` | 70 |
| `copy.header` | 80 |

| 행 메뉴의 `id` | `order` |
|---|---|
| `copy.row` | 10 |
| `expand` · `collapse` | 20 · 21 |
| `expandToDepth` | 30 |

여러 열을 묶은 상위 헤더에서는 위 항목 대신 `columnGroup.hide`, `columnGroup.pinLeft`, `columnGroup.pinRight`, `columnGroup.unpin`과 이동 항목(`move.left`, `move.right`)만 나옵니다. 지금 할 수 없는 기본 항목은 메뉴에서 빠집니다. `resize.reset`만 흐리게 남습니다.

<a id="행과-열-메뉴-구별하기"></a>

### 항목의 함수가 받는 값

| 메뉴 | `ctx`에 든 것 |
|---|---|
| 열 | `column`, `table`, `can`, `sortState`, `isGroup`(상위 헤더인지), `grouping`과 `setGrouping`, `aggregation`과 `setAggregation`, `openFilter`, `copy`, `labels` |
| 행 | `row`, `table`, `group`, `copy`, `labels`. 그룹 줄에서는 `row`가 없고 `group`이 있습니다. |

- `openFilter`는 `KokoProvider`에 `onOpenFilter`를 넘겼을 때만 있습니다.
- 두 메뉴에서 함께 쓰는 함수라면 `ctx.kind`가 `"column"`인지 `"row"`인지로 구별합니다.
- 표 하나의 메뉴만 고치려면 `contentProps`의 `columnMenuItems`와 `rowMenuItems`에 함수를 넘깁니다. 이 함수는 앱의 설정까지 적용된 목록을 `defaultItems`로 받습니다.

<a id="4-셀-렌더러--집계--export-포맷터"></a>
<a id="4-칸-표시-함수집계-함수내보내기-서식-등록하기"></a>

## 4. 셀 표시, 집계, 내보내기 형식

<a id="칸에-표시할-내용-정하기"></a>

### 셀 표시 규칙

```ts
interface CellRendererDef<T> {
  id: ColumnDataType | "link" | "chip" | "placeholder" | (string & {});
  when?: (ctx: CellContext<T>) => boolean;
  render: (ctx: CellContext<T>) => ReactNode;
  order?: number;
}
```

`ctx`에는 `value`, `row`, `columnId`와 함께 열의 `cell`이 만든 결과(`renderedValue`)가 들어 있습니다. 규칙은 다음 순서로 찾습니다.

1. `when`이 맞는 규칙 중 `order`가 가장 작은 것. 같으면 먼저 등록한 것을 씁니다.
2. `when`이 없고 `id`가 열의 데이터 종류와 같은 규칙
3. 둘 다 없으면 `renderedValue`를 그대로 보여 줍니다.

`"placeholder"`, `"chip"`, `"link"`는 빈 값, 배지, 링크를 그리는 정해진 이름입니다. 같은 `id`로 등록하면 그 모양이 바뀝니다. 이때 `when`은 적지 않습니다. 전체 순서는 [셀이 값을 그리는 차례](cell-definition.md#칸이-값을-그리는-차례)에 있습니다.

<a id="집계-후보-고르기"></a>

### 집계 함수

```ts
interface AggregationDef {
  id: string;
  label: string;
  shortLabel: string;
  applies: (dataType?: ColumnDataType) => boolean;
  compute: (values: unknown[], ctx: { totalCount?: number; columnId?: string }) => unknown;
  server?: boolean;
  format?: (value: unknown, locale?: string) => string;
}
```

| 이름 | 뜻 |
|---|---|
| `label` · `shortLabel` | 메뉴에 보일 이름 · 그룹 줄에 보일 짧은 이름 |
| `applies` | 이 함수를 고를 수 있는 열의 종류 |
| `compute` | 브라우저에서 그룹의 값을 계산할 때 호출합니다. 새 `id`로 만든 함수는 [피벗과 합계 줄에 쓸 수 없습니다](guides/aggregation.md#직접-만든-함수로-집계하기--defineaggregation). `sum`처럼 기본 함수와 같은 `id`로 등록하면 피벗도 이 함수로 계산합니다. |
| `server` | 서버도 같은 `id`로 계산할 수 있으면 `true`로 적습니다. 적지 않으면 서버 모드의 집계 메뉴에 나오지 않습니다. |
| `format` | 계산한 값을 화면에 보일 글자로 바꿉니다. |

<a id="내보내기-서식-지정하기"></a>

### 내보내기 형식

```ts
interface ExportFormatterDef {
  id: ColumnDataType | (string & {});
  when?: (column: ExportColumn) => boolean;
  format: (value: unknown, column: ExportColumn) => string;
}
```

`column`에는 `id`, `header`, `dataType`, `meta`, `locale` 등이 들어 있습니다. `when`이 맞는 첫 번째 형식을 쓰고, 없으면 `id`가 열의 데이터 종류와 같은 형식을 씁니다.

`KokoProvider`에 등록한 형식은 `ExportButtons`가 자동으로 씁니다. `toCsv`나 `useTableExport`를 직접 호출할 때는 `formatters` 옵션에 넘기세요.

## 5. Provider

`KokoProvider`가 받는 속성 전체는 [덮어쓰기와 확장](customization.md#provider-로-덮어쓰기)에 있습니다.

<a id="설정을-중첩할-때"></a>
<a id="등록-목록-합치기"></a>

`KokoProvider`를 여러 번 감쌌을 때 합치는 방법입니다.

| 설정 | 합치는 방법 |
|---|---|
| `labels`, `defaults` | 이름마다 합치고, 겹치면 안쪽 값을 씁니다. |
| `menus` | 바깥 메뉴를 안쪽 설정으로 다시 고칩니다. |
| `headers` | 안쪽 정의를 먼저 찾습니다. |
| `cellRenderers`, `aggregations`, `exportFormatters` | 배열과 `Registry` 모두 바깥 목록에 더합니다. ID가 같으면 안쪽 항목을 씁니다. 바깥이나 기본 목록의 항목을 뺄 수는 없습니다. |
| `styles`, `classNames`, `slotProps` | [테마의 합치는 규칙](theming.md#합치는-규칙)을 따릅니다. |

### `Registry` 직접 쓰기

`Registry`는 `id`로 찾는 항목의 목록입니다. 기본 항목을 앱 전체에서 빼려면 앱을 시작할 때 기본 목록에서 지웁니다. `KokoProvider`에 넘긴 목록은 기본 목록에 더해지므로 항목을 빼지 못합니다. 기본 목록 `aggregations`와 `exportFormatters`는 `kokotable/engine`에 있습니다.

```tsx no-check
import { aggregations } from "kokotable/engine";

aggregations.unregister("median");
```

| 함수 | 하는 일 |
|---|---|
| `get(id)` · `has(id)` · `list()` | 항목을 찾습니다. |
| `with({ replace, add, remove, order })` | 원래 목록은 두고 고친 목록을 새로 만듭니다. |
| `register(def)` · `unregister(id)` | 목록 자체를 바꿉니다. 그 목록을 쓰는 모든 표에 영향을 줍니다. |

지금 적용된 목록은 `kokotable/renderers/core`의 `useAggregations()`와 `useExportFormatters()`로 읽습니다. `useGrouping`과 `useTableExport`처럼 `kokotable/engine`의 훅을 직접 쓸 때는 이 목록을 옵션으로 넘기세요. 두 훅은 `KokoProvider`의 설정을 스스로 읽지 않습니다.

<a id="6-타입-검증-packagescorechecks"></a>

kokotable 저장소에 기여한다면 `packages/core/checks/`의 파일로 이 타입들을 확인하고 `npm run typecheck`로 검사하세요.
