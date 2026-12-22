import { useCallback, useLayoutEffect, useMemo, useRef, useState, type ReactElement } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Box, Paper, Stack, Typography } from "#story-controls";

/**
 * 날짜 범위 피커 제안 — **스토리북에서 실제로 재 보는 자리**.
 *
 * 캔버스(아티팩트)에서 만든 구조를 그대로 React 로 옮겼다. 캔버스에서는 여러 판이 한 문서에 그려져
 * 스크롤 이동을 믿을 수 없었다. 여기서는 ref 로 자기 영역만 잡으므로 `scripts/story-probe.mjs` 로
 * 숫자를 재서 확인할 수 있다 — 그게 이 스토리를 만든 이유다.
 *
 * 구조:
 * - 띠 다섯: 값·머리·요일·달력·빠른 기간. 띠 하나가 일 하나를 맡는다
 * - 세 단위(일·월·연)가 **같은 규칙** — 한 번은 시작, 두 번째가 끝. 셋 다 이어 붙여 흐른다
 * - 머리는 **어디로 가는지**만 말한다(`‹ 연도` `‹ 월` / `월 ›` `일 ›`). 어디인가는 목록 안 이름표가
 * - 열린 범위는 날짜 옆 `×` 로 만들고, 고른 칸에 **바깥으로 가늘어지는 꼬리**로 방향을 보인다
 * - 고르는 것과 보는 자리는 남이다 — 칸을 눌러도 목록은 안 움직인다
 */
// `RangePicker` 는 쓰려고 내보낸 것이지 스토리가 아니다 — 안 빼면 Storybook 이 스토리로 보고 터진다
const meta: Meta = {
  title: "제안/날짜 범위 피커",
  parameters: { layout: "fullscreen" },
  excludeStories: ["RangePicker"],
};
export default meta;
type Story = StoryObj;

const ACCENT = "#1565c0";
const BAND = "#e7f0fd";
/**
 * 범위 테두리 두 색.
 * 가로선은 **눕힌다** — 주가 바뀌면 윗줄의 아랫선과 아랫줄의 윗선이 맞닿아 두 배로 두꺼워 보인다.
 * 끝점의 꺾쇠만 진하게 둬서 "여기서 시작하고 여기서 끝난다" 가 먼저 읽히게 한다.
 */
const EDGE_SOFT = "#cadef5";
const EDGE_CAP = "#7fb0e4";
const GRID = 7 * 36;
const VIEW_H = 311;
const CHUNK = 6;
const EDGE = 200;

type View = "days" | "months" | "years";
interface YM { y: number; m: number }

const pad2 = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => `${y}-${pad2(m + 1)}-${pad2(d)}`;
const lastDay = (y: number, m: number) => new Date(y, m + 1, 0).getDate();
const ymOf = (s: string): YM => ({ y: Number(s.slice(0, 4)), m: Number(s.slice(5, 7)) - 1 });
const addMonths = (b: YM, n: number) => {
  const d = new Date(b.y, b.m + n, 1);
  return { y: d.getFullYear(), m: d.getMonth() };
};

/** 보기마다 블록의 열쇠 — 스크롤이 찾아갈 이름 */
const blockKeyOf = (view: View, f: YM) =>
  view === "days" ? `${f.y}-${f.m}` : view === "months" ? `y${f.y}` : `d${Math.floor(f.y / 10) * 10}`;

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

const ghost = {
  display: "inline-flex", alignItems: "center", gap: "3px", height: 26, px: "7px",
  border: 0, borderRadius: "6px", m: 0, font: "inherit", fontSize: 12,
  background: "transparent", whiteSpace: "nowrap", cursor: "pointer",
  transition: "background-color 120ms",
  "&:hover:not(:disabled)": { backgroundColor: "#eceff3" },
  "&:disabled": { cursor: "default" },
} as const;

function Chevron({ dir }: { dir: "left" | "right" }) {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
      <path d={dir === "left" ? "m15 18-6-6 6-6" : "m9 6 6 6-6 6"} />
    </svg>
  );
}

export interface RangePickerProps {
  start: string | null;
  end: string | null;
  onChange: (start: string | null, end: string | null) => void;
}

export function RangePicker({ start, end, onChange }: RangePickerProps) {
  const [view, setView] = useState<View>("days");
  /** 보고 있는 자리 — **고르는 것으로는 안 바뀐다**. 누를 때마다 바뀌면 발밑이 움직인다 */
  const [focus, setFocus] = useState<YM>(() => (start ? ymOf(start) : { y: 2025, m: 0 }));
  /** 마지막으로 누른 칸 — 내려가는 단추가 어디로 갈지에만 쓴다 */
  const cursor = useRef<YM>(focus);
  const anchor = useRef<{ from: string; to: string } | null>(null);
  const [armed, setArmed] = useState(false);
  /** 스크롤해 달라는 요청. 올라갈 때만 옮긴다 */
  const [jump, setJump] = useState(0);

  const scroller = useRef<HTMLDivElement | null>(null);
  const grew = useRef<number | null>(null);

  const closed = !!start && !!end;

  const goTo = useCallback((f: YM, next?: View) => {
    setFocus(f);
    setArmed(false);
    if (next) setView(next);
    setJump((n) => n + 1);
  }, []);

  /** 단위 하나를 누른다 — 한 번은 시작, 두 번째가 끝 */
  const tap = useCallback((from: string, to: string, cur: YM) => {
    cursor.current = cur;
    if (!armed || !anchor.current) {
      anchor.current = { from, to };
      setArmed(true);
      onChange(from, null);
      return;
    }
    const a = anchor.current;
    anchor.current = { from, to };
    setArmed(false);
    onChange(from < a.from ? from : a.from, to > a.to ? to : a.to);
  }, [armed, onChange]);

  // ── 블록 창 ── 보기마다 초점을 가운데 둔다
  const [span, setSpan] = useState({ lo: -CHUNK * 2, hi: CHUNK * 2 });
  useLayoutEffect(() => { setSpan({ lo: -CHUNK * 2, hi: CHUNK * 2 }); }, [view, focus.y, focus.m]);

  /**
   * 요청이 올 때마다 그 블록을 **맨 위**로 올린다. 어느 자리에 있다가 눌러도 늘 같은 위치가 된다.
   * `offsetTop` 은 스크롤 영역이 `offsetParent` 라야 맞다 — 영역에 `position: relative` 를 박아 뒀다.
   * 레이아웃이 늦게 잡히는 경우를 위해 다음 프레임에 한 번 더 맞춘다.
   */
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const key = blockKeyOf(view, focus);
    const put = () => {
      const node = el.querySelector<HTMLElement>(`[data-block="${key}"]`);
      if (node) el.scrollTop = node.offsetTop;
    };
    put();
    const raf = requestAnimationFrame(put);
    return () => cancelAnimationFrame(raf);
  }, [jump, view, focus.y, focus.m]);

  // 위로 붙인 뒤 보던 자리를 지킨다
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || grew.current == null) return;
    el.scrollTop += el.scrollHeight - grew.current;
    grew.current = null;
  }, [span]);

  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    if (el.scrollTop < EDGE) {
      grew.current = el.scrollHeight;
      setSpan((s) => ({ ...s, lo: s.lo - CHUNK }));
    } else if (el.scrollTop + el.clientHeight > el.scrollHeight - EDGE) {
      setSpan((s) => ({ ...s, hi: s.hi + CHUNK }));
    }
  };

  const periodSx = (from: string, to: string) => {
    const covered = closed && from >= start! && to <= end!;
    const touches = closed && from <= end! && to >= start!;
    const openMark = !closed && !armed
      && ((!!start && from <= start && to >= start) || (!!end && from <= end && to >= end));
    return {
      border: 0, cursor: "pointer", font: "inherit", fontSize: 12.5,
      borderRadius: covered ? "4px" : "8px",
      background: covered || openMark ? ACCENT : touches ? BAND : "transparent",
      color: covered || openMark ? "#fff" : "#1b1f24",
      fontWeight: covered || openMark ? 700 : 400,
    };
  };

  // ── 블록 만들기 ──
  const blocks = useMemo(() => {
    const out: Array<{ key: string; label: string; body: ReactElement }> = [];
    for (let k = span.lo; k <= span.hi; k++) {
      if (view === "days") {
        const b = addMonths(focus, k);
        const lead = new Date(b.y, b.m, 1).getDay();
        const n = lastDay(b.y, b.m);
        const label = `${b.m === 0 ? `${b.y}년 ` : ""}${b.m + 1}월`;
        const cells: ReactElement[] = [];
        const labelSx = {
          display: "flex", alignItems: "center", fontSize: 11, fontWeight: 700,
          color: "#9aa1a9", letterSpacing: "0.2px",
        };
        if (lead >= 2) cells.push(<Box key="lb" sx={{ gridColumn: `1 / span ${lead}`, height: 36, ...labelSx }}>{label}</Box>);
        else {
          cells.push(<Box key="lb" sx={{ gridColumn: "1 / -1", height: 24, ...labelSx }}>{label}</Box>);
          for (let i = 0; i < lead; i += 1) cells.push(<Box key={`bl${i}`} sx={{ height: 36 }} />);
        }
        for (let d = 1; d <= n; d += 1) {
          const day = iso(b.y, b.m, d);
          const isStart = day === start;
          const isEnd = day === end;
          const edge = isStart || isEnd;
          const inside = closed && day > start! && day < end!;
          const spanning = closed && start !== end;
          const openRight = !closed && !armed && isStart;
          const openLeft = !closed && !armed && isEnd;
          const banded = inside || (edge && spanning);
          /**
           * 열린 범위의 끝점도 한 칸짜리 꺾쇠로 두른다 — **열린 쪽만 트여 있다.**
           * 트인 변 하나가 "이쪽은 끝이 없다" 를 말하므로 따로 꼬리를 그리지 않는다.
           */
          const outlined = banded || openRight || openLeft;
          const capLeft = (isStart && spanning) || openRight;
          const capRight = (isEnd && spanning) || openLeft;
          cells.push(
            <Box
              key={day}
              sx={{
                height: 36, boxSizing: "border-box",
                display: "flex", alignItems: "center", justifyContent: "center", position: "relative",
                background: banded ? BAND : undefined,
                /**
                 * 범위를 **칸 격자에** 선으로 두른다 — 동그라미는 고른 날 하나를 가리킬 뿐이고,
                 * 어디서 시작해 어디서 끝나는지는 칸의 테두리가 말한다. 끝점에서 선이 꺾여 닫힌다.
                 * 주가 바뀌는 자리는 세로선을 안 그어 다음 줄로 이어지는 것이 보인다.
                 */
                borderTop: outlined ? `1px solid ${EDGE_SOFT}` : undefined,
                borderBottom: outlined ? `1px solid ${EDGE_SOFT}` : undefined,
                borderLeft: capLeft ? `1px solid ${EDGE_CAP}` : undefined,
                borderRight: capRight ? `1px solid ${EDGE_CAP}` : undefined,
                borderTopLeftRadius: capLeft ? 18 : 0, borderBottomLeftRadius: capLeft ? 18 : 0,
                borderTopRightRadius: capRight ? 18 : 0, borderBottomRightRadius: capRight ? 18 : 0,
              }}
            >
              <Box
                component="button"
                type="button"
                aria-label={day}
                onClick={() => tap(day, day, { y: b.y, m: b.m })}
                sx={{
                  width: 32, height: 32, borderRadius: "50%", border: 0, cursor: "pointer",
                  font: "inherit", fontSize: 12.5, lineHeight: 1, p: 0,
                  background: edge ? ACCENT : "transparent", color: edge ? "#fff" : "#1b1f24",
                  fontWeight: edge ? 700 : 400,
                }}
              >
                {d}
              </Box>
            </Box>,
          );
        }
        out.push({
          key: `${b.y}-${b.m}`, label,
          body: <Box sx={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", width: GRID }}>{cells}</Box>,
        });
      } else if (view === "months") {
        const yy = focus.y + k;
        out.push({
          key: `y${yy}`, label: `${yy}년`,
          body: (
            <Box sx={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "6px" }}>
              {Array.from({ length: 12 }, (_, i) => {
                const from = iso(yy, i, 1);
                const to = iso(yy, i, lastDay(yy, i));
                return (
                  <Box key={i} component="button" type="button" aria-label={`${yy}년 ${i + 1}월`}
                    onClick={() => tap(from, to, { y: yy, m: i })} sx={{ height: 40, ...periodSx(from, to) }}>
                    {i + 1}월
                  </Box>
                );
              })}
            </Box>
          ),
        });
      } else {
        const d0 = Math.floor(focus.y / 10) * 10 + k * 10;
        out.push({
          key: `d${d0}`, label: `${d0}년대`,
          body: (
            <Box sx={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", gap: "5px" }}>
              {Array.from({ length: 10 }, (_, i) => {
                const yy = d0 + i;
                const from = iso(yy, 0, 1);
                const to = iso(yy, 11, 31);
                return (
                  <Box key={yy} component="button" type="button" aria-label={`${yy}년`}
                    onClick={() => tap(from, to, { y: yy, m: cursor.current.m })} sx={{ height: 38, ...periodSx(from, to) }}>
                    {yy}
                  </Box>
                );
              })}
            </Box>
          ),
        });
      }
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, focus.y, focus.m, span, start, end, armed, closed, tap]);

  const chipSx = (kind: "firm" | "soft" | "prompt") => ({
    ...ghost, fontVariantNumeric: "tabular-nums", flexShrink: 0, px: "5px",
    ...(kind === "firm" ? { color: "#1b1f24", fontWeight: 700 }
      : kind === "prompt" ? { color: ACCENT, fontWeight: 600, cursor: "default" }
        : { color: "#9aa1a9", fontWeight: 500, cursor: "default" }),
  });

  return (
    <Paper elevation={6} sx={{ width: 316, borderRadius: "12px", overflow: "hidden" }}>
      <Box sx={{ px: "14px", py: "11px", borderBottom: "1px solid #e6e8eb", display: "flex", alignItems: "center", gap: "10px" }}>
        <Box sx={{ flexGrow: 1, minWidth: 0, display: "flex", alignItems: "center", gap: "4px", fontSize: 13, whiteSpace: "nowrap", overflow: "hidden" }}>
          <Box sx={{ display: "inline-flex", alignItems: "center", borderRadius: "7px", flexShrink: 0, background: start && !end ? "#eef3fa" : undefined }}>
            <Box component="button" type="button" aria-label="시작일 자리로" disabled={!start}
              onClick={() => start && goTo(ymOf(start))} sx={chipSx(start ? "firm" : "soft")}>
              {start ?? "처음부터"}
            </Box>
            {!!start && (
              <Box component="button" type="button" aria-label="시작일 없애기" onClick={() => onChange(null, end)}
                sx={{ ...ghost, width: 20, height: 20, mr: "3px", p: 0, justifyContent: "center", color: "#8b929a" }}>×</Box>
            )}
          </Box>
          <Box component="span" sx={{ color: "#9aa1a9", fontSize: 12 }}>~</Box>
          <Box sx={{ display: "inline-flex", alignItems: "center", borderRadius: "7px", flexShrink: 0, background: end && !start ? "#eef3fa" : undefined }}>
            <Box component="button" type="button" aria-label="종료일 자리로" disabled={!end}
              onClick={() => end && goTo(ymOf(end))} sx={chipSx(end ? "firm" : "soft")}>
              {end ?? "끝까지"}
            </Box>
            {!!end && (
              <Box component="button" type="button" aria-label="종료일 없애기" onClick={() => onChange(start, null)}
                sx={{ ...ghost, width: 20, height: 20, mr: "3px", p: 0, justifyContent: "center", color: "#8b929a" }}>×</Box>
            )}
          </Box>
        </Box>
        <Box component="button" type="button" disabled={!start && !end}
          onClick={() => { anchor.current = null; setArmed(false); onChange(null, null); }}
          sx={{ ...ghost, flexShrink: 0, color: !start && !end ? "#c2c7cd" : "#6b7280" }}>지우기</Box>
      </Box>

      <Box sx={{ display: "flex", alignItems: "center", gap: "4px", px: "14px", pt: "9px", pb: "5px" }}>
        {view !== "years" && (
          <Box component="button" type="button" aria-label="연 단위로 보기" onClick={() => { setView("years"); setArmed(false); setJump((n) => n + 1); }} sx={{ ...ghost, fontWeight: 700, color: "#1b1f24" }}>
            <Chevron dir="left" />연도
          </Box>
        )}
        {view === "days" && (
          <Box component="button" type="button" aria-label="월 단위로 보기" onClick={() => { setView("months"); setArmed(false); setJump((n) => n + 1); }} sx={{ ...ghost, fontWeight: 700, color: "#1b1f24" }}>
            <Chevron dir="left" />월
          </Box>
        )}
        <Box sx={{ flexGrow: 1 }} />
        {/* 오른쪽도 왼쪽과 짝이 맞게 — 연 보기에서는 월·일 둘 다로 내려간다 */}
        {view === "years" && (
          <Box component="button" type="button" aria-label="월 단위로 보기"
            onClick={() => goTo({ y: cursor.current.y, m: focus.m }, "months")}
            sx={{ ...ghost, fontWeight: 700, color: "#1b1f24" }}>
            월<Chevron dir="right" />
          </Box>
        )}
        {view !== "days" && (
          <Box component="button" type="button" aria-label="일 단위로 보기"
            onClick={() => goTo(
              view === "years" ? { y: cursor.current.y, m: cursor.current.m } : { y: focus.y, m: cursor.current.m },
              "days",
            )}
            sx={{ ...ghost, fontWeight: 700, color: "#1b1f24" }}>
            일<Chevron dir="right" />
          </Box>
        )}
      </Box>

      {view === "days" && (
        <Box sx={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", width: GRID, mx: "auto", mb: "2px" }}>
          {WEEKDAYS.map((w, i) => (
            <Typography key={w} variant="caption" align="center"
              sx={{ fontSize: 11, lineHeight: "20px", color: i === 0 ? "#c2410c" : i === 6 ? "#0369a1" : "#9aa1a9" }}>{w}</Typography>
          ))}
        </Box>
      )}

      <Box
        ref={scroller}
        data-picker-scroller={view}
        onScroll={onScroll}
        sx={{ height: VIEW_H, overflowY: "auto", overflowX: "hidden", position: "relative", px: "14px", pb: "6px", overscrollBehavior: "contain" }}
      >
        {blocks.map((b) => (
          <Box key={b.key} data-block={b.key} sx={{ mb: view === "days" ? "4px" : "8px" }}>
            {view !== "days" && (
              <Typography sx={{ display: "block", height: 22, lineHeight: "22px", fontSize: 11, fontWeight: 700, color: "#6b7280", position: "sticky", top: 0, zIndex: 1, background: "#fff" }}>
                {b.label}
              </Typography>
            )}
            {b.body}
          </Box>
        ))}
      </Box>
    </Paper>
  );
}

function Demo() {
  const [range, setRange] = useState<[string | null, string | null]>(["2025-01-01", "2025-01-31"]);
  return (
    <Stack spacing={2} sx={{ p: 4, background: "#eef0f3", minHeight: "100vh" }}>
      <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 560 }}>
        캔버스에서 만든 구조를 React 로 옮긴 것이다. 여기서 확인할 것은 <b>스크롤 점프</b> 하나다 —
        범위를 여러 달에 걸치게 잡고, 스크롤로 멀리 간 다음 위의 날짜를 누르면 그 블록이
        <b> 늘 맨 위에</b> 서야 한다. 월·연 보기에서도 보기를 안 바꾸고 그 해·그 연대로만 가야 한다.
      </Typography>
      <Box component="output" sx={{ fontFamily: "ui-monospace, monospace", fontSize: 13 }}>
        value: [{JSON.stringify(range[0])}, {JSON.stringify(range[1])}]
      </Box>
      <Box><RangePicker start={range[0]} end={range[1]} onChange={(s, e) => setRange([s, e])} /></Box>
    </Stack>
  );
}

/** 눌러 보는 자리 — 스크롤 점프를 재는 것이 목적이다 */
export const 제안: Story = { render: () => <Demo /> };
