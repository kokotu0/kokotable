import { buildColumns } from "../columns/ColumnBuilder";
import { createColumnHelper } from "../columns/helper";
import type { TableColumnDefs } from "../index";

interface Row extends Record<string, unknown> {
  idx: number;
  name: string;
  amount: number;
  created_at: string;
  channel: string;
  memo: string;
  locked: string;
  category: string;
}

export function columns(): TableColumnDefs<Row> {
  const h = createColumnHelper<Row>();
  return [
    ...buildColumns<Row>([
      h.number({ key: "idx", header: "번호" }),
      h.text({ key: "name", header: "품명" }).setGroup(true),
      h.number({ key: "amount", header: "금액" }),
      h.date({ key: "created_at", header: "생성일" }),
      h.text({
        key: "channel", header: "채널",
        options: [{ label: "쿠팡", value: "쿠팡" }, { label: "네이버", value: "네이버" }],
      }).setGroup(true),
      // 필터 패널에서만 숨긴 열 — 앱이 거는 숨은 조건(공유 링크)은 살아야 한다
      h.text({ key: "memo", header: "메모" }).setVisibility({ filter: "hidden" }),
    ]),
    // 필터·정렬·집계를 끈 열
    {
      id: "locked", accessorKey: "locked", header: "잠금",
      enableColumnFilter: false, enableSorting: false, meta: { dataType: "text", enableAgg: false },
    },
    // 통합 cascade — 레벨 키는 컬럼이 없어도 서버 필터 키다
    {
      id: "category", accessorKey: "category", header: "분류",
      meta: {
        dataType: "text",
        cascadeFilterLevels: [{ key: "category_l1", operator: "inArray", operatorOptions: ["inArray", "notInArray"] }],
      },
    },
  ] as TableColumnDefs<Row>;
}
