import {
  BACKEND_LABEL, DEMO_APIS, RENDERER_LABEL, configuredBackends, defaultBackend,
  defaultRenderer, installed, type Renderer,
} from "./siteMode";

export const ordersEndpoint = defaultBackend === "python"
  ? "/api/orders/query"
  : DEMO_APIS[defaultBackend] + "/orders/query";

export const BACKEND_GUIDE = {
  python: "server/examples/minimal/README",
  node: "guides/backend-node",
  rust: "guides/backend-rust",
  java: "guides/backend-java",
};

// MUI · Mantine 은 미리 만든 kokotable/styles.css, shadcn · Tailwind 키트는 앱의 Tailwind 빌드로 표 화면 CSS 를 얻는다
const tailwindKit = (renderer: Renderer) => renderer === "shadcn" || renderer === "tailwind";
const stylesImport = 'import "kokotable/styles.css";';

export function installCommand(renderer: Renderer) {
  const peers = {
    mui: "@mui/material@7 @emotion/react@11 @emotion/styled@11",
    shadcn: "class-variance-authority",
    mantine: "@mantine/core@9 @mantine/hooks@9",
    tailwind: "",
  };
  return `npm i ${tailwindKit(renderer) ? "tailwindcss@4 " : ""}${peers[renderer]}`.trim();
}

export function cssSetup(renderer: Renderer) {
  if (tailwindKit(renderer)) return 'Tailwind CSS 4를 설정하고 앱의 기본 CSS에 `@import "tailwindcss";`와 `@import "kokotable/theme.css";`를 차례대로 추가하세요.';
  return renderer === "mantine"
    ? '앱 시작 파일(`src/main.tsx`)에서 `import "kokotable/styles.css";`를 `import "@mantine/core/styles.layer.css";`보다 먼저 불러오세요. Tailwind CSS는 필요 없습니다.'
    : '앱 시작 파일(`src/main.tsx`)에서 `import "kokotable/styles.css";`를 불러오세요. Tailwind CSS는 필요 없습니다.';
}

// 원본은 저장소에서도 읽고 실행할 수 있게 두고, 사이트에서는 설치 구성에 따라 표시한 구간만 교체한다.
function kitCode(text: string) {
  // 글꼴을 맞추는 CssBaseline 은 MUI 에만 있다
  if (defaultRenderer !== "mui") text = text.replace(/^.*CssBaseline.*\n/gm, "");
  text = text.replaceAll("kokotable/renderers/mui", `kokotable/renderers/${defaultRenderer}`).replaceAll("muiRenderer", `${defaultRenderer}Renderer`);
  return text.replaceAll(stylesImport, defaultRenderer === "mantine" ? stylesImport + '\nimport "@mantine/core/styles.layer.css";'
    : tailwindKit(defaultRenderer) ? 'import "./index.css";' : stylesImport);
}

export function gettingStarted(raw: string) {
  const others = installed.filter(key => key !== defaultRenderer).map(key => `[${RENDERER_LABEL[key]}](guides/${key}.md)`).join(" · ");
  const setup = `표를 그릴 UI 라이브러리도 골라야 합니다. 이 글은 **${RENDERER_LABEL[defaultRenderer]}** 화면을 기준으로 설명합니다. 필요한 패키지를 함께 설치하세요.

\`\`\`bash
${installCommand(defaultRenderer)}
\`\`\`${others && `

다른 UI 라이브러리를 쓰는 앱은 해당 안내서를 보세요: ${others}`}`;
  return kitCode(raw.replace(/<!-- kit-install -->[\s\S]*?<!-- \/kit-install -->/, setup));
}

// 설치와 의존성: 설치하지 않은 키트의 줄과 MUI · 파이썬 조합의 package.json 예를 뺀다.
export function installDoc(raw: string) {
  const text = raw.replace(/^\| `kokotable\/renderers\/(\w+)` .*\n/gm, (line, kit) =>
      kit === "core" || installed.includes(kit) ? line : "")
    .replace(/^\| `(@mui|@emotion|@mantine|class-variance-authority).*\n/gm, (line, peer) => {
      const kit = peer === "@mantine" ? "mantine" : peer === "class-variance-authority" ? "shadcn" : "mui";
      return installed.includes(kit) ? line : "";
    });
  return defaultRenderer === "mui" && defaultBackend === "python"
    ? text : text.replace(/<!-- package-example -->[\s\S]*?<!-- \/package-example -->/, "");
}

export function serverQuickstart(raw: string) {
  const backends = configuredBackends.map(key => `[${BACKEND_LABEL[key]}](../${BACKEND_GUIDE[key]}.md)`).join(" · ");
  const text = kitCode(raw);
  if (defaultBackend === "python") return text;
  return text.replace(/"\/api\/orders\/query"|\/api\/orders\/query/g, value => value.startsWith('"') ? JSON.stringify(ordersEndpoint) : ordersEndpoint)
    .replace(/<!-- backend-setup -->[\s\S]*?<!-- \/backend-setup -->/, () => `## 백엔드 — ${BACKEND_LABEL[defaultBackend]}

위 코드의 \`fetchOrders\`는 쇼핑몰 데모 서버의 주문을 조회합니다. 내 서버를 만드는 방법은 백엔드별 안내서에 있습니다.

${backends}

<a id="프론트와-백엔드-잇기"></a>

## 프런트엔드와 백엔드 연결하기

서버를 만들었으면 \`fetchOrders\`의 주소 \`${ordersEndpoint}\`를 내 서버의 주소로 바꾸세요. 화면과 서버의 주소가 다르면 브라우저가 응답을 막습니다. 서버에서 화면의 주소를 허용(CORS)하거나 개발 서버 프록시를 설정하세요.

연결한 뒤 필터나 정렬을 바꾸면 개발자 도구의 Network 탭에 요청이 하나씩 늘어납니다.`);
}
