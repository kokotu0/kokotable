import { OrderBadge, OrderScreen } from "../_shared/orderStatus";
import { lookup } from "../_shared/lookup";
import type { ExampleProps, ExampleControl, ExampleMeta, ExamplePreset, OrderRow } from "../_shared/contract";
import { orderColumns } from "./app/columns";
import { useOrders } from "./app/table";

export const meta: ExampleMeta = {
  title: "주문 조회 · demo_shop",
  try: "금액을 한 번 누르면 낮은 금액부터 보입니다. 열을 그룹핑 바로 끌어 올리면 그 열로 묶입니다. 초기화는 필터·검색어·정렬·묶기·쪽을 되돌리지만 체크는 남깁니다. 렌더러만 바꾸면 체크가 유지되고, 백엔드나 모드를 바꾸면 새 표가 열려 체크가 풀립니다.",
  modes: ["server", "client"],
  resource: "orders",
  features: ["presets"],
};

export const controls: ExampleControl[] = [
  { kind: "switch", key: "selection", label: "행 선택", default: true },
  { kind: "switch", key: "rowNumbers", label: "행 번호", default: true },
  { kind: "switch", key: "grouping", label: "그룹핑", default: true },
  {
    kind: "radio", key: "columnSet", label: "컬럼", default: "basic", remount: true, resetConditions: true,
    choices: [{ value: "basic", label: "기본" }, { value: "advanced", label: "확장" }],
    hint: "확장하면 고객 등급과 수량이 추가됩니다. 구성을 바꾸면 검색 조건이 초기화됩니다.",
  },
  { kind: "switch", key: "presets", label: "프리셋", default: true },
];

// 미리 만든 프리셋 — 칩을 누르면 여러 필터를 한 번에 건다. 나무 값은 단계를 \u001f 로 이은 경로다
const path = (...segments: string[]) => segments.join("\u001f");
export const presets: ExamplePreset[] = [
  {
    name: "서울 강남·송파 미입금",
    description: "지역 나무에서 서울 › 강남구 · 송파구를 고르고, 상태 '대기 · 진행'과 입금 '아니오'를 함께 건다.",
    state: {
      columnFilters: [
        { id: "customer.region", value: [path("서울", "강남구"), path("서울", "송파구")] },
        { id: "status", value: ["대기", "진행"] },
        { id: "paid", value: false },
      ],
      columnFilterFns: { "customer.region": "inArray", status: "inArray", paid: "equals" },
    },
  },
  {
    name: "가구가 든 큰 주문",
    description: "품목 관계 필터로 '가구' 분류 상품이 하나라도 든 주문만 남기고, 금액이 큰 순으로 본다.",
    state: {
      columnFilters: [{ id: "items", value: { groups: [{ conditions: [{ column: "product", operator: "equals", value: [path("가구")] }] }] } }],
      columnFilterFns: { items: "hasAny" },
      sorting: [{ id: "amount", desc: true }],
    },
  },
  {
    name: "충전기 온라인 주문",
    description: "품목 나무에서 전자 › 고속 충전기 · 무선 충전기를 고르고 채널 '온라인'만 본다.",
    state: {
      columnFilters: [
        { id: "items", value: { groups: [{ conditions: [{ column: "product", operator: "equals", value: [path("전자", "고속 충전기"), path("전자", "무선 충전기")] }] }] } },
        { id: "channel", value: ["온라인"] },
      ],
      columnFilterFns: { items: "hasAny", channel: "inArray" },
    },
  },
];

const sets = orderColumns(lookup, OrderBadge);
export const { advancedColumns } = sets;

export default function Orders({ source, opts }: ExampleProps<OrderRow>) {
  const table = useOrders(source, sets, opts);
  return <OrderScreen table={table} contentProps={{ cellAlign: "center" }} showEmptyGroupingBar={opts.grouping !== false} />;
}
