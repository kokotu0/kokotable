/** 나무 선택의 순수 규칙 — 다 고른 자식은 부모로 접고, 얕은 선택은 가장 깊은 선택 단계까지 펴며, 부모 아래 하나를 풀면 형제로 나눈다. */
import { describe, expect, it } from "vitest";
import { buildTree, collapsePicks, expandPicks, togglePick } from "../../../packages/renderers/core/src/filters/tree";
import { joinCascadePath } from "../../../packages/core/src/filters/kinds/cascade";

const p = (...s: string[]) => joinCascadePath(s);
const { nodes } = buildTree([
  { value: "경기", label: "경기도" },
  { value: "서울", label: "서울특별시" },
  { value: "포천시", label: "포천시", parent: "경기" },
  { value: "수원시", label: "수원시", parent: "경기" },
  { value: "강남구", label: "강남구", parent: "서울" },
  { value: "관악구", label: "관악구", parent: "서울" },
]);

describe("나무 선택 규칙", () => {
  it("자식을 다 고르면 부모 하나로 접는다", () => {
    expect([...collapsePicks([p("경기", "포천시"), p("경기", "수원시"), p("서울", "강남구")], nodes)].sort())
      .toEqual([p("경기"), p("서울", "강남구")].sort());
  });

  it("얕은 선택은 가장 깊은 선택의 단계까지 자손으로 편다 — 단계 필드 AND 로 걸어도 뜻이 같다", () => {
    expect(expandPicks(new Set([p("경기"), p("서울", "강남구")]), nodes).sort())
      .toEqual([p("경기", "포천시"), p("경기", "수원시"), p("서울", "강남구")].sort());
    expect(expandPicks(new Set([p("경기")]), nodes)).toEqual([p("경기")]);
  });

  it("다 고른 부모 아래 하나를 풀면 나머지 형제가 남는다", () => {
    expect([...togglePick(new Set([p("경기")]), p("경기", "포천시"), nodes)]).toEqual([p("경기", "수원시")]);
    expect([...togglePick(new Set([p("경기", "수원시")]), p("경기", "포천시"), nodes)]).toEqual([p("경기")]);
  });
});
