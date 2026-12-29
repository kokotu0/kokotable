import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import type { PublicDocs } from "@hq/library-docs/checks";
import { createServer, type Plugin } from "vite";
import { exampleCodes } from "./llmsExamples";
import { guidePages } from "./llmsGuides";

const marker = /<!-- example: ([\w-]+\/[\w.-]+) -->/g;
async function documents(root: string, mode = "production") {
  // 사이트와 같은 별칭·glob·?raw 변환이 필요하다. HTTP 포트는 열지 않는다.
  const vite = await createServer({
    root,
    configFile: path.join(root, "vite.config.ts"),
    cacheDir: path.resolve(root, "../node_modules/.vite-llms"),
    base: "/",
    mode,
    appType: "custom",
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  try {
    const site = await vite.ssrLoadModule("/src/siteMode.ts") as typeof import("./src/siteMode");
    const docs = await vite.ssrLoadModule("/src/availableDocs.ts") as typeof import("./src/availableDocs");
    const { cssSetup, installCommand } = await vite.ssrLoadModule("/src/gettingStarted.ts") as typeof import("./src/gettingStarted");
    const { defaultRenderer, defaultBackend, DEMO_API, installed, RENDERER_LABEL, BACKEND_LABEL } = site;
    const renderer = RENDERER_LABEL[defaultRenderer];
    const pages = guidePages(root, docs);
    // 설치본과 웹에서 같은 사용 지침을 읽는다. 웹에서는 함께 배포한 버전의 안내서로 연결한다.
    pages.set("usage", readFileSync(path.resolve(root, "../llms.txt"), "utf8")
      .replaceAll("](https://kokotu0.github.io/kokotable/llms/", "]("));
    const start = readFileSync(path.join(root, "llmsStart.md"), "utf8")
      .replace("MUI·shadcn/ui·Tailwind CSS·Mantine", installed.map(key => RENDERER_LABEL[key]).join("·"))
      .replace(/^npm i @mui\/material@7 .*$/m, installCommand(defaultRenderer))
      .replace(/^앱 시작 파일\(`src\/main\.tsx`\)에서 .*$/m, cssSetup(defaultRenderer))
      .replaceAll("MUI", renderer)
      .replaceAll(/kokotable\/(?:renderers\/)?mui\b/g, "kokotable/renderers/" + defaultRenderer)
      .replace("{mui,shadcn,tailwind,mantine}", installed.length === 1 ? defaultRenderer : "{" + installed.join(",") + "}")
      .replace(/^- .*?\]\(llms\/(guides\/[\w-]+)\.md\).*\n/gm, (line, slug) => pages.has(slug) ? line : "");
    const names = [...pages.values()].flatMap(text => Array.from(text.matchAll(marker), match => match[1]!));
    const examples = await exampleCodes(vite, names, defaultRenderer, DEMO_API);
    const demo = `각 예제는 별도 TSX 파일입니다. 사이트 컨트롤의 기본값을 적용했습니다. 클라이언트 예제의 rows에는 앱의 행 배열을 넘기세요. ${BACKEND_LABEL[defaultBackend]} 데모의 주문 배열은 \`GET ${DEMO_API}/orders/all\`로 받습니다.`;
    return collectDocuments(start, pages, examples, demo);
  } finally {
    await vite.close();
  }
}

function collectDocuments(start: string, pages: Map<string, string>, examples: Map<string, string>, demo: string) {
  const assets = new Map<string, string>();
  assets.set("llms.txt", start);
  for (const [name, code] of examples) {
    assets.set(`llms/code/${name}.md`, `# ${name}\n\n> [설치](../../../llms.txt)\n\n${demo}\n\n${code}\n`);
  }

  // 전체판에서는 같은 예제의 코드를 처음 한 번만 싣고 원문 링크는 파일 위치에 맞춘다.
  const full = [start.split("\n## 사용법")[0]!.trimEnd(), "## 예제를 실행하는 법", demo,
    "긴 문서는 필요한 제목이나 파일명(예: guides/pivot.md)으로 찾아 읽으세요. 각 장의 Markdown 링크에서 같은 내용을 따로 받을 수 있습니다."];
  const seen = new Set<string>();
  for (const [slug, page] of pages) {
    const dir = path.posix.dirname(`llms/${slug}.md`);
    const relative = (file: string) => path.posix.relative(dir, file);
    const header = `> [설치와 첫 표](${relative("llms.txt")})`;
    const linked = page.replace(marker, (_, name) => `[실행 코드 · ${name}](${relative(`llms/code/${name}.md`)})`);
    assets.set(`llms/${slug}.md`, `${header}\n\n${linked.trim()}\n`);

    // 기계 생성된 이름 사전은 개별 파일로 찾아본다.
    if (/^api(-|$)/.test(slug)) continue;
    const content = page.replace(/\]\(([^():#\s]+\.md)\)/g, (_, href) => `](${path.posix.join(dir, href)})`)
      .replace(marker, (_, name) => {
        if (seen.has(name)) return `[앞에 실은 예제 · ${name}](llms/code/${name}.md)`;
        seen.add(name);
        return `**실행 코드 · ${name}**\n\n${examples.get(name)!}`;
      });
    full.push(`---\n\n[동일 주제의 Markdown · ${slug}.md](llms/${slug}.md)\n\n${content.trim()}`);
  }
  full.push("## API 찾아보기", "[진입점별 공개 API 목록](llms/api.md)");
  assets.set("llms-full.txt", full.join("\n\n") + "\n");
  return assets;
}

export function firstTable(index: string) {
  const example = /^### 첫 표\n[^#]*?^```tsx\n([\s\S]*?)^```$/m.exec(index)?.[1];
  if (!example) throw new Error("첫 표의 App.tsx를 찾지 못했습니다.");
  return example;
}

// 비교 기준은 미리보기 서버나 site-dist를 읽지 않고 공개할 원문에서 다시 만든다.
export async function publicDocs(root: string): Promise<PublicDocs> {
  const assets = await documents(root);
  const index = assets.get("llms.txt")!;
  const full = assets.get("llms-full.txt")!;
  const raw = Object.fromEntries([...assets].filter(([file]) => file.startsWith("llms/"))
    .map(([file, text]) => [`/${file}`, text]));
  return { version: "1.11.1", example: firstTable(index), index, full, raw };
}

function contentType(file: string) {
  return file.endsWith(".md") ? "text/markdown; charset=utf-8" : "text/plain; charset=utf-8";
}

export function llmsPlugin(root: string): Plugin {
  let mode: string;
  return {
    name: "koko-llms",
    // 덱도 사이트 플러그인을 가져가지만 문서는 사이트에서만 낸다.
    apply: config => config.root === root,
    configResolved(config) { mode = config.mode; },
    async generateBundle() {
      for (const [fileName, source] of await documents(root, mode)) {
        this.emitFile({ type: "asset", fileName, source });
      }
    },
    configurePreviewServer(server) {
      // Vite의 정적 미리보기는 기본적으로 HTML에만 문자셋을 붙인다.
      const base = server.config.base;
      const dist = path.resolve(root, server.config.build.outDir);
      server.middlewares.use((req, res, next) => {
        const url = req.url?.split("?")[0];
        if (url?.startsWith(base)) {
          const file = url.slice(base.length);
          if (/^llms(?:-full)?\.txt$|^llms\/(?:[\w-]+\/)*[\w.-]+\.md$/.test(file)) {
            if (!statSync(path.join(dist, file), { throwIfNoEntry: false })?.isFile()) {
              res.writeHead(404).end();
              return;
            }
            res.setHeader("Content-Type", contentType(file));
          }
        }
        next();
      });
    },
    configureServer(server) {
      if (server.config.server.middlewareMode) return;
      const base = server.config.base;
      let cache: ReturnType<typeof documents> | undefined;
      const usage = path.resolve(root, "../llms.txt");
      server.watcher.add([path.resolve(root, "docs"), usage]);
      server.watcher.on("all", (_, file) => {
        if (file === usage || file.endsWith(".md") || file.startsWith(path.join(root, "src/examples"))) cache = undefined;
      });
      server.middlewares.use(async (req, res, next) => {
        const url = req.url?.split("?")[0];
        if (!url?.startsWith(base)) return next();
        const key = url.slice(base.length);
        if (key !== "llms.txt" && key !== "llms-full.txt" && !key.startsWith("llms/")) return next();
        try {
          const content = (await (cache ??= documents(root, mode))).get(key);
          if (content === undefined) {
            res.writeHead(404).end();
            return;
          }
          res.setHeader("Content-Type", contentType(key));
          res.end(content);
        } catch (error) {
          cache = undefined;
          next(error);
        }
      });
    },
  };
}
