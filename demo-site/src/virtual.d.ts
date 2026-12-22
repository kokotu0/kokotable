declare module "virtual:koko-story-index" {
  /** 이야기 제목(`서버 모드 기능/실서버 연결`) → 그 파일의 스토리들 (demo-site/storyIndex.ts) */
  const index: Record<string, Array<{ id: string; names: string[] }>>;
  export default index;
}
