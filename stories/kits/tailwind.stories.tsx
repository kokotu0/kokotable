import { orderStyles, useOrders } from "./orders";
import { PivotWorkspace } from "./pivot";
import { VirtualKokoTable } from "kokotable/table/virtual";
import { KokoProvider, KokoTable } from "kokotable/table";
import { tailwindRenderer } from "kokotable/renderers/tailwind";

export default {
  title: "화면 키트/Tailwind",
  // 미리보기의 렌더러 안에서 이 키트의 렌더러로 바꿔 그린다
  decorators: [(Story: () => React.JSX.Element) => <KokoProvider renderer={tailwindRenderer}><Story /></KokoProvider>],
};

export const Orders = () => {
  const table = useOrders();
  return <KokoTable table={table} styles={orderStyles} />;
};

export const Grouped = () => {
  const table = useOrders({ groupBy: ["product"] });
  return <KokoTable table={table} styles={orderStyles} />;
};

export const Virtual = () => {
  const table = useOrders({ pageSize: 200 });
  return <VirtualKokoTable table={table} styles={orderStyles} />;
};

export const Pivot = () => <PivotWorkspace />;

export const PivotChart = () => <PivotWorkspace view="chart" mode="manual" />;
