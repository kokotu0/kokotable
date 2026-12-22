# 모양 바꾸기 — 사실 다 표입니다

같은 데이터를 표 대신 카드나 그림으로 보여 주는 방법입니다. 휴대폰처럼 좁은 화면에서 주문을 한 장씩 보여 줄 때 씁니다. 본문만 바뀌므로 필터, 정렬, 페이지 이동은 그대로 쓸 수 있습니다.

```tsx no-check
import { CardContent, KokoTable } from "kokotable/table";

const OrderCards = ({ table }) => <CardContent source={table} />;

<KokoTable table={table} components={{ TableContent: OrderCards }} />
```

색이나 간격만 바꾸려면 [테마](../theming.md)를 보세요. 다른 방법은 [어디까지 바꿀지 고르기](../customization.md#어디까지-바꿀지-고르기)에 있습니다.

<!-- example: shapes/one-table -->

**해 볼 것**

1. **모양**에서 **표**와 **카드**를 번갈아 고르세요. 본문만 바뀌고 주문은 그대로입니다.
2. **그림 타일**을 고르세요. 주문마다 수량을 고리 그림으로 보여 줍니다.

<a id="표카드그림-타일-비교하기"></a>
<a id="카드-제목과-내용-정하기"></a>

## 카드 그리기 — `CardContent`

`CardContent`는 열 정의를 보고 카드를 자동으로 만듭니다. 화면에 보이는 첫 열이 카드의 제목이 되고, 나머지 열은 이름과 값으로 나열됩니다. 셀을 직접 그리도록 정한 열은 카드에서도 그 모양으로 나옵니다.

- 고객이나 상품 이름처럼 알아보기 쉬운 열을 맨 앞에 두세요.
- 카드가 길면 덜 중요한 열을 숨기세요. 숨긴 열은 카드에도 나오지 않습니다.

| 속성 | 뜻 | 기본값 |
|---|---|---|
| `source` | 표 객체. `KokoTable`이나 `TableRoot` 안에서는 적지 않아도 됩니다. | |
| `renderCard` | 카드 안의 내용을 직접 그리는 함수. 원본 행과 순번을 받습니다. | 자동 카드 |
| `columns` | 화면 너비마다 카드 하나의 폭. 한 줄 전체가 12이므로 `6`이면 두 장이 놓입니다. | `{ xs: 12, sm: 6, md: 4, lg: 3 }` |
| `emptyMessage` | 결과가 없을 때의 문구 | 표의 기본 문구 |

`columns`의 기본값은 휴대폰에서 한 장, 넓은 화면에서 네 장입니다. 적지 않은 너비는 한 단계 좁은 너비의 값을 이어받습니다. 예를 들어 `{ xs: 12, md: 6 }`이면 `sm`에서도 한 장입니다.

카드 안을 직접 그리려면 `renderCard`를 씁니다.

```tsx no-check
<CardContent source={table} columns={{ xs: 12, md: 6 }}
  renderCard={(order) => <OrderSlip order={order} />} />
```

<a id="화면-너비-확인하기"></a>

## 넓으면 표, 좁으면 카드

`useIsNarrow()`는 화면 너비가 640px보다 좁으면 `true`를 돌려줍니다. 좁을 때만 카드를 그리고, 넓을 때는 원래 본문인 `Default`를 그립니다. 표 객체 하나를 함께 쓰므로 화면을 돌려도 필터와 선택한 행이 유지됩니다.

<!-- example: shapes/narrow -->

**해 볼 것**: 브라우저 창을 좁히세요. 표가 카드로 바뀝니다. 창을 줄이기 어려우면 **카드로 그릴 때**에서 **늘**을 고르세요.

<a id="본문-부품-교체하기"></a>

### 앱의 모든 표에 적용하기

렌더러의 본문을 바꾸면 모든 표가 좁은 화면에서 카드로 바뀝니다. 아래 코드의 `htmlRenderer` 대신 앱이 쓰는 렌더러(`muiRenderer` 등)를 넣으세요.

```tsx check
import { defineColumns } from "kokotable";
import { defineRenderer, htmlRenderer } from "kokotable/renderers/core";
import { CardContent, KokoProvider, KokoTable, useIsNarrow, useKokoTable, type KokoRegionProps } from "kokotable/table";

type Order = { order_no: string; customer: string; amount: number };
const columns = defineColumns<Order>([
  { type: "text", key: "customer", header: "고객" },
  { type: "text", key: "order_no", header: "주문번호" },
  { type: "number", key: "amount", header: "금액" },
]);

// 좁으면 카드, 넓으면 원래 본문
function NarrowCards({ Default, ...props }: KokoRegionProps<"TableContent", Order>) {
  return useIsNarrow() ? <CardContent source={props.table!} emptyMessage={props.emptyMessage} /> : <Default {...props} />;
}

const renderer = defineRenderer(htmlRenderer, { parts: { TableContent: NarrowCards } });

function Orders({ rows }: { rows: Order[] }) {
  const table = useKokoTable({ rows, columns });
  return <KokoTable table={table} />;
}

export function App({ rows }: { rows: Order[] }) {
  return <KokoProvider renderer={renderer}><Orders rows={rows} /></KokoProvider>;
}
```

- 표 하나에만 적용하려면 `<KokoTable table={table} components={{ TableContent: NarrowCards }} />`로 넘기세요.
- 화면 일부에만 적용하려면 그 부분을 `kokotable/renderers/core`의 `<RendererProvider components={{ TableContent: NarrowCards }}>`로 감싸세요.
- 서버에서 먼저 그리는 앱에서는 첫 화면이 항상 표로 나오고, 브라우저가 너비를 확인한 뒤 카드로 바뀝니다.

## 직접 그린 모양에서 지켜 둘 것

- 카드 안의 버튼에는 ‘수정’, ‘삭제’처럼 글자를 적으세요. 아이콘만 있으면 처음 쓰는 사람이 뜻을 알기 어렵습니다.
- 그림 옆에는 숫자도 함께 적으세요.
- 그림에는 `role="img"`와 `aria-label`로 뜻을 적으세요. 화면을 읽어 주는 프로그램이 이 글자를 읽습니다.
