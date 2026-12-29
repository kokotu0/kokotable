import { expect, it } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { useState } from "react";
import { defineColumns, type PivotSpec } from "kokotable";
import { useKokoTable } from "../options/useKokoTable";
import { usePivot } from "./usePivot";

it("편집하는 명세는 다시 열기와 뒤로 가기에서 복원하고 이후 편집을 유지한다", async () => {
  const rows = [{ a: "x", b: "y", v: 1 }];
  const columns = defineColumns<typeof rows[number]>([
    { type: "text", key: "a", header: "행" },
    { type: "text", key: "b", header: "열" },
    { type: "number", key: "v", header: "값" },
  ]);
  const first: PivotSpec = { axes: [[{ source: "a" }], []], values: [{ source: "v", agg: "sum" }] };
  const second: PivotSpec = { axes: [[{ source: "b" }], [{ source: "a" }]], values: [{ source: "v", agg: "count" }] };
  const useShared = () => {
    const [spec, setSpec] = useState(first);
    const pivot = usePivot(useKokoTable({ rows, columns, urlSync: true }), spec, { onSpecChange: setSpec });
    return { pivot, spec, setSpec };
  };
  window.history.replaceState(null, "", "/");
  const initial = renderHook(useShared);
  await waitFor(() => expect(initial.result.current.pivot.status).toBe("ready"));
  const url = window.location.href;
  act(() => initial.result.current.setSpec(second));
  initial.unmount();
  const opened = renderHook(useShared);
  await waitFor(() => expect(opened.result.current.pivot.result?.valueKeys).toEqual(["v_COUNT"]));
  expect(opened.result.current.spec).toEqual(second);
  act(() => {
    window.history.replaceState(null, "", url);
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  expect(opened.result.current.spec).toEqual(first);
  act(() => opened.result.current.setSpec(second));
  expect(opened.result.current.spec).toEqual(second);
  opened.unmount();
  window.history.replaceState(null, "", "/");
});


it("날짜 하위 열의 정렬 결과를 setter에 다시 넣어도 같은 원본 열을 가리킨다", async () => {
  const day = new Date("2026-01-01");
  const rows = [{ region: "A", day, amount: 100 }, { region: "B", day, grade: "null", amount: 150 }];
  const columns = defineColumns<typeof rows[number]>([
    { type: "text", key: "region", header: "지역" }, { type: "date", key: "day", header: "날짜" },
    { type: "text", key: "grade", header: "등급" }, { type: "number", key: "amount", header: "금액" },
  ]);
  const initial: PivotSpec = { axes: [[{ source: "region" }], [{ source: "day" }, { source: "grade" }]],
    values: [{ source: "amount", agg: "sum" }], rowSort: { direction: "desc", valueKey: "amount_SUM", leafKey: `${day}|null` } };
  const { result } = renderHook(() => {
    const [spec, setSpec] = useState(initial);
    return usePivot(useKokoTable({ rows, columns }), spec, { onSpecChange: setSpec });
  });
  await waitFor(() => expect(result.current.result?.rows[0]?.value).toBe("B"));
  act(() => result.current.setRowSort!(result.current.result!.rowSort));
  expect(result.current.result?.rows[0]?.value).toBe("B");
  expect(result.current.spec?.rowSort).toEqual(initial.rowSort);
});
