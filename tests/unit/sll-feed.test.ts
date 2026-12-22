// SLL 노드 — Leaguepedia 한 줄을 표의 행으로 바꾸는 규칙
import { describe, expect, it } from "vitest";
import { sllQueryUrl, statusOf, toSllMatch, type CargoMatch } from "../../demo-site/src/examples/_shared/sllFeed";

const line = (over: Partial<CargoMatch> = {}): CargoMatch => ({
  MatchId: "SOOP LoL League Winter 2026_Finals_1", OverviewPage: "SOOP LoL League Winter 2026", Tab: "Finals",
  "DateTime UTC": "2026-12-27 09:00:00", Team1: "TBD", Team2: "TBD", Team1Score: "", Team2Score: "",
  Winner: "", BestOf: "5", Stream: "https://play.sooplive.com/all", ...over,
});

describe("toSllMatch", () => {
  it("UTC 를 한국 시간으로, 단계 · 시즌 · 미정 팀을 한국어로", () => {
    const row = toSllMatch(line(), new Date("2026-12-19T00:00:00Z"));
    expect(row).toMatchObject({
      startsAt: "2026-12-27T18:00:00+09:00", stage: "결승", season: "2026 Winter",
      team1: "미정", team2: "미정", score1: null, winner: null, bestOf: 5, status: "예정",
    });
    expect(toSllMatch(line({ Tab: "Group B" })).stage).toBe("B조");
  });

  it("승자 1 · 2 를 팀 이름으로, 점수는 숫자, 승자가 있으면 종료", () => {
    const row = toSllMatch(line({ Team1: "Team Sangho", Team2: "Team Bull", Team1Score: "3", Team2Score: "1", Winner: "1" }));
    // 2026 Winter 는 한국어 팀 이름으로, 열쇠는 Leaguepedia 이름 그대로
    expect(row).toMatchObject({ team1: "팀운고트 정글", team2: "불밧따연타", team1Key: "Team Sangho", winner: "팀운고트 정글", score1: 3, score2: 1, status: "종료" });
    // 표가 없는 시즌은 Leaguepedia 이름 그대로
    expect(toSllMatch(line({ OverviewPage: "SOOP LoL League Summer 2025", Team1: "Team Sangho" })).team1).toBe("Team Sangho");
  });

  it("https 가 아닌 중계 주소는 버린다", () => {
    expect(toSllMatch(line({ Stream: "javascript:alert(1)" })).stream).toBeNull();
  });
});

describe("statusOf", () => {
  const start = "2026-12-20T18:00:00+09:00";
  it("시작 전 예정 · 판 수 × 1시간 안 진행 중 · 그 뒤 결과 대기", () => {
    expect(statusOf(start, null, 3, new Date("2026-12-20T08:59:00Z"))).toBe("예정");
    expect(statusOf(start, null, 3, new Date("2026-12-20T11:00:00Z"))).toBe("진행 중");
    expect(statusOf(start, null, 3, new Date("2026-12-20T12:01:00Z"))).toBe("결과 대기");
  });
});

describe("sllQueryUrl", () => {
  it("시즌을 주면 그 시즌만, 따옴표는 지워 질의를 깨지 못한다", () => {
    const where = new URL(sllQueryUrl("Winter 2026' OR '1'='1")).searchParams.get("where");
    expect(where).toBe("OverviewPage = 'SOOP LoL League Winter 2026 OR 1=1'");
    expect(new URL(sllQueryUrl()).searchParams.get("origin")).toBe("*");
  });
});
