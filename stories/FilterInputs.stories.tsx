import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Box, Divider, Paper, Stack, TextField, Typography } from "#story-controls";
import type { FilterOperator, FilterVariant } from "kokotable";
import type { AnyFilterKind, FilterField } from "kokotable/engine";
import { OPERATORS_BY_VARIANT, describeFilter, filterKinds, filterKindVariant } from "kokotable/engine";
import { FilterInput } from "#kit";

/**
 * 헤드리스 — 필터 입력 하나하나를 표 없이 격리해서 본다. 일부러 `useKokoTable` 을 쓰지 않는다.
 *
 * `FilterField` 는 `{ value, onChange, operator, ... }` 뿐이라 테이블 없이
 * `FilterInput` 으로 그대로 그려진다 — 이 스토리 자체가 그 증거다. 표 안에서 쓰는 모습은 "필터/입력".
 */
const meta: Meta = { title: "헤드리스/필터 입력" };
export default meta;

type Story = StoryObj;

interface HarnessProps {
  variant: FilterVariant;
  operators?: readonly FilterOperator[];
  meta?: FilterField["meta"];
  initialValue?: unknown;
  render?: FilterField["render"];
  label?: string;
  /** 필터 kind — 있으면 `kind.editor`/내장 editor 가 그리고, 문구는 `describe` 로 */
  kind?: AnyFilterKind;
}

/** 값과 연산자를 실제로 들고 있는 미니 하네스 — 상태 왕복까지 확인한다 */
function Harness({ variant, operators, meta: fieldMeta, initialValue, render, label, kind }: HarnessProps) {
  const options = operators ?? (kind ? (kind.offered ?? kind.operatorNames) as readonly FilterOperator[] : OPERATORS_BY_VARIANT[variant]);
  const [value, setValue] = useState<unknown>(initialValue);
  const [operator, setOperator] = useState<FilterOperator>(options[0]!);

  const field: FilterField = {
    id: "demo",
    header: label ?? variant,
    variant,
    kind,
    meta: fieldMeta,
    value,
    onChange: setValue,
    operator,
    onOperatorChange: setOperator,
    operatorOptions: options,
    render,
  };

  return (
    <Paper variant="outlined" sx={{ p: 2, maxWidth: 420 }}>
      <Stack spacing={1.5}>
        <Typography variant="subtitle2">{label ?? variant}</Typography>
        <FilterInput field={field} />
        <Divider />
        <Box sx={{ fontFamily: "monospace", fontSize: 12, color: "text.secondary" }}>
          <div>operator: {operator}</div>
          <div>value: {JSON.stringify(value) ?? "undefined"}</div>
          {kind && <div>describe: {describeFilter(kind, operator, value, { options: fieldMeta?.selectOptions })}</div>}
        </Box>
      </Stack>
    </Paper>
  );
}

export const 텍스트: Story = {
  render: () => <Harness variant="text" operators={["fuzzy", "equals", "empty"]} label="거래처" />,
};

export const 텍스트_논리식: Story = {
  render: () => (
    <Stack spacing={2}>
      <Harness variant="text" operators={["fuzzy", "contains"]} initialValue="배추 ∨ ¬김치" label="논리식" />
      <Typography variant="caption" color="text.secondary" sx={{ maxWidth: 420 }}>
        칩을 누르거나 <code>||</code> <code>&amp;&amp;</code> <code>~~</code> 를 입력하면 글리프로 바뀝니다.
        ∨ 와 ∧ 를 섞으면 서버가 400 을 내므로 입력 단계에서 경고합니다.
      </Typography>
    </Stack>
  ),
};

export const 숫자: Story = {
  render: () => (
    <Harness
      variant="number"
      operators={["betweenInclusive", "outsideRange", "equals", "isEmpty"]}
      initialValue={[100000, 500000]}
      label="금액"
    />
  ),
};

export const 날짜: Story = {
  render: () => (
    <Stack spacing={2}>
      <Harness variant="date" operators={["betweenInclusive", "inPeriod"]} initialValue={["2025-01-01", "2025-01-31"]} label="주문일" />
      <Typography variant="caption" color="text.secondary" sx={{ maxWidth: 420 }}>
        값은 날짜만 보냅니다. 서버가 그 날 전체(반열림)로 해석하므로 상한 당일이 포함됩니다.
        입력은 숫자 8자리(20260102)를 치면 자동 포맷되고, 달력 아이콘으로 범위를 두 번 클릭해 고르거나 빠른 기간 칩(오늘·이번 달…)을 씁니다.
        첫 클릭 뒤 "이 날부터 / 이 날까지" 를 누르면 한쪽만 정한 열린 범위(이상 / 이하)가 됩니다.
      </Typography>
    </Stack>
  ),
};

export const 선택: Story = {
  render: () => (
    <Harness
      variant="select"
      meta={{ selectOptions: [{ label: "대기", value: "대기" }, { label: "완료", value: "완료" }] }}
      label="상태"
    />
  ),
};

export const 다중선택: Story = {
  render: () => (
    <Harness
      variant="multiSelect"
      meta={{
        selectOptions: [
          { label: "서울", value: "서울" }, { label: "부산", value: "부산" },
          { label: "대구", value: "대구" }, { label: "광주", value: "광주" },
        ],
      }}
      initialValue={["서울"]}
      label="지역"
    />
  ),
};

export const 관계: Story = {
  render: () => (
    <Harness
      variant="relation"
      meta={{
        relationColumns: [
          { key: "name", header: "품목명" },
          { key: "quantity", header: "수량", type: "number" },
        ],
      }}
      initialValue={{ groups: [{ conditions: [{ column: "name", operator: "equals", value: "볼트" }] }] }}
      label="품목 (1:N)"
    />
  ),
};

export const 선형결합: Story = {
  render: () => (
    <Harness
      variant="linear"
      meta={{ linearConfig: { relation: "items", target_fk: "sku_idx", quantity_field: "quantity" } }}
      initialValue={{
        relation: "items", mode: "contains", match_all: true,
        target_fk: "sku_idx", quantity_field: "quantity",
        terms: [{ target_idx: 1, quantity: 3, quantity_op: "gte" }],
      }}
      label="구성 (수량 조건)"
    />
  ),
};

/** 사용처가 직접 정의한 커스텀 필터 — table 도 column 인스턴스도 안 받는다 */
export const 커스텀: Story = {
  render: () => (
    <Harness
      variant="custom"
      operators={["custom"]}
      label="직접 만든 입력"
      render={(field) => (
        <TextField
          size="small"
          fullWidth
          variant="outlined"
          placeholder="이 입력은 사용처가 정의했습니다"
          value={String(field.value ?? "")}
          onChange={(event) => field.onChange(event.target.value || undefined)}
        />
      )}
    />
  ),
};

/**
 * 내장 kind 로 그리기 — `FilterField.kind` 만 주면 입력·연산자 후보·문구가 kind 에서 나온다.
 * 컬럼 정의 없이 `filterKinds.get(id)` 로 꺼내 쓴 것. 새 kind 정의는 "확장/필터 kind 정의하기".
 */
export const 내장_kind: Story = {
  render: () => (
    <Stack spacing={2}>
      {(["text", "number", "date", "enum"] as const).map((id) => {
        const kind = filterKinds.get(id)!;
        return (
          <Harness
            key={id}
            kind={kind}
            variant={filterKindVariant(kind)}
            label={`${id} kind`}
            meta={id === "enum" ? { selectOptions: [{ label: "대기", value: "대기" }, { label: "완료", value: "완료" }] } : undefined}
            initialValue={id === "number" ? [1000, 5000] : id === "date" ? ["2025-01-01", "2025-01-31"] : undefined}
          />
        );
      })}
    </Stack>
  ),
};
