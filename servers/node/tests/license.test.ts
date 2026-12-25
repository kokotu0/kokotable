import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

const text = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");

it("패키지에 저장소와 같은 LICENSE 가 실린다", () => {
  // npm 은 패키지 폴더의 LICENSE 를 `files` 에 적지 않아도 싣는다
  expect(text("../LICENSE")).toBe(text("../../../LICENSE"));
});
