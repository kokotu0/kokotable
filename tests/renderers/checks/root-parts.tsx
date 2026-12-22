/**
 * 타입 레벨 검증 — `TableRoot` 안의 부품은 Root 가 채우는 prop 없이 쓴다. `npx tsc -p tests/renderers/checks`.
 */
import { defineColumns } from "kokotable";
import {
  AppliedFiltersButton, ExportButtons, FilterArea, FilterModalButton, KokoTable, Pagination, SelectionBar, SortControl, TableContent, TableRoot, useKokoTable,
} from "#kit";

interface Row { idx: number; name: string }
const columns = defineColumns<Row>([{ type: "text", key: "name", header: "품명" }]);

export function Screen() {
  const table = useKokoTable<Row>({ key: "check-root", columns, rows: [] });
  return (
    <TableRoot table={table}>
      <FilterArea />
      <SelectionBar />
      <FilterModalButton />
      <SortControl />
      <TableContent />
      <Pagination />
      {/* 넘긴 prop 은 원래 (제네릭) 모양으로 검사한다 */}
      <TableContent table={table.tanstack} />
      {/* @ts-expect-error 없는 prop 은 Root 안에서도 받지 않는다 */}
      <Pagination noSuchProp />
    </TableRoot>
  );
}

/** Root 밖에서는 같은 부품에 표 객체를 `table` 로 넘긴다 */
export function Outside() {
  const table = useKokoTable<Row>({ key: "check-outside", columns, rows: [] });
  return (
    <>
      <ExportButtons table={table} />
      <AppliedFiltersButton table={table} />
      <FilterModalButton table={table} label="필터" />
    </>
  );
}

/** 표 하나의 `styles.row` 는 그 표의 행 타입을 받는다 — 캐스트 없이 `original.name` 을 읽는다 */
export function TypedRowStyles() {
  const table = useKokoTable({ columns, rows: [] as Row[] });
  return (
    <KokoTable table={table} styles={{ row: ({ original }) => (original?.name === "취소" ? { style: { opacity: 0.5 } } : undefined) }} />
  );
}

export function UntypedFieldRejected() {
  const table = useKokoTable({ columns, rows: [] as Row[] });
  // @ts-expect-error — 행에 없는 필드
  return <KokoTable table={table} styles={{ row: ({ original }) => (original?.missing ? {} : undefined) }} />;
}
