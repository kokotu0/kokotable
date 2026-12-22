export interface CategoryRow {
  idx: number;
  name: string;
  major: number;   // 대분류 코드 idx
  minor: number;   // 중분류 코드 idx (major 의 자식)
}

/** 상품 분류 — 대분류(1 식품, 2 가전, 3 의류) 와 그 자식 중분류 */
export const MAJOR = [{ idx: 1, name: "식품" }, { idx: 2, name: "가전" }, { idx: 3, name: "의류" }];
export const MINOR = [
  { idx: 11, name: "과일", parentIdx: 1 }, { idx: 12, name: "채소", parentIdx: 1 }, { idx: 13, name: "육류", parentIdx: 1 },
  { idx: 21, name: "냉장고", parentIdx: 2 }, { idx: 22, name: "세탁기", parentIdx: 2 },
  { idx: 31, name: "상의", parentIdx: 3 }, { idx: 32, name: "하의", parentIdx: 3 },
];
export const categoryRows: CategoryRow[] = Array.from({ length: 42 }, (_, i) => {
  const minor = MINOR[i % MINOR.length]!;
  return { idx: i + 1, name: `상품 ${i + 1}`, major: minor.parentIdx, minor: minor.idx };
});
