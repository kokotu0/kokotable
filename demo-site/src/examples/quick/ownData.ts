import type { DemoSettings } from "../../siteMode";

type Field = { key: string; header: string; type: "text" | "number" };
type Row = Record<string, string | number>;
export interface InputData { fields: Field[]; rows: Row[] }

export const sample: InputData = {
  fields: [
    { key: "order_no", header: "주문번호", type: "text" },
    { key: "amount", header: "금액", type: "number" },
  ],
  rows: [{ order_no: "ORD-0001", amount: 1500 }, { order_no: "ORD-0002", amount: 3200 }],
};

export const lines = (items: unknown[]) => items.length
  ? "[\n  " + items.map((item) => JSON.stringify(item)).join(",\n  ") + "\n]"
  : "[]";

type Problem = { field: "열" | "행"; message: string };

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

export function readInput(columns: string, data: string): InputData | Problem {
  const fields: Field[] = [];
  const keys = new Set<string>();
  let parsed: unknown;
  try {
    parsed = JSON.parse(columns);
  } catch {
    return { field: "열", message: "열 JSON의 따옴표, 쉼표와 괄호를 확인하세요." };
  }
  if (!Array.isArray(parsed) || !parsed.length) return { field: "열", message: "열을 한 개 이상 배열로 입력하세요." };
  for (const [index, field] of parsed.entries()) {
    const error = (reason: string): Problem => ({ field: "열", message: `${index + 1}번째 열의 ${reason}` });
    if (!isObject(field)) return error("key, header, type을 한 객체에 넣으세요.");
    const { key, header, type } = field;
    if (typeof key !== "string" || !/^[\p{L}_][\p{L}\p{N}_]*$/u.test(key) || key in Object.prototype || key === "prototype") {
      return error("키가 올바르지 않습니다. 글자나 밑줄로 시작하고 글자, 숫자, 밑줄만 쓰세요. 객체의 예약 이름은 쓸 수 없습니다.");
    }
    if (keys.has(key)) return error(`키 ‘${key}’가 앞 열과 중복됩니다.`);
    if (typeof header !== "string" || !header.trim()) return error("제목(header)을 문자열로 입력하세요.");
    if (type !== "text" && type !== "number") return error("자료형(type)에 text 또는 number를 넣으세요.");
    if (Object.keys(field).length !== 3) return error("설정에는 key, header, type만 넣으세요.");
    fields.push({ key, header, type });
    keys.add(key);
  }
  try {
    parsed = JSON.parse(data);
  } catch {
    return { field: "행", message: "행 JSON의 따옴표, 쉼표와 괄호를 확인하세요." };
  }
  if (!Array.isArray(parsed)) return { field: "행", message: "행을 배열로 입력하세요. 빈 표는 []로 만듭니다." };
  for (const [index, row] of parsed.entries()) {
    const error = (reason: string): Problem => ({ field: "행", message: `${index + 1}행${reason}` });
    if (!isObject(row)) return error("을 객체로 입력하세요.");
    for (const { key, type } of fields) {
      if (!Object.hasOwn(row, key)) return error(`에 ‘${key}’ 값이 없습니다.`);
      if (type === "text" ? typeof row[key] !== "string" : !Number.isFinite(row[key])) {
        return error(`의 ‘${key}’에는 ${type === "text" ? "따옴표로 감싼 문자열을" : "따옴표 없는 숫자를"} 넣으세요.`);
      }
    }
    const extra = Object.keys(row).find((key) => !keys.has(key));
    if (extra !== undefined) return error(`의 ‘${extra}’에 해당하는 열이 없습니다.`);
  }
  return { fields, rows: parsed };
}

export function ownCode(
  { fields, rows }: InputData, renderer: DemoSettings["renderer"], mode: "auto" | "button",
  display?: Pick<DemoSettings, "density" | "spacing" | "striped" | "lines"> & { appearance: string },
) {
  // 앱 기본값(밀도)은 Provider 한 곳에 — 표마다 적지 않는다
  const defaults = display?.density ? ` defaults={{ density: "${display.density}" }}` : "";
  const table = `<KokoProvider renderer={${renderer}Renderer}${defaults}><KokoTable table={table} /></KokoProvider>`;
  const render = display && (display.spacing !== undefined || display.striped !== undefined || display.lines !== undefined)
    ? `(
    <div className="koko-demo" data-spacing="${display.spacing ?? ""}" data-striped={${display.striped}}${display.lines ? ` data-lines="${display.lines}"` : ""}>
      <style>{${JSON.stringify(display.appearance.trim())}}</style>
      ${table}
    </div>
  )` : table;
  // 필터 적용 기본은 '검색' 단추 — 입력 즉시 걸 때만 적는다
  const apply = mode === "auto" ? `\n    apply: "instant",` : "";
  return `import { defineColumns } from "kokotable";
import { KokoProvider, KokoTable, useKokoTable } from "kokotable/table";
import { ${renderer}Renderer } from "kokotable/renderers/${renderer}";

type Row = Record<string, string | number>;

const columns = defineColumns<Row>([
${fields.map(({ key, header, type }) => `  { type: "${type}", key: ${JSON.stringify(key)}, header: ${JSON.stringify(header)} },`).join("\n")}
]);

const rows: Row[] = ${lines(rows)};

export default function MyTable() {
  const table = useKokoTable({
    rows,
    columns,${apply}
  });
  return ${render};
}`;
}
