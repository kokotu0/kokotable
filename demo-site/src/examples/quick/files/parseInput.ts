import Papa from "papaparse";
import { read, utils, type CellObject } from "@e965/xlsx";
import { unzipSync, zipSync } from "fflate";
import { fitsPreview, infer } from "./parseTypes";
import type { Cell, Sheet } from "./types";

class InputError extends Error {}
function check(valid: unknown, message: string): asserts valid {
  if (!valid) throw new InputError(message);
}

const limit = 3000;
const widthError = "표마다 열은 1~80개까지 지원합니다.";

function cell(v: unknown): Cell {
  if (v == null) return null;
  if (typeof v === "string") {
    check(v.length <= 8192 && !v.includes("\0"), "한 칸에 8,192자까지 입력하고 널 문자를 제거하세요.");
    return v;
  }
  if (typeof v === "boolean") return v;
  check(typeof v === "number", "배열이나 객체가 들어 있는 칸은 읽을 수 없습니다.");
  check(Number.isFinite(v) && (!Number.isInteger(v) || Number.isSafeInteger(v)), "큰 정수는 텍스트로 저장하세요.");
  return v;
}

function table(name: string, headers: string[], values: Cell[][], total: number): Sheet {
  check(total, "제목 외에 데이터 행이 필요합니다.");
  check(headers.length && headers.length <= 80, widthError);
  const labels = headers;
  check(labels.every(h => h.trim() && h.length <= 100 && !/[\x00-\x1f]/.test(h)), "열 이름은 줄바꿈 없이 1~100자로 입력하세요.");
  check(new Set(labels.map(h => h.trim())).size === labels.length, "같은 열 이름이 있습니다. 서로 다른 이름으로 저장하세요.");
  const fields = labels.map((header, i) => infer(header, "f" + i, values.map(row => row[i] ?? null)));
  const rows = values.map(row => Object.fromEntries(fields.map(({ key }, i) => [key, row[i] ?? null])));
  return { id: crypto.randomUUID(), name, fields, rows, total };
}

function json(name: string, text: string) {
  const data: unknown = JSON.parse(text);
  check(Array.isArray(data), "JSON은 객체의 배열이어야 합니다.");
  const keys = new Set<string>();
  for (const row of data) {
    check(row && typeof row === "object" && !Array.isArray(row), "JSON의 각 행은 객체여야 합니다.");
    for (const key of Object.keys(row)) {
      keys.add(key);
      check(keys.size <= 80, widthError);
      cell(row[key]);
    }
  }
  const headers = [...keys];
  return table(name, headers, data.slice(0, limit).map(row =>
    headers.map(key => Object.hasOwn(row, key) ? cell(row[key]) : null)), data.length);
}

function csv(name: string, text: string) {
  const values: Cell[][] = [];
  let headers: string[] | undefined;
  let total = 0;
  Papa.parse<string[]>(text, {
    delimiter: ",",
    skipEmptyLines: true,
    step({ data, errors }) {
      check(!errors.length, "CSV의 따옴표를 확인하세요.");
      if (!headers) {
        check(data.length <= 80, widthError);
        headers = data;
        return;
      }
      check(data.length === headers.length, `${total + 1}번째 데이터 행의 칸 수가 제목과 다릅니다.`);
      if (++total <= limit) values.push(data.map(v => v === "" ? null : cell(v)));
    },
  });
  return table(name, headers ?? [], values, total);
}

function excelCell(c: CellObject): Cell {
  if (c.t === "e" || c.t === "z") return null;
  if (c.t === "d" && c.v instanceof Date) {
    const d = c.v;
    const pad = (v: number) => String(v).padStart(2, "0");
    const day = [d.getUTCFullYear(), pad(d.getUTCMonth() + 1), pad(d.getUTCDate())].join("-");
    if (!d.getUTCHours() && !d.getUTCMinutes() && !d.getUTCSeconds() && !d.getUTCMilliseconds()) return day;
    return day + "T" + [d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()].map(pad).join(":") + "." + String(d.getUTCMilliseconds()).padStart(3, "0");
  }
  if (c.t === "n" && c.w && /^0\d+$/.test(c.w)) return cell(c.w);
  return cell(c.v);
}

function workbook(name: string, data: Uint8Array) {
  if (data[0] === 80 && data[1] === 75) {
    // 압축 파일을 직접 넘기면 시트의 행 제한을 적용하기 전에 전체 압축이 풀린다.
    let budget = 24 * 1024 ** 2;
    let entries = 0;
    const files = unzipSync(data, { filter: entry => {
      budget -= Math.max(entry.originalSize, entry.size);
      check(++entries <= 512 && budget >= 0, "압축 해제 후 24 MiB 이내인 엑셀 파일을 선택하세요.");
      check(!entry.name.split("/").some(part => part === ".." || part in Object.prototype), "잘못된 엑셀 경로입니다.");
      return true;
    } });
    check(files["xl/workbook.xml"], "XLSX 통합 문서를 선택하세요.");
    data = zipSync(files, { level: 0 });
  } else {
    check([208,207,17,224,161,177,26,225].every((byte, i) => byte === data[i]), "XLS 또는 XLSX 통합 문서를 선택하세요.");
  }
  const book = read(data, { type: "array", cellDates: true, cellHTML: false, cellFormula: false, bookVBA: false });
  check(book.SheetNames.length <= 12, "워크시트가 12개를 넘습니다.");
  const result: Sheet[] = [];
  for (const label of book.SheetNames) {
    const sheet = book.Sheets[label];
    if (!sheet?.["!ref"]) continue;
    // 부풀린 범위(!ref)를 순회하지 않고 값이 있는 셀만 모은다.
    const lines = new Map<number, Cell[]>();
    for (const address of Object.keys(sheet)) {
      if (!/^[A-Z]+\d+$/.test(address)) continue;
      const { r, c } = utils.decode_cell(address);
      const value = excelCell(sheet[address]);
      if (value === null || value === "") continue;
      check(c < 80, widthError);
      const line = lines.get(r) ?? [];
      line[c] = value;
      lines.set(r, line);
    }
    if (!lines.size) continue;
    const [head, ...rows] = [...lines.keys()].sort((a, b) => a - b).map(r => lines.get(r)!);
    check(rows.every(row => row.length <= head.length), "제목이 없는 열이 있습니다.");
    result.push(table(name + " / " + label, Array.from(head, x => String(x ?? "")), rows.slice(0, limit), rows.length));
  }
  check(result.length, "데이터가 있는 시트가 없습니다.");
  return result;
}

function decode(bytes: Uint8Array) {
  try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
  catch { return new TextDecoder("euc-kr", { fatal: true }).decode(bytes); }
}

export async function parseBatch(files: File[]): Promise<Sheet[]> {
  const result: Sheet[] = [];
  for (const file of files) {
    try {
      check(file.size, "빈 파일입니다.");
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (/\.json$/i.test(file.name)) result.push(json(file.name, decode(bytes)));
      else if (/\.csv$/i.test(file.name)) result.push(csv(file.name, decode(bytes)));
      else if (/\.xlsx?$/i.test(file.name)) result.push(...workbook(file.name, bytes));
      else throw new InputError("CSV, JSON, XLS, XLSX 파일만 읽습니다.");
      check(result.length <= 12 && result.reduce((n, s) => n + s.rows.length * s.fields.length, 0) <= 300000,
        "한 번에 12개 표, 표본 30만 칸까지 분석할 수 있습니다.");
    } catch (error) {
      throw new Error(file.name + " · " + (error instanceof InputError ? error.message : "파일 형식이나 인코딩을 확인하세요."));
    }
  }
  check(fitsPreview(result), "미리보기의 텍스트가 너무 깁니다. 행이나 열을 줄여 주세요.");
  return result;
}
