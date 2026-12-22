import { defineColumns, cascade, load } from "kokotable";
import { useRenderer } from "kokotable/renderers/core";
import type { lookup, OrderRow } from "./data";

function Status({ value }: { value: OrderRow["status"] }) {
  const { Badge = "span" } = useRenderer().components;
  return <Badge>{value}</Badge>;
}

const STATUS = ["대기", "진행", "완료", "취소"];
const PROVINCE: Record<string, string> = {
  서울: "서울특별시", 부산: "부산광역시", 대구: "대구광역시", 인천: "인천광역시", 광주: "광주광역시", 대전: "대전광역시",
  울산: "울산광역시", 세종: "세종특별자치시", 경기: "경기도", 강원: "강원특별자치도", 충북: "충청북도", 충남: "충청남도",
  전북: "전북특별자치도", 전남: "전라남도", 경북: "경상북도", 경남: "경상남도", 제주: "제주특별자치도",
};
const CHANNELS = ["온라인", "매장", "전화"];

export function orderColumns(getList: typeof lookup, OrderBadge = Status) {
  // '분류 › 상품' 나무 — 조건 편집기가 열릴 때 불러온다
  const productTree = {
    key: "product", header: "분류 › 상품", type: "tree" as const, levels: ["product.category", "product.name"],
    options: load(async () => {
      const products = await getList("/lookups/products");
      const categories = [...new Set(products.map((p) => p.category))].sort((a, b) => a.localeCompare(b, "ko"));
      return [
        ...categories.map((c) => ({ value: c, label: c })),
        ...[...products].sort((a, b) => a.name.localeCompare(b.name, "ko")).map((p) => ({ value: p.name, label: p.name, parent: p.category })),
      ];
    }),
  };

  const columns = defineColumns<OrderRow>([
    { type: "text", key: "order_no", header: "주문번호", size: 210, filter: false, group: false },
    // 시·도와 시·군 두 필드를 한 열로 — 필터는 한 칸에서 "경기도 › 포천시"를 펼쳐 고르고, 요청에는 단계 필드마다 실린다
    {
      type: "text",
      key: "customer.region", group: true, header: "지역", size: 170,
      options: cascade({
        levels: ["customer.region", "customer.city"],
        tree: true,
        items: load(async () => {
          const customers = await getList("/lookups/customers");
          const regions = [...new Set(customers.map((c) => c.region))].sort((a, b) => a.localeCompare(b, "ko"));
          const cities = [...new Map(customers.map((c) => [`${c.region}/${c.city}`, c])).values()]
            .sort((a, b) => a.city.localeCompare(b.city, "ko"));
          return [
            ...regions.map((r) => ({ value: r, label: PROVINCE[r] ?? r })),
            ...cities.map((c) => ({ value: c.city, label: c.city, parent: c.region })),
          ];
        }),
      }),
      cell: { render: ({ row }) => `${PROVINCE[row.customer.region] ?? row.customer.region} › ${row.customer.city}` },
    },
    { type: "text", key: "customer.name", group: true, header: "고객" },
    {
      type: "text", key: "status", group: true, header: "상태", align: "center",
      options: STATUS, filter: "multiSelect", // 상태를 여러 개 고르는 필터
      cell: { render: ({ row }) => <OrderBadge value={row.status} /> },
    },
    { type: "text", key: "channel", group: true, header: "채널", options: CHANNELS },
    { type: "number", key: "amount", header: "금액", agg: "sum" },
    { type: "date", key: "ordered_at", group: true, header: "주문일" },
    { type: "boolean", key: "paid", group: true, header: "입금", size: 90 },
    {
      // 표에서는 빼고 상세 패널로 보인다 — 열은 남겨 전역 검색(상품명)과 관계 필터 정의를 유지한다
      // 필터 칸은 필터 구역에 남긴다 — '분류 › 상품' 나무로 "가구 전체"나 "전자 › 무선 충전기"가 든 주문을 찾는다
      type: "relation",
      key: "items", header: "품목", size: 260, hidden: "always",
      fields: [
        { key: "product.name", header: "상품명", type: "text" },
        productTree,
        { key: "quantity", header: "수량", type: "number" },
      ],
      cell: ({ row }) => row.items.map((item) => `${item.product.name} ×${item.quantity}`).join(", "),
    },
  ]);

  // '확장' 컬럼 구성
  const advancedColumns = defineColumns<OrderRow>([
    ...columns,
    { type: "text", key: "customer.grade", group: true, header: "고객 등급", options: ["VIP", "GOLD", "NORMAL"] },
    { type: "number", key: "quantity", header: "수량", agg: "sum", filter: false },
  ]);
  return { columns, advancedColumns };
}
