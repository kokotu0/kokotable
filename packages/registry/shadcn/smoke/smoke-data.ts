// 시험 앱 두 곳(Vite · Next.js)이 함께 쓰는 열 · 행. 함수가 없는 값이라 Next.js 서버 컴포넌트가 그대로 KokoTable 에 넘긴다.
import type { KokoColumnJson } from "@/components/kokotable";

export const smokeColumns: KokoColumnJson[] = [
  { type: "number", key: "idx", header: "번호", size: 80 },
  { type: "text", key: "name", header: "이름", size: 160 },
  { type: "text", key: "region", header: "지역", options: ["서울", "부산", "대구", "광주"] },
  { type: "number", key: "amount", header: "금액" },
];

// 행은 smoke-rows.json 이 원본이다 — 시험 스크립트가 아래 자리에 그 내용을 넣는다(가짜 서버도 같은 JSON 을 읽는다).
// 앱마다 JSON import 설정이 달라(Vite 템플릿은 resolveJsonModule 꺼짐) TS 값으로 박아 넣는다.
export const smokeRows: Array<Record<string, unknown>> = /* @rows */ [];
