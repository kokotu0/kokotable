// Python 서버와 데모 DB가 없는 복사본에서 Node 의존성과 Rust demo_shop을 빌드한 뒤 실행한다.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, lstatSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { createInterface } from "node:readline";
import { DatabaseSync } from "node:sqlite";

assert(!existsSync("servers/python"), "Python 서버가 없는 복사본에서 실행하세요");
assert(!existsSync(".demo-data") && !process.env.DEMO_DATA_DIR, "기존 DB가 없는 환경이 필요합니다");
const prepare = () => execFileSync(process.execPath, ["scripts/demo-db.mjs"], { encoding: "utf8" }).trim();
const file = prepare();
assert.equal(dirname(file), resolve(".demo-data"));
const before = lstatSync(file);
assert(before.isFile());
assert.equal(prepare(), file);
assert.equal(lstatSync(file).ino, before.ino);
assert.equal(lstatSync(file).mtimeMs, before.mtimeMs);

const db = new DatabaseSync(file, { readOnly: true });
const top = db.prepare("SELECT idx, amount FROM orders WHERE status = '완료' ORDER BY amount DESC, idx DESC LIMIT 2").all();
db.close();
const version = JSON.parse(readFileSync("package.json", "utf8")).koko.contractVersion;

async function check(command, args) {
  const child = spawn(command, [...args, "--db", file, "--port", "0"], { stdio: ["ignore", "pipe", "inherit"] });
  const closed = once(child, "close");
  const lines = createInterface({ input: child.stdout });
  try {
    const [line] = await Promise.race([
      once(lines, "line", { signal: AbortSignal.timeout(30000) }),
      closed.then(([code]) => { throw Error(`${command} 시작 실패 (${code})`); }),
    ]);
    const url = line.match(/http:\/\/127\.0\.0\.1:[1-9]\d*/)?.[0];
    assert(url, line);
    async function request(path, body, status = 200) {
      const response = await fetch(url + path, {
        signal: AbortSignal.timeout(15000),
        ...(body && { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
      });
      const payload = await response.json();
      assert.equal(response.status, status, JSON.stringify(payload));
      return payload;
    }
    assert.deepEqual(await request("/health"), { ok: true, contractVersion: version });
    const { counts } = await request("/schema");
    assert.equal(counts.orders, 30000);
    const invalid = await request("/orders/query", { sorting: [{ id: "unknown_column", desc: false }] }, 400);
    assert(invalid.detail);
    const { meta, data } = await request("/orders/query", {
      columnFilters: [{ id: "status", value: "완료" }],
      columnFilterFns: { status: "equals" },
      sorting: [{ id: "amount", desc: true }, { id: "idx", desc: true }],
      pagination: { pageIndex: 0, pageSize: 2 },
    });
    assert.equal(meta.total_count, 27202);
    assert.deepEqual(data.map(({ idx, amount }) => [idx, amount]), top.map(({ idx, amount }) => [idx, amount]));
    return { counts, data };
  } finally {
    lines.close();
    child.kill();
    await closed;
  }
}

const [node, rust] = await Promise.all([
  check(process.execPath, ["--import", "./servers/node/node_modules/tsx/dist/loader.mjs", "servers/node/examples/demo-shop.ts"]),
  check(resolve(process.env.CARGO_TARGET_DIR || "servers/rust/target", "debug/examples/demo_shop"), []),
]);
assert.deepEqual(node, rust);
console.log("Node·Rust 공용 DB 일치", node.counts, "완료 27,202건 중 상위 2건", top);
