// 카드 모양은 표 옵션이 아니라 렌더러 규칙 — 렌더러의 본문 부품(TableContent)을 카드로 바꿔 끼운다
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { defineColumns } from "kokotable";
import { defineRenderer, htmlRenderer } from "kokotable/renderers/core";
import { CardContent, KokoProvider, KokoTable, useIsNarrow, useKokoTable, type KokoRegionProps } from "#kit";

interface Row { idx: number; name: string; qty: number }
const columns = defineColumns<Row>([
  { type: "text", key: "name", header: "품명" },
  { type: "number", key: "qty", header: "수량" },
]);
const rows: Row[] = [{ idx: 1, name: "사과", qty: 1200 }, { idx: 2, name: "배", qty: 3 }];

function Screen() {
  const table = useKokoTable<Row>({ rows, columns });
  return <KokoTable table={table} />;
}

function mockNarrow(matches: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches, media: query, addEventListener: () => {}, removeEventListener: () => {},
  }));
}

afterEach(() => { vi.unstubAllGlobals(); });

/** 늘 카드 — 기본 카드(열 선언) */
function Cards({ table, emptyMessage }: KokoRegionProps<"TableContent", Row>) {
  return <CardContent source={table!} emptyMessage={emptyMessage} />;
}
/** 좁으면 직접 그린 카드, 넓으면 원래 표 */
function NarrowCards({ Default, ...props }: KokoRegionProps<"TableContent", Row>) {
  return useIsNarrow() ? <CardContent source={props.table!} renderCard={(row: Row) => <b>{row.name}!</b>} /> : <Default {...props} />;
}

describe("렌더러의 TableContent 를 카드로", () => {
  it("defineRenderer 로 본문만 바꾸면 표 대신 기본 카드 — 첫 열이 제목, 나머지는 이름표와 표와 같은 칸 글자", () => {
    mockNarrow(false);
    const { container } = render(
      <KokoProvider renderer={defineRenderer(htmlRenderer, { parts: { TableContent: Cards } })}><Screen /></KokoProvider>,
    );
    expect(container.querySelector("table")).toBeNull();
    const cards = container.querySelectorAll("[data-koko-card]");
    expect(cards).toHaveLength(2);
    expect(cards[0]!.textContent).toContain("사과");
    expect(cards[0]!.querySelector("dt")!.textContent).toBe("수량");
    expect(cards[0]!.querySelector("dd")!.textContent).toBe("1,200");
  });

  it("렌더러로 바꾼 본문도 Default(원래 표)를 받아 넓은 화면에서는 표, 좁은 화면에서는 카드", () => {
    const renderer = defineRenderer(htmlRenderer, { parts: { TableContent: NarrowCards } });
    mockNarrow(false);
    const wide = render(<KokoProvider renderer={renderer}><Screen /></KokoProvider>);
    expect(wide.container.querySelector("table")).not.toBeNull();
    wide.unmount();
    mockNarrow(true);
    render(<KokoProvider renderer={renderer}><Screen /></KokoProvider>);
    expect(screen.getByText("사과!")).toBeTruthy();
    expect(document.querySelector("table")).toBeNull();
  });

  it("표 옵션에는 cards 가 없다 — 모양은 렌더러가 정한다", () => {
    // @ts-expect-error cards 는 표 옵션이 아니다
    const options: Parameters<typeof useKokoTable<Row>>[0] = { rows, columns, cards: true };
    expect(options).toBeTruthy();
  });
});
