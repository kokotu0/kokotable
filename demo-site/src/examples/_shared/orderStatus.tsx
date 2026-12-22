import { createContext, useContext, useEffect, useState } from "react";
import { KokoTable, type KokoTableInstance, type KokoTableProps } from "kokotable/table";
import { useDemoSettings } from "../../siteMode";
import type { OrderRow } from "./contract";

const tones = {
  대기: ["var(--koko-warning, #914500)", "M12 3 2 21h20L12 3Zm0 6v5m0 3v.2"],
  진행: ["var(--koko-info, #0759a6)", "M12 3a9 9 0 1 0 9 9M12 7v5l4 2"],
  완료: ["var(--koko-success, #087349)", "m4 12 5 5L20 6"],
  취소: ["var(--koko-error, #b42335)", "M6 6l12 12M6 18 18 6"],
} as const;

function StatusIcon({ value }: { value: OrderRow["status"] }) {
  const [color, path] = tones[value];
  return <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none"
    stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round"><path d={path} /></svg>;
}

export function OrderBadge({ value }: { value: OrderRow["status"] }) {
  const { renderer } = useDemoSettings();
  const color = tones[value][0];
  const plain = renderer === "shadcn";
  return (
    <span style={{
      display: "inline-flex", alignItems: "center", verticalAlign: "middle", gap: 5, whiteSpace: "nowrap",
      color: plain ? "inherit" : color, fontWeight: 600, fontSize: 13, lineHeight: "18px",
      padding: plain ? 0 : "2px 7px", borderRadius: renderer === "tailwind" ? 3 : 20,
      border: renderer === "mui" ? "1px solid currentColor" : undefined,
      backgroundColor: plain ? undefined : "color-mix(in srgb, currentColor 10%, transparent)",
    }}>
      <StatusIcon value={value} />{value}
    </span>
  );
}

// 다른 조건으로 요청한 쿼리가 실패하면 기존 행이 더 이상 표시되지 않는다. 성공한 쪽만 따로 보관해 오류 화면에 보인다
const Previous = createContext<OrderRow[] | undefined>(undefined);

const action = {
  border: "1px solid currentColor", borderRadius: 5, padding: "3px 9px",
  background: "transparent", color: "inherit", cursor: "pointer", fontWeight: 600,
};
const notice = {
  display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8,
  padding: "6px 10px", fontSize: 13, borderRadius: 6, background: "color-mix(in srgb, currentColor 9%, transparent)",
} as const;

function OrderError({ error, onRetry }: { error?: Error | null; onRetry?: () => void }) {
  const previous = useContext(Previous);
  return <>
    <div role="alert" style={{ ...notice, color: tones.취소[0] }}>
      <StatusIcon value="취소" />
      <strong>조회 실패{previous && " · 이전 결과입니다."}</strong>
      <span style={{ overflowWrap: "anywhere" }}>{error?.message}</span>
      <button type="button" style={action} onClick={onRetry}>다시 시도</button>
    </div>
    {previous && (previous.length === 0 ? "이전 조회 결과가 없습니다." :
      <div style={{ overflowX: "auto" }}>
      <table aria-label="이전 주문 조회 결과" style={{ width: "100%", textAlign: "center", whiteSpace: "nowrap" }}>
        <thead><tr><th>주문번호</th><th>고객</th><th>상태</th><th>금액</th><th>주문일</th></tr></thead>
        <tbody>{previous.map(row => <tr key={row.idx} style={{ height: 38, borderBottom: "1px solid var(--border)" }}>
          <td>{row.order_no}</td><td>{row.customer.name}</td><td><OrderBadge value={row.status} /></td>
          <td>{row.amount.toLocaleString("ko-KR")}</td><td>{row.ordered_at.slice(0, 10)}</td>
        </tr>)}</tbody>
      </table></div>)}
  </>;
}

/** 오류 화면 — 모듈에 하나 두어야 렌더마다 새 부품으로 다시 그려지지 않는다 */
const components = { ErrorFallback: OrderError };

/** 주문 표 — 이 쪽의 처리 대기 건수 알림과, 실패하면 이전 결과를 보이는 오류 화면을 얹는다. 나머지 props 는 KokoTable 로 */
export function OrderScreen({ table, ...props }: { table: KokoTableInstance<OrderRow> } & Omit<KokoTableProps<OrderRow>, "table" | "options">) {
  const [previous, setPrevious] = useState<OrderRow[]>();
  useEffect(() => {
    if (table.mode === "server" && table.status === "ready") setPrevious(table.rows);
  }, [table.mode, table.status, table.rows]);
  const selected = table.filters.values.status;
  const onlyWaiting = (table.filters.operators.status ?? "inArray") === "inArray"
    && Array.isArray(selected) && selected.length === 1 && selected[0] === "대기";
  const count = table.rows.filter(row => row.status === "대기").length;
  const toggle = () => {
    table.filters.set("status", onlyWaiting ? undefined : ["대기"], "inArray");
    table.apply();
  };
  const header = table.status !== "error" && !table.group.by.length && (count > 0 || onlyWaiting) && (
    <div style={{ ...notice, color: tones.대기[0] }}>
      <StatusIcon value="대기" />
      <strong role="status">이 페이지의 처리 대기 {count}건</strong>
      <button type="button" style={action} onClick={toggle}>{onlyWaiting ? "전체 보기" : "대기만 보기"}</button>
    </div>
  );
  return (
    <Previous.Provider value={previous}>
      <KokoTable table={table} {...props} layoutProps={{ ...props.layoutProps, header }} components={props.components ? { ...props.components, ...components } : components} />
    </Previous.Provider>
  );
}
