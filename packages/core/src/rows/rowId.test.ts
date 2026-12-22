import { describe, expect, it } from "vitest";
import { idFieldOrIndex, rowIdField } from "./rowId";

describe("기본 행 ID", () => {
  it("id 를 먼저, 없으면 idx, 둘 다 없으면 순번", () => {
    expect(rowIdField({ id: "a", idx: 3 })).toBe("a");
    expect(rowIdField({ idx: 3 })).toBe("3");
    expect(rowIdField({ idx: "" })).toBeUndefined();
    expect(idFieldOrIndex({ name: "x" }, 4)).toBe("4");
  });
});
