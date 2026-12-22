// 키트가 깐 모양(틀 · 띠 색)을 앱이 걷어 내는 길 — styles 자리에 null. 필터 구역 부품을 다 비우면 빈 상자도 안 남는다
import { afterEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { defineColumns } from "kokotable";
import { defineRenderer, htmlRenderer, RendererProvider } from "kokotable/renderers/core";
import { KokoProvider, KokoTable, useKokoTable } from "#kit";

interface Row { idx: number; name: string }
const columns = defineColumns<Row>([{ type: "text", key: "name", header: "품명" }]);
const rows: Row[] = [{ idx: 1, name: "사과" }];
function Screen() {
  const table = useKokoTable<Row>({ rows, columns });
  return <KokoTable table={table} />;
}
// 키트처럼 틀을 인라인 style 로 까는 렌더러
const kit = defineRenderer(htmlRenderer, { styles: { root: { className: "kit-frame", style: { border: "1px solid red", borderRadius: 2 } } } });
const root = (c: HTMLElement) => c.querySelector<HTMLElement>(".koko-root")!;

afterEach(() => { vi.unstubAllGlobals(); });

describe("styles 의 null — 아래 층 모양 지우기", () => {
  it("defineRenderer 위에 root: null 이면 키트의 틀(class · 인라인 style)이 사라진다", () => {
    const { container } = render(<KokoProvider renderer={kit}><Screen /></KokoProvider>);
    expect(root(container).className).toContain("kit-frame");
    expect(root(container).style.border).toBe("1px solid red");

    const { container: cleared } = render(<KokoProvider renderer={defineRenderer(kit, { styles: { root: null } })}><Screen /></KokoProvider>);
    expect(root(cleared).className).not.toContain("kit-frame");
    expect(root(cleared).style.border).toBe("");
  });

  it("Provider styles 에서도, 함수가 null 을 돌려주는 상태에서만 지운다", () => {
    const byNarrow = (narrow: boolean) => render(
      <KokoProvider renderer={kit}><RendererProvider styles={{ root: () => (narrow ? null : undefined) }}><Screen /></RendererProvider></KokoProvider>,
    ).container;
    expect(root(byNarrow(true)).style.border).toBe("");
    expect(root(byNarrow(false)).style.border).toBe("1px solid red");
  });

  it("필터 구역 부품(FilterArea · SearchBar)을 모두 비우면 구역은 비어서 숨는다(empty:hidden)", () => {
    const { container } = render(<KokoProvider renderer={defineRenderer(htmlRenderer, { parts: { FilterArea: () => null, SearchBar: () => null } })}><Screen /></KokoProvider>);
    const section = root(container).querySelector("section")!;
    expect(section.querySelector("[data-koko-filter-stack]")!.childElementCount).toBe(0);
    expect(section.className).toContain("has-[>[data-koko-filter-stack]:empty]:hidden");
  });
});
