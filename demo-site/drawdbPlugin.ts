import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import type { Plugin } from "vite";

// 빌드 표시 파일(.koko-build)은 내보내지 않는다.
const published = (dir: string) => readdirSync(dir).filter(name => !name.startsWith("."));

// AGPL 편집기는 별도 Vite 프로세스와 진입점에서만 빌드한다.
export function drawdbPlugin(root: string): Plugin {
  const dir = path.join(root, "drawdb", "dist");
  const contentTypes: Record<string, string> = {
    ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript",
    ".png": "image/png", ".gz": "application/gzip", ".txt": "text/plain; charset=utf-8",
  };
  return {
    name: "standalone-drawdb",
    config(_, env) {
      if (!env.isPreview) execFileSync(process.execPath, ["drawdb/build.mjs"], { cwd: root, stdio: "inherit" });
    },
    configureServer(server) {
      const prefix = server.config.base + "drawdb/";
      server.middlewares.use((req, res, next) => {
        const url = req.url?.split("?")[0] ?? "";
        const name = url.slice(prefix.length);
        // 실행 중 다시 빌드되면 파일명에 붙는 해시도 바뀐다.
        if (!url.startsWith(prefix) || !published(dir).includes(name)) return next();
        res.setHeader("Content-Type", contentTypes[path.extname(name)] ?? "application/octet-stream");
        res.end(readFileSync(path.join(dir, name)));
      });
    },
    generateBundle() {
      for (const name of published(dir)) {
        this.emitFile({ type: "asset", fileName: "drawdb/" + name, source: readFileSync(path.join(dir, name)) });
      }
    },
  };
}
