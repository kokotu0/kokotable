// ci 가 건너뛴 잡은 아무도 다시 보지 않는다(publish.yml 은 이 ci 만 믿는다) — 고르는 규칙을 여기서 지킨다.
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { JOBS, jobsFor, onlyVersion } from "../../scripts/ci-jobs.mjs";

it("바뀐 파일이 깨뜨릴 수 있는 잡만 고른다", () => {
  expect(jobsFor([])).toEqual([]);
  expect(jobsFor(["CHANGELOG.md"])).toEqual([]);
  expect(jobsFor(["demo-site/docs/guides/mui.md"])).toEqual(["frontend", "server"]);
  expect(jobsFor(["packages/core/src/index.ts"])).toEqual(["frontend", "fresh-app", "contract"]);
  expect(jobsFor(["servers/rust/src/lib.rs"])).toEqual(["server-rust"]);
  expect(jobsFor(["servers/java/examples/http/Http.java", "CHANGELOG.md"])).toEqual(["frontend", "server-java"]);
});

it.each(["contract/table-request.schema.json", "tests/conformance/cases/text.json", "package.json", "package-lock.json", "vitest.config.ts",
  ".github/workflows/ci.yml", "scripts/demo_db.py", "demo-site/public/real-data/a/b.csv", "servers/go/main.go", "처음-보는-파일"])("%s 는 전부 돌린다", (file) => {
  expect(jobsFor([file])).toEqual(JOBS);
});

it("우리 번호만 오른 파일을 알아보고, 남의 패키지가 함께 바뀐 lock 은 바뀐 것으로 본다", () => {
  const lock = (own: string, other: string) => `{\n  "name": "kokotable",\n  "version": "${own}",\n  "node_modules/@floating-ui/dom": {\n    "version": "${other}",\n`;
  expect(onlyVersion("package-lock.json", lock("1.8.0", "1.8.0"), lock("1.8.1", "1.8.0"), "1.8.0", "1.8.1")).toBe(true);
  expect(onlyVersion("package-lock.json", lock("1.8.0", "1.8.0"), lock("1.8.1", "1.8.1"), "1.8.0", "1.8.1")).toBe(false);
  expect(onlyVersion("README.md", "npm i kokotable@1.8.0", "npm i kokotable@1.8.1", "1.8.0", "1.8.1")).toBe(true);
  expect(onlyVersion("README.md", "npm i kokotable@1.8.0", "npm i kokotable@1.8.1 more", "1.8.0", "1.8.1")).toBe(false);
  expect(onlyVersion("a.md", "a", "a", "1.8.0", "1.8.0")).toBe(false);
});

it("ci.yml 의 잡과 여기의 목록이 같다", () => {
  const workflow = readFileSync(".github/workflows/ci.yml", "utf8").split("\njobs:\n")[1];
  const jobs = [...workflow.matchAll(/^  ([\w-]+):\n([^]*?)(?=^  [\w-]+:\n|$(?![^]))/gm)].map(([, name, body]) => ({ name, body }));
  expect(jobs.map((job) => job.name).sort()).toEqual(["changes", ...JOBS].sort());
  for (const { name, body } of jobs) if (name !== "changes") expect(body).toContain(`if: contains(fromJSON(needs.changes.outputs.jobs), '${name}')`);
});
