import { Button } from "../_shared/inputs";
import { defineColumns, extractTableData, toCsv, type KokoTableInstance } from "kokotable";
import { KokoTable, useKokoTable, extractRowValues } from "kokotable/table";
import type { ExampleProps, ExampleMeta, ExampleControl, Grade, OrderRow } from "../_shared/contract";

export const meta: ExampleMeta = {
  title: "내보내기 — 지금 조건 전체 또는 고른 행을 파일로",
  try: "상태에서 '완료'를 고르고 '조건 전체 CSV'를 누르면 완료된 주문 전체가 파일로 저장됩니다. '선택 행만'을 켜면 고른 행만 저장합니다.",
  modes: ["server", "client"],
  resource: "orders",
};

export const controls: ExampleControl[] = [
  {
    kind: "radio",
    key: "format",
    label: "포맷",
    default: "csv",
    choices: [
      { value: "csv", label: "CSV" },
      { value: "tsv", label: "TSV" },
      { value: "xlsx", label: "XLSX" },
    ],
  },
  { kind: "switch", key: "selectedOnly", label: "선택 행만", default: false },
];

const STATUS = ["대기", "진행", "완료", "취소"];
const GRADE: Array<{ value: Grade; label: string }> = [
  { value: "VIP", label: "최우수" },
  { value: "GOLD", label: "우수" },
  { value: "NORMAL", label: "일반" },
];

const columns = defineColumns<OrderRow>([
  { type: "text", key: "order_no", header: "주문번호", size: 200 },
  { type: "text", key: "status", header: "상태", options: STATUS, filter: "multiSelect" },
  { type: "text", key: "customer.name", header: "고객" },
  // 파일에도 칸과 같은 라벨(최우수)이 나간다
  { type: "text", key: "customer.grade", header: "등급", options: GRADE },
  { type: "number", key: "amount", header: "금액" },
  { type: "date", key: "ordered_at", header: "주문일" },
]);

type Format = "csv" | "tsv" | "xlsx";
const LABEL: Record<string, string> = { csv: "CSV", tsv: "TSV", xlsx: "XLSX" };

// 저장은 앱의 몫 — koko 는 행 · 열을 뽑고 CSV 글자를 만들 뿐이다
function save(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

async function download(table: KokoTableInstance<OrderRow>, rows: OrderRow[], format: Format) {
  // 지금 보이는 열 · 순서로 뽑는다
  const data = extractTableData(table, { rows });
  if (format === "xlsx") {
    // XLSX 는 앱이 고른 라이브러리로 — 누를 때만 불러온다. 숫자는 숫자 칸으로 원래 값을 쓴다
    const { default: writeXlsxFile } = await import("write-excel-file/browser");
    const body = data.rows.map((row) =>
      extractRowValues(row, data.columnKeys, data.readValue).map((v) => (typeof v === "number" || typeof v === "string" ? v : v == null ? null : String(v))));
    await writeXlsxFile([data.headers, ...body]).toFile("orders.xlsx");
    return;
  }
  const text = toCsv(data, { fieldSeparator: format === "tsv" ? "\t" : "," });
  save(`orders.${format}`, new Blob([text], { type: format === "tsv" ? "text/tab-separated-values;charset=utf-8" : "text/csv;charset=utf-8" }));
}

function fail(error: Error) {
  window.alert(`내보내지 못했습니다: ${error.message}`);
}

export default function Orders({ source, opts }: ExampleProps<OrderRow>) {
  const table = useKokoTable({
    ...source,
    columns,
    select: opts.selectedOnly ? {
      multi: true,
      // rows 는 모든 쪽에서 고른 행(다시 조회하지 않는다), table 은 이 표 객체
      actions: (rows, table) => (
        <Button size="small" onClick={() => download(table, rows, opts.format).catch(fail)}>
          고른 행 {LABEL[opts.format]}
        </Button>
      ),
    } : undefined,
    initial: { pageSize: 10 },
  });
  // 지금 조건의 전체 행(쪽 무시) — 서버 모드는 요청을 한 번 더 보낸다
  const exportAll = opts.selectedOnly ? undefined : (
    <Button size="small" onClick={() => table.fetchAll().then((rows) => download(table, rows, opts.format)).catch(fail)}>
      조건 전체 {LABEL[opts.format]}
    </Button>
  );
  return <KokoTable table={table} toolbarRight={exportAll} />;
}
