import type { Cell, Field, Kind, Sheet } from "./types";

function cast(value: Cell, type: Kind): Cell | undefined {
  if (value === null) return null;
  const text = String(value);
  switch (type) {
    case "text": return text;
    case "boolean": return /^(true|false)$/i.test(text) ? text.toLowerCase() === "true" : undefined;
    case "date": {
      if (!/^\d{4}-\d\d-\d\d$/.test(text)) return;
      const date = new Date(text);
      return Number.isFinite(+date) && date.toISOString().startsWith(text) ? text : undefined;
    }
    case "number": {
      if (!/^[+-]?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(text)) return;
      const n = Number(text);
      return Number.isFinite(n) && (!Number.isInteger(n) || Number.isSafeInteger(n)) ? n : undefined;
    }
  }
}

export function infer(header: string, key: string, values: Cell[]): Field {
  const data = values.filter(v => v !== null && v !== "");
  const identifier = /(?:^|[^a-z])(?:idx?|code)$/i.test(header) || /(?:Idx?|IDX?|Code|번호|코드|전화|우편|식별자)$/.test(header);
  let type: Kind = "text";
  if (data.length && !identifier && !data.some(v => /^[+-]?0\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(String(v)))) {
    type = (["number", "date", "boolean"] as const).find(t => data.every(v => cast(v, t) !== undefined)) ?? "text";
  }
  const format = type === "number" && /금액|가격|단가|매출|비용|합계|amount|price|cost|total|revenue/i.test(header)
    ? "currency" : type === "text" && /상태|등급|status|state|grade/i.test(header) ? "badge" : undefined;
  return { key, header, type, format };
}

export function convert(sheet: Sheet): Sheet {
  const rows = sheet.rows.map((row, index) => {
    const out: Record<string, Cell> = {};
    for (const { key, header, type } of sheet.fields) {
      const raw = row[key];
      const value = cast(raw === "" && type !== "text" ? null : raw, type);
      if (value === undefined) throw new Error(`${sheet.name} · ${header}의 ${index + 1}번째 값을 변환할 수 없습니다. 자료형을 확인하세요.`);
      out[key] = value;
    }
    return out;
  });
  return { ...sheet, rows };
}

// 엑셀의 공유 문자열은 전송할 때 셀마다 복제될 수 있다.
export function fitsPreview(sheets: Sheet[]) {
  let chars = 0;
  for (const sheet of sheets) {
    for (const row of sheet.rows) {
      for (const value of Object.values(row)) {
        if (typeof value === "string") chars += value.length;
        if (chars > 8 * 1024 ** 2) return false;
      }
    }
  }
  return true;
}
