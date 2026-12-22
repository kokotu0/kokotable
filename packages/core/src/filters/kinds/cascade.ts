import { defineFilterKind, operatorTable } from "../kind";
import { ENUM_OPERATORS, listOperatorDef, matchListOperator, type EnumFilterValue, type EnumOperator } from "./_list";
import { getValue } from "../../utils/getValue";
import { toListFilterValue } from "../list";
import { isUnsetFilterValue } from "../../utils/getValue";

/**
 * 통합 cascade — enum 과 같은 판정에 `meta.cascadeFilterLevels`(레벨별 실제 필드)가 붙는다.
 * 레벨 연산자는 `deriveOperators` 가 메타를 펼쳐 채운다.
 */
export const cascadeKind = defineFilterKind({
  id: "cascade",
  dataKind: "text",
  variant: "select",
  operators: operatorTable<EnumOperator, EnumFilterValue>(ENUM_OPERATORS, listOperatorDef),
  defaultOperator: "inArray",
  offered: ["inArray", "notInArray"],
  isEmpty: isUnsetFilterValue,
});

/** 나무 선택 값의 경로 구분자 — 값 하나가 위 단계부터 이은 경로다(`"경기\u001f포천시"`). 값에 섞일 일 없는 제어 문자 */
export const CASCADE_PATH_SEPARATOR = "\u001f";

/** 경로 값(위 단계 → 아래 단계)을 하나의 필터 값으로 잇는다. */
export function joinCascadePath(segments: readonly unknown[]): string {
  return segments.map(String).join(CASCADE_PATH_SEPARATOR);
}

/** 필터 값 하나를 단계별 값으로 가른다. */
export function splitCascadePath(value: unknown): string[] {
  return String(value).split(CASCADE_PATH_SEPARATOR);
}

/**
 * 경로 값 목록 → 단계 필드별 목록. 단계 필터끼리는 AND 라서, 얕은 선택("경기 전체")과 깊은 선택("서울 › 강남구")을
 * 섞으려면 입력이 얕은 선택을 아래 단계 자손으로 미리 펴서 넣는다(나무 입력이 그렇게 한다 — 연결(cascade) 필터와 같은 규칙).
 *
 * @param value - 경로 값 목록.
 * @param levels - 단계 필드(위 → 아래).
 */
export function splitCascadePaths(value: unknown, levels: readonly string[]): Array<{ id: string; value: string[] }> {
  const perLevel = levels.map(() => new Set<string>());
  for (const item of toListFilterValue(value)) {
    splitCascadePath(item).slice(0, levels.length).forEach((segment, i) => perLevel[i]!.add(segment));
  }
  return levels.flatMap((id, i) => (perLevel[i]!.size > 0 ? [{ id, value: [...perLevel[i]!] }] : []));
}

/**
 * 나무 선택 cascade — 값은 경로 목록, 요청에는 단계 필드마다 `inArray` 로 나뉘어 실린다(`split`).
 * 클라이언트 판정도 같은 단계별 AND 라 서버와 답이 같다. 열마다 단계가 달라 열마다 만든다(`cascade({ levels, tree: true })`).
 *
 * @param levels - 단계 필드(위 → 아래).
 */
export function cascadeTreeKind(levels: readonly string[]) {
  // 경로 값은 단계 라벨을 이어 보인다("경기도 › 포천시")
  const describe: NonNullable<ReturnType<typeof listOperatorDef>["describe"]> = (value, ctx) => {
    const labelOf = (segment: string) => ctx.options?.find((option) => option.value === segment)?.label ?? segment;
    const paths = toListFilterValue(value).map((path) => splitCascadePath(path).map(labelOf).join(" › "));
    return listOperatorDef("inArray").describe(paths, { ...ctx, options: undefined });
  };
  return defineFilterKind({
    id: "cascade",
    dataKind: "text",
    variant: "select",
    operators: {
      inArray: {
        client: (_cell: unknown, value: EnumFilterValue, ctx) =>
          splitCascadePaths(value, levels).every((level) => matchListOperator(getValue(ctx.row, level.id), level.value, "inArray")),
        describe,
      },
    },
    defaultOperator: "inArray",
    isEmpty: isUnsetFilterValue,
    split: (value) => splitCascadePaths(value, levels),
  });
}
