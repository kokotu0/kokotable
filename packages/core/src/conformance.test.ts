/**
 * 공통 시험 묶음(tests/conformance/) — 클라이언트 모드 엔진 실행기. modes 에 "client" 가 든 케이스를 `runClientQuery` 와 같은
 * 파이프라인(필터 → 전역 검색 → 단계별 필터 → 정렬 → 쪽 · 묶기 · 피벗)으로 풀어 서버와 같은 기대값에 견준다.
 * 같은 케이스를 Python 서버는 servers/python/tests/test_conformance.py, 다른 백엔드는 tests/conformance/conformance.mjs(HTTP)로 돈다.
 */
import Ajv2020 from "ajv/dist/2020";
import { describe, expect, it } from "vitest";
import { compareCase, loadCaseFiles, loadCases, readRepoJson } from "../../../tests/conformance/compare.mjs";
import { runClientCase, runClientCaseOnEmpty } from "./__tests__/conformanceClient";

const CASES = loadCases();

describe("공통 시험 묶음 — 케이스 파일 모양", () => {
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  const validateFile = ajv.compile(readRepoJson("tests/conformance/schema/case.schema.json") as object);
  const validateRequest = ajv.compile(readRepoJson("contract/table-request.schema.json") as object);

  for (const { file, doc } of loadCaseFiles()) {
    it(`${file} 가 case.schema.json 을 따른다`, () => {
      const ok = validateFile(doc);
      expect(validateFile.errors ?? [], file).toEqual([]);
      expect(ok).toBe(true);
    });
  }

  it("케이스 이름은 영역 안에서 겹치지 않는다", () => {
    const keys = CASES.map((c) => `${c.area} / ${c.case}`);
    expect(keys.filter((key, i) => keys.indexOf(key) !== i)).toEqual([]);
  });

  it("폐지된 묶음과 모르는 칸은 스키마에서도 거절하고 나머지는 계약을 따른다", () => {
    for (const c of CASES) {
      const units = c.request.groupingTransforms ?? {};
      const obsolete = Object.values(units).some(unit => String(unit).startsWith("quantile:"));
      if (obsolete) expect(c.expect.error?.status).toBe(400);
      const unknownKey = c.expect.error?.detail?.includes("must NOT have additional properties") ?? false;
      const valid = validateRequest(c.request);
      expect(valid, c.area + " / " + c.case + " " + ajv.errorsText(validateRequest.errors)).toBe(!obsolete && !unknownKey);
      if (obsolete) {
        expect(validateRequest.errors?.some(error => error.instancePath.startsWith("/groupingTransforms/"))).toBe(true);
        expect(validateRequest({ ...c.request, groupingTransforms: {} })).toBe(true);
      }
    }
  });
});

describe("공통 시험 묶음 — 클라이언트 모드 엔진", () => {
  for (const c of CASES.filter((item) => item.modes.includes("client"))) {
    if (c.knownClientGap) {
      // 문서에 적힌 차이 — 여전히 다른지만 본다. 같아지면 표시를 걷어 낼 때다
      it(`[${c.area}] ${c.case} (알려진 차이)`, () => {
        expect(compareCase(c, runClientCase(c)), c.knownClientGap).not.toEqual([]);
      });
      continue;
    }
    it(`[${c.area}] ${c.case}`, () => {
      expect(compareCase(c, runClientCase(c))).toEqual([]);
      // 오류는 행과 상관없이 같은 오류다 — 서버는 행을 보기 전에 400
      if (c.expect.error) expect(compareCase(c, runClientCaseOnEmpty(c))).toEqual([]);
    });
  }
});
