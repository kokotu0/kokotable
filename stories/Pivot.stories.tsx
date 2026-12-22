import { useMemo, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Alert, Box, Chip, Divider, MenuItem, Paper, Stack, TextField, Typography } from "#story-controls";
import { SwapHorizIcon } from "#story-controls";
import type { PivotAggFunc, PivotChartOptions, PivotResult, PivotSpec } from "kokotable";
import type { ColumnTransform } from "kokotable/engine";
import { TRANSFORMS_BY_TYPE, TRANSFORM_LABELS } from "kokotable/engine";
import { runClientPivot, transposePivot } from "kokotable/engine";
import {
  serverPivotResult, serverPivotResultFromLong,
  type ServerPivotLongResponse, type ServerPivotResponse,
} from "kokotable/engine";
import { PivotChart, PivotTable } from "#kit";
import { planChart } from "kokotable";
import { PivotWorkspace } from "./kits/pivot";
import { makeRows } from "./data";
import { makeGroupColumns, makeGroupRows, STATUS_OPTIONS } from "./data.grouping";

const rows = makeRows(400);

/**
 * 피벗 — 두 축은 **동등**하다. 행/열 전환은 축 swap 이면 끝나므로
 * 별도 경로가 없다 (`transposePivot`).
 */
const meta: Meta = { title: "피벗", parameters: { layout: "fullscreen" } };
export default meta;

type Story = StoryObj;

export const 기본: Story = {
  render: () => {
    const result = useMemo(
      () =>
        runClientPivot(rows, {
          axes: [[{ source: "channel" }], [{ source: "ordered_at", transform: "month" }]],
          values: [{ agg: "SUM", source: "amount" }],
        }),
      [],
    );
    return (
      <Box sx={{ p: 3 }}>
        <PivotTable result={result} />
      </Box>
    );
  },
};

export const 연월과전체: Story = {
  render: () => {
    const [monthly, setMonthly] = useState(true);
    const result = useMemo(() => runClientPivot(rows, {
      axes: [[{ source: "channel" }], monthly ? [{ source: "ordered_at", transform: "year_month" }] : []],
      values: [{ agg: "SUM", source: "amount" }],
    }), [monthly]);
    return (
      <Stack gap={2} sx={{ p: 3 }}>
        <TextField select label="열" value={monthly ? "monthly" : "all"} onChange={e => setMonthly(e.target.value === "monthly")}>
          <MenuItem value="monthly">주문일 · 연-월</MenuItem>
          <MenuItem value="all">전체</MenuItem>
        </TextField>
        <PivotTable result={result} />
      </Stack>
    );
  },
};

export const 다중축: Story = {
  render: () => {
    const result = useMemo(
      () =>
        runClientPivot(rows, {
          axes: [
            [{ source: "channel" }, { source: "region" }],
            [
              { source: "ordered_at", transform: "quarter" },
              { source: "ordered_at", transform: "month" },
            ],
          ],
          values: [{ agg: "SUM", source: "amount" }],
        }),
      [],
    );
    return (
      <Box sx={{ p: 3 }}>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          행 축 2단계(채널 &gt; 지역), 열 축 2단계(분기 &gt; 월). 행 트리는 접고 펼 수 있습니다.
        </Typography>
        <PivotTable result={result} />
      </Box>
    );
  },
};

/** 축·변환·집계를 바꿔 가며 확인 */
export const 설정변경: Story = {
  render: () => {
    const [rowSource, setRowSource] = useState("channel");
    const [colSource, setColSource] = useState("ordered_at");
    const [transform, setTransform] = useState<ColumnTransform>("month");
    const [agg, setAgg] = useState<PivotAggFunc>("SUM");
    const [flipped, setFlipped] = useState(false);

    const result = useMemo(() => {
      const spec: PivotSpec = {
        axes: [
          [{ source: rowSource }],
          [{ source: colSource, transform: colSource === "ordered_at" ? transform : "none" }],
        ],
        values: [{ agg, source: agg === "COUNT" || agg === "COUNT_DISTINCT" ? rowSource : "amount" }],
      };
      return runClientPivot(rows, flipped ? transposePivot(spec) : spec);
    }, [rowSource, colSource, transform, agg, flipped]);

    const sources = ["channel", "region", "status", "customer", "ordered_at"];

    return (
      <Box sx={{ p: 3 }}>
        <Stack direction="row" spacing={2} sx={{ mb: 2, flexWrap: "wrap", gap: 1 }}>
          <TextField select size="small" label="행 축" value={rowSource} onChange={(e) => setRowSource(e.target.value)} sx={{ width: 140 }}>
            {sources.map((s) => <MenuItem key={s} value={s}>{s}</MenuItem>)}
          </TextField>
          <TextField select size="small" label="열 축" value={colSource} onChange={(e) => setColSource(e.target.value)} sx={{ width: 140 }}>
            {sources.map((s) => <MenuItem key={s} value={s}>{s}</MenuItem>)}
          </TextField>
          <TextField
            select size="small" label="변환" value={transform} sx={{ width: 140 }}
            disabled={colSource !== "ordered_at"}
            onChange={(e) => setTransform(e.target.value as ColumnTransform)}
          >
            {TRANSFORMS_BY_TYPE.date!.map((t) => (
              <MenuItem key={t} value={t}>{TRANSFORM_LABELS[t]}</MenuItem>
            ))}
          </TextField>
          <TextField select size="small" label="집계" value={agg} onChange={(e) => setAgg(e.target.value as PivotAggFunc)} sx={{ width: 160 }}>
            {(["SUM", "AVG", "MIN", "MAX", "COUNT", "COUNT_DISTINCT"] as PivotAggFunc[]).map((a) => (
              <MenuItem key={a} value={a}>{a}</MenuItem>
            ))}
          </TextField>
          <Chip
            icon={<SwapHorizIcon />}
            label="행/열 전환"
            color={flipped ? "primary" : "default"}
            variant={flipped ? "filled" : "outlined"}
            onClick={() => setFlipped((v) => !v)}
          />
        </Stack>
        <PivotTable result={result} />
      </Box>
    );
  },
};

/** 열이 상한을 넘으면 잘라내고 몇 개를 뺐는지 알린다 */
export const 열상한: Story = {
  render: () => {
    const result = useMemo(
      () =>
        runClientPivot(rows, {
          axes: [[{ source: "channel" }], [{ source: "customer" }]],
          values: [{ agg: "SUM", source: "amount" }],
          maxPivotValues: 3,
        }),
      [],
    );
    return (
      <Box sx={{ p: 3 }}>
        <PivotTable result={result} />
      </Box>
    );
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// 합계·빈 셀·NULL 라벨·서버 응답

const groupRows = makeGroupRows(200);
const groupColumns = makeGroupColumns();

const fmt = (value: unknown): string => {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return Number.isInteger(value) ? value.toLocaleString("ko-KR") : value.toFixed(2);
  return String(value);
};

/** 셀 값들을 다시 집계한 "틀린" 총합 — SQL 의미(원본 행 기준)와 비교하기 위해 */
function naiveTotals(result: PivotResult, key: string, agg: PivotAggFunc): { colTotalSum: number; cellAvgOfAvg: number | null } {
  const cellValues: number[] = [];
  const walk = (rows: PivotResult["rows"]) => {
    for (const row of rows) {
      if (row.children) { walk(row.children); continue; }
      for (const leaf of result.leafKeys) {
        const v = row.cells[leaf]?.[key];
        if (typeof v === "number") cellValues.push(v);
      }
    }
  };
  walk(result.rows);
  const sum = cellValues.reduce((a, b) => a + b, 0);
  return {
    colTotalSum: sum,
    cellAvgOfAvg: agg === "AVG" && cellValues.length > 0 ? sum / cellValues.length : null,
  };
}

function TotalsBlock({ agg, source }: { agg: PivotAggFunc; source: string }) {
  const result = useMemo(
    () => runClientPivot(groupRows, {
      axes: [[{ source: "channel" }], [{ source: "region" }]],
      values: [{ agg, source }],
    }, { columns: groupColumns }),
    [agg, source],
  );
  const key = result.valueKeys[0]!;
  const naive = useMemo(() => naiveTotals(result, key, agg), [result, key, agg]);

  // SQL 로 직접 계산한 값 — 원본 행 기준
  const sql = useMemo(() => {
    const values = groupRows.map((row) => row[source as keyof typeof row]).filter((v) => v !== null && v !== undefined);
    if (agg === "SUM") return (values as number[]).reduce((a, b) => a + b, 0);
    if (agg === "AVG") return (values as number[]).reduce((a, b) => a + b, 0) / values.length;
    if (agg === "COUNT_DISTINCT") return new Set(values.map(String)).size;
    if (agg === "COUNT") return values.length;
    return null;
  }, [agg, source]);

  const caption =
    agg === "SUM" ? "SUM 은 행 합계·열 합계·총합계가 모두 셀 합과 같다 (더해도 되는 유일한 집계)."
    : agg === "AVG" ? `AVG 총합계 ${fmt(result.grandTotal[key])} 는 원본 ${groupRows.length}행(NULL 제외)의 평균이다. 셀 평균의 평균 ${fmt(naive.cellAvgOfAvg)} 과 다르다 — 셀마다 행 수가 달라 가중치가 사라지기 때문. 반올림도 없다(표시만 소수 2자리).`
    : `COUNT_DISTINCT 총합계 ${fmt(result.grandTotal[key])} 는 전체 행에서의 고유 개수다. 열 합계를 더한 ${naive.colTotalSum} 과 다르다 — 같은 거래처가 여러 채널·지역에 걸치면 중복 계산되기 때문.`;

  return (
    <Paper variant="outlined" sx={{ p: 1.5 }}>
      <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1, flexWrap: "wrap", gap: 0.5 }}>
        <Chip size="small" color="primary" label={`${agg}(${source})`} />
        <Typography variant="caption" color="text.secondary">
          SQL 직접 계산: <b>{fmt(sql)}</b> / grandTotal: <b>{fmt(result.grandTotal[key])}</b>
          {sql !== null && Math.abs(Number(sql) - Number(result.grandTotal[key])) < 1e-9 && " (일치)"}
        </Typography>
      </Stack>
      <Typography variant="caption" color="text.secondary" component="div" sx={{ mb: 1 }}>{caption}</Typography>
      <PivotTable result={result} formatValue={fmt} />
    </Paper>
  );
}

/**
 * 열 합계(마지막 행)·행 합계(마지막 열)·총합계(우하단). 전부 `runClientPivot` 이 **원본 행 기준**으로
 * 계산한다 (`PivotResult.colTotals` / `total` / `grandTotal`). AVG·COUNT_DISTINCT 는 셀을 다시 더해선
 * 나오지 않는 값이라, SQL 로 직접 낸 값과 대조해 캡션에 적었다.
 */
export const 열합계_행합계_총합계: Story = {
  render: () => (
    <Box sx={{ p: 3 }}>
      <Stack spacing={2}>
        <Alert severity="info">
          <Typography variant="body2">
            세 표 모두 채널 × 지역. 마지막 행이 <b>열 합계</b>, 마지막 열이 <b>행 합계</b>, 우하단이 <b>총합계</b>입니다.
            총합계는 SQL <code>SELECT AGG(col) FROM rows</code> 와 같은 의미(원본 행 기준, 반올림 없음)이고,
            열 합계도 그 열에 속한 원본 행으로 계산합니다 — 행 합계를 더한 값이 아닙니다. 지역 NULL 은 "(비어 있음)" 열로 마지막에 옵니다.
          </Typography>
        </Alert>
        <TotalsBlock agg="SUM" source="amount" />
        <TotalsBlock agg="AVG" source="amount" />
        <TotalsBlock agg="COUNT_DISTINCT" source="customer" />
      </Stack>
    </Box>
  ),
};

/**
 * 빈 셀. 원본 행이 하나도 없는 (행, 열) 조합은 `cells` 에 키가 없고 `PivotTable` 은 공란으로 그린다 —
 * 0 이 아니다. SUM 이 0 인 셀(행은 있으나 금액이 모두 NULL)과 구분된다.
 */
export const 빈셀: Story = {
  render: () => {
    // 행을 적게 잡아 거래처 × 상태 조합에 빈 칸이 생기게 한다
    const few = useMemo(() => makeGroupRows(28, 7), []);
    const result = useMemo(
      () => runClientPivot(few, {
        axes: [[{ source: "customer" }], [{ source: "status_code" }]],
        values: [{ agg: "SUM", source: "amount" }],
      }, { columns: groupColumns }),
      [few],
    );
    const key = result.valueKeys[0]!;
    const empty = useMemo(() => {
      let count = 0;
      let total = 0;
      for (const row of result.rows) for (const leaf of result.leafKeys) {
        total += 1;
        if (!(leaf in row.cells)) count += 1;
      }
      return { count, total };
    }, [result]);
    return (
      <Box sx={{ p: 3 }}>
        <Stack spacing={2}>
          <Alert severity="info">
            <Typography variant="body2">
              {few.length}행만으로 거래처 × 상태를 피벗했습니다. {empty.total}칸 중 <b>{empty.count}칸</b>은 해당 조합의 원본 행이
              없어 <code>cells</code> 에 키 자체가 없고, 표에는 <b>공란</b>으로 나옵니다 (0 이 아님).
              행이 있지만 금액이 전부 NULL 이라 SUM 이 null 인 셀도 공란입니다 — SQL 의 SUM(NULL) = NULL 과 같습니다.
              `PivotTable` 의 `formatValue` 를 바꾸면 "-" 같은 대체 문자를 넣을 수 있습니다.
            </Typography>
          </Alert>
          <PivotTable result={result} />
          <Divider />
          <Typography variant="subtitle2">같은 결과, 빈 셀을 "·" 로 표시</Typography>
          <PivotTable
            result={result}
            formatValue={(value) => (value === null || value === undefined ? "·" : fmt(value))}
          />
          <Typography variant="caption" color="text.secondary">
            valueKey: <code>{key}</code>
          </Typography>
        </Stack>
      </Box>
    );
  },
};

/**
 * NULL 라벨과 selectOptions 라벨. 지역 NULL 은 "(비어 있음)" 으로 마지막에, 상태는 코드("S3") 대신
 * 컬럼 `selectOptions` 의 라벨("완료")로 나온다 — 그룹핑과 **같은 해석기**(`createLabelResolver`)다.
 * 오른쪽은 `columns` 를 안 넘긴 결과라 코드가 그대로 보인다.
 */
export const NULL_라벨: Story = {
  render: () => {
    const spec: PivotSpec = {
      axes: [[{ source: "status_code" }], [{ source: "region" }]],
      values: [{ agg: "COUNT", source: "idx" }],
    };
    const labeled = useMemo(() => runClientPivot(groupRows, spec, { columns: groupColumns }), []);
    const raw = useMemo(() => runClientPivot(groupRows, spec), []);
    return (
      <Box sx={{ p: 3 }}>
        <Stack spacing={2}>
          <Alert severity="info">
            <Typography variant="body2">
              행 축 상태는 값이 <code>{STATUS_OPTIONS.map((o) => o.value).join(", ")}</code> 코드입니다. 왼쪽은
              <code>runClientPivot(rows, spec, {"{ columns }"})</code> 로 라벨을 해석해 "{STATUS_OPTIONS.map((o) => o.label).join("·")}" 로,
              오른쪽은 columns 없이 코드 그대로입니다. 열 축 지역의 NULL 은 두 쪽 모두 <b>"(비어 있음)"</b> 이고 마지막 열입니다.
            </Typography>
          </Alert>
          <Stack direction="row" spacing={2} sx={{ flexWrap: "wrap", gap: 2 }}>
            <Box sx={{ flex: "1 1 420px" }}>
              <Typography variant="subtitle2" gutterBottom>columns 전달 — 라벨 해석</Typography>
              <PivotTable result={labeled} />
            </Box>
            <Box sx={{ flex: "1 1 420px" }}>
              <Typography variant="subtitle2" gutterBottom>columns 없음 — 코드 그대로</Typography>
              <PivotTable result={raw} />
            </Box>
          </Stack>
        </Stack>
      </Box>
    );
  },
};

/**
 * 백엔드 `PivotBuilder` 응답 모양의 고정 예시. 서버는 **평평한 행**(축 값 + `채널|1월` 피벗 키)과
 * 열 메타 트리를 준다.
 */
const SERVER_RESPONSE: ServerPivotResponse = {
  rowKeys: ["channel", "region"],
  valueKeys: ["amount_SUM"],
  columns: [
    { key: "channel", label: "채널", type: "row" },
    { key: "region", label: "지역", type: "row" },
    {
      key: "2025-Q1", label: "1분기", type: "group",
      columns: [
        { key: "2025-Q1|2025-01", label: "1월" },
        { key: "2025-Q1|2025-02", label: "2월" },
        { key: "2025-Q1|2025-03", label: "3월" },
      ],
    },
    {
      key: "2025-Q2", label: "2분기", type: "group",
      columns: [
        { key: "2025-Q2|2025-04", label: "4월" },
        { key: "2025-Q2|2025-05", label: "5월" },
      ],
    },
    { key: "amount_SUM", label: "금액 합계", type: "value" },
  ],
  data: [
    { channel: "쿠팡", region: "서울", "2025-Q1|2025-01": 1_200_000, "2025-Q1|2025-02": 980_000, "2025-Q1|2025-03": 1_450_000, "2025-Q2|2025-04": 700_000, "2025-Q2|2025-05": 1_100_000, amount_SUM: 5_430_000 },
    { channel: "쿠팡", region: "부산", "2025-Q1|2025-01": 400_000, "2025-Q1|2025-03": 610_000, "2025-Q2|2025-05": 250_000, amount_SUM: 1_260_000 },
    { channel: "네이버", region: "서울", "2025-Q1|2025-02": 2_100_000, "2025-Q1|2025-03": 1_900_000, "2025-Q2|2025-04": 1_300_000, amount_SUM: 5_300_000 },
    { channel: "네이버", region: null, "2025-Q1|2025-01": 300_000, "2025-Q2|2025-05": 150_000, amount_SUM: 450_000 },
    { channel: "자사몰", region: "대구", "2025-Q2|2025-04": 800_000, "2025-Q2|2025-05": 950_000, amount_SUM: 1_750_000 },
  ],
  meta: { total_count: 5 },
};

/**
 * 서버 피벗 응답을 `serverPivotResult` 로 `PivotResult` 에 맞춰 그린다. 렌더러는 클라이언트 계산과
 * 같은 타입을 받으므로 어디서 계산했는지 모른다. 상위(채널) 행과 열 합계는 하위 합이라 SUM 에서만 정확하다.
 */
export const 서버_피벗_응답: Story = {
  render: () => {
    const result = useMemo(
      () => serverPivotResult(SERVER_RESPONSE, {
        labelOf: (source, value) => {
          if (value === null || value === undefined) return "(비어 있음)";
          return source === "region" ? `${String(value)} 지역` : undefined;
        },
      }),
      [],
    );
    return (
      <Box sx={{ p: 3 }}>
        <Stack spacing={2}>
          <Alert severity="info">
            <Typography variant="body2">
              백엔드 응답(평평한 행 {SERVER_RESPONSE.data.length}개 + 열 메타 트리)을 <code>serverPivotResult</code> 가
              행 축(채널 → 지역) 트리로 되접었습니다. 열은 분기 → 월 2단 헤더, 없는 셀은 공란입니다.
              지역 NULL 은 <code>labelOf</code> 로 "(비어 있음)" 을 줬습니다. 서버가 소계 행을 주지 않으므로 채널 행·열 합계·총합계는
              하위 SUM 을 더한 값입니다 — AVG/MIN/MAX 를 상위에서 봐야 하면 서버가 소계를 내려 주거나 클라이언트 계산을 써야 합니다.
            </Typography>
          </Alert>
          <Stack direction="row" spacing={2} alignItems="flex-start" sx={{ flexWrap: "wrap", gap: 2 }}>
            <Box sx={{ flex: "1 1 560px", minWidth: 0 }}>
              <PivotTable result={result} />
            </Box>
            <Paper variant="outlined" sx={{ flex: "0 1 380px", p: 1.5, minWidth: 280 }}>
              <Typography variant="subtitle2" gutterBottom>서버 응답 (ServerPivotResponse)</Typography>
              <Box component="pre" sx={{ m: 0, fontSize: 11, lineHeight: 1.4, overflow: "auto", maxHeight: 760 }}>
                {JSON.stringify(SERVER_RESPONSE, null, 1)}
              </Box>
            </Paper>
          </Stack>
        </Stack>
      </Box>
    );
  },
};

/** fact 하나 — 서버는 값마다 타입이 허용하는 집계를 전부 싣는다 */
function longFact(channel: string, region: string | null, month: number, amounts: number[]) {
  const sum = amounts.reduce((a, b) => a + b, 0);
  return {
    dim_values: { channel, region, ordered_at_month: month },
    values: {
      "amount@@SUM": sum,
      "amount@@COUNT": amounts.length,
      "amount@@AVG": sum / amounts.length,
      "amount@@MIN": Math.min(...amounts),
      "amount@@MAX": Math.max(...amounts),
    },
  };
}

/**
 * `koko-table-server` 의 `TableQuery.pivot` 이 주는 long 형식(`PivotLongResult`) 고정 예시.
 * 축 값 조합마다 fact 하나이고, 행/열 구분이 없다. fact 순서는 일부러 섞어 두었다.
 */
const LONG_RESPONSE: ServerPivotLongResponse = {
  dimensions: [
    { source: "channel", transform: "none", label: "채널", type: "text",
      values: [{ raw: "쿠팡", label: "쿠팡" }, { raw: "네이버", label: "네이버" }, { raw: "자사몰", label: "자사몰" }] },
    { source: "region", transform: "none", label: "지역", type: "text",
      values: [{ raw: "서울", label: "서울" }, { raw: "부산", label: "부산" }, { raw: null, label: "NULL" }, { raw: "대구", label: "대구" }] },
    { source: "ordered_at_month", transform: "month", label: "주문일", type: "date",
      values: [1, 2, 3, 4].map((m) => ({ raw: m, label: `${m}월` })) },
  ],
  values_meta: [{ source: "amount", label: "금액", available_aggs: ["SUM", "COUNT", "AVG", "MIN", "MAX"] }],
  facts: [
    longFact("쿠팡", "서울", 2, [480_000, 500_000]),
    longFact("네이버", "서울", 1, [900_000]),
    longFact("쿠팡", "부산", 1, [400_000]),
    longFact("자사몰", "대구", 4, [800_000, 150_000]),
    longFact("쿠팡", "서울", 1, [1_200_000]),
    longFact("네이버", null, 3, [300_000, 120_000, 90_000]),
    longFact("쿠팡", "부산", 3, [610_000]),
    longFact("네이버", "서울", 4, [1_300_000]),
    longFact("쿠팡", "서울", 3, [1_450_000]),
  ],
  total_source_rows: 13,
  total_row_groups: null,
};

/** 위 응답을 받으려고 보낸 스펙 — 응답에는 어느 축이 행인지 없어서 이것으로 정한다 */
const LONG_SPEC: PivotSpec = {
  axes: [[{ source: "channel" }, { source: "region" }], [{ source: "ordered_at", transform: "month" }]],
  values: [{ agg: "SUM", source: "amount" }, { agg: "AVG", source: "amount" }],
};

/**
 * long 형식 서버 응답을 `serverPivotResultFromLong(response, spec)` 로 `PivotResult` 에 맞춰 그린다.
 * 행은 값 순서(NULL 맨 뒤)로 다시 세우고, 상위 행·합계는 덮는 fact 전체로 다시 집계한다 —
 * 평균은 `SUM`·`COUNT` 로 낸 가중 평균이다.
 */
export const 서버_피벗_long_응답: Story = {
  render: () => {
    const [valueKey, setValueKey] = useState("amount_SUM");
    const result = useMemo(() => serverPivotResultFromLong(LONG_RESPONSE, LONG_SPEC), []);
    return (
      <Box sx={{ p: 3 }}>
        <Stack spacing={2}>
          <Alert severity="info">
            <Typography variant="body2">
              서버 응답(fact {LONG_RESPONSE.facts.length}개)을 <code>serverPivotResultFromLong(response, spec)</code> 이
              행 축(채널 → 지역) × 열 축(월) 으로 폈습니다. 응답에는 행/열 구분이 없으므로 요청한 <code>spec</code> 을 같이 넘깁니다.
              행은 응답 순서와 상관없이 값 오름차순, 지역 NULL 은 "(비어 있음)" 으로 맨 뒤입니다.
              값을 "평균" 으로 바꾸면 채널 행·합계가 <b>원본 행 기준 평균</b>(SUM ÷ COUNT)인 것을 볼 수 있습니다.
            </Typography>
          </Alert>
          <TextField
            select size="small" label="값" value={valueKey} sx={{ width: 200 }}
            onChange={(event) => setValueKey(event.target.value)}
          >
            <MenuItem value="amount_SUM">금액 합계</MenuItem>
            <MenuItem value="amount_AVG">금액 평균</MenuItem>
          </TextField>
          <Stack direction="row" spacing={2} alignItems="flex-start" sx={{ flexWrap: "wrap", gap: 2 }}>
            <Box sx={{ flex: "1 1 560px", minWidth: 0 }}>
              <PivotTable
                result={result}
                valueKey={valueKey}
                formatValue={(value) => (typeof value === "number" ? Math.round(value).toLocaleString() : "")}
              />
            </Box>
            <Paper variant="outlined" sx={{ flex: "0 1 380px", p: 1.5, minWidth: 280 }}>
              <Typography variant="subtitle2" gutterBottom>서버 응답 (ServerPivotLongResponse)</Typography>
              <Box component="pre" sx={{ m: 0, fontSize: 11, lineHeight: 1.4, overflow: "auto", maxHeight: 760 }}>
                {JSON.stringify(LONG_RESPONSE, null, 1)}
              </Box>
            </Paper>
          </Stack>
        </Stack>
      </Box>
    );
  },
};

/**
 * 설정 패널과 표 / 차트 — 왼쪽 패널에서 데이터 필터 · 행 · 열 · 값 · 집계 조건을 바꾸면 잠시 뒤 오른쪽 결과가 다시 센다.
 * 차트로 전환해 제목에서 집계값을 고른다. 범례의 ⇄ 를 눌러 월별 추이를 보고 자동으로 고른 모양을 바꿔 본다.
 */
export const 설정패널: Story = { name: "설정 패널 · 표/차트", render: () => <Box sx={{ p: 2 }}><PivotWorkspace /></Box> };

/** 수동 실행 — 바꾼 것은 「실행」을 눌러야 반영된다(필터 입력도 함께 적용) */
export const 수동실행: Story = { name: "설정 패널 · 수동 실행", render: () => <Box sx={{ p: 2 }}><PivotWorkspace mode="manual" view="chart" /></Box> };

/** 행 그룹을 가로축으로 그리거나, 열 그룹을 가로축에 놓고 선으로 그린다. */
export const 차트모양: Story = {
  name: "차트 모양",
  render: () => {
    const plans = useMemo(() => {
      const make = (spec: PivotSpec, options?: PivotChartOptions) => planChart(runClientPivot(rows, spec), spec, options);
      return [
        ["막대 — 채널별 금액", make({ axes: [[{ source: "channel" }], [{ source: "ordered_at", transform: "year" }]], values: [{ agg: "sum", source: "amount" }] })],
        ["누적 막대 — 채널 × 상태", make({ axes: [[{ source: "channel" }], [{ source: "status" }]], values: [{ agg: "sum", source: "amount" }] })],
        ["묶은 막대 — 평균은 쌓지 않는다", make({ axes: [[{ source: "channel" }], [{ source: "region" }]], values: [{ agg: "avg", source: "amount" }] })],
        ["선 — 월별 지역 평균", make({ axes: [[{ source: "region" }], [{ source: "ordered_at", transform: "year_month" }]], values: [{ agg: "avg", source: "amount" }] }, { x: "columns", mark: "line" })],
        ["면적 — 날짜별 금액", make({ axes: [[{ source: "ordered_at", transform: "date" }], [{ source: "ordered_at", transform: "year" }]], values: [{ agg: "sum", source: "amount" }] })],
      ] as const;
    }, []);
    return (
      <Box sx={{ p: 3, display: "grid", gap: 4, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 420px), 1fr))" }}>
        {plans.map(([title, plan]) => (
          <Box key={title}>
            <Typography variant="subtitle2" sx={{ mb: 1.5 }}>{title}</Typography>
            <PivotChart plan={plan} />
          </Box>
        ))}
      </Box>
    );
  },
};
