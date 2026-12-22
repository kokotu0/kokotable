import { defineColumns } from "kokotable";
import { runClientPivot } from "kokotable/engine";

export type Row = Record<string, string | number | boolean | null>;
type Column = {
  key: string;
  header: string;
  type: "number" | "date" | "boolean" | "text";
  format?: "badge" | "currency";
};

const colors = ["#ddf4ea", "#e4eaff", "#fff0cf", "#f1e2ff", "#ffdee2"];

function column({ key, header, type, format }: Column, rows: Row[]) {
  if (type === "number") {
    return { type, key, header, agg: "sum" as const, cell: format === "currency" ? { format: { currency: "KRW" } } : undefined };
  }
  if (type !== "text" || format !== "badge") return { type, key, header, group: true };

  const values = [...new Set(rows.map(row => row[key]).filter(value => value != null).map(String))];
  return {
    type, key, header, group: true,
    options: values.length <= 100 ? values : undefined,
    cell: { render: ({ row }: { row: Row }) => {
      if (row[key] == null) return "—";
      const label = String(row[key]);
      const background = colors[values.indexOf(label) % colors.length];
      return <span style={{ padding: "2px 9px", borderRadius: 16, background, color: "#193560" }}>{label}</span>;
    } },
  };
}

/** 파일에서 읽은 열 설명 → 표 열. 배지 열은 들어 있는 값으로 선택지를 만든다 */
export function fileColumns(fields: Column[], rows: Row[]) {
  return defineColumns<Row>(fields.map(field => column(field, rows)));
}

export function filePivot(rows: Row[], vertical: string, horizontal: string, measure: string) {
  // 축 값이 객체 속성 이름이나 빈 값과 겹쳐도 서로 다른 묶음으로 남겨 둔다.
  const axis = (value: Row[string]) => value == null ? "empty" : "v" + String(value);
  const input = rows.map(row => ({
    vertical: axis(row[vertical]), horizontal: axis(row[horizontal]), amount: measure ? row[measure] : 1,
  }));
  const height = new Set(input.map(row => row.vertical)).size;
  const width = new Set(input.map(row => row.horizontal)).size;
  if (height > 200 || width > 40) return undefined;
  return runClientPivot(input, {
    axes: [[{ source: "vertical" }], [{ source: "horizontal" }]],
    values: [{ source: "amount", agg: "sum" }],
  }, { labelOf: (_, value) => value === "empty" ? "(빈 값)" : String(value).slice(1) });
}
