type DataRow = Record<string, string | number | boolean | null>;
type Projection = [string, string][];
type Lookup = {
  table: string;
  foreign: string;
  primary: string;
  one: boolean;
  reverse: boolean;
  columns: Projection;
};

export function project(tables: Record<string, DataRow[]>, base: string, columns: Projection, links: Lookup[]) {
  function read(table: string) {
    if (!Object.hasOwn(tables, table)) throw new Error(`${table} 표가 필요합니다.`);
    return tables[table];
  }
  const input = read(base);
  const copy = (out: DataRow, row: DataRow | undefined, fields: Projection) => {
    for (const [name, key] of fields) out[key] = row && Object.hasOwn(row, name) ? row[name] ?? null : null;
  };
  const rows = input.map(row => {
    const out = {};
    copy(out, row, columns);
    return out;
  });
  const empty = (key: DataRow[string]) => key == null || key === "";
  function index(table: string, column: string, nullable: boolean) {
    const byKey = new Map<DataRow[string], DataRow>();
    let duplicates = 0, blanks = 0;
    for (const row of read(table)) {
      const key = row[column];
      if (empty(key)) blanks++;
      else if (byKey.has(key)) duplicates++;
      else byKey.set(key, row);
    }
    if (duplicates || (!nullable && blanks))
      throw new Error(`${table} · ${column} 중복 ${duplicates}건, 빈 키 ${blanks}건입니다. ${nullable ? "반복되는 값은 N:1으로 연결하세요." : "빈 값과 중복이 없는 기본 키를 선택하세요."}`);
    return byKey;
  }
  const stats = links.map(link => {
    const { table, primary, foreign, one, reverse } = link;
    const parents = index(reverse ? base : table, primary, false);
    const children = one ? index(reverse ? table : base, foreign, true) : undefined;
    const lookup = reverse ? children! : parents;
    let blanks = 0, matched = 0;
    input.forEach((row, i) => {
      const key = row[reverse ? primary : foreign];
      if (empty(key)) blanks++;
      const other = lookup.get(key);
      if (other) matched++;
      copy(rows[i], other, link.columns);
    });
    return { matched, blanks, missing: input.length - matched - blanks };
  });
  return { rows, stats };
}
