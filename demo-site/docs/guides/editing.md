# 편집

표 안에서 값을 고치고, 행을 추가하거나 삭제하는 기능입니다. 고칠 열에 `edit`를 적고, 저장하는 함수를 표 옵션 `edit`에 적습니다.

## 어떤 방식을 고를까

| 상황 | 방식 | 표 옵션 |
|---|---|---|
| 목록에서 값 하나만 빠르게 고칩니다. | 셀 편집(기본) | `onCommit` 또는 `onSave` |
| 한 행의 여러 값을 표 안에서 함께 고칩니다. | 행 편집 | `mode: "row"`, `onSave` |
| 고칠 값이 많거나 새 행도 입력합니다. | 편집 창 | `mode: "modal"`, `onSave`, `onCreate` |
| 발주서처럼 처음부터 입력칸이 보여야 합니다. | 셀 편집 | `activate: "always"`, `onCommit` |

어느 방식이든 `onDelete`를 적으면 행 끝에 **삭제** 버튼이 생깁니다. 무엇을 고를지 모르겠다면 셀 편집으로 시작하세요.

<a id="켜기--열의-edit"></a>
<a id="편집할-열-지정하기"></a>

## 셀 편집

`edit: true`를 적은 열만 고칠 수 있습니다. 셀을 두 번 눌러 값을 바꾸면 `onCommit`이 새 값을 받습니다. 저장한 뒤 `table.refetch()`를 호출해야 표에 새 값이 나옵니다.

```tsx
export const columns = defineColumns<Order>([
  { type: "text", key: "order_no", header: "주문번호" },                                  // 고칠 수 없음
  { type: "text", key: "status", header: "상태", options: ["대기", "진행", "완료"], edit: true },
  { type: "number", key: "amount", header: "금액", edit: { inputProps: { min: 0 } } },
]);

const table = useKokoTable({
  getRows: fetchOrders, columns,
  edit: {
    onCommit: async (value, row, columnId) => {
      await saveOrder(row.idx, { [columnId]: value });
      table.refetch();
    },
  },
});
```

<!-- example: editing/cell-kinds -->

**해 볼 것**

1. 상태 셀을 두 번 누르고 다른 상태를 고르세요. 고르는 순간 저장됩니다.
2. **편집 시작**을 **항상 표시**로 바꾸세요. 수량, 주문일, 메모가 처음부터 입력칸으로 보입니다.

<a id="열-종류에-맞는-입력-방식-고르기"></a>
<a id="확정하는-때"></a>

### 열마다 나오는 입력칸

입력칸은 열의 종류에 따라 정해집니다.

| 열 | 입력칸 | 저장하는 때 | 비우면 |
|---|---|---|---|
| 글자 | 글자 입력 | Enter를 누르거나 셀을 벗어날 때 | `""` |
| 숫자 | 숫자 입력 | Enter를 누르거나 셀을 벗어날 때 | `null` |
| 날짜, 일시 | 날짜 입력. 일시면 시각도 입력합니다. | Enter를 누르거나 셀을 벗어날 때 | `null` |
| `options`가 있는 열 | 목록에서 고르기 | 고르는 순간 | — |
| 참거짓 | 스위치. 두 번 누르지 않아도 바로 바뀝니다. | 누르는 순간 | — |

- Escape를 누르면 원래 값으로 돌아갑니다. 값을 바꾸지 않고 셀을 벗어나면 저장하지 않습니다.
- 숫자로 읽을 수 없는 입력(`1-2`)이나 덜 채운 날짜는 저장하지 않고 입력칸을 연 채로 둡니다. 고치거나 Escape를 누르세요. 늘 열려 있는 입력칸(`activate: "always"`)은 벗어나면 마지막에 저장한 값으로 돌아갑니다.
- 날짜는 원래 값과 같은 형식으로 돌려줍니다. 원래 글자였으면 글자, `Date`였으면 `Date`입니다. 날짜만 고치면 시각은 그대로 남고, 시각을 고쳐도 입력칸에 보이지 않는 초는 그대로 남습니다.

열의 `edit`에 객체를 적으면 입력칸을 바꿀 수 있습니다.

| 옵션 | 뜻 |
|---|---|
| `variant` | 고르는 모양. `"dropdown"`(기본), `"chip"`, `"button"` |
| `options` | 고를 수 있는 값. `(row, options) => …` 함수로 적으면 행마다 목록을 줄입니다. 적지 않으면 열의 `options`를 씁니다. |
| `inputProps` | 입력칸에 그대로 넘길 속성. 예: `{ min: 0 }`, `{ maxLength: 20 }` |
| `kind` | 입력칸의 종류를 직접 정합니다. 예: `"text"`, `"number"`, `"select"` |
| `onCommit` | 이 열만의 저장 함수. 있으면 표의 `onCommit` 대신 호출합니다. |

<a id="저장--oncommit-이-promise-일-때"></a>
<a id="칸을-저장하는-동안-보이는-상태"></a>

### 저장하는 동안과 실패했을 때

`onCommit`이 Promise를 돌려주면 끝날 때까지 셀이 흐려집니다. 실패하면 값이 원래대로 돌아가고 셀이 빨갛게 바뀝니다. 마우스를 올리면 오류의 `message`가 나오고, 휴대폰에서는 셀 안에 나옵니다. 그래서 값을 거절할 때도 `throw new Error("수량은 5 이상")`처럼 적으면 됩니다. 끝나기 전에 같은 셀에 이어서 친 글은 그대로 남고, 셀을 벗어날 때 저장됩니다.

<!-- example: editing/pending-commit -->

**해 볼 것**: **최소 수량**을 5로 올리고 수량 셀에 3을 입력하세요. 셀이 잠깐 흐려졌다가 원래 값으로 돌아오고 빨갛게 바뀝니다.

<a id="행-끝-단추--기본-편집-창--추가"></a>

## 행 편집, 편집 창, 추가와 삭제

여러 값을 함께 저장하려면 `mode`를 `"row"`나 `"modal"`로 정하고 `onSave`를 적습니다. 행 끝에 **수정** 버튼이 생깁니다. 행을 두 번 눌러도 편집이 시작됩니다.

```tsx
const table = useKokoTable({
  getRows: fetchProducts, columns,
  edit: {
    mode: "modal",                                   // 표 안에서 고치려면 "row"
    onSave: async (patch, row) => { await api.patch(`/products/${row.idx}`, patch); table.refetch(); },
    onCreate: async (values) => { await api.post("/products", values); table.refetch(); },
    onDelete: async (row) => { await api.delete(`/products/${row.idx}`); table.refetch(); },
  },
});
```

<a id="행-수정하기"></a>

<!-- example: editing/row-actions -->

**해 볼 것**

1. 첫 행의 **수정**을 누르고 가격만 바꿔 **저장**하세요. 표 아래 기록에 바뀐 가격 하나만 나옵니다.
2. **편집 방식**을 **한 행**으로 바꾸고 다시 **수정**을 누르세요. 창 대신 행 안에 입력칸과 **저장**, **취소**가 나옵니다.

<a id="변경한-값-전달하기"></a>
<a id="저장-실패-처리하기"></a>
<a id="새-행-추가하기"></a>
<a id="행-단추-설정하기"></a>

| 함수 | 생기는 버튼 | 받는 값 |
|---|---|---|
| `onSave(patch, row)` | 행 끝의 **수정** | `patch`는 **바뀐 값만** 담은 객체이고 `row`는 고치기 전의 행입니다. 바뀐 값이 없으면 호출하지 않습니다. |
| `onCreate(values)` | 표 위의 **추가** | 빈 편집 창에 입력한 값만 받습니다. |
| `onDelete(row)` | 행 끝의 **삭제** | 확인 창에서 **삭제**를 누른 행입니다. |

- `customer.name`처럼 점으로 이은 열은 `{ customer: { name: "김철수" } }`로 넘어옵니다.
- 저장하는 동안에는 버튼이 잠깁니다. 실패하면 창이나 행을 닫지 않고 오류의 `message`를 보여 줍니다.
- 한 행을 고치는 동안 다른 행의 **수정**과 **삭제**는 잠깁니다. 저장하지 않은 값이 있으면 다른 행을 두 번 눌러도 열리지 않습니다. 고치던 행이 다른 페이지에 있으면 그 페이지로 돌아가 저장하거나 취소하세요.
- `rowActions`가 있으면 **수정**과 **삭제**가 같은 열의 앞쪽에 놓입니다.
- 버튼 없이 두 번 누르기로만 편집하려면 `actions: false`를 적습니다.
- 표를 [다른 사이트에 넣었을 때(`embed`)](presets-url.md#링크-공유와-임베드--노션--슬랙)는 편집할 수 없습니다.

<a id="기본-편집-창-구성하기"></a>

### 편집 창

편집 창에는 `edit`를 적은 열이 표와 같은 순서와 입력칸으로 나옵니다. 숨긴 열도 `edit`가 있으면 나옵니다. 값을 바꾸면 `edit.options` 함수로 목록을 다시 만들고, 목록에서 빠진 값은 지웁니다. 분류를 바꾸면 상품이 비는 식입니다.

창을 직접 만들려면 `renderEditDialog`를 넘깁니다. 첫 번째 값은 TanStack Table의 행이므로 데이터는 `row.original`에서 읽습니다.

```tsx
<KokoTable table={table} contentProps={{
  renderEditDialog: (row, close) => <ProductDialog product={row.original} onClose={close} />,
}} />
```

모든 표의 편집 창이나 삭제 확인 창을 앱의 것으로 바꾸려면 [렌더러의 `parts`](../customization.md#부품-하나-바꾸기)에서 `EditFormDialog`와 `DeleteConfirmDialog`를 바꾸세요. 받는 속성은 [컴포넌트 API](../api-table-components.md)에 있습니다.

`<TableRoot>`로 직접 배치한 화면에서는 **추가** 버튼도 직접 놓습니다. `<AddRowButton table={table.tanstack} onCreate={…} />`를 원하는 자리에 두세요.

### `onSave` 없이 행 편집 쓰기

`onSave`가 없으면 값마다 `onCommit`을 호출합니다.

- **행 편집**: 고친 셀을 벗어날 때마다 저장합니다. Enter를 눌러도 행 편집은 끝나지 않고, Escape로 나옵니다. **취소** 버튼도 필요하면 `actions: true`를 적으세요.
- **편집 창**: **저장**을 누르면 바뀐 값마다 한 번씩 호출합니다.

<a id="표의-edit"></a>
<a id="편집-시작과-권한-설정하기"></a>
<a id="칸과-행-저장-처리하기"></a>
<a id="추가와-삭제-설정하기"></a>

## 표의 `edit` 옵션

| 옵션 | 뜻 | 기본값 |
|---|---|---|
| `mode` | `"cell"`, `"row"`, `"modal"` | `"cell"` |
| `activate` | 셀 편집을 시작하는 동작. `"doubleClick"`, `"singleClick"`, `"always"`. 셀 편집에서만 씁니다. | `"doubleClick"` |
| `enabled(row)` | `false`를 돌려준 행은 고칠 수 없습니다. **삭제**는 막지 않습니다. | 모든 행 |
| `onCommit(value, row, columnId)` | 셀의 값을 저장합니다. | 없음 |
| `onSave(patch, row)` | 행의 바뀐 값을 한 번에 저장합니다. 셀 편집에서 `onCommit`이 없으면 셀을 고칠 때마다 호출합니다. | 없음 |
| `onCreate(values)` · `onDelete(row)` | 행을 추가하거나 삭제합니다. | 없음 |
| `onCancel(row)` · `onEditRow(row)` | `onCancel`은 저장하지 않고 편집을 끝냈을 때, `onEditRow`는 행 편집이나 편집 창을 열 때 호출합니다. [직접 만든 창](#편집-창)은 왜 닫혔는지 알 수 없어 `onCancel`을 호출하지 않습니다. | 없음 |
| `actions` | 행 끝의 버튼을 보여 줄지 | `onSave`, `onCreate`, `onDelete` 중 하나라도 있으면 `true` |
| `rowId` | 편집 중인 행의 ID를 앱이 직접 관리할 때 씁니다. | 표가 관리 |

모든 표의 시작 동작은 `<KokoProvider defaults={{ editActivate: "singleClick" }}>`로 정합니다. 휴대폰에서 자주 고치는 표라면 한 번에 열리는 `"singleClick"`이 편합니다.

<a id="저장-함수-선택하기"></a>

## 저장한 값이 표에 나오려면

표는 저장 함수가 있으면 데이터를 직접 고치지 않습니다. 앱이 새 데이터를 넘겨야 합니다.

| 데이터 모드 | 저장 함수에서 할 일 |
|---|---|
| 서버(`getRows`) | 저장한 뒤 `table.refetch()`를 호출합니다. |
| 클라이언트(`rows`) | 고친 새 배열을 `rows`로 넘깁니다. |

클라이언트 모드에서 `onCommit`과 `onSave`를 모두 적지 않으면 표가 받은 행 객체를 직접 고치고 필터, 정렬, 합계를 다시 계산합니다. 시험 삼아 만들 때 편하지만 앱의 상태는 바뀐 것을 알지 못합니다.

## 서버에 저장하기

위의 저장 함수들은 앱의 서버에 있는 주소를 부릅니다. 준비된 백엔드 네 가지 중 Python에는 그 주소를 만드는 [`Records`](records.md)가 있습니다. 다른 서버라면 같은 역할을 하는 주소를 직접 만드세요.

먼저 요청을 보내고 서버의 오류 문구를 꺼내는 함수를 하나 만듭니다. 던진 문구는 셀이나 편집 창에 그대로 나옵니다.

```ts check
// src/send.ts
export async function send(method: "POST" | "PATCH" | "DELETE", path: string, body?: unknown) {
  const res = await fetch(`/api/orders${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.ok) return;
  const { detail } = await res.json().catch(() => ({ detail: null }));
  throw new Error(typeof detail === "string" ? detail : "저장하지 못했습니다");
}
```

표의 저장 함수에서 이 함수를 부르고, 끝나면 목록을 다시 읽습니다. `fetchOrders`는 [서버에 연결하기](server-quickstart.md#주문-조회-함수-만들기)에서 만든 조회 함수입니다.

```tsx
// 거절되었을 때도 목록을 다시 읽어야 다음 저장에 새 version이 나갑니다
const save = async (...request: Parameters<typeof send>) => {
  try { await send(...request); } finally { table.refetch(); }
};

const table = useKokoTable({
  getRows: fetchOrders, columns,
  edit: {
    mode: "modal",
    onSave: (patch, row) => save("PATCH", `/${row.idx}?version=${row.version}`, patch),   // 바뀐 값만 보냅니다
    onCreate: (values) => save("POST", "", values),
    onDelete: (row) => save("DELETE", `/${row.idx}?version=${row.version}`),
  },
});
```

`version`은 저장할 때마다 서버가 1씩 올리는 번호입니다. 내가 표를 연 뒤 다른 사람이 먼저 고쳤으면 서버가 409와 함께 “다른 사람이 먼저 고쳤습니다. 다시 불러온 뒤 고치세요”를 돌려주고, 그 문구가 편집 창에 나옵니다. 창을 닫고 다시 열면 그 사람이 고친 값에서 이어서 고칠 수 있습니다. **실패했을 때 목록을 다시 읽지 않으면 옛 번호가 계속 나가 몇 번을 저장해도 409입니다.**

행 편집도 같습니다. 고치는 동안 표를 다시 읽어도 치던 값은 남습니다. 그사이 다른 사람이 **내가 고치던 셀**을 바꿨으면 `onSave`는 고치기 시작할 때의 `row`를 받으므로 409가 나고, **취소**했다가 다시 고쳐야 합니다. 다른 셀만 바뀌었으면 새로 읽은 `row`를 받아 그대로 저장됩니다.

- 목록을 주는 서버의 응답 모델과 화면의 행 타입(`Order`)에 `idx`와 `version`이 있어야 합니다. 열로 보여 주지 않아도 됩니다. 목록과 저장을 한 서버에 두는 방법은 [목록과 함께 쓰기](records.md#목록과-함께-쓰기)에 있습니다.
- **`version`은 본문이 아니라 주소에 적습니다.** 예제 서버는 본문에 들어온 `version`을 422로 거절합니다.
- 셀 편집의 `onCommit`에는 `version`을 빼는 편이 낫습니다. 셀 두 개를 이어서 고치면 목록을 다시 읽기 전이라 두 번째 저장이 옛 번호로 나가 409가 납니다. `send("PATCH", `/${row.idx}`, { [columnId]: value })`처럼 그 칸만 보내면 다른 칸을 덮어쓰지 않습니다.
- `customer.name`처럼 연결된 행의 열은 이 주소로 고칠 수 없습니다. 고객 번호처럼 주문에 있는 값을 고치게 하세요.
- 서버의 입력 모델에 적은 칸만 저장됩니다. `edit`를 켠 열은 입력 모델에도 있어야 합니다.

### 품목까지 한 번에 저장하기

주문 하나를 화면 전체에서 고친다면 품목 목록을 함께 보낼 수 있습니다. 서버는 품목을 번호(`idx`)로 찾습니다.

```tsx
await send("PATCH", `/${order.idx}?version=${order.version}`, {
  lines: [
    { idx: 3, qty: 5 },            // 3번 품목의 수량만 고칩니다
    { product: "책상", qty: 1 },    // 번호가 없으면 새 품목입니다
    { idx: 4, deleted: true },     // 4번 품목을 지웁니다
  ],
});
```

보내지 않은 품목은 그대로 남습니다. 목록에 없는 품목을 지우는 저장(`PUT`)과 전체 규칙은 [줄을 저장하는 규칙](records.md#줄을-저장하는-규칙)에 있습니다.

<a id="모아서-한-번에-저장"></a>

## 여러 행을 모아 한 번에 저장하기

고칠 때마다 저장하지 않고 **저장** 버튼 하나로 처리하려면, `onCommit`에서 바뀐 값을 행별로 모아 두었다가 한 번에 보냅니다. 셀 편집과 행 편집(`mode: "row"`) 모두 셀을 하나 고칠 때마다 `onCommit`을 호출하므로 방법은 같습니다. 전체 코드는 아래 예제의 코드 탭에 있습니다.

<!-- example: editing/row-batch -->

**해 볼 것**

1. 행을 두 번 누르고 수량을 바꾼 뒤 Enter와 Escape를 차례로 누르세요. 표 아래에 바뀐 값이 쌓입니다.
2. 다른 행도 고치고 **저장**을 누르세요. 모은 값이 한꺼번에 반영됩니다. **되돌리기**를 누르면 모두 버립니다.

<a id="서버-검증-오류를-칸에-붙이기"></a>

## 서버 검증 오류를 셀에 붙이기

여러 행을 저장했는데 서버가 일부 값을 거절하면 표 옵션 [`cellErrors`](rows.md#칸-오류--cellerrors)로 해당 셀에 표시합니다. 행 ID, 열 ID, 문구 순서로 적습니다.

```tsx
const [cellErrors, setCellErrors] = useState<CellErrors>({});
// lines: 앱의 상태에 있는 행, updateLine: 그 행의 값을 바꾸는 함수, toCellErrors: 서버 응답을 { 행 ID: { 열 ID: 문구 } }로 바꾸는 함수
const table = useKokoTable({ rows: lines, columns, cellErrors, edit: { onCommit: (value, row, columnId) => {
  setCellErrors(({ [String(row.idx)]: _, ...rest }) => rest);   // 고친 행의 오류를 지웁니다
  updateLine(row.idx, columnId, value);
} } });

async function save() {
  const res = await fetch("/api/lines", { method: "PUT", body: JSON.stringify(lines) });
  if (res.status === 422) setCellErrors(toCellErrors(await res.json())); // { "7": { amount: "1 이상" } }
}
```

<a id="오류가-있는-칸-표시하기"></a>
<a id="오류-칸-모양-바꾸기"></a>

- 오류는 행 ID에 붙으므로 정렬하거나 다시 조회해도 남습니다. [행 ID](rows.md#행-id--rowid)가 바뀌지 않는 값이어야 합니다.
- 다른 페이지에 있는 행의 오류는 그 페이지로 가면 보입니다.
- 오류 셀에는 `koko-error` 클래스와 `aria-invalid`가 붙습니다. 모양은 [테마](../theming.md)의 `styles.cell`에서 `error` 상태를 읽어 바꿉니다.

다음: [메뉴 · 행 작업](menus.md)
