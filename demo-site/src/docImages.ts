import { repoPathOfDocAsset } from "./docPaths";

// 글 속 그림(`![설명](img/화면.png)`)을 사이트에서도 보이게 — 저장소의 그림 파일을 빌드에 싣고,
// 글의 폴더 기준 상대 경로를 빌드된 주소로 바꾼다. GitHub 에서는 같은 상대 경로가 그대로 보인다.
const images = import.meta.glob("../docs/guides/img/*.{png,jpg,jpeg,gif,webp,svg}", {
  query: "?url",
  import: "default",
  eager: true,
}) as Record<string, string>;

/** 저장소 루트 기준 경로(`demo-site/docs/guides/img/a.png`) → 빌드된 주소 */
const BY_REPO_PATH: Record<string, string> = Object.fromEntries(
  Object.entries(images).map(([path, url]) => [repoPathOfDocAsset(path), url]),
);

/**
 * 그림 주소 하나를 푼다. `fromFile` 은 그 글의 저장소 경로(`demo-site/docs/guides/shadcn.md`).
 * 실린 그림이면 빌드된 주소, 바깥 주소(`https:`)면 그대로, 그 밖은 `undefined`(그림 대신 설명 글만 그린다).
 */
export function docImageSrc(href: string, fromFile: string): string | undefined {
  const clean = href.trim();
  if (/^https:\/\//i.test(clean)) return clean;
  if (/^[a-z][a-z\d+.-]*:/i.test(clean) || clean.startsWith("/") || clean.startsWith("\\")) return undefined;
  const parts = fromFile.split("/").slice(0, -1);
  for (const seg of clean.split("/")) {
    if (seg === "" || seg === ".") continue;
    if (seg === "..") {
      if (parts.length === 0) return undefined;
      parts.pop();
    } else parts.push(seg);
  }
  const repoPath = parts.join("/");
  return Object.hasOwn(BY_REPO_PATH, repoPath) ? BY_REPO_PATH[repoPath] : undefined;
}
