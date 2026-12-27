import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Alert, Box, Button, Stack, TextField, Typography } from "#story-controls";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable, type GetRows } from "#kit";

/**
 * 실서버 연결 — kokotable-server 의 데모(`examples/demo_app.py`, `uvicorn --port 8765`) 에
 * 프론트를 그대로 붙인다. 가짜 서버가 아니라 실제 HTTP 왕복이다.
 */
const meta: Meta = { title: "서버 모드 기능/실서버 연결", parameters: { layout: "fullscreen" } };
export default meta;
type Story = StoryObj;

interface OrderRow {
  idx: number; name: string; status: string; amount: number; region: string | null;
  created_at: string; planned_process_date: string | null; items?: unknown[];
  vc_1?: number; vc_label?: string;
}

const columns = defineColumns<OrderRow>([
  { type: "number", key: "idx", header: "번호", size: 80 },
  { type: "text", key: "name", header: "이름", size: 180 },
  { type: "text", key: "status", group: true, header: "상태", options: ["완료", "대기", "취소"], filter: "multiSelect" },
  { type: "number", key: "amount", header: "금액", agg: ["sum", "avg"] },
  { type: "text", key: "region", group: true, header: "지역" },
  { type: "date", key: "created_at", group: true, header: "생성일", withTime: true, size: 150 },
  { type: "relation", key: "items", header: "품목", fields: [{ key: "sku", header: "SKU" }, { key: "quantity", header: "수량", type: "number" }] },
]);

/** 조건(TableRequest)을 POST 하고 TableResponse 를 받는다 — 보내는 도구는 앱 것 무엇이든 */
const fetchOrders = (base: string): GetRows<OrderRow> => async (request, { signal }) => {
  const response = await fetch(`${base}/orders/query`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(request), signal,
  });
  if (!response.ok) throw Object.assign(new Error(`HTTP ${response.status}`), { status: response.status });
  return response.json();
};

function LiveScreen({ base }: { base: string }) {
  // 주소가 바뀌면 표 key 가 바뀌어 처음부터 다시 받는다
  const table = useKokoTable({ features: { group: true }, getRows: fetchOrders(base), key: base, columns, rowId: (row) => String(row.idx), rowNumbers: true, select: true });
  return (
    <Stack spacing={1}>
      {table.error && <Alert severity="error">{table.error.message}</Alert>}
      <KokoTable table={table} title={`실서버 ${base}`} density="compact" />
      <Typography variant="caption" color="text.secondary">
        마지막 요청: <code>{JSON.stringify(table.request)}</code>
      </Typography>
    </Stack>
  );
}

export const 실서버_연결: Story = {
  render: () => {
    const [draft, setDraft] = useState("http://localhost:8765");
    // 공개 Storybook 에서도 열린다 — 읽는 사람의 컴퓨터(localhost)로 먼저 요청하지 않고, 누른 뒤에만 보낸다
    const [base, setBase] = useState<string | null>(null);
    return (
      <Box sx={{ p: 2 }}>
        <Alert severity="info" sx={{ mb: 1 }}>
          kokotable-server 데모를 먼저 띄운다: <code>cd servers/python && .venv/bin/python -m uvicorn examples.demo_app:app --port 8765</code>.
          필터·정렬·쪽·묶기(status → region)·집계가 전부 서버(sqlite, 300건)에서 계산된다.
        </Alert>
        <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
          <TextField size="small" label="서버 주소" value={draft} onChange={(e) => setDraft(e.target.value)} sx={{ width: 360 }} />
          <Button variant="contained" onClick={() => setBase(draft)}>연결</Button>
        </Stack>
        {base && <LiveScreen base={base} />}
      </Box>
    );
  },
};
