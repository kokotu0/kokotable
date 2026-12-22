import { useCallback, useEffect, useState } from "react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";
import { Button } from "../_shared/inputs";
import type { ExampleProps, ExampleMeta, ExampleControl } from "../_shared/contract";
import { readSll, type SllMatch } from "../_shared/sllFeed";

export const meta: ExampleMeta = {
  title: "SLL 일정과 결과 — 외부 데이터를 5분마다 새로 받기",
  try: "'상태'에서 '종료'를 고르면 결과가 나온 경기만 남습니다. '지금 새로고침'을 누르면 5분을 기다리지 않고 다시 받습니다.",
  modes: ["client"],
  resource: "orders",
  local: true,
};

export const controls: ExampleControl[] = [
  {
    kind: "radio", key: "season", label: "시즌", default: "Winter 2026", remount: true,
    choices: [{ value: "Winter 2026", label: "2026 Winter" }, { value: "", label: "전 시즌" }],
  },
  { kind: "switch", key: "auto", label: "5분마다 새로", default: true },
];

const columns = defineColumns<SllMatch>([
  { type: "date", key: "startsAt", header: "일시", withTime: true, size: 160 },
  { type: "text", key: "season", header: "시즌", size: 120 },
  { type: "text", key: "stage", header: "단계", size: 90 },
  { type: "text", key: "team1", header: "팀 1" },
  {
    type: "display", id: "score", header: "점수", size: 90,
    cell: ({ row }) => (row.score1 === null && row.score2 === null ? "—" : `${row.score1 ?? 0} : ${row.score2 ?? 0}`),
  },
  { type: "text", key: "team2", header: "팀 2" },
  { type: "text", key: "winner", header: "승자", cell: { placeholder: "—" } },
  {
    type: "text", key: "status", header: "상태", size: 110, filter: "multiSelect", cell: { chip: true },
    options: ["예정", "진행 중", "결과 대기", "종료"],
  },
  {
    type: "text", key: "stream", header: "중계", size: 90, filter: false, sort: false,
    cell: { placeholder: "—", render: () => "SOOP", link: { to: ({ value }) => String(value), external: true } },
  },
]);

export default function SllSchedule({ opts }: ExampleProps<SllMatch>) {
  const season = String(opts.season) || undefined;
  const [rows, setRows] = useState<SllMatch[]>();
  const [updatedAt, setUpdatedAt] = useState<Date>();
  const [error, setError] = useState<string>();

  // 노드에서 받아 행으로 — 실패해도 앞에 받은 행은 그대로 둔다
  const load = useCallback((force = false) => readSll({ season, force }).then(
    (next) => { setRows(next); setUpdatedAt(new Date()); setError(undefined); },
    (reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)),
  ), [season]);

  useEffect(() => {
    void load();
    if (!opts.auto) return;
    // 창을 보고 있을 때만 — 숨긴 탭이 출처를 두드리지 않게
    const timer = setInterval(() => { if (document.visibilityState === "visible") void load(true); }, 5 * 60_000);
    return () => clearInterval(timer);
  }, [load, opts.auto]);

  const table = useKokoTable({
    rows,
    columns,
    initial: { sort: "startsAt", pageSize: 20 },
  });

  return (
    <>
      <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", marginBottom: 8, fontSize: 13 }}>
        <Button size="small" onClick={() => void load(true)}>지금 새로고침</Button>
        <span role="status">
          {error ? `받아 오지 못했습니다 — ${error}` : updatedAt ? `마지막 갱신 ${updatedAt.toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })}` : "받아 오는 중…"}
        </span>
        <span style={{ opacity: 0.7 }}>
          출처 <a href="https://lol.fandom.com/wiki/SOOP_LoL_League" target="_blank" rel="noopener noreferrer">Leaguepedia</a> (CC BY-SA 3.0)
        </span>
      </div>
      <KokoTable table={table} />
    </>
  );
}
