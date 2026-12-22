import { expect, it } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { useState } from "react";
import { defineColumns, type PivotSpec } from "@koko-table/core";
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
