import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { runClientPivot } from "../../../../core/src/pivot/runClientPivot";
import { HtmlPivot, RendererProvider } from "kokotable/renderers/core";

afterEach(cleanup);

const result = runClientPivot([
  { region: "서울", product: "배", year: "올해", month: "1월", amount: 100 },
  { region: "서울", product: "사과", year: "올해", month: "2월", amount: 200 },
], {
  axes: [[{ source: "region" }, { source: "product" }], [{ source: "year" }, { source: "month" }]],
  values: [{ source: "amount", agg: "SUM" }],
});

it("HTML 피벗에서 다단 열과 총계를 유지하며 하위 행을 접고 편다", () => {
  const change = vi.fn();
  const { container } = render(
    <RendererProvider styles={{ cell: { className: "ordinary" } }}
      pivotStyles={{ cell: { className: "metric" }, row: ({ expanded }) => expanded ? { className: "open" } : undefined }}>
      <HtmlPivot result={result} corner="지역" onCollapsedChange={change}
        pivotStyles={{ cell: ({ value }) => value === 300 ? { className: "large" } : undefined }} />
    </RendererProvider>,
  );
  expect(screen.getByText("올해").getAttribute("colspan")).toBe("2");
  expect(screen.getByText("지역").getAttribute("rowspan")).toBe("2");
  expect(container.querySelector(".ordinary")).toBeNull();
  expect(container.querySelector(".koko-total-row .koko-cell.metric.large")?.textContent).toBe("300");
  const button = screen.getByRole("button", { expanded: true });
  expect(button.closest(".koko-row.open")).toBeTruthy();
  fireEvent.click(button);
  expect(change).toHaveBeenCalledWith(new Set([result.rows[0]!.key]));
  expect(screen.queryByText("사과")).toBeNull();
  expect(container.querySelector("tfoot .large")?.textContent).toBe("300");
  fireEvent.click(screen.getByRole("button", { expanded: false }));
  expect(screen.getByText("사과")).toBeTruthy();
});

it("합계 숨김, 빈 결과와 값 미지정 안내를 구별한다", () => {
  const { container, rerender } = render(<HtmlPivot result={result} showTotal={false} />);
  expect(container.querySelector("tfoot")).toBeNull();
  expect(screen.queryByText("합계")).toBeNull();
  rerender(<HtmlPivot result={{ ...result, rows: [] }} />);
  expect(container.querySelector("tbody td")?.getAttribute("colspan")).toBe("4");
  rerender(<HtmlPivot result={{ ...result, valueKeys: [] }} />);
  expect(screen.getByRole("alert").textContent).toBeTruthy();
  expect(screen.queryByRole("table")).toBeNull();
});
