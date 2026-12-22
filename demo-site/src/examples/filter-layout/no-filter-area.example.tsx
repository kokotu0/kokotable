import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "필터 영역이 나오지 않을 때",
  try: "‘툴바에 전역 검색’을 끄세요. 검색창이 들어갈 필터 구역이 표 위에 나타납니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "toolbarSearch", label: "툴바에 전역 검색", default: true },
];


// 필터 필드가 하나도 없고 · 식 열이 꺼져 있고 · 전역 검색 칸이 검색 바 자리가 아니면 필터 구역을 그리지 않는다
const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200, filter: false },
  { type: "text", key: "customer.name", header: "고객", filter: false },
  { type: "number", key: "amount", header: "금액", filter: false },
  { type: "date", key: "ordered_at", header: "주문일", filter: false },
]);

export default function Orders({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
  });
  // 툴바에 검색어만 두면 필터 구역과 함께 검색 단추도 사라진다.
  const searchButton = opts.toolbarSearch && opts.searchMode === "button" && <button type="button" onClick={table.apply}>검색</button>;
  return <KokoTable table={table} searchPlacement={opts.toolbarSearch ? "toolbar" : "searchBar"} toolbarRight={searchButton} />;
}
