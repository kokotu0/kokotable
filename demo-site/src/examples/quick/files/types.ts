export type Kind = "text" | "number" | "date" | "boolean";
export type Cell = string | number | boolean | null;
export type Row = Record<string, Cell>;
export type Field = {
  key: string;
  header: string;
  label?: string;
  type: Kind;
  format?: "badge" | "currency";
};
export type Sheet = { id: string; name: string; fields: Field[]; rows: Row[]; total: number };
export type Link = { child: string; foreign: string; parent: string; primary: string; one: boolean };
