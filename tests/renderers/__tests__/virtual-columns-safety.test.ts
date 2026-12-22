import { describe, expect, it } from "vitest";
import {
  applyVirtualColumns, describeExpression, evaluateExpression, evaluateTemplate, validateExpression,
} from "kokotable/renderers/core";

/**
 * 가상 열 평가기(스토리의 가짜 서버·테스트용)는 행에서 **자기 속성만**, 안전한 경로만 읽는다.
 * 수식이 URL·프리셋에서 올 수 있으므로 `{constructor.constructor}` 같은 참조가 프로토타입 체인에 닿으면 안 된다.
 */
describe("가상 열 평가 — 프로토타입 체인 차단", () => {
  const row = { amount: 1000, nested: { name: "도담" } };

  it("템플릿은 자기 속성만 읽고, 안전하지 않은 경로는 빈 문자열", () => {
    expect(evaluateTemplate(row, "{amount}/{nested.name}")).toBe("1000/도담");
    expect(evaluateTemplate(row, "{constructor}|{constructor.name}|{__proto__}|{toString}|{nested.constructor.name}"))
      .toBe("||||");
    expect(evaluateTemplate(row, "{nested.__proto__}|{amount.constructor}")).toBe("|");
  });

  it("산술 식별자도 자기 속성만 — 상속된 값은 NULL(0) 로 본다", () => {
    expect(evaluateExpression(row, "{amount} + 1")).toBe(1001);
    expect(evaluateExpression(row, "constructor + 1")).toBe(1);
    expect(evaluateExpression(row, "valueOf * 2")).toBe(0);
  });

  it("슬롯 이름이 식별자 모양이 아니거나 __proto__·constructor·prototype 이면 얹지 않는다", () => {
    const spec = JSON.parse(`{
      "__proto__": { "expr": "{amount}" },
      "constructor": { "expr": "{amount}" },
      "prototype": { "expr": "{amount}" },
      "vc-1": { "expr": "{amount}" },
      "vc_1": { "expr": "{amount} * 2" }
    }`);
    const [out] = applyVirtualColumns([row], spec);
    expect(Object.getPrototypeOf(out)).toBe(Object.prototype);
    expect(Object.keys(out!).sort()).toEqual(["amount", "nested", "vc_1"]);
    expect((out as Record<string, unknown>).vc_1).toBe(2000);
    expect(({} as Record<string, unknown>).amount).toBeUndefined();
  });

  it("검증은 내부 경로(_ 로 시작하는 세그먼트)를 거부한다 — core 와 같은 문법", () => {
    expect(validateExpression("{__proto__}", { type: "string" })).toMatchObject({ ok: false });
    expect(validateExpression("a._b + 1")).toMatchObject({ ok: false });
    expect(validateExpression("{amount} * 2", { fields: new Set(["amount"]) })).toEqual({ ok: true });
  });

  it("describeExpression — 헤더의 $& 는 치환 패턴이 아니라 글자다", () => {
    expect(describeExpression("{amount} * 2", [{ key: "amount", header: "$&금액$'" }])).toBe("$&금액$' * 2");
    expect(describeExpression("amount * 2", [{ key: "amount", header: "$&" }])).toBe("$& * 2");
  });
});
