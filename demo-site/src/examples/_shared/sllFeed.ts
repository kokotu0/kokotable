// SLL(SOOP LoL League) 일정 · 결과 노드 — 바깥 자료를 표의 행으로 바꿔 내는 한 곳.
// 출처: Leaguepedia(lol.fandom.com) 공개 질의 API(Cargo `MatchSchedule`), 내용은 CC BY-SA 3.0.
// 화면을 긁지 않고 API 를 부른다. 브라우저에서도(`origin=*`), Node · n8n 코드 노드에서도 같은 함수로 돈다.

/** 표의 한 행 — 경기 하나 */
export interface SllMatch {
  id: string;
  /** "2026 Winter" */
  season: string;
  /** "8강" · "4강" · "결승" · "A조" … */
  stage: string;
  /** 시작 시각 — 한국 시간 `YYYY-MM-DDTHH:mm:00+09:00` */
  startsAt: string;
  /** 한국어 팀 이름(시즌 표에 있으면), 없으면 Leaguepedia 이름 */
  team1: string;
  team2: string;
  /** Leaguepedia 팀 이름 — 로스터 · 다른 경기를 찾는 열쇠 */
  team1Key: string;
  team2Key: string;
  score1: number | null;
  score2: number | null;
  /** 이긴 팀 이름, 아직이면 null */
  winner: string | null;
  bestOf: number | null;
  status: SllStatus;
  stream: string | null;
}

export type SllStatus = "예정" | "진행 중" | "결과 대기" | "종료";

/** Leaguepedia 가 돌려주는 한 줄(필요한 칸만) */
export interface CargoMatch {
  MatchId: string;
  OverviewPage: string;
  Tab: string;
  "DateTime UTC": string;
  Team1: string;
  Team2: string;
  Team1Score: string;
  Team2Score: string;
  Winner: string;
  BestOf: string;
  Stream: string;
}

const API = "https://lol.fandom.com/api.php";
const FIELDS = "MatchId,OverviewPage,Tab,DateTime_UTC,Team1,Team2,Team1Score,Team2Score,Winner,BestOf,Stream";
/** 한 판에 잡는 시간 — 이 안이면 '진행 중', 지나도 승자가 없으면 '결과 대기' */
const HOURS_PER_GAME = 1;

/** Leaguepedia 질의 주소 — 시즌을 안 주면 SLL 전 시즌 */
export function sllQueryUrl(season?: string): string {
  const where = season ? `OverviewPage = 'SOOP LoL League ${season.replace(/'/g, "")}'` : "OverviewPage LIKE 'SOOP LoL League%'";
  const params = new URLSearchParams({
    action: "cargoquery", format: "json", origin: "*",
    tables: "MatchSchedule", fields: FIELDS, where, order_by: "DateTime_UTC", limit: "500",
  });
  return `${API}?${params}`;
}

const STAGES: Record<string, string> = {
  Quarterfinals: "8강", Semifinals: "4강", Finals: "결승", "Third Place": "3·4위전", Tiebreakers: "순위 결정전",
};

function stageOf(tab: string): string {
  const group = /^Group ([A-Z])$/.exec(tab);
  return group ? `${group[1]}조` : STAGES[tab] ?? tab;
}

/** "SOOP LoL League Winter 2026" → "2026 Winter" */
function seasonOf(page: string): string {
  const m = /(Spring|Summer|Fall|Winter)\s+(\d{4})/.exec(page);
  return m ? `${m[2]} ${m[1]}` : page.replace(/^SOOP LoL League\s*/, "");
}

/**
 * 시즌마다 새로 짓는 한국어 팀 이름 — Leaguepedia 는 주장 이름("Team Minkyo")으로 적는다.
 * 출처: 2026-12-11 · 14 기사(네이트 스포츠 · 이투데이)의 조 편성. 조(A · B)가 Leaguepedia 와 같은지 맞춰 봤다.
 * shortcut: 시즌마다 손으로 더한다, 시즌이 늘면 한국어 출처(SOOP 공지)를 노드로 받을 것.
 */
export const KO_TEAMS: Record<string, Record<string, { name: string; captain: string }>> = {
  "2026 Winter": {
    "Team Minkyo": { name: "교톰사고", captain: "김민교" },
    "Team Doil": { name: "브리롱", captain: "도일" },
    "Team JustLikeThat": { name: "정글창이", captain: "저라뎃" },
    "Team Bull": { name: "불밧따연타", captain: "불" },
    "Team Sangho": { name: "팀운고트 정글", captain: "이상호" },
    "Team Ohq": { name: "뀨퍼스타k", captain: "오뀨" },
    "Team Smeb": { name: "낙구리방범대", captain: "스맵" },
    "Team Thal": { name: "과거에 사는 남자", captain: "트할" },
  },
};

const team = (name: string, season: string) => (!name || name === "TBD" ? "미정" : KO_TEAMS[season]?.[name]?.name ?? name);
const score = (raw: string) => (raw === "" || raw == null || !Number.isFinite(Number(raw)) ? null : Number(raw));

/** UTC "2026-12-27 09:00:00" → 한국 시간 "2026-12-27T18:00:00+09:00" */
function toKst(utc: string): string {
  const at = new Date(`${utc.replace(" ", "T")}Z`);
  if (Number.isNaN(at.getTime())) return "";
  return `${new Date(at.getTime() + 9 * 3600_000).toISOString().slice(0, 19)}+09:00`;
}

/** 경기 상태 — 승자가 있으면 종료, 시작 뒤 판 수 × 1시간 안이면 진행 중 */
export function statusOf(startsAt: string, winner: string | null, bestOf: number | null, now: Date): SllStatus {
  if (winner) return "종료";
  const start = Date.parse(startsAt);
  if (Number.isNaN(start) || now.getTime() < start) return "예정";
  return now.getTime() < start + (bestOf ?? 3) * HOURS_PER_GAME * 3600_000 ? "진행 중" : "결과 대기";
}

/** Leaguepedia 한 줄 → 표의 한 행 */
export function toSllMatch(raw: CargoMatch, now = new Date()): SllMatch {
  const startsAt = toKst(raw["DateTime UTC"]);
  const bestOf = score(raw.BestOf);
  const season = seasonOf(raw.OverviewPage);
  const winner = raw.Winner === "1" ? team(raw.Team1, season) : raw.Winner === "2" ? team(raw.Team2, season) : null;
  return {
    id: raw.MatchId,
    season,
    stage: stageOf(raw.Tab),
    startsAt,
    team1: team(raw.Team1, season),
    team2: team(raw.Team2, season),
    team1Key: raw.Team1,
    team2Key: raw.Team2,
    score1: score(raw.Team1Score),
    score2: score(raw.Team2Score),
    winner,
    bestOf,
    status: statusOf(startsAt, winner, bestOf, now),
    stream: raw.Stream?.startsWith("https://") ? raw.Stream : null,
  };
}

/** 받아 와서 행으로 — 응답 모양이 다르면 추측하지 않고 던진다 */
export async function fetchSllMatches(options: { season?: string; signal?: AbortSignal; now?: Date } = {}): Promise<SllMatch[]> {
  const response = await fetch(sllQueryUrl(options.season), { signal: options.signal });
  if (!response.ok) throw new Error(`Leaguepedia ${response.status}`);
  const body = await response.json() as { cargoquery?: Array<{ title: CargoMatch }>; error?: { info?: string } };
  if (!Array.isArray(body.cargoquery)) throw new Error(body.error?.info ?? "Leaguepedia 응답 모양이 다릅니다");
  return body.cargoquery.map(({ title }) => toSllMatch(title, options.now));
}

/**
 * 같은 탭 안에서 여러 표가 불러도 한 번만 묻는다 — 5분 안의 두 번째 부름은 받아 둔 행.
 * shortcut: 탭 하나의 메모리 캐시, 여러 사람이 보면 서버(데모 백엔드 · n8n)에서 받아 두고 나눠 줄 것.
 */
const TTL = 5 * 60_000;
let cached: { at: number; season?: string; rows: Promise<SllMatch[]> } | undefined;

export function readSll(options: { season?: string; force?: boolean } = {}): Promise<SllMatch[]> {
  const fresh = cached && cached.season === options.season && Date.now() - cached.at < TTL;
  if (!fresh || options.force) {
    const rows = fetchSllMatches({ season: options.season });
    cached = { at: Date.now(), season: options.season, rows };
    rows.catch(() => { if (cached?.rows === rows) cached = undefined; });
  }
  return cached!.rows;
}
