import assert from "node:assert/strict";
import ts from "typescript";

export function surface(program, path) {
  const checker = program.getTypeChecker();
  const file = program.getSourceFile(path);
  assert(file, path);
  const symbols = checker.getExportsOfModule(checker.getSymbolAtLocation(file));
  const api = new Map();
  for (let symbol of symbols) {
    const name = symbol.name;
    if (symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
    if (symbol.flags & ts.SymbolFlags.Value) api.set(name, checker.getTypeOfSymbolAtLocation(symbol, file));
    if (symbol.flags & ts.SymbolFlags.Type) {
      const generic = symbol.declarations?.some(d => d.typeParameters?.length);
      api.set((generic ? "generic " : "type ") + name, checker.getDeclaredTypeOfSymbol(symbol));
    }
  }
  return api;
}

export function compare(expected, actual, checker, entry, pair) {
  assert.deepEqual([...actual.keys()].sort(), [...expected.keys()].sort());
  for (const [name, a] of expected) {
    const b = actual.get(name);
    assert(!((a.flags | b.flags) & ts.TypeFlags.Any) &&
      (name.startsWith("generic ") || (checker.isTypeAssignableTo(a, b) && checker.isTypeAssignableTo(b, a))),
      `${entry} ${name} 타입이 다릅니다 (${pair})`);
  }
}
