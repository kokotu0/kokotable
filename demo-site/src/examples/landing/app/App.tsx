import { createLocalStoragePresetStore, usePresets } from "kokotable";
import { KokoProvider, KokoTable, PresetBar } from "kokotable/table";
import { muiRenderer } from "kokotable/renderers/mui";
import { lookup } from "./data";
import { useSource } from "./server";
import { orderColumns } from "./columns";
import { useOrders } from "./table";

const store = createLocalStoragePresetStore("my-app:presets");
const sets = orderColumns(lookup);

function Orders() {
  const source = useSource();
  const table = useOrders(source, sets);
  const presets = usePresets({ table, store });
  return <KokoTable table={table} contentProps={{ cellAlign: "center" }} showEmptyGroupingBar
    toolbarLeft={<>프리셋<PresetBar presets={presets} scopes={["user"]} /></>} />;
}

export default function App() {
  return <KokoProvider renderer={muiRenderer}><Orders /></KokoProvider>;
}
