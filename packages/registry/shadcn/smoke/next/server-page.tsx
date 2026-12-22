// 서버 컴포넌트 — 서버 모드 표. 주소는 빌드할 때 정해진 가짜 서버(NEXT_PUBLIC_KOKO_API)
import { KokoTable } from "@/components/kokotable";
import { smokeColumns } from "@/smoke-data";

export default function ServerModePage() {
  return (
    <main className="mx-auto max-w-6xl p-3 sm:p-6">
      <h1 className="mb-4 text-xl font-semibold">kokotable · shadcn (server)</h1>
      <KokoTable title="서버 모드" options={{
        key: "next-server", columns: smokeColumns, endpoint: `${process.env.NEXT_PUBLIC_KOKO_API}/api/table`,
        initial: { pageSize: 10 }, select: true,
      }} />
    </main>
  );
}
