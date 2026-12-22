import { useMemo } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Alert, Box, Button, Chip, Stack, TextField, Typography } from "#story-controls";
import { defineColumns } from "kokotable";
import { KokoProvider, KokoTable, useKokoTable } from "#kit";
import { makeRows, type SalesRow } from "./data";

const rows = makeRows();

/**
 * Provider 렌더러 등록 — 앱 화면이 셀·필터 입력을 코드 포크 없이 바꾸는 통로.
 * 우선순위는 **컬럼 단위 선언 → `KokoProvider` → 기본값**. 라벨·컴포넌트·기본값은 "디자인", 메뉴는 "컨텍스트 메뉴" 절.
 */
const meta: Meta = { title: "확장/Provider 렌더러 등록", parameters: { layout: "fullscreen" } };
export default meta;

type Story = StoryObj;

function Guide({ children }: { children: React.ReactNode }) {
  return <Alert severity="info" sx={{ "& .MuiAlert-message": { width: "100%" } }}>{children}</Alert>;
}

// ─────────────────────────────────────────────────────────────────────────────

/**
 * 셀·필터 렌더러 등록 — `cellRenderers[dataType | "link" | "chip" | "placeholder"]` 와 `filterInputs[variant]`.
 * 셀은 컬럼 `cell`(코어 포맷터) 결과를 `renderedValue` 로 받아 감싼다. 필터는 컬럼 `filter.render` 가 있으면 그것이 이긴다.
 */
export const 셀_필터_렌더러_등록: Story = {
  render: () => {
    function Screen() {
      const columns = useMemo(() => defineColumns<SalesRow>([
        { type: "text", key: "customer", header: "거래처", size: 160 },
        { type: "text", key: "status", header: "상태", options: ["대기", "진행", "완료", "취소"].map((v) => ({ label: v, value: v })) },
        { type: "number", key: "amount", header: "금액", size: 140 },
        // 컬럼 단위 filter.render — Provider 의 text 입력보다 우선한다
        {
          type: "text",
          key: "memo", header: "메모 (컬럼 render)",
          filter: { render: (field) => (
            <TextField size="small" fullWidth color="secondary" placeholder="컬럼이 직접 정의한 입력"
              value={(field.value as string | undefined) ?? ""} onChange={(e) => field.onChange(e.target.value || undefined)} />
          ) },
        },
        { type: "boolean", key: "active", header: "사용" },
        { type: "date", key: "ordered_at", header: "주문일", size: 140 },
      ]), []);
      const table = useKokoTable({ rows, columns, initial: { pageSize: 15 } });
      return <KokoTable table={table} />;
    }
    return (
      <Stack spacing={2}>
        <Guide>
          <Typography variant="body2">
            <code>cellRenderers</code>(정의 배열): number → 원 단위 강조, boolean → 색 칩, enum → 상태색 칩, date → 요일 첨부.
            <code>filterInputs</code>: text → 접두 "Q" 입력, boolean → 세 버튼. 메모 컬럼은 자기 <code>filter.render</code> 가 이긴다.
          </Typography>
        </Guide>
        <KokoProvider
          cellRenderers={[
            { id: "number", render: ({ renderedValue, value }) => (
              <Box component="span" sx={{ fontVariantNumeric: "tabular-nums", color: (value as number) > 3_000_000 ? "error.main" : undefined }}>
                {renderedValue}<Typography component="span" variant="caption" color="text.secondary"> 원</Typography>
              </Box>
            ) },
            { id: "boolean", render: ({ value }) => (
              <Chip size="small" label={value ? "ON" : "OFF"} color={value ? "success" : "default"} variant={value ? "filled" : "outlined"} />
            ) },
            { id: "enum", render: ({ value, renderedValue }) => {
              const color = value === "완료" ? "success" : value === "취소" ? "error" : value === "진행" ? "info" : "default";
              return <Chip size="small" label={renderedValue} color={color} />;
            } },
            { id: "date", render: ({ value, renderedValue }) => {
              const day = ["일", "월", "화", "수", "목", "금", "토"][new Date(String(value)).getDay()];
              return <>{renderedValue} <Typography component="span" variant="caption" color="text.secondary">({day})</Typography></>;
            } },
          ]}
          filterInputs={{
            text: (field) => (
              <TextField
                size="small" fullWidth placeholder="Provider 텍스트 입력"
                value={(field.value as string | undefined) ?? ""}
                onChange={(e) => field.onChange(e.target.value || undefined)}
                slotProps={{ input: { startAdornment: <Typography sx={{ mr: 1, fontWeight: 700 }}>Q</Typography> } }}
              />
            ),
            boolean: (field) => (
              <Stack direction="row" spacing={0.5}>
                {[["전체", undefined], ["ON", "true"], ["OFF", "false"]].map(([label, v]) => (
                  <Button key={label} size="small" variant={(field.value ?? undefined) === v ? "contained" : "outlined"} onClick={() => field.onChange(v)}>
                    {label}
                  </Button>
                ))}
              </Stack>
            ),
          }}
        >
          <Screen />
        </KokoProvider>
      </Stack>
    );
  },
};

// ─────────────────────────────────────────────────────────────────────────────

