#!/usr/bin/env node
/**
 * registry-smoke.sh 가 띄우는 작은 서버 — 127.0.0.1 에만 묶는다.
 *
 *   node scripts/registry-smoke-server.mjs <port> <레지스트리 dir> <kokotable 이 깔린 앱 dir>
 *
 * - GET  /r/<항목>.json  — `npm run registry:build -- --base http://127.0.0.1:<port>/r --out <dir>` 의 산출
 * - POST /api/table      — 서버 모드 표의 가짜 백엔드. 요청 해석은 kokotable 클라이언트 엔진(`runClientQuery`)이 한다:
 *                          두 모드가 같은 뜻이어야 하므로 서버만 따로 해석하지 않는다.
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const [portArg, registryDir, appDir] = process.argv.slice(2);
if (!portArg || !registryDir || !appDir) {
  console.error("쓰는 법: registry-smoke-server.mjs <port> <registry dir> <app dir>");
  process.exit(2);
}
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const rows = JSON.parse(fs.readFileSync(path.join(ROOT, "packages/registry/shadcn/smoke/smoke-rows.json"), "utf8"));

// 앱에 깔린 kokotable(npm pack 묶음)을 그대로 쓴다 — 저장소 소스가 아니라 내보낼 묶음을 시험한다
const appRequire = createRequire(path.join(path.resolve(appDir), "package.json"));
let enginePromise;
function engine() {
  enginePromise ??= (async () => {
    const core = await import(pathToFileURL(appRequire.resolve("kokotable")).href);
    const eng = await import(pathToFileURL(appRequire.resolve("kokotable/engine")).href);
    // packages/registry/shadcn/smoke/smoke-data.ts 의 열과 같은 뜻
    const columns = core.defineColumns([
      { type: "number", key: "idx", header: "번호" },
      { type: "text", key: "name", header: "이름" },
      { type: "text", key: "region", header: "지역", options: ["서울", "부산", "대구", "광주"] },
      { type: "number", key: "amount", header: "금액" },
    ]);
    return { runClientQuery: eng.runClientQuery, columns };
  })();
  return enginePromise;
}

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

function send(res, status, body, type = "application/json; charset=utf-8") {
  res.writeHead(status, { "Content-Type": type, ...CORS });
  res.end(typeof body === "string" ? body : JSON.stringify(body));
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    if (req.method === "OPTIONS") return send(res, 204, "");
    if (req.method === "GET" && url.pathname.startsWith("/r/")) {
      const name = path.basename(url.pathname);
      const file = path.join(registryDir, name);
      if (!name.endsWith(".json") || !fs.existsSync(file)) return send(res, 404, { error: "not found" });
      return send(res, 200, fs.readFileSync(file, "utf8"));
    }
    if (req.method === "POST" && url.pathname === "/api/table") {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const request = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
      const { runClientQuery, columns } = await engine();
      const result = runClientQuery(rows, columns, request);
      return send(res, 200, { data: result.rows, meta: { total_count: result.total } });
    }
    if (req.method === "GET" && url.pathname === "/health") return send(res, 200, { ok: true });
    return send(res, 404, { error: "not found" });
  } catch (error) {
    console.error(error);
    return send(res, 500, { error: String(error) });
  }
});

server.listen(Number(portArg), "127.0.0.1", () => {
  console.log(`registry-smoke-server http://127.0.0.1:${portArg}`);
});
