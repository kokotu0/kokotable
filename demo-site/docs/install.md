# 설치와 의존성

kokotable을 설치할 때 필요한 패키지를 화면 키트별로 정리한 글입니다. 처음이라면 [시작하기](getting-started.md)를 먼저 따라 하세요.

## 키트별 설치 명령

<a id="1-공통-패키지-설치하기"></a>

### 1. 공통 패키지

어떤 화면을 쓰든 필요합니다. React 19.2 이상에서 동작합니다.

```bash
npm i kokotable@1.10.0 @tanstack/react-table@8
```

새 버전으로 올리기 전에는 [변경 기록](../../CHANGELOG.md#버전-번호의-뜻)에서 번호의 뜻과 앱이 고칠 것을 확인하세요.

<a id="2-화면-키트-추가하기"></a>

### 2. 화면 키트

앱에서 쓰는 UI 라이브러리를 고르세요. 왼쪽 경로에서 렌더러를 가져와 `KokoProvider`의 `renderer`에 넘깁니다.

| 가져올 경로 | 추가로 설치할 것 |
|---|---|
| `kokotable/renderers/core` (UI 라이브러리 없는 [기본 HTML 표](guides/headless.md)) | 없음 |
| `kokotable/renderers/mui` (`muiRenderer`) | `npm i @mui/material@7 @emotion/react@11 @emotion/styled@11` |
| `kokotable/renderers/shadcn` (`shadcnRenderer`) | `npm i tailwindcss@4 class-variance-authority` |
| `kokotable/renderers/tailwind` (`tailwindRenderer`) | `npm i tailwindcss@4` |
| `kokotable/renderers/mantine` (`mantineRenderer`) | `npm i @mantine/core@9 @mantine/hooks@9` |

### 3. CSS 불러오기

<a id="css-불러오기"></a>

**MUI · 기본 HTML**은 앱 시작 파일(`src/main.tsx`)에서 CSS 파일 하나를 불러옵니다. Tailwind CSS는 필요 없습니다.

```ts
import "kokotable/styles.css";
```

**Mantine**은 두 개를 이 순서대로 불러옵니다.

```ts
import "kokotable/styles.css";
import "@mantine/core/styles.layer.css";
```

**shadcn/ui · Tailwind CSS**는 앱의 기본 CSS(`src/index.css`)에 두 줄을 넣습니다.

```css
@import "tailwindcss";
@import "kokotable/theme.css";
```

<a id="tailwind-빌드-연결하기"></a>

이 두 줄은 앱의 빌드에 Tailwind CSS가 연결되어 있어야 동작합니다. Tailwind CSS를 처음 넣는 Vite 앱이라면 플러그인을 설치하고 설정에 추가하세요. 빠뜨리면 오류 없이 빌드되지만 표에 모양이 나오지 않습니다.

```bash
npm i -D @tailwindcss/vite@4
```

```ts
// vite.config.ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({ plugins: [react(), tailwindcss()] });
```

Vite가 아닌 앱은 [Tailwind CSS 설치 안내](https://tailwindcss.com/docs/installation)를 보세요.

<a id="화면에-보이는-부분만-그리기"></a>

### 4. 행이 아주 많을 때

보이는 행만 그리는 [가상화](guides/pagination-virtualization.md)를 쓰려면 패키지를 하나 더 설치합니다.

```bash
npm i @tanstack/react-virtual@3
```

<a id="내-앱에서-주문-표-띄우기"></a>
<a id="데모에서-쪽-이동-확인하기"></a>

## 설치 결과 확인하기

[시작하기](getting-started.md#첫-표-만들기)의 두 파일을 앱에 저장하고 실행하세요. 주문 세 건과 필터가 보이면 설치가 끝났습니다.

MUI가 아닌 키트를 골랐다면 `src/main.tsx`에서 렌더러와 CSS를 바꿉니다. 예를 들어 Mantine은 이렇게 씁니다. 앱에 이미 `MantineProvider`가 있으면 그 안에 `KokoProvider`를 두세요.

```tsx no-check
// src/main.tsx
import { createRoot } from "react-dom/client";
import { KokoProvider } from "kokotable/table";
import { mantineRenderer } from "kokotable/renderers/mantine";
import "kokotable/styles.css";
import "@mantine/core/styles.layer.css";
import { OrdersPage } from "./OrdersPage";

createRoot(document.getElementById("root")!).render(
  <KokoProvider renderer={mantineRenderer}>
    <OrdersPage />
  </KokoProvider>,
);
```

아래 예제에서 **데모 설정**의 **렌더러**를 바꾸면 키트마다 표가 어떻게 보이는지 비교할 수 있습니다.

<!-- example: getting-started/basic -->

<a id="진입점과-의존성"></a>

## 진입점

진입점은 `import`에 쓰는 경로입니다. 앱에서는 대부분 `kokotable/table`과 렌더러 하나면 충분합니다.

| 진입점 | 들어 있는 것 |
|---|---|
| `kokotable/table` | 앱에서 쓰는 이름 전부. `useKokoTable`, `usePivot`, `defineColumns`, `KokoProvider`, `KokoTable`, `TableRoot`, `PivotTable` |
| `kokotable/table/virtual` | 가상화한 표 `VirtualKokoTable`과 피벗 `VirtualPivotTable` |
| `kokotable/renderers/mui` 등 | 화면 키트의 렌더러 |
| `kokotable` | 화면 없이 쓰는 훅과 함수, 타입 |
| `kokotable/renderers/core` | 화면을 직접 만들 때 쓰는 훅과 [기본 HTML 표](guides/headless.md) |
| `kokotable/engine` | 필터 계산, 요청 변환처럼 확장을 만들 때 쓰는 함수 |
| `kokotable/styles.css` · `kokotable/theme.css` | [CSS](#css-불러오기) |
| `kokotable/touch.css` | 휴대폰용 규칙만 담은 CSS. shadcn/ui를 [레지스트리로 설치한 앱](guides/shadcn.md#레지스트리에서-복사하기)에서 씁니다. |
| `kokotable/contract/table-request.schema.json` | 서버 요청의 JSON Schema |

진입점마다 내보내는 이름은 [API 목록](api.md)에 있습니다.

## 의존성

아래 패키지는 앱에서 직접 설치합니다. 쓰지 않는 키트의 패키지는 필요 없습니다.

| 패키지 | 지원 버전 | 필요한 경우 |
|---|---|---|
| `react` · `react-dom` | `>=19.2` | 항상 |
| `@tanstack/react-table` | `^8.21.0` | 항상 |
| `@mui/material` | `^6 \|\| ^7` | MUI |
| `@emotion/react` · `@emotion/styled` | `^11` | MUI |
| `@mantine/core` · `@mantine/hooks` | `^9.9.1` | Mantine |
| `class-variance-authority` | `^0.7.1` | shadcn/ui |
| `tailwindcss` | `^4.3.5` | shadcn/ui · Tailwind CSS |
| `@tanstack/react-virtual` | `^3.10.0` | 가상화 |

`radix-ui`, `cmdk`, `clsx`, `tailwind-merge`는 kokotable과 함께 자동으로 설치됩니다.

<!-- package-example -->

<a id="mui-앱에서-버전-지정하기"></a>

MUI 앱의 `package.json`은 이렇게 됩니다.

```jsonc
{
  "dependencies": {
    "kokotable": "1.10.0",
    "react": "^19.2.0",
    "react-dom": "^19.2.0",
    "@tanstack/react-table": "^8.21.0",
    "@mui/material": "^7",
    "@emotion/react": "^11",
    "@emotion/styled": "^11"
  }
}
```

<!-- /package-example -->

## 다음 글

문제가 생기면 [문제 해결](troubleshooting.md)에서 증상으로 찾아보세요.
