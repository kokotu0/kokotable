import { expect, it } from "vitest";
import { staleFileFences } from "../../scripts/doc-headings.mjs";

const files: Record<string, string> = { "examples/app.py": '"""설명"""\n\nx = 1\n\ny = 2\n' };
const page = (fence: string) => `# 글\n\n${fence}\n`;
const stale = (fence: string) => staleFileFences(page(fence), (file: string) => files[file]);

it("file= 을 단 코드 블록은 그 파일의 글자와 같아야 한다", () => {
  expect(stale("```python file=examples/app.py\nx = 1\n\ny = 2\n```")).toEqual([]);
  expect(stale("```python file=examples/app.py\ny = 2\n```")).toEqual([]);
  expect(stale("```python\nz = 3\n```")).toEqual([]);

  const off = [{ file: "examples/app.py", line: 3 }];
  expect(stale("```python file=examples/app.py\nx = 1\ny = 2\n```")).toEqual(off);
  expect(stale("```python file=examples/app.py\nx = 10\n```")).toEqual(off);
  expect(stale("```python file=examples/app.py\n```")).toEqual(off);
  expect(stale("```python file=examples/gone.py\nx = 1\n```")).toEqual([{ file: "examples/gone.py", line: 3 }]);
});
