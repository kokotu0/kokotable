import { Orders } from "./Orders";
import { KokoTable } from "@/components/kokotable";
import { smokeColumns, smokeRows } from "./smoke-data";

// ?mode=server 면 가짜 서버(POST /api/table)에 붙고, 아니면 행을 그대로 넘긴 클라이언트 표
const params = new URLSearchParams(window.location.search);
const mode = params.get("mode") === "server" ? "server" : "client";
const endpoint = `${params.get("api") ?? ""}/api/table`;

export default function App() {
  if (params.get("mode") === "guide") return <Orders />;
  return (
    <main className="mx-auto max-w-6xl p-6">
      <h1 className="mb-4 text-xl font-semibold">kokotable · shadcn ({mode})</h1>
      {mode === "server" ? (
        <KokoTable title="서버 모드"
          options={{ key: "vite-server", columns: smokeColumns, endpoint, initial: { pageSize: 10 }, select: true }} />
      ) : (
        <KokoTable title="클라이언트 모드"
          options={{ key: "vite-client", columns: smokeColumns, rows: smokeRows, initial: { pageSize: 10 }, select: true }} />
      )}
    </main>
  );
}
