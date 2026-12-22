import "../stories/kits/style.css";
// 문서 사이트의 예제 틀과 같은 모양 — 같은 CSS 를 쓰고 같은 클래스로 감싼다(ExampleBlock 의 ex-live)
import "../demo-site/src/shop.css";
import "../demo-site/src/examples/_frame/appearance.css";
import type { Preview } from "@storybook/react-vite";
import { StoryTheme } from "storybook-theme";
import type { Renderer } from "kokotable/renderers/core";
import { KokoProvider } from "#kit";
import * as kitEntry from "#kit/renderer";

// 키트 진입점은 렌더러 하나(<키트>Renderer)만 내보낸다
const renderer = Object.values(kitEntry)[0] as Renderer;

const preview: Preview = {
  parameters: {
    controls: { matchers: { color: /(background|color)$/i, date: /Date$/i } },
    layout: "fullscreen",
    options: {
      storySort: {
        order: [
          "시작", ["화면 세 구역", "테이블 정의", "레이아웃"],
          "필터", ["입력", "검색 방식", "kind 정의하기"],
          "헤더", "컨텍스트 메뉴", ["기본", "확장"], "드래그", "디자인", "편집",
          "컬럼", "행", "그룹핑", "피벗", "프리셋", "가상 열", "가상화",
          "서버 모드", "서버 모드 기능", "상태·에러", "애드온", "확장", "데이터 변환", "애드온 조합",
        ],
      },
    },
  },
  decorators: [
    (Story, context) => (
      <StoryTheme>
          <KokoProvider key={context.id} renderer={renderer}>
            {/* 표가 길어지면 캔버스가 늘어나야 한다 — 고정 높이로 자르지 않는다 */}
            <div className="koko-demo shop-shadcn" style={{ minHeight: "100vh", padding: 16, boxSizing: "border-box", colorScheme: "light" }}>
              <Story />
            </div>
          </KokoProvider>
      </StoryTheme>
    ),
  ],
};

export default preview;
