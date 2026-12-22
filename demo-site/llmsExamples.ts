import type { ViteDevServer } from "vite";
import type { Renderer } from "./src/siteMode";
import { ownCode, sample } from "./src/examples/quick/ownData";

export async function exampleCodes(vite: ViteDevServer, names: string[], renderer: Renderer, api: string) {
  const frame = "/src/examples/_frame/";
  const registry = await vite.ssrLoadModule(frame + "registry.ts") as typeof import("./src/examples/_frame/registry");
  const { initialControls } = await vite.ssrLoadModule(frame + "controls.tsx") as typeof import("./src/examples/_frame/controls");
  const { toAppCode } = await vite.ssrLoadModule(frame + "appCode.ts") as typeof import("./src/examples/_frame/appCode");

  const examples = new Map<string, string>();
  for (const name of new Set(names)) {
    if (name === "real/seoul" || name === "real/music") {
      const { configFor, copyCode } = await vite.ssrLoadModule("/src/examples/real/config.ts");
      const source = await vite.ssrLoadModule("/src/examples/real/Analysis.tsx?raw");
      const resource = name === "real/seoul" ? "seoul" : "hits";
      const config = configFor(resource, false, api + "/" + resource, "auto");
      examples.set(name, "**" + config.title + "** (서버)\n\n```tsx\n" + copyCode(source.default, config, renderer) + "\n```");
      continue;
    }
    // 이 실습은 표 정의 대신 입력 폼을 내보낸다. 문서에는 폼의 첫 화면과 같은 코드만 싣는다.
    if (name === "quick/own-data") {
      examples.set(name, `**내 데이터로 표 만들기** (클라이언트)\n\n\`\`\`tsx\n${ownCode(sample, renderer, "auto")}\n\`\`\``);
      continue;
    }
    // 주소를 파일 경로로 쓰지 않고 놀이터가 등록한 예제만 불러온다.
    const [{ meta, controls }, source] = await Promise.all([
      registry.loadExample(name),
      registry.loadExampleSource(name),
    ]);
    const picked = { controls, values: initialControls(controls) };
    const preferred = /^(server-mode|backends)\//.test(name) ? "server" : "client";
    const modes = meta.compare ? meta.modes : [meta.modes.includes(preferred) ? preferred : meta.modes[0]!];
    const blocks = modes.map((mode) => {
      const code = toAppCode(source, mode, meta.resource, meta.features, picked, {
        api, renderer, density: "compact",
      });
      if (!code) throw new Error(`앱 코드로 바꿀 수 없는 예제: ${name} (${mode})`);
      const label = mode === "server" ? "서버" : "클라이언트";
      const install = code.includes("write-excel-file/browser") ? "엑셀 어댑터 의존성은 \`npm i write-excel-file@4\`로 설치합니다.\n\n" : "";
      return `**${meta.title}** (${label})\n\n${install}\`\`\`tsx\n${code.trim()}\n\`\`\``;
    });
    examples.set(name, blocks.join("\n\n"));
  }
  return examples;
}
