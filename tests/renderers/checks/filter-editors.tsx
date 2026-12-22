import type { FilterVariant } from "kokotable";
import type { FilterRender } from "kokotable/engine";
import type { BUILTIN_FILTER_KINDS } from "kokotable/engine";
import { filterInputKindOfVariant, type FilterInputKind } from "kokotable/renderers/core";
import { builtinFilterEditors, defaultEditorForVariant, type FilterEditors } from "../../../packages/renderers/core/src/view/filter/FilterInput";

type BuiltinId = (typeof BUILTIN_FILTER_KINDS)[number]["id"];

const complete: Readonly<Record<BuiltinId, FilterRender>> = builtinFilterEditors;
const { period, ...withoutPeriod } = complete;
const { cascade, ...withoutCascade } = complete;
// @ts-expect-error 날짜 입력을 공유해도 기간 종류를 빼면 안 된다.
withoutPeriod satisfies typeof builtinFilterEditors;
// @ts-expect-error 계층 선택도 모든 키트가 제공해야 한다.
withoutCascade satisfies typeof builtinFilterEditors;
// @ts-expect-error 모르는 종류를 내장 편집기로 취급하지 않는다.
builtinFilterEditors.unregistered;

const datetime: "date" = filterInputKindOfVariant("datetime");
const custom: undefined = defaultEditorForVariant("custom");
const editor: (variant: Exclude<FilterVariant, "custom">) => FilterRender = defaultEditorForVariant;
const overrides: FilterEditors = { date: period, select: cascade };
const required: Required<FilterEditors> = {
  text: complete.text, number: complete.number, boolean: complete.boolean,
  date: defaultEditorForVariant("datetime"), select: complete.enum,
  multiSelect: defaultEditorForVariant("multiSelect"), relation: complete.relation, linear: complete.linear,
} satisfies Record<FilterInputKind, FilterRender>;
void datetime; void custom; void editor; void overrides; void required;
