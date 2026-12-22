import { defineColumns } from "kokotable";
import { RendererProvider } from "kokotable/renderers/core";
import { CardContent, KokoTable, useIsNarrow, useKokoTable, type KokoRegionProps } from "kokotable/table";
import { OrderBadge } from "../_shared/orderStatus";
import type { ExampleControl, ExampleMeta, ExampleProps, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "넓으면 표, 좁으면 카드",
  try: "브라우저 창을 640px보다 좁히면 표가 카드로 바뀝니다. 창을 줄이기 어려우면 '늘'을 고르세요.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "cardsWhen", label: "카드로 그릴 때", default: "narrow",
    choices: [{ value: "narrow", label: "좁은 화면에서만" }, { value: "always", label: "늘" }],
  },
];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200, filter: false },
  { type: "text", key: "status", header: "상태", options: ["대기", "진행", "완료", "취소"], cell: ({ value }) => <OrderBadge value={value as OrderRow["status"]} /> },
  { type: "text", key: "customer.name", header: "고객" },
  { type: "date", key: "ordered_at", header: "주문일" },
  { type: "number", key: "amount", header: "금액" },
]);

/** 좁으면 카드, 넓으면 원래 표(Default) */
function NarrowCards({ Default, ...props }: KokoRegionProps<"TableContent", OrderRow>) {
  return useIsNarrow() ? <CardContent source={props.table!} emptyMessage={props.emptyMessage} /> : <Default {...props} />;
}
function AlwaysCards({ table, emptyMessage }: KokoRegionProps<"TableContent", OrderRow>) {
  return <CardContent source={table!} emptyMessage={emptyMessage} />;
}

const BODY: Record<string, typeof NarrowCards> = { narrow: NarrowCards, always: AlwaysCards };

export default function Example({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    initial: { pageSize: 10 },
  });
  return (
    <RendererProvider components={{ TableContent: BODY[opts.cardsWhen] }}>
      <KokoTable table={table} />
    </RendererProvider>
  );
}
