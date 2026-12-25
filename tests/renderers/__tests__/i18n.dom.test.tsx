import { afterEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { configureTableDefaults, getTableDefaults } from "../../../packages/core/src/defaults";
import { tableOptions } from "../../../packages/core/src/definition/types";
import { useClientTable } from "../../../packages/core/src/definition/useDefinition";
import { KokoProvider } from "#kit";
import { DEFAULT_UI_LABELS, EN_LABELS, EN_UI_LABELS } from "kokotable/renderers/core";
import { KokoTableScreen } from "../../../packages/renderers/core/src/view/KokoTable";
import { makeColumns, makeRows, type Row } from "./fixture";

const columns = makeColumns();
const many = makeRows(1234);
const definition = tableOptions<Row>({ key: "i18n", columns, data: many, row: { id: (row) => String(row.idx) } });

function Screen() {
  const bundle = useClientTable(definition);
  return <KokoTableScreen bundle={bundle} />;
}

describe("EN_LABELS · locale", () => {
  const original = getTableDefaults().locale;
  afterEach(() => { configureTableDefaults({ locale: original }); });

  it("영문 팩은 한국어 기본 라벨과 같은 키를 전부 채운다", () => {
    expect(Object.keys(EN_UI_LABELS).sort()).toEqual(Object.keys(DEFAULT_UI_LABELS).sort());
  });

  it("Provider labels={EN_LABELS} 면 검색 바·페이지네이션·전역검색이 영문이 된다", () => {
    configureTableDefaults({ locale: "en-US" });
    render(
      <KokoProvider labels={EN_LABELS}>
        <Screen />
      </KokoProvider>,
    );
    expect(screen.getByRole("button", { name: /^Search$/ })).toBeTruthy();
    expect(screen.getByText("1–30 / 1,234 rows")).toBeTruthy();
    expect(screen.getByRole("searchbox", { name: "Search all" })).toBeTruthy();
    expect(screen.getByLabelText("Rows per page")).toBeTruthy();
  });
});

