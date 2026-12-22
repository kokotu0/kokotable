// 원본 씨앗을 건드리지 않도록 새 폴더에만 확장본을 쓴다.
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = process.argv[2];
if (!root) throw Error("피벗 시험용 임시 루트 폴더를 지정하세요.");
const dir = join(root, "tests/conformance");
mkdirSync(dir, { recursive: true });
const seed = join(dir, "seed");
mkdirSync(seed);
cpSync(new URL("./seed/", import.meta.url), seed, { recursive: true });

const file = join(seed, "rows.json");
const data = JSON.parse(readFileSync(file, "utf8"));
const dates = ["2020-12-31T23:59:59", "2021-01-01T00:00:00", "2021-01-04T00:00:00", "2024-02-29T12:34:56"];
let idx = 1001;
for (const width of [10_000, 100_000, 1_000_000, 10_000_000, 100_000_000]) {
  for (const amount of [-1, 0, width, -width, width - 1, 1 - width, width + 1, -width - 1]) {
    data.orders.push({
      ...data.orders[0], idx, order_no: `PIVOT-${idx}`, amount, created_at: dates[(idx - 1001) % dates.length],
    });
    idx++;
  }
}
writeFileSync(file, JSON.stringify(data));
