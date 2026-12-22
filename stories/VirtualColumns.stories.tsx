import { useMemo, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  Alert, Box, Chip, Divider, Paper, Stack, TextField, Typography,
} from "#story-controls";
import { applyVirtualColumns, validateExpression, virtualColumnFields, type VirtualColumnType } from "kokotable/renderers/core";
import { KokoTable, useKokoTable } from "#kit";
import { makeColumns, makeRows, type SalesRow } from "./data";
import { fakeQueryFn, type FakeQueryFn } from "./fakeServer";

const rows = makeRows(120);
const COLUMNS = makeColumns();
const GRID_COLS = { xs: 1, sm: 2, md: 3, lg: 4, xl: 6 } as const;

/**
 * 가상 열 — 사용자가 수식으로 만드는 계산 열(표 옵션 `formulaColumns`).
 *
 * 켜면 필터 구역 끝에 식 열 섹션이 붙고, 식은 `request.virtualColumns` 로 실린다
 * (`{ vc_1: { expr: "{amount} * {quantity}", type: "number" } }`). 서버 모드는 **서버가 계산**해 응답 행에
 * `vc_1` 필드로 돌려주고, 클라이언트 모드는 표 엔진이 같은 문법으로 계산한다 — 두 모드 같은 뜻.
 */
const meta: Meta = { title: "가상 열", parameters: { layout: "fullscreen" } };
export default meta;

type Story = StoryObj;

function Guide({ children }: { children: React.ReactNode }) {
  return (
    <Alert severity="info" sx={{ "& .MuiAlert-message": { width: "100%" } }}>
      {children}
    </Alert>
  );
}

function RequestPanel({ title, value, chips }: { title: string; value: unknown; chips?: React.ReactNode }) {
  return (
    <Paper variant="outlined" sx={{ p: 1.5, minWidth: 280 }}>
      <Typography variant="subtitle2" gutterBottom>{title}</Typography>
      {chips && <Stack direction="row" spacing={0.5} sx={{ mb: 1, flexWrap: "wrap", gap: 0.5 }}>{chips}</Stack>}
      <Divider sx={{ mb: 1 }} />
      <Box component="pre" sx={{ m: 0, fontSize: 12, lineHeight: 1.45, overflow: "auto", maxHeight: 760 }}>
        {JSON.stringify(value ?? null, null, 2)}
      </Box>
    </Paper>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

/**
 * 편집기 — 필터 구역 끝의 식 열 섹션. `formulaColumns: { apply: "button" }` 이라
 * 카드 추가·수정·삭제는 입력으로 쌓이고 **검색** 버튼으로 `request` 에 실린다.
 */
function EditorScreen() {
  const table = useKokoTable({
    rows, columns: COLUMNS, initial: { pageSize: 15 }, formulaColumns: { apply: "button" },
  });
  const applied = table.request.virtualColumns;

  return (
    <Stack spacing={2}>
      <Guide>
        <Typography variant="body2">
          <b>식 열 추가</b> 카드를 눌러 이름·수식·타입을 정하세요. 필드 칩과 연산자 버튼으로 수식을 조립하거나
          직접 입력해도 됩니다(<code>{"{amount} * {quantity}"}</code>). 카드의 연필로 수정, x 로 삭제.
          이 화면은 <code>{"formulaColumns: { apply: \"button\" }"}</code> 라 카드가 바뀌어도 <code>request</code> 는 그대로이고 <b>검색</b> 을 눌러야 실립니다.
          클라이언트 모드라 식 값은 표 엔진이 계산합니다 — 서버 모드면 서버가 같은 뜻으로 계산합니다(아래 "서버반영").
        </Typography>
      </Guide>
      <Stack direction="row" spacing={2} alignItems="flex-start" sx={{ flexWrap: "wrap", gap: 2 }}>
        <Box sx={{ flex: "1 1 600px", minWidth: 0 }}>
          <KokoTable
            table={table} title="식 열 편집기" filterProps={{ direction: "grid", gridCols: GRID_COLS }}
            contentProps={{ maxHeight: 760, stickyHeader: true }}
          />
        </Box>
        <Stack spacing={2} sx={{ flex: "0 1 360px" }}>
          <RequestPanel
            title="table.request.virtualColumns (적용됨)"
            value={applied}
            chips={<>
              <Chip size="small" color={applied ? "primary" : "default"} label={applied ? `${Object.keys(applied).length}개 실림` : "없음"} />
              <Chip size="small" color={table.unapplied ? "warning" : "default"} label={table.unapplied ? "걸지 않은 입력 있음" : "입력 = 적용"} />
            </>}
          />
          <Typography variant="caption" color="text.secondary">
            이름(`총액` 등)은 요청 계약에 자리가 없어 표가 화면 쪽에 들고 있다가 열 머리로 씁니다.
          </Typography>
        </Stack>
      </Stack>
    </Stack>
  );
}

export const 편집기: Story = {
  render: () => <Box sx={{ p: 3 }}><EditorScreen /></Box>,
};

// ─────────────────────────────────────────────────────────────────────────────

/**
 * 서버 모드 — `fakeServer` 그대로 두고, 스토리 로컬 `getRows` 가 `request.virtualColumns` 의 식을
 * 평가해 응답 행에 실어 준다(실제 백엔드 `fill_virtual_columns` 의 자리).
 */
const serverQueryFn: FakeQueryFn<SalesRow> = async (request, context) => {
  const response = await fakeQueryFn(request, context);
  return { ...response, data: applyVirtualColumns(response.data, request.virtualColumns) };
};

function ServerScreen() {
  const table = useKokoTable({
    getRows: serverQueryFn, columns: COLUMNS, formulaColumns: true,
    initial: { pageSize: 15, formulaColumns: [{ name: "총액", expr: "{amount} * {quantity}", type: "number" }] },
  });

  return (
    <Stack spacing={2}>
      <Guide>
        <Typography variant="body2">
          즉시 모드(기본). 카드를 바꾸는 순간 <code>table.request.virtualColumns</code> 가 바뀌고 서버에 다시 조회가
          나갑니다 — 오른쪽 JSON 이 요청 본문이고, 표의 <b>총액</b> 열은 서버(스토리의 가짜 서버)가 응답 행에 실어 준
          값입니다. <code>{"{customer} / {channel}"}</code> 같은 문자열 템플릿, <code>EXTRACT('month', {"{ordered_at}"})</code>
          같은 날짜 함수도 됩니다. 헤더를 눌러 가상 열로 정렬해 보세요 — <code>sorting</code> 에 <code>vc_1</code> 이 실립니다.
        </Typography>
      </Guide>
      <Stack direction="row" spacing={2} alignItems="flex-start" sx={{ flexWrap: "wrap", gap: 2 }}>
        <Box sx={{ flex: "1 1 600px", minWidth: 0 }}>
          <KokoTable table={table} title="식 열 (서버)" contentProps={{ maxHeight: 760, stickyHeader: true }} />
        </Box>
        <RequestPanel
          title="요청 본문 (table.request)"
          value={table.request}
          chips={
            <Chip
              size="small"
              color={table.request.virtualColumns ? "primary" : "default"}
              label={`virtualColumns ${table.request.virtualColumns ? Object.keys(table.request.virtualColumns).join(", ") : "없음"}`}
            />
          }
        />
      </Stack>
    </Stack>
  );
}

export const 서버반영: Story = {
  render: () => <Box sx={{ p: 3 }}><ServerScreen /></Box>,
};

// ─────────────────────────────────────────────────────────────────────────────

const INVALID_SAMPLES: Array<{ expr: string; type: VirtualColumnType; why: string }> = [
  { expr: "{price} * 2", type: "number", why: "없는 컬럼" },
  { expr: "{amount} *", type: "number", why: "피연산자 부족" },
  { expr: "({amount} + 1", type: "number", why: "괄호 불일치" },
  { expr: "{amount} & 2", type: "number", why: "허용되지 않는 문자" },
  { expr: "EXTRACT('decade', {ordered_at})", type: "number", why: "EXTRACT 필드 오류" },
  { expr: "고정 문자열", type: "string", why: "템플릿에 {field} 참조 없음" },
  { expr: "__class__ * 1", type: "number", why: "내부 속성 경로 차단" },
];

function ValidationScreen() {
  const fields = useMemo(() => virtualColumnFields(COLUMNS), []);
  const table = useKokoTable({ rows, columns: COLUMNS, initial: { pageSize: 10 }, formulaColumns: true });
  const [expr, setExpr] = useState("{amount} *");
  const [type, setType] = useState<VirtualColumnType>("number");
  const live = validateExpression(expr, { type, fields });

  return (
    <Stack spacing={2}>
      <Guide>
        <Typography variant="body2">
          서버 <code>ExpressionParser</code> 와 같은 규칙으로 저장 전에 거릅니다 — 다이얼로그에서 아래 예시를 입력하고
          <b>추가</b> 를 누르면 닫히지 않고 빨간 경고가 뜨며 <code>request</code> 도 바뀌지 않습니다.
          허용: 컬럼 참조 <code>{"{column}"}</code>, 숫자, <code>+ - * /</code>, 괄호,
          <code>DATE_TRUNC('month', 날짜)</code>, <code>EXTRACT('year', 날짜)</code>. 문자열 타입은 템플릿(<code>{"{a} / {b}"}</code>).
        </Typography>
      </Guide>
      <Stack direction="row" spacing={2} alignItems="flex-start" sx={{ flexWrap: "wrap", gap: 2 }}>
        <Stack spacing={2} sx={{ flex: "1 1 520px", minWidth: 0 }}>
          <KokoTable table={table} title="식 열 검증" />
          <Paper variant="outlined" sx={{ p: 1.5 }}>
            <Typography variant="subtitle2" gutterBottom>즉석 검증기 (validateExpression)</Typography>
            <Stack direction="row" spacing={1} alignItems="center" sx={{ flexWrap: "wrap", gap: 1 }}>
              <TextField
                size="small"
                label="수식"
                value={expr}
                onChange={(event) => setExpr(event.target.value)}
                sx={{ flex: "1 1 320px", "& input": { fontFamily: "monospace" } }}
              />
              <Stack direction="row" spacing={0.5}>
                {(["number", "string", "boolean"] as VirtualColumnType[]).map((t) => (
                  <Chip key={t} size="small" label={t} color={type === t ? "primary" : "default"} onClick={() => setType(t)} />
                ))}
              </Stack>
            </Stack>
            <Alert severity={live.ok ? "success" : "error"} sx={{ mt: 1 }}>
              {live.ok ? "유효한 수식입니다" : live.message}
            </Alert>
          </Paper>
          <Paper variant="outlined" sx={{ p: 1.5 }}>
            <Typography variant="subtitle2" gutterBottom>거절되는 예시 — 클릭하면 검증기에 넣습니다</Typography>
            <Stack spacing={0.5}>
              {INVALID_SAMPLES.map((sample) => {
                const result = validateExpression(sample.expr, { type: sample.type, fields });
                return (
                  <Stack
                    key={sample.expr}
                    direction="row"
                    spacing={1}
                    alignItems="center"
                    onClick={() => { setExpr(sample.expr); setType(sample.type); }}
                    sx={{ cursor: "pointer", "&:hover": { bgcolor: "action.hover" }, borderRadius: 1, px: 0.5 }}
                  >
                    <Chip size="small" label={sample.type} variant="outlined" sx={{ width: 72 }} />
                    <Typography variant="body2" sx={{ fontFamily: "monospace", minWidth: 220 }}>{sample.expr}</Typography>
                    <Typography variant="caption" color="text.secondary">{sample.why}</Typography>
                    <Typography variant="caption" color="error.main" sx={{ ml: "auto" }}>
                      {result.ok ? "(통과?)" : result.message}
                    </Typography>
                  </Stack>
                );
              })}
            </Stack>
          </Paper>
        </Stack>
        <RequestPanel title="table.request.virtualColumns" value={table.request.virtualColumns} />
      </Stack>
    </Stack>
  );
}

export const 검증오류: Story = {
  render: () => <Box sx={{ p: 3 }}><ValidationScreen /></Box>,
};
