import { describe, expect, it } from "vitest";
import { buildColumns } from "./ColumnBuilder";
import { pruneCascadeValues, resolveCascadeOptions } from "../columnFilters/cascade";
import { cascade } from "./props";
import {
  aggRenderOf, cascadeLevelsOf, dependentFilterOf, linearConfigOf, linearEditorOf,
  relationColumnsOf, setAggRender, setLinearConfig, setLinearEditor, setRelationColumns,
} from "../engine";
import { createColumnHelper } from "./helper";

interface Row { 대분류: number | null; 중분류: number | null }
const helper = createColumnHelper<Row>();

describe("종속 선택지", () => {
  const columns = buildColumns<Row>([
    helper.text({
      key: "대분류", header: "대분류", filter: { variant: "multiSelect" },
      options: [{ label: "식품", value: 1 }, { label: "가전", value: 2 }],
    }),
    helper.text({
      key: "중분류", header: "중분류", filter: { variant: "multiSelect" },
      options: cascade({
        dependsOn: "대분류",
        items: [
          { value: 11, label: "과일", parent: 1 },
          { value: 12, label: "채소", parent: 1 },
          { value: 21, label: "냉장고", parent: 2 },
        ],
      }),
    }),
  ]);

  it("상위 선택에 따라 하위 선택지를 좁힌다", () => {
    expect(dependentFilterOf(columns[1])?.dependsOn).toBe("대분류");
    const values = (value: string[]) =>
      resolveCascadeOptions(columns, [{ id: "대분류", value }]).get("중분류")!.map((o) => o.value);
    expect(values([])).toEqual(["_ALL_SELECTED"]);
    expect(values(["1"])).toEqual(["_ALL_SELECTED", "11", "12"]);
    expect(values(["1", "2"])).toEqual(["_ALL_SELECTED", "11", "12", "21"]);
  });

  it("상위가 바뀌면 무효해진 하위 값만 지운다", () => {
    const before = [{ id: "대분류", value: ["2"] }, { id: "중분류", value: ["11", "21"] }];
    const valid = [{ id: "대분류", value: ["2"] }, { id: "중분류", value: ["21"] }];
    expect(pruneCascadeValues(before, resolveCascadeOptions(columns, before))).toEqual(valid);
    expect(pruneCascadeValues(valid, resolveCascadeOptions(columns, valid))).toEqual(valid);
  });
});

describe("구조 값 열의 세터 — 읽기 접근자와 왕복한다", () => {
  // 실제 호출부처럼 구체 키로 만든다 — `as never` 로 좁히면 V 가 never 가 되어 세터 제약과 어긋난다
  const column = () => helper.text({ key: "중분류", header: "열" });

  it("모든 슬라이스가 자기 접근자로 되읽힌다", () => {
    // 단계 필드는 세터가 아니라 `options: cascade({ levels })` 로 쓴다
    expect(cascadeLevelsOf(column().setOptions(cascade({ levels: ["lv1"], items: [] })).build()))
      .toEqual([{ key: "lv1", operator: "inArray", operatorOptions: ["inArray", "notInArray"] }]);

    const inner = [{ key: "name", label: "이름", type: "string" }];
    expect(relationColumnsOf(setRelationColumns(column(), inner).build())).toEqual(inner);

    const config = { relation: "items", target_fk: "item_idx" };
    expect(linearConfigOf(setLinearConfig(column(), config).build())).toEqual(config);

    const editor = { label: "구성", enableQuantity: false };
    expect(linearEditorOf(setLinearEditor(column(), editor).build())).toEqual(editor);

    const render = () => null;
    expect(aggRenderOf(setAggRender(column(), render).build())).toBe(render);
  });

  it("세터는 빌더를 그대로 돌려줘 체이닝이 이어진다 — 다른 슬라이스를 덮지 않는다", () => {
    const render = () => null;
    const built = setAggRender(column(), render)
      .setOptions(cascade({ dependsOn: "대분류", items: [] }))
      .setHeader("중분류").build();

    expect(aggRenderOf(built)).toBe(render);
    expect(dependentFilterOf(built)?.dependsOn).toBe("대분류");
    expect(built.header).toBe("중분류");
  });
});
