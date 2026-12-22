import { KokoProvider, type KokoProviderProps } from "#kit";
import type { UseEditInputOptions, UseFilterInputReturn } from "kokotable/renderers/core";

type Order = { product: string; status: string };

const options: KokoProviderProps<Order> = {
  menus: {
    row: { add: [{ id: "open", label: "열기", run({ row }) {
      row?.original.product.toUpperCase();
      // @ts-expect-error 이 표에는 price 열이 없다.
      row?.original.price;
    } }] },
    column: { add: [{ id: "show", label: "보기", run({ table }) {
      table.options.data[0]?.status.toUpperCase();
      // @ts-expect-error 열 메뉴에서도 행 타입이 유지된다.
      table.options.data[0]?.price;
    } }] },
  },
  headers: [{ id: "custom", when({ table }) {
    // @ts-expect-error 머리글의 표도 같은 행 타입이다.
    table.options.data[0]?.price;
    return table.options.data[0]?.status === "대기";
  } }],
  cellRenderers: [{ id: "product", render({ row }) {
    // @ts-expect-error 셀 렌더러가 받는 원본 행에 price가 없다.
    row.price;
    return row.product;
  } }],
  onOpenFilter(_column, table) {
    table.options.data[0]?.product.toUpperCase();
    // @ts-expect-error 필터 열기 콜백도 같은 행 타입이다.
    table.options.data[0]?.price;
  },
};

const editor: UseEditInputOptions<Order>["spec"] = {
  enabled: true, kind: "select",
  options(row) {
    // @ts-expect-error 행별 선택지 함수에도 행 타입을 전달한다.
    row.price;
    return [{ value: row.status, label: row.status }];
  },
};
const kindEditor: UseFilterInputReturn<string>["kindEditor"] = field => {
  // @ts-expect-error 문자열 필터에 숫자를 쓸 수 없다.
  field.onChange(5);
  return field.value?.toUpperCase();
};

const inferred = <KokoProvider {...options} slotProps={{ row: ({ row }) => ({ title: row.original.product }) }} />;
void inferred; void editor; void kindEditor;
