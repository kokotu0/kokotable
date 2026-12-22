import { project } from "./lookup";
import source from "./lookup.ts?raw";
import { convert } from "./parse";
import type { Field, Link, Sheet } from "./types";

export function prepare(sheets: Sheet[], baseId: string, links: Link[], hidden: string[]) {
  const data = sheets.map(convert);
  const base = data.find(s => s.id === baseId)!;
  const tables = Object.fromEntries(data.map(s => [s.name, s.rows.map(row =>
    Object.fromEntries(s.fields.map(f => [f.header, row[f.key]])))]));
  const fields: Field[] = [];
  function select(s: Sheet): [string,string][] {
    return s.fields.filter(f => !hidden.includes(s.id + ":" + f.key)).map(f => {
      const key = "c" + fields.length;
      fields.push({ ...f, key, label: f.header, header: s === base ? f.header : s.name + " · " + f.header });
      return [f.header, key];
    });
  }
  const columns = select(base);
  const related = new Set([base.id]);
  const notes: string[] = [];
  const lookups = links.flatMap(link => {
    const child = data.find(s => s.id === link.child)!;
    const parent = data.find(s => s.id === link.parent)!;
    const primary = parent.fields.find(f => f.key === link.primary)!;
    const foreign = child.fields.find(f => f.key === link.foreign)!;
    const label = `${child.name} · ${foreign.header} → ${parent.name} · ${primary.header} (${link.one ? "1:1" : "N:1"})`;
    if (primary.type !== foreign.type) throw new Error(label + " 두 열의 자료형을 맞춰 주세요.");
    const reverse = parent === base && link.one;
    const other = reverse ? child : parent;
    const lookup = { table: other.name, foreign: foreign.header, primary: primary.header, reverse, one: link.one };
    if (child !== base && !reverse) {
      project(tables, child.name, [], [{ ...lookup, columns: [] }]);
      notes.push(label + " · " + (parent === base ? "행이 늘어나므로 기준 표를 " + child.name + "(으)로 바꾸세요." : "기준 표와 직접 연결되지 않았습니다."));
      return [];
    }
    if (related.has(other.id)) throw new Error("같은 표에는 한 번만 연결하세요.");
    related.add(other.id);
    return [{ ...lookup, columns: select(other), label }];
  });
  if (!fields.length || fields.length > 80) throw new Error("표에 표시할 열을 1~80개 선택하세요.");
  const { rows, stats } = project(tables, base.name, columns, lookups);
  stats.forEach(({ matched, blanks, missing }, i) => notes.push(
    `${lookups[i].label} · 연결 ${matched}건 · 빈 키 ${blanks}건 · 미연결 ${missing}건`));
  const args = [base.name, columns, lookups.map(({ label, ...lookup }) => lookup)]
    .map(item => JSON.stringify(item).replaceAll("<", "\\u003c")).join(",\n    ");
  const helper = `\n\n${source}\n// 원본 열 이름으로 구성한 자료형 변환 후의 행을 넣으세요.\nexport function joinFiles(tables: Record<string, Row[]>): Row[] {\n  return project(tables, ${args}).rows;\n}\n`;
  return { fields, rows, notes, helper, related };
}
