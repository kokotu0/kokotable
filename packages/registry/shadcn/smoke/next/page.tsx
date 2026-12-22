// 서버 컴포넌트('use client' 없음) — 'use client' 인 KokoTable 을 그대로 불러 함수 없는 옵션(JSON 꼴)으로 그린다
import { KokoTable } from "@/components/kokotable";
import { smokeColumns, smokeRows } from "@/smoke-data";

export default function Page() {
  return (
    <main className="mx-auto max-w-6xl p-3 sm:p-6">
      <h1 className="mb-4 text-xl font-semibold">kokotable · shadcn (client)</h1>
      <KokoTable title="클라이언트 모드"
        options={{ key: "next-client", columns: smokeColumns, rows: smokeRows, initial: { pageSize: 10 }, select: true }} />
    </main>
  );
}
