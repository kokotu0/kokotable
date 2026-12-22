import { describe, expect, it } from "vitest";
import * as headless from "kokotable/renderers/core";

// 폭 조절의 넘김 · 안전 끊기 · 안내선은 MUI 밖의 화면 키트(shadcn 레지스트리)도 같은 것을 써야 한다 — 진입점에 있어야 한다
describe("kokotable/renderers/core 폭 조절 훅", () => {
  it("useColumnResizeSpill · useColumnResizeSafety · useColumnResizeGuide 를 낸다", () => {
    expect(typeof headless.useColumnResizeSpill).toBe("function");
    expect(typeof headless.useColumnResizeSafety).toBe("function");
    expect(typeof headless.useColumnResizeGuide).toBe("function");
  });
});
