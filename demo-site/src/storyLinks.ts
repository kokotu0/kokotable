import STORIES from "virtual:koko-story-index";
import { STORYBOOK } from "./links";

/** 띄어쓰기·대소문자를 무시하고 견준다 — 글에는 `Group Expansion 최상위우선`, export 는 `groupExpansion_최상위우선` */
const norm = (s: string) => s.toLowerCase().replace(/[\s_]+/g, "");

/**
 * 안내서의 스토리 지도 한 칸(`서버 모드 › 목록조회`, `서버 모드 기능 › 실서버 연결 › 실서버 연결`, `서버 모드 기능 ›`)
 * → Storybook 주소. 제목은 `›` 로 이은 가장 긴 앞부분이 실제 이야기 제목과 맞는 것을 고르고,
 * 남은 부분이 스토리 이름과 맞으면 그 스토리, 없거나 맞지 않으면 그 제목의 첫 스토리로 간다.
 * 제목도 못 찾으면 `undefined` — 글자 그대로 둔다.
 */
export function storyHref(text: string): string | undefined {
  return storyMatch(text)?.href;
}

/** `storyHref` 와 같고, 찾은 이야기 제목(`서버 모드`)도 돌려준다 — 같은 칸의 뒤 칸(`Group Expansion 최상위우선`)을 그 제목 안에서 찾으려고 */
export function storyMatch(text: string): { href: string; title: string } | undefined {
  if (!text.includes("›")) return undefined;
  const parts = text.split("›").map((p) => p.trim());
  for (let k = parts.length; k >= 1; k--) {
    const title = parts.slice(0, k).join("/");
    const stories = Object.hasOwn(STORIES, title) ? STORIES[title]! : undefined;
    if (!stories?.length) continue;
    const rest = norm(parts.slice(k).join(" "));
    const story = (rest && stories.find((s) => s.names.some((n) => norm(n) === rest))) || stories[0]!;
    return { href: `${STORYBOOK}?path=/story/${encodeURIComponent(story.id)}`, title };
  }
  return undefined;
}

/** 제목 없이 스토리 이름만 적힌 칸 — 앞 칸의 제목 안에 그 이름의 스토리가 **정확히** 있을 때만 링크(첫 스토리로 넘기지 않음) */
export function storyInTitle(title: string, name: string): string | undefined {
  const stories = Object.hasOwn(STORIES, title) ? STORIES[title]! : undefined;
  const want = norm(name);
  const story = want ? stories?.find((s) => s.names.some((n) => norm(n) === want)) : undefined;
  return story ? `${STORYBOOK}?path=/story/${encodeURIComponent(story.id)}` : undefined;
}
