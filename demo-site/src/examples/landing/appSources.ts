// 홈 앱 파일의 원문 — 홈의 '데모 표를 내 앱에 옮기기'와 첫 예시의 코드 보기가 함께 읽는다.
const sources = import.meta.glob<string>("./app/*.ts*", { query: "?raw", import: "default", eager: true });

export const readAppFile = (file: string): string => {
  const source = sources["./app/" + file];
  if (source === undefined) throw new Error(`홈 앱 파일이 없습니다: ${file}`);
  return source;
};
