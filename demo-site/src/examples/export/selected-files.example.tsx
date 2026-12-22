import { Button } from "../_shared/inputs";
import { defineColumns, extractTableData, toCsv } from "kokotable";
import { type ExtractedTableData } from "kokotable/engine";
import { KokoTable, useKokoTable, extractRowValues } from "kokotable/table";
import type { ExampleProps, ExampleControl, ExampleMeta, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "고른 행을 CSV와 XLSX로 — 다른 페이지에서 고른 행까지",
  try: "1페이지와 2페이지에서 한 행씩 고르고 'CSV'를 누르세요. 파일에 두 주문이 들어 있습니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "headers", label: "열 이름 포함", default: true },
];

const STATUS = ["대기", "진행", "완료", "취소"];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200 },
  { type: "text", key: "status", header: "상태", options: STATUS, filter: "multiSelect" },
  { type: "text", key: "customer.name", header: "고객" },
  { type: "number", key: "amount", header: "금액" },
  { type: "date", key: "ordered_at", header: "주문일", withTime: true, size: 170 },
]);

// 저장은 앱의 몫 — koko 는 행 · 열을 뽑아 줄 뿐이다
function save(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

const saveCsv = (data: ExtractedTableData<OrderRow>, showColumnHeaders: boolean) =>
  save("orders.csv", new Blob([toCsv(data, { showColumnHeaders })], { type: "text/csv;charset=utf-8" }));

// XLSX 는 앱이 고른 라이브러리로(여기서는 write-excel-file) — 누를 때만 불러온다
async function saveXlsx(data: ExtractedTableData<OrderRow>, showColumnHeaders: boolean) {
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  // 숫자는 숫자 칸으로 — 원래 값을 읽는다
  const body = data.rows.map((row) =>
    extractRowValues(row, data.columnKeys, data.readValue).map((v) => (typeof v === "number" || typeof v === "string" ? v : v == null ? null : String(v))));
  await writeXlsxFile(showColumnHeaders ? [data.headers, ...body] : body).toFile("orders.xlsx");
}

export default function Orders({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    select: {
      multi: true,
      // rows 는 모든 쪽에서 고른 행 자료, table 은 이 표 객체
      actions: (rows, table) => (
        <>
          <Button size="small" onClick={() => saveCsv(extractTableData(table, { rows }), opts.headers)}>CSV</Button>
          <Button size="small" onClick={() => void saveXlsx(extractTableData(table, { rows }), opts.headers)}>XLSX</Button>
        </>
      ),
    },
    initial: { pageSize: 10 },
  });
  const saveAll = () =>
    table.fetchAll()   // 지금 조건의 전체 행(쪽 무시) — 서버 모드는 요청을 한 번 더 보낸다
      .then((rows) => saveCsv(extractTableData(table, { rows }), opts.headers))
      .catch((error: Error) => window.alert(`전체 행을 받지 못했습니다: ${error.message}`));
  return <KokoTable table={table} toolbarRight={<Button size="small" onClick={saveAll}>조건 전체 CSV</Button>} />;
}
