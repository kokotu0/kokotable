import { lazy, Suspense } from "react";

const ExampleMount = lazy(() => import("./examples/_frame/ExampleBlock"));

export function Demo() {
  return (
    <Suspense fallback={<div className="ex ex-placeholder">주문 예제를 불러오는 중…</div>}>
      <ExampleMount name="landing/orders" />
    </Suspense>
  );
}
